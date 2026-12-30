#!/usr/bin/env node
// Round-11 visual QA capture (turn message merging, streaming copy bar, block spacing, composer glass, @ workspace files).
// Self-contained: seeds a temp SQLite DB, starts backend + Vite from a checkout with node_modules,
// drives headless Edge over CDP and writes screens/ + report.json.
// Usage: node docs/qa/round11/capture-round11.mjs [--repo <path>] [--out <dir>]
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
  const explicit = argValue('--repo') || process.env.R11_REPO;
  if (explicit) return path.resolve(explicit);
  const viteBin = (root) => path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const candidates = [worktreeRoot, 'D:/31702/github-copilot-opensoure', process.cwd()];
  return candidates.find((root) => fs.existsSync(viteBin(root))) || worktreeRoot;
}

const repo = resolveRepo();
const outDir = path.resolve(argValue('--out', scriptDir));
const screensDir = path.join(outDir, 'screens');
const reportPath = path.join(outDir, 'report.json');
const vitePort = Number(argValue('--vite-port', process.env.R11_VITE_PORT || 5470));
const backendPort = Number(argValue('--backend-port', process.env.R11_BACKEND_PORT || 7940));
const providerPort = Number(argValue('--provider-port', process.env.R11_PROVIDER_PORT || 7946));
const baseUrl = `http://localhost:${vitePort}`;
const VIEWPORT = { width: 1600, height: 1000 };
const SESSION_ID = 'sess_r11_turn';
const PROVIDER_MODEL_ID = 'prov_r11::claude-sonnet-4-5';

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
  const write = (rel, content) => {
    const file = path.join(workspaceDir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  write('README.md', '# 1t-code sample workspace\n\nSeeded for the round-11 visual QA.\n');
  write('package.json', '{\n  "name": "sample-workspace",\n  "version": "0.0.0"\n}\n');
  write('src/app.ts', "export const app = 'ready';\n");
  write('src/a/b/c/d/e/deep.ts', 'export const deep = true;\n');
  write('src/a/b/c/other.ts', 'export const other = true;\n');
  write('src/a/b/c/d/mid.ts', 'export const mid = true;\n');
  write('docs/guide.md', '# Guide\n');
  write('docs/nested/x/y/z/note.md', '# Deep note\n');
  write('node_modules/pkg/index.js', 'module.exports = {};\n');
  write('.git/HEAD', 'ref: refs/heads/main\n');
  write('dist/bundle.js', 'console.log(1);\n');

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

  put('accounts', 'acct_r11_qa', {
    id: 'acct_r11_qa',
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

  put('workspaces', 'ws_r11', {
    id: 'ws_r11',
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

  put('model_providers', 'prov_r11', {
    id: 'prov_r11',
    name: 'QA Provider',
    kind: 'openai',
    baseUrl: `http://127.0.0.1:${providerPort}/v1`,
    apiKey: 'qa-placeholder-key',
    models: ['claude-sonnet-4-5', 'claude-opus-4-1'],
    enabled: true,
    contextWindow: 200000,
    createdAt: ago(3600),
    updatedAt: ago(3600),
  });
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('active_model', JSON.stringify(PROVIDER_MODEL_ID));

  put('sessions', SESSION_ID, {
    id: SESSION_ID,
    title: 'Round 11 layout QA',
    cwd: workspaceDir,
    createdAt: ago(120),
    updatedAt: ago(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r11',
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
    { id: 'm01', role: 'user', content: 'Check the project and run tests.', createdAt: ago(90) },
    { id: 'm02', role: 'assistant', kind: 'thought', content: 'Let me look at the files first and then run the test suite.', status: 'complete', durationMs: 2400, startedAt: ago(88), completedAt: ago(85), createdAt: ago(88) },
    { id: 'm03', role: 'assistant', kind: 'text', content: 'I will inspect the workspace first.', status: 'complete', createdAt: ago(84) },
    {
      id: 'tool:call_r11_bash',
      role: 'tool',
      kind: 'tool_call',
      content: '{"command":"npm test"}',
      arguments: { command: 'npm test' },
      toolName: 'bash',
      toolCallId: 'call_r11_bash',
      status: 'complete',
      success: true,
      result: { output: 'All tests passed (12)' },
      createdAt: ago(82),
      completedAt: ago(80),
    },
    { id: 'm04', role: 'assistant', kind: 'text', content: 'Tests passed; now here is the summary.', status: 'complete', createdAt: ago(79) },
    { id: 'm05', role: 'user', content: 'Thanks, now explain the layout.', createdAt: ago(60) },
    { id: 'm06', role: 'assistant', kind: 'text', content: 'Two paragraphs are rendered **inside one bubble**.\n\nThe second paragraph follows the first.', status: 'complete', createdAt: ago(58) },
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

const FAKE_CATALOG = ['claude-sonnet-4-5', 'claude-opus-4-1'];
const providerState = { chatCalls: 0 };
const sse = (payload) => `data: ${JSON.stringify(payload)}\n\n`;
const openAiSse = (choices) => sse({ id: 'chatcmpl_qa', object: 'chat.completion.chunk', choices });
const providerServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (req.method === 'GET' && /\/models$/.test(url.pathname)) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ object: 'list', data: FAKE_CATALOG.map((id) => ({ id, object: 'model' })) }));
    return;
  }
  if (req.method === 'POST' && /chat\/completions$/.test(url.pathname)) {
    providerState.chatCalls += 1;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    if (providerState.chatCalls === 1) {
      res.write(openAiSse([{ index: 0, delta: { role: 'assistant', content: 'Let me read the README first. ' } }]));
      res.write(
        openAiSse([
          {
            index: 0,
            delta: {
              tool_calls: [
                { index: 0, id: 'call_r11_read', type: 'function', function: { name: 'read_file', arguments: '{"path":"README.md"}' } },
              ],
            },
          },
        ]),
      );
      res.write(openAiSse([{ index: 0, delta: {}, finish_reason: 'tool_calls' }]));
      res.end('data: [DONE]\n\n');
      return;
    }
    res.write(openAiSse([{ index: 0, delta: { role: 'assistant', content: 'The README describes the sample workspace.' } }]));
    res.write(
      openAiSse([{ index: 0, delta: {}, finish_reason: 'stop', usage: { prompt_tokens: 120, completion_tokens: 24, total_tokens: 144 } }]),
    );
    res.end('data: [DONE]\n\n');
    return;
  }
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
});
await new Promise((resolve, reject) => {
  providerServer.once('error', reject);
  providerServer.listen(providerPort, '127.0.0.1', resolve);
});

const qaRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'r11-visual-qa-'));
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r11-cdp-'));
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
  window.__r11 = {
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
    styleOf(el) {
      if (!el) return null;
      const s = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        testid: el.getAttribute('data-testid'),
        className: typeof el.className === 'string' ? el.className.slice(0, 300) : '',
        backgroundColor: s.backgroundColor,
        backgroundImage: s.backgroundImage,
        backdropFilter: s.backdropFilter || s.webkitBackdropFilter || 'none',
        webkitBackdropFilter: s.webkitBackdropFilter || 'none',
        borderColor: s.borderColor,
        borderWidth: s.borderWidth,
        boxShadow: s.boxShadow,
        color: s.color,
        opacity: s.opacity,
        borderRadius: s.borderRadius,
      };
    },
    alphaOf(color) {
      const m = String(color).match(/rgba?\\(([^)]+)\\)/);
      if (!m) return null;
      const parts = m[1].split(',').map((p) => parseFloat(p));
      return parts.length >= 4 ? parts[3] : 1;
    },
  };
