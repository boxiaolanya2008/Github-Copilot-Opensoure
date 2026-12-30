#!/usr/bin/env node
// Round-13 visual QA capture (status bar right-aligned controls, mode menu, anchored menus, hover submenus, sizes).
// Seeds a temp SQLite DB, starts backend + Vite from a checkout with node_modules, starts a fake model-list
// endpoint, drives headless Edge over CDP and writes screens/ + report.json.
// Usage: node docs/qa/round13/capture-round13.mjs [--repo <path>] [--out <dir>]
import http from 'node:http';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const scriptDir = import.meta.dirname;
const worktreeRoot = path.resolve(scriptDir, '../../..');
const argv = process.argv.slice(2);
const argValue = (flag, fallback = '') => {
  const index = argv.indexOf(flag);
  return index >= 0 && argv[index + 1] && !argv[index + 1].startsWith('--') ? argv[index + 1] : fallback;
};

function resolveRepo() {
  const explicit = argValue('--repo') || process.env.R13_REPO;
  if (explicit) return path.resolve(explicit);
  const viteBin = (root) => path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const candidates = [worktreeRoot, 'D:/31702/github-copilot-opensoure', process.cwd()];
  return candidates.find((root) => fs.existsSync(viteBin(root))) || worktreeRoot;
}

const repo = resolveRepo();
const outDir = path.resolve(argValue('--out', scriptDir));
const screensDir = path.join(outDir, 'screens');
const reportPath = path.join(outDir, 'report.json');
const vitePort = Number(argValue('--vite-port', process.env.R13_VITE_PORT || '5480'));
const backendPort = Number(argValue('--backend-port', process.env.R13_BACKEND_PORT || '7948'));
const providerPort = Number(argValue('--provider-port', process.env.R13_PROVIDER_PORT || '7954'));
const baseUrl = `http://localhost:${vitePort}`;
const VIEWPORT = { width: 1600, height: 1000 };
const SESSION_ID = 'sess_r13_status';
const PROVIDER_MODEL_ID = 'prov_r13::claude-sonnet-4-5';

fs.mkdirSync(screensDir, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function gitInfo(cwd) {
  const run = (args) => {
    const res = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
    return res.status === 0 ? res.stdout.trim() : null;
  };
  return { branch: run(['rev-parse', '--abbrev-ref', 'HEAD']), commit: run(['rev-parse', '--short', 'HEAD']) };
}

function seedDatabase(qaRoot) {
  const dbPath = path.join(qaRoot, 'qa.db');
  const workspaceDir = path.join(qaRoot, 'workspace');
  fs.mkdirSync(path.join(workspaceDir, 'src', 'components'), { recursive: true });
  fs.mkdirSync(path.join(workspaceDir, 'docs', 'guides'), { recursive: true });
  fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# 1t-code sample workspace\n\nSeeded for the round-13 visual QA.\n');
  fs.writeFileSync(path.join(workspaceDir, 'package.json'), '{\n  "name": "sample-workspace",\n  "version": "0.0.0"\n}\n');
  fs.writeFileSync(path.join(workspaceDir, 'src', 'app.ts'), "export const app = 'ready';\n");
  fs.writeFileSync(path.join(workspaceDir, 'src', 'components', 'Button.tsx'), "export function Button() { return null; }\n");
  fs.writeFileSync(path.join(workspaceDir, 'docs', 'guides', 'setup.md'), '# Setup\n');

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
  db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)');
  const upsert = db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  );
  const put = (collection, id, data) => upsert.run(collection, id, JSON.stringify(data), new Date().toISOString());
  const now = Date.now();
  const ago = (seconds) => new Date(now - seconds * 1000).toISOString();

  put('accounts', 'acct_r13_qa', {
    id: 'acct_r13_qa',
    kind: 'github',
    login: 'qa-viewer',
    name: 'QA Viewer',
    avatarUrl: '',
    host: 'github.com',
    token: 'qa-placeholder-token',
    isDefault: true,
    createdAt: ago(3600),
    updatedAt: ago(3600),
  });

  put('workspaces', 'ws_r13_1t', {
    id: 'ws_r13_1t',
    name: '1t-code',
    path: workspaceDir,
    isGit: false,
    branch: null,
    baseBranch: null,
    remoteUrl: null,
    repositoryFullName: null,
    lastOpenedAt: ago(3600),
    createdAt: ago(3600),
    updatedAt: ago(3600),
    archivedAt: null,
    pinned: false,
    layout: null,
  });

  put('model_providers', 'prov_r13', {
    id: 'prov_r13',
    name: 'QA Provider',
    kind: 'openai',
    baseUrl: `http://127.0.0.1:${providerPort}/v1`,
    apiKey: 'qa-placeholder-key',
    models: ['claude-sonnet-4-5', 'claude-opus-4-1', 'gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    enabled: true,
    contextWindow: 200000,
    createdAt: ago(3600),
    updatedAt: ago(3600),
  });
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('active_model', JSON.stringify(PROVIDER_MODEL_ID));

  put('sessions', SESSION_ID, {
    id: SESSION_ID,
    title: 'Round 12 status bar QA',
    cwd: workspaceDir,
    createdAt: ago(120),
    updatedAt: ago(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r13_1t',
    model: 'claude-sonnet-4-5',
    modelId: PROVIDER_MODEL_ID,
    status: 'completed',
    isRunning: false,
    isLoading: false,
    hasUnread: false,
    pinned: false,
    archivedAt: null,
    currentMode: 'interactive',
    contextWindow: {
      tokenLimit: 200000,
      inputTokenLimit: 180000,
      currentTokens: 51200,
      systemTokens: 6200,
      toolDefinitionsTokens: 9400,
      mcpToolsTokens: 1200,
      conversationTokens: 35600,
      bufferTokens: 8000,
    },
    tokenUsage: {
      totalInputTokens: 48200,
      totalOutputTokens: 9100,
      totalCachedTokens: 16400,
      totalReasoningTokens: 2600,
    },
  });

  put('sessions', 'sess_r13_stale', {
    id: 'sess_r13_stale',
    title: 'Round 13 stale workspace QA',
    cwd: workspaceDir,
    createdAt: ago(140),
    updatedAt: ago(20),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_deleted',
    workspacePath: workspaceDir,
    model: 'claude-sonnet-4-5',
    modelId: PROVIDER_MODEL_ID,
    status: 'completed',
    isRunning: false,
    isLoading: false,
    hasUnread: false,
    pinned: false,
    archivedAt: null,
    currentMode: 'interactive',
  });

  const messages = [
    { id: 'm01', role: 'user', content: 'Inspect the workspace and summarize it.', createdAt: ago(90) },
    { id: 'm02', role: 'assistant', kind: 'text', content: 'The workspace contains `README.md`, `package.json` and `src/app.ts`.', status: 'complete', createdAt: ago(60) },
  ];
  for (const message of messages) put('messages', message.id, { sessionId: SESSION_ID, ...message });

  db.close();
  return { dbPath, workspaceDir };
}

function waitForPort(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const attempt = () => {
      const socket = net.createConnection({ host: '127.0.0.1', port });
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

async function waitForHttp(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {}
    await sleep(400);
  }
  return false;
}

const FAKE_CATALOG = ['claude-sonnet-4-5', 'claude-opus-4-1', 'gpt-4o', 'gpt-4o-mini', 'o3-mini'];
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

const qaRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'r13-visual-qa-'));
const { dbPath, workspaceDir } = seedDatabase(qaRoot);

