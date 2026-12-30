#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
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

Start the Copilot rebuild as an Electron desktop app (default runtime).

Options:
  --dev            Delegate to scripts/dev.mjs (desktop dev mode: dev.mjs -> dev-desktop.mjs -> desktop.mjs)
  --web            Explicit web mode instead of Electron (delegates to scripts/dev.mjs --web;
                   with --dev it runs the Vite dev server, otherwise it builds + previews frontend/dist)
  --no-build       Skip the automatic desktop build check for frontend/dist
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
const web = flags.has('--web');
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

function frontendBuildStaleReason() {
  const distIndex = resolve(root, 'frontend', 'dist', 'index.html');
  if (!existsSync(distIndex)) return 'frontend/dist/index.html is missing';
  const distMtime = statSync(distIndex).mtimeMs;
  const sourceDirs = [
    resolve(root, 'frontend', 'src'),
    resolve(root, 'frontend', 'public'),
    resolve(root, 'shared', 'src'),
  ];
  const sourceFiles = [
    resolve(root, 'frontend', 'index.html'),
    resolve(root, 'frontend', 'vite.config.ts'),
    resolve(root, 'frontend', 'package.json'),
    resolve(root, 'shared', 'package.json'),
    resolve(root, 'package.json'),
  ];
  let newest = { mtime: 0, file: null };
  const consider = (file) => {
    try {
      const mtime = statSync(file).mtimeMs;
      if (mtime > newest.mtime) newest = { mtime, file };
    } catch {
      // Optional files may be absent.
    }
  };
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) consider(full);
    }
  };
  for (const dir of sourceDirs) walk(dir);
  for (const file of sourceFiles) consider(file);
  if (newest.file && newest.mtime > distMtime) {
    return `${newest.file.slice(root.length + 1).replace(/\\/g, '/')} is newer than frontend/dist/index.html`;
  }
  return null;
}

async function main() {
  const env = { ...process.env };

  if (dev || web) {
    if (!web) {
      const electronPath = loadElectronPath();
      if (!electronPath) {
        console.error('[desktop] Electron is not installed (package "electron" was not found in node_modules).');
        console.error('[desktop] Install it once with:');
        console.error('  npm install --save-dev electron');
        console.error('[desktop] Then run: npm run desktop');
        process.exit(1);
      }
    }
    const devArgs = [resolve(root, 'scripts', 'dev.mjs')];
    if (web) devArgs.push('--web');
    if (!dev) devArgs.push('--preview');
    const label = web
      ? dev
        ? 'scripts/dev.mjs --web (web dev server mode)'
        : 'scripts/dev.mjs --web --preview (web preview mode)'
      : 'scripts/dev.mjs (desktop dev mode)';
    console.log(`[desktop] delegating to ${label}`);
    devChild = spawn(process.execPath, devArgs, {
      cwd: root,
      stdio: 'inherit',
      env,
    });
    devChild.once('error', (error) => {
      console.error(`[desktop] failed to start scripts/dev.mjs: ${error.message}`);
      shutdown(1);
    });
    devChild.once('exit', (code, signal) => {
      if (shuttingDown) return;
      if (signal) {
        shutdown(0);
        return;
      }
      if (code !== 0) console.error(`[desktop] dev launcher exited with code ${code ?? 'null'}`);
      shutdown(code ?? 1);
    });
    return;
  }

  const electronPath = loadElectronPath();
  if (!electronPath) {
    console.error('[desktop] Electron is not installed (package "electron" was not found in node_modules).');
    console.error('[desktop] Install it once with:');
    console.error('  npm install --save-dev electron');
    console.error('[desktop] Then run: npm run desktop');
    process.exit(1);
  }

  if (!env.FRONTEND_URL && !env.COPILOT_DESKTOP_FRONTEND_URL) {
    const indexHtml = resolve(root, 'frontend', 'dist', 'index.html');
    const staleReason = frontendBuildStaleReason();
    if (!skipBuild && staleReason) {
      console.log(`[desktop] ${staleReason}; building the frontend (npm run build)...`);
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
