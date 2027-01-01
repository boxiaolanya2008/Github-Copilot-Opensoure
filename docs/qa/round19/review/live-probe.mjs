import http from 'node:http';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const repo = path.resolve(import.meta.dirname, '../../../..');
const vitePort = 5622;
const backendPort = 8102;
const providerPort = 8092;
const githubPort = 4822;
const baseUrl = `http://localhost:${vitePort}`;
const SESSION_ID = 'sess_r19_probe';
const WORKSPACE_ID = 'ws_r19_probe';
const PROVIDER_ID = 'prov_r19_probe';
const MODEL_ID = 'probe-model';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const qaRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'r19-probe-'));
const workspaceDir = path.join(qaRoot, 'workspace');
fs.mkdirSync(path.join(workspaceDir, 'src'), { recursive: true });
fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# probe\n');
fs.writeFileSync(path.join(workspaceDir, 'src', 'app.ts'), 'export const x = 1;\n');

const dbPath = path.join(qaRoot, 'qa.db');
{
  const db = new DatabaseSync(dbPath);
  db.exec('CREATE TABLE records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))');
  db.exec('CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT)');
  const upsert = db.prepare('INSERT INTO records (collection,id,data,updated_at) VALUES (?,?,?,?) ON CONFLICT(collection,id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at');
  const put = (c, i, d) => upsert.run(c, i, JSON.stringify(d), new Date().toISOString());
  const now = new Date().toISOString();
  put('accounts', 'acct_probe', { id: 'acct_probe', kind: 'github', login: 'probe', name: 'Probe', avatarUrl: '', host: 'github.com', token: 'probe-token', isDefault: true, createdAt: now, updatedAt: now });
  db.prepare('INSERT OR REPLACE INTO kv (key,value) VALUES (?,?)').run('auth.last_account_id', JSON.stringify('acct_probe'));
  put('workspaces', WORKSPACE_ID, { id: WORKSPACE_ID, name: 'probe-ws', path: workspaceDir, isGit: false, branch: null, baseBranch: null, remoteUrl: null, repositoryFullName: null, createdAt: now, updatedAt: now });
  put('model_providers', PROVIDER_ID, { id: PROVIDER_ID, name: 'Probe', kind: 'openai', baseUrl: `http://127.0.0.1:${providerPort}/v1`, apiKey: 'probe-key', models: [MODEL_ID], enabled: true, createdAt: now, updatedAt: now });
  db.prepare('INSERT OR REPLACE INTO kv (key,value) VALUES (?,?)').run('active_model', JSON.stringify(`${PROVIDER_ID}::${MODEL_ID}`));
  put('sessions', SESSION_ID, { id: SESSION_ID, title: 'Swarm live probe', cwd: workspaceDir, createdAt: now, updatedAt: now, sessionType: 'general_chat', executionLocation: 'local', workspaceId: WORKSPACE_ID, model: MODEL_ID, modelId: `${PROVIDER_ID}::${MODEL_ID}`, status: 'idle', isRunning: false, isLoading: false, hasUnread: false, pinned: false, archivedAt: null });
  db.close();
}

