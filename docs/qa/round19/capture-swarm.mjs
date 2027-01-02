#!/usr/bin/env node
// Round-19 Swarm visual QA capture: /swarm slash command in composer, Swarm workbench (top navbar Chat / Flow graph,
// left overview with agent list, right conversation/agent result or HTML artifact preview), Swarm relationship graph,
// sidebar sub-agent nesting and spawn_subagent tool card.
// Seeds a temp SQLite DB, starts backend + Vite from a checkout with node_modules (or attaches to a running
// dev server with --attach <url>), drives headless Edge over CDP and writes screens/ + report.json.
// Any /swarm UI that is not merged into the checked-out branch is recorded as "not-found" instead of faked.
// Usage: node docs/qa/round19/capture-swarm.mjs [--repo <path>] [--out <dir>] [--attach <url>]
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
  const explicit = argValue('--repo') || process.env.R19_REPO;
  if (explicit) return path.resolve(explicit);
  const viteBin = (root) => path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const candidates = [worktreeRoot, 'D:/31702/github-copilot-opensoure', process.cwd()];
  return candidates.find((root) => fs.existsSync(viteBin(root))) || worktreeRoot;
}

const repo = resolveRepo();
const outDir = path.resolve(argValue('--out', scriptDir));
const screensDir = path.join(outDir, 'screens');
const reportPath = path.join(outDir, 'report.json');
const attachUrl = argValue('--attach', process.env.R19_ATTACH || '');
const vitePort = Number(argValue('--vite-port', process.env.R19_VITE_PORT || '5512'));
const backendPort = Number(argValue('--backend-port', process.env.R19_BACKEND_PORT || '7992'));
const providerPort = Number(argValue('--provider-port', process.env.R19_PROVIDER_PORT || '7982'));
const githubPort = Number(argValue('--github-port', process.env.R19_GITHUB_PORT || '4712'));
const baseUrl = attachUrl || `http://localhost:${vitePort}`;
const VIEWPORT = { width: 1600, height: 1000 };
const SESSION_ID = 'sess_r19_swarm';
const CHILD_SESSION_ID = 'sess_r19_swarm_child';
const SWARM_ID = 'swarm_r19';
const ROOT_AGENT_ID = 'agent_r19_root';
const CHILD_AGENT_ID = 'agent_r19_child';
const PROVIDER_ID = 'prov_r19';
const PROVIDER_MODEL_ID = `${PROVIDER_ID}::claude-sonnet-4-5`;
const REPO_OWNER = 'boxiaolanya2008';
const REPO_NAME = 'github-app-opensoure';

