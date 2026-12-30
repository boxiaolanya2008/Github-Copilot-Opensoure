#!/usr/bin/env node
// Round-9 final visual QA capture (Node 24 global WebSocket + headless Edge via CDP, no extra deps).
// Usage: node docs/qa/round9-final/capture-round9-final.mjs [outDir] [--headed]
// Spawns its own mock GitHub / mock LLM HTTP servers, two QA backends (no-account DB for the sign-in
// captures and a seeded DB for the signed-in screens) and two Vite dev servers. Writes only inside
// the QA temp dir (qaDir) and outDir; the repository database is never touched.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const here = import.meta.dirname;
const repoRoot = process.env.QA_REPO_ROOT ? path.resolve(process.env.QA_REPO_ROOT) : path.resolve(here, '..', '..', '..');
const positional = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const outDir = path.resolve(positional[0] || here);
const qaDir = path.resolve(process.env.QA_DIR || path.join(os.tmpdir(), 'r9finalqa'));

const MOCK_GITHUB_PORT = 7990;
const MOCK_LLM_PORT = 7991;
const AUTH_BACKEND_PORT = 7931;
const AUTH_VITE_PORT = 5461;
const MAIN_BACKEND_PORT = 7932;
const MAIN_VITE_PORT = 5462;

const authBase = `http://127.0.0.1:${AUTH_VITE_PORT}`;
const mainBase = `http://127.0.0.1:${MAIN_VITE_PORT}`;

fs.mkdirSync(outDir, { recursive: true });
const report = {
  startedAt: new Date().toISOString(),
  commit: process.env.QA_COMMIT || null,
  baseUrl: mainBase,
  authBaseUrl: authBase,
  qaDir,
  checks: {},
  consoleErrors: {},
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const t0 = Date.now();
const mark = (label) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${label}`);
const children = [];
const logStreams = [];

function startProcess(name, command, args, options) {
  const logPath = path.join(qaDir, `${name}.log`);
  const stream = fs.createWriteStream(logPath, { flags: 'w' });
  logStreams.push(stream);
  const useShell = process.platform === 'win32' && !/\.exe$/i.test(command) && command !== process.execPath;
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    shell: useShell,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => stream.write(chunk));
  child.stderr.on('data', (chunk) => stream.write(chunk));
  children.push(child);
  return child;
}

function stopChildren() {
  for (const child of children) {
    if (!child.pid) continue;
    try {
      if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      else child.kill('SIGTERM');
    } catch {}
  }
  for (const stream of logStreams) {
    try {
      stream.end();
    } catch {}
  }
}

function waitPort(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const attempt = () => {
      const socket = net.connect(port, '127.0.0.1');
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() > deadline) resolve(false);
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

function waitHttp(url, timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const attempt = async () => {
      try {
        const res = await fetch(url);
        if (res.status < 500) return resolve(true);
      } catch {}
      if (Date.now() > deadline) resolve(false);
      else setTimeout(attempt, 400);
    };
    attempt();
  });
}

function startMockServers() {
  const github = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${MOCK_GITHUB_PORT}`);
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'POST' && url.pathname === '/login/device/code') {
      json(200, {
        device_code: 'dev_r9_qa',
        user_code: 'ABCD-1234',
        verification_uri: 'https://github.com/login/device',
        expires_in: 900,
        interval: 30,
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/login/oauth/access_token') {
      json(200, { error: 'authorization_pending', error_description: 'The authorization request is still pending.' });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/issues') {
      const state = url.searchParams.get('state') || 'open';
      const all = [
        { number: 42, title: 'Add round-9 visual polish for the composer', state: 'open', draft: false, comments: 3, user: { login: 'qa-viewer', avatar_url: '' }, created_at: '2026-12-28T10:00:00Z', updated_at: '2026-12-30T09:00:00Z', html_url: 'https://github.com/qa-org/sample-app/pull/42', base: { ref: 'main', repo: { full_name: 'qa-org/sample-app' } }, head: { ref: 'feat/r9-visual' }, pull_request: {} },
        { number: 41, title: 'Fix session scroll jump on wheel', state: 'open', draft: false, comments: 1, user: { login: 'qa-viewer', avatar_url: '' }, created_at: '2026-12-27T10:00:00Z', updated_at: '2026-12-29T09:00:00Z', html_url: 'https://github.com/qa-org/sample-app/pull/41', base: { ref: 'main', repo: { full_name: 'qa-org/sample-app' } }, head: { ref: 'fix/scroll' }, pull_request: {} },
        { number: 40, title: 'Draft: directory tree rendering for tool cards', state: 'open', draft: true, comments: 0, user: { login: 'qa-viewer', avatar_url: '' }, created_at: '2026-12-26T10:00:00Z', updated_at: '2026-12-28T09:00:00Z', html_url: 'https://github.com/qa-org/sample-app/pull/40', base: { ref: 'main', repo: { full_name: 'qa-org/sample-app' } }, head: { ref: 'feat/dir-tree' }, pull_request: {} },
        { number: 39, title: 'Align model provider form fields', state: 'closed', draft: false, comments: 2, user: { login: 'qa-viewer', avatar_url: '' }, created_at: '2026-12-25T10:00:00Z', updated_at: '2026-12-27T09:00:00Z', html_url: 'https://github.com/qa-org/sample-app/pull/39', base: { ref: 'main', repo: { full_name: 'qa-org/sample-app' } }, head: { ref: 'fix/form' }, pull_request: {} },
        { number: 38, title: 'Animate disclosure panels with grid rows', state: 'closed', merged_at: '2026-12-26T12:00:00Z', draft: false, comments: 4, user: { login: 'qa-viewer', avatar_url: '' }, created_at: '2026-12-24T10:00:00Z', updated_at: '2026-12-26T09:00:00Z', html_url: 'https://github.com/qa-org/sample-app/pull/38', base: { ref: 'main', repo: { full_name: 'qa-org/sample-app' } }, head: { ref: 'feat/animation' }, pull_request: {} },
      ];
      json(200, state === 'all' ? all : all.filter((item) => (state === 'closed' ? item.state === 'closed' : item.state === 'open')));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/user') {
      json(200, { login: 'qa-viewer', id: 1, name: 'QA Viewer', avatar_url: '' });
      return;
    }
    json(200, {});
  });
  const llm = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${MOCK_LLM_PORT}`);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (url.pathname.endsWith('/models')) {
      res.end(
        JSON.stringify({
          object: 'list',
          data: [
            { id: 'gpt-4o-mini' },
            { id: 'gpt-4.1' },
            { id: 'o3-mini' },
            { id: 'gpt-4o' },
            { id: 'gpt-4.5-preview' },
          ],
        }),
      );
      return;
    }
    res.end(JSON.stringify({ ok: true }));
  });
  return Promise.all([
    new Promise((resolve) => github.listen(MOCK_GITHUB_PORT, '127.0.0.1', resolve)),
    new Promise((resolve) => llm.listen(MOCK_LLM_PORT, '127.0.0.1', resolve)),
  ]).then(() => ({ github, llm }));
}

function startStack(prefix, dbPath, backendPort, vitePort) {
  startProcess(`${prefix}-backend`, process.execPath, [path.join(repoRoot, 'node_modules/tsx/dist/cli.mjs'), 'backend/src/index.ts'], {
    cwd: repoRoot,
    env: {
      PORT: String(backendPort),
      DB_PATH: dbPath,
      GITHUB_OAUTH_CLIENT_ID: 'qa-placeholder-client-id',
      GITHUB_OAUTH_CLIENT_SECRET: 'qa-placeholder-secret',
      GITHUB_WEB_BASE_URL: `http://127.0.0.1:${MOCK_GITHUB_PORT}`,
      GITHUB_API_BASE_URL: `http://127.0.0.1:${MOCK_GITHUB_PORT}`,
    },
  });
  startProcess(`${prefix}-vite`, process.execPath, [path.join(repoRoot, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
    cwd: path.join(repoRoot, 'frontend'),
    env: { BACKEND_PORT: String(backendPort) },
  });
}

