#!/usr/bin/env node
// Round-10 visual QA capture (status bar menus/popover, composer @, GitHub OAuth custom section).
// Self-contained: seeds a temp SQLite DB, starts backend + Vite from a repo checkout with node_modules,
// starts a fake model-list endpoint, drives headless Edge over CDP and writes screens/ + report.json.
// Usage: node docs/qa/round10/capture-round10.mjs [--repo <path>] [--out <dir>]
//   --repo defaults to a checkout that has node_modules (this worktree, else D:/31702/github-copilot-opensoure).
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
  const explicit = argValue('--repo') || process.env.R10_REPO;
  if (explicit) return path.resolve(explicit);
  const viteBin = (root) => path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const candidates = [worktreeRoot, 'D:/31702/github-copilot-opensoure', process.cwd()];
  return candidates.find((root) => fs.existsSync(viteBin(root))) || worktreeRoot;
}

const repo = resolveRepo();
const outDir = path.resolve(argValue('--out', scriptDir));
const screensDir = path.join(outDir, 'screens');
const reportPath = path.join(outDir, 'report.json');
const vitePort = Number(argValue('--vite-port', process.env.R10_VITE_PORT || 5468));
const backendPort = Number(argValue('--backend-port', process.env.R10_BACKEND_PORT || 7936));
const providerPort = Number(argValue('--provider-port', process.env.R10_PROVIDER_PORT || 7942));
const baseUrl = `http://localhost:${vitePort}`;
const VIEWPORT = { width: 1600, height: 1000 };
const SESSION_ID = 'sess_r10_status';
const PROVIDER_MODEL_ID = 'prov_r10::claude-sonnet-4-5';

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
  fs.mkdirSync(path.join(workspaceDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# 1t-code sample workspace\n\nSeeded for the round-10 visual QA.\n');
  fs.writeFileSync(path.join(workspaceDir, 'package.json'), '{\n  "name": "sample-workspace",\n  "version": "0.0.0"\n}\n');
  fs.writeFileSync(path.join(workspaceDir, 'src', 'app.ts'), "export const app = 'ready';\n");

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

  put('accounts', 'acct_r10_qa', {
    id: 'acct_r10_qa',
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

  put('workspaces', 'ws_r10_1t', {
    id: 'ws_r10_1t',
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

  put('model_providers', 'prov_r10', {
    id: 'prov_r10',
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
    title: 'Round 10 status bar QA',
    cwd: workspaceDir,
    createdAt: ago(120),
    updatedAt: ago(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r10_1t',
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

const qaRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'r10-visual-qa-'));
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

function branchInfo(cwd) {
  const branches = [
    'feat/r10-01-status-menu',
    'feat/r10-02-context-tokens',
    'feat/r10-03-session-prefs',
    'feat/r10-04-model-catalog',
    'feat/r10-05-composer-at',
    'feat/r10-06-oauth-section',
    'feat/r10-07-i18n',
  ];
  const result = {};
  for (const branch of branches) {
    const head = spawnSync('git', ['-C', cwd, 'rev-parse', '--short', branch], { encoding: 'utf8' });
    if (head.status !== 0) {
      result[branch] = { exists: false };
      continue;
    }
    const merged = spawnSync('git', ['-C', cwd, 'merge-base', '--is-ancestor', branch, 'HEAD']);
    result[branch] = { exists: true, head: head.stdout.trim(), mergedIntoHead: merged.status === 0 };
  }
  return result;
}

function finish(code = 0) {
  report.meta.finishedAt = new Date().toISOString();
  report.meta.repoAtFinish = gitInfo(repo);
  report.meta.r10Branches = branchInfo(repo);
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r10-cdp-'));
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
  window.__r10 = {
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
    composerRect() {
      const area = document.querySelector('[data-testid="conversation-composer-area"]');
      return area ? this.rect(area) : null;
    },
    measureSurface(el, trigger) {
      const r = this.rect(el);
      const tr = trigger ? this.rect(trigger) : null;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cr = this.composerRect();
      const overlapsComposer = cr ? !(r.right <= cr.left || r.left >= cr.right || r.bottom <= cr.top || r.top >= cr.bottom) : null;
      return {
        role: el.getAttribute('role'),
        testid: el.getAttribute('data-testid'),
        rect: r,
        triggerRect: tr,
        rightEdgeDeltaFromTrigger: tr ? Math.round((r.right - tr.right) * 10) / 10 : null,
        rightGapToViewport: Math.round((vw - r.right) * 10) / 10,
        leftGapToViewport: r.left,
        topGapToViewport: r.top,
        bottomGapToViewport: Math.round((vh - r.bottom) * 10) / 10,
        withinViewport: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh,
        overflowsRight: r.right > vw,
        overflowsLeft: r.left < 0,
        overflowsBottom: r.bottom > vh,
        overlapsComposer,
        text: this.cleanText(el, 700),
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
        text: this.cleanText(el, 160),
        ariaHaspopup: el.getAttribute('aria-haspopup'),
        ariaExpanded: el.getAttribute('aria-expanded'),
        ariaChecked: el.getAttribute('aria-checked'),
        rect: this.rect(el),
      }));
    },
    searchInputs() {
      return [...document.querySelectorAll('input')].filter((el) => this.visible(el)).map((el) => ({
        type: el.getAttribute('type') || 'text',
        placeholder: el.getAttribute('placeholder'),
        testid: el.getAttribute('data-testid'),
        value: el.value,
        rect: this.rect(el),
      }));
    },
  };
`;

async function installHelpers() {
  await evaluate(`(() => { ${HELPERS} })()`);
}

async function closeOverlays() {
  for (const key of ['Escape', 'Escape']) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(120);
  }
  await evaluate(`document.body.click()`);
  await sleep(200);
}

async function openModelMenu() {
  const clicked = await evaluate(`(() => {
    const button = document.querySelector('[data-testid="conversation-status-model-button"]');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!clicked) return false;
  await waitFor(`Boolean(document.querySelector('[data-testid="conversation-status-model-menu"]')) || window.__r10.topSurfaces().some((el) => el.getAttribute('role') === 'menu')`, 5000);
  await sleep(450);
  return true;
}

async function measureOpenSurfaces() {
  return evaluate(`(() => {
    const trigger = document.querySelector('[data-testid="conversation-status-model-button"]');
    const surfaces = window.__r10.topSurfaces();
    return surfaces.map((el) => ({
      ...window.__r10.measureSurface(el, trigger.getAttribute('aria-expanded') === 'true' || el.getAttribute('role') === 'menu' ? trigger : null),
      items: window.__r10.describeElements(el).slice(0, 80),
      inputs: window.__r10.searchInputs(),
    }));
  })()`);
}

async function runStatusBar() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  const chatReady = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]')) && Boolean(document.querySelector('[data-testid="conversation-status-bar"]'))`, 15000);
  checks.chatReady = chatReady;
  await sleep(1200);
  await installHelpers();

  checks.base = await evaluate(`(() => {
    const q = (sel) => document.querySelector(sel);
    return {
      barRect: window.__r10.rect(q('[data-testid="conversation-status-bar"]')),
      barText: window.__r10.cleanText(q('[data-testid="conversation-status-bar"]'), 300),
      modelButtonRect: window.__r10.rect(q('[data-testid="conversation-status-model-button"]')),
      modelButtonText: window.__r10.cleanText(q('[data-testid="conversation-status-model-button"]'), 160),
      modelLabelText: window.__r10.cleanText(q('[data-testid="conversation-status-model"]'), 160),
      modeRect: window.__r10.rect(q('[data-testid="conversation-status-mode"]')),
      ringRect: window.__r10.rect(q('[data-testid="status-context-ring"]')),
      composerRect: window.__r10.composerRect(),
      composerAreaPresent: Boolean(q('[data-testid="conversation-composer-area"]')),
      viewport: { width: window.innerWidth, height: window.innerHeight },
    };
  })()`);
  if (!chatReady) {
    report.notes.push('Chat page did not finish loading; status bar checks skipped.');
    report.checks.statusBar = checks;
    flushLogs('statusBar');
    return;
  }

  await openModelMenu();
  checks.level1 = await measureOpenSurfaces();
  await shot('status-bar-model-menu.png');

  const submenus = {};
  for (const keyword of ['Model', 'Effort', 'Context']) {
    await closeOverlays();
    const reopened = await openModelMenu();
    const entry = { keyword, reopened, found: false };
    if (!reopened) {
      entry.reason = 'conversation-status-model-button could not open a menu';
      submenus[keyword.toLowerCase()] = entry;
      continue;
    }
    const triggerInfo = await evaluate(`((keyword) => {
      const pattern = new RegExp('^\\\\s*' + keyword + '\\\\b', 'i');
      const menus = window.__r10.topSurfaces();
      for (const menu of menus) {
        const candidates = [...menu.querySelectorAll('button, [role="menuitem"], [role="menuitemradio"], [role="option"]')].filter((el) => window.__r10.visible(el));
        const match = candidates.find((el) => {
          const text = window.__r10.cleanText(el, 200);
          const testid = el.getAttribute('data-testid') || '';
          const hasPopup = el.hasAttribute('aria-haspopup') || el.getAttribute('aria-haspopup') !== null;
          return (pattern.test(text) || /submenu/i.test(testid)) && (hasPopup || pattern.test(text));
        });
        if (match) {
          match.click();
          return { clicked: true, text: window.__r10.cleanText(match, 200), testid: match.getAttribute('data-testid'), role: match.getAttribute('role'), ariaHaspopup: match.getAttribute('aria-haspopup'), rect: window.__r10.rect(match) };
        }
      }
      return { clicked: false, menuItemTexts: menus.flatMap((menu) => window.__r10.describeElements(menu).map((item) => item.text)).slice(0, 30) };
    })(${JSON.stringify(keyword)})`);
    entry.trigger = triggerInfo;
    entry.found = Boolean(triggerInfo?.clicked);
    if (entry.found) {
      await sleep(650);
      entry.surfaces = await measureOpenSurfaces();
      entry.searchInputs = await evaluate(`window.__r10.searchInputs()`);
      entry.screenshot = `status-bar-${keyword.toLowerCase()}-submenu.png`;
      await shot(entry.screenshot);
    } else {
      entry.reason = `No level-1 menu item starting with "${keyword}" in captured build`;
    }
    submenus[keyword.toLowerCase()] = entry;
  }
  checks.submenus = submenus;
  await closeOverlays();

  const ringClicked = await evaluate(`(() => {
    const ring = document.querySelector('[data-testid="status-context-ring"]');
    if (!ring) return false;
    ring.click();
    return true;
  })()`);
  checks.contextPopoverOpen = await waitFor(`Boolean(document.querySelector('[data-testid="status-context-popover"]'))`, 6000);
  await sleep(600);
  checks.contextPopover = await evaluate(`(() => {
    const popover = document.querySelector('[data-testid="status-context-popover"]');
    const ring = document.querySelector('[data-testid="status-context-ring"]');
    if (!popover) return { open: false, ringClicked: ${ringClicked} };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pr = window.__r10.rect(popover);
    const rr = window.__r10.rect(ring);
    const cr = window.__r10.composerRect();
    const text = window.__r10.cleanText(popover, 1200);
    const tokensSection = popover.querySelector('[data-testid="usage-tokens"]');
    const contextRow = popover.querySelector('[data-testid="usage-context-row"]');
    const contextLabelEl = [...popover.querySelectorAll('dt, span, div')].find((el) => (el.textContent || '').trim() === 'Context' && el.children.length === 0) || null;
    const labelRect = window.__r10.rect(contextLabelEl);
    const breakdownRows = [...popover.querySelectorAll('[data-context-breakdown-row]')].map((row) => window.__r10.cleanText(row, 160));
    const arrowSvgs = [...popover.querySelectorAll('svg')].map((svg) => ({ rect: window.__r10.rect(svg), ariaHidden: svg.getAttribute('aria-hidden') }));
    const hoverTarget = popover.querySelector('button');
    const cacheHitMatch = text.match(/cache[^|]{0,60}?\\d+(?:\\.\\d+)?\\s*%/i);
    return {
      open: true,
      rect: pr,
      triggerRect: rr,
      rightEdgeDeltaFromTrigger: Math.round((pr.right - rr.right) * 10) / 10,
      rightGapToViewport: Math.round((vw - pr.right) * 10) / 10,
      withinViewport: pr.left >= 0 && pr.top >= 0 && pr.right <= vw && pr.bottom <= vh,
      overlapsComposer: cr ? !(pr.right <= cr.left || pr.left >= cr.right || pr.bottom <= cr.top || pr.top >= cr.bottom) : null,
      text,
      tokensSection: tokensSection ? { rect: window.__r10.rect(tokensSection), text: window.__r10.cleanText(tokensSection, 400) } : null,
      tokensHasArrows: /↑|↓/.test(text),
      tokensHasCached: /cached/i.test(text),
      tokensHasReasoning: /reasoning/i.test(text),
      cacheHitRate: cacheHitMatch ? cacheHitMatch[0] : null,
      contextRow: contextRow ? { rect: window.__r10.rect(contextRow), text: window.__r10.cleanText(contextRow, 400) } : null,
      contextLabel: labelRect ? { text: 'Context', rect: labelRect, leftInsetFromPopover: Math.round((labelRect.left - pr.left) * 10) / 10 } : null,
      contextLabelLeftBlankWidth: labelRect ? Math.round((labelRect.left - pr.left) * 10) / 10 : null,
      breakdownRowCount: breakdownRows.length,
      breakdownRows,
      svgCount: arrowSvgs.length,
      hasToggleButton: Boolean(hoverTarget),
    };
  })()`);
  if (checks.contextPopover.open) {
    await shot('context-popover.png');
  }
  await closeOverlays();
  flushLogs('statusBar');
  report.checks.statusBar = checks;
}

async function runComposerAt() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3000);
  await waitFor(`Boolean(document.querySelector('[data-testid="composer-mention-button"]'))`, 12000);
  await sleep(900);
  await installHelpers();

  checks.before = await evaluate(`(() => {
    const area = document.querySelector('[data-testid="conversation-composer-area"]');
    const textarea = area ? area.querySelector('textarea') : document.querySelector('textarea');
    const button = document.querySelector('[data-testid="composer-mention-button"]');
    return {
      textareaFound: Boolean(textarea),
      textareaValue: textarea ? textarea.value : null,
      mentionButtonRect: window.__r10.rect(button),
      mentionButtonLabel: button ? button.getAttribute('aria-label') : null,
      libraryOpen: Boolean(document.querySelector('[data-library-menu], [data-testid="library-menu"]')),
      composerRect: window.__r10.composerRect(),
    };
  })()`);
  const clicked = await evaluate(`(() => {
    const button = document.querySelector('[data-testid="composer-mention-button"]');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  checks.clicked = clicked;
  await sleep(900);
  checks.after = await evaluate(`(() => {
    const area = document.querySelector('[data-testid="conversation-composer-area"]');
    const textarea = area ? area.querySelector('textarea') : document.querySelector('textarea');
    const library = document.querySelector('[data-library-menu], [data-testid="library-menu"]');
    const listbox = document.querySelector('[role="listbox"][aria-label]');
    const options = [...(library || listbox || document).querySelectorAll('[role="option"]')].filter((el) => window.__r10.visible(el));
    return {
      textareaValue: textarea ? textarea.value : null,
      textareaEmpty: textarea ? textarea.value === '' : null,
      selectionStart: textarea ? textarea.selectionStart : null,
      libraryOpen: Boolean(library || listbox),
      libraryRect: window.__r10.rect(library || listbox),
      libraryLabel: (library || listbox)?.getAttribute('aria-label') || null,
      libraryText: window.__r10.cleanText(library || listbox, 300),
      optionCount: options.length,
      optionTexts: options.slice(0, 12).map((el) => window.__r10.cleanText(el, 120)),
      composerRect: window.__r10.composerRect(),
      placeholderVisible: Boolean(document.querySelector('[data-testid="composer-placeholder"]')),
    };
  })()`);
  await shot('composer-at.png');
  flushLogs('composerAt');
  report.checks.composerAt = checks;
}

async function runGitHubOAuth() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/settings`, 3000);
  const navReady = await waitFor(`Boolean(document.querySelector('nav[aria-label="Settings"]'))`, 12000);
  checks.settingsLoaded = navReady;
  await sleep(800);
  await installHelpers();
  checks.githubTabClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('nav[aria-label="Settings"] li > button[role="option"]')].find((el) => (el.innerText || '').trim() === 'GitHub');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  checks.sectionFound = await waitFor(`Boolean(document.querySelector('[data-subsetting-id="oauth-custom-override"]'))`, 8000);
  await sleep(500);
  checks.defaultState = await evaluate(`(() => {
    const section = document.querySelector('[data-subsetting-id="oauth-custom-override"]');
    if (!section) return { found: false };
    section.scrollIntoView({ block: 'center' });
    const heading = [...section.querySelectorAll('h1, h2, h3, h4, [role="heading"], button, summary')]
      .find((el) => /Use a custom GitHub OAuth App/i.test(el.innerText || el.textContent || '')) || null;
    const toggleButton = [...section.querySelectorAll('button, summary')]
      .find((el) => /Use a custom GitHub OAuth App/i.test(el.innerText || el.textContent || '')) || null;
    const inputs = [...section.querySelectorAll('input')].filter((el) => window.__r10.visible(el));
    const container = section.querySelector('div.mt-2, div[class*="border"]');
    return {
      found: true,
      sectionRect: window.__r10.rect(section),
      headingTag: heading ? heading.tagName.toLowerCase() : null,
      headingText: heading ? window.__r10.cleanText(heading, 160) : null,
      headingRect: window.__r10.rect(heading),
      toggleTag: toggleButton ? toggleButton.tagName.toLowerCase() : null,
      toggleText: toggleButton ? window.__r10.cleanText(toggleButton, 160) : null,
      toggleRect: window.__r10.rect(toggleButton),
      ariaExpanded: toggleButton ? toggleButton.getAttribute('aria-expanded') : null,
      toggleChevron: toggleButton ? ((toggleButton.innerText || '').trim().charAt(0) || '') : null,
      hasCollapseToggle: Boolean(toggleButton),
      visibleInputCount: inputs.length,
      inputRects: inputs.map((el) => window.__r10.rect(el)),
      inputsVisibleByDefault: inputs.length > 0,
      expandedByDefault: inputs.length > 0 || heading !== null,
      detailsOpen: section.querySelector('details')?.open ?? null,
      text: window.__r10.cleanText(section, 400),
      containerRect: window.__r10.rect(container),
    };
  })()`);
  await sleep(300);
  await shot('settings-github-oauth.png');

  if (checks.defaultState.hasCollapseToggle) {
    checks.toggleClicked = await evaluate(`(() => {
      const section = document.querySelector('[data-subsetting-id="oauth-custom-override"]');
      const button = [...section.querySelectorAll('button, summary')].find((el) => /Use a custom GitHub OAuth App/i.test(el.innerText || el.textContent || ''));
      if (!button) return false;
      button.click();
      return true;
    })()`);
    await sleep(500);
    checks.afterToggle = await evaluate(`(() => {
      const section = document.querySelector('[data-subsetting-id="oauth-custom-override"]');
      if (!section) return { found: false };
      const button = [...section.querySelectorAll('button, summary')].find((el) => /Use a custom GitHub OAuth App/i.test(el.innerText || el.textContent || ''));
      const inputs = [...section.querySelectorAll('input')].filter((el) => window.__r10.visible(el));
      return {
        toggleText: button ? window.__r10.cleanText(button, 160) : null,
        ariaExpanded: button ? button.getAttribute('aria-expanded') : null,
        visibleInputCount: inputs.length,
        inputs: inputs.map((el) => ({ label: el.getAttribute('aria-label') || el.getAttribute('placeholder'), rect: window.__r10.rect(el) })),
        sectionRect: window.__r10.rect(section),
        text: window.__r10.cleanText(section, 500),
      };
    })()`);
    await shot('settings-github-oauth-expanded.png');
  } else {
    checks.toggleClicked = false;
    checks.afterToggle = { skipped: 'no collapse toggle; section is always expanded' };
  }
  flushLogs('githubOAuth');
  report.checks.githubOAuth = checks;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false });
  await runStatusBar();
  await runComposerAt();
  await runGitHubOAuth();
  const submenus = report.checks.statusBar?.submenus || {};
  const submenuStatus = {};
  for (const keyword of ['model', 'effort', 'context']) {
    submenuStatus[keyword] = submenus[keyword]?.found ? 'present' : 'not-found-in-captured-build';
  }
  report.featureStatus = {
    statusBarSubmenus: submenuStatus,
    contextTokensBlock: Boolean(report.checks.statusBar?.contextPopover?.tokensSection),
    composerAtClearsTextarea: report.checks.composerAt?.after?.textareaEmpty ?? null,
    githubOAuthDefaultExpanded: report.checks.githubOAuth?.defaultState?.expandedByDefault ?? null,
  };
  const missingSubmenus = Object.entries(submenuStatus)
    .filter(([, status]) => status !== 'present')
    .map(([keyword]) => keyword);
  if (missingSubmenus.length > 0) {
    const seenItems =
      Object.values(submenus)
        .map((entry) => entry?.trigger?.menuItemTexts)
        .find((items) => Array.isArray(items) && items.length > 0) || [];
    report.notes.push(
      `Status bar level-1 menu is missing submenu rows for: ${missingSubmenus.join(', ')}; submenu checks for those are reported as not found in the captured build (not as pass). Captured level-1 items: ${JSON.stringify(seenItems)}.`,
    );
  }
} catch (error) {
  report.notes.push(`capture failed: ${error instanceof Error ? error.stack || error.message : String(error)}`);
  console.error(error);
} finally {
  socket.close();
  killChild(browser);
  finish(0);
}