`;

async function installHelpers() {
  await evaluate(`(() => { ${HELPERS} })()`);
}

async function runLayout() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  const chatReady = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]')) && Boolean(document.querySelector('[data-testid="conversation-message-row"]'))`, 15000);
  checks.chatReady = chatReady;
  await sleep(1200);
  await installHelpers();
  if (!chatReady) {
    report.notes.push('Chat page did not finish loading; layout checks skipped.');
    report.checks.layout = checks;
    flushLogs('layout');
    return;
  }

  checks.rows = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-conversation-row-layout]')];
    return rows.map((row, index) => {
      const r = window.__r11.rect(row);
      const bubble = row.querySelector('[data-testid="conversation-message-row"]');
      const actionRow = row.querySelector('[data-testid="assistant-message-actions"]');
      const textEl = row.querySelector('[data-assistant-message-id], [data-testid="user-message-bubble"]');
      return {
        index,
        role: bubble ? bubble.getAttribute('data-role') : null,
        status: bubble ? bubble.getAttribute('data-status') : null,
        messageId: textEl ? textEl.getAttribute('data-assistant-message-id') : null,
        rect: r,
        text: window.__r11.cleanText(row, 120),
        hasActionRow: Boolean(actionRow),
        actionRowRect: actionRow ? window.__r11.rect(actionRow) : null,
        actionRowVisible: actionRow ? window.__r11.visible(actionRow) && getComputedStyle(actionRow).opacity !== '0' : null,
        hasThought: Boolean(row.querySelector('[data-testid="assistant-reasoning-body"]')) || /Thought/.test(window.__r11.cleanText(row, 60)),
        hasTool: Boolean(row.querySelector('[data-testid="tool-call-list"], [data-testid$="-tool-call"], [data-testid="tool-call-row"]')),
        innerTextWrapperPadding: (() => {
          const el = row.querySelector('.py-2, [class*="py-2"]');
          if (!el) return null;
          const s = getComputedStyle(el);
          return { paddingTop: s.paddingTop, paddingBottom: s.paddingBottom };
        })(),
      };
    });
  })()`);

  checks.rowGaps = (() => {
    const rows = checks.rows || [];
    const gaps = [];
    for (let i = 1; i < rows.length; i += 1) {
      gaps.push({
        between: `${rows[i - 1].role ?? rows[i - 1].text.slice(0, 20)} -> ${rows[i].role ?? rows[i].text.slice(0, 20)}`,
        fromBottom: rows[i - 1].rect.bottom,
        toTop: rows[i].rect.top,
        gap: Math.round((rows[i].rect.top - rows[i - 1].rect.bottom) * 10) / 10,
      });
    }
    return gaps;
  })();

  checks.container = await evaluate(`(() => {
    const el = document.querySelector('[data-testid="conversation-recent-activity"]');
    if (!el) return null;
    const s = getComputedStyle(el);
    return { rowGap: s.rowGap, gap: s.gap, className: el.className };
  })()`);

  checks.assistantBubbles = await evaluate(`(() => {
    const bubbles = [...document.querySelectorAll('[data-testid="conversation-message-row"][data-role="assistant"]')];
    return bubbles.map((b) => ({
      status: b.getAttribute('data-status'),
      text: window.__r11.cleanText(b, 160),
      actionsCount: b.querySelectorAll('[data-testid="assistant-message-actions"]').length,
      timeCount: b.querySelectorAll('time').length,
      rect: window.__r11.rect(b),
    }));
  })()`);

  checks.composer = await evaluate(`(() => {
    const area = document.querySelector('[data-testid="conversation-composer-area"]');
    const box = document.querySelector('[data-prompt-composer-v2]');
    const root = (box && (box.closest('[data-composer-surface]') || box.parentElement?.parentElement?.parentElement)) || null;
    const boxStyle = window.__r11.styleOf(box);
    const rootStyle = window.__r11.styleOf(root);
    const areaStyle = window.__r11.styleOf(area);
    return {
      areaStyle,
      rootStyle,
      boxStyle,
      boxBgAlpha: boxStyle ? window.__r11.alphaOf(boxStyle.backgroundColor) : null,
      boxBlur: boxStyle ? boxStyle.backdropFilter : null,
      rootBgAlpha: rootStyle ? window.__r11.alphaOf(rootStyle.backgroundColor) : null,
      rootBlur: rootStyle ? rootStyle.backdropFilter : null,
      rect: window.__r11.rect(box),
    };
  })()`);
  await shot('chat-layout.png');
  flushLogs('layout');
  report.checks.layout = checks;
}

async function runStreaming() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  const chatReady = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]'))`, 15000);
  checks.chatReady = chatReady;
  await sleep(1000);
  await installHelpers();
  if (!chatReady) {
    flushLogs('streaming');
    report.checks.streaming = checks;
    return;
  }

  checks.events = await evaluate(`(async () => {
    const entries = performance.getEntriesByType('resource').map((e) => e.name);
    const entry = entries.find((name) => /\\/src\\/stores\\/sessionStore\\.ts(\\?|$)/.test(name));
    const moduleUrl = entry ? new URL(entry).pathname + new URL(entry).search : '/src/stores/sessionStore.ts';
    const store = await import(moduleUrl);
    const apply = store.sessionActions.applyChatEventToSession;
    if (!apply) return { ok: false, error: 'applyChatEventToSession missing' };
    const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const counts = () => {
      const rows = [...document.querySelectorAll('[data-testid="conversation-message-row"][data-role="assistant"]')];
      return {
        assistantRows: rows.length,
        rowsWithActions: rows.filter((r) => r.querySelector('[data-testid="assistant-message-actions"]')).length,
        actionsCount: document.querySelectorAll('[data-testid="assistant-message-actions"]').length,
        lastRowText: window.__r11.cleanText(rows[rows.length - 1], 200),
        lastRowStatus: rows[rows.length - 1]?.getAttribute('data-status') ?? null,
        toolRowCount: document.querySelectorAll('[data-testid="tool-call-list"]').length,
      };
    };
    const session = ${JSON.stringify(SESSION_ID)};
    const out = {};
    const now = () => new Date().toISOString();

    // Phase 1: same-message streamed turn containing a tool round (engine emits deltas before/after the tool call).
    apply(session, { type: 'assistant.message_delta', timestamp: now(), data: { messageId: 'msg_live_turn', deltaContent: 'Part one before the tool. ' } });
    await raf(); await raf();
    out.duringStreamPhase1 = counts();

    apply(session, { type: 'tool.execution_start', timestamp: now(), data: { toolCallId: 'call_live_1', toolName: 'bash', arguments: { command: 'ls' } } });
    apply(session, { type: 'tool.execution_complete', timestamp: now(), data: { toolCallId: 'call_live_1', success: true, result: { output: 'README.md' } } });
    await raf(); await raf();
    out.afterTool = counts();

    apply(session, { type: 'assistant.message_delta', timestamp: now(), data: { messageId: 'msg_live_turn', deltaContent: 'Part two after the tool.' } });
    await raf(); await raf();
    out.afterSameIdDelta = counts();

    apply(session, { type: 'assistant.message', timestamp: now(), data: { messageId: 'msg_live_turn', content: 'Part one before the tool. Part two after the tool.', status: 'complete' } });
    apply(session, { type: 'session.idle', timestamp: now(), data: { phase: 'idle' } });
    await raf(); await raf();
    out.afterComplete = counts();

    // Phase 2: interrupted stream keeps Incomplete response.
    apply(session, { type: 'assistant.message_delta', timestamp: now(), data: { messageId: 'msg_live_int', deltaContent: 'Partial answer' } });
    await raf(); await raf();
    out.interruptedStreaming = counts();
    apply(session, { type: 'session.abort', timestamp: now(), data: { phase: 'aborted', interrupted: true } });
    await raf(); await raf();
    out.interruptedAfterAbort = {
      ...counts(),
      incompleteTextPresent: (document.querySelector('[data-testid="conversation-body"]')?.innerText || '').includes('Incomplete response'),
    };
    return { ok: true, out };
  })()`);
  await sleep(400);
  await shot('streaming-after-events.png');
  flushLogs('streaming');
  report.checks.streaming = checks;
}

