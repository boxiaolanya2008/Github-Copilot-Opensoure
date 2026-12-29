#!/usr/bin/env node
// Smoke test for the auth/onboarding routes served by the Vite dev server.
// Usage: node scripts/smoke-auth.mjs [--base-url http://127.0.0.1:5173] [--port 5180] [--timeout 30000]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const frontendDir = path.join(root, 'frontend');
const viteCli = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

const AUTH_ROUTES = ['/', '/onboarding', '/sign-in', '/get-started'];
const RUNTIME_ERROR_MARKERS = [
  '<vite-error-overlay',
  'Internal server error',
  'Pre-transform error',
  'Failed to resolve import',
  'ERR_MODULE_NOT_FOUND',
];

function parseArgs(argv) {
  const options = { baseUrl: null, port: null, timeoutMs: 30000 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base-url') options.baseUrl = argv[++i] ?? null;
    else if (arg === '--port') options.port = Number(argv[++i]);
    else if (arg === '--timeout') options.timeoutMs = Number(argv[++i]);
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/smoke-auth.mjs [--base-url <url>] [--port <n>] [--timeout <ms>]');
      process.exit(0);
    } else {
      console.error(`unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return options;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function waitForHttp(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        const res = await fetch(url);
        if (res.ok || res.status < 500) return resolve(res.status);
      } catch {}
      if (Date.now() >= deadline) return reject(new Error(`dev server did not respond at ${url} within ${timeoutMs}ms`));
      setTimeout(attempt, 250);
    };
    void attempt();
  });
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } else {
    child.kill('SIGTERM');
  }
  await new Promise((resolve) => setTimeout(resolve, 300));
}

async function startDevServer(port, timeoutMs) {
  if (!fs.existsSync(viteCli)) {
    throw new Error(`vite CLI not found at ${viteCli}; run npm install first`);
  }
  let output = '';
  const child = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: frontendDir,
    env: { ...process.env, BROWSER: 'none' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    output += chunk.toString();
  });
  const exitPromise = new Promise((_, reject) => {
    child.once('exit', (code) => reject(new Error(`vite exited early with code ${code}\n${output}`)));
  });
  const ready = waitForHttp(`http://127.0.0.1:${port}/`, timeoutMs);
  try {
    await Promise.race([ready, exitPromise]);
  } catch (err) {
    await stopChild(child);
    throw new Error(`${err instanceof Error ? err.message : String(err)}${output ? `\n${output.slice(-2000)}` : ''}`);
  }
  return { child, baseUrl: `http://127.0.0.1:${port}` };
}

async function checkRoutes(baseUrl) {
  const results = [];
  for (const route of AUTH_ROUTES) {
    const url = `${baseUrl}${route}`;
    try {
      const res = await fetch(url, { redirect: 'manual' });
      const html = await res.text();
      const contentType = res.headers.get('content-type') ?? '';
      const marker = RUNTIME_ERROR_MARKERS.find((text) => html.includes(text));
      if (res.status !== 200) {
        results.push({ route, ok: false, detail: `expected 200, got ${res.status}` });
      } else if (!contentType.includes('text/html')) {
        results.push({ route, ok: false, detail: `expected text/html, got ${contentType || 'none'}` });
      } else if (marker) {
        results.push({ route, ok: false, detail: `page HTML contains runtime error marker "${marker}"` });
      } else {
        results.push({ route, ok: true, detail: `200 ${html.length} bytes` });
      }
    } catch (err) {
      results.push({ route, ok: false, detail: err instanceof Error ? err.message : String(err) });
    }
  }
  return results;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  let child = null;
  let baseUrl = options.baseUrl;

  try {
    if (!baseUrl) {
      const port = Number.isFinite(options.port) && options.port > 0 ? options.port : await freePort();
      const started = await startDevServer(port, options.timeoutMs);
      child = started.child;
      baseUrl = started.baseUrl;
      console.log(`dev server listening at ${baseUrl}`);
    } else {
      baseUrl = baseUrl.replace(/\/+$/, '');
    }
  } catch (err) {
    console.error(`smoke-auth: could not start dev server: ${err instanceof Error ? err.message : String(err)}`);
    console.error('hint: run "npm install" or start the server yourself and pass --base-url http://127.0.0.1:<port>');
    process.exit(1);
  }

  let results;
  try {
    results = await checkRoutes(baseUrl);
  } finally {
    await stopChild(child);
  }

  for (const result of results) {
    console.log(`${result.ok ? 'ok' : 'not ok'} - ${result.route} (${result.detail})`);
  }
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log(`${failed.length === 0 ? 'PASSED' : 'FAILED'} ${passed}/${results.length} routes`);
  if (failed.length > 0) {
    console.error('hint: check the dev server output above; /sign-in requires the sign-in route work to be merged');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
