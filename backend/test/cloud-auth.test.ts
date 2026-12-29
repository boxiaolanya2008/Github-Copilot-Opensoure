import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import type { CloudUser } from '../../shared/src/domain/cloud';
import type { BrowserChildProcess } from '../src/cloud/browser';

const kvStore = vi.hoisted(() => new Map<string, string>());

// Vite 6 strips the node: prefix and cannot resolve node:sqlite inside vitest, so the kv helpers are backed by a map.
vi.mock('../src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the cloud store tests');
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

const store = await import('../src/cloud/store');
const browser = await import('../src/cloud/browser');
const deepLink = await import('../src/cloud/deepLink');

const db = {} as DatabaseSync;
const user: CloudUser = { id: 42, login: 'octocat', name: 'The Octocat', email: 'octo@example.com', avatarUrl: 'http://kcool.work/a.png' };

beforeEach(() => {
  kvStore.clear();
});

describe('cloud session store', () => {
  it('saves and reads a session with its account and resolved base URL', () => {
    const saved = store.saveCloudSession(db, { token: 'tok-1', account: user, expiresAt: '2030-01-01T00:00:00Z' });
    expect(saved.token).toBe('tok-1');
    expect(saved.baseUrl).toBe('https://kcool.work');
    expect(saved.expiresAt).toBe('2030-01-01T00:00:00Z');

    const loaded = store.readCloudSession(db, { now: Date.parse('2029-12-31T00:00:00Z') });
    expect(loaded).not.toBeNull();
    expect(loaded?.account).toEqual(user);
    expect(loaded?.token).toBe('tok-1');
  });

  it('stores the session under the cloud_session kv key and survives a roundtrip as JSON', () => {
    store.saveCloudSession(db, { token: 'tok-kv', account: user, baseUrl: 'http://localhost:4999/' });
    const raw = kvStore.get(store.CLOUD_SESSION_KV_KEY);
    expect(raw).toBeDefined();
    expect(JSON.parse(raw as string)).toMatchObject({ token: 'tok-kv', baseUrl: 'http://localhost:4999' });
  });

  it('hides expired sessions from readCloudSession and getCloudStatus', () => {
    const expiresAt = '2025-01-01T00:00:00Z';
    store.saveCloudSession(db, { token: 'old', account: user, expiresAt });
    expect(store.readCloudSession(db, { now: Date.parse('2024-12-31T23:59:59Z') })?.token).toBe('old');
    expect(store.readCloudSession(db, { now: Date.parse('2025-01-02T00:00:00Z') })).toBeNull();

    const expiredStatus = store.getCloudStatus(db, { now: Date.parse('2025-01-02T00:00:00Z'), env: {} });
    expect(expiredStatus.authenticated).toBe(false);
    expect(expiredStatus.expiresAt).toBeNull();

    const liveStatus = store.getCloudStatus(db, { now: Date.parse('2024-12-31T00:00:00Z'), env: {} });
    expect(liveStatus.authenticated).toBe(true);
    expect(liveStatus.user).toEqual(user);
    expect(liveStatus.account).toEqual(user);
    expect(liveStatus.expiresAt).toBe(expiresAt);
  });

  it('reports signed-out status with the resolved base URL', () => {
    const status = store.getCloudStatus(db, { env: {} });
    expect(status).toEqual({ authenticated: false, user: null, account: null, baseUrl: 'https://kcool.work', expiresAt: null });
  });

  it('clears a stored session', () => {
    store.saveCloudSession(db, { token: 'tok', account: user });
    expect(store.clearCloudSession(db)).toBe(true);
    expect(store.readCloudSession(db)).toBeNull();
    expect(store.clearCloudSession(db)).toBe(false);
  });

  it('rejects saving an empty token and ignores malformed stored records', () => {
    expect(() => store.saveCloudSession(db, { token: '  ', account: user })).toThrowError(/token/);
    kvStore.set(store.CLOUD_SESSION_KV_KEY, JSON.stringify({ token: '', account: user }));
    expect(store.readCloudSession(db)).toBeNull();
    kvStore.set(store.CLOUD_SESSION_KV_KEY, 'not-json');
    expect(store.readCloudSession(db)).toBeNull();
  });

  it('persists the base URL setting and resolves env > setting > default', () => {
    expect(store.saveCloudBaseUrl(db, ' http://localhost:4545/ ')).toBe('http://localhost:4545');
    expect(store.readCloudBaseUrlSetting(db)).toBe('http://localhost:4545');
    expect(store.resolveDbCloudBaseUrl(db, {})).toBe('http://localhost:4545');
    expect(store.resolveDbCloudBaseUrl(db, { CLOUD_API_BASE: 'http://env.local:8080' })).toBe('http://env.local:8080');
    expect(store.resolveDbCloudBaseUrl(db, { CLOUD_API_BASE: '   ' })).toBe('http://localhost:4545');
    store.saveCloudSession(db, { token: 'tok', account: user, baseUrl: null });
    expect(store.readCloudSession(db)?.baseUrl).toBe('http://localhost:4545');
  });

  it('saves from a shared CloudSession shape', () => {
    const saved = store.saveCloudSessionFromResult(db, { token: 'tok-cloud', account: user, expiresAt: null, baseUrl: 'http://cloud.local' });
    expect(saved.baseUrl).toBe('http://cloud.local');
    expect(store.getCloudStatus(db, { env: {} })).toMatchObject({ authenticated: true, baseUrl: 'http://cloud.local' });
  });

  it('normalizes numeric expiry timestamps', () => {
    const saved = store.saveCloudSession(db, { token: 'tok', account: user, expiresAt: 1893456000 as unknown as string });
    expect(saved.expiresAt).toBe('2030-01-01T00:00:00.000Z');
  });
});

