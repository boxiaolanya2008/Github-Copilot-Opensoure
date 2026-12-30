import { afterEach, describe, expect, it } from 'vitest';
import { request, type ClientRequest, type IncomingHttpHeaders } from 'node:http';
import { CommandRegistry } from '../src/registry';
import { startServer, type RunningServer, type ServerOptions } from '../src/server';
import { SSE_EVENT_NAME, SSE_PATHS } from '../src/sse';

const TOKEN = 'sse-test-token';

interface SseEvent {
  id: string | null;
  event: string | null;
  data: string;
}

class SseClient {
  status = 0;
  headers: IncomingHttpHeaders = {};
  raw = '';
  body = '';
  events: SseEvent[] = [];
  ended = false;
  private readonly req: ClientRequest;
  private buffer = '';
  private readonly waiters: Array<() => void> = [];

  constructor(port: number, path: string, headers: Record<string, string> = {}) {
    this.req = request({ host: '127.0.0.1', port, path, method: 'GET', headers, agent: false }, (res) => {
      this.status = res.statusCode ?? 0;
      this.headers = res.headers;
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => this.onData(chunk));
      res.on('end', () => {
        this.ended = true;
        this.wake();
      });
      res.on('close', () => {
        this.ended = true;
        this.wake();
      });
    });
    this.req.on('error', () => undefined);
    this.req.end();
  }

  private onData(chunk: string): void {
    this.raw += chunk;
    if (this.status !== 200) {
      this.body += chunk;
      this.wake();
      return;
    }
    this.buffer += chunk;
    let boundary = this.buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const block = this.buffer.slice(0, boundary);
      this.buffer = this.buffer.slice(boundary + 2);
      const event = this.parseBlock(block);
      if (event) {
        this.events.push(event);
        this.wake();
      }
      boundary = this.buffer.indexOf('\n\n');
    }
    this.wake();
  }

  private parseBlock(block: string): SseEvent | null {
    const event: SseEvent = { id: null, event: null, data: '' };
    const dataLines: string[] = [];
    let hasField = false;
    for (const line of block.split('\n')) {
      if (line.startsWith(':') || line.startsWith('retry:')) continue;
      const separator = line.indexOf(':');
      if (separator === -1) continue;
      const field = line.slice(0, separator);
      const value = line.slice(separator + 1).replace(/^ /, '');
      if (field === 'id') {
        event.id = value;
        hasField = true;
      } else if (field === 'event') {
        event.event = value;
        hasField = true;
      } else if (field === 'data') {
        dataLines.push(value);
        hasField = true;
      }
    }
    if (!hasField) return null;
    event.data = dataLines.join('\n');
    return event;
  }

  private wake(): void {
    for (const resolve of this.waiters.splice(0)) resolve();
  }

  waitFor(predicate: (client: SseClient) => boolean, timeoutMs = 2000): Promise<void> {
    if (predicate(this)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`SSE wait timed out; raw=${JSON.stringify(this.raw)}`)), timeoutMs);
      const check = () => {
        if (predicate(this)) {
          clearTimeout(timer);
          resolve();
        } else {
          this.waiters.push(check);
        }
      };
      this.waiters.push(check);
    });
  }

  waitForEvents(count: number, timeoutMs = 2000): Promise<SseEvent[]> {
    return this.waitFor((client) => client.events.length >= count, timeoutMs).then(() => this.events.slice(0, count));
  }

  waitForRaw(fragment: string, timeoutMs = 2000): Promise<void> {
    return this.waitFor((client) => client.raw.includes(fragment), timeoutMs);
  }

  close(): void {
    this.req.destroy();
  }
}

const servers: RunningServer[] = [];
const clients: SseClient[] = [];

async function boot(overrides: Partial<ServerOptions> = {}): Promise<RunningServer> {
  const server = await startServer({ port: 0, token: TOKEN, registry: new CommandRegistry(), ...overrides });
  servers.push(server);
  return server;
}

function open(server: RunningServer, path: string, headers: Record<string, string> = {}): SseClient {
  const client = new SseClient(server.port, path, headers);
  clients.push(client);
  return client;
}

function query(server: RunningServer, path: string, headers: Record<string, string> = {}): SseClient {
  const separator = path.includes('?') ? '&' : '?';
  return open(server, `${path}${separator}token=${encodeURIComponent(TOKEN)}`, headers);
}

afterEach(async () => {
  for (const client of clients.splice(0)) client.close();
  for (const server of servers.splice(0)) await server.close();
});