const providerLog = [];
const providerServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (req.method === 'GET' && /\/models$/.test(url.pathname)) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ object: 'list', data: [{ id: MODEL_ID, object: 'model' }] }));
    return;
  }
  if (req.method === 'POST' && /\/chat\/completions$/.test(url.pathname)) {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      const messages = body.messages ?? [];
      const toolMsgs = messages.filter((m) => m.role === 'tool');
      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
      const text = typeof lastUser?.content === 'string' ? lastUser.content : Array.isArray(lastUser?.content) ? lastUser.content.map((p) => p.text ?? '').join(' ') : '';
      providerLog.push({ text: text.slice(0, 80), toolCount: toolMsgs.length, tools: (body.tools ?? []).map((t) => t.function?.name) });
      const isChild = text.startsWith('Research topic') || text.startsWith('Please include');
      const sse = (chunks) => {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        for (const chunk of chunks) {
          res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        }
        res.write('data: [DONE]\n\n');
        res.end();
      };
      const frame = (delta, finish = null) => ({ id: 'c1', object: 'chat.completion.chunk', created: 1, model: MODEL_ID, choices: [{ index: 0, delta, finish_reason: finish }] });
      if (body.stream === false) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }));
        return;
      }
      if (text.startsWith('Agent ')) {
        sse([frame({ role: 'assistant', content: 'Noted the sub-agent report.' }), frame({}, 'stop')]);
        return;
      }
      if (isChild) {
        sse([frame({ role: 'assistant', content: 'Child findings for ' + text.slice(0, 40) }), frame({}, 'stop')]);
        return;
      }
      if (toolMsgs.length === 0) {
        sse([
          frame({ role: 'assistant', content: 'Dispatching two researchers.' }),
          frame({ tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'spawn_subagent', arguments: '{"name":"researcher","role":"researcher","prompt":"Research topic A"}' } }] }),
          frame({ tool_calls: [{ index: 1, id: 'call_b', type: 'function', function: { name: 'spawn_subagent', arguments: '{"name":"analyst","role":"analyst","prompt":"Research topic B"}' } }] }),
          frame({}, 'tool_calls'),
        ]);
        return;
      }
      if (toolMsgs.length === 2) {
        const first = toolMsgs[0]?.content ?? '';
        const idMatch = /\(([^)]+)\)/.exec(typeof first === 'string' ? first : JSON.stringify(first));
        const agentId = idMatch ? idMatch[1] : '';
        sse([
          frame({ role: 'assistant', content: 'Checking the roster.' }),
          frame({ tool_calls: [{ index: 0, id: 'call_list', type: 'function', function: { name: 'list_agents', arguments: '{}' } }] }),
          frame({ tool_calls: [{ index: 1, id: 'call_send', type: 'function', function: { name: 'send_agent_message', arguments: JSON.stringify({ agent_id: agentId, message: 'Please include a source link.' }) } }] }),
          frame({}, 'tool_calls'),
        ]);
        return;
      }
      sse([frame({ role: 'assistant', content: 'All subagents dispatched.' }), frame({}, 'stop')]);
    });
    return;
  }
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end('{}');
});
await new Promise((resolve, reject) => {
  providerServer.once('error', reject);
  providerServer.listen(providerPort, '127.0.0.1', resolve);
});

const githubServer = http.createServer((req, res) => {
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ message: 'not found' }));
});
await new Promise((resolve, reject) => {
  githubServer.once('error', reject);
  githubServer.listen(githubPort, '127.0.0.1', resolve);
});

const logs = { backend: [], vite: [] };
function waitForPort(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const attempt = () => {
      const socket = net.createConnection({ host: '127.0.0.1', port });
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => { socket.destroy(); if (Date.now() > deadline) resolve(false); else setTimeout(attempt, 250); });
    };
    attempt();
  });
}
async function waitForHttp(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { const res = await fetch(url); if (res.ok) return true; } catch {}
    await sleep(400);
  }
  return false;
}

const backend = spawn(process.execPath, [path.join(repo, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'backend/src/index.ts'], {
  cwd: repo,
  env: { ...process.env, PORT: String(backendPort), DB_PATH: dbPath, COPILOT_HOME: path.join(qaRoot, 'home'), GITHUB_OAUTH_CLIENT_ID: 'test', GITHUB_OAUTH_CLIENT_SECRET: 'test', GITHUB_WEB_BASE_URL: `http://127.0.0.1:${githubPort}`, GITHUB_API_BASE_URL: `http://127.0.0.1:${githubPort}` },
  stdio: ['ignore', 'pipe', 'pipe'],
});
backend.stdout.on('data', (c) => logs.backend.push(String(c).trim()));
backend.stderr.on('data', (c) => logs.backend.push(String(c).trim()));
const backendReady = await waitForPort(backendPort, 40000);
const vite = spawn(process.execPath, [path.join(repo, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(vitePort), '--strictPort', '--host', '127.0.0.1'], {
  cwd: path.join(repo, 'frontend'),
  env: { ...process.env, BACKEND_PORT: String(backendPort) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
vite.stdout.on('data', (c) => logs.vite.push(String(c).trim()));
vite.stderr.on('data', (c) => logs.vite.push(String(c).trim()));
const viteReady = await waitForHttp(`${baseUrl}/`, 60000);

const results = { backendReady, viteReady, steps: [] };
function killChild(child) {
  if (!child || child.exitCode !== null) return;
  try { child.kill(); } catch {}
  if (process.platform === 'win32' && child.pid) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
}
async function finish(code = 0) {
  results.backendLogs = logs.backend.slice(-30);
  results.providerLog = providerLog.slice(0, 12);
  fs.writeFileSync(path.join(repo, 'docs/qa/round19/review/live-probe-report.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2).slice(0, 6000));
  killChild(vite);
  killChild(backend);
  providerServer.close();
  githubServer.close();
  process.exit(code);
}
if (!backendReady || !viteReady) {
  results.error = 'servers not ready';
  await finish(1);
}

const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const cdpPort = 9700 + Math.floor(Math.random() * 100);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'r19-probe-edge-'));
const browser = spawn(edge, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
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
  throw new Error('no CDP target');
}
const ws = new WebSocket(await getTarget());
await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
let seq = 0;
const pending = new Map();
const pageLogs = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else if (msg.method === 'Runtime.exceptionThrown') pageLogs.push('exception: ' + msg.params.exceptionDetails.text);
  else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') pageLogs.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
});
function send(method, params = {}) {
  seq += 1;
  const id = seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => {
    const timer = setTimeout(() => { pending.delete(id); resolve({ timeout: true }); }, 30000);
    pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
  });
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.timeout) throw new Error('evaluate timeout');
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.exception?.description ?? res.result.exceptionDetails.text);
  return res.result?.result?.value;
}
async function shot(name) {
  const res = await send('Page.captureScreenshot', { format: 'png' });
  if (res.result?.data) fs.writeFileSync(path.join(repo, 'docs/qa/round19/review', name), Buffer.from(res.result.data, 'base64'));
}
async function waitFor(expr, timeout = 15000, interval = 200) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { if (await evaluate(expr)) return true; } catch {}
    await sleep(interval);
  }
  return false;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: `${baseUrl}/chats/${SESSION_ID}` });
