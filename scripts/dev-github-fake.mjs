#!/usr/bin/env node
// In-memory fake of the GitHub OAuth endpoints for offline verification of the app sign-in chain:
// GET /login/oauth/authorize (validates client_id/redirect_uri/state, 302 back with code+state),
// POST /login/oauth/access_token (code exchange and device_code polls, one-time codes),
// POST /login/device/code plus /login/device/approve (device flow), GET /user and GET /user/emails
// (Bearer auth). Test-only client credentials; never configure real secrets here.
import http from 'node:http';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const DEFAULT_GITHUB_FAKE_PORT = 4680;
export const FAKE_GITHUB_CLIENT_ID = 'test-client';
export const FAKE_GITHUB_CLIENT_SECRET = 'test-secret';
export const FAKE_GITHUB_SCOPE = 'repo read:user user:email read:org notifications';
export const FAKE_GITHUB_CODE_TTL_MS = 10 * 60 * 1000;
export const FAKE_GITHUB_DEVICE_TTL_MS = 15 * 60 * 1000;
export const FAKE_GITHUB_DEVICE_POLL_INTERVAL_SECONDS = 1;

const USAGE = `Usage: node scripts/dev-github-fake.mjs [options]

Starts a local HTTP server that emulates GitHub's OAuth and user endpoints:

  GET  /login/oauth/authorize?client_id=&redirect_uri=&state=&scope=
                                           302 -> redirect_uri?code=<one-time>&state=<state>
  POST /login/oauth/access_token           code exchange (form-urlencoded)
                                           -> { access_token, token_type: "bearer", scope }
  POST /login/oauth/access_token           device_code poll
                                           -> { access_token, ... } or { error: "authorization_pending" }
  POST /login/device/code                  -> { device_code, user_code, verification_uri, expires_in, interval }
  GET  /login/device?user_code=<code>      device verification page
  POST /login/device/approve               user_code=<code> [&deny=1] approves or denies a device request
  GET  /user           (Bearer)            -> GitHub user JSON
  GET  /user/emails    (Bearer)            -> email records with primary/verified flags
  GET  /                                   service description and baseUrl
  GET  /__state                            in-memory counters for debugging

Options:
  --port <n>             Port to listen on (default 4680, 0 = random; env GITHUB_FAKE_PORT)
  --host <addr>          Bind address (default 127.0.0.1; env GITHUB_FAKE_HOST)
  --client-id <id>       OAuth client id (default ${FAKE_GITHUB_CLIENT_ID}; env GITHUB_FAKE_CLIENT_ID)
  --client-secret <s>    OAuth client secret (default ${FAKE_GITHUB_CLIENT_SECRET}; env GITHUB_FAKE_CLIENT_SECRET)
  --quiet                Do not print per-request lines
  --help, -h             Show this help
`;