const logs = { backend: [], vite: [] };
const backend = spawn(process.execPath, [path.join(repo, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'backend/src/index.ts'], {
  cwd: repo,
  env: {
    ...process.env,
    PORT: String(backendPort),
    DB_PATH: dbPath,
    COPILOT_HOME: path.join(qaRoot, 'home'),
    GITHUB_OAUTH_CLIENT_ID: 'test-client',
    GITHUB_OAUTH_CLIENT_SECRET: 'test-secret',
    GITHUB_WEB_BASE_URL: 'http://127.0.0.1:4692',
    GITHUB_API_BASE_URL: 'http://127.0.0.1:4692',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
backend.stdout.on('data', (chunk) => logs.backend.push(String(chunk).trim()));
backend.stderr.on('data', (chunk) => logs.backend.push(String(chunk).trim()));
const backendReady = await waitForPort(backendPort, 40000);

const vite = spawn(
  process.execPath,
  [path.join(repo, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(vitePort), '--strictPort', '--host', '127.0.0.1'],
  { cwd: path.join(repo, 'frontend'), env: { ...process.env, BACKEND_PORT: String(backendPort) }, stdio: ['ignore', 'pipe', 'pipe'] },
);
vite.stdout.on('data', (chunk) => logs.vite.push(String(chunk).trim()));
vite.stderr.on('data', (chunk) => logs.vite.push(String(chunk).trim()));
const viteReady = backendReady ? await waitForHttp(`${baseUrl}/`, 60000) : false;

const report = {
  meta: {
    capturedAt: new Date().toISOString(),
    baseUrl,
    repo,
    repoAtStart: gitInfo(repo),
    viewport: VIEWPORT,
    sessionId: SESSION_ID,
    screenshotDir: 'screens',
    tempDb: dbPath,
    workspaceDir,
  },
  checks: {},
  consoleErrors: {},
  serverReady: { backend: backendReady, vite: viteReady },
  notes: [],
};

function killChild(child) {
  if (!child || child.exitCode !== null) return;
  try {
    child.kill();
  } catch {}
  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  }
}

function finish(code = 0) {
  report.meta.finishedAt = new Date().toISOString();
  report.meta.repoAtFinish = gitInfo(repo);
  report.serverLogs = { backend: logs.backend.slice(-20), vite: logs.vite.slice(-20) };
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  killChild(vite);
  killChild(backend);
  providerServer.closeAllConnections?.();
  providerServer.close();
  console.log('report written', reportPath);
  process.exit(code);
}

if (!backendReady || !viteReady) {
  report.notes.push(`Servers failed to start: backend=${backendReady} vite=${viteReady}`);
  finish(1);
}

const edgeCandidates = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
];
const edge = edgeCandidates.find((p) => fs.existsSync(p));
if (!edge) {
  report.notes.push('No Edge/Chrome executable found');
  finish(1);
}

const cdpPort = 9580 + Math.floor(Math.random() * 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r13-cdp-'));
const browser = spawn(
  edge,
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, `--window-size=${VIEWPORT.width},${VIEWPORT.height}`, 'about:blank'],
  { stdio: 'ignore' },
);

async function getTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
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
let pageLogs = [];
socket.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    pageLogs.push(`exception: ${d.text} ${d.exception?.description ?? ''}`.trim());
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    pageLogs.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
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
  pageLogs = [];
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
  const file = path.join(screensDir, name);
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
  report.consoleErrors[tag] = pageLogs.slice();
  if (pageLogs.length > 0) console.log(`logs[${tag}]`, JSON.stringify(pageLogs));
}

const HELPERS = `
  window.__r13 = {
    round(v) { return Math.round(v * 10) / 10; },
    rect(el) {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const round = (v) => Math.round(v * 10) / 10;
      return { left: round(r.left), top: round(r.top), right: round(r.right), bottom: round(r.bottom), width: round(r.width), height: round(r.height) };
    },
    visible(el) {
      if (!el) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    },
    cleanText(el, max) {
      return ((el && (el.innerText || el.textContent)) || '').replace(/\\s+/g, ' ').trim().slice(0, max || 500);
    },
    styleSummary(el) {
      if (!el) return null;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        borderRadius: s.borderTopLeftRadius,
        paddingTop: parseFloat(s.paddingTop),
        paddingRight: parseFloat(s.paddingRight),
        paddingBottom: parseFloat(s.paddingBottom),
        paddingLeft: parseFloat(s.paddingLeft),
        fontSize: parseFloat(s.fontSize),
        lineHeight: s.lineHeight,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
      };
    },
    topSurfaces() {
      return [...document.querySelectorAll('[role="menu"], [role="dialog"], [role="listbox"]')].filter((el) => {
        if (!this.visible(el)) return false;
        return !el.parentElement?.closest('[role="menu"], [role="dialog"]');
      });
    },
    describeElements(root) {
      const scope = root || document;
      return [...scope.querySelectorAll('button, [role="menuitem"], [role="menuitemradio"], [role="option"], a')].filter((el) => this.visible(el)).map((el) => ({
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role'),
        testid: el.getAttribute('data-testid'),
        text: this.cleanText(el, 200),
        ariaHaspopup: el.getAttribute('aria-haspopup'),
        ariaExpanded: el.getAttribute('aria-expanded'),
        ariaChecked: el.getAttribute('aria-checked'),
        rect: this.rect(el),
        style: this.styleSummary(el),
      }));
    },
    findIn(root, pattern) {
      const re = new RegExp(pattern, 'i');
      return [...root.querySelectorAll('button, [role="menuitem"], [role="menuitemradio"], [role="option"], a, h1, h2, h3, h4, div, span')]
        .filter((el) => this.visible(el) && re.test(this.cleanText(el, 200)) && el.children.length <= 4)
        .sort((a, b) => this.cleanText(a, 200).length - this.cleanText(b, 200).length)[0] || null;
    },
    surfaceInfo(el) {
      if (!el) return null;
      const s = this.styleSummary(el);
      const r = this.rect(el);
      return {
        role: el.getAttribute('role'),
        testid: el.getAttribute('data-testid'),
        rect: r,
        style: s,
        text: this.cleanText(el, 900),
        items: this.describeElements(el),
      };
    },
  };
`;

async function installHelpers() {
  await evaluate(`(() => { ${HELPERS} })()`);
}

async function mouseMove(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
}
async function mouseClick(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await sleep(60);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(40);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function closeOverlays() {
  for (const key of ['Escape', 'Escape']) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(120);
  }
  await evaluate(`document.body.click()`);
  await sleep(250);
}

const SELECTORS = {
  statusBar: '[data-testid="conversation-status-bar"]',
  modelButton: '[data-testid="conversation-status-model-button"]',
  statusDot: '[data-testid="conversation-status-dot"]',
  statusLabel: '[data-testid="conversation-status-label"]',
  ring: '[data-testid="status-context-ring"]',
  contextPopover: '[data-testid="status-context-popover"]',
  composerArea: '[data-testid="conversation-composer-area"]',
  modelMenu: '[data-testid="conversation-status-model-menu"]',
};

async function findModeTriggerSelector() {
  return evaluate(`(() => {
    const bar = document.querySelector(${JSON.stringify(SELECTORS.statusBar)});
    if (!bar) return null;
    const candidates = [...bar.querySelectorAll('button, [role="button"], [data-testid]')].filter((el) => {
      const testid = el.getAttribute('data-testid') || '';
      const text = window.__r13.cleanText(el, 60);
      return /mode/i.test(testid) && !/composer-mode/.test(testid) && /^(Interactive|Plan|Autopilot)\\b/i.test(text);
    });
    const el = candidates[0];
    if (!el) return null;
    if (!el.getAttribute('data-r13-mode')) el.setAttribute('data-r13-mode', '1');
    return '[data-r13-mode="1"]';
  })()`);
}

async function measureStatusBarLayout() {
  const modeSel = await findModeTriggerSelector();
  return evaluate(`((modeSel) => {
    const q = (sel) => document.querySelector(sel);
    const bar = q(${JSON.stringify(SELECTORS.statusBar)});
    const barRect = window.__r13.rect(bar);
    const modeEl = modeSel ? q(modeSel) : null;
    const modelEl = q(${JSON.stringify(SELECTORS.modelButton)});
    const ringEl = q(${JSON.stringify(SELECTORS.ring)});
    const dotEl = q(${JSON.stringify(SELECTORS.statusDot)});
    const labelEl = q(${JSON.stringify(SELECTORS.statusLabel)});
    const composer = q(${JSON.stringify(SELECTORS.composerArea)} + ' [data-prompt-composer-v2]') || q(${JSON.stringify(SELECTORS.composerArea)});
    const describe = (el) => {
      const r = window.__r13.rect(el);
      if (!el || !barRect || !r) return null;
      return {
        testid: el.getAttribute('data-testid'),
        tag: el.tagName.toLowerCase(),
        text: window.__r13.cleanText(el, 120),
        rect: r,
        leftFromBarLeft: Math.round((r.left - barRect.left) * 10) / 10,
        rightFromBarRight: Math.round((barRect.right - r.right) * 10) / 10,
        centerY: Math.round(((r.top + r.bottom) / 2) * 10) / 10,
      };
    };
    const modeRect = modeEl ? window.__r13.rect(modeEl) : null;
    return {
      barRect,
      barStyle: window.__r13.styleSummary(bar),
      barText: window.__r13.cleanText(bar, 300),
      dot: describe(dotEl),
      label: describe(labelEl),
      model: describe(modelEl),
      mode: describe(modeEl),
      modeIsButton: modeEl ? modeEl.tagName.toLowerCase() === 'button' || modeEl.getAttribute('role') === 'button' : null,
      modeAriaHaspopup: modeEl ? modeEl.getAttribute('aria-haspopup') : null,
      modeAriaExpanded: modeEl ? modeEl.getAttribute('aria-expanded') : null,
      ring: describe(ringEl),
      composerRect: window.__r13.rect(composer),
      ringCenter: ringEl ? (() => { const r = ringEl.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })() : null,
      modeCenter: modeRect ? { x: (modeRect.left + modeRect.right) / 2, y: (modeRect.top + modeRect.bottom) / 2 } : null,
      modelCenter: modelEl ? (() => { const r = modelEl.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })() : null,
    };
  })(${JSON.stringify(modeSel)})`);
}

async function measureOpenMenus(context) {
  return evaluate(`((ctx) => {
    const q = (sel) => document.querySelector(sel);
    const bar = q(${JSON.stringify(SELECTORS.statusBar)});
    const barRect = window.__r13.rect(bar);
    const composer = q(${JSON.stringify(SELECTORS.composerArea)} + ' [data-prompt-composer-v2]') || q(${JSON.stringify(SELECTORS.composerArea)});
    const composerRect = window.__r13.rect(composer);
    const surfaces = window.__r13.topSurfaces();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const items = ctx.triggerSelector ? q(ctx.triggerSelector) : null;
    const triggerRect = items ? window.__r13.rect(items) : null;
    return surfaces.map((el) => {
      const info = window.__r13.surfaceInfo(el);
      const r = info.rect;
      const gapToStatusBarTop = barRect ? Math.round((barRect.top - r.bottom) * 10) / 10 : null;
      const gapToComposerBottom = composerRect ? Math.round((composerRect.bottom - r.bottom) * 10) / 10 : null;
      const gapToTriggerTop = triggerRect ? Math.round((triggerRect.top - r.bottom) * 10) / 10 : null;
      const overlapsComposer = composerRect ? !(r.right <= composerRect.left || r.left >= composerRect.right || r.bottom <= composerRect.top || r.top >= composerRect.bottom) : null;
      const leftOffsetFromComposer = composerRect ? Math.round((r.left - composerRect.left) * 10) / 10 : null;
      const title = window.__r13.findIn(el, '^(Mode|Model|Effort|Context)$');
      const footer = window.__r13.findIn(el, 'Tool permissions|Approve all');
      return {
        ...info,
        triggerRect,
        gapToStatusBarTop,
        gapToComposerBottom,
        gapToTriggerTop,
        rightGapToViewport: Math.round((vw - r.right) * 10) / 10,
        leftGapToViewport: r.left,
        withinViewport: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh,
        overlapsComposer,
        leftOffsetFromComposer,
        titleRect: title ? window.__r13.rect(title) : null,
        footerRect: footer ? window.__r13.rect(footer) : null,
        footerText: footer ? window.__r13.cleanText(footer, 120) : null,
      };
    });
  })({ triggerSelector: ${JSON.stringify(context?.triggerSelector || null)} })`);
}

async function runChecks() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  const chatReady = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]')) && Boolean(document.querySelector(${JSON.stringify(SELECTORS.statusBar)}))`, 15000);
  checks.chatReady = chatReady;
  await sleep(1200);
  await installHelpers();
  if (!chatReady) {
    report.notes.push('Chat page did not finish loading; status bar checks skipped.');
    report.checks = checks;
    flushLogs('statusBar');
    return;
  }

  checks.layout = await measureStatusBarLayout();
  await shot('status-bar.png');

  checks.statusButtons = await evaluate(`(() => {
    const summary = (el) => {
      if (!el) return null;
      const s = getComputedStyle(el);
      return {
        testid: el.getAttribute('data-testid'),
        text: window.__r13.cleanText(el, 80),
        className: el.className,
        backgroundColor: s.backgroundColor,
        backgroundImage: s.backgroundImage,
        borderTopWidth: s.borderTopWidth,
        borderTopStyle: s.borderTopStyle,
        borderTopColor: s.borderTopColor,
        boxShadow: s.boxShadow,
        rect: window.__r13.rect(el),
      };
    };
    return {
      model: summary(document.querySelector('[data-testid="conversation-status-model-button"]')),
      mode: summary(document.querySelector('[data-testid="conversation-status-mode"]')),
    };
  })()`);

  const modeSel = await findModeTriggerSelector();
  checks.modeTrigger = {
    selector: modeSel,
    present: Boolean(modeSel),
    isButton: checks.layout.modeIsButton,
    ariaHaspopup: checks.layout.modeAriaHaspopup,
  };

  if (modeSel) {
    await evaluate(`document.querySelector(${JSON.stringify(modeSel)}).click()`);
    const modeOpen = await waitFor(`window.__r13.topSurfaces().length > 0`, 5000);
    await sleep(500);
    checks.modeMenu = {
      open: modeOpen,
      surfaces: await measureOpenMenus({ triggerSelector: modeSel }),
    };
    if (modeOpen) {
      checks.modeMenu.content = await evaluate(`(() => {
        const el = window.__r13.topSurfaces()[0];
        if (!el) return null;
        const text = window.__r13.cleanText(el, 900);
        const title = window.__r13.findIn(el, '^Mode$');
        const options = window.__r13.describeElements(el).filter((it) => /Interactive|Plan|Autopilot/.test(it.text) && it.role === 'menuitemradio' || (it.role === 'menuitem' && /Interactive|Plan|Autopilot/.test(it.text)));
        const footer = window.__r13.findIn(el, 'Approve all') || window.__r13.findIn(el, 'Tool permissions');
        const fr = window.__r13.rect(footer);
        return {
          text,
          title: title ? { text: window.__r13.cleanText(title, 60), rect: window.__r13.rect(title), style: window.__r13.styleSummary(title) } : null,
          hasTitleMode: /(^|\\s)Mode(\\s|$)/.test(text),
          hasInteractive: /Interactive/.test(text),
          hasStepByStep: /Step-by-step collaboration/.test(text),
          hasPlan: /Plan/.test(text),
          hasPlanDesc: /Plan first, execute when ready/.test(text),
          hasAutopilot: /Autopilot/.test(text),
          hasAutopilotDesc: /End-to-end execution without interruption/.test(text),
          hasToolPermissions: /Tool permissions/.test(text),
          hasApproveAll: /Approve all/.test(text),
          hasCheckmark: /✓/.test(text) || [...el.querySelectorAll('[aria-checked="true"]')].length > 0,
          checkedItems: [...el.querySelectorAll('[aria-checked="true"]')].map((n) => window.__r13.cleanText(n, 80)),
          options: options.map((it) => ({ text: it.text, role: it.role, rect: it.rect, height: it.rect ? it.rect.height : null, ariaChecked: it.ariaChecked })),
          footer: fr ? { rect: fr, height: fr.height, text: window.__r13.cleanText(footer, 120) } : null,
          surface: window.__r13.styleSummary(el),
        };
      })()`);
      await shot('mode-menu.png');

      checks.modeSelect = await evaluate(`(async () => {
        const el = window.__r13.topSurfaces()[0];
        if (!el) return { ok: false, reason: 'no open menu' };
        const radios = [...el.querySelectorAll('[role="menuitemradio"]')];
        const plan = radios.find((n) => n.getAttribute('data-testid') === 'mode-option-plan') || radios[1];
        if (!plan) return { ok: false, reason: 'Plan option not found' };
        plan.click();
        await new Promise((r) => setTimeout(r, 700));
        const trigger = document.querySelector(${JSON.stringify(modeSel)});
        const afterText = window.__r13.cleanText(trigger, 80);
        const stillOpen = window.__r13.topSurfaces().length > 0;
        let restored = null;
        if (/Plan/i.test(afterText)) {
          trigger.click();
          await new Promise((r) => setTimeout(r, 500));
          const menu = window.__r13.topSurfaces()[0];
          const radios = menu ? [...menu.querySelectorAll('[role="menuitemradio"]')] : [];
          const interactive = radios.find((n) => n.getAttribute('data-testid') === 'mode-option-interactive') || radios[0] || null;
          if (interactive) {
            interactive.click();
            await new Promise((r) => setTimeout(r, 700));
            restored = window.__r13.cleanText(trigger, 80);
          }
        }
        return { ok: true, afterText, stillOpen, restored };
      })()`);
      await closeOverlays();
    }
  }

  // Model menu + hover submenus
  await evaluate(`document.querySelector(${JSON.stringify(SELECTORS.modelButton)}).click()`);
  const modelOpen = await waitFor(`window.__r13.topSurfaces().length > 0`, 5000);
  await sleep(500);
  checks.modelMenu = {
    open: modelOpen,
    surfaces: await measureOpenMenus({ triggerSelector: SELECTORS.modelButton }),
  };
  if (modelOpen) {
    await shot('model-menu.png');
    const l1 = await evaluate(`(() => {
      const el = window.__r13.topSurfaces()[0];
      if (!el) return null;
      return {
        text: window.__r13.cleanText(el, 500),
        items: window.__r13.describeElements(el),
      };
    })()`);
    checks.modelMenu.level1 = l1;
    checks.modelMenu.compact = await evaluate(`(() => {
      const el = window.__r13.topSurfaces()[0];
      if (!el) return null;
      const rows = [...el.querySelectorAll('[data-testid="conversation-status-menu-model"], [data-testid="conversation-status-menu-effort"], [data-testid="conversation-status-menu-context"]')]
        .filter((n) => window.__r13.visible(n))
        .map((n) => ({ testid: n.getAttribute('data-testid'), rect: window.__r13.rect(n), fontSize: getComputedStyle(n).fontSize, style: window.__r13.styleSummary(n) }));
      return {
        rect: window.__r13.rect(el),
        style: window.__r13.styleSummary(el),
        rows,
        maxRowHeight: rows.length > 0 ? Math.max(...rows.map((row) => row.rect.top === undefined ? 0 : row.rect.height)) : null,
        minRowHeight: rows.length > 0 ? Math.min(...rows.map((row) => row.rect.height)) : null,
        rowFontSizes: rows.map((row) => row.fontSize),
      };
    })()`);

    const hoverResults = {};
    for (const keyword of ['Model', 'Effort', 'Context']) {
      const row = l1?.items?.find((it) => new RegExp('^' + keyword + '\\b').test(it.text));
      if (!row) {
        hoverResults[keyword.toLowerCase()] = { foundRow: false };
        continue;
      }
      const entry = { foundRow: true, row: row.rect, steps: [] };
      const liveRowRect = await evaluate(`((kw) => {
        const row = document.querySelector('[data-testid="conversation-status-menu-' + kw + '"]');
        return row ? window.__r13.rect(row) : null;
      })(${JSON.stringify(keyword.toLowerCase())})`);
      entry.liveRowBefore = liveRowRect;
      const liveRect = liveRowRect || row.rect;
      const cy = (liveRect.top + liveRect.bottom) / 2;
      await mouseMove(liveRect.left + Math.min(40, liveRect.width / 2), cy);
      await sleep(650);
      entry.pointerHit = await evaluate(`((pt) => {
        const el = document.elementFromPoint(pt.x, pt.y);
        const btn = el && el.closest('button, [role="menuitem"], [role="menuitemradio"]');
        return {
          tag: el && el.tagName,
          testid: el && el.getAttribute && el.getAttribute('data-testid'),
          closest: btn ? { testid: btn.getAttribute('data-testid'), text: window.__r13.cleanText(btn, 60), role: btn.getAttribute('role'), expanded: btn.getAttribute('aria-expanded') } : null,
        };
      })(${JSON.stringify({ x: liveRect.left + Math.min(40, liveRect.width / 2), y: cy })})`);
      const afterHover = await evaluate(`window.__r13.topSurfaces().length`);
      entry.steps.push({ step: 'hover-row', surfaces: afterHover });
      const sub = await evaluate(`(() => {
        const surfaces = window.__r13.topSurfaces();
        const main = surfaces[0];
        const sub = surfaces.find((el) => el !== main && /menu|listbox/.test(el.getAttribute('role') || ''));
        if (!sub) return { present: false, surfaceCount: surfaces.length, texts: surfaces.map((el) => window.__r13.cleanText(el, 120)) };
        const mainR = window.__r13.rect(main);
        const sr = window.__r13.rect(sub);
        return {
          present: true,
          testid: sub.getAttribute('data-testid'),
          role: sub.getAttribute('role'),
          rect: sr,
          style: window.__r13.styleSummary(sub),
          gapFromMainRight: Math.round((sr.right <= mainR.left ? mainR.left - sr.right : sr.left >= mainR.right ? sr.left - mainR.right : Math.min(sr.right, mainR.right) - Math.max(sr.left, mainR.left)) * 10) / 10,
          submenuSide: sr.right <= mainR.left ? 'left' : sr.left >= mainR.right ? 'right' : 'overlap',
          topDeltaFromMain: Math.round((sr.top - mainR.top) * 10) / 10,
          mainRect: mainR,
          mainBottomGapToStatusBar: window.__r13.rect(document.querySelector('[data-testid="conversation-status-bar"]')) && window.__r13.rect(document.querySelector('[data-testid="conversation-status-bar"]')).top - mainR.bottom,
          text: window.__r13.cleanText(sub, 300),
          items: window.__r13.describeElements(sub).slice(0, 12),
          searchInputs: [...sub.querySelectorAll('input')].filter((el) => window.__r13.visible(el)).map((el) => ({ placeholder: el.getAttribute('placeholder'), rect: window.__r13.rect(el) })),
          center: { x: (sr.left + sr.right) / 2, y: (sr.top + sr.bottom) / 2 },
        };
      })()`);
      entry.submenuAfterHover = sub;
      if (sub.present) {
        await shot(`model-menu-hover-${keyword.toLowerCase()}.png`);
        await mouseMove(sub.center.x, sub.center.y);
        await sleep(600);
        entry.submenuStillOpenAfterMoveInto = await evaluate(`Boolean(window.__r13.topSurfaces().find((el) => el.getAttribute('data-testid') === ${JSON.stringify(sub.testid)}))`);
      }
      hoverResults[keyword.toLowerCase()] = entry;
      // return pointer to a neutral spot inside the level-1 menu for the next iteration
      const neutral = l1?.items?.find((it) => /^Model\b/.test(it.text) || /^Effort\b/.test(it.text));
      if (neutral && keyword !== 'Context') await sleep(50);
    }
    checks.modelMenu.hover = hoverResults;

    // keyboard + escape sanity
    await closeOverlays();
    await evaluate(`document.querySelector(${JSON.stringify(SELECTORS.modelButton)}).click()`);
    await waitFor(`window.__r13.topSurfaces().length > 0`, 4000);
    await sleep(300);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(350);
    checks.modelMenu.escapeCloses = await evaluate(`window.__r13.topSurfaces().length === 0`);
    await closeOverlays();
  }

  // Context popover
  await evaluate(`document.querySelector(${JSON.stringify(SELECTORS.ring)}).click()`);
  const popoverOpen = await waitFor(`Boolean(document.querySelector(${JSON.stringify(SELECTORS.contextPopover)}))`, 5000);
  await sleep(500);
  checks.contextPopover = await evaluate(`(() => {
    const popover = document.querySelector(${JSON.stringify(SELECTORS.contextPopover)});
    const bar = document.querySelector(${JSON.stringify(SELECTORS.statusBar)});
    const composer = document.querySelector(${JSON.stringify(SELECTORS.composerArea)} + ' [data-prompt-composer-v2]') || document.querySelector(${JSON.stringify(SELECTORS.composerArea)});
    const ring = document.querySelector(${JSON.stringify(SELECTORS.ring)});
    if (!popover) return { open: false };
    const pr = window.__r13.rect(popover);
    const br = window.__r13.rect(bar);
    const cr = window.__r13.rect(composer);
    const rr = window.__r13.rect(ring);
    return {
      open: true,
      rect: pr,
      style: window.__r13.styleSummary(popover),
      triggerRect: rr,
      barRect: br,
      composerRect: cr,
      gapToStatusBarTop: Math.round((br.top - pr.bottom) * 10) / 10,
      gapToRingTop: Math.round((rr.top - pr.bottom) * 10) / 10,
      gapToComposerBottom: Math.round((cr.bottom - pr.bottom) * 10) / 10,
      rightGapToViewport: Math.round((window.innerWidth - pr.right) * 10) / 10,
      rightEdgeDeltaFromRing: Math.round((pr.right - rr.right) * 10) / 10,
      withinViewport: pr.left >= 0 && pr.top >= 0 && pr.right <= window.innerWidth && pr.bottom <= window.innerHeight,
      overlapsComposer: !(pr.right <= cr.left || pr.left >= cr.right || pr.bottom <= cr.top || pr.top >= cr.bottom),
      text: window.__r13.cleanText(popover, 500),
      rowHeights: [...popover.querySelectorAll('[data-testid^="usage-"], [data-context-breakdown-row], button')].filter((el) => window.__r13.visible(el)).slice(0, 20).map((el) => ({ testid: el.getAttribute('data-testid'), height: window.__r13.rect(el).height, text: window.__r13.cleanText(el, 80) })),
    };
  })()`);
  checks.contextPopover.open = popoverOpen;
  if (popoverOpen) await shot('context-popover.png');
  await closeOverlays();

  checks.composerAtButton = await evaluate(`(() => {
    const mention = document.querySelector('[data-testid="composer-mention-button"]');
    const boxStart = document.querySelector('[data-box-start]');
    const buttons = boxStart ? [...boxStart.querySelectorAll('button')].map((b) => ({ testid: b.getAttribute('data-testid'), label: b.getAttribute('aria-label'), text: window.__r13.cleanText(b, 20) })) : [];
    return {
      mentionButtonPresent: Boolean(mention),
      boxStartButtons: buttons,
      mentionGlyphButtons: buttons.filter((b) => (b.text || '').trim() === '@' || /mention/i.test(b.label || '') || /mention/i.test(b.testid || '')),
    };
  })()`);

  const typeAtMention = async () => {
    await evaluate(`(() => {
      const area = document.querySelector('[data-testid="conversation-composer-area"] textarea') || document.querySelector('textarea');
      if (!area) return false;
      area.focus();
      return true;
    })()`);
    await send('Input.insertText', { text: '@' });
    return waitFor(`Boolean(document.querySelector('[data-testid="library-menu"]')) || Boolean(document.querySelector('[role="listbox"]'))`, 6000);
  };
  const readLibrary = () => evaluate(`(() => {
    const menu = document.querySelector('[data-testid="library-menu"]') || document.querySelector('[role="listbox"]');
    if (!menu) return null;
    const options = [...menu.querySelectorAll('[role="option"]')].filter((el) => window.__r13.visible(el));
    const text = window.__r13.cleanText(menu, 900);
    return {
      text,
      optionCount: options.length,
      optionTexts: options.slice(0, 30).map((el) => window.__r13.cleanText(el, 120)),
      workspaceNotFound: /Workspace not found/i.test(text),
      rect: window.__r13.rect(menu),
    };
  })()`);

  checks.chatLibrary = { opened: await typeAtMention() };
  if (checks.chatLibrary.opened) {
    await sleep(1200);
    checks.chatLibrary.detail = await readLibrary();
    await shot('chat-library.png');
  }
  await closeOverlays();

  await navigate(`${baseUrl}/`, 3000);
  await installHelpers();
  await waitFor(`Boolean(document.querySelector('textarea'))`, 10000);
  await sleep(800);
  checks.homeAtButton = await evaluate(`(() => {
    const mention = document.querySelector('[data-testid="composer-mention-button"]');
    const boxStart = document.querySelector('[data-box-start]');
    const buttons = boxStart ? [...boxStart.querySelectorAll('button')].map((b) => ({ testid: b.getAttribute('data-testid'), label: b.getAttribute('aria-label'), text: window.__r13.cleanText(b, 20) })) : [];
    return { mentionButtonPresent: Boolean(mention), boxStartButtons: buttons };
  })()`);
  checks.homeLibrary = { opened: await typeAtMention() };
  if (checks.homeLibrary.opened) {
    await sleep(1200);
    checks.homeLibrary.detail = await readLibrary();
    await shot('home-library.png');
  }
  await closeOverlays();

  await navigate(`${baseUrl}/chats/sess_r13_stale`, 3500);
  await installHelpers();
  await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]'))`, 12000);
  await sleep(1200);
  checks.staleChatLibrary = { opened: await typeAtMention() };
  if (checks.staleChatLibrary.opened) {
    await sleep(1200);
    checks.staleChatLibrary.detail = await readLibrary();
    await shot('stale-chat-library.png');
  }
  await closeOverlays();
  flushLogs('statusBar+library');
  report.checks = checks;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false });
  await runChecks();
} catch (error) {
  report.notes.push(`capture failed: ${error instanceof Error ? error.stack || error.message : String(error)}`);
  console.error(error);
} finally {
  socket.close();
  killChild(browser);
  finish(0);
}