const ready = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-body"]')) && Boolean(document.querySelector('textarea'))`, 25000);
results.steps.push({ step: 'chat-ready', ready });

await evaluate(`(() => {
  const area = document.querySelector('[data-testid="conversation-composer-area"] textarea') || document.querySelector('textarea');
  if (!area) return false;
  const proto = HTMLTextAreaElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter.call(area, '/swarm 2 Coordinate the research');
  area.dispatchEvent(new Event('input', { bubbles: true }));
  area.focus();
  return true;
})()`);
await sleep(600);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
const notice = await waitFor(`Boolean(document.querySelector('[data-testid="chat-swarm-notice"]')) || Boolean(document.querySelector('[data-testid="swarm-drawer"]'))`, 8000);
results.steps.push({ step: 'swarm-command-sent', notice });
results.noticeText = await evaluate(`(document.querySelector('[data-testid="chat-swarm-notice"]')?.innerText || '').slice(0,200)`);
const drawerOpen = await waitFor(`Boolean(document.querySelector('[data-testid="swarm-drawer"]'))`, 8000);
results.steps.push({ step: 'drawer-open', drawerOpen });
await sleep(2500);
results.afterStart = await evaluate(`(() => {
  const drawer = document.querySelector('[data-testid="swarm-drawer"]');
  return {
    drawerPresent: Boolean(drawer),
    drawerTitle: drawer ? (drawer.querySelector('[data-testid="swarm-drawer-title"]')?.innerText || '').slice(0,120) : null,
    agentItems: [...document.querySelectorAll('[data-testid^="swarm-agent-item-"]')].map((el) => (el.innerText || '').replace(/\\s+/g,' ').slice(0,120)),
    graphNodes: [...document.querySelectorAll('[data-testid^="swarm-graph-node-"]')].map((el) => el.getAttribute('data-testid')),
    graphEdges: [...document.querySelectorAll('[data-testid^="swarm-graph-edge-"]')].map((el) => el.getAttribute('data-testid')),
    chatText: (document.querySelector('[data-testid="swarm-agent-chat"]')?.innerText || '').slice(0,600),
    messages: [...document.querySelectorAll('[data-testid="swarm-agent-message"]')].length,
    notice: (document.querySelector('[data-testid="chat-swarm-notice"]')?.innerText || '').slice(0,200),
  };
})()`);
await shot('probe-1-swarm-started.png');
await sleep(6000);
results.afterWait = await evaluate(`(() => {
  const items = [...document.querySelectorAll('[data-testid^="swarm-agent-item-"]')];
  return {
    agentItems: items.map((el) => (el.innerText || '').replace(/\\s+/g,' ').slice(0,120)),
    graphNodes: document.querySelectorAll('[data-testid^="swarm-graph-node-"]').length,
    graphEdges: document.querySelectorAll('[data-testid^="swarm-graph-edge-"]').length,
    chatText: (document.querySelector('[data-testid="swarm-agent-chat"]')?.innerText || '').slice(0,700),
    stopDisabled: (document.querySelector('[data-testid="swarm-stop"]') || {}).disabled ?? null,
    panelStatus: (document.querySelector('[data-testid="swarm-panel-status"]')?.innerText || '').trim(),
    statusCounts: [...document.querySelectorAll('[data-testid="swarm-graph"] span')].map((e) => e.innerText).filter((t) => /Running|Done|Error|Idle|Aborted/.test(t)).slice(0,6),
    toolCardInMain: (()=>{ const b=[...document.querySelectorAll('button')].find(x=>/Spawn subagent|spawn_subagent/i.test(x.innerText||'')); return b? (b.innerText||'').slice(0,80): null; })(),
    viewInSwarmInMenu: (()=>{ return 'not-opened'; })(),
  };
})()`);
await shot('probe-2-swarm-completed.png');
const childClicked = await evaluate(`(() => {
  const item = [...document.querySelectorAll('[data-testid^="swarm-agent-item-"]')].find((el) => /researcher|analyst/i.test(el.innerText || ''));
  if (!item) return null;
  item.click();
  return item.getAttribute('data-testid');
})()`);
results.steps.push({ step: 'select-child', childClicked });
await sleep(1200);
results.childChat = await evaluate(`(() => ({
  subtitle: (document.querySelector('[data-testid="swarm-agent-chat-subtitle"]')?.innerText || '').slice(0,120),
  messages: [...document.querySelectorAll('[data-testid="swarm-agent-message"]')].map((el) => (el.innerText || '').replace(/\\s+/g,' ').slice(0,160)),
  input: Boolean(document.querySelector('[data-testid="swarm-agent-input"]')),
}))()`);
await shot('probe-3-child-chat.png');
const sidebar = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('[data-testid="session-workspace-tree"] li[data-testid="quick-chat-session-row"]')];
  if (rows.length === 0) {
    const alt = [...document.querySelectorAll('[data-testid="session-workspace-tree"] [data-sidebar-row]')];
    return alt.map((el) => ({ text: (el.innerText || '').replace(/\\s+/g, ' ').slice(0, 80), rectLeft: Math.round(el.getBoundingClientRect().left), padLeft: getComputedStyle(el).paddingLeft, ariaLevel: el.getAttribute('aria-level'), nested: el.getAttribute('data-subagent-nested'), hasBadge: Boolean(el.querySelector('[data-testid="session-row-subagent-badge"]')) }));
  }
  return rows.map((li) => {
    const el = li.querySelector('[data-sidebar-row]') || li;
    return {
      text: (el.innerText || '').replace(/\\s+/g, ' ').slice(0, 80),
      rectLeft: Math.round(li.getBoundingClientRect().left),
      padLeft: getComputedStyle(el).paddingLeft,
      ariaLevel: el.getAttribute('aria-level'),
      nested: li.getAttribute('data-subagent-nested'),
      agentDepth: li.getAttribute('data-agent-depth'),
      hasBadge: Boolean(li.querySelector('[data-testid="session-row-subagent-badge"]')),
    };
  });
})()`);
results.sidebar = sidebar;
await evaluate(`(() => { const btn = document.querySelector('[data-testid="swarm-stop"]'); if (btn) btn.click(); return Boolean(btn); })()`);
await sleep(1200);
results.afterStop = await evaluate(`(() => ({
  notice: (document.querySelector('[data-testid="chat-swarm-notice"]')?.innerText || '').slice(0,200),
  items: [...document.querySelectorAll('[data-testid^="swarm-agent-item-"]')].map((el) => (el.innerText || '').replace(/\\s+/g,' ').slice(0,120)),
}))()`);
await shot('probe-4-stopped.png');
const groupClicked = await evaluate(`(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Spawn subagent and/i.test(b.innerText || ''));
  if (!btn) return false;
  btn.click();
  return true;
})()`);
results.steps.push({ step: 'expand-tool-group', groupClicked });
await sleep(800);
results.toolCard = await evaluate(`(() => {
  const card = document.querySelector('[data-testid="swarm-tool-card"]');
  const open = document.querySelector('[data-testid="swarm-open-agent"]');
  return { cardPresent: Boolean(card), cardText: card ? (card.innerText || '').replace(/\\s+/g, ' ').slice(0, 240) : null, openBtn: open ? (open.innerText || '').trim() : null };
})()`);
let opened = null;
if (results.toolCard.openBtn) {
  await evaluate(`(() => { const b = document.querySelector('[data-testid="swarm-open-agent"]'); if (b) b.click(); return Boolean(b); })()`);
  await sleep(1500);
  opened = await evaluate(`(() => ({
    drawer: Boolean(document.querySelector('[data-testid="swarm-drawer"]')),
    chatSubtitle: (document.querySelector('[data-testid="swarm-agent-chat-subtitle"]')?.innerText || '').slice(0, 120),
    activeItem: (() => { const el = document.querySelector('[data-testid^="swarm-agent-item-"][aria-selected="true"]'); return el ? (el.innerText || '').replace(/\\s+/g, ' ').slice(0, 80) : null; })(),
  }))()`);
}
results.steps.push({ step: 'open-agent-from-toolcard', opened });
results.openAgentResult = opened;
await shot('probe-5-toolcard-open.png');

results.consoleErrors = pageLogs.slice(0, 20);
await finish(0);