export const FAKE_GITHUB_USER = {
  id: 583231,
  login: 'octocat',
  name: 'The Octocat',
  email: null,
  avatar_url: 'https://avatars.githubusercontent.com/u/583231?v=4',
  html_url: 'https://github.com/octocat',
  type: 'User',
  site_admin: false,
  company: '@github',
  blog: 'https://github.blog',
  location: 'San Francisco',
  bio: 'Fake GitHub account served by dev-github-fake',
  public_repos: 8,
  followers: 100,
  following: 9,
  created_at: '2011-01-25T18:44:36Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

export const FAKE_GITHUB_EMAILS = [
  { email: 'octocat@github.test', primary: true, verified: true, visibility: 'public' },
  { email: 'octocat+alt@github.test', primary: false, verified: true, visibility: 'private' },
];

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function randomHex(bytes) {
  return randomBytes(bytes).toString('hex');
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readFormOrJson(req) {
  const text = await readBody(req);
  const trimmed = text.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(trimmed).entries());
}

function sendJson(res, status, body, extraHeaders = {}) {
  if (res.writableEnded) return;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function sendHtml(res, status, html) {
  if (res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(html);
}

function redirect(res, location) {
  if (res.writableEnded) return;
  res.writeHead(302, { location, 'cache-control': 'no-store' });
  res.end();
}

function bearerToken(req) {
  const header = req.headers.authorization ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : '';
}

function validRedirectUri(value) {
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function withQueryParams(base, params) {
  const target = new URL(base);
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
  return target.toString();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);
}

export function createGithubFakeState(options = {}) {
  const user = { ...FAKE_GITHUB_USER, ...(options.user ?? {}) };
  const emails = options.emails ? clone(options.emails) : clone(FAKE_GITHUB_EMAILS);
  return {
    clientId: typeof options.clientId === 'string' && options.clientId.length > 0 ? options.clientId : FAKE_GITHUB_CLIENT_ID,
    clientSecret: typeof options.clientSecret === 'string' && options.clientSecret.length > 0 ? options.clientSecret : FAKE_GITHUB_CLIENT_SECRET,
    user,
    emails,
    codes: new Map(),
    tokens: new Map(),
    deviceCodes: new Map(),
    requests: [],
    codeTtlMs: options.codeTtlMs ?? FAKE_GITHUB_CODE_TTL_MS,
    deviceTtlMs: options.deviceTtlMs ?? FAKE_GITHUB_DEVICE_TTL_MS,
    devicePollIntervalSeconds: options.devicePollIntervalSeconds ?? FAKE_GITHUB_DEVICE_POLL_INTERVAL_SECONDS,
    baseUrl: options.baseUrl ?? 'http://127.0.0.1:4680',
  };
}

function recordRequest(state, req, url) {
  state.requests.push({ method: req.method, path: url.pathname, query: url.search, at: Date.now() });
  if (state.requests.length > 200) state.requests.splice(0, state.requests.length - 200);
}

function issueToken(state, scope) {
  const token = `gho_fake_${randomHex(18)}`;
  state.tokens.set(token, { userId: state.user.id, login: state.user.login, scope, createdAt: Date.now() });
  return token;
}

function requireUser(state, req, res) {
  const token = bearerToken(req);
  const session = token ? state.tokens.get(token) : undefined;
  if (!session) {
    sendJson(
      res,
      401,
      { message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest' },
      { 'www-authenticate': 'Bearer realm="GitHub", error="bad_credentials"' },
    );
    return null;
  }
  return session;
}

function expireDevices(state, now) {
  for (const [deviceCode, flow] of state.deviceCodes) {
    if (flow.status === 'pending' && flow.expiresAt <= now) flow.status = 'expired';
    if (flow.status === 'expired' && flow.expiresAt + 60_000 <= now) state.deviceCodes.delete(deviceCode);
  }
}

function createGithubFakeHandler(state, options = {}) {
  const log = (line) => {
    if (!options.quiet) console.log(line);
  };

  return async function handleGithubFakeRequest(req, res) {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    recordRequest(state, req, url);
    log(`[github-fake] ${req.method} ${url.pathname}${url.search}`);

    try {
      if (req.method === 'GET' && url.pathname === '/') {
        sendJson(res, 200, {
          service: 'dev-github-fake',
          baseUrl: state.baseUrl,
          clientId: state.clientId,
          endpoints: [
            '/login/oauth/authorize',
            '/login/oauth/access_token',
            '/login/device/code',
            '/login/device',
            '/login/device/approve',
            '/user',
            '/user/emails',
          ],
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/__state') {
        sendJson(res, 200, {
          baseUrl: state.baseUrl,
          codes: [...state.codes.values()].map((entry) => ({ used: entry.used, expiresAt: entry.expiresAt })),
          tokens: [...state.tokens.values()].map((entry) => ({ login: entry.login, scope: entry.scope })),
          deviceCodes: [...state.deviceCodes.values()].map((entry) => ({ status: entry.status, userCode: entry.userCode })),
          requests: state.requests.slice(-20),
        });
        return;
      }

      if (url.pathname === '/login/oauth/authorize') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'method_not_allowed', error_description: 'Use GET for the authorization endpoint.' });
          return;
        }
        const clientId = url.searchParams.get('client_id') ?? '';
        if (clientId !== state.clientId) {
          sendJson(res, 400, { error: 'invalid_client', error_description: 'Client ID not found.' });
          return;
        }
        const redirectUri = url.searchParams.get('redirect_uri') ?? '';
        if (!validRedirectUri(redirectUri)) {
          sendJson(res, 400, { error: 'invalid_redirect_uri', error_description: 'redirect_uri must be an absolute http(s) URL.' });
          return;
        }
        const stateParam = url.searchParams.get('state') ?? '';
        if (stateParam.trim().length === 0) {
          sendJson(res, 400, { error: 'invalid_state', error_description: 'state is required for the OAuth authorization request.' });
          return;
        }
        const denied = url.searchParams.get('error') === 'access_denied' || url.searchParams.get('deny') === '1';
        if (denied) {
          redirect(res, withQueryParams(redirectUri, { error: 'access_denied', error_description: 'The user denied access to the application.', state: stateParam }));
          return;
        }
        const scope = (url.searchParams.get('scope') ?? '').trim() || FAKE_GITHUB_SCOPE;
        const code = `gho_code_${randomHex(14)}`;
        state.codes.set(code, {
          code,
          clientId,
          redirectUri,
          state: stateParam,
          scope,
          userId: state.user.id,
          createdAt: Date.now(),
          expiresAt: Date.now() + state.codeTtlMs,
          used: false,
        });
        redirect(res, withQueryParams(redirectUri, { code, state: stateParam }));
        return;
      }

      if (url.pathname === '/login/oauth/access_token') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method_not_allowed', error_description: 'Use POST for the token endpoint.' });
          return;
        }
        const body = await readFormOrJson(req);
        const grantType = typeof body.grant_type === 'string' ? body.grant_type : '';
        const deviceCodeValue = typeof body.device_code === 'string' ? body.device_code.trim() : '';
        if (deviceCodeValue || grantType === 'urn:ietf:params:oauth:grant-type:device_code') {
          if (body.client_id !== state.clientId) {
            sendJson(res, 401, { error: 'invalid_client', error_description: 'The client_id is incorrect.' });
            return;
          }
          const now = Date.now();
          expireDevices(state, now);
          const flow = state.deviceCodes.get(deviceCodeValue);
          if (!flow) {
            sendJson(res, 200, { error: 'expired_token', error_description: 'The device code is invalid or has expired.' });
            return;
          }
          if (flow.status === 'pending' && flow.expiresAt <= now) flow.status = 'expired';
          if (flow.status === 'expired') {
            sendJson(res, 200, { error: 'expired_token', error_description: 'The device code has expired.' });
            return;
          }
          if (flow.status === 'pending') {
            sendJson(res, 200, { error: 'authorization_pending', error_description: 'The authorization request is still pending.' });
            return;
          }
          if (flow.status === 'denied') {
            sendJson(res, 200, { error: 'access_denied', error_description: 'The user denied access to the application.' });
            return;
          }
          if (!flow.token) flow.token = issueToken(state, flow.scope);
          sendJson(res, 200, { access_token: flow.token, token_type: 'bearer', scope: flow.scope });
          return;
        }

        const clientId = typeof body.client_id === 'string' ? body.client_id : '';
        const clientSecret = typeof body.client_secret === 'string' ? body.client_secret : '';
        if (clientId !== state.clientId || clientSecret !== state.clientSecret) {
          sendJson(res, 401, {
            error: 'incorrect_client_credentials',
            error_description: 'The client_id and/or client_secret passed are incorrect.',
          });
          return;
        }
        const codeValue = typeof body.code === 'string' ? body.code.trim() : '';
        const record = codeValue ? state.codes.get(codeValue) : undefined;
        const now = Date.now();
        if (!record || record.used || record.expiresAt <= now) {
          sendJson(res, 200, { error: 'bad_verification_code', error_description: 'The code passed is incorrect or expired.' });
          return;
        }
        if (typeof body.redirect_uri === 'string' && body.redirect_uri.length > 0 && body.redirect_uri !== record.redirectUri) {
          sendJson(res, 200, {
            error: 'redirect_uri_mismatch',
            error_description: 'The redirect_uri MUST match the registered callback URL for this application.',
          });
          return;
        }
        record.used = true;
        const token = issueToken(state, record.scope);
        sendJson(res, 200, { access_token: token, token_type: 'bearer', scope: record.scope });
        return;
      }

      if (url.pathname === '/login/device/code') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method_not_allowed', error_description: 'Use POST to start a device authorization.' });
          return;
        }
        const body = await readFormOrJson(req);
        if (body.client_id !== state.clientId) {
          sendJson(res, 400, { error: 'invalid_client', error_description: 'Client ID not found.' });
          return;
        }
        const scope = typeof body.scope === 'string' && body.scope.trim().length > 0 ? body.scope.trim() : FAKE_GITHUB_SCOPE;
        const deviceCode = `dev_${randomHex(16)}`;
        const userCode = `${randomHex(2).toUpperCase()}-${randomHex(2).toUpperCase()}`;
        state.deviceCodes.set(deviceCode, {
          deviceCode,
          userCode,
          scope,
          status: 'pending',
          token: null,
          createdAt: Date.now(),
          expiresAt: Date.now() + state.deviceTtlMs,
        });
        sendJson(res, 200, {
          device_code: deviceCode,
          user_code: userCode,
          verification_uri: `${state.baseUrl}/login/device`,
          expires_in: Math.max(1, Math.ceil(state.deviceTtlMs / 1000)),
          interval: state.devicePollIntervalSeconds,
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/login/device') {
        const userCode = url.searchParams.get('user_code') ?? '';
        sendHtml(
          res,
          200,
          `<!doctype html><html><head><meta charset="utf-8"><title>Device verification</title></head><body style="font-family:system-ui,sans-serif;padding:40px"><h1>Device verification</h1><p>Enter the code shown in your app: <strong>${escapeHtml(userCode || '----')}</strong></p></body></html>`,
        );
        return;
      }

      if (url.pathname === '/login/device/approve') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method_not_allowed', error_description: 'Use POST to approve a device authorization.' });
          return;
        }
        const body = await readFormOrJson(req);
        const userCode = typeof body.user_code === 'string' ? body.user_code.trim().toUpperCase() : '';
        const deviceCode = typeof body.device_code === 'string' ? body.device_code.trim() : '';
        const now = Date.now();
        expireDevices(state, now);
        const flow = [...state.deviceCodes.values()].find((entry) =>
          deviceCode ? entry.deviceCode === deviceCode : entry.userCode === userCode,
        );
        if (!flow) {
          sendJson(res, 404, { error: 'invalid_user_code', error_description: 'The user code is unknown.' });
          return;
        }
        if (flow.status === 'expired' || flow.expiresAt <= now) {
          sendJson(res, 410, { error: 'expired_token', error_description: 'The device code has expired.' });
          return;
        }
        const deny = body.deny === true || body.deny === '1' || body.action === 'deny';
        flow.status = deny ? 'denied' : 'approved';
        if (!deny && !flow.token) flow.token = issueToken(state, flow.scope);
        sendJson(res, 200, { status: flow.status, user_code: flow.userCode, device_code: flow.deviceCode });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/user') {
        if (!requireUser(state, req, res)) return;
        sendJson(res, 200, { ...state.user });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/user/emails') {
        if (!requireUser(state, req, res)) return;
        sendJson(res, 200, clone(state.emails));
        return;
      }

      sendJson(res, 404, { message: 'Not Found', documentation_url: 'https://docs.github.com/rest' });
    } catch (err) {
      if (!res.headersSent) sendJson(res, 500, { error: 'internal_error', error_description: err instanceof Error ? err.message : String(err) });
      else res.end();
    }
  };
}

