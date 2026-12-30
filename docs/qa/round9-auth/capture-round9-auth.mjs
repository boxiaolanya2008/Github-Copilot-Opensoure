#!/usr/bin/env node
// Round-9 A-domain visual QA capture (Edge headless via CDP, Node 24 global WebSocket, no extra deps).
// Usage: node docs/qa/round9-auth/capture-round9-auth.mjs <baseUrl> <outDir> [backendPort=7926] [phase=all|signin|app] [providerPort=7931]
//   phase=signin expects a QA backend seeded WITHOUT accounts (fresh sign-in state).
//   phase=app    expects a QA backend seeded WITH one account (settings + status bar).
// launch commands: docs/qa/round9-auth/README.md
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const positional = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const baseUrl = positional[0] || 'http://localhost:5458';
const outDir = path.resolve(positional[1] || import.meta.dirname);
const backendPort = Number(positional[2] || process.env.BACKEND_PORT || 7926);
const phase = positional[3] || 'all';
const providerPort = Number(positional[4] || process.env.PROVIDER_PORT || 7931);

fs.mkdirSync(outDir, { recursive: true });
const reportPath = path.join(outDir, 'report.json');
let report = {};
if (fs.existsSync(reportPath)) {
  try {
    report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  } catch {
    report = {};
  }
}
report.baseUrl = baseUrl;
report.backendPort = backendPort;
report.providerPort = providerPort;
report.checks = report.checks || {};
report.consoleErrors = report.consoleErrors || {};
report.updatedAt = new Date().toISOString();

const FAKE_CATALOG = ['claude-sonnet-4-5', 'gpt-4o', 'gpt-4o-mini', 'o3-mini', 'text-embedding-3-small'];
const providerServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (req.method === 'GET' && /\/models$/.test(url.pathname)) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ object: 'list', data: FAKE_CATALOG.map((id) => ({ id, object: 'model' })) }));
    return;
  }
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
});
await new Promise((resolve, reject) => {
  providerServer.once('error', reject);
  providerServer.listen(providerPort, '127.0.0.1', resolve);
});

const edgeCandidates = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
];
const edge = edgeCandidates.find((p) => fs.existsSync(p));
if (!edge) {
  console.error('No Edge/Chrome executable found');
  providerServer.close();
  process.exit(1);
}

const port = 9560 + Math.floor(Math.random() * 300);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r9auth-cdp-'));
const child = spawn(
  edge,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1600,1000',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error('CDP target not available');
}

const wsUrl = await getTarget();
const socket = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve);
  socket.addEventListener('error', reject);
});
let seq = 0;
const pending = new Map();
let logs = [];
socket.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`exception: ${d.text} ${d.exception?.description ?? ''}`.trim());
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    logs.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
  }
});
function send(method, params = {}) {
  seq += 1;
  const id = seq;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ timeout: true, method });
    }, 30000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.timeout) throw new Error('CDP evaluate timeout');
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text);
  return res.result?.result?.value;
}
async function navigate(url, waitMs = 2500) {
  logs = [];
  await send('Page.navigate', { url });
  await sleep(waitMs);
}
async function shot(name) {
  let res = await send('Page.captureScreenshot', { format: 'png' });
  for (let attempt = 0; attempt < 2 && !res.result?.data; attempt += 1) {
    await sleep(800);
    res = await send('Page.captureScreenshot', { format: 'png' });
  }
  if (!res.result?.data) {
    console.log(`shot ${name} FAILED`, JSON.stringify(res).slice(0, 200));
    return false;
  }
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(res.result.data, 'base64'));
  console.log(`shot ${name} ${fs.statSync(file).size} bytes`);
  return true;
}
async function waitFor(expression, timeoutMs = 10000, intervalMs = 200) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(expression)) return true;
    } catch {}
    await sleep(intervalMs);
  }
  return false;
}
function flushLogs(tag) {
  report.consoleErrors[tag] = logs.slice();
  if (logs.length > 0) console.log(`logs[${tag}]`, JSON.stringify(logs));
}

