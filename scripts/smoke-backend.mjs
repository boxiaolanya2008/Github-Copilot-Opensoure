#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const token = process.env.SMOKE_WS_TOKEN || 'test-token';
const startTimeoutMs = 20000;
const requestTimeoutMs = 8000;

const optionalMethods = [
  'settings.getAll',
  'workspaces.list',
  'repos.list',
  'notifications.list',
  'flags.list',
];

function findFreePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.unref();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolvePort(port));
    });
  });
}

function waitForPort(port, deadline, childState) {
  return new Promise((resolveReady, reject) => {
    const attempt = () => {
      if (childState.exited) {
        reject(new Error(`backend exited before listening (code ${childState.exitCode})`));
        return;
      }
      if (Date.now() > deadline) {
        reject(new Error(`backend did not listen on port ${port} in time`));
        return;
      }
      const socket = createConnection({ host: '127.0.0.1', port });
      socket.once('connect', () => {
        socket.destroy();
        resolveReady();
      });
      socket.once('error', () => {
        socket.destroy();
        setTimeout(attempt, 150);
      });
    };
    attempt();
  });
}

class SmokeClient {
  constructor(socket) {
    this.socket = socket;
    this.sequence = 0;
    this.pending = new Map();
    this.events = [];
    this.unsolicitedResponses = [];
    this.responseWaiters = [];
    this.closeInfo = null;
    this.closed = new Promise((resolveClosed) => {
      socket.once('close', (code, reason) => {
        this.closeInfo = { code, reason: reason.toString() };
        for (const { reject, timer } of this.pending.values()) {
          clearTimeout(timer);
          reject(new Error(`connection closed before response (code ${code})`));
        }
        this.pending.clear();
        for (const waiter of this.responseWaiters) {
          clearTimeout(waiter.timer);
          waiter.reject(new Error(`connection closed before response (code ${code})`));
        }
        this.responseWaiters = [];
        resolveClosed(this.closeInfo);
      });
    });
    socket.on('message', (raw) => this.handleFrame(raw.toString()));
    socket.on('error', () => {});
  }

  static open(url) {
    return new Promise((resolveClient, reject) => {
      const socket = new WebSocket(url);
      const onOpen = () => {
        socket.off('error', onError);
        resolveClient(new SmokeClient(socket));
      };
      const onError = (error) => {
        socket.off('open', onOpen);
        reject(error);
      };
      socket.once('open', onOpen);
      socket.once('error', onError);
    });
  }

  handleFrame(raw) {
    let frame;
    try {
      frame = JSON.parse(raw);
    } catch {
      return;
    }
    if (frame.kind === 'event') {
      this.events.push(frame);
      return;
    }
    if (frame.kind !== 'res') return;
    const entry = this.pending.get(frame.id);
    if (entry) {
      this.pending.delete(frame.id);
      clearTimeout(entry.timer);
      entry.resolve(frame);
      return;
    }
    const waiter = this.responseWaiters.shift();
    if (waiter) {
      clearTimeout(waiter.timer);
      waiter.resolve(frame);
      return;
    }
    this.unsolicitedResponses.push(frame);
  }

  nextResponse(timeoutMs = requestTimeoutMs) {
    if (this.unsolicitedResponses.length > 0) return Promise.resolve(this.unsolicitedResponses.shift());
    return new Promise((resolveFrame, reject) => {
      const waiter = {
        resolve: resolveFrame,
        reject,
        timer: setTimeout(() => {
          this.responseWaiters = this.responseWaiters.filter((entry) => entry !== waiter);
          reject(new Error('no response frame received'));
        }, timeoutMs),
      };
      this.responseWaiters.push(waiter);
    });
  }

  request(method, params) {
    const id = `smoke-${++this.sequence}`;
    const frame = params === undefined ? { kind: 'req', id, method } : { kind: 'req', id, method, params };
    return new Promise((resolveFrame, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`RPC ${method} timed out after ${requestTimeoutMs}ms`));
      }, requestTimeoutMs);
      this.pending.set(id, { resolve: resolveFrame, reject, timer });
      this.socket.send(JSON.stringify(frame));
    });
  }

  send(frame) {
    this.socket.send(JSON.stringify(frame));
  }

  close() {
    this.socket.close();
  }
}

function spawnBackend(port, dbPath) {
  const tsxCli = resolve(root, 'node_modules/tsx/dist/cli.mjs');
  const useLocalTsx = existsSync(tsxCli);
  const command = useLocalTsx ? process.execPath : process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const args = useLocalTsx ? [tsxCli, 'backend/src/index.ts'] : ['tsx', 'backend/src/index.ts'];
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, PORT: String(port), WS_TOKEN: token, DB_PATH: dbPath },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: !useLocalTsx && process.platform === 'win32',
  });
  const logs = [];
  const state = { exited: false, exitCode: null };
  child.on('exit', (code) => {
    state.exited = true;
    state.exitCode = code;
  });
  const collect = (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.trim()) logs.push(line.trim());
    }
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  return { child, logs, state };
}

