#!/usr/bin/env node
// Smoke test for the login gate served by the Vite dev server:
// /sign-in must render the SPA shell, and the client entry graph must reference /sign-in
// (plus RequireAuth once the gate module is present).
// Usage: node scripts/smoke-login-gate.mjs [--base-url http://127.0.0.1:5173] [--port 5181] [--timeout 30000]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const frontendDir = path.join(root, 'frontend');
const viteCli = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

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
      console.log('Usage: node scripts/smoke-login-gate.mjs [--base-url <url>] [--port <n>] [--timeout <ms>]');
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
  const ready = waitForHttp(`http://127.0.0.1:${port}/sign-in`, timeoutMs);
  try {
    await Promise.race([ready, exitPromise]);
  } catch (err) {
    await stopChild(child);
    throw new Error(`${err instanceof Error ? err.message : String(err)}${output ? `\n${output.slice(-2000)}` : ''}`);
  }
  return { child, baseUrl: `http://127.0.0.1:${port}` };
}

async function fetchText(url) {
  const res = await fetch(url, { redirect: 'manual' });
  const text = await res.text();
  return { status: res.status, contentType: res.headers.get('content-type') ?? '', text };
}

function findScriptSrc(html) {
  const match = html.match(/<script[^>]+type=["']module["'][^>]+src=["']([^"']+)["']/i) ?? html.match(/<script[^>]+src=["']([^"']+)["'][^>]*>/i);
  return match ? match[1] : null;
}

function runtimeMarker(html) {
  return RUNTIME_ERROR_MARKERS.find((marker) => html.includes(marker)) ?? null;
}

async function checkLoginGate(baseUrl) {
  const results = [];
  const record = (name, ok, detail) => results.push({ name, ok, detail });

  const signIn = await fetchText(`${baseUrl}/sign-in`);
  const signInMarker = runtimeMarker(signIn.text);
  if (signIn.status !== 200) record('/sign-in returns 200', false, `got ${signIn.status}`);
  else if (!signIn.contentType.includes('text/html')) record('/sign-in returns 200', false, `content-type ${signIn.contentType || 'none'}`);
  else if (signInMarker) record('/sign-in returns 200', false, `error marker "${signInMarker}"`);
  else record('/sign-in returns 200', true, `200 ${signIn.text.length} bytes`);

  const home = await fetchText(`${baseUrl}/`);
  const homeMarker = runtimeMarker(home.text);
  record(
    '/ serves the SPA shell',
    home.status === 200 && home.contentType.includes('text/html') && !homeMarker,
    home.status === 200 && !homeMarker ? `200 ${home.text.length} bytes` : `status ${home.status}${homeMarker ? `, marker "${homeMarker}"` : ''}`,
  );

  const entrySrc = findScriptSrc(signIn.text) ?? findScriptSrc(home.text);
  if (!entrySrc) {
    record('SPA entry script is referenced', false, 'no <script src> in served HTML');
    return results;
  }
  record('SPA entry script is referenced', true, entrySrc);

  const entryUrl = new URL(entrySrc, `${baseUrl}/`).toString();
  const entry = await fetchText(entryUrl);
  record('entry module is served', entry.status === 200, `status ${entry.status}`);

  const pathsUrl = new URL('/src/router/paths.ts', `${baseUrl}/`).toString();
  const paths = await fetchText(pathsUrl);
  const pathsHasSignIn = paths.status === 200 && /['"]\/sign-in['"]/.test(paths.text);
  record('client graph declares /sign-in', pathsHasSignIn, pathsHasSignIn ? 'paths.ts contains /sign-in' : `status ${paths.status}`);

  const routesUrl = new URL('/src/router/routes.tsx', `${baseUrl}/`).toString();
  const routes = await fetchText(routesUrl);
  if (routes.status !== 200) {
    record('routes module is served', false, `status ${routes.status}`);
  } else {
    const routesHasSignIn = routes.text.includes('PATHS.signIn') || routes.text.includes('/sign-in');
    record('routes module wires /sign-in', routesHasSignIn, routesHasSignIn ? 'routes.tsx references signIn' : 'signIn not found');
    const gateModule = path.join(root, 'frontend', 'src', 'router', 'RequireAuth.tsx');
    const gateSource = fs.existsSync(gateModule) ? fs.readFileSync(gateModule, 'utf8') : null;
    if (gateSource) {
      record('routes module uses RequireAuth gate', routes.text.includes('RequireAuth'), routes.text.includes('RequireAuth') ? 'RequireAuth found' : 'RequireAuth missing from routes');
    }
  }

  const entryHasSecrets = /Ov23li|a17d1b4f/i.test(signIn.text) || /Ov23li|a17d1b4f/i.test(entry.text) || /Ov23li|a17d1b4f/i.test(paths.text);
  record('served login modules contain no hardcoded OAuth client id', !entryHasSecrets, entryHasSecrets ? 'client id literal detected' : 'clean');

  const clientSecretPattern = /Ov23li[A-Za-z0-9]+|a17d1b4f[0-9a-f]*/i;
  const secretHits = collectSourceFiles(frontendDir).concat(collectSourceFiles(path.join(root, 'shared', 'src'))).filter((file) => {
    const ext = path.extname(file);
    if (!['.ts', '.tsx', '.js', '.jsx', '.json'].includes(ext)) return false;
    return clientSecretPattern.test(fs.readFileSync(file, 'utf8'));
  });
  record(
    'frontend and shared sources contain no hardcoded OAuth client id/secret',
    secretHits.length === 0,
    secretHits.length === 0 ? 'clean' : `found in ${secretHits.map((file) => path.relative(root, file)).join(', ')}`,
  );

  const oauthConfigPath = path.join(root, 'backend', 'src', 'github', 'oauthConfig.ts');
  const oauthConfigSource = fs.existsSync(oauthConfigPath) ? fs.readFileSync(oauthConfigPath, 'utf8') : '';
  const hasBuiltinDefaults =
    /DEFAULT_OAUTH_CLIENT_ID\s*=\s*['"]Ov23li[A-Za-z0-9]+['"]/.test(oauthConfigSource) &&
    /DEFAULT_OAUTH_CLIENT_SECRET\s*=\s*['"]a17d1b4f[0-9a-f]+['"]/.test(oauthConfigSource) &&
    /['"]builtin['"]/.test(oauthConfigSource);
  record(
    'backend embeds built-in default OAuth credentials',
    hasBuiltinDefaults,
    hasBuiltinDefaults ? 'DEFAULT_OAUTH_CLIENT_ID/SECRET present' : 'built-in defaults missing',
  );

  const statusSource = oauthConfigSource.slice(oauthConfigSource.indexOf('export function getGithubOAuthStatus'));
  const statusExposesValues = /\b(?:clientId|clientSecret)\s*:/.test(statusSource);
  record(
    'oauth status response only exposes configured flags and source',
    hasBuiltinDefaults && !statusExposesValues && statusSource.includes('configured:'),
    statusExposesValues ? 'status object exposes credential values' : 'status shape is boolean-only',
  );

  return results;
}

function collectSourceFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      files.push(...collectSourceFiles(absolute));
    } else {
      files.push(absolute);
    }
  }
  return files;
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
    console.error(`smoke-login-gate: could not start dev server: ${err instanceof Error ? err.message : String(err)}`);
    console.error('hint: run "npm install" or start the server yourself and pass --base-url http://127.0.0.1:<port>');
    process.exit(1);
  }

  let results;
  try {
    results = await checkLoginGate(baseUrl);
  } finally {
    await stopChild(child);
  }

  for (const result of results) {
    console.log(`${result.ok ? 'ok' : 'not ok'} - ${result.name} (${result.detail})`);
  }
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log(`${failed.length === 0 ? 'PASSED' : 'FAILED'} ${passed}/${results.length} checks`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
