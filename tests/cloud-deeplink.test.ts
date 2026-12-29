import { beforeEach, describe, expect, it } from 'vitest';
import {
  CLOUD_AUTH_BROADCAST_CHANNEL,
  CLOUD_AUTH_DEEP_LINK_EVENT,
  CLOUD_AUTH_SCHEME,
  CLOUD_AUTH_STORAGE_KEY,
  extractCloudAuthTicket,
  parseCloudAuthCallback,
  registerCloudAuthDeepLink,
  resetCloudAuthDeepLinkDedupe,
  type CloudAuthCallback,
} from '../frontend/src/features/cloudAuth/deepLink';

describe('parseCloudAuthCallback', () => {
  it('extracts ticket from the myapp://auth deep link', () => {
    const callback = parseCloudAuthCallback('myapp://auth?ticket=abc');
    expect(callback).toEqual({
      ticket: 'abc',
      code: null,
      state: null,
      rawUrl: 'myapp://auth?ticket=abc',
    });
  });

  it('extracts ticket and state from the myapp://auth/callback deep link', () => {
    const callback = parseCloudAuthCallback('myapp://auth/callback?ticket=abc&state=state-123');
    expect(callback).toEqual({
      ticket: 'abc',
      code: null,
      state: 'state-123',
      rawUrl: 'myapp://auth/callback?ticket=abc&state=state-123',
    });
  });

  it('keeps the /callback path and state when the ticket is percent-encoded', () => {
    const callback = parseCloudAuthCallback('myapp://auth/callback?state=s%2F1&ticket=t%2B1%3D');
    expect(callback?.ticket).toBe('t+1=');
    expect(callback?.state).toBe('s/1');
  });

  it('extracts code and state from an auth callback', () => {
    const callback = parseCloudAuthCallback('myapp://auth?code=x&state=y');
    expect(callback?.ticket).toBeNull();
    expect(callback?.code).toBe('x');
    expect(callback?.state).toBe('y');
  });

  it('keeps ticket, code and state together with extra parameters', () => {
    const callback = parseCloudAuthCallback('myapp://auth?ticket=t%2B1%3D&code=xyz&state=s1&return=%2Fcloud&empty=');
    expect(callback?.ticket).toBe('t+1=');
    expect(callback?.code).toBe('xyz');
    expect(callback?.state).toBe('s1');
  });

  it('decodes percent-encoded ticket values and trims whitespace', () => {
    expect(parseCloudAuthCallback('myapp://auth?ticket=%20a%20b%2Fc%20')?.ticket).toBe('a b/c');
  });

  it('accepts a bare query string produced by a browser popup', () => {
    const callback = parseCloudAuthCallback('?ticket=popup-ticket&state=st');
    expect(callback?.ticket).toBe('popup-ticket');
    expect(callback?.state).toBe('st');
  });

  it('accepts the kcool.work index.php callback over http without forcing https', () => {
    const callback = parseCloudAuthCallback('http://kcool.work/index.php?code=abc&state=xyz');
    expect(callback?.code).toBe('abc');
    expect(callback?.state).toBe('xyz');
  });

  it('rejects URLs without ticket or code', () => {
    expect(parseCloudAuthCallback('myapp://auth?state=only')).toBeNull();
    expect(parseCloudAuthCallback('myapp://auth')).toBeNull();
  });

  it('rejects invalid, empty and non-auth inputs without throwing', () => {
    expect(parseCloudAuthCallback('')).toBeNull();
    expect(parseCloudAuthCallback('   ')).toBeNull();
    expect(parseCloudAuthCallback('not a url')).toBeNull();
    expect(parseCloudAuthCallback('myapp://settings?ticket=abc')).toBeNull();
    expect(parseCloudAuthCallback('ftp://kcool.work/index.php?code=abc')).toBeNull();
    expect(parseCloudAuthCallback('https://example.com/other?code=abc')).toBeNull();
  });

  it('accepts the /auth path and is case-insensitive on the scheme', () => {
    expect(parseCloudAuthCallback('https://kcool.work/auth?ticket=abc')?.ticket).toBe('abc');
    expect(parseCloudAuthCallback('MYAPP://AUTH?ticket=upper')?.ticket).toBe('upper');
  });

  it('exposes the auth scheme constant', () => {
    expect(CLOUD_AUTH_SCHEME).toBe('myapp');
  });
});