let socket;
let edgeChild = null;
let seq = 0;
const pending = new Map();
let logs = [];

async function connectEdge() {
  const edgeCandidates = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/microsoft-edge',
    '/usr/bin/google-chrome',
  ];
  const edge = edgeCandidates.find((p) => fs.existsSync(p));
  if (!edge) throw new Error('No Edge/Chrome executable found');
  const port = 9560 + Math.floor(Math.random() * 200);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r9final-cdp-'));
  edgeChild = startProcess('edge', edge, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1600,1000',
    'about:blank',
  ], { cwd: repoRoot, env: {} });
  let wsUrl = null;
  for (let i = 0; i < 80 && !wsUrl; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch {}
    if (!wsUrl) await sleep(250);
  }
  if (!wsUrl) throw new Error('CDP target not available');
  socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', reject);
  });
  socket.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Page.screencastFrame') {
      try {
        socket.send(JSON.stringify({ id: ++seq, method: 'Page.screencastFrameAck', params: { sessionId: msg.params.sessionId } }));
      } catch {}
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      logs.push(`exception: ${d.text} ${d.exception?.description ?? ''}`.trim());
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
}

function send(method, params = {}, timeoutMs = 30000) {
  seq += 1;
  const id = seq;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      mark(`CDP timeout: ${method} ${JSON.stringify(params).slice(0, 180)}`);
      resolve({ timeout: true, method });
    }, timeoutMs);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
}

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.timeout) throw new Error('CDP evaluate timeout');
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.exception?.description ?? res.result.exceptionDetails.text);
  return res.result?.result?.value;
}

async function navigate(url, waitMs = 2500) {
  logs = [];
  await send('Page.navigate', { url });
  await sleep(waitMs);
  try {
    await evaluate(HELPERS);
  } catch {}
}

async function shot(name) {
  let res = await send('Page.captureScreenshot', { format: 'png' }, 10000);
  for (let attempt = 0; attempt < 3 && !res.result?.data; attempt += 1) {
    await sleep(500);
    res = await send('Page.captureScreenshot', { format: 'png' }, 10000);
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

async function waitFor(expression, timeoutMs = 15000, intervalMs = 250) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(expression)) {
        try {
          await evaluate(HELPERS);
        } catch {}
        return true;
      }
    } catch {}
    await sleep(intervalMs);
  }
  return false;
}

function flushLogs(tag) {
  report.consoleErrors[tag] = logs.slice();
}

const HELPERS = `(() => {
  window.__r9 = {
    rect(el) {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    },
    squash(v) { return (v || '').replace(/\\s+/g, ' ').trim(); },
    byText(selector, text) {
      return [...document.querySelectorAll(selector)].find((el) => (el.innerText || el.textContent || '').includes(text)) || null;
    },
    setNativeValue(el, value) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    labelFor(text) {
      const label = [...document.querySelectorAll('label')].find((el) => (el.textContent || '').trim() === text);
      if (!label) return null;
      return label.htmlFor ? document.getElementById(label.htmlFor) : null;
    },
  };
  return true;
})()`;