describe('system browser launcher', () => {
  it('builds platform-specific launch commands', () => {
    const win = browser.buildBrowserLaunchCommand('http://kcool.work/index.php?return=myapp%3A%2F%2Fauth', 'win32');
    expect(win.command).toBe('cmd.exe');
    expect(win.args).toEqual(['/d', '/s', '/c', 'start "" "http://kcool.work/index.php?return=myapp%3A%2F%2Fauth"']);
    expect(win.options.windowsVerbatimArguments).toBe(true);

    expect(browser.buildBrowserLaunchCommand('http://kcool.work', 'darwin')).toMatchObject({ command: 'open', args: ['http://kcool.work/'] });
    expect(browser.buildBrowserLaunchCommand('http://kcool.work', 'linux')).toMatchObject({ command: 'xdg-open', args: ['http://kcool.work/'] });
  });

  it('rejects malformed and non-http URLs', () => {
    expect(() => browser.buildBrowserLaunchCommand('not a url', 'linux')).toThrowError(/Invalid URL/);
    expect(() => browser.buildBrowserLaunchCommand('javascript:alert(1)', 'linux')).toThrowError(/http/);
  });

  it('opens the browser via injected spawn and reports success or error', async () => {
    const calls: Array<{ command: string; args: string[] }> = [];
    const okSpawn = (command: string, args: string[]) => {
      calls.push({ command, args });
      const child = new EventEmitter();
      queueMicrotask(() => child.emit('spawn'));
      return child as unknown as BrowserChildProcess;
    };
    const ok = await browser.openSystemBrowser('http://kcool.work/index.php?return=myapp%3A%2F%2Fauth', { platform: 'linux', spawnImpl: okSpawn });
    expect(ok).toEqual({ opened: true, url: 'http://kcool.work/index.php?return=myapp%3A%2F%2Fauth', command: 'xdg-open' });
    expect(calls[0]).toEqual({ command: 'xdg-open', args: ['http://kcool.work/index.php?return=myapp%3A%2F%2Fauth'] });

    const failSpawn = () => {
      const child = new EventEmitter();
      queueMicrotask(() => child.emit('error', new Error('ENOENT')));
      return child as unknown as BrowserChildProcess;
    };
    const failed = await browser.openSystemBrowser('http://kcool.work', { platform: 'darwin', spawnImpl: failSpawn });
    expect(failed).toMatchObject({ opened: false, command: 'open', error: 'ENOENT' });

    const throwingSpawn = () => {
      throw new Error('spawn exploded');
    };
    const thrown = await browser.openSystemBrowser('http://kcool.work', { platform: 'linux', spawnImpl: throwingSpawn });
    expect(thrown).toMatchObject({ opened: false, error: 'spawn exploded' });
  });

  it('returns opened:false instead of throwing for an invalid URL', async () => {
    const result = await browser.openSystemBrowser('not a url', { platform: 'linux' });
    expect(result.opened).toBe(false);
    expect(result.error).toMatch(/Invalid URL/);
  });
});

