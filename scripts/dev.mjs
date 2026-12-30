#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flags = new Set(args);

const USAGE = `Usage: node scripts/dev.mjs [options]

Default (no mode flag): desktop development mode — starts backend (7801) and
Vite (5173), waits until ready, then launches the Electron shell via
scripts/dev-desktop.mjs.

Options:
  --desktop           Explicitly select desktop development mode (same as default)
  --web               Web-only development mode: backend (7801) + Vite (5173) in the browser
  --frontend-only     Web mode: start Vite only (implies --web)
  --backend-only      Web mode: start backend only (implies --web)
  --help, -h          Show this help
`;

if (flags.has('--help') || flags.has('-h')) {
  process.stdout.write(USAGE);
  process.exit(0);
}

const webFlags = ['--frontend-only', '--backend-only'];
const hasWebFlag = webFlags.some((flag) => flags.has(flag));
const mode = flags.has('--web') || hasWebFlag ? 'web' : 'desktop';

if (mode === 'desktop') {
  const launcher = resolve(root, 'scripts/dev-desktop.mjs');
  console.log('[dev] desktop mode: starting backend, Vite and Electron (use --web for browser-only mode)');
  const child = spawn(process.execPath, [launcher], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  const forward = (signal) => () => {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  };
  process.on('SIGINT', forward('SIGINT'));
  process.on('SIGTERM', forward('SIGTERM'));
  child.on('exit', (code, signal) => {
    if (signal) process.exit(0);
    process.exit(code ?? 1);
  });
  child.on('error', (err) => {
    console.error(`[dev] failed to start desktop launcher: ${err.message}`);
    process.exit(1);
  });
} else {
  const runBackend = !flags.has('--frontend-only');
  const runFrontend = !flags.has('--backend-only');
  const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  const targets = [];
  if (runBackend) targets.push({ label: 'backend', script: 'dev:backend' });
  if (runFrontend) targets.push({ label: 'frontend', script: 'dev:frontend' });

  if (targets.length === 0) {
    console.error('[dev] no target selected');
    process.exit(1);
  }

  console.log('[dev] web mode: starting backend (7801) and Vite (5173)');

  let shuttingDown = false;
  const children = [];

  function shutdown(code) {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const child of children) {
      if (child.exitCode === null) child.kill('SIGTERM');
    }
    setTimeout(() => process.exit(code), 300);
  }

  for (const { label, script } of targets) {
    const child = spawn(npmCommand, ['run', script], {
      cwd: root,
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(child);
    const prefix = `[${label}] `;
    const forward = (source, target) => {
      source.on('data', (chunk) => {
        for (const line of chunk.toString().split(/\r?\n/)) {
          if (line.trim()) target.write(`${prefix}${line}\n`);
        }
      });
    };
    forward(child.stdout, process.stdout);
    forward(child.stderr, process.stderr);
    child.on('exit', (code) => {
      if (shuttingDown) return;
      console.error(`${prefix}exited with code ${code}`);
      shutdown(code ?? 1);
    });
  }

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
}
