#!/usr/bin/env node
// Round-18 visual QA capture: provider custom headers form, workspace/session context menus with icons,
// context popover spacing, repo header token arrows, user message time/copy position, edit message UI,
// status bar without Retry vs error row Retry.
// Seeds a temp SQLite DB, starts backend + Vite from a checkout with node_modules, starts fake provider and
// fake GitHub API servers, drives headless Edge over CDP and writes screens/ + report.json.
// Usage: node docs/qa/round18/capture-round18.mjs [--repo <path>] [--out <dir>]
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
  const explicit = argValue('--repo') || process.env.R18_REPO;
  if (explicit) return path.resolve(explicit);
  const viteBin = (root) => path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const candidates = [worktreeRoot, 'D:/31702/_r18_verify', process.cwd()];
  return candidates.find((root) => fs.existsSync(viteBin(root))) || worktreeRoot;
}

const repo = resolveRepo();
const outDir = path.resolve(argValue('--out', scriptDir));
const screensDir = path.join(outDir, 'screens');
const reportPath = path.join(outDir, 'report.json');
const vitePort = Number(argValue('--vite-port', process.env.R18_VITE_PORT || '5496'));
const backendPort = Number(argValue('--backend-port', process.env.R18_BACKEND_PORT || '7962'));
const providerPort = Number(argValue('--provider-port', process.env.R18_PROVIDER_PORT || '7970'));
const githubPort = Number(argValue('--github-port', process.env.R18_GITHUB_PORT || '4692'));
const baseUrl = `http://localhost:${vitePort}`;
const VIEWPORT = { width: 1600, height: 1000 };
const SESSION_ID = 'sess_r18_main';
const SESSION_ERROR_ID = 'sess_r18_error';
const PROVIDER_ID = 'prov_r18';
const PROVIDER_MODEL_ID = `${PROVIDER_ID}::claude-sonnet-4-5`;
const REPO_OWNER = 'boxiaolanya2008';
const REPO_NAME = 'github-app-opensoure';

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
  fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# Round 18 sample workspace\n');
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

  put('accounts', 'acct_r18_qa', {
    id: 'acct_r18_qa',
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

  put('workspaces', 'ws_r18_1t', {
    id: 'ws_r18_1t',
    name: REPO_NAME,
    path: workspaceDir,
    isGit: false,
    branch: null,
    baseBranch: null,
    remoteUrl: `https://github.com/${REPO_OWNER}/${REPO_NAME}`,
    repositoryFullName: `${REPO_OWNER}/${REPO_NAME}`,
    lastOpenedAt: ago(3600),
    createdAt: ago(3600),
    updatedAt: ago(3600),
    archivedAt: null,
    pinned: false,
    layout: null,
  });

  put('model_providers', PROVIDER_ID, {
    id: PROVIDER_ID,
    name: 'QA Provider',
    kind: 'openai',
    baseUrl: `http://127.0.0.1:${providerPort}/v1`,
    apiKey: 'qa-placeholder-key',
    models: ['claude-sonnet-4-5', 'gpt-4o-mini'],
    enabled: true,
    contextWindow: 200000,
    headers: { 'X-Session-Id': 'qa-session', 'X-Team': 'qa-team' },
    createdAt: ago(3600),
    updatedAt: ago(3600),
  });
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    'active_model',
    JSON.stringify(PROVIDER_MODEL_ID),
  );

  const contextWindow = {
    tokenLimit: 200000,
    inputTokenLimit: 180000,
    currentTokens: 51200,
    systemTokens: 6200,
    toolDefinitionsTokens: 9400,
    mcpToolsTokens: 1200,
    conversationTokens: 35600,
    bufferTokens: 8000,
  };
  const tokenUsage = {
    totalInputTokens: 48200,
    totalOutputTokens: 9100,
    totalCachedTokens: 16400,
    totalReasoningTokens: 2600,
  };

  put('sessions', SESSION_ID, {
    id: SESSION_ID,
    title: 'Round 18 visual QA',
    cwd: workspaceDir,
    createdAt: ago(120),
    updatedAt: ago(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r18_1t',
    workspaceName: REPO_NAME,
    workspacePath: workspaceDir,
    repositoryFullName: `${REPO_OWNER}/${REPO_NAME}`,
    model: 'claude-sonnet-4-5',
    modelId: PROVIDER_MODEL_ID,
    status: 'completed',
    isRunning: false,
    isLoading: false,
    hasUnread: false,
    pinned: false,
    archivedAt: null,
    currentMode: 'interactive',
    contextWindow,
    tokenUsage,
  });

  put('sessions', SESSION_ERROR_ID, {
    id: SESSION_ERROR_ID,
    title: 'Round 18 failed status QA',
    cwd: workspaceDir,
    createdAt: ago(140),
    updatedAt: ago(20),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r18_1t',
    workspaceName: REPO_NAME,
    workspacePath: workspaceDir,
    repositoryFullName: `${REPO_OWNER}/${REPO_NAME}`,
    model: 'claude-sonnet-4-5',
    modelId: PROVIDER_MODEL_ID,
    status: 'failed',
    isRunning: false,
    isLoading: false,
    hasUnread: false,
    pinned: false,
    archivedAt: null,
    currentMode: 'interactive',
  });

  const mainMessages = [
    { id: 'm01', role: 'user', content: 'Inspect the workspace and summarize it.', createdAt: ago(90) },
    {
      id: 'm02',
      role: 'assistant',
      kind: 'text',
      content: 'The workspace contains `README.md` and `src/app.ts`.',
      status: 'complete',
      createdAt: ago(60),
    },
  ];
  for (const message of mainMessages) put('messages', message.id, { sessionId: SESSION_ID, ...message });

  const errorMessages = [
    { id: 'e01', role: 'user', content: 'Run the build.', createdAt: ago(110) },
    {
      id: 'e02',
      role: 'assistant',
      kind: 'error',
      status: 'error',
      content: 'The model provider returned an error while responding.',
      createdAt: ago(30),
    },
  ];
  for (const message of errorMessages) put('messages', message.id, { sessionId: SESSION_ERROR_ID, ...message });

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

const githubRepo = {
  id: 1,
  name: REPO_NAME,
  full_name: `${REPO_OWNER}/${REPO_NAME}`,
  owner: { login: REPO_OWNER },
  description: 'Round 18 QA repository',
  default_branch: 'master',
  private: false,
  archived: false,
  html_url: `https://github.com/${REPO_OWNER}/${REPO_NAME}`,
  language: 'TypeScript',
  stargazers_count: 12,
  forks_count: 3,
  subscribers_count: 2,
  watchers_count: 12,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-12-30T00:00:00Z',
  pushed_at: '2026-12-30T00:00:00Z',
};
const githubServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const p = url.pathname;
  const json = (data, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  if (p === '/user/repos') return json([githubRepo]);
  if (p === `/repos/${REPO_OWNER}/${REPO_NAME}`) return json(githubRepo);
  if (p === `/repos/${REPO_OWNER}/${REPO_NAME}/languages`) return json({ TypeScript: 12000, CSS: 3000 });
  if (/\/releases$/.test(p)) return json([]);
  if (/\/contributors$/.test(p)) return json([]);
  if (/\/stats\/contributors$/.test(p)) return json([]);
  if (/\/deployments$/.test(p)) return json([]);
  if (/\/commits$/.test(p)) return json([]);
  if (/\/issues$/.test(p)) return json([]);
  if (/\/pulls$/.test(p)) return json([]);
  if (/\/contents/.test(p)) return json([]);
  if (/\/subscription$/.test(p)) return json({ subscribed: false, ignored: false });
  return json({ message: 'Not Found' }, 404);
});
await new Promise((resolve, reject) => {
  githubServer.once('error', reject);
  githubServer.listen(githubPort, '127.0.0.1', resolve);
});

const qaRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'r18-visual-qa-'));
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
    GITHUB_WEB_BASE_URL: `http://127.0.0.1:${githubPort}`,
    GITHUB_API_BASE_URL: `http://127.0.0.1:${githubPort}`,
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
    errorSessionId: SESSION_ERROR_ID,
    screenshotDir: 'screens',
    tempDb: dbPath,
    workspaceDir,
    items: {
      '1-provider-custom-headers': 'R18-02 (merged, PR #535)',
      '2-workspace-context-menu': 'R18-01 (merged, PR #554) + R18-20 (merged, PR #549)',
      '3-session-context-menu-icons': 'R18-03 (merged, PR #557)',
      '4-context-popover-spacing': 'R18-04 (merged, PR #543)',
      '5-repo-token-arrows': 'R18-05 (branch feat/r18-05-token-arrows, merged into verify checkout for capture) + R18-17 (merged, PR #540)',
      '6-user-message-details': 'R18-06 (merged, PR #552)',
      '7-edit-message': 'R18-07/R18-19 (not merged at capture time)',
      '8-status-bar-retry': 'R18-08 (merged, PR #532)',
    },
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
  githubServer.closeAllConnections?.();
  githubServer.close();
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r18-cdp-'));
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
    console.log(`shot ${name} FAILED`);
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
  window.__r18 = {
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
    text(el, max) {
      return ((el && (el.innerText || el.textContent)) || '').replace(/\\s+/g, ' ').trim().slice(0, max || 400);
    },
    menus() {
      return [...document.querySelectorAll('[role="menu"]')].filter((el) => this.visible(el));
    },
    setInput(el, value) {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    describeMenu(root) {
      if (!root) return null;
      const items = [...root.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], button')]
        .filter((el) => this.visible(el))
        .map((el) => {
          const svgs = [...el.querySelectorAll('svg')].filter((svg) => this.visible(svg) && !svg.closest('[data-submenu-chevron], [data-chevron]'));
          return {
            text: this.text(el, 120),
            role: el.getAttribute('role'),
            testid: el.getAttribute('data-testid'),
            disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
            hasSubmenu: el.getAttribute('aria-haspopup') === 'menu' || Boolean(el.querySelector('[data-workspace-submenu-trigger], [data-session-submenu-trigger]')),
            iconCount: svgs.length,
            iconBoxes: svgs.slice(0, 1).map((svg) => { const r = svg.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }),
            isDanger: /danger/i.test(el.className || ''),
            rect: this.rect(el),
          };
        });
      return {
        testid: root.getAttribute('data-testid'),
        ariaLabel: root.getAttribute('aria-label'),
        rect: this.rect(root),
        itemCount: items.length,
        itemsWithIcon: items.filter((it) => it.iconCount > 0).length,
        items,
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
async function mouseClick(x, y, button = 'left') {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await sleep(60);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1 });
  await sleep(50);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1 });
}
async function rightClick(x, y) {
  await mouseClick(x, y, 'right');
  await sleep(500);
}
async function closeOverlays() {
  for (const key of ['Escape', 'Escape']) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(120);
  }
  await mouseClick(800, 500);
  await sleep(250);
}

