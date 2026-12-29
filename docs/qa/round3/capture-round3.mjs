#!/usr/bin/env node
// Round-3 visual QA CDP capture (Node 24 global WebSocket, no extra deps).
// Usage: node docs/qa/round3/capture-round3.mjs <baseUrl> <outDir> [--db=<sqlitePath>] [--qa-folder=<dir>] [--phase=all|unauth|auth] [--marker=<oauthClientId>]
// Phase "unauth" expects an empty accounts table; "auth" seeds one fake GitHub account into --db before capturing.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const positional = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((arg) => arg.startsWith('--'))
    .map((arg) => {
      const eq = arg.indexOf('=');
      return eq === -1 ? [arg.slice(2), 'true'] : [arg.slice(2, eq), arg.slice(eq + 1)];
    }),
);
const baseUrl = positional[0] || 'http://localhost:5181';
const outDir = path.resolve(positional[1] || import.meta.dirname);
const phase = flags.phase || 'all';
const dbPath = flags.db ? path.resolve(flags.db) : null;
const qaFolder = flags['qa-folder'] ? path.resolve(flags['qa-folder']) : null;
const oauthMarker = flags.marker || null;

fs.mkdirSync(outDir, { recursive: true });
const report = { baseUrl, phase, startedAt: new Date().toISOString(), checks: {}, consoleErrors: {} };

const edgeCandidates = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
];
const edge = edgeCandidates.find((p) => fs.existsSync(p));
if (!edge) {
  console.error('No Edge/Chrome executable found');
  process.exit(1);
}