async function runAuthChecks() {
  const checks = {};
  await connectEdge();
  await evaluate(HELPERS);
  await navigate(`${authBase}/sign-in`, 5000);
  const ready = await waitFor(`Boolean(document.querySelector('[data-testid="sign-in-page"]'))`, 20000);
  checks.loaded = ready;
  if (!ready) return { checks, failed: true };
  await evaluate(HELPERS);
  checks.idle = await evaluate(`(() => {
    const q = (s) => document.querySelector(s);
    const page = q('[data-testid="sign-in-page"]');
    const shell = q('[data-testid="auth-shell"]');
    const h1 = [...document.querySelectorAll('h1')].map((el) => ({ text: el.textContent.trim(), srOnly: el.classList.contains('sr-only'), visible: Boolean(el.offsetWidth || el.offsetHeight || el.getClientRects().length), rect: __r9.rect(el) }));
    const primary = q('[data-testid="sign-in-primary-device"]');
    const more = q('[data-testid="sign-in-more-options"]');
    const summary = more ? more.querySelector('summary') : null;
    const browserLogin = q('[data-testid="github-browser-login"]');
    const octocat = q('[data-testid="octocat-mark"], [data-testid="auth-shell"] svg[viewBox="0 0 16 16"], [data-testid="auth-brand-icon"]');
    const waves = q('[data-testid="auth-wave-backdrop"]');
    const svgs = document.querySelectorAll('svg').length;
    return {
      url: location.pathname,
      pageTestId: Boolean(page),
      shellTestId: Boolean(shell),
      shellRect: __r9.rect(shell || page?.firstElementChild),
      cardRect: __r9.rect(page?.querySelector('main')),
      h1,
      primary: primary ? { text: __r9.squash(primary.innerText), rect: __r9.rect(primary), visible: Boolean(primary.offsetWidth) } : null,
      primaryButtons: [...document.querySelectorAll('[data-testid="sign-in-page"] button, [data-testid="sign-in-page"] a[role="button"]')].map((el) => ({ text: __r9.squash(el.innerText), testid: el.getAttribute('data-testid'), variant: el.getAttribute('data-variant') || el.className.slice(0, 80) })).slice(0, 12),
      detailsMore: more ? { open: more.open, summaryText: summary?.textContent?.trim() ?? null } : null,
      browserLoginInMore: more && browserLogin ? more.contains(browserLogin) : false,
      browserLoginVisible: browserLogin ? Boolean(browserLogin.offsetWidth || browserLogin.offsetHeight) : false,
      octocat: octocat ? { tag: octocat.tagName, testid: octocat.getAttribute('data-testid'), rect: __r9.rect(octocat), viewBox: octocat.getAttribute('viewBox') } : null,
      wave: waves ? { children: waves.children.length, svgCount: waves.querySelectorAll('svg').length, rect: __r9.rect(waves), animation: getComputedStyle(waves).animationName } : null,
      svgCount: svgs,
      bodyText: __r9.squash(page?.innerText).slice(0, 500),
    };
  })()`);
  await shot('signin-light.png');

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await navigate(`${authBase}/sign-in`, 3500);
  await waitFor(`Boolean(document.querySelector('[data-testid="sign-in-page"]'))`, 15000);
  checks.darkTone = await evaluate(`({ tone: document.documentElement.getAttribute('data-theme-tone'), bg: getComputedStyle(document.body).backgroundColor })`);
  await shot('signin-dark.png');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${authBase}/sign-in`, 3500);
  await waitFor(`Boolean(document.querySelector('[data-testid="sign-in-page"]'))`, 15000);

  checks.moreOpened = await evaluate(`(() => {
    const more = document.querySelector('[data-testid="sign-in-more-options"]');
    if (!more) return null;
    more.open = true;
    const browserLogin = document.querySelector('[data-testid="github-browser-login"]');
    return {
      open: more.open,
      text: __r9.squash(more.innerText).slice(0, 400),
      browserLoginVisible: browserLogin ? Boolean(browserLogin.offsetWidth || browserLogin.offsetHeight) : false,
    };
  })()`);
  await sleep(400);
  await shot('signin-more-options.png');

  checks.clickPrimary = await evaluate(`(() => {
    const btn = document.querySelector('[data-testid="sign-in-primary-device"]');
    if (btn) { btn.click(); return { clicked: true, via: 'sign-in-primary-device' }; }
    const more = document.querySelector('[data-testid="sign-in-more-options"]');
    if (more) more.open = true;
    const fallback = [...document.querySelectorAll('button')].find((el) => /sign in with device code/i.test(el.textContent || ''));
    if (fallback) { fallback.click(); return { clicked: true, via: 'fallback-device-button', primaryMissing: true }; }
    return { clicked: false, error: 'device-code CTA missing' };
  })()`);
  const codeReady = await waitFor(`document.body.innerText.includes('ABCD-1234')`, 15000);
  checks.deviceCode = await evaluate(`(() => {
    const root = document.querySelector('[data-testid="account-device-view"], [data-testid="device-code-card"]')?.closest('div[class]') || document.body;
    const text = __r9.squash(document.body.innerText);
    const steps = [1, 2, 3].map((n) => {
      const el = document.querySelector('[data-testid="device-code-step-' + n + '"]');
      return el ? { n, text: __r9.squash(el.innerText).slice(0, 80), rect: __r9.rect(el) } : null;
    });
    const card = document.querySelector('[data-testid="device-code-card"]');
    const copy = document.querySelector('[data-testid="device-code-copy"], [data-testid="device-code-copy-link"]');
    const open = document.querySelector('[data-testid="device-code-open"]');
    const status = document.querySelector('[data-testid="device-code-status"]');
    return {
      hasCode: text.includes('ABCD-1234'),
      viewTestIds: [...new Set([...document.querySelectorAll('[data-testid]')].map((el) => el.getAttribute('data-testid')).filter((id) => /device|sign-in/.test(id)))],
      steps,
      card: card ? { rect: __r9.rect(card), text: __r9.squash(card.innerText).slice(0, 120) } : null,
      copyLink: copy ? { text: __r9.squash(copy.innerText || copy.getAttribute('aria-label')), rect: __r9.rect(copy) } : null,
      openButton: open ? { text: __r9.squash(open.innerText || open.getAttribute('aria-label')) } : null,
      statusText: status ? __r9.squash(status.innerText) : null,
      headingText: __r9.squash(document.querySelector('h1, h2')?.innerText || ''),
      bodyText: text.slice(0, 600),
    };
  })()`);
  checks.codeReady = codeReady;
  await shot('device-code.png');
  flushLogs('auth');
  checks.consoleErrors = logs.slice();
  await disconnectEdge();
  return { checks, failed: false };
}

async function disconnectEdge() {
  try {
    socket?.close();
  } catch {}
  socket = null;
  if (edgeChild?.pid) {
    try {
      if (process.platform === 'win32') spawn('taskkill', ['/PID', String(edgeChild.pid), '/T', '/F'], { stdio: 'ignore' });
      else edgeChild.kill('SIGTERM');
    } catch {}
  }
  edgeChild = null;
  await sleep(1200);
}

async function runMainChecks() {
  const checks = {};
  if (!socket) await connectEdge();

  await navigate(`${mainBase}/sign-in`, 3500);
  await evaluate(HELPERS);
  checks.signInRedirect = await evaluate(`({ pathname: location.pathname, search: location.search, hasSignInPage: Boolean(document.querySelector('[data-testid="sign-in-page"]')) })`);

  await navigate(`${mainBase}/settings`, 4500);
  mark('settings: wait');
  const settingsReady = await waitFor(`Boolean(document.querySelector('nav[aria-label="Settings"]'))`, 20000);
  mark(`settings: ready=${settingsReady}`);
  checks.settingsLoaded = settingsReady;
  if (settingsReady) {
    await evaluate(HELPERS);
    await sleep(600);
    checks.sidebar = await evaluate(`(() => {
      const nav = document.querySelector('nav[aria-label="Settings"]');
      if (!nav) return null;
      const list = nav.querySelector('ul');
      const items = list ? [...list.querySelectorAll('li')].map((li) => {
        const button = li.querySelector('button, a') || li.firstElementChild;
        const iconSlot = button ? [...button.children].find((c) => c.tagName === 'SPAN' && c.querySelector('svg')) || button.querySelector('svg')?.parentElement : null;
        const icon = button ? button.querySelector('svg') : null;
        const label = button ? [...button.children].find((c) => c.tagName === 'SPAN' && !c.querySelector('svg') && (c.textContent || '').trim().length > 0) : null;
        return {
          text: __r9.squash(button?.innerText || li.innerText).slice(0, 40),
          rowRect: __r9.rect(button),
          rowClass: typeof button?.className === 'string' ? button.className : '',
          iconSlotRect: __r9.rect(iconSlot),
          iconRect: __r9.rect(icon),
          iconSlotClass: typeof iconSlot?.className === 'string' ? iconSlot.className : '',
          labelRect: __r9.rect(label),
          labelX: label ? Math.round(label.getBoundingClientRect().left) : null,
          iconX: iconSlot ? Math.round(iconSlot.getBoundingClientRect().left) : null,
          gap: iconSlot && label ? Math.round(label.getBoundingClientRect().left - iconSlot.getBoundingClientRect().right) : null,
          top: button ? Math.round(button.getBoundingClientRect().top) : null,
          height: button ? Math.round(button.getBoundingClientRect().height) : null,
        };
      }) : [];
      const tops = items.map((i) => i.top).filter((v) => v !== null);
      const deltas = tops.slice(1).map((t, i) => Math.round((t - tops[i]) * 10) / 10);
      const iconSizes = items.map((i) => (i.iconRect ? [i.iconRect.width, i.iconRect.height] : null));
      const heights = [...new Set(items.map((i) => i.height))];
      const rowClasses = [...new Set(items.map((i) => i.rowClass))];
      const slotClasses = [...new Set(items.map((i) => i.iconSlotClass))];
      return { count: items.length, items: items.slice(0, 20), rowPitchDeltas: deltas, heights, rowClasses, slotClasses, iconSizes };
    })()`);
    mark('settings: sidebar measured');
    await shot('settings-sidebar.png');
    mark('settings: sidebar shot');

    checks.openModelProviders = await evaluate(`(() => {
      const nav = document.querySelector('nav[aria-label="Settings"]');
      const btn = [...(nav?.querySelectorAll('button, a') || [])].find((el) => /model providers/i.test(el.textContent || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    mark('settings: clicked model providers');
    const mpReady = await waitFor(`Boolean(document.querySelector('[data-testid="model-providers-panel"], [data-testid="model-providers-settings"]'))`, 12000);
    mark(`settings: mp ready=${mpReady}`);
    checks.modelProvidersLoaded = mpReady;
    if (mpReady) {
      await sleep(600);
      await evaluate(`(() => {
        const btn = [...document.querySelectorAll('button')].find((el) => (el.textContent || '').trim() === 'Add provider');
        if (btn) btn.click();
      })()`);
      mark('settings: clicked add provider');
      const formReady = await waitFor(`Boolean(document.querySelector('[data-testid="model-provider-form"]'))`, 8000);
      mark(`settings: form ready=${formReady}`);
      checks.providerFormOpened = formReady;
      if (formReady) {
        await evaluate(HELPERS);
        await sleep(300);
        checks.providerForm = await evaluate(`(() => {
          const form = document.querySelector('[data-testid="model-provider-form"]');
          const displayLabel = [...form.querySelectorAll('label')].find((el) => (el.textContent || '').trim() === 'Display name');
          const displayInput = displayLabel ? (displayLabel.htmlFor ? document.getElementById(displayLabel.htmlFor) : displayLabel.parentElement.querySelector('input')) : null;
          const selectEl = form.querySelector('select, [role="combobox"]');
          const kindLabel = [...form.querySelectorAll('label')].find((el) => /add model provider|provider/i.test((el.textContent || '').trim()) && el !== displayLabel);
          const selectControl = selectEl || (kindLabel ? (kindLabel.htmlFor ? document.getElementById(kindLabel.htmlFor) : null) : null) || form.querySelector('[aria-label="Add model provider"]');
          const desc = form.querySelector('[data-testid="model-provider-kind-description"]');
          const gridEl = form.querySelector('.grid');
          const grid = form.querySelector('.grid');
          const gridChildren = grid ? [...grid.children].filter((el) => el.tagName !== 'LABEL' || el.querySelector('input,select')).map((el) => ({ tag: el.tagName, rect: __r9.rect(el), text: __r9.squash(el.innerText || el.textContent).slice(0, 40) })) : [];
          const a = displayInput?.getBoundingClientRect();
          const b = selectControl?.getBoundingClientRect();
          return {
            displayLabelRect: __r9.rect(displayLabel),
            displayInputRect: __r9.rect(displayInput),
            selectRect: __r9.rect(selectControl),
            selectTag: selectControl?.tagName ?? null,
            selectLabelText: kindLabel?.textContent?.trim() ?? selectControl?.getAttribute('aria-label') ?? null,
            topDiff: a && b ? Math.round((b.top - a.top) * 10) / 10 : null,
            heightDiff: a && b ? Math.round((b.height - a.height) * 10) / 10 : null,
            horizontalGap: a && b ? Math.round(b.left - a.right) : null,
            descriptionRect: __r9.rect(desc),
            descriptionText: __r9.squash(desc?.innerText || ''),
            descriptionInGridCell: desc && gridEl ? gridEl.contains(desc) : null,
            descriptionBelowGrid: desc && gridEl ? Math.round(desc.getBoundingClientRect().top - gridEl.getBoundingClientRect().bottom) : null,
            descriptionOverlapsSelect: desc && selectControl ? !(desc.getBoundingClientRect().right <= b.left || b.right <= desc.getBoundingClientRect().left || desc.getBoundingClientRect().bottom <= b.top || b.bottom <= desc.getBoundingClientRect().top) : null,
            gridClass: grid?.className ?? null,
            gridChildren,
            formRect: __r9.rect(form),
            formText: __r9.squash(form.innerText).slice(0, 400),
          };
        })()`);
        mark('settings: form measured');
        await shot('model-provider-form.png');
        mark('settings: form shot');

        checks.catalogPrepare = await evaluate(`(() => {
          const form = document.querySelector('[data-testid="model-provider-form"]');
          const label = [...form.querySelectorAll('label')].find((el) => (el.textContent || '').trim() === 'Base URL');
          const input = label ? (label.htmlFor ? document.getElementById(label.htmlFor) : label.parentElement.querySelector('input')) : null;
          if (input) __r9.setNativeValue(input, 'http://127.0.0.1:${MOCK_LLM_PORT}/v1');
          const btn = [...form.querySelectorAll('button')].find((el) => /refresh catalog/i.test(el.textContent || ''));
          if (btn) btn.click();
          return { filledBaseUrl: Boolean(input), clickedRefresh: Boolean(btn) };
        })()`);
        mark('settings: clicked refresh catalog');
        const dialogOpen = await waitFor(`Boolean(document.querySelector('[data-testid="model-catalog-dialog"]'))`, 15000);
        mark(`settings: catalog dialog=${dialogOpen}`);
        checks.catalogDialogOpened = dialogOpen;
        if (dialogOpen) {
          await sleep(500);
          checks.catalogDefault = await evaluate(`(() => {
            const dialog = document.querySelector('[data-testid="model-catalog-dialog"]');
            const items = [...dialog.querySelectorAll('[data-testid="model-catalog-item"]')];
            const checked = items.filter((el) => { const cb = el.matches('input') ? el : el.querySelector('input[type="checkbox"]'); return cb ? cb.checked : el.getAttribute('aria-checked') === 'true'; });
            return {
              itemCount: items.length,
              checkedCount: checked.length,
              countText: __r9.squash(dialog.querySelector('[data-testid="model-catalog-count"]')?.innerText || ''),
              buttons: [...dialog.querySelectorAll('button')].map((el) => ({ text: __r9.squash(el.innerText), testid: el.getAttribute('data-testid') })).slice(0, 12),
              searchPlaceholder: dialog.querySelector('input')?.getAttribute('placeholder') ?? null,
              heading: __r9.squash(dialog.querySelector('h2, h3, [role="heading"]')?.innerText || ''),
              itemTexts: items.map((el) => __r9.squash(el.closest('label')?.innerText || el.innerText).slice(0, 40)),
            };
          })()`);
          await shot('model-catalog-dialog.png');

          checks.catalogSearch = await evaluate(`(() => {
            const dialog = document.querySelector('[data-testid="model-catalog-dialog"]');
            const search = dialog.querySelector('[data-testid="model-catalog-search"]') || dialog.querySelector('input[type="search"], input[type="text"], input:not([type])');
            if (!search) return { ok: false, error: 'search input missing' };
            __r9.setNativeValue(search, 'mini');
            return { ok: true };
          })()`);
          await sleep(400);
          checks.catalogFiltered = await evaluate(`(() => {
            const dialog = document.querySelector('[data-testid="model-catalog-dialog"]');
            const items = [...dialog.querySelectorAll('[data-testid="model-catalog-item"]')];
            return { itemCount: items.length, itemTexts: items.map((el) => __r9.squash(el.closest('label')?.innerText || el.innerText).slice(0, 40)), countText: __r9.squash(dialog.querySelector('[data-testid="model-catalog-count"]')?.innerText || '') };
          })()`);
          await shot('model-catalog-filtered.png');

          await evaluate(`(() => { const d = document.querySelector('[data-testid="model-catalog-dialog"]'); const b = d?.querySelector('[data-testid="model-catalog-clear-all"]') || [...d.querySelectorAll('button')].find((el) => /clear all/i.test(el.textContent || '')); if (b) b.click(); })()`);
          await sleep(300);
          checks.catalogAfterClearAll = await evaluate(`(() => {
            const dialog = document.querySelector('[data-testid="model-catalog-dialog"]');
            const items = [...dialog.querySelectorAll('[data-testid="model-catalog-item"]')];
            const checked = items.filter((el) => { const cb = el.matches('input') ? el : el.querySelector('input[type="checkbox"]'); return cb ? cb.checked : el.getAttribute('aria-checked') === 'true'; });
            return { checkedCount: checked.length, countText: __r9.squash(dialog.querySelector('[data-testid="model-catalog-count"]')?.innerText || '') };
          })()`);
          await shot('model-catalog-cleared.png');

          await evaluate(`(() => { const d = document.querySelector('[data-testid="model-catalog-dialog"]'); const b = d?.querySelector('[data-testid="model-catalog-select-all"]') || [...d.querySelectorAll('button')].find((el) => /select all/i.test(el.textContent || '')); if (b) b.click(); })()`);
          await sleep(300);
          checks.catalogAfterSelectAll = await evaluate(`(() => {
            const dialog = document.querySelector('[data-testid="model-catalog-dialog"]');
            const items = [...dialog.querySelectorAll('[data-testid="model-catalog-item"]')];
            const checked = items.filter((el) => { const cb = el.matches('input') ? el : el.querySelector('input[type="checkbox"]'); return cb ? cb.checked : el.getAttribute('aria-checked') === 'true'; });
            return { checkedCount: checked.length, countText: __r9.squash(dialog.querySelector('[data-testid="model-catalog-count"]')?.innerText || '') };
          })()`);

          const readModelsValue = `(() => {
            const form = document.querySelector('[data-testid="model-provider-form"]');
            const label = [...(form?.querySelectorAll('label') || [])].find((el) => (el.textContent || '').trim() === 'Models');
            const ta = label ? (label.htmlFor ? document.getElementById(label.htmlFor) : label.parentElement.querySelector('textarea')) : form?.querySelector('textarea');
            return { dialogClosed: !document.querySelector('[data-testid="model-catalog-dialog"]'), modelsValue: ta?.value ?? null };
          })()`;
          await evaluate(`(() => { const b = document.querySelector('[data-testid="model-catalog-cancel"]'); if (b) b.click(); })()`);
          await sleep(500);
          checks.catalogCancel = await evaluate(readModelsValue);
          // Confirm path: reopen, clear all, pick one model, confirm and verify the Models textarea order.
          await evaluate(`(() => {
            const form = document.querySelector('[data-testid="model-provider-form"]');
            const btn = [...form.querySelectorAll('button')].find((el) => /refresh catalog/i.test(el.textContent || ''));
            if (btn) btn.click();
          })()`);
          const reopened = await waitFor(`Boolean(document.querySelector('[data-testid="model-catalog-dialog"]'))`, 12000);
          checks.catalogReopened = reopened;
          if (reopened) {
            await sleep(400);
            await evaluate(`(() => {
              const clear = document.querySelector('[data-testid="model-catalog-clear-all"]');
              if (clear && !clear.disabled) clear.click();
            })()`);
            await sleep(300);
            checks.catalogAfterClearAllUnfiltered = await evaluate(`(() => {
              const dialog = document.querySelector('[data-testid="model-catalog-dialog"]');
              const items = [...dialog.querySelectorAll('[data-testid="model-catalog-item"]')];
              return { checkedCount: items.filter((el) => el.checked).length, countText: __r9.squash(dialog.querySelector('[data-testid="model-catalog-count"]')?.innerText || '') };
            })()`);
            await evaluate(`(() => {
              const items = [...document.querySelectorAll('[data-testid="model-catalog-item"]')];
              const target = items.find((el) => /gpt-4o-mini/.test(el.closest('label')?.innerText || ''));
              if (target && !target.checked) target.click();
            })()`);
            await sleep(300);
            await evaluate(`(() => { const b = document.querySelector('[data-testid="model-catalog-confirm"]'); if (b) b.click(); })()`);
            await sleep(600);
            checks.catalogConfirm = await evaluate(readModelsValue);
          }
        }
      }
    }
    mark('settings: done');
    flushLogs('settings');
  }

  // Conversation page: status bar, row fidelity, directory tree, composer.
  mark('chat: navigate');
  await navigate(`${mainBase}/chats/sess_r9_chat`, 5000);
  const chatReady = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"], [data-testid="conversation-timeline"]'))`, 20000);
  checks.chatLoaded = chatReady;
  if (chatReady) {
    await evaluate(HELPERS);
    await sleep(900);
    checks.chat = await evaluate(`(() => {
      const q = (s) => document.querySelector(s);
      const qa = (s) => [...document.querySelectorAll(s)];
      const body = q('[data-testid="conversation-body"]');
      const bar = q('[data-testid="conversation-status-bar"]');
      const copyButtons = qa('button[aria-label="Copy assistant message"], button[aria-label*="Copy" i]').map((el) => ({ aria: el.getAttribute('aria-label'), testid: el.getAttribute('data-testid'), rect: __r9.rect(el), parentTestid: el.parentElement?.getAttribute('data-testid') || null }));
      const rows = qa('[data-testid="conversation-message-row"]');
      const assistantActionCount = qa('[data-testid="assistant-message-actions"]').length;
      const times = qa('time').map((el) => ({ text: __r9.squash(el.textContent), rect: __r9.rect(el), parentTestid: el.parentElement?.getAttribute('data-testid') || null, rowTop: el.closest('[data-testid="conversation-message-row"]')?.getBoundingClientRect().top ?? null }));
      const thought = qa('*').filter((el) => el.children.length === 0 && /^(Thought for \\d+s|Thinking|Thinking…)$/.test(__r9.squash(el.innerText))).map((el) => ({ text: __r9.squash(el.innerText), rect: __r9.rect(el), className: el.className, parentText: __r9.squash(el.parentElement?.innerText).slice(0, 80) }));
      const groups = qa('[data-testid="tool-call-group"]').map((g) => ({ text: __r9.squash(g.innerText).slice(0, 160), rect: __r9.rect(g) }));
      const listDir = qa('[data-testid="view-tool-call"], [data-testid="tool-call-row"], [data-testid="list-dir-tool-call"]').map((el) => ({ testid: el.getAttribute('data-testid'), text: __r9.squash(el.innerText).slice(0, 140), hasTree: Boolean(el.querySelector('[data-testid="directory-tree"]')), hasListing: Boolean(el.querySelector('[data-testid="directory-listing"]')) }));
      const tree = q('[data-testid="directory-tree"]');
      const createCard = qa('[data-testid$="-tool-call"], [data-testid="tool-call-row"]').find((el) => /Create index\\.html/i.test(el.innerText || ''));
      const stat = createCard ? __r9.squash(createCard.innerText).slice(0, 220) : null;
      const createCopyButtons = createCard ? createCard.querySelectorAll('button[aria-label*="Copy" i], [data-testid="write-copy-button"], [data-testid="tool-card-copy"]').length : null;
      const assistantRows = rows.filter((el) => !el.querySelector('[data-testid="user-message-bubble"]'));
      const blankPara = assistantRows.map((el) => ({ br: el.querySelectorAll('br').length, p: el.querySelectorAll('p').length, emptyParas: [...el.querySelectorAll('p')].filter((p) => !(p.textContent || '').trim()).length, text: __r9.squash(el.innerText).slice(0, 160), html: el.innerHTML.length }));
      return {
        hasBar: Boolean(bar),
        barText: bar ? __r9.squash(bar.innerText) : null,
        barTestIds: bar ? [...bar.querySelectorAll('[data-testid]')].map((el) => el.getAttribute('data-testid')) : [],
        bodyHasUuidLike: /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i.test(body?.innerText || '') || /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i.test(bar?.innerText || ''),
        noModelText: /\\/No model|No model/i.test(bar?.innerText || ''),
        modelButton: (() => { const el = q('[data-testid="conversation-status-model-button"]'); return el ? { text: __r9.squash(el.innerText), rect: __r9.rect(el) } : null; })(),
        contextRing: (() => { const el = q('[data-testid="status-context-ring"]'); return el ? { aria: el.getAttribute('aria-label'), rect: __r9.rect(el) } : null; })(),
        copyButtons,
        copyCount: copyButtons.length,
        assistantTexts: assistantRows.length,
        assistantActionCount,
        rowCount: rows.length,
        times,
        thought,
        groups,
        listDirCards: listDir,
        tree: tree ? { text: __r9.squash(tree.innerText).slice(0, 400), nodes: tree.querySelectorAll('li, [role="treeitem"], [data-testid^="directory-node"]').length, rect: __r9.rect(tree) } : null,
        createCard: stat,
        createCopyButtons,
        assistantParagraphs: blankPara,
        bodyTextSample: __r9.squash(body?.innerText).slice(0, 700),
      };
    })()`);

    // Context ring popover + model menu (if the round-9 status bar is present).
    await evaluate(`(() => { const el = document.querySelector('[data-testid="status-context-ring"]'); if (el) el.click(); })()`);
    await sleep(500);
    checks.contextPopover = await evaluate(`(() => {
      const pop = document.querySelector('[data-testid="status-context-popover"]');
      return pop ? { text: __r9.squash(pop.innerText).slice(0, 400), rect: __r9.rect(pop), role: pop.getAttribute('role') } : null;
    })()`);
    await shot('status-bar-context.png');
    await evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); const b = document.querySelector('[data-testid="status-context-ring"]'); if (b) b.click(); })()`);
    await sleep(300);
    await evaluate(`(() => { const b = document.querySelector('[data-testid="conversation-status-model-button"]'); if (b) b.click(); })()`);
    await sleep(500);
    checks.modelMenu = await evaluate(`(() => {
      const menu = document.querySelector('[data-testid="conversation-status-model-menu"]');
      if (!menu) return null;
      return {
        role: menu.getAttribute('role'),
        text: __r9.squash(menu.innerText).slice(0, 400),
        items: [...menu.querySelectorAll('[role="menuitemradio"], [role="menuitem"], button')].map((el) => ({ text: __r9.squash(el.innerText).slice(0, 60), role: el.getAttribute('role'), checked: el.getAttribute('aria-checked') })).slice(0, 12),
        rect: __r9.rect(menu),
      };
    })()`);
    await shot('status-bar-model-menu.png');
    // Round-10 first-level menu: open the Model submenu (search + model list) and the Effort/Context rows.
    checks.modelSubmenu = await evaluate(`(async () => {
      const menu = document.querySelector('[data-testid="conversation-status-model-menu"]');
      const modelRow = menu?.querySelector('[data-testid="conversation-status-menu-model"]') || [...(menu?.querySelectorAll('[role="menuitem"], button') || [])].find((el) => /^Model\b/.test(__r9.squash(el.innerText || '')));
      if (!modelRow) return null;
      modelRow.click();
      await new Promise((r) => setTimeout(r, 500));
      const sub = document.querySelector('[data-testid="conversation-status-model-submenu"]');
      if (!sub) return { opened: false };
      const options = [...sub.querySelectorAll('[role="menuitemradio"]')];
      return {
        opened: true,
        rect: __r9.rect(sub),
        searchTestId: Boolean(sub.querySelector('[data-testid="conversation-status-model-search"]')),
        placeholder: sub.querySelector('input')?.getAttribute('placeholder') ?? null,
        optionCount: options.length,
        options: options.map((el) => ({ text: __r9.squash(el.innerText).slice(0, 50), checked: el.getAttribute('aria-checked') })),
      };
    })()`);
    await shot('status-bar-model-submenu.png');
    await evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.body.click(); })()`);
    await sleep(300);

    // Tool group expanded (animation + directory tree).
    await send('Page.startScreencast', { format: 'jpeg', quality: 20, everyNthFrame: 1 });
    checks.animation = await evaluate(`(async () => {
      const header = document.querySelector('[data-testid="tool-call-group-header"]');
      if (!header) return null;
      header.scrollIntoView({ block: 'start' });
      const read = () => {
        const panel = document.querySelector('[data-testid="tool-call-group-panel"]');
        const grid = panel
          ? panel.closest('[data-collapsible-panel-clip-state]')
          : document.querySelector('[data-collapsible-panel-clip-state]');
        const cs = grid ? getComputedStyle(grid) : null;
        const inner = grid ? grid.firstElementChild : null;
        return {
          mounted: Boolean(grid),
          clipState: grid?.getAttribute('data-collapsible-panel-clip-state') ?? null,
          gridClass: grid ? grid.className : null,
          inlineRows: grid ? grid.style.gridTemplateRows : null,
          computedRows: cs?.gridTemplateRows ?? null,
          transitionProperty: cs?.transitionProperty ?? null,
          transitionDuration: cs?.transitionDuration ?? null,
          innerClass: inner ? inner.className : null,
          panelHeight: panel ? Math.round(panel.getBoundingClientRect().height) : null,
          chevronClass: header.querySelector('[data-testid="tool-call-group-status-icon"]')?.className ?? null,
          expanded: header.getAttribute('aria-expanded'),
        };
      };
      const before = read();
      if (header.getAttribute('aria-expanded') !== 'true') header.click();
      await new Promise((r) => setTimeout(r, 40));
      const at40 = read();
      await new Promise((r) => setTimeout(r, 80));
      const at120 = read();
      await new Promise((r) => setTimeout(r, 450));
      const at570 = read();
      await new Promise((r) => setTimeout(r, 400));
      const at970 = read();
      if (header.getAttribute('aria-expanded') === 'true') header.click();
      await new Promise((r) => setTimeout(r, 60));
      const closing60 = read();
      await new Promise((r) => setTimeout(r, 400));
      const closedAfter = read();
      if (header.getAttribute('aria-expanded') !== 'true') header.click();
      await new Promise((r) => setTimeout(r, 420));
      const gridRulePresent = [...document.styleSheets].some((sheet) => {
        try {
          return [...sheet.cssRules].some((rule) => (rule.cssText || '').includes('grid-template-rows'));
        } catch {
          return false;
        }
      });
      return { before, at40, at120, at570, at970, closing60, closedAfter, gridRulePresent };
    })()`);
    await send('Page.stopScreencast');
    await sleep(600);
    await evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-disclosure-row-button]')];
      const list = rows.find((el) => /List dir/i.test(el.innerText || ''));
      if (list && list.getAttribute('aria-expanded') !== 'true') list.click();
    })()`);
    await sleep(600);
    checks.afterExpand = await evaluate(`(() => {
      const tree = document.querySelector('[data-testid="directory-tree"]');
      const create = [...document.querySelectorAll('[data-disclosure-row-button]')].find((el) => /Create index\\.html/i.test(el.innerText || ''));
      if (create && create.getAttribute('aria-expanded') !== 'true') create.click();
      return {
        tree: tree ? { text: __r9.squash(tree.innerText).slice(0, 500), nodes: tree.querySelectorAll('li, [role="treeitem"], [data-testid^="directory-node"]').length, rect: __r9.rect(tree) } : null,
        hasTree: Boolean(tree),
      };
    })()`);
    await sleep(500);
    checks.createCardAfter = await evaluate(`(() => {
      const card = [...document.querySelectorAll('[data-testid$="-tool-call"], [data-testid="tool-call-row"]')].find((el) => /Create index\\.html/i.test(el.innerText || ''));
      if (!card) return null;
      return {
        text: __r9.squash(card.innerText).slice(0, 260),
        hasPlus93: /\\+\\s*93/.test(card.innerText || ''),
        copyControls: [...card.querySelectorAll('button')].filter((el) => /copy/i.test(el.getAttribute('aria-label') || el.textContent || '') || /copy/i.test(el.getAttribute('data-testid') || '')).map((el) => ({ testid: el.getAttribute('data-testid'), aria: el.getAttribute('aria-label'), text: __r9.squash(el.innerText) })),
      };
    })()`);
    await shot('chat-tools-expanded.png');
    checks.animationAfterPaint = await evaluate(`(() => {
      const panel = document.querySelector('[data-testid="tool-call-group-panel"]');
      const grid = panel?.closest('[data-collapsible-panel-clip-state]');
      const cs = grid ? getComputedStyle(grid) : null;
      return grid ? { inlineRows: grid.style.gridTemplateRows, computedRows: cs?.gridTemplateRows ?? null, clipState: grid.getAttribute('data-collapsible-panel-clip-state') } : null;
    })()`);
    await evaluate(`(() => { document.querySelector('[data-testid="conversation-status-bar"]')?.scrollIntoView({ block: 'end' }); })()`);
    await sleep(400);
    await shot('chat.png');

    // Composer surface.
    checks.composer = await evaluate(`(() => {
      const q = (s) => document.querySelector(s);
      const area = q('[data-testid="conversation-composer-area"]');
      const scope = area || document;
      const textarea = scope.querySelector('textarea[aria-label], textarea');
      const placeholder = scope.querySelector('[data-testid="composer-placeholder"]');
      const btn = (sel) => { const el = scope.querySelector(sel); return el ? { aria: el.getAttribute('aria-label'), text: __r9.squash(el.innerText), rect: __r9.rect(el), bg: getComputedStyle(el).backgroundColor, disabled: el.disabled === true } : null; };
      return {
        found: Boolean(textarea),
        tag: textarea?.tagName ?? null,
        textareaAriaLabel: textarea?.getAttribute('aria-label') ?? null,
        placeholderText: placeholder ? __r9.squash(placeholder.innerText || placeholder.textContent) : null,
        placeholderTestId: Boolean(placeholder),
        mentionButton: btn('[data-testid="composer-mention-button"]'),
        voiceButton: btn('[data-testid="composer-voice-button"]'),
        sendButton: (() => { const el = [...scope.querySelectorAll('button')].find((b) => /^(Run|Send|Stop)$/i.test(__r9.squash(b.getAttribute('aria-label') || b.innerText))); return el ? { aria: el.getAttribute('aria-label'), rect: __r9.rect(el), bg: getComputedStyle(el).backgroundColor, radius: getComputedStyle(el).borderRadius } : null; })(),
        chips: [...scope.querySelectorAll('[data-testid="background-activity-pill"], [data-testid="artifact-files-pill"], [data-testid="composer-chips"]')].map((el) => ({ testid: el.getAttribute('data-testid'), text: __r9.squash(el.innerText) })),
        addContextButton: (() => { const el = scope.querySelector('[aria-label="Add context"]'); return el ? { aria: el.getAttribute('aria-label'), rect: __r9.rect(el) } : null; })(),
        modelButton: (() => { const el = scope.querySelector('[data-testid="composer-model-button"]'); return el ? { aria: el.getAttribute('aria-label'), text: __r9.squash(el.innerText), rect: __r9.rect(el) } : null; })(),
        footer: scope.querySelector('[data-testid="composer-footer"]') ? __r9.squash(scope.querySelector('[data-testid="composer-footer"]').innerText) : null,
      };
    })()`);
    checks.typeMention = await evaluate(`(() => {
      const area = document.querySelector('[data-testid="conversation-composer-area"]') || document;
      const textarea = area.querySelector('textarea');
      if (!textarea) return { ok: false, error: 'composer textarea missing' };
      textarea.focus();
      __r9.setNativeValue(textarea, '@');
      return { ok: true };
    })()`);
    await sleep(1000);
    checks.libraryMenuDirect = await evaluate(`(() => {
      const menu = document.querySelector('[data-testid="library-menu"], [role="listbox"]');
      if (!menu) return null;
      const options = [...menu.querySelectorAll('[role="option"]')];
      return {
        text: __r9.squash(menu.innerText).slice(0, 400),
        optionCount: options.length,
        options: options.slice(0, 12).map((el) => ({ text: __r9.squash(el.innerText).slice(0, 60), iconKind: el.querySelector('[data-file-icon-kind]')?.getAttribute('data-file-icon-kind') ?? null })),
        hasCustomScrollbar: Boolean(document.querySelector('[data-testid="custom-scrollbar-thumb"]')),
        rect: __r9.rect(menu),
      };
    })()`);
    await shot('composer-library.png');
    flushLogs('chat');
  }

  // Library with workspace files: open the workspace page (sets activeWorkspaceId), then SPAs to a session.
  mark('library-workspace: navigate workspace');
  await navigate(`${mainBase}/workspaces/ws_r9_1t`, 4500);
  await sleep(2000);
  checks.libraryWorkspaceSpa = await evaluate(`(async () => {
    history.pushState({}, '', '/chats/sess_r9_chat');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await new Promise((r) => setTimeout(r, 2000));
    return { pathname: location.pathname, hasComposer: Boolean(document.querySelector('[data-testid="conversation-composer-area"]')) };
  })()`);
  await sleep(1500);
  await evaluate(`(() => {
    const area = document.querySelector('[data-testid="conversation-composer-area"]') || document;
    const textarea = area.querySelector('textarea');
    if (textarea) { textarea.focus(); __r9.setNativeValue(textarea, '@'); }
  })()`);
  await sleep(1800);
  checks.libraryMenuWorkspace = await evaluate(`(() => {
    const menu = document.querySelector('[data-testid="library-menu"], [role="listbox"]');
    if (!menu) return null;
    const options = [...menu.querySelectorAll('[role="option"]')];
    return {
      text: __r9.squash(menu.innerText).slice(0, 500),
      optionCount: options.length,
      options: options.slice(0, 16).map((el) => ({ text: __r9.squash(el.innerText).slice(0, 60), iconKind: el.querySelector('[data-file-icon-kind]')?.getAttribute('data-file-icon-kind') ?? null })),
      hasCustomScrollbar: Boolean(document.querySelector('[data-testid="custom-scrollbar-thumb"]')),
      rect: __r9.rect(menu),
    };
  })()`);
  await shot('composer-library-workspace.png');

  // Long conversation wheel scroll check.
  mark('scroll: navigate');
  await navigate(`${mainBase}/chats/sess_r9_scroll`, 5000);
  const scrollReady = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]'))`, 20000);
  mark(`scroll: ready=${scrollReady}`);
  checks.scrollLoaded = scrollReady;
  if (scrollReady) {
    await evaluate(HELPERS);
    await sleep(800);
    checks.scrollSetup = await evaluate(`(() => {
      const scroller = [...document.querySelectorAll('*')].find((el) => { const cs = getComputedStyle(el); return (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 80; }) || document.querySelector('[data-testid="conversation-body"]');
      if (!scroller) return null;
      scroller.setAttribute('data-r9-scroller', '1');
      scroller.scrollTop = 0;
      return { scrollHeight: scroller.scrollHeight, clientHeight: scroller.clientHeight, scrollTop: scroller.scrollTop, selection: getSelection()?.toString() || '' };
    })()`);
    await sleep(300);
    mark('scroll: setup done');
    const box = await evaluate(`(() => { const el = document.querySelector('[data-r9-scroller="1"]'); const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(r.height / 2, 300)) }; })()`);
    mark(`scroll: box=${JSON.stringify(box)}`);
    await evaluate(`(() => { const scroller = document.querySelector('[data-r9-scroller="1"]'); for (let i = 0; i < 6; i += 1) { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 400, bubbles: true, cancelable: true })); scroller.scrollBy(0, 400); } return scroller.scrollTop; })()`);
    mark('scroll: wheel down done');
    await sleep(700);
    checks.scrollAfterWheelDown = await evaluate(`(() => {
      const scroller = document.querySelector('[data-r9-scroller="1"]');
      const buttons = [...document.querySelectorAll('button')].filter((el) => /scroll to (bottom|latest)|back to (bottom|latest)/i.test((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || ''))).map((el) => ({ aria: el.getAttribute('aria-label'), testid: el.getAttribute('data-testid'), rect: __r9.rect(el) }));
      return { scrollTop: scroller?.scrollTop ?? null, buttons, nearBottom: scroller ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 60 : null };
    })()`);
    mark('scroll: measured after wheel');
    await shot('chat-scrolled-up.png');
    mark('scroll: shot done');
    await sleep(600);
    checks.scrollAfterReveal = await evaluate(`(() => { const scroller = document.querySelector('[data-r9-scroller="1"]'); const buttons = [...document.querySelectorAll('button')].filter((el) => /scroll to (bottom|latest)|back to (bottom|latest)/i.test((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || ''))).map((el) => ({ aria: el.getAttribute('aria-label'), testid: el.getAttribute('data-testid'), rect: __r9.rect(el) })); return { scrollTop: scroller?.scrollTop ?? null, buttons }; })()`);
    await sleep(800);
    checks.scrollStability = await evaluate(`(() => { const scroller = document.querySelector('[data-r9-scroller="1"]'); return { scrollTop: scroller?.scrollTop ?? null }; })()`);
    mark('scroll: stability done');
    await evaluate(`(() => { const scroller = document.querySelector('[data-r9-scroller="1"]'); for (let i = 0; i < 12; i += 1) { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 400 + i * 50, bubbles: true, cancelable: true })); scroller.scrollBy(0, 400 + i * 50); } return scroller.scrollTop; })()`);
    mark('scroll: wheel to bottom done');
    await sleep(600);
    checks.scrollAtBottom = await evaluate(`(() => { const scroller = document.querySelector('[data-r9-scroller="1"]'); return { scrollTop: scroller?.scrollTop ?? null, distance: scroller ? Math.round(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight) : null }; })()`);
    flushLogs('scroll');
  }

  // Pull requests list page layout.
  mark('pulls: navigate');
  await navigate(`${mainBase}/pulls`, 5000);
  const pullsReady = await waitFor(`Boolean(document.querySelector('input[placeholder*="Search pull requests"], [role="tablist"][aria-label="Pull request state"]'))`, 15000);
  mark(`pulls: ready=${pullsReady}`);
  checks.pullsLoaded = pullsReady;
  if (pullsReady) {
    await evaluate(HELPERS);
    await sleep(1400);
    checks.pulls = await evaluate(`(() => {
      const r = (el) => __r9.rect(el);
      const header = document.querySelector('[data-work-item-header]');
      const h1 = document.querySelector('h1');
      const create = [...document.querySelectorAll('button')].find((el) => /create pull request/i.test(el.textContent || ''));
      const search = document.querySelector('input[placeholder*="Search pull requests"], input[aria-label="Search pull requests"]');
      const tablist = document.querySelector('[role="tablist"][aria-label="Pull request state"]');
      const tabs = tablist ? [...tablist.querySelectorAll('[role="tab"]')].map((el) => ({ text: __r9.squash(el.innerText), selected: el.getAttribute('aria-selected'), rect: r(el) })) : [];
      const overlap = (a, b) => a && b && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      const searchRect = r(search); const tabRect = r(tablist); const createRect = r(create); const headerRect = r(header); const h1Rect = r(h1);
      const rows = [...document.querySelectorAll('ul[aria-label="Pull requests"] li')].map((el) => __r9.squash(el.innerText).slice(0, 100));
      return {
        headerRect, h1Rect, createRect, searchRect, tabRect,
        overlapSearchTabs: overlap(searchRect, tabRect),
        overlapTabsCreate: overlap(tabRect, createRect),
        overlapSearchCreate: overlap(searchRect, createRect),
        overlapTabsHeader: tabRect && headerRect ? (tabRect.top < headerRect.bottom && tabRect.bottom > headerRect.top) : null,
        createInsideHeader: create && header ? header.contains(create) : null,
        searchInsideHeader: search && header ? header.contains(search) : null,
        tabs,
        itemCount: rows.length,
        items: rows,
        viewportWidth: window.innerWidth,
        pageScrollWidth: document.documentElement.scrollWidth,
      };
    })()`);
    await shot('pulls.png');
    mark('pulls: shot done');
    await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(500);
    checks.pullsNarrow = await evaluate(`(() => {
      const r = (el) => __r9.rect(el);
      const header = document.querySelector('[data-work-item-header]');
      const create = [...document.querySelectorAll('button')].find((el) => /create pull request/i.test(el.textContent || ''));
      const search = document.querySelector('input[placeholder*="Search pull requests"], input[aria-label="Search pull requests"]');
      const tablist = document.querySelector('[role="tablist"][aria-label="Pull request state"]');
      const overlap = (a, b) => a && b && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      const searchRect = r(search); const tabRect = r(tablist); const createRect = r(create);
      return {
        viewportWidth: window.innerWidth,
        pageScrollWidth: document.documentElement.scrollWidth,
        headerRect: r(header), createRect, searchRect, tabRect,
        searchParentClass: search?.closest('form')?.className ?? null,
        overlapSearchTabs: overlap(searchRect, tabRect),
        overlapTabsCreate: overlap(tabRect, createRect),
        overflowViewport: [createRect, searchRect, tabRect].filter(Boolean).some((x) => x.right > window.innerWidth + 1),
      };
    })()`);
    await shot('pulls-1180.png');
    mark('pulls: narrow done');
    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
    await sleep(300);
    // Click Merged tab and record what is listed.
    checks.pullTabClick = await evaluate(`(async () => {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((el) => /^merged$/i.test((el.textContent || '').trim()));
      if (!tab) return { clicked: false };
      tab.click();
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const rows = [...document.querySelectorAll('ul[aria-label="Pull requests"] li')].map((el) => __r9.squash(el.innerText).slice(0, 100));
      return { clicked: true, selected: tab.getAttribute('aria-selected'), itemCount: rows.length, items: rows };
    })()`);
    flushLogs('pulls');
  }

  checks.consoleErrors = logs.slice();
  return { checks, failed: false };
}