const SWARM_TESTIDS = [
  'swarm-panel',
  'swarm-panel-title',
  'swarm-panel-status',
  'swarm-panel-agent-count',
  'swarm-agent-list',
  'swarm-agent-chat',
  'swarm-agent-input',
  'swarm-agent-send',
  'swarm-agent-back',
  'swarm-drawer',
  'swarm-graph',
  'swarm-graph-total',
  'swarm-tool-card',
  'swarm-tool-agent-name',
  'swarm-open-agent',
  'swarm-navbar',
  'swarm-nav-chat',
  'swarm-nav-graph',
  'swarm-overview-sidebar',
  'swarm-graph-view',
  'swarm-artifact-preview',
  'swarm-artifact-frame',
  'swarm-artifact-empty',
  'swarm-artifact-reload',
  'swarm-agent-error',
];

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
  fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# Round 19 swarm sample workspace\n');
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

  put('accounts', 'acct_r19_qa', {
    id: 'acct_r19_qa',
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

  put('workspaces', 'ws_r19_1t', {
    id: 'ws_r19_1t',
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
    createdAt: ago(3600),
    updatedAt: ago(3600),
  });
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    'active_model',
    JSON.stringify(PROVIDER_MODEL_ID),
  );

  const rootSession = {
    id: SESSION_ID,
    title: 'Round 19 swarm visual QA',
    cwd: workspaceDir,
    createdAt: ago(120),
    updatedAt: ago(5),
    sessionType: 'general_chat',
    executionLocation: 'local',
    workspaceId: 'ws_r19_1t',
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
    swarmId: SWARM_ID,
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
  };
  put('sessions', SESSION_ID, rootSession);

  put('sessions', CHILD_SESSION_ID, {
    ...rootSession,
    id: CHILD_SESSION_ID,
    title: 'researcher sub-agent',
    createdAt: ago(100),
    updatedAt: ago(30),
    parentSessionId: SESSION_ID,
    swarmId: SWARM_ID,
    swarmAgentId: CHILD_AGENT_ID,
  });

  const messages = [
    { id: 'm01', role: 'user', content: '/swarm 2 research the workspace layout', createdAt: ago(90) },
    { id: 'm02', role: 'assistant', kind: 'text', content: 'Started a swarm with a root agent and two sub-agents.', status: 'complete', createdAt: ago(85) },
    {
      id: 'tool:call_r19_spawn',
      role: 'tool',
      kind: 'tool_call',
      content: '{"name":"researcher","role":"sub-agent","prompt":"Map the workspace files."}',
      arguments: { name: 'researcher', role: 'sub-agent', prompt: 'Map the workspace files.' },
      toolName: 'spawn_subagent',
      toolCallId: 'call_r19_spawn',
      status: 'complete',
      success: true,
      result: { content: `Spawned agent researcher (${CHILD_AGENT_ID}) session=${CHILD_SESSION_ID}` },
      createdAt: ago(84),
      completedAt: ago(83),
    },
    { id: 'm03', role: 'assistant', kind: 'text', content: 'The sub-agent is working on the workspace map.', status: 'complete', createdAt: ago(60) },
  ];
  for (const message of messages) put('messages', message.id, { sessionId: SESSION_ID, ...message });
  put('messages', 'c01', {
    sessionId: CHILD_SESSION_ID,
    id: 'c01',
    role: 'assistant',
    kind: 'text',
    content: 'Found README.md and src/app.ts.',
    status: 'complete',
    createdAt: ago(40),
  });

  put('swarms', SWARM_ID, {
    id: SWARM_ID,
    rootSessionId: SESSION_ID,
    title: 'Workspace research swarm',
    prompt: 'research the workspace layout',
    createdAt: ago(89),
    updatedAt: ago(40),
    status: 'running',
    agentIds: [ROOT_AGENT_ID, CHILD_AGENT_ID],
  });
  put('swarm_agents', ROOT_AGENT_ID, {
    id: ROOT_AGENT_ID,
    swarmId: SWARM_ID,
    parentAgentId: null,
    sessionId: SESSION_ID,
    name: 'lead',
    role: 'orchestrator',
    title: 'Lead orchestrator',
    prompt: 'research the workspace layout',
    status: 'running',
    createdAt: ago(89),
    updatedAt: ago(60),
    depth: 0,
  });
  put('swarm_agents', CHILD_AGENT_ID, {
    id: CHILD_AGENT_ID,
    swarmId: SWARM_ID,
    parentAgentId: ROOT_AGENT_ID,
    sessionId: CHILD_SESSION_ID,
    name: 'researcher',
    role: 'sub-agent',
    title: 'Researcher',
    prompt: 'Map the workspace files.',
    status: 'done',
    createdAt: ago(84),
    updatedAt: ago(40),
    lastMessage: 'Found README.md and src/app.ts.',
    depth: 1,
  });
  put('swarm_messages', 'swm01', {
    id: 'swm01',
    swarmId: SWARM_ID,
    fromAgentId: ROOT_AGENT_ID,
    toAgentId: CHILD_AGENT_ID,
    kind: 'user',
    content: 'Map the workspace files.',
    createdAt: ago(84),
  });
  put('swarm_messages', 'swm02', {
    id: 'swm02',
    swarmId: SWARM_ID,
    fromAgentId: CHILD_AGENT_ID,
    toAgentId: null,
    kind: 'assistant',
    content: 'Found README.md and src/app.ts.',
    createdAt: ago(41),
    sessionId: CHILD_SESSION_ID,
  });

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

const FAKE_CATALOG = ['claude-sonnet-4-5', 'gpt-4o-mini'];
const providerState = { chatCalls: 0 };
const openAiSse = (choices) => `data: ${JSON.stringify({ id: 'chatcmpl_r19', object: 'chat.completion.chunk', choices })}\n\n`;
const providerServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (req.method === 'GET' && /\/models$/.test(url.pathname)) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ object: 'list', data: FAKE_CATALOG.map((id) => ({ id, object: 'model' })) }));
    return;
  }
  if (req.method === 'POST' && /chat\/completions$/.test(url.pathname)) {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      providerState.chatCalls += 1;
      let hasToolResult = false;
      let wantsSpawn = false;
      try {
        const parsed = JSON.parse(body);
        const messages = Array.isArray(parsed.messages) ? parsed.messages : [];
        hasToolResult = messages.some((m) => m && m.role === 'tool');
        const systemText = messages.filter((m) => m && m.role === 'system').map((m) => String(m.content ?? '')).join('\n');
        wantsSpawn = providerState.chatCalls === 1 && /swarm/i.test(systemText) && !hasToolResult;
      } catch {}
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      if (wantsSpawn) {
        res.write(openAiSse([{ index: 0, delta: { role: 'assistant', content: 'Spawning a researcher sub-agent.' } }]));
        res.write(openAiSse([{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call_r19_spawn_live', type: 'function', function: { name: 'spawn_subagent', arguments: '{"name":"researcher","role":"sub-agent","prompt":"Map the workspace files."}' } }] } }]));
        res.write(openAiSse([{ index: 0, delta: {}, finish_reason: 'tool_calls' }]));
        res.end('data: [DONE]\n\n');
        return;
      }
      res.write(openAiSse([{ index: 0, delta: { role: 'assistant', content: 'The sub-agent is mapping the workspace.' } }]));
      res.write(openAiSse([{ index: 0, delta: {}, finish_reason: 'stop', usage: { prompt_tokens: 120, completion_tokens: 20, total_tokens: 140 } }]));
      res.end('data: [DONE]\n\n');
    });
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
  description: 'Round 19 swarm QA repository',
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
  if (/\/(releases|contributors|deployments|commits|issues|pulls|contents)$/.test(p)) return json([]);
  if (/\/stats\/contributors$/.test(p)) return json([]);
  if (/\/subscription$/.test(p)) return json({ subscribed: false, ignored: false });
  return json({ message: 'Not Found' }, 404);
});
await new Promise((resolve, reject) => {
  githubServer.once('error', reject);
  githubServer.listen(githubPort, '127.0.0.1', resolve);
});

const logs = { backend: [], vite: [] };
let tempDb = null;
let workspaceDir = null;
let backend = null;
let vite = null;
let backendReady = false;
let viteReady = false;

if (attachUrl) {
  viteReady = await waitForHttp(`${baseUrl}/`, 15000);
} else {
  const qaRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'r19-swarm-qa-'));
  const seeded = seedDatabase(qaRoot);
  tempDb = seeded.dbPath;
  workspaceDir = seeded.workspaceDir;

  backend = spawn(process.execPath, [path.join(repo, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'backend/src/index.ts'], {
    cwd: repo,
    env: {
      ...process.env,
      PORT: String(backendPort),
      DB_PATH: tempDb,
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
  backendReady = await waitForPort(backendPort, 40000);

  vite = spawn(
    process.execPath,
    [path.join(repo, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(vitePort), '--strictPort', '--host', '127.0.0.1'],
    { cwd: path.join(repo, 'frontend'), env: { ...process.env, BACKEND_PORT: String(backendPort) }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  vite.stdout.on('data', (chunk) => logs.vite.push(String(chunk).trim()));
  vite.stderr.on('data', (chunk) => logs.vite.push(String(chunk).trim()));
  viteReady = backendReady ? await waitForHttp(`${baseUrl}/`, 60000) : false;
}

const report = {
  meta: {
    capturedAt: new Date().toISOString(),
    baseUrl,
    attached: Boolean(attachUrl),
    repo: attachUrl ? null : repo,
    repoAtStart: attachUrl ? null : gitInfo(repo),
    viewport: VIEWPORT,
    sessionId: SESSION_ID,
    childSessionId: CHILD_SESSION_ID,
    screenshotDir: 'screens',
    tempDb,
    workspaceDir,
    items: {
      '1-slash-swarm': '/swarm slash command in composer (Start swarm entry)',
      '2-swarm-panel': 'Swarm panel: agent list + sub-agent chat',
      '3-swarm-graph': 'Swarm relationship graph',
      '4-sidebar-nesting': 'Sidebar sub-agent nesting',
      '5-spawn-subagent-toolcard': 'spawn_subagent tool card in conversation',
    },
  },
  checks: {},
  consoleErrors: {},
  existingSwarmTestIds: [],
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
  if (!attachUrl) report.meta.repoAtFinish = gitInfo(repo);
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

if (!viteReady) {
  report.notes.push(
    attachUrl
      ? `Attach target not reachable: ${baseUrl}`
      : `Servers failed to start: backend=${backendReady} vite=${viteReady}`,
  );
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r19-cdp-'));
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
  window.__r19 = {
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
    setInput(el, value) {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    testIds() {
      const found = new Set();
      const seen = (id) => { if (id) found.add(id); };
      for (const el of document.querySelectorAll('[data-testid]')) seen(el.getAttribute('data-testid'));
      return [...found];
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
  await sleep(250);
}

async function captureSlashSwarm() {
  const out = { status: 'not-found', screenshot: null };
  await navigate(`${baseUrl}/chats/${SESSION_ID}`, 3500);
  await installHelpers();
  const ready = await waitFor(
    `Boolean(document.querySelector('[data-testid="conversation-body"]')) && Boolean(document.querySelector('textarea'))`,
    20000,
  );
  out.chatReady = ready;
  if (!ready) {
    out.status = 'chat-not-ready';
    return out;
  }
  await sleep(1000);
  out.chatText = await evaluate(`window.__r19.text(document.querySelector('[data-testid="conversation-body"]'), 200)`);

  await evaluate(`(() => {
    const area = document.querySelector('[data-testid="conversation-composer-area"] textarea') || document.querySelector('textarea');
    if (!area) return false;
    area.focus();
    return true;
  })()`);
  await send('Input.insertText', { text: '/' });
  const menuOpen = await waitFor(
    `Boolean(document.querySelector('[role="listbox"][aria-label="Slash command, skill, and MCP suggestions"]')) || [...document.querySelectorAll('[role="listbox"]')].some((el) => window.__r19.visible(el))`,
    6000,
  );
  out.menuOpen = menuOpen;
  if (!menuOpen) {
    out.status = 'slash-menu-not-open';
    return out;
  }
  await sleep(600);
  await send('Input.insertText', { text: 'swarm' });
  await sleep(900);

  out.slashMenu = await evaluate(`(() => {
    const lists = [...document.querySelectorAll('[role="listbox"]')].filter((el) => window.__r19.visible(el));
    const options = [];
    for (const list of lists) {
      for (const opt of list.querySelectorAll('[role="option"]')) {
        if (!window.__r19.visible(opt)) continue;
        options.push({
          text: window.__r19.text(opt, 200),
          command: opt.getAttribute('data-command') || (opt.querySelector('[data-command]') || {}).getAttribute?.('data-command') || null,
          selected: opt.getAttribute('aria-selected'),
        });
      }
    }
    const texts = options.map((o) => o.text);
    const swarmCommand = options.find((o) => /^\\/swarm\\s/.test(o.text) || /^\\/swarm$/.test(o.text)) || null;
    const stopSwarm = options.find((o) => /^\\/swarm-stop\\b/.test(o.text)) || null;
    const menuText = lists.map((l) => window.__r19.text(l, 2000)).join(' ');
    return {
      listCount: lists.length,
      listAriaLabels: lists.map((l) => l.getAttribute('aria-label')),
      optionCount: options.length,
      optionTexts: texts.slice(0, 20),
      hasSwarmCommand: Boolean(swarmCommand),
      hasStartSwarmLabel: /Start swarm/i.test(menuText),
      hasSwarmStopCommand: Boolean(stopSwarm),
      startSwarmOption: swarmCommand,
      inputValue: (document.querySelector('textarea') || {}).value ?? null,
    };
  })()`);
  out.screenshot = (await shot('01-slash-swarm-menu.png')) ? 'screens/01-slash-swarm-menu.png' : null;
  if (out.slashMenu.hasSwarmCommand) {
    out.status = 'found';
    out.liveStart = await submitSwarmCommand();
  } else {
    out.status = 'not-found';
    report.notes.push(
      `Item 1 (/swarm slash): slash menu opens and filters for "swarm" but has no /swarm command entry in this checkout. Options shown: ${out.slashMenu.optionTexts.join(' | ') || '(none)'}`,
    );
  }
  await closeOverlays();
  return out;
}

async function submitSwarmCommand() {
  const out = { attempted: false, agents: 0, panelOpen: false, notice: null };
  const clicked = await evaluate(`(() => {
    const opt = [...document.querySelectorAll('[role="option"]')].find((el) => /^\\/swarm\\s/.test(window.__r19.text(el, 200)));
    if (!opt) return false;
    opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    opt.click();
    return true;
  })()`);
  out.commandPicked = clicked;
  await sleep(600);
  await evaluate(`(() => {
    const area = document.querySelector('[data-testid="conversation-composer-area"] textarea') || document.querySelector('textarea');
    if (!area) return false;
    area.focus();
    window.__r19.setInput(area, '/swarm 2 research the workspace layout');
    area.setSelectionRange(area.value.length, area.value.length);
    return true;
  })()`);
  await sleep(400);
  out.attempted = true;
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  const swarmUiVisible = `document.querySelectorAll('[data-testid^="swarm-agent-item-"]').length > 0 || Boolean(document.querySelector('[data-testid="swarm-panel"]')) || Boolean(document.querySelector('[data-testid="swarm-graph"]')) || Boolean(document.querySelector('[data-testid="swarm-navbar"]'))`;
  const gotAgents = await waitFor(swarmUiVisible, 20000);
  out.agents = await evaluate(`document.querySelectorAll('[data-testid^="swarm-agent-item-"]').length`);
  out.panelOpen = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-panel"]'))`);
  out.graphOpen = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-graph"]'))`);
  out.navbarPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-navbar"]'))`);
  out.drawerPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-drawer"]'))`);
  out.notice = await evaluate(`(() => { const el = document.querySelector('[data-testid="chat-swarm-notice"]'); return el ? window.__r19.text(el, 160) : null; })()`);
  out.gotAgents = gotAgents;
  if (!gotAgents) {
    const body = await evaluate(`(() => { const b = document.querySelector('[data-testid="conversation-body"]'); return b ? window.__r19.text(b, 600) : null; })()`);
    out.bodyAfterSubmit = body;
    report.notes.push(`Item 1 (/swarm live start): submitted "/swarm 2 research the workspace layout" but no swarm UI ([data-testid^="swarm-agent-item-"], swarm-panel, swarm-graph or swarm-navbar) appeared within 20s (notice=${out.notice ?? 'none'}).`);
  } else {
    await sleep(3500);
    const bodyText = await evaluate(`(() => { const b = document.querySelector('[data-testid="conversation-body"]'); return b ? window.__r19.text(b, 4000) : null; })()`);
    out.agentsAfter = await evaluate(`document.querySelectorAll('[data-testid^="swarm-agent-item-"]').length`);
    out.spawnErrorShown = /no swarm manager is registered|Swarm tools are unavailable/i.test(bodyText || '');
    if (out.spawnErrorShown) {
      out.gap = 'spawn_subagent failed: Swarm tools are unavailable: no swarm manager is registered.';
      report.notes.push(
        'Item 1/2 (/swarm live start): /swarm created the root agent and opened the Swarm panel, but the root agent\'s spawn_subagent tool call failed with "Swarm tools are unavailable: no swarm manager is registered." The backend never attaches a SwarmManager to the agent engine (no setSwarmToolHandler / swarmHandler / swarmScope call outside swarmTools.ts), so sub-agents cannot be spawned and the agent list stays at 1 (root only).',
      );
    }
  }
  return out;
}

async function captureRightPanelSwarm() {
  const out = { status: 'not-found', screenshot: null };
  const toggleClicked = await evaluate(`(() => {
    const toggle = document.querySelector('[data-testid="conversation-panel-toggle"]');
    if (toggle) {
      toggle.click();
      return 'conversation-panel-toggle';
    }
    const alt = [...document.querySelectorAll('button')].find((b) => /swarm/i.test(b.getAttribute('aria-label') || '') || /swarm/i.test(b.getAttribute('title') || ''));
    if (alt) {
      alt.click();
      return 'swarm-label-button';
    }
    return null;
  })()`);
  out.toggleClicked = toggleClicked;
  if (toggleClicked) {
    await waitFor(`Boolean(document.querySelector('[data-testid="right-panel"]'))`, 5000);
    await sleep(500);
  }
  out.panelTabs = await evaluate(`(() => {
    const panel = document.querySelector('[data-testid="right-panel"]');
    if (!panel) return [];
    return [...panel.querySelectorAll('[role="tab"]')].map((tab) => ({
      text: window.__r19.text(tab, 60),
      title: tab.getAttribute('title'),
      ariaLabel: tab.getAttribute('aria-label'),
      selected: tab.getAttribute('aria-selected'),
    }));
  })()`);
  const swarmTabClicked = await evaluate(`(() => {
    const panel = document.querySelector('[data-testid="right-panel"]');
    if (!panel) return false;
    const tab = [...panel.querySelectorAll('[role="tab"]')].find((t) => /swarm/i.test(window.__r19.text(t, 60) + ' ' + (t.getAttribute('title') || '')));
    if (!tab) return false;
    tab.click();
    return true;
  })()`);
  out.swarmTabClicked = swarmTabClicked;
  out.swarmTabPresent = swarmTabClicked || (out.panelTabs || []).some((t) => /swarm/i.test(t.text + ' ' + (t.title || '')));
  if (swarmTabClicked) await sleep(900);

  out.panel = await evaluate(`(() => {
    const panel = document.querySelector('[data-testid="right-panel"]');
    const swarmPanel = document.querySelector('[data-testid="swarm-panel"]');
    const graph = document.querySelector('[data-testid="swarm-graph"]');
    return {
      rightPanelPresent: Boolean(panel),
      rightPanelText: panel ? window.__r19.text(panel, 500) : null,
      swarmPanelPresent: Boolean(swarmPanel),
      swarmPanelEmpty: swarmPanel ? swarmPanel.getAttribute('data-empty') : null,
      swarmPanelRect: window.__r19.rect(swarmPanel),
      agentListPresent: Boolean(
        document.querySelector('[data-testid="swarm-agent-list"], [data-testid="swarm-agent-strip"]'),
      ),
      agentItems: [...document.querySelectorAll('[data-testid^="swarm-agent-item-"]')].map((el) => ({
        testid: el.getAttribute('data-testid'),
        text: window.__r19.text(el, 160),
        rect: window.__r19.rect(el),
      })),
      graphPresent: Boolean(graph),
      graphNodeCount: document.querySelectorAll('[data-testid^="swarm-graph-node-"]').length,
      graphEdgeCount: document.querySelectorAll('[data-testid^="swarm-graph-edge-"]').length,
    };
  })()`);
  out.screenshot = (await shot('02-swarm-panel.png')) ? 'screens/02-swarm-panel.png' : null;
  return out;
}

async function captureAgentChat() {
  const out = { status: 'not-found', screenshot: null };
  const inspect = `(() => {
    const chat = document.querySelector('[data-testid="swarm-agent-chat"]');
    const preview = document.querySelector('[data-testid="swarm-artifact-preview"]');
    const root = chat || preview;
    if (!root) return null;
    return {
      chatPresent: Boolean(chat),
      artifactPreviewPresent: Boolean(preview),
      rect: window.__r19.rect(root),
      text: window.__r19.text(root, 800),
      subtitle: (() => { const el = document.querySelector('[data-testid="swarm-agent-chat-subtitle"]'); return el ? window.__r19.text(el, 120) : null; })(),
      messageCount: chat ? chat.querySelectorAll('[data-testid="swarm-agent-message"]').length : 0,
      inputPresent: Boolean(document.querySelector('[data-testid="swarm-agent-input"]')),
      sendPresent: Boolean(document.querySelector('[data-testid="swarm-agent-send"]')),
      backPresent: Boolean(document.querySelector('[data-testid="swarm-agent-back"]')),
      artifactFramePresent: Boolean(document.querySelector('[data-testid="swarm-artifact-frame"]')),
    };
  })()`;
  const hasAgentView = `Boolean(document.querySelector('[data-testid="swarm-agent-chat"]')) || Boolean(document.querySelector('[data-testid="swarm-artifact-preview"]'))`;
  out.chatPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-agent-chat"]'))`);
  out.artifactPreviewPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-artifact-preview"]'))`);
  out.listItemCount = await evaluate(`document.querySelectorAll('[data-testid^="swarm-agent-item-"]').length`);
  if (!out.chatPresent && !out.artifactPreviewPresent && out.listItemCount > 0) {
    out.agentItemClicked = await evaluate(`(() => {
      const items = [...document.querySelectorAll('[data-testid^="swarm-agent-item-"]')];
      const item = items.find((el) => el.getAttribute('data-agent-depth') !== '0') || items[0];
      if (!item) return false;
      (item.querySelector('button') || item).click();
      return true;
    })()`);
    if (out.agentItemClicked) {
      await sleep(700);
      out.chatPresent = await evaluate(hasAgentView);
      out.artifactPreviewPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-artifact-preview"]'))`);
    }
  }
  if (!out.chatPresent && !out.artifactPreviewPresent) {
    out.status = 'not-found';
    report.notes.push(
      `Item 2 (agent chat): neither [data-testid="swarm-agent-chat"] nor [data-testid="swarm-artifact-preview"] rendered after selecting an agent; agent list items present=${out.listItemCount}; clicked=${Boolean(out.agentItemClicked)}.`,
    );
    return out;
  }
  out.detail = await evaluate(inspect);
  const agentViewReady = Boolean(out.detail?.inputPresent || out.detail?.artifactFramePresent);
  if (agentViewReady) {
    await shot('02b-swarm-agent-chat.png');
    out.screenshot = 'screens/02b-swarm-agent-chat.png';
    out.status = 'found';
    out.returnedToMain = await evaluate(`(() => {
      const back = document.querySelector('[data-testid="swarm-agent-chat-back-to-main"]') || document.querySelector('[data-testid="swarm-agent-back"]');
      if (back) { back.click(); return true; }
      const chatTab = document.querySelector('[data-testid="swarm-nav-chat"]');
      if (chatTab) { chatTab.click(); return true; }
      return false;
    })()`);
    if (out.returnedToMain) await sleep(500);
  } else {
    out.status = 'found-placeholder';
    report.notes.push(
      `Item 2 (agent chat): swarm-agent-chat rendered ("${out.detail?.text}") without swarm-agent-input/swarm-agent-send and no swarm-artifact-frame; agents were not loaded into the store (seeded swarm_agents exist in DB).`,
    );
  }
  return out;
}

async function captureWorkbench() {
  const out = { status: 'not-found', screenshot: null };
  out.broadcastInputPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-broadcast-input"]'))`);
  if (out.broadcastInputPresent) {
    report.notes.push(
      'Workbench (SW4): [data-testid="swarm-broadcast-input"] is still rendered after the workbench refactor (expected: no Broadcast input/button in SwarmPanel).',
    );
  }
  out.drawerPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-drawer"]'))`);
  if (out.drawerPresent) {
    report.notes.push('Workbench (SW4): [data-testid="swarm-drawer"] is still rendered in a swarm session (expected: SwarmWorkbench layout instead of the separate drawer).');
  }
  out.nav = await evaluate(`(() => {
    const navbar = document.querySelector('[data-testid="swarm-navbar"]');
    return {
      navbarPresent: Boolean(navbar),
      navbarText: navbar ? window.__r19.text(navbar, 160) : null,
      chatTabPresent: Boolean(document.querySelector('[data-testid="swarm-nav-chat"]')),
      graphTabPresent: Boolean(document.querySelector('[data-testid="swarm-nav-graph"]')),
      overviewPresent: Boolean(document.querySelector('[data-testid="swarm-overview-sidebar"]')),
      panelPresent: Boolean(document.querySelector('[data-testid="swarm-panel"]')),
      agentItems: document.querySelectorAll('[data-testid^="swarm-agent-item-"]').length,
      graphPresentBeforeClick: Boolean(document.querySelector('[data-testid="swarm-graph"]')),
    };
  })()`);
  if (!out.nav.navbarPresent || !out.nav.chatTabPresent || !out.nav.graphTabPresent) {
    report.notes.push(
      `Workbench (SW4): [data-testid="swarm-navbar"] / swarm-nav-chat / swarm-nav-graph not all rendered (navbar=${out.nav.navbarPresent} chat=${out.nav.chatTabPresent} graph=${out.nav.graphTabPresent}).`,
    );
    return out;
  }
  out.graphTabClicked = await evaluate(`(() => {
    const tab = document.querySelector('[data-testid="swarm-nav-graph"]');
    if (!tab) return false;
    tab.click();
    return true;
  })()`);
  if (out.graphTabClicked) await sleep(600);
  out.graphShown = await waitFor(`Boolean(document.querySelector('[data-testid="swarm-graph"]'))`, 5000);
  out.graphViewPresent = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-graph-view"]'))`);
  out.screenshot = (await shot('02c-swarm-workbench-graph.png')) ? 'screens/02c-swarm-workbench-graph.png' : null;
  out.chatTabClicked = await evaluate(`(() => {
    const tab = document.querySelector('[data-testid="swarm-nav-chat"]');
    if (!tab) return false;
    tab.click();
    return true;
  })()`);
  if (out.chatTabClicked) await sleep(600);
  out.backToChat = await evaluate(`Boolean(document.querySelector('[data-testid="swarm-overview-sidebar"]')) || Boolean(document.querySelector('[data-testid="conversation-body"]')) || Boolean(document.querySelector('[data-testid="swarm-agent-chat"]'))`);
  out.status = out.graphTabClicked && out.graphShown && out.chatTabClicked && out.backToChat ? 'found' : 'not-found';
  if (out.status === 'not-found') {
    report.notes.push(
      `Workbench (SW4): navbar present=${out.nav.navbarPresent}, graphTabClicked=${Boolean(out.graphTabClicked)}, graphShown=${Boolean(out.graphShown)}, chatTabClicked=${Boolean(out.chatTabClicked)}, backToChat=${Boolean(out.backToChat)}.`,
    );
  }
  return out;
}

async function captureSidebarNesting() {
  const out = { status: 'not-found', screenshot: null };
  const info = await evaluate(`(() => {
    const tree = document.querySelector('[data-testid="session-workspace-tree"]');
    const rows = [...document.querySelectorAll('[data-testid="quick-chat-session-row"]')];
    const describe = (row) => {
      const rect = window.__r19.rect(row);
      const btn = row.querySelector('[data-sidebar-row]');
      const btnStyle = btn ? getComputedStyle(btn) : null;
      const text = window.__r19.text(row, 160);
      const badge = row.querySelector('[data-testid="session-row-subagent-badge"]') || row.querySelector('[data-subagent-agent-id]');
      const holder = row.closest('[data-testid^="repository-group-children-"]');
      const liStyle = getComputedStyle(row);
      return {
        sessionId: row.getAttribute('data-session-id'),
        text,
        rect,
        folder: holder ? holder.getAttribute('data-testid') : null,
        marginLeft: parseFloat(liStyle.marginLeft) || 0,
        nestedAttr: row.getAttribute('data-subagent-nested'),
        agentDepthAttr: row.getAttribute('data-agent-depth'),
        buttonLeft: btn ? window.__r19.rect(btn).left : null,
        paddingLeft: btnStyle ? parseFloat(btnStyle.paddingLeft) : null,
        ariaLevel: btn ? btn.getAttribute('aria-level') : null,
        role: btn ? btn.getAttribute('role') : null,
        hasBadge: Boolean(badge),
        badgeText: badge ? window.__r19.text(badge, 60) : null,
        badgeAgentId: badge ? badge.getAttribute('data-subagent-agent-id') : null,
        dataKeys: [...row.attributes].map((a) => a.name).filter((n) => /swarm|parent|nest|depth/i.test(n)),
      };
    };
    return {
      treePresent: Boolean(tree),
      rowCount: rows.length,
      rows: rows.map(describe),
      childRowPresent: Boolean(rows.find((r) => r.getAttribute('data-session-id') === ${JSON.stringify(CHILD_SESSION_ID)})),
    };
  })()`);
  out.detail = info;
  const badgeRows = (info.rows || []).filter((r) => r.hasBadge);
  const parentRow = (info.rows || []).find((r) => r.sessionId === SESSION_ID);
  const seededChildRow = (info.rows || []).find((r) => r.sessionId === CHILD_SESSION_ID);
  const parentPadding = parentRow?.paddingLeft ?? null;
  const parentLevel = Number(parentRow?.ariaLevel ?? 2);
  const deeperRows = badgeRows.filter(
    (r) => (parentPadding !== null && r.paddingLeft !== null && r.paddingLeft > parentPadding) || Number(r.ariaLevel) > parentLevel,
  );
  const seededIndent = parentPadding !== null && seededChildRow && seededChildRow.paddingLeft !== null
    ? Math.round((seededChildRow.paddingLeft - parentPadding) * 10) / 10
    : null;
  const seededLevel = seededChildRow ? Number(seededChildRow.ariaLevel) : null;
  const seededMargin = seededChildRow && parentRow ? Math.round((seededChildRow.marginLeft - parentRow.marginLeft) * 10) / 10 : null;
  const seededLeft = seededChildRow && parentRow && seededChildRow.buttonLeft !== null && parentRow.buttonLeft !== null
    ? Math.round((seededChildRow.buttonLeft - parentRow.buttonLeft) * 10) / 10
    : null;
  const seededNested = Boolean(
    seededChildRow
      && (seededChildRow.nestedAttr === 'true'
        || (typeof seededIndent === 'number' && seededIndent > 0)
        || (typeof seededMargin === 'number' && seededMargin > 0)
        || (typeof seededLeft === 'number' && seededLeft > 0)
        || (seededLevel !== null && seededLevel > parentLevel)),
  );
  out.detail.badgeRowCount = badgeRows.length;
  out.detail.deeperIndentedRowCount = deeperRows.length;
  out.detail.sampleSeededChildRow = seededChildRow ?? null;
  out.detail.sampleParentRow = parentRow
    ? { sessionId: parentRow.sessionId, paddingLeft: parentRow.paddingLeft, ariaLevel: parentRow.ariaLevel, marginLeft: parentRow.marginLeft, buttonLeft: parentRow.buttonLeft }
    : null;
  out.detail.seededIndentDeltaPadding = seededIndent;
  out.detail.seededIndentDeltaMargin = seededMargin;
  out.detail.seededIndentDeltaButtonLeft = seededLeft;
  out.nested = seededNested;
  out.screenshot = (await shot('04-sidebar-subagent-nesting.png')) ? 'screens/04-sidebar-subagent-nesting.png' : null;
  if (seededNested) {
    out.status = 'found';
  } else if (seededChildRow) {
    out.status = 'found-no-indent';
    report.notes.push(
      `Item 4 (sidebar nesting): the seeded child session ${CHILD_SESSION_ID} renders with its sub-agent badge, but has no nesting signal versus its parent (parent paddingLeft=${parentPadding} ariaLevel=${parentRow?.ariaLevel} marginLeft=${parentRow?.marginLeft} buttonLeft=${parentRow?.buttonLeft}; child paddingLeft=${seededChildRow.paddingLeft} ariaLevel=${seededChildRow.ariaLevel} marginLeft=${seededChildRow.marginLeft} buttonLeft=${seededChildRow.buttonLeft} data-subagent-nested=${seededChildRow.nestedAttr ?? 'unset'}); indented descendants: ${deeperRows.length} rows.`,
    );
  } else {
    out.status = 'not-found';
    report.notes.push(
      `Item 4 (sidebar nesting): seeded child session ${CHILD_SESSION_ID} is not rendered in the sidebar (rows=${info.rowCount}). Sidebar nesting resolves sub-agents from useSwarmStore(state.agents), which is empty on page load because loadSwarms() only fetches swarm_list without swarm_get.`,
    );
  }
  return out;
}

async function captureSpawnToolCard() {
  const out = { status: 'not-found', screenshot: null };
  const detail = await evaluate(`(() => {
    const body = document.querySelector('[data-testid="conversation-body"]');
    if (!body) return { bodyPresent: false };
    const swarmCard = document.querySelector('[data-testid="swarm-tool-card"]');
    const openBtn = document.querySelector('[data-testid="swarm-open-agent"]');
    const agentName = document.querySelector('[data-testid="swarm-tool-agent-name"]');
    const genericCards = [...document.querySelectorAll('[data-testid="generic-tool-call"], [data-testid="tool-call-list-item"], [data-testid="tool-call-card"]')];
    const spawnRow = genericCards.find((el) => /spawn[_ ]subagent/i.test(window.__r19.text(el, 400))) || null;
    return {
      bodyPresent: true,
      swarmCardPresent: Boolean(swarmCard),
      swarmCardText: swarmCard ? window.__r19.text(swarmCard, 500) : null,
      openAgentButton: openBtn ? { text: window.__r19.text(openBtn, 60), rect: window.__r19.rect(openBtn) } : null,
      agentNameText: agentName ? window.__r19.text(agentName, 120) : null,
      genericCardCount: genericCards.length,
      spawnGenericRow: spawnRow ? { testid: spawnRow.getAttribute('data-testid'), text: window.__r19.text(spawnRow, 400), rect: window.__r19.rect(spawnRow) } : null,
      bodyHasSpawnSubagent: /spawn[_ ]subagent/i.test(window.__r19.text(body, 4000)),
    };
  })()`);
  out.detail = detail;
  if (detail.spawnGenericRow?.rect) {
    await evaluate(`(() => {
      const card = document.querySelector('[data-testid="swarm-tool-card"]');
      if (card) { card.scrollIntoView({ block: 'center' }); return; }
      const row = [...document.querySelectorAll('[data-testid="generic-tool-call"], [data-testid="tool-call-list-item"]')].find((el) => /spawn[_ ]subagent/i.test(window.__r19.text(el, 400)));
      if (row) row.scrollIntoView({ block: 'center' });
    })()`);
    await sleep(500);
  }
  out.screenshot = (await shot('05-spawn-subagent-toolcard.png')) ? 'screens/05-spawn-subagent-toolcard.png' : null;
  if (detail.swarmCardPresent) {
    out.status = detail.openAgentButton ? 'found' : 'found-without-open-agent';
    if (!detail.openAgentButton) {
      report.notes.push(
        'Item 5 (spawn_subagent tool card): [data-testid="swarm-tool-card"] renders (agent name/role/prompt/result), but no [data-testid="swarm-open-agent"] button is rendered. The persisted tool_call as the backend writes it has arguments {name, role, prompt} and result {content}, with no agent_id; SwarmSpawnToolCard derives the button id only from argument/result fields (agent_id/agentId/id/session_id...) and does not parse the "Spawned agent <name> (<id>) session=<sid>" result text, and the engine drops tool metadata before persisting, so "View sub-agent" stays hidden.',
      );
    }
  } else {
    report.notes.push(
      `Item 5 (spawn_subagent tool card): dedicated [data-testid="swarm-tool-card"] not rendered; the seeded spawn_subagent tool_call falls back to the generic tool row${detail.spawnGenericRow ? ` (${detail.spawnGenericRow.testid})` : ' (row not identified)'}.`,
    );
  }
  return out;
}

async function runChecks() {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  const checks = report.checks;

  checks.slashSwarm = await captureSlashSwarm();
  flushLogs('slashSwarm');

  const panel = await captureRightPanelSwarm();
  checks.swarmPanel = panel;
  checks.swarmGraph = {
    status: panel.panel?.graphPresent ? (panel.panel.graphNodeCount > 0 ? 'found' : 'found-empty') : 'not-found',
    screenshot: panel.screenshot,
    nodeCount: panel.panel?.graphNodeCount ?? 0,
    edgeCount: panel.panel?.graphEdgeCount ?? 0,
    present: Boolean(panel.panel?.graphPresent),
  };
  checks.agentChat = await captureAgentChat();
  checks.workbench = await captureWorkbench();
  flushLogs('swarmPanel');

  checks.sidebarNesting = await captureSidebarNesting();
  flushLogs('sidebar');

  checks.spawnToolCard = await captureSpawnToolCard();
  flushLogs('spawnToolCard');

  const allTestIds = await evaluate(`window.__r19.testIds()`);
  report.existingSwarmTestIds = SWARM_TESTIDS.filter((id) => allTestIds.includes(id));
  checks.missingSwarmTestIds = SWARM_TESTIDS.filter((id) => !allTestIds.includes(id));
  const prefixIds = allTestIds.filter((id) => /^swarm-/.test(id));
  checks.swarmPrefixedTestIds = prefixIds;

  if (panel.panel && !panel.panel.swarmPanelPresent) {
    report.notes.push(
      `Item 2/3 (swarm panel + graph): right panel opened=${Boolean(panel.panel.rightPanelPresent)}; tabs=${(panel.panelTabs || []).map((t) => t.title || t.text).join(', ') || '(none)'}; no [data-testid="swarm-panel"] or [data-testid="swarm-graph"] rendered.`,
    );
  } else if (panel.panel?.swarmPanelPresent && (panel.panel.agentItems?.length ?? 0) === 0) {
    report.notes.push(
      `Item 2/3 (swarm panel + graph): [data-testid="swarm-panel"] and [data-testid="swarm-graph"] render with the seeded swarm title/status, but the agent list is empty and the graph has 0 nodes/0 edges although swarm_agents has 2 rows in the seeded DB. The panel host only reads state.agents and the store's loadSwarms() fetches swarm_list (swarms only) without a swarm_get/refreshSwarm, so persisted agents are never loaded on page load.`,
    );
  }
  checks.summary = {
    slashSwarm: checks.slashSwarm.status,
    swarmPanel: panel.panel?.swarmPanelPresent ? 'found' : 'not-found',
    agentList: panel.panel?.agentListPresent ? ((panel.panel.agentItems?.length ?? 0) > 0 ? 'found' : 'found-empty') : 'not-found',
    agentChat: checks.agentChat.status,
    swarmGraph: checks.swarmGraph.status,
    sidebarNesting: checks.sidebarNesting.status,
    spawnToolCard: checks.spawnToolCard.status,
    swarmTestIdCount: prefixIds.length,
    workbench: checks.workbench.status,
  };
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