function stopBackend(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

function cleanupDatabase(dbPath) {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      rmSync(`${dbPath}${suffix}`, { force: true });
    } catch {
      // Temp files may still be locked while the backend shuts down; safe to leave for the OS.
    }
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

const checks = [];
function record(name, detail) {
  checks.push({ name, detail });
  console.log(`[smoke] ok  ${name}${detail ? ` (${detail})` : ''}`);
}

async function verifyUnauthorizedConnections(baseUrl) {
  const anonymous = await SmokeClient.open(`${baseUrl}/ws`);
  anonymous.send({ kind: 'req', id: 'anon-1', method: 'app.bootstrap' });
  const frame = await anonymous.nextResponse();
  expect(frame.ok === false, 'anonymous request must not succeed');
  expect(frame.error?.code === 'UNAUTHORIZED', `anonymous request must return UNAUTHORIZED, got ${frame.error?.code}`);
  const closeInfo = await anonymous.closed;
  expect(closeInfo.code === 4401, `anonymous connection must close with 4401, got ${closeInfo.code}`);
  record('reject missing token', `UNAUTHORIZED + close ${closeInfo.code}`);

  const wrongToken = await SmokeClient.open(`${baseUrl}/ws?token=wrong-token`);
  const closeWrong = await wrongToken.closed;
  expect(closeWrong.code === 4401, `wrong token connection must close with 4401, got ${closeWrong.code}`);
  record('reject wrong token', `close ${closeWrong.code}`);
}

async function verifyAuthFrameHandshake(baseUrl) {
  const client = await SmokeClient.open(`${baseUrl}/ws`);
  client.send({ kind: 'auth', token });
  const response = await client.request('app.bootstrap');
  expect(response.ok === true, `auth frame handshake failed: ${JSON.stringify(response.error)}`);
  client.close();
  await client.closed;
  record('auth frame handshake', 'app.bootstrap ok');
}

async function verifyAuthorizedSession(baseUrl) {
  const client = await SmokeClient.open(`${baseUrl}/ws?token=${encodeURIComponent(token)}`);
  const response = await client.request('app.bootstrap');
  expect(response.ok === true, `app.bootstrap failed: ${JSON.stringify(response.error)}`);
  const bootstrap = response.result;
  expect(bootstrap && typeof bootstrap === 'object', 'app.bootstrap result must be an object');
  expect(Array.isArray(bootstrap.accounts), 'bootstrap.accounts must be an array');
  expect(bootstrap.settings && typeof bootstrap.settings === 'object', 'bootstrap.settings must be an object');
  expect(typeof bootstrap.onboarding?.completed === 'boolean', 'bootstrap.onboarding.completed must be boolean');
  record('app.bootstrap', `${bootstrap.accounts.length} account(s), ${Object.keys(bootstrap.settings).length} setting(s)`);

  const listResult = await client.request('sessions.list', {});
  expect(listResult.ok === true, `sessions.list failed: ${JSON.stringify(listResult.error)}`);
  expect(Array.isArray(listResult.result?.sessions), 'sessions.list must return a sessions array');
  record('sessions.list', `${listResult.result.sessions.length} session(s)`);

  const created = await client.request('sessions.create', { title: 'Smoke session', model: 'gpt-5' });
  expect(created.ok === true, `sessions.create failed: ${JSON.stringify(created.error)}`);
  const sessionId = created.result?.session?.id;
  expect(typeof sessionId === 'string' && sessionId.length > 0, 'sessions.create must return a session id');
  record('sessions.create', sessionId);

  const fetched = await client.request('sessions.get', { id: sessionId });
  expect(fetched.ok === true, `sessions.get failed: ${JSON.stringify(fetched.error)}`);
  expect(Array.isArray(fetched.result?.messages), 'sessions.get must return messages array');

  const deleted = await client.request('sessions.delete', { id: sessionId });
  expect(deleted.ok === true, `sessions.delete failed: ${JSON.stringify(deleted.error)}`);
  record('sessions.get + sessions.delete', sessionId);

  let otherSuccesses = 4;
  for (const method of optionalMethods) {
    const result = await client.request(method, {});
    if (result.ok === true) {
      otherSuccesses += 1;
      record(method, 'ok');
      continue;
    }
    const code = result.error?.code;
    if (code === 'NOT_FOUND') {
      console.log(`[smoke] skip ${method} (method not registered yet)`);
      continue;
    }
    throw new Error(`${method} failed with ${code}: ${result.error?.message}`);
  }
  expect(otherSuccesses >= 3, `expected at least 3 successful non-bootstrap commands, got ${otherSuccesses}`);
  record('command coverage', `${otherSuccesses} successful commands besides bootstrap`);

  const unknown = await client.request('smoke.unknownMethod');
  expect(unknown.ok === false && unknown.error?.code === 'NOT_FOUND', 'unknown method must return NOT_FOUND');
  record('unknown method rejected', 'NOT_FOUND');

  client.close();
  await client.closed;
}

async function run() {
  const port = await findFreePort();
  const dbPath = join(tmpdir(), `copilot-rebuild-smoke-${Date.now()}-${process.pid}.db`);
  const backend = spawnBackend(port, dbPath);
  const baseUrl = `ws://127.0.0.1:${port}`;
  try {
    await waitForPort(port, Date.now() + startTimeoutMs, backend.state);
    const banner = backend.logs.find((line) => line.includes('[backend]'));
    console.log(`[smoke] backend ready on port ${port}${banner ? ` :: ${banner}` : ''}`);

    await verifyUnauthorizedConnections(baseUrl);
    await verifyAuthFrameHandshake(baseUrl);
    await verifyAuthorizedSession(baseUrl);

    console.log(`[smoke] PASSED ${checks.length} checks`);
    return 0;
  } catch (error) {
    console.error(`[smoke] FAILED: ${error instanceof Error ? error.message : String(error)}`);
    if (backend.logs.length > 0) {
      console.error('[smoke] backend log:');
      for (const line of backend.logs.slice(-20)) console.error(`  ${line}`);
    }
    return 1;
  } finally {
    stopBackend(backend.child);
    await new Promise((resolveWait) => setTimeout(resolveWait, 300));
    cleanupDatabase(dbPath);
  }
}

run().then((code) => {
  process.exit(code);
});