async function captureProviderForm() {
  const out = { status: 'not-measured' };
  await navigate(`${baseUrl}/settings`, 3000);
  await installHelpers();
  const ready = await waitFor(`Boolean(document.querySelector('nav[aria-label="Settings"]'))`, 12000);
  out.settingsReady = ready;
  if (!ready) return out;
  await evaluate(`(() => {
    const tab = [...document.querySelectorAll('nav[aria-label="Settings"] [role="option"]')].find((el) => /^model providers$/i.test(window.__r18.text(el, 40)));
    if (tab) tab.click();
  })()`);
  const viewReady = await waitFor(`Boolean(document.querySelector('[data-testid="model-providers-settings"]'))`, 8000);
  out.viewReady = viewReady;
  if (!viewReady) return out;
  await sleep(600);

  out.seededProviderHeaders = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="model-provider-${PROVIDER_ID}"]');
    return row ? { present: true, text: window.__r18.text(row, 300) } : { present: false };
  })()`);

  const addClicked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /^Add provider$/i.test(window.__r18.text(b, 40)));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  out.addClicked = addClicked;
  const formReady = await waitFor(`Boolean(document.querySelector('[data-testid="model-provider-form"]'))`, 4000);
  out.formReady = formReady;
  if (formReady) {
    await evaluate(`(() => {
      const form = document.querySelector('[data-testid="model-provider-form"]');
      const name = form.querySelector('[data-testid="model-provider-name-input"]');
      if (name) window.__r18.setInput(name, 'QA Custom Provider');
      const add = form.querySelector('[data-testid="model-provider-add-header"]');
      if (add) add.click();
      if (add) add.click();
      return true;
    })()`);
    await sleep(300);
    await evaluate(`(() => {
      const form = document.querySelector('[data-testid="model-provider-form"]');
      const names = [...form.querySelectorAll('[data-testid="model-provider-header-name"]')];
      const values = [...form.querySelectorAll('[data-testid="model-provider-header-value"]')];
      if (names[0]) window.__r18.setInput(names[0], 'X-Session-Id');
      if (values[0]) window.__r18.setInput(values[0], 'qa-session');
      if (names[1]) window.__r18.setInput(names[1], 'X-Team');
      if (values[1]) window.__r18.setInput(values[1], 'qa-team');
      return true;
    })()`);
    await sleep(300);
    out.addForm = await evaluate(`(() => {
      const field = document.querySelector('[data-testid="model-provider-field-headers"]');
      if (!field) return { present: false };
      return {
        present: true,
        rect: window.__r18.rect(field),
        text: window.__r18.text(field, 400),
        heading: window.__r18.text(field.querySelector('span'), 80),
        rowCount: field.querySelectorAll('[data-testid="model-provider-header-row"]').length,
        rows: [...field.querySelectorAll('[data-testid="model-provider-header-row"]')].map((row) => ({
          name: row.querySelector('[data-testid="model-provider-header-name"]')?.value ?? null,
          value: row.querySelector('[data-testid="model-provider-header-value"]')?.value ?? null,
          namePlaceholder: row.querySelector('[data-testid="model-provider-header-name"]')?.getAttribute('placeholder') ?? null,
          valuePlaceholder: row.querySelector('[data-testid="model-provider-header-value"]')?.getAttribute('placeholder') ?? null,
          rect: window.__r18.rect(row),
        })),
        addHeaderButton: (() => {
          const b = field.querySelector('[data-testid="model-provider-add-header"]');
          return b ? { text: window.__r18.text(b, 40), rect: window.__r18.rect(b) } : null;
        })(),
        formRect: window.__r18.rect(document.querySelector('[data-testid="model-provider-form"]')),
      };
    })()`);
    const formRect = out.addForm?.formRect;
    if (formRect) {
      await evaluate(`document.querySelector('[data-testid="model-provider-form"]').scrollIntoView({ block: 'start' })`);
      await sleep(300);
    }
    await shot('provider-form-custom-headers-add.png');
  }

  await evaluate(`(() => {
    const cancel = [...document.querySelectorAll('[data-testid="model-provider-form"] button')].find((b) => /^Cancel$/i.test(window.__r18.text(b, 40)));
    if (cancel) cancel.click();
  })()`);
  await sleep(300);
  const editClicked = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="model-provider-${PROVIDER_ID}"]');
    const btn = row ? [...row.querySelectorAll('button')].find((b) => /^Edit$/i.test(window.__r18.text(b, 40))) : null;
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  out.editClicked = editClicked;
  const editFormReady = await waitFor(`Boolean(document.querySelector('[data-testid="model-provider-form"]'))`, 4000);
  out.editFormReady = editFormReady;
  if (editFormReady) {
    await sleep(400);
    out.editForm = await evaluate(`(() => {
      const form = document.querySelector('[data-testid="model-provider-form"]');
      const field = form.querySelector('[data-testid="model-provider-field-headers"]');
      const title = form.querySelector('h3');
      return {
        title: title ? window.__r18.text(title, 80) : null,
        fieldPresent: Boolean(field),
        rowCount: field ? field.querySelectorAll('[data-testid="model-provider-header-row"]').length : 0,
        rows: field
          ? [...field.querySelectorAll('[data-testid="model-provider-header-row"]')].map((row) => ({
              name: row.querySelector('[data-testid="model-provider-header-name"]')?.value ?? null,
              value: row.querySelector('[data-testid="model-provider-header-value"]')?.value ?? null,
            }))
          : [],
        rect: window.__r18.rect(field),
      };
    })()`);
    await evaluate(`document.querySelector('[data-testid="model-provider-field-headers"]')?.scrollIntoView({ block: 'center' })`);
    await sleep(300);
    await shot('provider-form-custom-headers-edit.png');
  }
  out.status = out.addForm?.present && out.editForm?.fieldPresent ? 'measured' : 'missing';
  return out;
}

async function captureChatMenus() {
  const out = {};
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  await installHelpers();
  const ready = await waitFor(
    `Boolean(document.querySelector('[data-testid="conversation-body"]')) && Boolean(document.querySelector('[data-testid="repository-group-row"]'))`,
    20000,
  );
  out.chatReady = ready;
  await sleep(1200);
  if (!ready) return out;

  out.workspaceRow = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="repository-group-row"]');
    if (!row) return null;
    return { text: window.__r18.text(row, 120), workspaceId: row.getAttribute('data-workspace-id'), rect: window.__r18.rect(row) };
  })()`);
  if (out.workspaceRow) {
    const r = out.workspaceRow.rect;
    await rightClick(r.left + Math.min(80, r.width / 2), (r.top + r.bottom) / 2);
    const open = await waitFor(`Boolean(document.querySelector('[data-testid="workspace-context-menu"]')) || window.__r18.menus().length > 0`, 4000);
    out.workspaceMenu = { open };
    if (open) {
      out.workspaceMenu.menu = await evaluate(`window.__r18.describeMenu(document.querySelector('[data-testid="workspace-context-menu"]') || window.__r18.menus()[0])`);
      const labels = (out.workspaceMenu.menu?.items || []).map((it) => it.text);
      out.workspaceMenu.removeItemLabels = labels.filter((t) => /remove|delete/i.test(t));
      out.workspaceMenu.hasDeleteWorkspaceItem = labels.some((t) => /^delete workspace$/i.test(t));
      out.workspaceMenu.hasRemoveWorkspaceItem = labels.some((t) => /^remove workspace$/i.test(t));
      out.workspaceMenu.hasRemoveRepositoryItem = labels.some((t) => /^remove repository$/i.test(t));
      await shot('workspace-context-menu.png');
      await closeOverlays();
    }
  }

  out.sessionRow = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="quick-chat-session-row"][data-session-id="${SESSION_ID}"]');
    if (!row) return null;
    const btn = row.querySelector('button[data-sidebar-row]') || row;
    return { text: window.__r18.text(row, 120), rect: window.__r18.rect(btn) };
  })()`);
  if (out.sessionRow) {
    const r = out.sessionRow.rect;
    await rightClick(r.left + Math.min(90, r.width / 2), (r.top + r.bottom) / 2);
    const open = await waitFor(`Boolean(document.querySelector('[data-session-context-menu]'))`, 4000);
    out.sessionMenu = { open };
    if (open) {
      out.sessionMenu.menu = await evaluate(`window.__r18.describeMenu(document.querySelector('[data-session-context-menu]'))`);
      const items = out.sessionMenu.menu?.items || [];
      out.sessionMenu.missingIconItems = items.filter((it) => it.iconCount === 0).map((it) => it.text);
      await shot('session-context-menu.png');
      await closeOverlays();
    }
  }
  return out;
}

async function captureContextPopover() {
  const out = { status: 'not-measured' };
  await evaluate(`document.querySelector('[data-testid="status-context-ring"]')?.click()`);
  const open = await waitFor(`Boolean(document.querySelector('[data-testid="status-context-popover"]'))`, 5000);
  out.open = open;
  if (!open) return out;
  await sleep(400);
  const toggled = await evaluate(`(() => {
    const toggle = document.querySelector('[data-testid="usage-context-toggle"]');
    if (!toggle) return false;
    toggle.click();
    return true;
  })()`);
  out.toggleClicked = toggled;
  await sleep(400);
  out.detail = await evaluate(`(() => {
    const popover = document.querySelector('[data-testid="status-context-popover"]');
    const rect = window.__r18.rect(popover);
    const rows = [...popover.querySelectorAll('[data-context-breakdown-row]')].map((row) => {
      const spans = [...row.querySelectorAll('span')];
      const label = spans.find((s) => s.getAttribute('aria-hidden') === 'true' && s.className.includes('flex-1')) || spans[1];
      const cs = label ? getComputedStyle(label) : null;
      return {
        text: window.__r18.text(row, 80),
        labelText: label ? window.__r18.text(label, 60) : null,
        labelClass: label ? label.className : null,
        labelClientWidth: label ? Math.round(label.clientWidth * 10) / 10 : null,
        labelScrollWidth: label ? Math.round(label.scrollWidth * 10) / 10 : null,
        truncated: label ? label.scrollWidth > label.clientWidth + 1 : null,
        whiteSpace: cs ? cs.whiteSpace : null,
        rowRect: window.__r18.rect(row),
      };
    });
    const contextRow = popover.querySelector('[data-testid="usage-context-row"]');
    const tokensRow = popover.querySelector('[data-testid="usage-tokens"]');
    const label = contextRow ? contextRow.querySelector('dt') : null;
    return {
      rect,
      width: rect ? rect.width : null,
      style: (() => { const s = getComputedStyle(popover); return { borderRadius: s.borderTopLeftRadius, paddingTop: parseFloat(s.paddingTop), paddingLeft: parseFloat(s.paddingLeft) }; })(),
      text: window.__r18.text(popover, 800),
      rows,
      truncatedRows: rows.filter((r) => r.truncated).map((r) => r.labelText),
      contextLabelRect: window.__r18.rect(label),
      contextLabelGridColumn: contextRow ? getComputedStyle(contextRow).gridTemplateColumns : null,
      tokensText: tokensRow ? window.__r18.text(tokensRow, 200) : null,
    };
  })()`);
  await shot('context-popover.png');
  await closeOverlays();
  out.status = toggled ? 'measured' : 'context-not-expanded';
  return out;
}

async function captureUserMessageDetails() {
  const out = { status: 'not-measured' };
  const info = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="conversation-message-row"][data-role="user"]');
    if (!row) return null;
    return window.__r18.rect(row);
  })()`);
  out.rowRect = info;
  if (!info) return out;
  await mouseMove(info.left + info.width / 2, (info.top + info.bottom) / 2);
  await sleep(500);
  out.detail = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="conversation-message-row"][data-role="user"]');
    const bubble = row.querySelector('[data-testid="user-message-bubble"]');
    const actions = row.querySelector('[data-testid="user-message-actions"]');
    if (!bubble || !actions) return { present: false };
    const inner = actions.firstElementChild;
    const time = actions.querySelector('time');
    const copyBtn = actions.querySelector('button[aria-label]');
    const copyRect = window.__r18.rect(copyBtn);
    const timeRect = window.__r18.rect(time);
    const bubbleRect = window.__r18.rect(bubble);
    const actionsRect = window.__r18.rect(actions);
    const innerRect = window.__r18.rect(inner);
    const cs = getComputedStyle(actions);
    const copyCs = copyBtn ? getComputedStyle(copyBtn) : null;
    const timeCs = time ? getComputedStyle(time) : null;
    const children = inner ? [...inner.children].map((el) => el.tagName.toLowerCase() + (el.getAttribute('data-testid') ? '[' + el.getAttribute('data-testid') + ']' : '')) : [];
    return {
      present: true,
      bubbleRect,
      actionsRect,
      innerRect,
      timeText: window.__r18.text(time, 40),
      timeTitle: time ? time.getAttribute('title') : null,
      timeRect,
      copyRect,
      copyLabel: copyBtn ? copyBtn.getAttribute('aria-label') : null,
      copyTitle: copyBtn ? copyBtn.getAttribute('title') : null,
      childrenOrder: children,
      timeBeforeCopy: Boolean(timeRect && copyRect && timeRect.left < copyRect.left),
      gapTimeToCopy: timeRect && copyRect ? Math.round((copyRect.left - timeRect.right) * 10) / 10 : null,
      gapTimeToCopyY: timeRect && copyRect ? Math.round((((copyRect.top + copyRect.bottom) / 2) - ((timeRect.top + timeRect.bottom) / 2)) * 10) / 10 : null,
      rightDeltaActionsVsBubble: Math.round((actionsRect.right - bubbleRect.right) * 10) / 10,
      rightDeltaInnerVsBubble: innerRect ? Math.round((innerRect.right - bubbleRect.right) * 10) / 10 : null,
      actionsJustify: cs.justifyContent,
      actionsMarginTop: parseFloat(cs.marginTop),
      actionsOpacity: cs.opacity,
      timeFontSize: timeCs ? parseFloat(timeCs.fontSize) : null,
      timeColor: timeCs ? timeCs.color : null,
      copyFontSize: copyCs ? parseFloat(copyCs.fontSize) : null,
      bubbleBottomToActionsTop: Math.round((actionsRect.top - bubbleRect.bottom) * 10) / 10,
      editButtonPresent: Boolean(row.querySelector('[data-testid="message-edit-button"]')),
      editButtonInActions: Boolean(actions.querySelector('[data-testid="message-edit-button"]')),
    };
  })()`);
  await shot('user-message-actions.png');
  out.status = out.detail?.present ? 'measured' : 'missing';
  return out;
}

async function captureEditMessage() {
  const out = { status: 'not-measured' };
  const probe = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="conversation-message-row"][data-role="user"]');
    if (!row) return { rowPresent: false };
    const editButton = row.querySelector('[data-testid="message-edit-button"], [data-edit-message-button]');
    const more = row.querySelector('[data-testid="message-more-actions"]');
    if (more) more.click();
    return {
      rowPresent: true,
      editButtonPresent: Boolean(editButton),
      editButtonClickable: editButton ? window.__r18.visible(editButton) : false,
      moreButtonPresent: Boolean(more),
    };
  })()`);
  out.probe = probe;
  await sleep(400);
  out.menuItems = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"][aria-label="More response actions"]');
    if (!menu) return [];
    return [...menu.querySelectorAll('[role="menuitem"], button')].map((el) => window.__r18.text(el, 120)).filter(Boolean);
  })()`);
  await closeOverlays();
  if (probe.editButtonPresent) {
    await evaluate(`document.querySelector('[data-testid="conversation-message-row"][data-role="user"] [data-testid="message-edit-button"], [data-testid="conversation-message-row"][data-role="user"] [data-edit-message-button]')?.click()`);
    await sleep(600);
    out.afterClick = await evaluate(`(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const textarea = [...document.querySelectorAll('textarea')].filter((el) => window.__r18.visible(el) && el.value.includes('Inspect the workspace'));
      return {
        dialogPresent: Boolean(dialog),
        dialogText: dialog ? window.__r18.text(dialog, 600) : null,
        inlineTextareaPresent: textarea.length > 0,
        buttons: dialog ? [...dialog.querySelectorAll('button')].map((b) => window.__r18.text(b, 60)) : [],
      };
    })()`);
    await shot('edit-message-state.png');
    await closeOverlays();
    out.status = 'measured';
  } else {
    out.status = 'missing-edit-button';
    report.notes.push('Item 7 (edit message): user message has no Edit button / edit-state / revert-code dialog in this capture checkout; R18-07/R18-19 edit UI is not merged on master yet.');
  }
  return out;
}

async function captureRepoTokenArrows() {
  const out = { status: 'not-measured' };
  await navigate(`${baseUrl}/${REPO_OWNER}/${REPO_NAME}/pulse`, 3500);
  await installHelpers();
  const headerReady = await waitFor(
    `Boolean(document.querySelector('[data-testid="repository-header-title"]')) || Boolean(document.querySelector('[data-testid="repo-token-usage"]'))`,
    15000,
  );
  out.headerReady = headerReady;
  await sleep(1200);
  out.probe = await evaluate(`(() => {
    const usage = document.querySelector('[data-testid="repo-token-usage"]');
    const nav = document.querySelector('nav[aria-label="Repository pages"]');
    const pulseLink = nav ? [...nav.querySelectorAll('a')].find((a) => /^Pulse$/i.test(window.__r18.text(a, 30))) : null;
    const added = document.querySelector('[data-testid="repository-header-action"]');
    if (!usage) {
      return {
        present: false,
        pageText: window.__r18.text(document.querySelector('main') || document.body, 300),
        navLinks: nav ? [...nav.querySelectorAll('a')].map((a) => window.__r18.text(a, 30)) : [],
        url: location.pathname,
      };
    }
    return {
      present: true,
      text: window.__r18.text(usage, 120),
      title: usage.getAttribute('title'),
      ariaLabel: usage.getAttribute('aria-label'),
      rect: window.__r18.rect(usage),
      pulseRect: window.__r18.rect(pulseLink),
      gapFromPulseRight: pulseLink ? Math.round((window.__r18.rect(usage).left - window.__r18.rect(pulseLink).right) * 10) / 10 : null,
      beforeActions: added ? window.__r18.rect(usage).right <= window.__r18.rect(added).left + 1 : null,
      overlapsActions: added ? !(window.__r18.rect(usage).right <= window.__r18.rect(added).left || window.__r18.rect(usage).left >= window.__r18.rect(added).right) : null,
      uploaded: (() => { const el = usage.querySelector('[data-testid="repo-token-uploaded"]'); return el ? { text: window.__r18.text(el, 40), rect: window.__r18.rect(el), hasSvg: Boolean(el.querySelector('svg')) } : null; })(),
      downloaded: (() => { const el = usage.querySelector('[data-testid="repo-token-downloaded"]'); return el ? { text: window.__r18.text(el, 40), rect: window.__r18.rect(el), hasSvg: Boolean(el.querySelector('svg')) } : null; })(),
      navText: nav ? window.__r18.text(nav, 200) : null,
      fontStyle: (() => { const s = getComputedStyle(usage); return { fontSize: parseFloat(s.fontSize), color: s.color, fontVariantNumeric: s.fontVariantNumeric }; })(),
    };
  })()`);
  await shot('repo-header-token-arrows.png');
  out.status = out.probe?.present ? 'measured' : 'missing-token-usage';
  if (!out.probe?.present) {
    report.notes.push('Item 5 (repo token arrows): repo-token-usage element not rendered in this capture checkout.');
  }
  return out;
}

async function captureStatusBarRetry() {
  const out = { status: 'not-measured' };
  await navigate(`${baseUrl}/chats/${SESSION_ERROR_ID}`, 3500);
  await installHelpers();
  const ready = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-status-bar"]'))`, 15000);
  out.ready = ready;
  await sleep(1200);
  out.detail = await evaluate(`(() => {
    const bar = document.querySelector('[data-testid="conversation-status-bar"]');
    const body = document.querySelector('[data-testid="conversation-body"]');
    const barButtons = bar ? [...bar.querySelectorAll('button')].map((b) => ({ testid: b.getAttribute('data-testid'), text: window.__r18.text(b, 60) })) : [];
    const barRetry = bar ? bar.querySelector('[data-testid="conversation-status-retry"]') : null;
    const retryButtons = body ? [...body.querySelectorAll('button')].filter((b) => /^(retry|try again)$/i.test(window.__r18.text(b, 40)) || /retry/i.test(b.getAttribute('data-testid') || '')).map((b) => ({ testid: b.getAttribute('data-testid'), text: window.__r18.text(b, 60), rect: window.__r18.rect(b) })) : [];
    return {
      barPresent: Boolean(bar),
      barText: bar ? window.__r18.text(bar, 200) : null,
      barStatusLabel: (() => { const el = bar ? bar.querySelector('[data-testid="conversation-status-label"]') : null; return el ? window.__r18.text(el, 60) : null; })(),
      barButtons,
      barHasRetryButton: Boolean(barRetry),
      barRetryText: barRetry ? window.__r18.text(barRetry, 40) : null,
      bodyRetryButtons: retryButtons,
      errorRowPresent: Boolean(body && body.querySelector('[data-testid="system-error-row"], [data-testid="conversation-error-row"], [data-testid="conversation-error-banner"], [data-testid="chat-send-error"]')),
      errorRowText: body ? window.__r18.text(body.querySelector('[data-testid="system-error-row"], [data-testid="conversation-error-row"]') || body, 400) : null,
      chatSendErrorPresent: Boolean(document.querySelector('[data-testid="chat-send-error"]')),
    };
  })()`);
  out.barHasRetry = out.detail?.barHasRetryButton;
  out.bodyRetryCount = out.detail?.bodyRetryButtons?.length ?? 0;
  await shot('status-bar-failed-error-row.png');
  out.status = ready ? 'measured' : 'missing';
  return out;
}

