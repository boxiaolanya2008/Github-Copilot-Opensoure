#!/usr/bin/env node
// End-to-end smoke test for the GitHub OAuth login chain against scripts/dev-github-fake.mjs:
// authorize URL -> redirect to a localhost callback with code+state -> form-urlencoded token exchange
// -> GET /user and /user/emails with the Bearer token -> replayed code is rejected.
// Usage: node scripts/smoke-github-oauth.mjs [--quiet]
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  FAKE_GITHUB_CLIENT_ID,
  FAKE_GITHUB_CLIENT_SECRET,
  FAKE_GITHUB_SCOPE,
  createGithubFakeServer,
} from './dev-github-fake.mjs';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function startCallbackServer(callbackPath = '/oauth/github/callback') {
  let captured = null;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== callbackPath) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    captured = {
      code: url.searchParams.get('code'),
      state: url.searchParams.get('state'),
      error: url.searchParams.get('error'),
    };
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' });
    res.end('<!doctype html><html><body><h1>Signed in</h1></body></html>');
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    redirectUri: `http://127.0.0.1:${port}${callbackPath}`,
    captured: () => captured,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

export async function runGithubOAuthFlow(baseUrl, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const log = options.log ?? (() => {});
  const clientId = options.clientId ?? FAKE_GITHUB_CLIENT_ID;
  const clientSecret = options.clientSecret ?? FAKE_GITHUB_CLIENT_SECRET;
  const steps = [];
  const record = (name, detail = '') => {
    steps.push({ name, detail });
    log(`ok - ${name}${detail ? ` (${detail})` : ''}`);
  };

  const callback = await startCallbackServer();
  try {
    const pendingState = randomUUID();
    const authorizeUrl = new URL('/login/oauth/authorize', baseUrl);
    authorizeUrl.searchParams.set('client_id', clientId);
    authorizeUrl.searchParams.set('redirect_uri', callback.redirectUri);
    authorizeUrl.searchParams.set('state', pendingState);
    authorizeUrl.searchParams.set('scope', FAKE_GITHUB_SCOPE);
    record('authorize url built', authorizeUrl.toString());

    const authorizeRes = await fetchImpl(authorizeUrl, { redirect: 'manual' });
    assert(authorizeRes.status === 302, `authorize expected 302, got ${authorizeRes.status}`);
    const callbackLocation = authorizeRes.headers.get('location');
    assert(callbackLocation, 'authorize response has no Location header');
    const callbackUrl = new URL(callbackLocation);
    assert(callbackUrl.searchParams.get('state') === pendingState, 'authorize redirect state does not match the pending state');
    assert(callbackUrl.searchParams.get('code'), 'authorize redirect is missing code');
    record('authorize redirects to localhost callback with code and state', `${callbackUrl.origin}${callbackUrl.pathname}`);

    const callbackRes = await fetchImpl(callbackLocation, { redirect: 'manual' });
    assert(callbackRes.status === 200, `localhost callback expected 200, got ${callbackRes.status}`);
    const captured = callback.captured();
    assert(captured && captured.code, 'localhost callback did not receive code');
    assert(captured.state === pendingState, 'localhost callback state does not match the pending state');
    assert(!captured.error, `localhost callback received error ${captured.error}`);
    const code = captured.code;
    record('localhost callback received code and verified state', `code=${code.slice(0, 14)}...`);

    const exchangeBody = () =>
      new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: callback.redirectUri }).toString();
    const tokenRes = await fetchImpl(`${baseUrl}/login/oauth/access_token`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
      body: exchangeBody(),
    });
    const tokenBody = await tokenRes.json();
    assert(tokenRes.status === 200, `access_token expected 200, got ${tokenRes.status}`);
    assert(typeof tokenBody.access_token === 'string' && tokenBody.access_token.length > 0, 'access_token response is missing access_token');
    assert(tokenBody.token_type === 'bearer', `access_token token_type expected bearer, got ${tokenBody.token_type}`);
    assert(typeof tokenBody.scope === 'string' && tokenBody.scope.includes('user:email'), 'access_token response is missing scope');
    const token = tokenBody.access_token;
    record('code exchanged for access token', `${token.slice(0, 12)}... scope=${tokenBody.scope}`);

    const replayBody = await (
      await fetchImpl(`${baseUrl}/login/oauth/access_token`, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
        body: exchangeBody(),
      })
    ).json();
    assert(replayBody.error === 'bad_verification_code', `replayed code expected bad_verification_code, got ${JSON.stringify(replayBody)}`);
    record('authorization code is single-use', 'replay rejected with bad_verification_code');

    const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' };
    const userRes = await fetchImpl(`${baseUrl}/user`, { headers });
    const user = await userRes.json();
    assert(userRes.status === 200, `/user expected 200, got ${userRes.status}`);
    assert(typeof user.login === 'string' && user.login.length > 0, '/user response is missing login');
    record('/user returns authenticated user', user.login);

    const emailsRes = await fetchImpl(`${baseUrl}/user/emails`, { headers });
    const emails = await emailsRes.json();
    assert(emailsRes.status === 200, `/user/emails expected 200, got ${emailsRes.status}`);
    assert(Array.isArray(emails) && emails.length > 0, '/user/emails returned no email records');
    const primary = emails.find((entry) => entry.primary === true && typeof entry.email === 'string');
    assert(primary, '/user/emails returned no primary email');
    record('/user/emails returns primary email', primary.email);

    const anonymous = await fetchImpl(`${baseUrl}/user`);
    assert(anonymous.status === 401, `/user without Bearer expected 401, got ${anonymous.status}`);
    record('/user rejects missing Bearer token', '401');

    return { token, code, state: pendingState, user, emails, email: primary.email, steps };
  } finally {
    await callback.close();
  }
}

async function main() {
  const quiet = process.argv.includes('--quiet');
  const port = process.env.GITHUB_FAKE_PORT ? Number(process.env.GITHUB_FAKE_PORT) : 0;
  const fake = await createGithubFakeServer({ port, quiet });
  try {
    if (!quiet) console.log(`[smoke-github-oauth] fake GitHub OAuth at ${fake.baseUrl}`);
    const result = await runGithubOAuthFlow(fake.baseUrl, {
      clientId: fake.state.clientId,
      clientSecret: fake.state.clientSecret,
      log: (line) => {
        if (!quiet) console.log(line);
      },
    });
    console.log(`PASSED ${result.steps.length} checks`);
  } finally {
    await fake.close();
  }
}

function fail(err) {
  console.error(`FAILED - ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch(fail);
}