const HELPERS = `
  window.__r9qa = {
    rect(el) {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left * 10) / 10, top: Math.round(r.top * 10) / 10, right: Math.round(r.right * 10) / 10, bottom: Math.round(r.bottom * 10) / 10, width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 };
    },
    setValue(el, value) {
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    },
    buttonByText(root, text, exact) {
      const nodes = [...(root || document).querySelectorAll('button, a, [role="button"], [role="menuitem"], [role="option"]')];
      return nodes.find((el) => {
        const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
        return exact ? t === text : t.includes(text);
      }) || null;
    },
    inputByLabel(text) {
      const label = [...document.querySelectorAll('label')].find((l) => (l.textContent || '').trim() === text);
      if (label && label.htmlFor) return document.getElementById(label.htmlFor);
      return null;
    },
    async openCatalog() {
      const form = document.querySelector('[data-testid="model-provider-form"]');
      const refresh = this.buttonByText(form, 'Refresh catalog', true);
      if (!refresh) return { ok: false, error: 'Refresh catalog button not found' };
      refresh.click();
      for (let i = 0; i < 100; i += 1) {
        if (document.querySelector('[data-testid="model-catalog-dialog"]')) return { ok: true };
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      return {
        ok: false,
        formError: form?.querySelector('[role="alert"]')?.innerText?.trim() || null,
        formText: (form?.innerText || '').replace(/\\s+/g, ' ').slice(0, 400),
      };
    },
    catalogMeasure() {
      const dialog = document.querySelector('[data-testid="model-catalog-dialog"]');
      if (!dialog) return { open: false };
      const items = [...dialog.querySelectorAll('[data-testid="model-catalog-item"]')];
      return {
        open: true,
        dialogText: (dialog.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 500),
        totalItems: items.length,
        checkedItems: items.filter((cb) => cb.checked).length,
        labels: items.map((cb) => (cb.closest('label')?.innerText || '').replace(/\\s+/g, ' ').trim()),
        countText: document.querySelector('[data-testid="model-catalog-count"]')?.innerText?.trim() || null,
        searchPlaceholder: document.querySelector('[data-testid="model-catalog-search"]')?.getAttribute('placeholder') || null,
        confirmDisabled: document.querySelector('[data-testid="model-catalog-confirm"]')?.disabled ?? null,
        clearAllDisabled: document.querySelector('[data-testid="model-catalog-clear-all"]')?.disabled ?? null,
        selectAllDisabled: document.querySelector('[data-testid="model-catalog-select-all"]')?.disabled ?? null,
        buttonTestIds: [...dialog.querySelectorAll('button[data-testid]')].map((b) => b.getAttribute('data-testid')),
      };
    },
  };
`;

async function installHelpers() {
  await evaluate(`(() => { ${HELPERS} })()`);
}

