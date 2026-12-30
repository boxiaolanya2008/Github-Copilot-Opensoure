import { createServer } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';

const kvStore = vi.hoisted(() => new Map<string, string>());

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the R9-A OAuth tests');
  },
  readKv: (_db: unknown, key: string, fallback: unknown) => {
    const raw = kvStore.get(key);
    if (raw === undefined) return fallback;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return fallback;
    }
  },
  writeKv: (_db: unknown, key: string, value: unknown) => {
    kvStore.set(key, JSON.stringify(value));
  },
  deleteKv: (_db: unknown, key: string) => kvStore.delete(key),
  listRecords: () => [],
  getRecord: () => undefined,
  upsertRecord: () => undefined,
  deleteRecord: () => false,
  countRecords: () => 0,
  listCollections: () => [],
}));

vi.mock('../backend/src/cloud/browser', () => ({
  openSystemBrowser: vi.fn(async (url: string) => ({ opened: true, url })),
}));

const oauthConfig = await import('../backend/src/github/oauthConfig');
const auth = await import('../backend/src/github/auth');
const callbackServerModule = await import('../backend/src/github/oauthCallbackServer');
const accounts = await import('../backend/src/commands/accounts');
const sharedAccounts = await import('../shared/src/domain/accounts');

const db = {} as DatabaseSync;

const ENV_KEYS = [
  'GITHUB_WEB_BASE_URL',
  'GITHUB_API_BASE_URL',
  'GITHUB_OAUTH_CLIENT_ID',
  'GITHUB_OAUTH_CLIENT_SECRET',
  'GITHUB_OAUTH_CALLBACK_PORT',
  'GITHUB_OAUTH_REDIRECT_URI',
  'GITHUB_OAUTH_BROWSER_DISABLED',
] as const;
const savedEnv: Record<string, string | undefined> = {};

beforeAll(() => {
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
});