async function runMentions() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3000);
  const ready = await waitFor(`Boolean(document.querySelector('[data-testid="composer-mention-button"]'))`, 12000);
  checks.composerReady = ready;
  await sleep(800);
  await installHelpers();
  const clicked = await evaluate(`(() => {
    const button = document.querySelector('[data-testid="composer-mention-button"]');
    if (!button) return false;
    button.click();
    return true;
  })()`);
  checks.clicked = clicked;
  await sleep(1200);
  checks.after = await evaluate(`(() => {
    const library = document.querySelector('[data-library-menu], [data-testid="library-menu"]');
    const listbox = document.querySelector('[role="listbox"][aria-label]');
    const scope = library || listbox || document;
    const options = [...scope.querySelectorAll('[role="option"]')].filter((el) => window.__r11.visible(el));
    const scroller = [...scope.querySelectorAll('div')].find((el) => el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 100) || null;
    const text = window.__r11.cleanText(library || listbox, 2000);
    return {
      libraryOpen: Boolean(library || listbox),
      libraryRect: window.__r11.rect(library || listbox),
      optionCount: options.length,
      optionTexts: options.map((el) => window.__r11.cleanText(el, 140)),
      allOptionTextsJoined: options.map((el) => window.__r11.cleanText(el, 300)).join('\\n'),
      hasDeepPath: /src\\/a\\/b\\/c\\/d\\/e\\/deep\\.ts/.test(text),
      hasMidPath: /src\\/a\\/b\\/c\\/d\\/mid\\.ts/.test(text),
      hasNotePath: /docs\\/nested\\/x\\/y\\/z\\/note\\.md/.test(text),
      hasNodeModules: /node_modules/.test(text),
      hasGitDir: /\\.git\\/HEAD/.test(text),
      hasDist: /dist\\/bundle\\.js/.test(text),
      scrollHeight: scroller ? scroller.scrollHeight : null,
      clientHeight: scroller ? scroller.clientHeight : null,
      text: text.slice(0, 1200),
    };
  })()`);
  await shot('composer-mentions.png');
  await waitFor(
    `(() => { const m = document.querySelector('[data-composer-menu]'); return Boolean(m) && !/Loading Library/.test(m.innerText || ''); })()`,
    8000,
  );
  await sleep(400);
  checks.selectDeep = await evaluate(`(() => {
    const scope = document.querySelector('[data-composer-menu]') || document;
    const option = [...scope.querySelectorAll('[role="option"]')].find((el) => /deep\\.ts/.test(el.innerText || ''));
    if (!option) return { clicked: false };
    option.click();
    return { clicked: true };
  })()`);
  await sleep(500);
  checks.selectDeepAfter = await evaluate(`(() => {
    const textarea = document.querySelector('[data-testid="conversation-composer-area"] textarea') || document.querySelector('textarea');
    return { textareaValue: textarea ? textarea.value : null, libraryOpen: Boolean(document.querySelector('[data-composer-menu]')) };
  })()`);
  flushLogs('mentions');
  report.checks.mentions = checks;
}