describe('cloud deep links and single-instance handling', () => {
  it('parses myapp://auth/callback ticket and state', () => {
    expect(deepLink.parseCloudDeepLink('myapp://auth/callback?ticket=t-1&state=s-1')).toEqual({
      ticket: 't-1',
      state: 's-1',
      raw: 'myapp://auth/callback?ticket=t-1&state=s-1',
    });
    expect(deepLink.parseCloudDeepLink('myapp://auth/callback/?state=s-2&ticket=%20t-2%20')).toMatchObject({ ticket: 't-2', state: 's-2' });
    expect(deepLink.parseCloudDeepLink('myapp://auth/callback?ticket=only')).toMatchObject({ ticket: 'only', state: null });
  });

  it('rejects other schemes, paths, and non-string inputs', () => {
    expect(deepLink.parseCloudDeepLink('https://kcool.work/auth/callback?ticket=t&state=s')).toBeNull();
    expect(deepLink.parseCloudDeepLink('myapp://other?ticket=t&state=s')).toBeNull();
    expect(deepLink.parseCloudDeepLink('myapp://auth?ticket=t&state=s')).toBeNull();
    expect(deepLink.parseCloudDeepLink('')).toBeNull();
    expect(deepLink.parseCloudDeepLink(undefined as unknown as string)).toBeNull();
  });

  it('extracts the deep link from an argv list', () => {
    expect(deepLink.extractDeepLinkFromArgv(['electron', '.', '--flag', '"myapp://auth/callback?ticket=t&state=s"'])).toBe(
      'myapp://auth/callback?ticket=t&state=s',
    );
    expect(deepLink.extractDeepLinkFromArgv(['electron', 'myapp://other?ticket=t'])).toBeNull();
    expect(deepLink.extractDeepLinkFromArgv([])).toBeNull();
  });

  it('invokes the callback only when ticket exists and state matches pending state', () => {
    const accepted: Array<{ ticket: string; state: string | null }> = [];
    const rejected: Array<{ reason: string; raw: string }> = [];
    let pending: string | null = 'state-abc';
    const handler = deepLink.createSingleInstanceDeepLinkHandler({
      getPendingState: () => pending,
      callback: (payload) => {
        accepted.push({ ticket: payload.ticket, state: payload.state });
        pending = null;
      },
      onRejected: (reason, raw) => rejected.push({ reason, raw }),
    });

    expect(handler.onOpenUrl('myapp://auth/callback?ticket=t-1&state=wrong')).toBe(false);
    expect(handler.onOpenUrl('myapp://auth/callback?state=state-abc')).toBe(false);
    expect(handler.onOpenUrl('not-a-deep-link')).toBe(false);
    expect(accepted).toHaveLength(0);
    expect(rejected.map((entry) => entry.reason)).toEqual(['state_mismatch', 'missing_ticket', 'invalid_url']);

    expect(handler.onOpenUrl('myapp://auth/callback?ticket=t-1&state=state-abc')).toBe(true);
    expect(accepted).toEqual([{ ticket: 't-1', state: 'state-abc' }]);
    expect(handler.handleInitialArgv()).toBe(false);
  });

  it('handles second-instance argv and initial argv with a static pending state', () => {
    const received: string[] = [];
    const handler = deepLink.createSingleInstanceDeepLinkHandler({
      argv: ['electron', '.', 'myapp://auth/callback?ticket=t-initial&state=s-1'],
      pendingState: 's-1',
      callback: (payload) => {
        received.push(payload.ticket);
      },
    });
    expect(handler.handleInitialArgv()).toBe(true);
    expect(handler.onSecondInstance(['electron', 'myapp://auth/callback?ticket=t-second&state=s-1'])).toBe(true);
    expect(handler.onSecondInstance(['electron', '--no-deep-link'])).toBe(false);
    expect(received).toEqual(['t-initial', 't-second']);
  });

  it('rejects any deep link when no pending state exists', () => {
    const callback = vi.fn();
    const handler = deepLink.createSingleInstanceDeepLinkHandler({ pendingState: null, callback });
    expect(handler.handleUrl('myapp://auth/callback?ticket=t&state=s')).toBe(false);
    expect(callback).not.toHaveBeenCalled();
  });
});