beforeEach(() => {
  kvStore.clear();
  for (const key of ENV_KEYS) delete process.env[key];
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

afterAll(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

function createRegistry() {
  const handlers = new Map<string, (params: Record<string, unknown>) => unknown>();
  return {
    registry: {
      has: (type: string) => handlers.has(type),
      register: (type: string, handler: (params: Record<string, unknown>) => unknown) => handlers.set(type, handler),
    } as unknown as import('../backend/src/registry').CommandRegistry,
    invoke: async (type: string, params: Record<string, unknown> = {}) => handlers.get(type)?.(params),
  };
}

describe('device flow never uses redirect_uri or client_secret', () => {
  it('sends only client_id and scope to /login/device/code and only client_id/device_code/grant_type to token poll', async () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'device-client';
    process.env.GITHUB_OAUTH_CLIENT_SECRET = 'device-secret';
    const responses = [
      {
        device_code: 'dev_code_1',
        user_code: 'ABCD-1234',
        verification_uri: 'https://github.com/login/device',
        expires_in: 900,
        interval: 5,
      },
      { access_token: 'gho_device_token', scope: 'repo' },
    ];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(responses.shift()), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const grant = await auth.startDeviceAuthorization(db, 'github.com');
    expect(grant.deviceCode).toBe('dev_code_1');
    const poll = await auth.pollDeviceAccessToken(db, 'github.com', grant.deviceCode);
    expect(poll).toEqual({ status: 'authorized', token: 'gho_device_token', scope: 'repo' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [startUrl, startInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const [pollUrl, pollInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(startUrl).toBe('https://github.com/login/device/code');
    expect(pollUrl).toBe('https://github.com/login/oauth/access_token');
    const startBody = new URLSearchParams(String(startInit.body));
    expect(startBody.get('client_id')).toBe('device-client');
    expect(startBody.get('scope')).toBe('repo read:user user:email read:org notifications');
    expect(startBody.has('redirect_uri')).toBe(false);
    expect(startBody.has('client_secret')).toBe(false);
    const pollBody = new URLSearchParams(String(pollInit.body));
    expect(pollBody.get('client_id')).toBe('device-client');
    expect(pollBody.get('device_code')).toBe('dev_code_1');
    expect(pollBody.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:device_code');
    expect(pollBody.has('redirect_uri')).toBe(false);
    expect(pollBody.has('client_secret')).toBe(false);
  });
});

describe('browser OAuth redirect_uri configuration', () => {
  it('uses the fixed default callback port and path when no env is set', () => {
    const resolved = oauthConfig.resolveGithubOAuthRedirectConfig({});
    expect(resolved).toEqual({
      callbackPort: oauthConfig.DEFAULT_OAUTH_CALLBACK_PORT,
      callbackPath: '/oauth/github/callback',
      redirectUri: `http://127.0.0.1:${oauthConfig.DEFAULT_OAUTH_CALLBACK_PORT}/oauth/github/callback`,
      customRedirectUri: false,
    });
  });

  it('honours GITHUB_OAUTH_CALLBACK_PORT and a matching GITHUB_OAUTH_REDIRECT_URI', () => {
    const portOnly = oauthConfig.resolveGithubOAuthRedirectConfig({ GITHUB_OAUTH_CALLBACK_PORT: '41001' });
    expect(portOnly.redirectUri).toBe('http://127.0.0.1:41001/oauth/github/callback');
    expect(portOnly.callbackPort).toBe(41001);

    const custom = oauthConfig.resolveGithubOAuthRedirectConfig({
      GITHUB_OAUTH_CALLBACK_PORT: '41002',
      GITHUB_OAUTH_REDIRECT_URI: ' http://localhost:41002/oauth/github/callback ',
    });
    expect(custom.redirectUri).toBe('http://localhost:41002/oauth/github/callback');
    expect(custom.customRedirectUri).toBe(true);
  });

  it.each([
    ['non-numeric port', { GITHUB_OAUTH_CALLBACK_PORT: 'abc' }],
    ['port below range', { GITHUB_OAUTH_CALLBACK_PORT: '80' }],
    ['port above range', { GITHUB_OAUTH_CALLBACK_PORT: '70000' }],
    ['https redirect', { GITHUB_OAUTH_CALLBACK_PORT: '41003', GITHUB_OAUTH_REDIRECT_URI: 'https://127.0.0.1:41003/oauth/github/callback' }],
    ['foreign host', { GITHUB_OAUTH_CALLBACK_PORT: '41003', GITHUB_OAUTH_REDIRECT_URI: 'http://example.com:41003/oauth/github/callback' }],
    ['wrong path', { GITHUB_OAUTH_CALLBACK_PORT: '41003', GITHUB_OAUTH_REDIRECT_URI: 'http://127.0.0.1:41003/callback' }],
    ['port mismatch', { GITHUB_OAUTH_CALLBACK_PORT: '41003', GITHUB_OAUTH_REDIRECT_URI: 'http://127.0.0.1:41004/oauth/github/callback' }],
    ['query string', { GITHUB_OAUTH_CALLBACK_PORT: '41003', GITHUB_OAUTH_REDIRECT_URI: 'http://127.0.0.1:41003/oauth/github/callback?x=1' }],
    ['not a url', { GITHUB_OAUTH_CALLBACK_PORT: '41003', GITHUB_OAUTH_REDIRECT_URI: 'not-a-url' }],
  ])('rejects %s with github_oauth_redirect_uri_invalid', (_label, env) => {
    let caught: unknown;
    try {
      oauthConfig.resolveGithubOAuthRedirectConfig(env);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(oauthConfig.GithubOAuthRedirectUriError);
    expect(caught).toMatchObject({ code: 'github_oauth_redirect_uri_invalid' });
    expect(String((caught as Error).message)).toContain('device code');
  });

  it('reports redirectUri and browserAvailable in the config status without leaking credentials', () => {
    const env = {
      GITHUB_OAUTH_CLIENT_ID: 'status-client-id',
      GITHUB_OAUTH_CLIENT_SECRET: 'status-client-secret',
      GITHUB_OAUTH_CALLBACK_PORT: '41005',
    };
    const status = oauthConfig.getGithubOAuthConfigStatus(db, env);
    expect(status).toMatchObject({
      configured: true,
      clientIdConfigured: true,
      clientSecretConfigured: true,
      source: 'env',
      redirectUri: 'http://127.0.0.1:41005/oauth/github/callback',
    });
    expect(typeof status.browserAvailable).toBe('boolean');
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain('status-client-id');
    expect(serialized).not.toContain('status-client-secret');
    expect(oauthConfig.getGithubOAuthStatus(db, env)).toEqual({
      configured: true,
      clientIdConfigured: true,
      clientSecretConfigured: true,
      source: 'env',
    });
  });

  it('surfaces invalid redirect env as redirectUriError instead of throwing in config status', () => {
    const status = oauthConfig.getGithubOAuthConfigStatus(db, {
      GITHUB_OAUTH_CALLBACK_PORT: '41006',
      GITHUB_OAUTH_REDIRECT_URI: 'http://example.com:41006/oauth/github/callback',
    });
    expect(status.redirectUri).toBeNull();
    expect(status.redirectUriError).toContain('GITHUB_OAUTH_REDIRECT_URI');
    expect(status.redirectUriError).toContain('device code');
  });

  it('builds the authorize URL with the configured callback when redirectUri is omitted', () => {
    process.env.GITHUB_OAUTH_CALLBACK_PORT = '41007';
    const url = new URL(auth.buildGithubOAuthAuthorizeUrl(db, { state: 'state-default' }));
    expect(url.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:41007/oauth/github/callback');
    expect(url.searchParams.get('state')).toBe('state-default');
  });
});

describe('token exchange redirect_uri error mapping', () => {
  it.each([
    ['redirect_uri_mismatch', { error: 'redirect_uri_mismatch', error_description: 'The redirect_uri MUST match the registered callback URL.' }],
    ['invalid_redirect_uri', { error: 'invalid_redirect_uri' }],
    ['description mentions redirect_uri', { error: 'access_denied', error_description: 'redirect_uri is not registered' }],
  ])('maps %s to github_oauth_redirect_uri_invalid with actionable guidance', async (_label, payload) => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'exchange-client';
    process.env.GITHUB_OAUTH_CLIENT_SECRET = 'exchange-secret';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), { status: 400 })));

    let caught: unknown;
    try {
      await auth.exchangeGithubOAuthCode(db, { code: 'code-1', redirectUri: 'http://127.0.0.1:41008/oauth/github/callback' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ name: 'GithubAuthError', code: 'github_oauth_redirect_uri_invalid', status: 400 });
    const message = String((caught as Error).message);
    expect(message).toContain('http://127.0.0.1:41008/oauth/github/callback');
    expect(message).toMatch(/Authorization callback URL/);
    expect(message).toMatch(/device code/i);
  });

  it('throws github_oauth_redirect_uri_invalid before fetching when the env redirect URI is invalid', async () => {
    process.env.GITHUB_OAUTH_REDIRECT_URI = 'http://evil.example/oauth/github/callback';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(auth.exchangeGithubOAuthCode(db, { code: 'code-1' })).rejects.toMatchObject({
      name: 'GithubAuthError',
      code: 'github_oauth_redirect_uri_invalid',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('OAuth callback server fixed port and path', () => {
  it('binds the fixed port and builds the expected 127.0.0.1 redirectUri', async () => {
    const port = await freePort();
    const server = await callbackServerModule.startOAuthCallbackServer({ port });
    try {
      expect(server.port).toBe(port);
      expect(server.path).toBe('/oauth/github/callback');
      expect(server.redirectUri).toBe(`http://127.0.0.1:${port}/oauth/github/callback`);
      const pending = server.waitForCallback(5000);
      const response = await fetch(`${server.redirectUri}?code=fixed-code&state=fixed-state`);
      expect(response.status).toBe(200);
      await expect(pending).resolves.toEqual({ code: 'fixed-code', state: 'fixed-state', error: null, errorDescription: null });
    } finally {
      await server.close();
    }
  });

  it('supports a custom callback path and rejects unrelated paths', async () => {
    const server = await callbackServerModule.startOAuthCallbackServer({ port: 0, path: 'oauth/custom' });
    try {
      expect(server.path).toBe('/oauth/custom');
      expect(server.redirectUri).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/oauth\/custom$/);
      const notFound = await fetch(`${server.redirectUri.replace('/oauth/custom', '/other')}`);
      expect(notFound.status).toBe(404);
      const pending = server.waitForCallback(5000);
      const response = await fetch(`${server.redirectUri}?code=c&state=s`);
      expect(response.status).toBe(200);
      await expect(pending).resolves.toMatchObject({ code: 'c', state: 's' });
    } finally {
      await server.close();
    }
  });

  it('normalizes wildcard listen hosts to 127.0.0.1 in the redirect URI', () => {
    expect(callbackServerModule.buildOAuthCallbackRedirectUri(4567, 'oauth/cb', '0.0.0.0')).toBe('http://127.0.0.1:4567/oauth/cb');
  });
});

describe('account OAuth commands expose redirect configuration', () => {
  it('github_oauth_config returns redirectUri and browserAvailable without leaking credentials', async () => {
    process.env.GITHUB_OAUTH_CLIENT_ID = 'rpc-client-id';
    process.env.GITHUB_OAUTH_CLIENT_SECRET = 'rpc-client-secret';
    process.env.GITHUB_OAUTH_CALLBACK_PORT = '41009';
    const { registry, invoke } = createRegistry();
    accounts.registerCommands(registry, { db, broadcast: () => undefined });

    const status = (await invoke(sharedAccounts.ACCOUNT_COMMANDS.githubOAuthConfig)) as Record<string, unknown>;
    expect(status).toMatchObject({
      configured: true,
      redirectUri: 'http://127.0.0.1:41009/oauth/github/callback',
    });
    expect(typeof status.browserAvailable).toBe('boolean');
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain('rpc-client-id');
    expect(serialized).not.toContain('rpc-client-secret');
  });

  it('github_oauth_config reports invalid redirect env as redirectUriError', async () => {
    process.env.GITHUB_OAUTH_CALLBACK_PORT = '41010';
    process.env.GITHUB_OAUTH_REDIRECT_URI = 'http://127.0.0.1:41011/oauth/github/callback';
    const { registry, invoke } = createRegistry();
    accounts.registerCommands(registry, { db, broadcast: () => undefined });
    const status = (await invoke(sharedAccounts.ACCOUNT_COMMANDS.githubOAuthConfig)) as Record<string, unknown>;
    expect(status.redirectUri).toBeNull();
    expect(String(status.redirectUriError)).toContain('GITHUB_OAUTH_REDIRECT_URI');
  });

  it('github_oauth_start rejects invalid redirect env with github_oauth_redirect_uri_invalid', async () => {
    process.env.GITHUB_OAUTH_REDIRECT_URI = 'http://example.com:41012/oauth/github/callback';
    const { registry, invoke } = createRegistry();
    accounts.registerCommands(registry, { db, broadcast: () => undefined });
    await expect(invoke(sharedAccounts.ACCOUNT_COMMANDS.githubOAuthStart, {})).rejects.toMatchObject({
      code: 'github_oauth_redirect_uri_invalid',
    });
  });

  it('github_oauth_start uses the fixed callback port and reports redirectUri in status', async () => {
    const port = await freePort();
    process.env.GITHUB_OAUTH_CLIENT_ID = 'start-client';
    process.env.GITHUB_OAUTH_CLIENT_SECRET = 'start-secret';
    process.env.GITHUB_OAUTH_CALLBACK_PORT = String(port);
    const { registry, invoke } = createRegistry();
    accounts.registerCommands(registry, { db, broadcast: () => undefined });

    const started = (await invoke(sharedAccounts.ACCOUNT_COMMANDS.githubOAuthStart, {})) as {
      authorizeUrl: string;
      redirectUri: string;
    };
    const expectedRedirect = `http://127.0.0.1:${port}/oauth/github/callback`;
    expect(started.redirectUri).toBe(expectedRedirect);
    expect(new URL(started.authorizeUrl).searchParams.get('redirect_uri')).toBe(expectedRedirect);

    const flowStatus = (await invoke(sharedAccounts.ACCOUNT_COMMANDS.githubOAuthStatus)) as Record<string, unknown>;
    expect(flowStatus).toMatchObject({ status: 'pending', redirectUri: expectedRedirect });
    expect(typeof flowStatus.browserAvailable).toBe('boolean');

    expect(await invoke(sharedAccounts.ACCOUNT_COMMANDS.cancelGithubAuth)).toEqual({ cancelled: true });
    expect(await invoke(sharedAccounts.ACCOUNT_COMMANDS.githubOAuthStatus)).toEqual({ status: 'idle' });
  });
});
