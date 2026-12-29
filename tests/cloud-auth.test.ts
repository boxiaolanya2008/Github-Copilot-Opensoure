import { describe, expect, it } from 'vitest';
import {
  CloudClientError,
  buildAuthUrl,
  exchangeTicket,
  fetchMe,
  normalizeCloudBaseUrl,
  resolveCloudBaseUrl,
  type CloudFetch,
} from '../backend/src/cloud/client';

interface RecordedCall {
  url: string;
  init?: RequestInit;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function recordingFetch(responder: (call: RecordedCall) => Response | Promise<Response>) {
  const calls: RecordedCall[] = [];
  const fetchImpl: CloudFetch = async (url, init) => {
    const call = { url, init };
    calls.push(call);
    return responder(call);
  };
  return { calls, fetchImpl };
}

describe('cloud base URL and auth URL', () => {
  it('uses http://kcool.work by default and builds the encoded return URL', () => {
    expect(resolveCloudBaseUrl(undefined, {})).toBe('http://kcool.work');
    expect(buildAuthUrl({ baseUrl: null })).toBe('http://kcool.work/index.php?return=myapp%3A%2F%2Fauth');
  });

  it('prefers CLOUD_API_BASE over the stored setting and the default, preserving plain http', () => {
    expect(resolveCloudBaseUrl('http://setting.local:8080/', { CLOUD_API_BASE: 'http://env.local:9000' })).toBe('http://env.local:9000');
    expect(resolveCloudBaseUrl('http://setting.local:8080/', {})).toBe('http://setting.local:8080');
    expect(buildAuthUrl('http://setting.local:8080')).toBe('http://setting.local:8080/index.php?return=myapp%3A%2F%2Fauth');
  });

  it('rejects non-http base URLs and malformed values', () => {
    expect(() => normalizeCloudBaseUrl('ftp://kcool.work')).toThrowError(CloudClientError);
    try {
      normalizeCloudBaseUrl('not a url');
    } catch (err) {
      expect(err).toBeInstanceOf(CloudClientError);
      expect((err as CloudClientError).code).toBe('invalid_base_url');
      return;
    }
    expect.unreachable('expected invalid base URL to throw');
  });
});

describe('exchangeTicket', () => {
  it('POSTs the ticket as JSON to /api/token.php and returns the top-level token', async () => {
    const { calls, fetchImpl } = recordingFetch(() => jsonResponse({ token: 'sess-123', expires_at: '2030-01-01T00:00:00Z' }));
    const result = await exchangeTicket('  ticket-abc  ', { baseUrl: 'http://kcool.work/', fetchImpl });
    expect(result).toEqual({ token: 'sess-123', expiresAt: '2030-01-01T00:00:00Z', baseUrl: 'http://kcool.work' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://kcool.work/api/token.php');
    expect(calls[0].init?.method).toBe('POST');
    expect((calls[0].init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ ticket: 'ticket-abc' });
  });

  it('accepts a {data:{token}} wrapper', async () => {
    const { fetchImpl } = recordingFetch(() => jsonResponse({ ok: true, data: { token: 'wrapped-token', expiresAt: '2031-02-03T04:05:06Z' } }));
    const result = await exchangeTicket('ticket-wrapped', { fetchImpl, baseUrl: 'http://localhost:4545' });
    expect(result.token).toBe('wrapped-token');
    expect(result.expiresAt).toBe('2031-02-03T04:05:06Z');
    expect(result.baseUrl).toBe('http://localhost:4545');
  });

  it('rejects an empty ticket without making a request', async () => {
    const { calls, fetchImpl } = recordingFetch(() => jsonResponse({ token: 'never' }));
    await expect(exchangeTicket('   ', { fetchImpl })).rejects.toMatchObject({ code: 'ticket_invalid' });
    expect(calls).toHaveLength(0);
  });

  it('maps HTTP ticket errors to coded CloudClientError values', async () => {
    const expired = recordingFetch(() => jsonResponse({ ok: false, error: 'ticket_expired', message: 'Ticket expired' }, 400));
    await expect(exchangeTicket('t', { fetchImpl: expired.fetchImpl })).rejects.toMatchObject({
      name: 'CloudClientError',
      code: 'ticket_expired',
      status: 400,
    });

    const invalid = recordingFetch(() => jsonResponse({ error: 'ticket_invalid' }, 400));
    await expect(exchangeTicket('t', { fetchImpl: invalid.fetchImpl })).rejects.toMatchObject({ code: 'ticket_invalid' });

    const plainText = recordingFetch(() => new Response('bad ticket', { status: 400 }));
    await expect(exchangeTicket('t', { fetchImpl: plainText.fetchImpl })).rejects.toMatchObject({ code: 'ticket_invalid', status: 400 });

    const unavailable = recordingFetch(() => new Response('upstream down', { status: 502 }));
    await expect(exchangeTicket('t', { fetchImpl: unavailable.fetchImpl })).rejects.toMatchObject({ code: 'cloud_unavailable', status: 502 });
  });

  it('maps a 200 body carrying an error code and a missing token', async () => {
    const coded = recordingFetch(() => jsonResponse({ ok: false, error: { code: 'ticket_expired', message: 'gone' } }));
    await expect(exchangeTicket('t', { fetchImpl: coded.fetchImpl })).rejects.toMatchObject({ code: 'ticket_expired' });

    const empty = recordingFetch(() => jsonResponse({ ok: true, data: {} }));
    await expect(exchangeTicket('t', { fetchImpl: empty.fetchImpl })).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('supports a fetch double that only implements json()', async () => {
    const fetchImpl = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ token: 'from-json-helper' }),
    })) as unknown as CloudFetch;
    await expect(exchangeTicket('t', { fetchImpl })).resolves.toMatchObject({ token: 'from-json-helper' });
  });
});