describe('extractCloudAuthTicket', () => {
  it('extracts ticket from deep links and query strings', () => {
    expect(extractCloudAuthTicket('myapp://auth?ticket=abc')).toBe('abc');
    expect(extractCloudAuthTicket('myapp://auth/callback?ticket=abc&state=s1')).toBe('abc');
    expect(extractCloudAuthTicket('  myapp://auth?ticket=abc  ')).toBe('abc');
    expect(extractCloudAuthTicket('?ticket=from-query')).toBe('from-query');
    expect(extractCloudAuthTicket('?return=myapp://auth/callback&ticket=abc&state=s1')).toBe('abc');
  });

  it('accepts a raw pasted ticket token', () => {
    expect(extractCloudAuthTicket('raw_ticket-123')).toBe('raw_ticket-123');
    expect(extractCloudAuthTicket('abc.def~ghi+/=')).toBe('abc.def~ghi+/=');
  });

  it('returns null for code-only callbacks and unusable input', () => {
    expect(extractCloudAuthTicket('myapp://auth?code=x&state=y')).toBeNull();
    expect(extractCloudAuthTicket('')).toBeNull();
    expect(extractCloudAuthTicket('   ')).toBeNull();
    expect(extractCloudAuthTicket('myapp://other?ticket=abc')).toBeNull();
    expect(extractCloudAuthTicket('has space')).toBeNull();
  });
});

describe('registerCloudAuthDeepLink', () => {
  beforeEach(() => {
    resetCloudAuthDeepLinkDedupe();
  });

  it('consumes ticket from the initial location query', () => {
    const received: CloudAuthCallback[] = [];
    const dispose = registerCloudAuthDeepLink({
      onCallback: (callback) => received.push(callback),
      window: null,
      storage: null,
      location: { pathname: '/sign-in', search: '?ticket=from-location' } as unknown as Location,
    });
    expect(received.map((item) => item.ticket)).toEqual(['from-location']);
    dispose();
  });

  it('dedupes callbacks that arrive twice within the dedupe window', () => {
    const received: CloudAuthCallback[] = [];
    const listeners = new Map<string, (event: unknown) => void>();
    const fakeWindow = {
      addEventListener(type: string, handler: (event: { detail?: unknown }) => void) {
        listeners.set(type, handler);
      },
      removeEventListener(type: string) {
        listeners.delete(type);
      },
    };
    const dispose = registerCloudAuthDeepLink({
      onCallback: (callback) => received.push(callback),
      window: fakeWindow as unknown as Parameters<typeof registerCloudAuthDeepLink>[0]['window'],
      storage: null,
      location: null,
      consumeInitialLocation: false,
      dedupeWindowMs: 60_000,
    });
    expect(listeners.has(CLOUD_AUTH_DEEP_LINK_EVENT)).toBe(true);
    const handler = listeners.get(CLOUD_AUTH_DEEP_LINK_EVENT);
    handler?.({ detail: 'myapp://auth?ticket=dup' });
    handler?.({ detail: { url: 'myapp://auth?ticket=dup' } });
    expect(received).toHaveLength(1);
    expect(received[0]?.ticket).toBe('dup');
    dispose();
    expect(listeners.size).toBe(0);
  });

  it('uses the documented storage key name', () => {
    expect(CLOUD_AUTH_STORAGE_KEY).toBe('myapp:auth:callback');
    expect(CLOUD_AUTH_BROADCAST_CHANNEL).toBe('myapp-auth');
  });
});
