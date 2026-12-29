#!/usr/bin/env node
// End-to-end smoke test for the WebSocket backend: random port, temp SQLite DB, auth rejection, command dispatch.
// Usage: node scripts/smoke-backend.mjs
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const CANDIDATE_COMMANDS = [
  'app_bootstrap',
  'bootstrap',
  'get_bootstrapped_data',
  'get_app_state',
  'get_session_read_states',
  'list_sessions',
  'list_workspaces',
  'get_settings',
];

const checks = [];
function check(name, fn) {
  try {
    const detail = fn();
    checks.push({ name, ok: true, detail });
    console.log(`ok - ${name}${detail ? ` (${detail})` : ''}`);
  } catch (err) {
    checks.push({ name, ok: false, detail: err instanceof Error ? err.message : String(err) });
    console.log(`not ok - ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function discoverRegisteredCommands() {
  const dir = path.join(root, 'backend', 'src', 'commands');
  const names = new Set();
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'));
  } catch {
    return [];
  }
  const patterns = [
    /\.register\s*\(\s*['"]([a-zA-Z0-9_]+)['"]/g,
    /\.registerCommand\s*\(\s*['"]([a-zA-Z0-9_]+)['"]/g,
    /register\s*\(\s*['"]([a-zA-Z0-9_]+)['"]/g,
  ];
  for (const file of files) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(source))) names.add(match[1]);
    }
  }
  return [...names].sort();
}

function waitForServerLine(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error(`backend did not report a listening port within ${timeoutMs}ms\n${buffer}`)), timeoutMs);
    const onData = (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/ws:\/\/127\.0\.0\.1:(\d+)\?token=/);
      if (match) {
        clearTimeout(timer);
        child.stdout.off('data', onData);
        resolve({ port: Number(match[1]), log: buffer });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (chunk) => {
      buffer += chunk.toString();
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`backend exited early with code ${code}\n${buffer}`));
    });
  });
}

function connectExpectReject(url, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const frames = [];
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        socket.terminate();
      } catch {}
      resolve(value);
    };
    const timer = setTimeout(() => finish({ closeCode: null, frames, timedOut: true }), timeoutMs);
    socket.on('message', (raw) => {
      try {
        frames.push(JSON.parse(String(raw)));
      } catch {
        frames.push({ raw: String(raw) });
      }
    });
    socket.on('close', (code) => finish({ closeCode: code, frames, timedOut: false }));
    socket.on('error', () => {});
    socket.on('unexpected-response', (_req, res) => reject(new Error(`unexpected HTTP ${res.statusCode}`)));
  });
}

function openAuthorized(url, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(() => {
      try {
        socket.terminate();
      } catch {}
      reject(new Error('authorized connection timed out'));
    }, timeoutMs);
    socket.once('open', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function createInvoker(socket, timeoutMs = 8000) {
  const pending = new Map();
  const events = [];
  socket.on('message', (raw) => {
    let frame;
    try {
      frame = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (typeof frame.request_id === 'string' && pending.has(frame.request_id)) {
      const entry = pending.get(frame.request_id);
      pending.delete(frame.request_id);
      clearTimeout(entry.timer);
      entry.resolve(frame);
      return;
    }
    events.push(frame);
  });
  return {
    events,
    invoke(type, params = {}) {
      const requestId = randomUUID();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(requestId);
          reject(new Error(`command "${type}" timed out after ${timeoutMs}ms`));
        }, timeoutMs);
        pending.set(requestId, { resolve, timer });
        socket.send(JSON.stringify({ type, request_id: requestId, ...params }));
      });
    },
    waitEvent(predicate, timeoutMs = 4000) {
      return new Promise((resolve, reject) => {
        const existing = events.find(predicate);
        if (existing) return resolve(existing);
        const poll = setInterval(() => {
          const found = events.find(predicate);
          if (found) {
            clearInterval(poll);
            clearTimeout(timer);
            resolve(found);
          }
        }, 25);
        const timer = setTimeout(() => {
          clearInterval(poll);
          reject(new Error('server event timed out'));
        }, timeoutMs);
      });
    },
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  if (!fs.existsSync(tsxCli)) throw new Error(`tsx CLI not found at ${tsxCli}; run npm install first`);
  const token = `smoke-${randomUUID()}`;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-smoke-'));
  const dbPath = path.join(tempDir, 'app.db');
  const child = spawn(process.execPath, [tsxCli, path.join(root, 'backend', 'src', 'index.ts')], {
    cwd: root,
    env: { ...process.env, PORT: '0', WS_TOKEN: token, DB_PATH: dbPath },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let server;
  try {
    server = await waitForServerLine(child, 30000);
    console.log(`backend listening on random port ${server.port}, db=${dbPath}`);
  } catch (err) {
    child.kill();
    fs.rmSync(tempDir, { recursive: true, force: true });
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  const base = `ws://127.0.0.1:${server.port}`;
  let socket = null;
  try {
    const noToken = await connectExpectReject(base);
    check('missing token closes with code 4401', () => {
      assert(noToken.closeCode === 4401, `expected close code 4401, got ${noToken.closeCode}`);
      return `frames=${noToken.frames.length}`;
    });
    check('missing token receives unauthorized error frame', () => {
      const frame = noToken.frames.find((f) => f.error_code === 'unauthorized' || f.error);
      assert(frame, `no auth error frame: ${JSON.stringify(noToken.frames)}`);
      assert(frame.error_code === 'unauthorized', `expected error_code unauthorized, got ${frame.error_code}`);
      return frame.error;
    });

    const wrongToken = await connectExpectReject(`${base}?token=wrong-${randomUUID()}`);
    check('wrong token closes with code 4401', () => {
      assert(wrongToken.closeCode === 4401, `expected close code 4401, got ${wrongToken.closeCode}`);
      return `frames=${wrongToken.frames.length}`;
    });

    socket = await openAuthorized(`${base}?token=${encodeURIComponent(token)}`);
    const invoker = createInvoker(socket);
    check('valid token opens connection', () => 'open');

    const malformedReply = invoker.waitEvent((f) => typeof f.error === 'string' && f.error_code === 'bad_request');
    socket.send('{not valid json');
    let malformed;
    try {
      malformed = await malformedReply;
    } catch (err) {
      malformed = { error: err instanceof Error ? err.message : String(err), error_code: null };
    }
    check('malformed JSON frame returns bad_request error', () => {
      assert(malformed.error_code === 'bad_request', malformed.error);
      return malformed.error;
    });

    const unknown = await invoker.invoke('smoke_definitely_unknown_command', {});
    check('unknown command returns error_code unknown_command', () => {
      assert(typeof unknown.error === 'string' && unknown.error.length > 0, `expected error message, got ${JSON.stringify(unknown)}`);
      assert(unknown.error_code === 'unknown_command', `expected unknown_command, got ${unknown.error_code}`);
      assert(unknown.data === null || unknown.data === undefined, `expected empty data on failure, got ${JSON.stringify(unknown.data)}`);
      return unknown.error;
    });

    const discovered = discoverRegisteredCommands();
    const tried = new Set();
    const working = [];
    for (const name of [...discovered, ...CANDIDATE_COMMANDS]) {
      if (tried.has(name) || working.length >= 3) continue;
      tried.add(name);
      let response;
      try {
        response = await invoker.invoke(name, {});
      } catch {
        continue;
      }
      const registered = response.error_code !== 'unknown_command';
      if (registered) working.push({ name, response });
    }

    if (working.length === 0) {
      console.log('SKIP - no registered commands found yet (backend/src/commands is empty)');
    } else {
      for (const { name, response } of working) {
        check(`registered command "${name}" responds`, () => {
          const okShape =
            ('data' in response && typeof response.error !== 'string') ||
            (typeof response.error === 'string' && typeof response.error_code === 'string' && response.data === null);
          assert(okShape, `unexpected response shape: ${JSON.stringify(response)}`);
          return typeof response.error === 'string' ? `error(${response.error_code})` : 'data';
        });
      }
    }

    const probeName = working[0]?.name ?? 'smoke_definitely_unknown_command';
    const followUp = await invoker.invoke(probeName, {});
    check('connection stable on follow-up command', () => {
      assert(socket.readyState === WebSocket.OPEN, `socket state ${socket.readyState}`);
      assert(typeof followUp.request_id === 'string' && followUp.request_id.length > 0, 'missing request_id in response');
      return followUp.request_id;
    });
  } catch (err) {
    check('smoke run completed without exception', () => {
      throw err;
    });
  } finally {
    try {
      socket?.close();
    } catch {}
    child.kill();
    await new Promise((resolve) => setTimeout(resolve, 300));
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }

  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.filter((c) => !c.ok);
  const total = checks.length;
  console.log(`${failed.length === 0 ? 'PASSED' : 'FAILED'} ${passed}/${total} checks`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
