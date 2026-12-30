#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const separatorIndex = argv.indexOf('--');
const optionArgs = separatorIndex === -1 ? argv : argv.slice(0, separatorIndex);
const passthrough = separatorIndex === -1 ? [] : argv.slice(separatorIndex + 1);
const flags = new Set(optionArgs.filter((arg) => arg.startsWith('-')));

const HELP = `Usage: node scripts/desktop.mjs [options] [-- <electron args>]

Start the Copilot rebuild as an Electron desktop app.

Options:
  --dev            Start Vite (scripts/dev.mjs) + backend, then open the window on http://localhost:5173
  --no-build       Skip the automatic "npm run build" when frontend/dist is missing
  --help, -h       Show this help

Environment:
  FRONTEND_URL             Load this URL instead of the built frontend/dist bundle
  COPILOT_DESKTOP_PORT     Backend WebSocket port (default 7801)
  WS_TOKEN                 Backend WebSocket token (default dev-token)
  DB_PATH                  SQLite database path (default backend/data/app.db)
  COPILOT_DESKTOP_NO_BACKEND=1  Do not auto-start the backend (attach to a running one)
`;

if (flags.has('--help') || flags.has('-h')) {
  process.stdout.write(HELP);
  process.exit(0);
}

const dev = flags.has('--dev');
const skipBuild = flags.has('--no-build');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function loadElectronPath() {
  try {
    const require = createRequire(import.meta.url);
    const electronPath = require('electron');
    if (typeof electronPath === 'string' && electronPath.length > 0) return electronPath;
  } catch {
    // electron is not installed in node_modules.
  }
  return null;
}

function runCommand(command, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      ...options,
    });
    child.once('error', rejectPromise);
    child.once('exit', (code, signal) => resolvePromise({ code, signal }));
  });
}

function waitForHttp(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolvePromise) => {
    const attempt = async () => {
      try {
        const response = await fetch(url, { method: 'GET' });
        if (response.ok || response.status < 500) {
          resolvePromise(true);
          return;
        }
      } catch {
        // Vite dev server is not ready yet.
      }
      if (Date.now() >= deadline) {
        resolvePromise(false);
        return;
      }
      setTimeout(attempt, 300);
    };
    attempt();
  });
}

const electronPath = loadElectronPath();
if (!electronPath) {
  console.error('[desktop] Electron is not installed (package "electron" was not found in node_modules).');
  console.error('[desktop] Install it once with:');
  console.error('  npm install --save-dev electron');
  console.error('[desktop] Then run: npm run desktop');
  process.exit(1);
}

let devChild = null;
let electronChild = null;
let shuttingDown = false;

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of [electronChild, devChild]) {
    if (!child || child.exitCode !== null || child.pid === undefined) continue;
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // Best effort teardown.
    }
  }
  setTimeout(() => process.exit(code), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function main() {
  const env = { ...process.env };

  if (dev) {
    const frontendUrl = env.FRONTEND_URL || env.COPILOT_DESKTOP_FRONTEND_URL || 'http://localhost:5173';
    env.FRONTEND_URL = frontendUrl;
    console.log('[desktop] starting Vite + backend via scripts/dev.mjs');
    devChild = spawn(process.execPath, [resolve(root, 'scripts', 'dev.mjs')], {
      cwd: root,
      stdio: 'inherit',
      env,
    });
    devChild.once('exit', (code, signal) => {
      if (!shuttingDown) {
        console.error(`[desktop] dev server exited (code=${code ?? 'null'} signal=${signal ?? 'null'})`);
        shutdown(code ?? 1);
      }
    });
    const ready = await waitForHttp(frontendUrl, 60000);
    if (!ready) {
      console.error(`[desktop] timed out waiting for ${frontendUrl}; is the Vite dev server running?`);
      shutdown(1);
      return;
    }
  } else if (!env.FRONTEND_URL && !env.COPILOT_DESKTOP_FRONTEND_URL) {
    const indexHtml = resolve(root, 'frontend', 'dist', 'index.html');
    if (!existsSync(indexHtml) && !skipBuild) {
      console.log('[desktop] frontend/dist is missing, building the frontend (npm run build)...');
      const result = await runCommand(npmCommand, ['run', 'build']);
      if (result.code !== 0) {
        console.error('[desktop] frontend build failed; run "npm run build" to see the full output.');
        process.exit(result.code ?? 1);
      }
    }
    if (!existsSync(indexHtml)) {
      console.error('[desktop] frontend/dist/index.html is still missing. Run "npm run build" first (or drop --no-build).');
      process.exit(1);
    }
  }

  const electronArgs = ['.', ...passthrough];
  console.log('[desktop] launching Electron window');
  electronChild = spawn(electronPath, electronArgs, {
    cwd: root,
    stdio: 'inherit',
    env,
  });
  electronChild.once('error', (error) => {
    console.error(`[desktop] failed to launch Electron: ${error.message}`);
    shutdown(1);
  });
  electronChild.once('exit', (code, signal) => {
    if (shuttingDown) return;
    if (code === 0) {
      shutdown(0);
      return;
    }
    console.error(`[desktop] Electron exited (code=${code ?? 'null'} signal=${signal ?? 'null'})`);
    shutdown(code ?? 1);
  });
}

main().catch((error) => {
  console.error(`[desktop] ${error instanceof Error ? error.message : String(error)}`);
  shutdown(1);
});