export async function createGithubFakeServer(options = {}) {
  const state = options.state ?? createGithubFakeState(options);
  const host = options.host ?? '127.0.0.1';
  const handler = createGithubFakeHandler(state, options);
  const server = http.createServer((req, res) => {
    handler(req, res).catch((err) => {
      if (!res.headersSent) sendJson(res, 500, { error: 'internal_error', error_description: err instanceof Error ? err.message : String(err) });
      else res.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, host, resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port ?? 0;
  state.baseUrl = `http://${host}:${port}`;
  return {
    server,
    port,
    url: state.baseUrl,
    baseUrl: state.baseUrl,
    state,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

export function parseCliArgs(argv) {
  const options = {
    port: process.env.GITHUB_FAKE_PORT !== undefined && process.env.GITHUB_FAKE_PORT !== '' ? Number(process.env.GITHUB_FAKE_PORT) : DEFAULT_GITHUB_FAKE_PORT,
    host: process.env.GITHUB_FAKE_HOST || '127.0.0.1',
    clientId: process.env.GITHUB_FAKE_CLIENT_ID || FAKE_GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_FAKE_CLIENT_SECRET || FAKE_GITHUB_CLIENT_SECRET,
    quiet: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--quiet') options.quiet = true;
    else if (arg === '--port' || arg === '-p') {
      options.port = Number(argv[index + 1]);
      index += 1;
    } else if (arg.startsWith('--port=')) options.port = Number(arg.slice('--port='.length));
    else if (arg === '--host') {
      options.host = argv[index + 1] ?? '';
      index += 1;
    } else if (arg.startsWith('--host=')) options.host = arg.slice('--host='.length);
    else if (arg === '--client-id') {
      options.clientId = argv[index + 1] ?? '';
      index += 1;
    } else if (arg.startsWith('--client-id=')) options.clientId = arg.slice('--client-id='.length);
    else if (arg === '--client-secret') {
      options.clientSecret = argv[index + 1] ?? '';
      index += 1;
    } else if (arg.startsWith('--client-secret=')) options.clientSecret = arg.slice('--client-secret='.length);
    else throw new Error(`Unknown option: ${arg}`);
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) throw new Error('Invalid --port');
  if (!options.host) throw new Error('Invalid --host');
  if (!options.clientId) throw new Error('Invalid --client-id');
  if (!options.clientSecret) throw new Error('Invalid --client-secret');
  return options;
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(USAGE);
    return;
  }
  const fake = await createGithubFakeServer(options);
  console.log(`[github-fake] GitHub OAuth fake baseUrl  ${fake.baseUrl}`);
  console.log(`[github-fake]   client_id: ${options.clientId}`);
  console.log(`[github-fake]   env: GITHUB_WEB_BASE_URL=${fake.baseUrl} GITHUB_API_BASE_URL=${fake.baseUrl}`);
  console.log('[github-fake] Press Ctrl+C to stop');
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await fake.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