async function runChecks() {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  const checks = report.checks;

  checks.providerForm = await captureProviderForm();
  flushLogs('providerForm');

  const menus = await captureChatMenus();
  checks.chatMenus = menus;
  flushLogs('chatMenus');
  if (menus.chatReady) {
    checks.contextPopover = await captureContextPopover();
    flushLogs('contextPopover');
    checks.userMessageDetails = await captureUserMessageDetails();
    checks.editMessage = await captureEditMessage();
    flushLogs('userMessage+edit');
  }

  checks.repoTokenArrows = await captureRepoTokenArrows();
  flushLogs('repoHeader');

  checks.statusBarRetry = await captureStatusBarRetry();
  flushLogs('statusBarError');

  checks.summary = {
    providerCustomHeaders: checks.providerForm?.status ?? 'not-measured',
    workspaceContextMenu: menus.workspaceMenu?.open ? 'measured' : 'missing',
    workspaceDeleteWorkspaceLabel: menus.workspaceMenu?.hasDeleteWorkspaceItem ? 'Delete workspace' : menus.workspaceMenu?.removeItemLabels?.join(', ') || 'none',
    sessionMenuAllIcons: menus.sessionMenu?.menu ? (menus.sessionMenu.missingIconItems?.length ?? 0) === 0 : false,
    contextPopover: checks.contextPopover?.status ?? 'not-measured',
    contextPopoverTruncatedRows: checks.contextPopover?.detail?.truncatedRows ?? null,
    repoTokenArrows: checks.repoTokenArrows?.status ?? 'not-measured',
    userMessageDetails: checks.userMessageDetails?.status ?? 'not-measured',
    editMessage: checks.editMessage?.status ?? 'not-measured',
    statusBarNoRetry: checks.statusBarRetry?.barHasRetry === false,
    errorRowHasRetry: (checks.statusBarRetry?.bodyRetryCount ?? 0) > 0,
  };
  if (menus.workspaceMenu?.open && !menus.workspaceMenu.hasDeleteWorkspaceItem) {
    report.notes.push(
      `Item 2 (workspace menu): the merged R18-01 menu shows "${checks.summary.workspaceDeleteWorkspaceLabel}" instead of a separate "Delete workspace" entry; no row has both Remove repository and Delete workspace.`,
    );
  }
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