describe('SSE event stream', () => {
  it('serves text/event-stream on /events and /sse with retry and connected comment', async () => {
    const server = await boot();
    for (const path of SSE_PATHS) {
      const client = query(server, path);
      await client.waitFor((c) => c.status === 200 && c.raw.includes(': connected'));
      expect(client.status).toBe(200);
      expect(String(client.headers['content-type'])).toContain('text/event-stream');
      expect(String(client.headers['cache-control'])).toContain('no-cache');
      expect(client.headers['access-control-allow-origin']).toBe('*');
      expect(String(client.headers['access-control-allow-headers'])).toContain('Last-Event-ID');
      expect(client.raw).toContain('retry: 3000');
      expect(server.sseConnectionCount()).toBeGreaterThanOrEqual(1);
    }
  });

  it('pushes broadcast events as id/event/data frames', async () => {
    const server = await boot();
    const client = query(server, '/events');
    await client.waitFor((c) => c.status === 200 && c.raw.includes(': connected'));

    const first = { type: 'session_event', session_id: 's1', event: { kind: 'output', delta: 'hi' } };
    const second = { type: 'session_resumed', session_id: 's1' };
    server.broadcast(first);
    server.broadcast(second);

    const events = await client.waitForEvents(2);
    expect(events[0].event).toBe(SSE_EVENT_NAME);
    expect(events[0].id).toBe('1');
    expect(JSON.parse(events[0].data)).toEqual(first);
    expect(events[1].event).toBe(SSE_EVENT_NAME);
    expect(events[1].id).toBe('2');
    expect(JSON.parse(events[1].data)).toEqual(second);
    expect(client.raw).toContain('id: 1\nevent: server_event\ndata: ');
  });

  it('rejects missing or invalid tokens with 401 and accepts Authorization Bearer', async () => {
    const server = await boot();

    const missing = open(server, '/events');
    await missing.waitFor((c) => c.status !== 0 && c.ended);
    expect(missing.status).toBe(401);
    expect(missing.headers['access-control-allow-origin']).toBe('*');
    expect(JSON.parse(missing.body)).toMatchObject({ error: 'Invalid or missing token', error_code: 'unauthorized' });

    const wrong = query(server, '/sse?token=wrong');
    await wrong.waitFor((c) => c.status !== 0 && c.ended);
    expect(wrong.status).toBe(401);

    const bearer = open(server, '/events', { Authorization: `Bearer ${TOKEN}` });
    await bearer.waitFor((c) => c.status === 200 && c.raw.includes(': connected'));
    expect(bearer.status).toBe(200);
    expect(server.sseConnectionCount()).toBe(1);
  });

  it('answers CORS preflight for cross-origin EventSource/fetch clients', async () => {
    const server = await boot();
    const preflight = await new Promise<{ status: number; headers: IncomingHttpHeaders }>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: server.port,
          path: `/events?token=${TOKEN}`,
          method: 'OPTIONS',
          headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Headers': 'last-event-id' },
          agent: false,
        },
        (res) => {
          res.resume();
          res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers }));
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('*');
    expect(String(preflight.headers['access-control-allow-headers'])).toContain('Last-Event-ID');
    expect(String(preflight.headers['access-control-allow-methods'])).toContain('GET');
  });

  it('returns 405 for non-GET and 404 for unknown paths', async () => {
    const server = await boot();
    const post = await new Promise<number>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: server.port, path: `/events?token=${TOKEN}`, method: 'POST', agent: false }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      });
      req.on('error', reject);
      req.end();
    });
    expect(post).toBe(405);

    const unknown = await new Promise<number>((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: server.port, path: '/nope', method: 'GET', agent: false }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      });
      req.on('error', reject);
      req.end();
    });
    expect(unknown).toBe(404);
  });

  it('replays buffered events after Last-Event-ID and since', async () => {
    const server = await boot();
    const live = query(server, '/events');
    await live.waitFor((c) => c.status === 200 && c.raw.includes(': connected'));
    server.broadcast({ type: 'one' });
    server.broadcast({ type: 'two' });
    server.broadcast({ type: 'three' });
    await live.waitForEvents(3);
    live.close();

    const lastId = query(server, '/events', { 'Last-Event-ID': '1' });
    const replayed = await lastId.waitForEvents(2);
    expect(replayed.map((e) => e.id)).toEqual(['2', '3']);
    expect(replayed.map((e) => JSON.parse(e.data).type)).toEqual(['two', 'three']);

    const since = open(server, `/events?token=${TOKEN}&since=2`);
    const afterSince = await since.waitForEvents(1);
    expect(afterSince[0].id).toBe('3');
    expect(JSON.parse(afterSince[0].data)).toEqual({ type: 'three' });
  });

  it('bounds the replay ring buffer to its configured size', async () => {
    const server = await boot({ sseReplayLimit: 2 });
    for (const type of ['a', 'b', 'c', 'd']) server.broadcast({ type });
    const client = open(server, `/sse?token=${TOKEN}&since=0`);
    const events = await client.waitForEvents(2);
    expect(events.map((e) => JSON.parse(e.data).type)).toEqual(['c', 'd']);
    await client.waitFor((c) => c.raw.includes('"d"'));
    expect(client.events).toHaveLength(2);
  });

  it('sends keep-alive comment heartbeats', async () => {
    const server = await boot({ sseHeartbeatMs: 30 });
    const client = query(server, '/events');
    await client.waitForRaw(': keep-alive', 2000);
    expect(client.status).toBe(200);
  });

  it('removes subscribers on disconnect and stops writing', async () => {
    const server = await boot();
    const client = query(server, '/events');
    await client.waitFor((c) => c.status === 200 && c.raw.includes(': connected'));
    expect(server.sseConnectionCount()).toBe(1);
    client.close();
    await client.waitFor(() => true);
    const deadline = Date.now() + 2000;
    while (server.sseConnectionCount() !== 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(server.sseConnectionCount()).toBe(0);
    expect(() => server.broadcast({ type: 'after_disconnect' })).not.toThrow();
  });

  it('delivers broadcast events to SSE subscribers sharing the HTTP/WS port', async () => {
    const server = await boot();
    const sseClient = query(server, '/events');
    await sseClient.waitFor((c) => c.status === 200 && c.raw.includes(': connected'));
    server.broadcast({ type: 'shared_event', n: 7 });
    const events = await sseClient.waitForEvents(1);
    expect(JSON.parse(events[0].data)).toEqual({ type: 'shared_event', n: 7 });
    await sseClient.waitFor((c) => c.events.length === 1);
  });
});