async function runHomeComposer() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/new`, 3000);
  await waitFor(`Boolean(document.querySelector('[data-prompt-composer-v2]'))`, 12000);
  await sleep(900);
  await installHelpers();
  checks.composer = await evaluate(`(() => {
    const box = document.querySelector('[data-prompt-composer-v2]');
    const root = (box && (box.closest('[data-composer-surface]') || box.parentElement?.parentElement?.parentElement)) || null;
    const home = document.querySelector('[data-home-background]');
    const boxStyle = window.__r11.styleOf(box);
    const rootStyle = window.__r11.styleOf(root);
    const overlay = root ? root.querySelector('div[aria-hidden="true"]') : null;
    return {
      hasHomeBackground: Boolean(home),
      rootClass: root ? root.className : null,
      boxStyle,
      rootStyle,
      overlayStyle: window.__r11.styleOf(overlay),
      boxBgAlpha: boxStyle ? window.__r11.alphaOf(boxStyle.backgroundColor) : null,
      boxBlur: boxStyle ? boxStyle.backdropFilter : null,
      rootBgAlpha: rootStyle ? window.__r11.alphaOf(rootStyle.backgroundColor) : null,
      rootBlur: rootStyle ? rootStyle.backdropFilter : null,
      rect: window.__r11.rect(box),
    };
  })()`);
  await shot('home-composer.png');
  flushLogs('homeComposer');
  report.checks.homeComposer = checks;
}

async function runRealTurn() {
  const checks = {};
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  const ready = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]'))`, 15000);
  checks.chatReady = ready;
  await sleep(900);
  await installHelpers();
  if (!ready) {
    flushLogs('realTurn');
    report.checks.realTurn = checks;
    return;
  }
  checks.sent = await evaluate(`(async () => {
    const entries = performance.getEntriesByType('resource').map((e) => e.name);
    const entry = entries.find((name) => /\\/src\\/stores\\/sessionStore\\.ts(\\?|$)/.test(name));
    const moduleUrl = entry ? new URL(entry).pathname + new URL(entry).search : '/src/stores/sessionStore.ts';
    const store = await import(moduleUrl);
    try {
      await store.sessionActions.sendMessage(${JSON.stringify(SESSION_ID)}, 'Read the readme and summarize it.');
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  })()`);
  checks.completed = await waitFor(
    `(() => {
      const body = document.querySelector('[data-testid="conversation-body"]');
      const text = body ? body.innerText : '';
      return text.includes('The README describes the sample workspace.') && !text.includes('Working');
    })()`,
    20000,
    300,
  );
  await sleep(900);
  checks.live = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-testid="conversation-message-row"][data-role="assistant"]')];
    const tail = rows.slice(-3).map((r) => ({
      status: r.getAttribute('data-status'),
      text: window.__r11.cleanText(r, 220),
      actionsCount: r.querySelectorAll('[data-testid="assistant-message-actions"]').length,
      timeCount: r.querySelectorAll('time').length,
    }));
    const body = document.querySelector('[data-testid="conversation-body"]');
    const toolRows = [...document.querySelectorAll('[data-testid="tool-call-list"] [data-testid*="tool-call"], [data-testid="tool-call-list"] [data-disclosure-row-button]')].map((el) => window.__r11.cleanText(el, 80));
    return { tailAssistantRows: tail, toolRowTexts: toolRows, bodyTextTail: window.__r11.cleanText(body, 2000).slice(-500) };
  })()`);
  await shot('real-turn-live.png');
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]'))`, 15000);
  await sleep(900);
  await installHelpers();
  checks.afterReload = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-testid="conversation-message-row"][data-role="assistant"]')];
    const tail = rows.slice(-3).map((r) => ({
      status: r.getAttribute('data-status'),
      text: window.__r11.cleanText(r, 220),
      actionsCount: r.querySelectorAll('[data-testid="assistant-message-actions"]').length,
      timeCount: r.querySelectorAll('time').length,
    }));
    const body = document.querySelector('[data-testid="conversation-body"]');
    return { tailAssistantRows: tail, bodyTextTail: window.__r11.cleanText(body, 2000).slice(-500) };
  })()`);
  await shot('real-turn-reloaded.png');
  flushLogs('realTurn');
  report.checks.realTurn = checks;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false });
  await runLayout();
  await runStreaming();
  await runMentions();
  await runHomeComposer();
  await runRealTurn();
} catch (error) {
  report.notes.push(`capture failed: ${error instanceof Error ? error.stack || error.message : String(error)}`);
  console.error(error);
} finally {
  socket.close();
  killChild(browser);
  finish(0);
}
