#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flags = new Set(args);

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

const USAGE = `Usage: node scripts/dev.mjs [options]

Default (no mode flag): desktop development mode — starts backend (7801) and
Vite (5173), waits until ready, then launches the Electron shell via
scripts/dev-desktop.mjs.

Options:
  --desktop           Explicitly select desktop development mode (same as default)
  --web               Web-only development mode: backend (7801) + Vite (5173); never launches Electron
  --preview           Web production preview mode: backend (7801) + built frontend (vite preview 4173);
                      implies --web; never launches Electron
  --frontend-only     Web mode: start Vite/preview only (implies --web)
  --backend-only      Web mode: start backend only (implies --web)
  --help, -h          Show this help

Desktop is the default for every launch; web mode only runs when --web/--preview is passed
explicitly or via the dev:web / start:web npm scripts.
`;

if (flags.has('--help') || flags.has('-h')) {
  process.stdout.write(USAGE);
  process.exit(0);
}

const webFlags = ['--frontend-only', '--backend-only'];
const hasWebFlag = webFlags.some((flag) => flags.has(flag));
const preview = flags.has('--preview');
const mode = flags.has('--web') || preview || hasWebFlag ? 'web' : 'desktop';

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
  const previewPort = Number(process.env.FRONTEND_PORT || 4173);

  if (preview && runFrontend) {
    const distIndex = resolve(root, 'frontend', 'dist', 'index.html');
    const staleReason = frontendBuildStaleReason();
    if (staleReason) {
      console.log(`[dev] ${staleReason}; building the frontend (npm run build)...`);
      const build = spawnSync(npmCommand, ['run', 'build'], {
        cwd: root,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        env: process.env,
      });
      if (build.status !== 0) {
        console.error('[dev] web preview build failed');
        process.exit(build.status ?? 1);
      }
    }
    if (!existsSync(distIndex)) {
      console.error('[dev] frontend/dist/index.html is missing after build');
      process.exit(1);
    }
  }

  const targets = [];
  if (runBackend) {
    targets.push({ label: 'backend', script: preview ? 'start:backend' : 'dev:backend' });
  }
  if (runFrontend) {
    targets.push({
      label: 'frontend',
      script: preview ? 'preview -w frontend' : 'dev:frontend',
      argv: preview ? ['run', 'preview', '-w', 'frontend', '--', '--port', String(previewPort), '--strictPort'] : ['run', 'dev:frontend'],
    });
  }

  if (targets.length === 0) {
    console.error('[dev] no target selected');
    process.exit(1);
  }

  if (preview) {
    console.log(`[dev] web preview mode: starting backend (7801) and built frontend (${previewPort})`);
    console.log(`[dev] open http://localhost:${previewPort} in a browser only if you explicitly need web access`);
  } else {
    console.log('[dev] web mode: starting backend (7801) and Vite (5173)');
  }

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

  for (const { label, script, argv } of targets) {
    const npmArgs = argv ?? ['run', script];
    const child = spawn(npmCommand, npmArgs, {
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
