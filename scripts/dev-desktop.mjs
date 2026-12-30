#!/usr/bin/env node
// Desktop development launcher: starts backend (7801) and Vite (5173), waits until
// both are reachable, then launches Electron against FRONTEND_URL=http://localhost:5173.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flags = new Set(argv);
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const BACKEND_PORT = Number(process.env.PORT || 7801);
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT || 5173);
const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;

const USAGE = `Usage: node scripts/dev-desktop.mjs [options]

Starts the backend (${BACKEND_PORT}) and the Vite dev server (${FRONTEND_PORT}),
waits until both are ready, then launches the Electron shell with
FRONTEND_URL=${FRONTEND_URL}. No system browser is opened; if a backend or dev
server is already listening on those ports it is reused.

Options:
  --frontend-only   Do not start the backend (expect it to be running already)
  --no-wait         Launch Electron without waiting for backend/frontend readiness
  --help, -h        Show this help
`;

if (flags.has('--help') || flags.has('-h')) {
  process.stdout.write(USAGE);
  process.exit(0);
}

const runBackend = !flags.has('--frontend-only');
const skipWait = flags.has('--no-wait');

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

let shuttingDown = false;
const children = [];

function killTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    return;
  }
  if (child.pid) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  } else {
    child.kill('SIGTERM');
  }
}

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) killTree(child);
  setTimeout(() => process.exit(code), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

function forwardWithPrefix(child, prefix) {
  const forward = (source, target) => {
    source.on('data', (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (line.trim()) target.write(`${prefix}${line}\n`);
      }
    });
  };
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);
}

function spawnNpm(label, script) {
  const child = spawn(npmCommand, ['run', script], {
    cwd: root,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
    env: process.env,
  });
  children.push(child);
  forwardWithPrefix(child, `[${label}] `);
  child.on('exit', (code) => {
    if (shuttingDown) return;
    console.error(`[${label}] exited with code ${code}`);
    shutdown(code ?? 1);
  });
  child.on('error', (err) => {
    if (shuttingDown) return;
    console.error(`[${label}] failed to start: ${err.message}`);
    shutdown(1);
  });
  return child;
}

function probeTcp(host, port) {
  return new Promise((resolveProbe) => {
    const socket = net.connect({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolveProbe(ok);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(1000, () => done(false));
  });
}

function probeHttp(url) {
  return new Promise((resolveProbe) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolveProbe(res.statusCode !== undefined && res.statusCode < 500);
    });
    req.on('error', () => resolveProbe(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolveProbe(false);
    });
  });
}

async function waitFor(label, check, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (!shuttingDown && Date.now() < deadline) {
    if (await check()) return true;
    await sleep(300);
  }
  if (!shuttingDown) console.error(`[desktop] timed out waiting for ${label}`);
  return false;
}

function electronBinaryPath() {
  const electronDir = resolve(root, 'node_modules/electron');
  const pathFile = resolve(electronDir, 'path.txt');
  if (existsSync(pathFile)) {
    const rel = readFileSync(pathFile, 'utf8').trim();
    if (rel) {
      const candidate = resolve(electronDir, 'dist', rel);
      if (existsSync(candidate)) return candidate;
    }
  }
  const fallbacks = [
    resolve(electronDir, 'dist/electron.exe'),
    resolve(electronDir, 'dist/electron'),
    resolve(electronDir, 'dist/Electron.app/Contents/MacOS/Electron'),
  ];
  return fallbacks.find((candidate) => existsSync(candidate)) ?? null;
}

function resolveDesktopLaunch() {
  const desktopScript = resolve(root, 'scripts/desktop.mjs');
  if (existsSync(desktopScript)) {
    // Servers are already managed here, so launch the shell without --dev
    // (--dev delegates back to scripts/dev.mjs, which would recurse into this launcher).
    return { command: process.execPath, args: [desktopScript], description: 'scripts/desktop.mjs (FRONTEND_URL)' };
  }
  const electron = electronBinaryPath();
  if (electron) {
    let mainEntry = null;
    try {
      const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
      if (typeof pkg.main === 'string' && pkg.main) mainEntry = resolve(root, pkg.main);
    } catch {
      mainEntry = null;
    }
    if (mainEntry && existsSync(mainEntry)) {
      return { command: electron, args: [mainEntry], description: `electron ${mainEntry.slice(root.length + 1).replace(/\\/g, '/')}` };
    }
  }
  return null;
}

function launchElectron() {
  const launch = resolveDesktopLaunch();
  if (!launch) {
    console.warn(
      [
        '[desktop] Electron shell is not available.',
        '[desktop] Expected scripts/desktop.mjs (node scripts/desktop.mjs with FRONTEND_URL) or an installed electron dependency with a main entry.',
        '[desktop] Install the desktop dependencies (npm install) and ensure scripts/desktop.mjs exists.',
        `[desktop] Frontend (${FRONTEND_URL}) and backend (http://localhost:${BACKEND_PORT}) stay running; press Ctrl+C to stop.`,
      ].join('\n'),
    );
    return null;
  }
  console.log(`[desktop] launching ${launch.description} with FRONTEND_URL=${FRONTEND_URL}`);
  const child = spawn(launch.command, launch.args, {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FRONTEND_URL, ELECTRON_DISABLE_SECURITY_WARNINGS: process.env.ELECTRON_DISABLE_SECURITY_WARNINGS ?? '1' },
  });
  children.push(child);
  forwardWithPrefix(child, '[electron] ');
  child.on('error', (err) => {
    if (shuttingDown) return;
    console.error(
      `[desktop] failed to launch Electron (${err.message}). Frontend (${FRONTEND_URL}) and backend stay running; press Ctrl+C to stop.`,
    );
  });
  child.on('exit', (code) => {
    if (shuttingDown) return;
    console.log(`[electron] exited with code ${code}`);
    shutdown(code ?? 0);
  });
  return child;
}

if (runBackend) {
  const backendUp =
    !skipWait && ((await probeTcp('127.0.0.1', BACKEND_PORT)) || (await probeTcp('localhost', BACKEND_PORT)));
  if (backendUp) console.log(`[desktop] reusing backend already listening on ${BACKEND_PORT}`);
  else spawnNpm('backend', 'dev:backend');
}

const frontendUp = !skipWait && (await probeHttp(FRONTEND_URL));
if (frontendUp) console.log(`[desktop] reusing frontend already running at ${FRONTEND_URL}`);
else spawnNpm('frontend', 'dev:frontend');

const ready = await (async () => {
  if (skipWait) return true;
  const waits = [];
  if (runBackend) {
    waits.push(waitFor(`backend on ${BACKEND_PORT}`, async () => (await probeTcp('127.0.0.1', BACKEND_PORT)) || probeTcp('localhost', BACKEND_PORT)));
  }
  waits.push(waitFor(`frontend on ${FRONTEND_PORT}`, () => probeHttp(FRONTEND_URL)));
  const results = await Promise.all(waits);
  return results.every(Boolean);
})();

if (shuttingDown) process.exit(0);
if (!ready) {
  console.warn('[desktop] servers did not become ready in time; keeping them running. Press Ctrl+C to stop.');
  // Electron is not started when Vite is unreachable; keep the servers alive.
} else {
  launchElectron();
  console.log(`[desktop] backend http://localhost:${BACKEND_PORT} | frontend ${FRONTEND_URL}`);
}
