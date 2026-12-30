import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';

const kvStore = vi.hoisted(() => new Map<string, string>());

// Vite strips the node: prefix and cannot resolve node:sqlite inside vitest, so the kv helpers are backed by a map.
vi.mock('../src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the GitHub OAuth tests');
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

vi.mock('../src/cloud/browser', () => ({
  openSystemBrowser: vi.fn(async () => ({ opened: true })),
}));

const oauthConfig = await import('../src/github/oauthConfig');
const auth = await import('../src/github/auth');
const callbackServer = await import('../src/github/oauthCallbackServer');
const accounts = await import('../src/commands/accounts');
const sharedAccounts = await import('../../shared/src/domain/accounts');

const db = {} as DatabaseSync;
const ENV_ID = 'GITHUB_OAUTH_CLIENT_ID';
const ENV_SECRET = 'GITHUB_OAUTH_CLIENT_SECRET';

function setSettings(values: Record<string, unknown>): void {
  kvStore.set(oauthConfig.SETTINGS_VALUES_KV_KEY, JSON.stringify(values));
}

beforeEach(() => {
  kvStore.clear();
  delete process.env[ENV_ID];
  delete process.env[ENV_SECRET];
  delete process.env.GITHUB_OAUTH_CALLBACK_PORT;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env[ENV_ID];
  delete process.env[ENV_SECRET];
  delete process.env.GITHUB_OAUTH_CALLBACK_PORT;
});

describe('resolveGithubOAuthConfig', () => {
  it('uses the built-in OAuth app when env and settings are absent', () => {
    expect(oauthConfig.resolveGithubOAuthConfig(db)).toEqual({
      clientId: oauthConfig.DEFAULT_OAUTH_CLIENT_ID,
      clientSecret: oauthConfig.DEFAULT_OAUTH_CLIENT_SECRET,
      source: 'builtin',
    });
    expect(oauthConfig.DEFAULT_OAUTH_CLIENT_ID).toBe('Ov23liT9zxGqEEvcIdbS');
    expect(oauthConfig.DEFAULT_OAUTH_CLIENT_SECRET).toBe('a17d1b4f6beae26784eda03ed387ff4bd0e0bf05');
    const status = oauthConfig.getGithubOAuthStatus(db);
    expect(status).toEqual({ configured: true, clientIdConfigured: true, clientSecretConfigured: true, source: 'builtin' });
    expect(JSON.stringify(status)).not.toContain(oauthConfig.DEFAULT_OAUTH_CLIENT_ID);
    expect(JSON.stringify(status)).not.toContain(oauthConfig.DEFAULT_OAUTH_CLIENT_SECRET);
  });

  it('prefers settings over builtin and env over settings', () => {
    setSettings({ 'github.oauthClientId': ' settings-id ', 'github.oauthClientSecret': ' settings-secret ' });
    expect(oauthConfig.resolveGithubOAuthConfig(db)).toEqual({
      clientId: 'settings-id',
      clientSecret: 'settings-secret',
      source: 'settings',
    });
    expect(oauthConfig.getGithubOAuthStatus(db)).toMatchObject({ configured: true, source: 'settings' });

    process.env[ENV_ID] = ' env-id ';
    process.env[ENV_SECRET] = 'env-secret';
    expect(oauthConfig.resolveGithubOAuthConfig(db)).toEqual({
      clientId: 'env-id',
      clientSecret: 'env-secret',
      source: 'env',
    });
  });

  it('treats blank env values as unset and falls back to settings', () => {
    setSettings({ 'github.oauthClientId': 'settings-id', 'github.oauthClientSecret': 'settings-secret' });
    process.env[ENV_ID] = '   ';
    expect(oauthConfig.resolveGithubOAuthConfig(db)).toMatchObject({ clientId: 'settings-id', source: 'settings' });
  });

  it('never exposes configured credential values through the status object', () => {
    process.env[ENV_ID] = 'env-id';
    process.env[ENV_SECRET] = 'super-secret-value';
    const status = auth.getGithubOAuthStatus(db);
    expect(status).toEqual({ configured: true, clientIdConfigured: true, clientSecretConfigured: true, source: 'env' });
    expect(Object.keys(status).sort()).toEqual(['clientIdConfigured', 'clientSecretConfigured', 'configured', 'source']);
    expect(JSON.stringify(status)).not.toContain('super-secret-value');
    expect(JSON.stringify(status)).not.toContain('env-id');
  });
});