describe('fetchMe', () => {
  it('sends Authorization: Bearer and normalizes a wrapped user payload', async () => {
    const { calls, fetchImpl } = recordingFetch(() =>
      jsonResponse({
        data: {
          user: {
            id: 7,
            login: 'octocat',
            name: 'The Octocat',
            email: 'octo@example.com',
            avatar_url: 'http://kcool.work/avatar/7.png',
            html_url: 'http://kcool.work/octocat',
          },
        },
      }),
    );
    const user = await fetchMe('sess-123', { fetchImpl, baseUrl: 'http://kcool.work/' });
    expect(user).toEqual({
      id: 7,
      login: 'octocat',
      name: 'The Octocat',
      email: 'octo@example.com',
      avatarUrl: 'http://kcool.work/avatar/7.png',
      htmlUrl: 'http://kcool.work/octocat',
    });
    expect(calls[0].url).toBe('http://kcool.work/api/me.php');
    expect(calls[0].init?.method).toBe('GET');
    expect((calls[0].init?.headers as Record<string, string>)['Authorization']).toBe('Bearer sess-123');
  });

  it('accepts an unwrapped user payload with camelCase fields', async () => {
    const { fetchImpl } = recordingFetch(() => jsonResponse({ id: 'u-1', username: 'alice', avatarUrl: 'http://kcool.work/a.png' }));
    await expect(fetchMe('tok', { fetchImpl })).resolves.toEqual({ id: 'u-1', login: 'alice', avatarUrl: 'http://kcool.work/a.png' });
  });

  it('maps 401 to unauthorized and missing token to not_authenticated', async () => {
    const unauthorized = recordingFetch(() => jsonResponse({ error: 'unauthorized' }, 401));
    await expect(fetchMe('bad', { fetchImpl: unauthorized.fetchImpl })).rejects.toMatchObject({ code: 'unauthorized', status: 401 });

    const { calls, fetchImpl } = recordingFetch(() => jsonResponse({ login: 'never' }));
    await expect(fetchMe('  ', { fetchImpl })).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(calls).toHaveLength(0);
  });

  it('rejects a profile payload without a user', async () => {
    const { fetchImpl } = recordingFetch(() => jsonResponse({ ok: true, data: {} }));
    await expect(fetchMe('tok', { fetchImpl })).rejects.toMatchObject({ code: 'invalid_response' });
  });
});

describe('network failures and timeouts', () => {
  it('maps a fetch rejection to network_error with the target URL', async () => {
    const fetchImpl: CloudFetch = async () => {
      throw new TypeError('fetch failed');
    };
    await expect(exchangeTicket('ticket', { fetchImpl, baseUrl: 'http://127.0.0.1:1' })).rejects.toMatchObject({
      code: 'network_error',
      message: expect.stringContaining('http://127.0.0.1:1/api/token.php'),
    });
  });

  it('aborts after timeoutMs and maps to timeout', async () => {
    const fetchImpl: CloudFetch = (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    await expect(exchangeTicket('ticket', { fetchImpl, timeoutMs: 10 })).rejects.toMatchObject({ code: 'timeout' });
  });
});