const port = 9340 + Math.floor(Math.random() * 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r3-cdp-'));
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
  return new Promise((resolve) => pending.set(id, resolve));
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text);
  return res.result?.result?.value;
}
async function navigate(url, waitMs = 3500) {
  logs = [];
  await send('Page.navigate', { url });
  await sleep(waitMs);
}
async function shot(name) {
  const res = await send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(res.result.data, 'base64'));
  console.log(`shot ${name} ${fs.statSync(file).size} bytes`);
}
async function waitFor(expression, timeoutMs = 8000, intervalMs = 200) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(expression)) return true;
    } catch {}
    await sleep(intervalMs);
  }
  return false;
}
async function clickByText(selector, text) {
  const ok = await evaluate(`(() => {
    const els = [...document.querySelectorAll(${JSON.stringify(selector)})];
    const el = els.find((e) => (e.textContent || '').trim().includes(${JSON.stringify(text)}));
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (!ok) console.log(`clickByText failed: ${selector} ${text}`);
  await sleep(600);
  return ok;
}
function flushLogs(tag) {
  report.consoleErrors[tag] = logs.slice();
  if (logs.length > 0) console.log(`logs[${tag}]`, JSON.stringify(logs));
}

// Intercepts pick_local_folder WebSocket frames so QA never opens a real Windows dialog.
const INTERCEPTOR = `(() => {
  window.__qaPickCalls = [];
  window.__qaPickResponse = { path: null, cancelled: true };
  const origSend = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data) {
    try {
      const frame = JSON.parse(typeof data === 'string' ? data : '');
      if (frame && frame.type === 'pick_local_folder') {
        window.__qaPickCalls.push({ type: frame.type, title: frame.title ?? null, initialPath: frame.initialPath ?? null, request_id: frame.request_id ?? null });
        const response = window.__qaPickResponse || { path: null, cancelled: true };
        const ws = this;
        setTimeout(() => {
          ws.dispatchEvent(new MessageEvent('message', {
            data: JSON.stringify({ type: 'command_result', request_id: frame.request_id, data: response }),
          }));
        }, 30);
        return undefined;
      }
    } catch {}
    return origSend.call(this, data);
  };
})();`;

function seedAccount() {
  if (!dbPath) return { seeded: false, reason: 'no --db provided' };
  const db = new DatabaseSync(dbPath);
  db.exec('CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
  const now = new Date().toISOString();
  const account = {
    id: 'acct_r3_qa',
    kind: 'github',
    login: 'qa-viewer',
    name: 'QA Viewer',
    avatarUrl: '',
    host: 'github.com',
    token: 'qa-placeholder-token',
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
  db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  ).run('accounts', account.id, JSON.stringify(account), now);
  db.close();
  return { seeded: true, id: account.id, login: account.login };
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: INTERCEPTOR });

async function runUnauth() {
  const checks = {};

  await navigate(`${baseUrl}/`, 4000);
  await waitFor(`location.pathname === '/sign-in'`, 5000);
  checks.homeRedirect = {
    path: await evaluate('location.pathname + location.search'),
    heading: await evaluate(`document.querySelector('h1,h2')?.textContent?.trim() ?? null`),
    bodyText: (await evaluate('document.body.innerText')).slice(0, 600),
  };
  await shot('unauth-home-redirect.png');
  flushLogs('unauth-home');

  await navigate(`${baseUrl}/new`, 4000);
  await waitFor(`location.pathname === '/sign-in'`, 5000);
  checks.newRedirect = { path: await evaluate('location.pathname + location.search') };
  await shot('unauth-new-redirect.png');
  flushLogs('unauth-new');

  await navigate(`${baseUrl}/settings`, 4000);
  await waitFor(`location.pathname === '/sign-in'`, 5000);
  checks.settingsRedirect = { path: await evaluate('location.pathname + location.search') };
  await shot('unauth-settings-redirect.png');
  flushLogs('unauth-settings');

  await navigate(`${baseUrl}/sign-in`, 5000);
  checks.signIn = await evaluate(`(() => {
    const text = document.body.innerText;
    const clientIdRegex = /Ov23li\\w+|client[ _-]?id\\s*[:=]\\s*[A-Za-z0-9_-]{6,}/gi;
    return {
      path: location.pathname + location.search,
      title: document.title,
      hasAside: Boolean(document.querySelector('aside')),
      hasSettingsNav: Boolean(document.querySelector('nav[aria-label="Settings"]')),
      heading: document.querySelector('h1,h2')?.textContent?.trim() ?? null,
      buttons: [...document.querySelectorAll('button, a')].map((el) => (el.textContent || '').trim()).filter((t) => t.length > 0 && t.length < 80),
      clientIdMatches: text.match(clientIdRegex) || [],
      inputs: [...document.querySelectorAll('input')].map((i) => ({ type: i.type, value: i.value, placeholder: i.placeholder, ariaLabel: i.getAttribute('aria-label') })),
      textSample: text.slice(0, 1200),
    };
  })()`);
  await shot('sign-in.png');
  flushLogs('sign-in');

  await navigate(`${baseUrl}/onboarding`, 9000);
  checks.onboarding = {
    path: await evaluate('location.pathname + location.search'),
    heading: await evaluate(`document.querySelector('h1,h2')?.textContent?.trim() ?? null`),
    textSample: (await evaluate('document.body.innerText')).slice(0, 500),
  };
  await shot('onboarding-unauth.png');
  flushLogs('onboarding');

  report.checks.unauth = checks;
}

async function runAuth() {
  const checks = {};
  checks.seed = seedAccount();

  await navigate(`${baseUrl}/sign-in`, 5000);
  await waitFor(`location.pathname !== '/sign-in'`, 5000);
  checks.signInWhenSignedIn = {
    path: await evaluate('location.pathname + location.search'),
    bodyText: (await evaluate('document.body.innerText')).slice(0, 300),
  };
  await shot('sign-in-signed-in-redirect.png');
  flushLogs('sign-in-authed');

  await navigate(`${baseUrl}/settings`, 4000);
  await waitFor(`Boolean(document.querySelector('nav[aria-label="Settings"] button[role="option"]'))`, 6000);
  const clickedGithub = await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('nav[aria-label="Settings"] button[role="option"]')];
    const button = buttons.find((el) => (el.textContent || '').trim() === 'GitHub');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(2000);
  await waitFor(`Boolean(document.querySelector('[data-subsetting-id="oauth-status"]'))`, 5000);
  await sleep(1200);
  checks.settingsGithub = await evaluate(`(() => {
    const pane = document.querySelector('[data-settings-scroll]') || document.body;
    const status = document.querySelector('[data-subsetting-id="oauth-status"]');
    const override = document.querySelector('[data-subsetting-id="oauth-custom-override"]');
    const text = pane.innerText || '';
    const marker = ${JSON.stringify(oauthMarker)};
    const inputs = [...document.querySelectorAll('[data-subsetting-id="oauth-custom-override"] input, [data-settings-scroll] input')].map((i) => ({
      type: i.type,
      value: i.value,
      placeholder: i.placeholder,
      ariaLabel: i.getAttribute('aria-label'),
      name: i.getAttribute('name') || null,
    }));
    const allInputValues = [...document.querySelectorAll('input')].map((i) => i.value).filter((v) => v.length > 0);
    return {
      clickedGithub: ${clickedGithub},
      hasStatusSection: Boolean(status),
      statusText: status ? status.innerText : null,
      overrideExpanded: override ? override.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded') ?? null : null,
      inputs,
      marker,
      markerInText: marker ? text.includes(marker) : false,
      markerInInputValues: marker ? allInputValues.some((v) => v.includes(marker)) : false,
      nonEmptyInputValues: allInputValues,
      bodySample: text.slice(0, 1200),
    };
  })()`);
  await shot('settings-github-oauth.png');

  const expanded = await clickByText('[data-subsetting-id="oauth-custom-override"] button', 'Use a custom GitHub OAuth App');
  await sleep(600);
  checks.settingsGithubOverride = await evaluate(`(() => {
    const override = document.querySelector('[data-subsetting-id="oauth-custom-override"]');
    if (!override) return null;
    const inputs = [...override.querySelectorAll('input')].map((i) => ({ type: i.type, value: i.value, placeholder: i.placeholder, ariaLabel: i.getAttribute('aria-label') }));
    return { expanded: ${expanded}, text: override.innerText.slice(0, 700), inputs };
  })()`);
  await shot('settings-github-oauth-override.png');
  flushLogs('settings-github');

  await navigate(`${baseUrl}/pulls`, 4000);
  await sleep(1500);
  checks.pulls = await evaluate(`(() => {
    const header = document.querySelector('[data-work-item-header]') || document.querySelector('header');
    if (!header) return { header: null, bodySample: document.body.innerText.slice(0, 400) };
    const box = (el) => { const b = el.getBoundingClientRect(); return { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
    const title = header.querySelector('h1');
    const titleRect = title ? box(title) : null;
    const icons = [...header.querySelectorAll('svg')].map((svg) => ({ className: svg.getAttribute('class') || '', parentText: (svg.parentElement?.textContent || '').trim().slice(0, 40), ...box(svg) }));
    const overlaps = titleRect ? icons.filter((i) => i.right > titleRect.left && i.left < titleRect.right && i.bottom > titleRect.top && i.top < titleRect.bottom) : [];
    return {
      path: location.pathname,
      titleText: title ? title.textContent : null,
      titleRect,
      headerRect: box(header),
      headerText: header.innerText.slice(0, 200),
      icons,
      overlaps,
      headerChildren: [...header.children].map((el) => ({ tag: el.tagName, attr: el.getAttribute('data-content-leading-inset'), ...box(el) })),
      bodySample: document.body.innerText.slice(0, 500),
    };
  })()`);
  await shot('pulls.png');
  flushLogs('pulls');

  await navigate(`${baseUrl}/new`, 4500);
  await waitFor(`Boolean(document.querySelector('[data-testid="composer-workspace-button"], button[aria-label^="Workspace:"], button[aria-label*="New session"]'))`, 6000);
  const triggerClicked = await evaluate(`(() => {
    const candidates = [
      ...document.querySelectorAll('[data-testid="composer-workspace-button"]'),
      ...document.querySelectorAll('button[aria-label^="Workspace:"]'),
      ...document.querySelectorAll('button[aria-label*="New session"]'),
      ...document.querySelectorAll('[data-composer-new-session]'),
    ];
    const el = candidates.find((c) => c.offsetParent !== null) || candidates[0];
    if (!el) return null;
    el.click();
    return { tag: el.tagName, ariaLabel: el.getAttribute('aria-label'), testId: el.getAttribute('data-testid'), text: (el.textContent || '').trim() };
  })()`);
  await sleep(700);
  await shot('new-session-menu.png');
  checks.newSessionMenu = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"]');
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const menuInfo = menu ? (() => {
      const r = menu.getBoundingClientRect();
      const cs = getComputedStyle(menu);
      const centerX = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1);
      const centerY = Math.min(Math.max(r.top + Math.min(r.height / 2, 24), 0), window.innerHeight - 1);
      const topEl = document.elementFromPoint(centerX, centerY);
      return {
        rect: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) },
        backgroundColor: cs.backgroundColor,
        opacity: cs.opacity,
        visibility: cs.visibility,
        zIndex: cs.zIndex,
        text: menu.innerText.slice(0, 500),
        items: [...menu.querySelectorAll('[role^="menuitem"], button, a')].map((el) => (el.textContent || '').trim()).filter(Boolean),
        topmostAtCenterInsideMenu: Boolean(topEl && menu.contains(topEl)),
      };
    })() : null;
    return {
      trigger: ${JSON.stringify(triggerClicked)},
      menu: menuInfo,
      dialogs: dialogs.map((d) => ({ role: d.getAttribute('role'), ariaModal: d.getAttribute('aria-modal'), text: d.innerText.slice(0, 400) })),
    };
  })()`);
  flushLogs('new-session-menu');

  // The interpolated pick_local_folder response lets the flow complete without opening a real Windows dialog.
  await evaluate(`window.__qaPickResponse = ${JSON.stringify({ path: qaFolder, cancelled: false })}`);
  const opened = await evaluate(`(() => {
    const scopes = [
      ...document.querySelectorAll('[role="dialog"]'),
      ...document.querySelectorAll('[role="menu"]'),
    ];
    const items = scopes.flatMap((scope) => [...scope.querySelectorAll('[role^="menuitem"], button, [role="option"]')]);
    const item = items.find((el) => /open folder/i.test((el.textContent || '').trim())) || items.find((el) => /choose|workspace|session/i.test((el.textContent || '').trim()));
    if (!item) return null;
    const text = (item.textContent || '').trim() || item.getAttribute('aria-label');
    item.click();
    return text;
  })()`);
  await sleep(2200);
  checks.newSessionMenuClickedItem = opened;
  await shot('open-folder-picked.png');
  checks.openFolder = await evaluate(`(() => {
    const trigger = document.querySelector('[data-testid="composer-workspace-button"], button[aria-label^="Workspace:"]');
    return {
      clickedLabel: ${JSON.stringify(opened)},
      pickCalls: window.__qaPickCalls || [],
      dialogs: [...document.querySelectorAll('[role="dialog"]')].map((d) => ({ ariaModal: d.getAttribute('aria-modal'), text: d.innerText.slice(0, 400) })),
      menuStillOpen: Boolean(document.querySelector('[role="menu"]')),
      workspaceTrigger: trigger ? { ariaLabel: trigger.getAttribute('aria-label'), text: (trigger.textContent || '').trim() } : null,
      bodySample: document.body.innerText.slice(0, 700),
    };
  })()`);
  flushLogs('open-folder');

  report.checks.auth = checks;
}

try {
  if (phase === 'all' || phase === 'unauth') await runUnauth();
  if (phase === 'all' || phase === 'auth') await runAuth();
} finally {
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  socket.close();
  child.kill();
}
console.log('report written', path.join(outDir, 'report.json'));