describe('browser OAuth authorize URL and token exchange', () => {
  it('builds the authorize URL with the required parameters', () => {
    process.env[ENV_ID] = 'my-client-id';
    const url = new URL(
      auth.buildGithubOAuthAuthorizeUrl(db, { redirectUri: 'http://127.0.0.1:5555/oauth/github/callback', state: 'state-1' }),
    );
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('my-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:5555/oauth/github/callback');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('scope')).toBe('repo read:user user:email read:org notifications');
  });

  it('uses the built-in client id when env is absent', () => {
    const url = new URL(
      auth.buildGithubOAuthAuthorizeUrl(db, { redirectUri: 'http://127.0.0.1/cb', state: 's' }),
    );
    expect(url.searchParams.get('client_id')).toBe(oauthConfig.DEFAULT_OAUTH_CLIENT_ID);
  });

  it('exchanges the code with client_id, client_secret, code and redirect_uri', async () => {
    process.env[ENV_ID] = 'my-client-id';
    process.env[ENV_SECRET] = 'my-client-secret';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ access_token: 'gho_token' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const token = await auth.exchangeGithubOAuthCode(db, { code: 'code-1', redirectUri: 'http://127.0.0.1:5555/oauth/github/callback' });
    expect(token).toBe('gho_token');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://github.com/login/oauth/access_token');
    expect(init.method).toBe('POST');
    const body = new URLSearchParams(String(init.body));
    expect(body.get('client_id')).toBe('my-client-id');
    expect(body.get('client_secret')).toBe('my-client-secret');
    expect(body.get('code')).toBe('code-1');
    expect(body.get('redirect_uri')).toBe('http://127.0.0.1:5555/oauth/github/callback');
  });

  it('maps GitHub token exchange errors to stable codes', async () => {
    process.env[ENV_ID] = 'my-client-id';
    process.env[ENV_SECRET] = 'my-client-secret';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'bad_verification_code' }), { status: 200 })),
    );
    await expect(auth.exchangeGithubOAuthCode(db, { code: 'bad', redirectUri: 'http://127.0.0.1/cb' })).rejects.toMatchObject({
      code: 'github_oauth_bad_code',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'incorrect_client_credentials' }), { status: 200 })),
    );
    await expect(auth.exchangeGithubOAuthCode(db, { code: 'bad', redirectUri: 'http://127.0.0.1/cb' })).rejects.toMatchObject({
      code: 'github_oauth_bad_credentials',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'redirect_uri_mismatch', error_description: 'Redirect mismatch' }), { status: 400 })),
    );
    await expect(auth.exchangeGithubOAuthCode(db, { code: 'bad', redirectUri: 'http://127.0.0.1/cb' })).rejects.toMatchObject({
      code: 'github_oauth_redirect_uri_invalid',
      status: 400,
      message: expect.stringContaining('GitHub rejected the OAuth redirect URI'),
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    await expect(auth.exchangeGithubOAuthCode(db, { code: 'bad', redirectUri: 'http://127.0.0.1/cb' })).rejects.toMatchObject({
      code: 'github_network_error',
    });
  });

  it('exchanges the code with the built-in credentials when env is absent', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ access_token: 'gho_builtin' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const token = await auth.exchangeGithubOAuthCode(db, { code: 'code-1', redirectUri: 'http://127.0.0.1/cb' });
    expect(token).toBe('gho_builtin');
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = new URLSearchParams(String(init.body));
    expect(body.get('client_id')).toBe(oauthConfig.DEFAULT_OAUTH_CLIENT_ID);
    expect(body.get('client_secret')).toBe(oauthConfig.DEFAULT_OAUTH_CLIENT_SECRET);
  });
});

