#!/usr/bin/env node
// End-to-end smoke test for the kcool.work cloud auth flow against scripts/dev-cloud-fake.mjs:
// authUrl -> browser redirects (state) -> myapp://auth?ticket=... -> token.php -> me.php -> data endpoints.
// Usage: node scripts/smoke-cloud.mjs [--quiet]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCloudFakeServer } from './dev-cloud-fake.mjs';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export async function runCloudAuthFlow(baseUrl, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const log = options.log ?? (() => {});
  const steps = [];
  const record = (name, detail = '') => {
    steps.push({ name, detail });
    log(`ok - ${name}${detail ? ` (${detail})` : ''}`);
  };

  const authUrl = `${baseUrl}/index.php?return=${encodeURIComponent('myapp://auth')}`;
  record('auth url built', authUrl);

  const startRes = await fetchImpl(authUrl, { redirect: 'manual' });
  assert(startRes.status === 302, `index.php expected 302, got ${startRes.status}`);
  const authorizeLocation = startRes.headers.get('location');
  assert(authorizeLocation, 'index.php response has no Location header');
  const authorizeUrl = new URL(authorizeLocation);
  const state = authorizeUrl.searchParams.get('state');
  assert(state && state.length >= 8, 'authorize redirect is missing state');
  record('index.php redirects to GitHub authorize', `${authorizeUrl.origin}${authorizeUrl.pathname} state=${state.slice(0, 10)}...`);

  const authorizeRes = await fetchImpl(authorizeLocation, { redirect: 'manual' });
  assert(authorizeRes.status === 302, `GitHub authorize expected 302, got ${authorizeRes.status}`);
  const callbackLocation = authorizeRes.headers.get('location');
  assert(callbackLocation, 'GitHub authorize response has no Location header');
  const callbackUrl = new URL(callbackLocation);
  assert(callbackUrl.searchParams.get('state') === state, 'callback state does not match authorize state');
  assert(callbackUrl.searchParams.get('code'), 'callback is missing code');
  record('GitHub authorize redirects back with code', `${callbackUrl.pathname}?code=...&state=...`);

  const callbackRes = await fetchImpl(callbackLocation, { redirect: 'manual' });
  assert(callbackRes.status === 302, `index.php callback expected 302, got ${callbackRes.status}`);
  const appLocation = callbackRes.headers.get('location') ?? '';
  assert(appLocation.startsWith('myapp://auth?'), `callback expected myapp://auth redirect, got ${appLocation}`);
  const ticket = new URL(appLocation).searchParams.get('ticket');
  assert(ticket, 'myapp://auth redirect is missing ticket');
  record('callback redirects to myapp://auth with ticket', `${ticket.slice(0, 12)}...`);

  const tokenRes = await fetchImpl(`${baseUrl}/api/token.php`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ticket }),
  });
  const tokenBody = await tokenRes.json();
  assert(tokenRes.status === 200, `token.php expected 200, got ${tokenRes.status}`);
  assert(typeof tokenBody.token === 'string' && tokenBody.token.length > 0, 'token.php response is missing token');
  const token = tokenBody.token;
  record('ticket exchanged for session token', `${token.slice(0, 12)}...`);

  const reuseRes = await fetchImpl(`${baseUrl}/api/token.php`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ticket }),
  });
  assert(reuseRes.status >= 400, `reused ticket must be rejected, got ${reuseRes.status}`);
  record('ticket is single-use', `reuse rejected with ${reuseRes.status}`);

  const headers = { authorization: `Bearer ${token}` };
  const meRes = await fetchImpl(`${baseUrl}/api/me.php`, { headers });
  const me = await meRes.json();
  assert(meRes.status === 200, `me.php expected 200, got ${meRes.status}`);
  assert(typeof me.login === 'string' && me.login.length > 0, 'me.php response is missing login');
  record('api/me.php returns user', `${me.login} <${me.email}>`);

  const unauthRes = await fetchImpl(`${baseUrl}/api/me.php`);
  assert(unauthRes.status === 401, `me.php without Bearer expected 401, got ${unauthRes.status}`);
  record('api/me.php rejects missing Bearer', '401');

  const dataEndpoints = [
    ['projects', 'projects'],
    ['workflows', 'workflows'],
    ['workflow_runs', 'runs'],
    ['takeoff_projects', 'takeoff_projects'],
    ['dreams', 'dreams'],
    ['factories', 'factories'],
  ];
  const data = {};
  for (const [pathName, key] of dataEndpoints) {
    const res = await fetchImpl(`${baseUrl}/api/${pathName}.php`, { headers });
    const body = await res.json();
    assert(res.status === 200, `/api/${pathName}.php expected 200, got ${res.status}`);
    assert(Array.isArray(body[key]) && body[key].length > 0, `/api/${pathName}.php returned no ${key}`);
    data[key] = body[key];
    record(`Bearer fetch /api/${pathName}.php`, `${body[key].length} item(s)`);
  }

  return { token, ticket, user: me, data, steps };
}

async function main() {
  const quiet = process.argv.includes('--quiet');
  const port = process.env.CLOUD_FAKE_PORT ? Number(process.env.CLOUD_FAKE_PORT) : 0;
  const fake = await createCloudFakeServer({ port, quiet });
  try {
    if (!quiet) console.log(`[smoke-cloud] fake kcool.work at ${fake.baseUrl}`);
    const result = await runCloudAuthFlow(fake.baseUrl, {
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
