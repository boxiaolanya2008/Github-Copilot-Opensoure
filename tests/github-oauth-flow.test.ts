import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  FAKE_GITHUB_CLIENT_ID,
  FAKE_GITHUB_CLIENT_SECRET,
  FAKE_GITHUB_EMAILS,
  FAKE_GITHUB_USER,
  createGithubFakeServer,
  parseCliArgs,
} from '../scripts/dev-github-fake.mjs';
import { runGithubOAuthFlow } from '../scripts/smoke-github-oauth.mjs';

// Vite 6 (vitest 2) cannot resolve node:sqlite, so backend db access is stubbed; OAuth settings
// come from GITHUB_OAUTH_CLIENT_ID/SECRET and GitHub bases from GITHUB_WEB_BASE_URL/GITHUB_API_BASE_URL.
vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the GitHub OAuth flow tests');
  },
  readKv: () => null,
  writeKv: () => undefined,
  deleteKv: () => false,
  listRecords: () => [],
  getRecord: () => undefined,
  upsertRecord: () => undefined,
  deleteRecord: () => false,
  countRecords: () => 0,
  listCollections: () => [],
}));

const {
  buildGithubOAuthAuthorizeUrl,
  exchangeGithubOAuthCode,
  pollDeviceAccessToken,
  startDeviceAuthorization,
  verifyGithubToken,
} = await import('../backend/src/github/auth');
const { startOAuthCallbackServer } = await import('../backend/src/github/oauthCallbackServer');

type FakeHandle = {
  port: number;
  url: string;
  baseUrl: string;
  state: {
    clientId: string;
    clientSecret: string;
    codes: Map<string, unknown>;
    tokens: Map<string, unknown>;
  };
  close: () => Promise<void>;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const fakeDb = {} as Parameters<typeof buildGithubOAuthAuthorizeUrl>[0];

const ENV_KEYS = [
  'GITHUB_WEB_BASE_URL',
  'GITHUB_API_BASE_URL',
  'GITHUB_OAUTH_CLIENT_ID',
  'GITHUB_OAUTH_CLIENT_SECRET',
] as const;
const previousEnv: Record<string, string | undefined> = {};

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (previousEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnv[key];
  }
}

async function authorize(fake: FakeHandle, state: string, redirectUri: string, overrides: Record<string, string> = {}): Promise<Response> {
  const url = new URL('/login/oauth/authorize', fake.baseUrl);
  url.searchParams.set('client_id', overrides.client_id ?? fake.state.clientId);
  url.searchParams.set('redirect_uri', overrides.redirect_uri ?? redirectUri);
  if (!('state' in overrides)) url.searchParams.set('state', state);
  for (const [key, value] of Object.entries(overrides)) {
    if (key !== 'client_id' && key !== 'redirect_uri' && key !== 'state') url.searchParams.set(key, value);
  }
  return fetch(url, { redirect: 'manual' });
}

async function obtainCode(fake: FakeHandle, redirectUri: string, state = randomUUID()): Promise<{ code: string; state: string }> {
  const res = await authorize(fake, state, redirectUri);
  expect(res.status).toBe(302);
  const location = new URL(res.headers.get('location') ?? '');
  return { code: location.searchParams.get('code') ?? '', state: location.searchParams.get('state') ?? '' };
}