describe('OAuth callback server', () => {
  it('resolves with the code and state on a successful callback', async () => {
    const server = await callbackServer.startOAuthCallbackServer();
    try {
      const pending = server.waitForCallback(5000);
      const response = await fetch(`${server.redirectUri}?code=abc&state=xyz`);
      expect(response.status).toBe(200);
      await expect(pending).resolves.toEqual({ code: 'abc', state: 'xyz', error: null, errorDescription: null });
    } finally {
      await server.close();
    }
  });

  it('returns the provider error when GitHub denies access', async () => {
    const server = await callbackServer.startOAuthCallbackServer();
    try {
      const pending = server.waitForCallback(5000);
      const response = await fetch(`${server.redirectUri}?error=access_denied&error_description=User+denied`);
      expect(response.status).toBe(400);
      await expect(pending).resolves.toEqual({
        code: null,
        state: null,
        error: 'access_denied',
        errorDescription: 'User denied',
      });
    } finally {
      await server.close();
    }
  });

  it('times out when no callback arrives', async () => {
    const server = await callbackServer.startOAuthCallbackServer();
    try {
      const result = await server.waitForCallback(50);
      expect(result).toMatchObject({ code: null, error: 'timeout' });
    } finally {
      await server.close();
    }
  });

  it('serves 404 for unrelated paths', async () => {
    const server = await callbackServer.startOAuthCallbackServer();
    try {
      const response = await fetch(`${server.redirectUri.replace('/oauth/github/callback', '/other')}`);
      expect(response.status).toBe(404);
    } finally {
      await server.close();
    }
  });
});

describe('account OAuth commands', () => {
  function createRegistry() {
    const handlers = new Map<string, (params: Record<string, unknown>) => unknown>();
    return {
      registry: {
        has: (type: string) => handlers.has(type),
        register: (type: string, handler: (params: Record<string, unknown>) => unknown) => handlers.set(type, handler),
      } as unknown as import('../src/registry').CommandRegistry,
      invoke: async (type: string, params: Record<string, unknown> = {}) => handlers.get(type)?.(params),
      handlers,
    };
  }

  it('registers github_oauth_config and returns status without secret values', async () => {
    setSettings({ 'github.oauthClientId': 'settings-id', 'github.oauthClientSecret': 'settings-secret' });
    const { registry, invoke } = createRegistry();
    accounts.registerCommands(registry, { db, broadcast: () => undefined });

    expect(sharedAccounts.ACCOUNT_COMMANDS.githubOAuthConfig).toBe('github_oauth_config');
    const status = await invoke('github_oauth_config');
    expect(status).toMatchObject({ configured: true, clientIdConfigured: true, clientSecretConfigured: true, source: 'settings' });
    expect(JSON.stringify(status)).not.toContain('settings-secret');
    expect(JSON.stringify(status)).not.toContain('settings-id');
  });

  it('starts github_oauth_start with the built-in app when no env is set', async () => {
    const { registry, invoke } = createRegistry();
    accounts.registerCommands(registry, { db, broadcast: () => undefined });
    const started = (await invoke('github_oauth_start', {})) as { authorizeUrl: string };
    expect(new URL(started.authorizeUrl).searchParams.get('client_id')).toBe(oauthConfig.DEFAULT_OAUTH_CLIENT_ID);
    expect(await invoke('cancel_github_auth')).toEqual({ cancelled: true });
  });

  it('is safe to start and cancel repeatedly and logout cleans up the flow', async () => {
    process.env[ENV_ID] = 'env-id';
    process.env[ENV_SECRET] = 'env-secret';
    const { registry, invoke } = createRegistry();
    accounts.registerCommands(registry, { db, broadcast: () => undefined });

    const first = (await invoke('github_oauth_start', {})) as { redirectUri: string; state: string };
    const second = (await invoke('github_oauth_start', {})) as { redirectUri: string; state: string };
    expect(second.state).not.toBe(first.state);
    expect(await invoke('github_oauth_status')).toMatchObject({ status: 'pending' });

    expect(await invoke('cancel_github_auth')).toEqual({ cancelled: true });
    expect(await invoke('cancel_github_auth')).toEqual({ cancelled: false });
    expect(await invoke('github_oauth_status')).toEqual({ status: 'idle' });

    await invoke('github_oauth_start', {});
    expect(await invoke('logout_github')).toEqual({ ok: true });
    expect(await invoke('github_oauth_status')).toEqual({ status: 'idle' });
  });
});