async function main() {
  const mockServers = await startMockServers();
  const seed = spawn(process.execPath, [path.join(here, 'seed-round9.mjs'), qaDir], { stdio: 'inherit' });
  await new Promise((resolve, reject) => seed.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`seed failed ${code}`)))));

  startStack('auth', path.join(qaDir, 'qa-noaccount.db'), AUTH_BACKEND_PORT, AUTH_VITE_PORT);
  startStack('main', path.join(qaDir, 'qa.db'), MAIN_BACKEND_PORT, MAIN_VITE_PORT);
  const portsUp = await Promise.all([AUTH_BACKEND_PORT, MAIN_BACKEND_PORT].map((p) => waitPort(p)));
  const viteUp = await Promise.all([waitHttp(authBase), waitHttp(mainBase)]);
  report.servers = { portsUp, viteUp };
  if (!portsUp.every(Boolean) || !viteUp.every(Boolean)) {
    report.error = 'servers did not start';
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    console.error(JSON.stringify(report.servers));
    return;
  }

  if (process.env.QA_SKIP_AUTH) {
    mark('auth checks skipped');
  } else {
    mark('auth checks start');
    report.checks.signIn = await runAuthChecks();
    mark('auth checks done; main checks start');
  }
  report.checks.main = await runMainChecks();
  mark('main checks done');
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log('report written', path.join(outDir, 'report.json'));
  try {
    socket?.close();
  } catch {}
  await new Promise((resolve) => {
    setTimeout(resolve, 300);
  });
  mockServers.github.close();
  mockServers.llm.close();
}

try {
  await main();
} catch (error) {
  report.error = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error);
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.error(report.error);
} finally {
  stopChildren();
  setTimeout(() => process.exit(0), 1800);
}