async function exchangeRaw(
  fake: FakeHandle,
  fields: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${fake.baseUrl}/login/oauth/access_token`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('dev-github-fake: GitHub OAuth login flow', () => {
  let fake: FakeHandle;

  beforeAll(async () => {
    for (const key of ENV_KEYS) previousEnv[key] = process.env[key];
    fake = (await createGithubFakeServer({ port: 0, quiet: true })) as FakeHandle;
    process.env.GITHUB_WEB_BASE_URL = fake.baseUrl;
    process.env.GITHUB_API_BASE_URL = fake.baseUrl;
    process.env.GITHUB_OAUTH_CLIENT_ID = fake.state.clientId;
    process.env.GITHUB_OAUTH_CLIENT_SECRET = fake.state.clientSecret;
  });

  afterAll(async () => {
    restoreEnv();
    await fake.close();
  });

  it('drives the backend OAuth chain: authorize URL, localhost callback, token exchange, user identity', async () => {
    const pendingState = randomUUID();
    const callbackServer = await startOAuthCallbackServer({ port: 0 });
    try {
      const authorizeUrl = buildGithubOAuthAuthorizeUrl(fakeDb, {
        redirectUri: callbackServer.redirectUri,
        state: pendingState,
        host: 'github.com',
      });
      expect(authorizeUrl.startsWith(`${fake.baseUrl}/login/oauth/authorize?`)).toBe(true);
      expect(new URL(authorizeUrl).searchParams.get('client_id')).toBe(FAKE_GITHUB_CLIENT_ID);
      expect(new URL(authorizeUrl).searchParams.get('state')).toBe(pendingState);

      const authorizeRes = await fetch(authorizeUrl, { redirect: 'manual' });
      expect(authorizeRes.status).toBe(302);
      const callbackUrl = new URL(authorizeRes.headers.get('location') ?? '');
      expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toBe(callbackServer.redirectUri);
      expect(callbackUrl.searchParams.get('state')).toBe(pendingState);
      expect(callbackUrl.searchParams.get('code')).toBeTruthy();

      const pendingCallback = callbackServer.waitForCallback(5000);
      const browserRes = await fetch(callbackUrl, { redirect: 'manual' });
      expect(browserRes.status).toBe(200);
      const callback = await pendingCallback;
      expect(callback.error).toBeNull();
      expect(callback.state).toBe(pendingState);
      expect(callback.code).toBe(callbackUrl.searchParams.get('code'));

      const token = await exchangeGithubOAuthCode(fakeDb, {
        code: callback.code ?? '',
        redirectUri: callbackServer.redirectUri,
        host: 'github.com',
      });
      expect(token.startsWith('gho_fake_')).toBe(true);

      const identity = await verifyGithubToken('github.com', token);
      expect(identity.login).toBe(FAKE_GITHUB_USER.login);
      expect(identity.name).toBe(FAKE_GITHUB_USER.name);
      expect(identity.email).toBe(FAKE_GITHUB_EMAILS[0].email);

      await expect(
        exchangeGithubOAuthCode(fakeDb, { code: callback.code ?? '', redirectUri: callbackServer.redirectUri, host: 'github.com' }),
      ).rejects.toMatchObject({ name: 'GithubAuthError', code: 'github_oauth_bad_code' });
    } finally {
      await callbackServer.close();
    }
  });

  it('runs the exported smoke flow and returns the GitHub user plus primary email', async () => {
    const result = await runGithubOAuthFlow(fake.baseUrl, {
      clientId: fake.state.clientId,
      clientSecret: fake.state.clientSecret,
    });
    expect(result.token.startsWith('gho_fake_')).toBe(true);
    expect(result.state).toBeTruthy();
    expect(result.user.login).toBe(FAKE_GITHUB_USER.login);
    expect(result.emails.length).toBeGreaterThanOrEqual(2);
    expect(result.email).toBe(FAKE_GITHUB_EMAILS[0].email);
    expect(result.steps.length).toBeGreaterThanOrEqual(7);
  });

  it('rejects authorization requests with a missing state, bad client_id or invalid redirect_uri and relays denial', async () => {
    const redirectUri = 'http://127.0.0.1:43111/oauth/github/callback';
    const missingState = await authorize(fake, '', redirectUri, { state: '' });
    expect(missingState.status).toBe(400);
    expect((await missingState.json()).error).toBe('invalid_state');

    const badClient = await authorize(fake, randomUUID(), redirectUri, { client_id: 'not-this-client' });
    expect(badClient.status).toBe(400);
    expect((await badClient.json()).error).toBe('invalid_client');

    const badRedirect = await authorize(fake, randomUUID(), 'not-a-url');
    expect(badRedirect.status).toBe(400);
    expect((await badRedirect.json()).error).toBe('invalid_redirect_uri');

    const deniedState = randomUUID();
    const denied = await authorize(fake, deniedState, redirectUri, { error: 'access_denied' });
    expect(denied.status).toBe(302);
    const deniedBack = new URL(denied.headers.get('location') ?? '');
    expect(deniedBack.searchParams.get('error')).toBe('access_denied');
    expect(deniedBack.searchParams.get('state')).toBe(deniedState);
    expect(deniedBack.searchParams.get('code')).toBeNull();
  });

  it('fails when the callback state is tampered with', async () => {
    const pendingState = randomUUID();
    const callbackServer = await startOAuthCallbackServer({ port: 0 });
    try {
      const authorizeRes = await authorize(fake, pendingState, callbackServer.redirectUri);
      expect(authorizeRes.status).toBe(302);
      const callbackUrl = new URL(authorizeRes.headers.get('location') ?? '');
      expect(callbackUrl.searchParams.get('state')).toBe(pendingState);

      callbackUrl.searchParams.set('state', randomUUID());
      const pendingCallback = callbackServer.waitForCallback(5000);
      const browserRes = await fetch(callbackUrl, { redirect: 'manual' });
      expect(browserRes.status).toBe(200);
      const callback = await pendingCallback;
      expect(callback.state).not.toBe(pendingState);
      expect(callback.code).toBeTruthy();
      expect(callback.state).toBe(callbackUrl.searchParams.get('state'));
    } finally {
      await callbackServer.close();
    }
  });

  it('rejects an incorrect client_secret or client_id with incorrect_client_credentials', async () => {
    const redirectUri = 'http://127.0.0.1:43222/oauth/github/callback';
    const { code } = await obtainCode(fake, redirectUri);

    const wrongSecret = await exchangeRaw(fake, {
      client_id: fake.state.clientId,
      client_secret: 'wrong-secret',
      code,
      redirect_uri: redirectUri,
    });
    expect(wrongSecret.status).toBe(401);
    expect(wrongSecret.body.error).toBe('incorrect_client_credentials');

    const wrongClient = await exchangeRaw(fake, {
      client_id: 'wrong-client',
      client_secret: fake.state.clientSecret,
      code,
      redirect_uri: redirectUri,
    });
    expect(wrongClient.status).toBe(401);
    expect(wrongClient.body.error).toBe('incorrect_client_credentials');

    process.env.GITHUB_OAUTH_CLIENT_SECRET = 'wrong-secret';
    try {
      await expect(exchangeGithubOAuthCode(fakeDb, { code, redirectUri, host: 'github.com' })).rejects.toMatchObject({
        name: 'GithubAuthError',
        code: 'github_oauth_bad_credentials',
      });
    } finally {
      process.env.GITHUB_OAUTH_CLIENT_SECRET = fake.state.clientSecret;
    }

    const good = await exchangeRaw(fake, {
      client_id: fake.state.clientId,
      client_secret: fake.state.clientSecret,
      code,
      redirect_uri: redirectUri,
    });
    expect(good.status).toBe(200);
    expect(good.body.token_type).toBe('bearer');
  });

  it('rejects a replayed, unknown, expired or redirect-mismatched authorization code', async () => {
    const redirectUri = 'http://127.0.0.1:43333/oauth/github/callback';
    const { code } = await obtainCode(fake, redirectUri);

    const mismatch = await exchangeRaw(fake, {
      client_id: fake.state.clientId,
      client_secret: fake.state.clientSecret,
      code,
      redirect_uri: 'http://127.0.0.1:43334/oauth/github/callback',
    });
    expect(mismatch.body.error).toBe('redirect_uri_mismatch');

    const first = await exchangeRaw(fake, {
      client_id: fake.state.clientId,
      client_secret: fake.state.clientSecret,
      code,
      redirect_uri: redirectUri,
    });
    expect(first.status).toBe(200);
    expect(String(first.body.access_token).startsWith('gho_fake_')).toBe(true);

    const replay = await exchangeRaw(fake, {
      client_id: fake.state.clientId,
      client_secret: fake.state.clientSecret,
      code,
      redirect_uri: redirectUri,
    });
    expect(replay.status).toBe(200);
    expect(replay.body.error).toBe('bad_verification_code');

    const { code: freshCode } = await obtainCode(fake, redirectUri);
    await expect(exchangeGithubOAuthCode(fakeDb, { code: freshCode, redirectUri, host: 'github.com' })).resolves.toMatch(/^gho_fake_/);
    await expect(exchangeGithubOAuthCode(fakeDb, { code: freshCode, redirectUri, host: 'github.com' })).rejects.toMatchObject({
      code: 'github_oauth_bad_code',
    });

    const unknown = await exchangeRaw(fake, {
      client_id: fake.state.clientId,
      client_secret: fake.state.clientSecret,
      code: 'gho_code_does_not_exist',
      redirect_uri: redirectUri,
    });
    expect(unknown.body.error).toBe('bad_verification_code');

    const shortLived = (await createGithubFakeServer({ port: 0, quiet: true, codeTtlMs: 1 })) as FakeHandle;
    try {
      const { code: expiredCode } = await obtainCode(shortLived, redirectUri);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const expired = await exchangeRaw(shortLived, {
        client_id: shortLived.state.clientId,
        client_secret: shortLived.state.clientSecret,
        code: expiredCode,
        redirect_uri: redirectUri,
      });
      expect(expired.body.error).toBe('bad_verification_code');
    } finally {
      await shortLived.close();
    }
  });

  it('requires a valid Bearer token for /user and /user/emails', async () => {
    const anonymousUser = await fetch(`${fake.baseUrl}/user`);
    expect(anonymousUser.status).toBe(401);
    expect((await anonymousUser.json()).message).toBe('Bad credentials');

    const anonymousEmails = await fetch(`${fake.baseUrl}/user/emails`);
    expect(anonymousEmails.status).toBe(401);

    const badToken = await fetch(`${fake.baseUrl}/user`, { headers: { authorization: 'Bearer gho_fake_not_real' } });
    expect(badToken.status).toBe(401);

    const { code } = await obtainCode(fake, 'http://127.0.0.1:43444/oauth/github/callback');
    const exchanged = await exchangeRaw(fake, {
      client_id: fake.state.clientId,
      client_secret: fake.state.clientSecret,
      code,
      redirect_uri: 'http://127.0.0.1:43444/oauth/github/callback',
    });
    const headers = { authorization: `Bearer ${String(exchanged.body.access_token)}` };

    const userRes = await fetch(`${fake.baseUrl}/user`, { headers });
    const user = (await userRes.json()) as Record<string, unknown>;
    expect(userRes.status).toBe(200);
    expect(user.login).toBe(FAKE_GITHUB_USER.login);
    expect(user.name).toBe(FAKE_GITHUB_USER.name);

    const emailsRes = await fetch(`${fake.baseUrl}/user/emails`, { headers });
    const emails = (await emailsRes.json()) as Array<Record<string, unknown>>;
    expect(emailsRes.status).toBe(200);
    expect(emails).toHaveLength(FAKE_GITHUB_EMAILS.length);
    expect(emails.find((entry) => entry.primary === true)?.email).toBe(FAKE_GITHUB_EMAILS[0].email);
  });

  it('runs the device authorization flow: pending, approve, token, denial and expiry', async () => {
    const rejectedStart = await fetch(`${fake.baseUrl}/login/device/code`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: 'wrong-client' }).toString(),
    });
    expect(rejectedStart.status).toBe(400);
    expect((await rejectedStart.json()).error).toBe('invalid_client');

    const grant = await startDeviceAuthorization(fakeDb, 'github.com');
    expect(grant.deviceCode).toMatch(/^dev_/);
    expect(grant.userCode).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(grant.verificationUri).toBe(`${fake.baseUrl}/login/device`);

    const pending = await pollDeviceAccessToken(fakeDb, 'github.com', grant.deviceCode);
    expect(pending.status).toBe('pending');

    const approveRes = await fetch(`${fake.baseUrl}/login/device/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ user_code: grant.userCode }).toString(),
    });
    expect(approveRes.status).toBe(200);
    expect((await approveRes.json()).status).toBe('approved');

    const authorized = await pollDeviceAccessToken(fakeDb, 'github.com', grant.deviceCode);
    expect(authorized.status).toBe('authorized');
    if (authorized.status !== 'authorized') throw new Error('device flow was not authorized');
    const identity = await verifyGithubToken('github.com', authorized.token);
    expect(identity.login).toBe(FAKE_GITHUB_USER.login);

    const deniedGrant = await startDeviceAuthorization(fakeDb, 'github.com');
    const denyRes = await fetch(`${fake.baseUrl}/login/device/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ user_code: deniedGrant.userCode, deny: '1' }).toString(),
    });
    expect(denyRes.status).toBe(200);
    const denied = await pollDeviceAccessToken(fakeDb, 'github.com', deniedGrant.deviceCode);
    expect(denied.status).toBe('error');

    const unknown = await pollDeviceAccessToken(fakeDb, 'github.com', 'dev_does_not_exist');
    expect(unknown.status).toBe('expired');

    const shortLived = (await createGithubFakeServer({ port: 0, quiet: true, deviceTtlMs: 1 })) as FakeHandle;
    try {
      const startRes = await fetch(`${shortLived.baseUrl}/login/device/code`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: shortLived.state.clientId, scope: 'read:user' }).toString(),
      });
      const startBody = (await startRes.json()) as Record<string, unknown>;
      expect(startRes.status).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const expiredRes = await fetch(`${shortLived.baseUrl}/login/oauth/access_token`, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: shortLived.state.clientId,
          device_code: String(startBody.device_code),
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }).toString(),
      });
      const expiredBody = (await expiredRes.json()) as Record<string, unknown>;
      expect(expiredBody.error).toBe('expired_token');
    } finally {
      await shortLived.close();
    }
  });

  it('honours custom client credentials', async () => {
    const custom = (await createGithubFakeServer({
      port: 0,
      quiet: true,
      clientId: 'custom-client',
      clientSecret: 'custom-secret',
    })) as FakeHandle;
    try {
      expect(custom.state.clientId).toBe('custom-client');
      expect(custom.state.clientSecret).toBe('custom-secret');
      const defaultAuthorize = await authorize(custom, randomUUID(), 'http://127.0.0.1:43555/cb', { client_id: FAKE_GITHUB_CLIENT_ID });
      expect(defaultAuthorize.status).toBe(400);
      expect((await defaultAuthorize.json()).error).toBe('invalid_client');

      const result = await runGithubOAuthFlow(custom.baseUrl, {
        clientId: 'custom-client',
        clientSecret: 'custom-secret',
      });
      expect(result.user.login).toBe(FAKE_GITHUB_USER.login);
    } finally {
      await custom.close();
    }
  });

  it('parses CLI options, including fake client credentials', () => {
    expect(parseCliArgs(['--port', '0', '--quiet'])).toMatchObject({
      port: 0,
      quiet: true,
      help: false,
      clientId: FAKE_GITHUB_CLIENT_ID,
      clientSecret: FAKE_GITHUB_CLIENT_SECRET,
    });
    expect(parseCliArgs(['--port=4999', '--host=0.0.0.0', '--client-id=ci-client', '--client-secret', 'ci-secret'])).toMatchObject({
      port: 4999,
      host: '0.0.0.0',
      clientId: 'ci-client',
      clientSecret: 'ci-secret',
    });
    expect(parseCliArgs(['--help']).help).toBe(true);
    expect(() => parseCliArgs(['--port', 'nope'])).toThrow(/Invalid --port/);
    expect(() => parseCliArgs(['--client-id='])).toThrow(/Invalid --client-id/);
    expect(() => parseCliArgs(['--unknown'])).toThrow(/Unknown option/);
  });

  it('starts as a standalone CLI process that prints its baseUrl', async () => {
    const child = spawn(
      process.execPath,
      [path.join(root, 'scripts', 'dev-github-fake.mjs'), '--port', '0', '--quiet', '--client-id', 'cli-client', '--client-secret', 'cli-secret'],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    try {
      const baseUrl = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`CLI did not print baseUrl in time. stdout=${stdout} stderr=${stderr}`)), 8000);
        child.stdout.on('data', (chunk) => {
          stdout += String(chunk);
          const match = /baseUrl\s+(http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
          if (match) {
            clearTimeout(timer);
            resolve(match[1]);
          }
        });
        child.once('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`CLI exited early with code ${code}: ${stderr}`));
        });
      });

      const info = await fetch(`${baseUrl}/`);
      expect(info.status).toBe(200);
      const body = await info.json();
      expect(body.baseUrl).toBe(baseUrl);
      expect(body.clientId).toBe('cli-client');

      const authorizeRes = await fetch(
        `${baseUrl}/login/oauth/authorize?client_id=cli-client&redirect_uri=${encodeURIComponent('http://127.0.0.1:43666/cb')}&state=cli-state`,
        { redirect: 'manual' },
      );
      expect(authorizeRes.status).toBe(302);
      const location = new URL(authorizeRes.headers.get('location') ?? '');
      expect(location.searchParams.get('state')).toBe('cli-state');
      expect(location.searchParams.get('code')).toBeTruthy();
    } finally {
      child.kill();
      await new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.killed) resolve();
        child.once('exit', () => resolve());
        setTimeout(resolve, 1000);
      });
    }
  });
});