async function runSignin() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/sign-in`, 2500);
  const ready = await waitFor(`Boolean(document.querySelector('[data-testid="sign-in-page"]'))`, 10000);
  checks.signInPageLoaded = ready;
  await sleep(1200);
  await installHelpers();

  const MEASURE = `(() => {
    const q = (sel) => document.querySelector(sel);
    const root = q('[data-testid="sign-in-page"]');
    const card = root ? root.querySelector('main') : null;
    const buttons = [...document.querySelectorAll('[data-testid="sign-in-page"] button, [data-testid="sign-in-page"] a')].map((el) => ({
      testid: el.getAttribute('data-testid'),
      text: (el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 120),
      rect: window.__r9qa.rect(el),
    }));
    return {
      url: location.pathname,
      themeTone: document.documentElement.getAttribute('data-theme-tone'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      rootBg: root ? getComputedStyle(root).backgroundColor : null,
      cardBg: card ? getComputedStyle(card).backgroundColor : null,
      cardRect: window.__r9qa.rect(card),
      bodyText: (root?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 900),
      primaryDevice: Boolean(q('[data-testid="sign-in-primary-device"]')),
      primaryDeviceText: (q('[data-testid="sign-in-primary-device"]')?.innerText || '').trim() || null,
      continueAs: Boolean(q('[data-testid="sign-in-continue-as"]')),
      continueAsText: (q('[data-testid="sign-in-continue-as"]')?.innerText || '').trim() || null,
      moreOptions: Boolean(q('[data-testid="sign-in-more-options"]')),
      moreOptionsOpen: q('[data-testid="sign-in-more-options"]')?.open ?? null,
      githubBrowserLogin: Boolean(q('[data-testid="github-browser-login"]')),
      githubMark: Boolean(q('[data-testid="auth-octocat-mark"]') || q('[data-testid="sign-in-github-mark"]') || q('svg[aria-label*="GitHub" i]') || q('[data-testid="auth-shell"] svg') || (root && /octocat|github/i.test(root.querySelector('svg')?.outerHTML || ''))),
      waveBackdrop: Boolean(q('[data-testid="auth-wave-backdrop"]')),
      authShell: Boolean(q('[data-testid="auth-shell"]')),
      svgCount: root ? root.querySelectorAll('svg').length : 0,
      brandTestIds: root ? [...new Set([...root.querySelectorAll('[data-testid]')].map((el) => el.getAttribute('data-testid')))] : [],
      buttons,
    };
  })()`;

  checks.light = await evaluate(MEASURE);
  await shot('signin-light.png');

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await sleep(900);
  checks.dark = await evaluate(MEASURE);
  await shot('signin-dark.png');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await sleep(500);

  const clickDevice = await evaluate(`(() => {
    const primary = document.querySelector('[data-testid="sign-in-primary-device"]');
    if (primary) { primary.click(); return 'primary-device'; }
    const different = window.__r9qa.buttonByText(document, 'Use a different account', true);
    if (different) { different.click(); return 'use-different-account'; }
    const details = document.querySelector('[data-testid="sign-in-more-options"]');
    if (details) details.open = true;
    const deviceBtn = window.__r9qa.buttonByText(document, 'device code', false) || window.__r9qa.buttonByText(document, 'Sign in with GitHub', false);
    if (deviceBtn) { deviceBtn.click(); return 'more-options-device'; }
    return null;
  })()`);
  checks.deviceClick = clickDevice;
  const deviceReady = await waitFor(
    `/(?:[A-Z0-9]{4}-[A-Z0-9]{4})/.test(document.body.innerText) && Boolean(document.querySelector('[data-testid="account-device-code-view"], [data-testid="sign-in-page"]'))`,
    12000,
  );
  checks.deviceCodeAppeared = deviceReady;
  await sleep(2200);
  checks.deviceCode = await evaluate(`(() => {
    const root = document.querySelector('[data-testid="sign-in-page"]');
    const text = (root?.innerText || '').replace(/\\s+/g, ' ').trim();
    const mono = [...document.querySelectorAll('[data-testid="account-device-code-view"] .font-mono, [data-testid="sign-in-page"] .font-mono, [data-testid="device-code-value"]')].map((el) => (el.innerText || '').trim());
    const match = text.match(/\\b[A-Z0-9]{4}-[A-Z0-9]{4}\\b/);
    const alert = document.querySelector('[role="alert"]')?.innerText?.trim() || null;
    return {
      url: location.pathname,
      error: alert,
      code: mono[0] || (match ? match[0] : null),
      mono,
      deviceView: Boolean(document.querySelector('[data-testid="account-device-code-view"]')),
      deviceTestIds: [...new Set([...(root?.querySelectorAll('[data-testid]') || [])].map((el) => el.getAttribute('data-testid')))],
      bodyText: text.slice(0, 900),
      stepTexts: [...document.querySelectorAll('[data-testid="account-device-code-view"] li, [data-testid="account-device-code-view"] p, [data-testid="account-device-code-view"] span')].map((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim()).filter(Boolean).slice(0, 30),
      verificationLink: [...document.querySelectorAll('a, button')].map((el) => (el.innerText || '').trim()).filter((t) => /github|authorize|open/i.test(t)).slice(0, 20),
    };
  })()`);
  await shot('device-code.png');
  flushLogs('signin');
  report.checks.signin = checks;
}

async function runApp() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/settings`, 3000);
  const navReady = await waitFor(`Boolean(document.querySelector('nav[aria-label="Settings"]'))`, 12000);
  checks.settingsLoaded = navReady;
  await sleep(1200);
  await installHelpers();

  checks.sidebar = await evaluate(`(() => {
    const nav = document.querySelector('nav[aria-label="Settings"]');
    if (!nav) return null;
    const items = [...nav.querySelectorAll('li > button[role="option"]')].map((button) => {
      const li = button.parentElement;
      const icon = button.querySelector('svg');
      const iconSlot = icon ? icon.parentElement : null;
      const spans = [...button.querySelectorAll(':scope > span')];
      const labelSpan = spans.find((s) => /(^|\\s)flex-1(\\s|$)/.test(s.className)) || spans[spans.length - 1] || null;
      const br = window.__r9qa.rect(button);
      const ir = window.__r9qa.rect(icon || iconSlot);
      const lr = window.__r9qa.rect(labelSpan);
      return {
        label: (labelSpan?.innerText || button.innerText || '').replace(/\\s+/g, ' ').trim(),
        selected: button.getAttribute('aria-selected') === 'true',
        buttonRect: br,
        iconRect: ir,
        labelRect: lr,
        iconToLabelGap: ir && lr ? Math.round((lr.left - ir.right) * 10) / 10 : null,
        liClass: li?.className || '',
        buttonClass: button.className,
      };
    });
    const rowGaps = [];
    for (let i = 1; i < items.length; i += 1) {
      rowGaps.push(Math.round((items[i].buttonRect.top - items[i - 1].buttonRect.bottom) * 10) / 10);
    }
    const distinct = (values) => [...new Set(values.map((v) => Math.round(v * 10) / 10))];
    return {
      itemCount: items.length,
      items: items.slice(0, 20),
      distinctButtonHeights: distinct(items.map((it) => it.buttonRect.height)),
      distinctIconSizes: distinct(items.map((it) => it.iconRect?.width ?? 0)),
      distinctIconToLabelGaps: distinct(items.filter((it) => it.iconToLabelGap !== null).map((it) => it.iconToLabelGap)),
      rowGaps: rowGaps.slice(0, 20),
      distinctRowGaps: distinct(rowGaps),
      navRect: window.__r9qa.rect(nav),
    };
  })()`);
  await shot('settings-sidebar.png');

  const clickedProviders = await evaluate(`(() => {
    const button = [...document.querySelectorAll('nav[aria-label="Settings"] li > button[role="option"]')].find((el) => (el.innerText || '').includes('Model providers'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  checks.clickedModelProvidersTab = clickedProviders;
  await waitFor(`Boolean(document.querySelector('[data-testid="model-providers-panel"]'))`, 8000);
  await sleep(600);
  const addClicked = await evaluate(`(() => {
    const scope = document.querySelector('[data-testid="model-providers-panel"]') || document;
    const button = window.__r9qa.buttonByText(scope, 'Add provider', true);
    if (!button) return false;
    button.click();
    return true;
  })()`);
  checks.addProviderClicked = addClicked;
  await waitFor(`Boolean(document.querySelector('[data-testid="model-provider-form"]'))`, 6000);
  await sleep(400);
  if (!addClicked || !(await evaluate(`Boolean(document.querySelector('[data-testid="model-provider-form"]'))`))) {
    checks.form = { opened: false };
    flushLogs('app-form');
    report.checks.app = checks;
    return;
  }

  checks.form = await evaluate(`(() => {
    const form = document.querySelector('[data-testid="model-provider-form"]');
    const nameInput = document.querySelector('[data-testid="model-provider-name-input"]') || window.__r9qa.inputByLabel('Display name');
    const kindTrigger = document.querySelector('[data-testid="model-provider-field-kind"] [role="combobox"], #model-provider-kind, [role="combobox"]');
    const baseUrlInput = window.__r9qa.inputByLabel('Base URL');
    const nameField = document.querySelector('[data-testid="model-provider-field-name"]') || nameInput?.closest('div');
    const kindField = document.querySelector('[data-testid="model-provider-field-kind"]') || kindTrigger?.closest('div');
    const nameLabel = nameField?.querySelector('label');
    const kindLabel = kindField?.querySelector('label');
    const nr = window.__r9qa.rect(nameInput);
    const kr = window.__r9qa.rect(kindTrigger);
    const description = document.querySelector('[data-testid="model-provider-kind-description"]');
    return {
      opened: true,
      formText: (form.innerText || '').replace(/\\s+/g, ' ').slice(0, 600),
      nameInput: nr,
      kindTrigger: { rect: kr, tag: kindTrigger?.tagName || null, id: kindTrigger?.id || null, role: kindTrigger?.getAttribute('role') || null, testid: kindTrigger?.getAttribute('data-testid') || null },
      nameLabel: { rect: window.__r9qa.rect(nameLabel), text: (nameLabel?.innerText || '').trim() },
      kindLabel: { rect: window.__r9qa.rect(kindLabel), text: (kindLabel?.innerText || '').trim() },
      nameFieldRect: window.__r9qa.rect(nameField),
      kindFieldRect: window.__r9qa.rect(kindField),
      topDiff: nr && kr ? Math.round((kr.top - nr.top) * 10) / 10 : null,
      heightDiff: nr && kr ? Math.round((kr.height - nr.height) * 10) / 10 : null,
      horizontalGap: nr && kr ? Math.round((kr.left - nr.right) * 10) / 10 : null,
      description: description ? { rect: window.__r9qa.rect(description), text: (description.innerText || '').trim(), inGrid: Boolean(description.closest('.grid')) } : null,
      baseUrlInput: Boolean(baseUrlInput),
      fields: [...form.querySelectorAll('label, input, textarea, button[role="combobox"]')].map((el) => ({
        tag: el.tagName.toLowerCase(),
        text: (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 60),
        rect: window.__r9qa.rect(el),
      })),
    };
  })()`);
  await shot('model-provider-form.png');

  const cat = {};
  await evaluate(`(() => {
    window.__r9qa.setValue(document.querySelector('[data-testid="model-provider-name-input"]') || window.__r9qa.inputByLabel('Display name'), 'QA Provider');
    window.__r9qa.setValue(window.__r9qa.inputByLabel('Base URL'), 'http://127.0.0.1:${providerPort}/v1');
  })()`);
  await sleep(200);
  cat.openResult = await evaluate(`window.__r9qa.openCatalog()`);
  cat.dialogOpened = Boolean(cat.openResult?.ok);
  if (cat.dialogOpened) {
    await sleep(300);
    cat.defaultState = await evaluate(`window.__r9qa.catalogMeasure()`);
    await shot('model-catalog-dialog.png');

    await evaluate(`document.querySelector('[data-testid="model-catalog-clear-all"]')?.click()`);
    await sleep(300);
    cat.afterClearAll = await evaluate(`window.__r9qa.catalogMeasure()`);
    await shot('model-catalog-cleared.png');

    await evaluate(`window.__r9qa.setValue(document.querySelector('[data-testid="model-catalog-search"]'), 'gpt')`);
    await sleep(350);
    cat.afterSearchGpt = await evaluate(`window.__r9qa.catalogMeasure()`);
    await shot('model-catalog-search.png');

    await evaluate(`document.querySelector('[data-testid="model-catalog-select-all"]')?.click()`);
    await sleep(300);
    cat.afterSelectAllFiltered = await evaluate(`window.__r9qa.catalogMeasure()`);

    await evaluate(`window.__r9qa.setValue(document.querySelector('[data-testid="model-catalog-search"]'), '')`);
    await sleep(350);
    cat.afterClearSearch = await evaluate(`window.__r9qa.catalogMeasure()`);

    cat.confirmText = await evaluate(`(document.querySelector('[data-testid="model-catalog-confirm"]')?.innerText || '').trim()`);
    await evaluate(`document.querySelector('[data-testid="model-catalog-confirm"]')?.click()`);
    await sleep(600);
    cat.afterConfirm = await evaluate(`(() => {
      const textarea = document.querySelector('[data-testid="model-provider-form"] textarea');
      return {
        dialogOpen: Boolean(document.querySelector('[data-testid="model-catalog-dialog"]')),
        modelsTextValue: textarea ? textarea.value : null,
        formInfo: [...document.querySelectorAll('[data-testid="model-provider-form"] p')].map((p) => (p.innerText || '').trim()).filter((t) => /Fetched|model/i.test(t)),
      };
    })()`);

    cat.reopenResult = await evaluate(`window.__r9qa.openCatalog()`);
    if (cat.reopenResult?.ok) {
      await sleep(300);
      cat.reopenedState = await evaluate(`window.__r9qa.catalogMeasure()`);
      await evaluate(`document.querySelector('[data-testid="model-catalog-cancel"]')?.click()`);
      await sleep(450);
    }
    cat.afterCancel = await evaluate(`(() => {
      const textarea = document.querySelector('[data-testid="model-provider-form"] textarea');
      return {
        dialogOpen: Boolean(document.querySelector('[data-testid="model-catalog-dialog"]')),
        modelsTextValue: textarea ? textarea.value : null,
      };
    })()`);

    const submit = await evaluate(`(() => {
      const form = document.querySelector('[data-testid="model-provider-form"]');
      const button = window.__r9qa.buttonByText(form, 'Add provider', true);
      if (!button) return false;
      button.click();
      return true;
    })()`);
    await sleep(1500);
    cat.afterSave = await evaluate(`(() => ({
      formClosed: !document.querySelector('[data-testid="model-provider-form"]'),
      providers: [...document.querySelectorAll('[data-testid="model-provider-list"] > li')].map((li) => (li.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 160)),
    }))()`);
    cat.afterSave.submitFound = submit;
  } else {
    await shot('model-catalog-missing.png');
  }
  checks.catalog = cat;
  flushLogs('app-form');

  await navigate(`${baseUrl}/chats/sess_r9_status`, 4000);
  const chatReady = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]'))`, 15000);
  await installHelpers();
  await sleep(1200);
  checks.statusBar = await evaluate(`(() => {
    const body = document.querySelector('[data-testid="conversation-body"]');
    const bar = document.querySelector('[data-testid="conversation-status-bar"]');
    const ring = document.querySelector('[data-testid="status-context-ring"]');
    const modelButton = document.querySelector('[data-testid="conversation-status-model-button"]');
    const tail = (document.querySelector('[data-testid="conversation-composer-area"]')?.innerText || '').replace(/\\s+/g, ' ').trim().slice(-300);
    const statusTestIds = [...new Set([...document.querySelectorAll('[data-testid]')].map((el) => el.getAttribute('data-testid')).filter((id) => /status|context|model/i.test(id)))];
    return {
      chatLoaded: Boolean(body),
      mounted: Boolean(bar),
      barText: bar ? (bar.innerText || '').replace(/\\s+/g, ' ').trim() : null,
      hasRing: Boolean(ring),
      hasModelButton: Boolean(modelButton),
      ringRect: window.__r9qa.rect(ring),
      modelButtonRect: window.__r9qa.rect(modelButton),
      barRect: window.__r9qa.rect(bar),
      showsRawSessionId: Boolean(bar && (bar.innerText || '').includes('sess_r9_status')),
      showsNoModelLiteral: Boolean(bar && (bar.innerText || '').includes('/No model')),
      composerTailText: tail,
      statusTestIds,
      domTestIds: statusTestIds,
    };
  })()`);
  checks.chatReady = chatReady;
  if (checks.statusBar.mounted && checks.statusBar.hasRing) {
    const ringClicked = await evaluate(`(() => {
      const ring = document.querySelector('[data-testid="status-context-ring"]');
      if (!ring) return false;
      ring.click();
      return true;
    })()`);
    checks.statusBar.ringClicked = ringClicked;
    const popoverOpen = await waitFor(`Boolean(document.querySelector('[data-testid="status-context-popover"]'))`, 6000);
    await sleep(500);
    checks.statusBar.contextPopover = await evaluate(`(() => {
      const popover = document.querySelector('[data-testid="status-context-popover"]');
      return popover ? { open: true, text: (popover.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 700), rect: window.__r9qa.rect(popover) } : { open: false };
    })()`);
    checks.statusBar.contextPopoverOpen = popoverOpen;
    await shot('status-bar-context.png');
    await evaluate(`(() => {
      const ring = document.querySelector('[data-testid="status-context-ring"]');
      const popover = document.querySelector('[data-testid="status-context-popover"]');
      if (popover) ring?.click();
    })()`);
    await sleep(300);
    const menuClicked = await evaluate(`(() => {
      const button = document.querySelector('[data-testid="conversation-status-model-button"]');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    checks.statusBar.menuClicked = menuClicked;
    const menuOpen = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-status-model-menu"]'))`, 6000);
    await sleep(500);
    checks.statusBar.modelMenu = await evaluate(`(() => {
      const menu = document.querySelector('[data-testid="conversation-status-model-menu"]');
      if (!menu) return { open: false };
      const options = [...menu.querySelectorAll('[role="menuitemradio"], [role="menuitem"], button')].map((el) => ({
        testid: el.getAttribute('data-testid'),
        role: el.getAttribute('role'),
        text: (el.innerText || '').replace(/\\s+/g, ' ').trim(),
        checked: el.getAttribute('aria-checked'),
        rect: window.__r9qa.rect(el),
      }));
      return { open: true, text: (menu.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 700), options, rect: window.__r9qa.rect(menu) };
    })()`);
    checks.statusBar.modelMenuOpen = menuOpen;
    await shot('status-bar-model-menu.png');
    const radioOptions = (checks.statusBar.modelMenu?.options || []).filter((opt) => opt.role === 'menuitemradio');
    if (radioOptions.length > 0) {
      checks.statusBar.modelSelect = await evaluate(`(async () => {
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const before = document.querySelector('[data-testid="conversation-status-model"]')?.innerText?.trim() || null;
        const options = [...document.querySelectorAll('[data-testid="conversation-status-model-menu"] [role="menuitemradio"]')];
        const target = options.find((el) => !el.getAttribute('aria-checked') || el.getAttribute('aria-checked') === 'false') || options[options.length - 1];
        const targetText = (target?.innerText || '').trim();
        target?.click();
        await sleep(700);
        return {
          before,
          clicked: targetText,
          after: document.querySelector('[data-testid="conversation-status-model"]')?.innerText?.trim() || null,
          menuOpenAfter: Boolean(document.querySelector('[data-testid="conversation-status-model-menu"]')),
        };
      })()`);
      await shot('status-bar-model-selected.png');
    }
    await evaluate(`document.body.click()`);
  } else {
    checks.statusBar.note = checks.statusBar.mounted
      ? 'conversation-status-bar mounted but status-context-ring missing'
      : 'ConversationStatusBar not mounted in ChatDetailPage; R9-B-01 not applied in this capture build';
  }
  flushLogs('app-status');
  report.checks.app = checks;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  if (phase === 'all' || phase === 'signin') await runSignin();
  if (phase === 'all' || phase === 'app') await runApp();
} finally {
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  socket.close();
  child.kill();
  providerServer.closeAllConnections?.();
  providerServer.close();
}
console.log('report written', reportPath);
process.exit(0);
