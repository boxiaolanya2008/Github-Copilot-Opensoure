import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { RESPONSE_FRAME_TYPE, SERVER_HELLO_EVENT, WS_ERROR_CODES, WsCommandError, WsTimeoutError, isFailure } from '@copilot-rebuild/shared';
import { CommandError, CommandRegistry } from '../src/registry';
import { startServer, type RunningServer } from '../src/server';

const TOKEN = 'test-token';

interface CloseInfo {
  code: number;
  reason: string;
}

class TestClient {
  readonly ws: WebSocket;
  readonly closed: Promise<CloseInfo>;
  hello: Record<string, unknown> | null = null;
  private helloWaiters: Array<(frame: Record<string, unknown>) => void> = [];
  private readonly frames: unknown[] = [];
  private readonly waiters: Array<(frame: unknown) => void> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (raw) => {
      const frame = JSON.parse(String(raw)) as unknown;
      if (typeof frame === 'object' && frame !== null && (frame as Record<string, unknown>).type === SERVER_HELLO_EVENT && this.hello === null) {
        const hello = frame as Record<string, unknown>;
        this.hello = hello;
        for (const resolve of this.helloWaiters.splice(0)) resolve(hello);
        return;
      }
      const waiter = this.waiters.shift();
      if (waiter) waiter(frame);
      else this.frames.push(frame);
    });
    this.closed = new Promise((resolve) => {
      this.ws.on('close', (code, reason) => resolve({ code, reason: String(reason) }));
    });
  }

  opened(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
  }

  helloFrame(timeoutMs = 2000): Promise<Record<string, unknown>> {
    if (this.hello) return Promise.resolve(this.hello);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for server_hello')), timeoutMs);
      this.helloWaiters.push((frame) => {
        clearTimeout(timer);
        resolve(frame);
      });
    });
  }

  send(payload: unknown): void {
    this.ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
  }

  next(timeoutMs = 2000): Promise<Record<string, unknown>> {
    const pending = this.frames.shift();
    if (pending !== undefined) return Promise.resolve(pending as Record<string, unknown>);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for a frame')), timeoutMs);
      this.waiters.push((frame) => {
        clearTimeout(timer);
        resolve(frame as Record<string, unknown>);
      });
    });
  }

  async expectNoFrame(waitMs = 120): Promise<void> {
    if (this.frames.length > 0) throw new Error(`Unexpected frame: ${JSON.stringify(this.frames[0])}`);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    if (this.frames.length > 0) throw new Error(`Unexpected frame: ${JSON.stringify(this.frames[0])}`);
  }

  close(): void {
    this.ws.terminate();
  }
}

const servers: RunningServer[] = [];
const clients: TestClient[] = [];

async function boot(registry = new CommandRegistry()): Promise<RunningServer> {
  const server = await startServer({ port: 0, token: TOKEN, registry });
  servers.push(server);
  return server;
}

function connect(server: RunningServer, path = '/ws', token: string | null = TOKEN): TestClient {
  const query = token === null ? '' : `?token=${encodeURIComponent(token)}`;
  const client = new TestClient(`ws://127.0.0.1:${server.port}${path}${query}`);
  clients.push(client);
  return client;
}

afterEach(async () => {
  for (const client of clients.splice(0)) client.close();
  for (const server of servers.splice(0)) await server.close();
});

describe('transport handshake', () => {
  it('accepts the root path and the /ws path with token or ws_token', async () => {
    const registry = new CommandRegistry().register('ping', () => ({ pong: true }));
    const server = await boot(registry);

    for (const suffix of ['/?token=', '/ws?token=', '/?ws_token=', '/ws?ws_token=']) {
      const client = new TestClient(`ws://127.0.0.1:${server.port}${suffix}${TOKEN}`);
      clients.push(client);
      await client.opened();
      client.send({ type: 'ping', request_id: 'r1' });
      expect(await client.next()).toEqual({ type: RESPONSE_FRAME_TYPE, request_id: 'r1', data: { pong: true } });
    }
  });

  it('sends server_hello with connection and instance ids before command responses', async () => {
    const server = await boot();
    const first = connect(server);
    const second = connect(server);
    await Promise.all([first.opened(), second.opened()]);

    const hello = await first.helloFrame();
    expect(hello).toMatchObject({
      type: SERVER_HELLO_EVENT,
      resource_subscription_batch: false,
      frontend_log_level: null,
      local_history_request_fencing: false,
    });
    expect(typeof hello.connection_id).toBe('string');
    expect(typeof hello.instance_id).toBe('string');
    expect(hello.connection_id).not.toBe((await second.helloFrame()).connection_id);
    expect(hello.instance_id).toBe((await second.helloFrame()).instance_id);
  });

  it('rejects a missing token with unauthorized and close code 4401', async () => {
    const server = await boot();
    const client = connect(server, '/ws', null);
    const frame = await client.next();
    expect(frame).toMatchObject({ error_code: WS_ERROR_CODES.unauthorized, data: null });
    expect(typeof frame.error).toBe('string');
    expect(await client.closed).toEqual({ code: 4401, reason: 'unauthorized' });
  });

  it('rejects a wrong token with unauthorized and close code 4401', async () => {
    const server = await boot();
    const client = connect(server, '/', 'wrong-token');
    const frame = await client.next();
    expect(frame.error_code).toBe(WS_ERROR_CODES.unauthorized);
    expect(await client.closed).toEqual({ code: 4401, reason: 'unauthorized' });
  });
});

describe('command dispatch', () => {
  it('unwraps the flat request frame and forwards params without envelope keys', async () => {
    const registry = new CommandRegistry().register('save_note', (params) => ({ saved: params }));
    const server = await boot(registry);
    const client = connect(server);
    await client.opened();

    client.send({ type: 'save_note', request_id: 'req-1', note_id: 'n1', body: 'hello' });
    expect(await client.next()).toEqual({
      type: RESPONSE_FRAME_TYPE,
      request_id: 'req-1',
      data: { saved: { note_id: 'n1', body: 'hello' } },
    });
  });

  it('returns null data when a handler resolves to undefined', async () => {
    const registry = new CommandRegistry().register('noop', () => undefined);
    const server = await boot(registry);
    const client = connect(server);
    await client.opened();

    client.send({ type: 'noop', request_id: 'req-null' });
    expect(await client.next()).toEqual({ type: RESPONSE_FRAME_TYPE, request_id: 'req-null', data: null });
  });

  it('matches concurrent responses to their request ids even when responses arrive out of order', async () => {
    const registry = new CommandRegistry().register('delayed', async (params) => {
      const ms = Number(params.delay);
      await new Promise((resolve) => setTimeout(resolve, ms));
      return { id: params.id };
    });
    const server = await boot(registry);
    const client = connect(server);
    await client.opened();

    client.send({ type: 'delayed', request_id: 'slow', id: 'a', delay: 60 });
    client.send({ type: 'delayed', request_id: 'fast', id: 'b', delay: 5 });
    expect(await client.next()).toEqual({ type: RESPONSE_FRAME_TYPE, request_id: 'fast', data: { id: 'b' } });
    expect(await client.next()).toEqual({ type: RESPONSE_FRAME_TYPE, request_id: 'slow', data: { id: 'a' } });
  });

  it('executes frames without request_id but sends no response', async () => {
    let received: Record<string, unknown> | null = null;
    const registry = new CommandRegistry().register('track_telemetry', (params) => {
      received = params;
      return { ignored: true };
    });
    const server = await boot(registry);
    const client = connect(server);
    await client.opened();

    client.send({ type: 'track_telemetry', event: 'opened' });
    await client.expectNoFrame();
    expect(received).toEqual({ event: 'opened' });
  });
});

describe('error mapping', () => {
  it('maps CommandError fields to the failure envelope', async () => {
    const registry = new CommandRegistry().register('failing', () => {
      throw new CommandError('Quota exceeded', {
        code: 'quota_exceeded',
        publicError: { message: 'Try again later' },
        data: { retryAfter: 30 },
      });
    });
    const server = await boot(registry);
    const client = connect(server);
    await client.opened();

    client.send({ type: 'failing', request_id: 'req-err' });
    expect(await client.next()).toEqual({
      type: RESPONSE_FRAME_TYPE,
      request_id: 'req-err',
      error: 'Quota exceeded',
      error_code: 'quota_exceeded',
      public_error: { message: 'Try again later' },
      data: { retryAfter: 30 },
    });
  });

  it('defaults plain errors to internal_error with null data', async () => {
    const registry = new CommandRegistry().register('boom', () => {
      throw new Error('Something broke');
    });
    const server = await boot(registry);
    const client = connect(server);
    await client.opened();

    client.send({ type: 'boom', request_id: 'req-boom' });
    expect(await client.next()).toEqual({
      type: RESPONSE_FRAME_TYPE,
      request_id: 'req-boom',
      error: 'Something broke',
      error_code: WS_ERROR_CODES.internalError,
      data: null,
    });
  });

  it('reports unknown commands as unknown_command', async () => {
    const server = await boot();
    const client = connect(server);
    await client.opened();

    client.send({ type: 'does_not_exist', request_id: 'req-unknown' });
    const frame = await client.next();
    expect(frame).toMatchObject({
      type: RESPONSE_FRAME_TYPE,
      request_id: 'req-unknown',
      error_code: WS_ERROR_CODES.unknownCommand,
      data: null,
    });
    expect(String(frame.error)).toContain('does_not_exist');
  });

  it('rejects malformed JSON and invalid request frames with bad_request', async () => {
    const server = await boot();
    const client = connect(server);
    await client.opened();

    client.send('{not-json');
    expect(await client.next()).toMatchObject({ error_code: WS_ERROR_CODES.badRequest });

    client.send({ request_id: 'req-invalid' });
    expect(await client.next()).toMatchObject({
      type: RESPONSE_FRAME_TYPE,
      request_id: 'req-invalid',
      error_code: WS_ERROR_CODES.badRequest,
    });

    client.send([1, 2, 3]);
    expect(await client.next()).toMatchObject({ error_code: WS_ERROR_CODES.badRequest });
  });
});

describe('server events', () => {
  it('broadcasts events to every authenticated socket only', async () => {
    const registry = new CommandRegistry().register('emit', (_params, ctx) => {
      ctx.broadcast({ type: 'session_event', session_id: 's1', event: { type: 'assistant.message' } });
      return { emitted: true };
    });
    const server = await boot(registry);
    const first = connect(server);
    const second = connect(server);
    await Promise.all([first.opened(), second.opened()]);

    const unauthorized = connect(server, '/ws', 'bad');
    await unauthorized.closed;

    first.send({ type: 'emit', request_id: 'emit-1' });

    for (const client of [first, second]) {
      const event = await client.next();
      expect(event).toEqual({
        type: 'session_event',
        session_id: 's1',
        event: { type: 'assistant.message' },
      });
    }
    expect(await first.next()).toEqual({ type: RESPONSE_FRAME_TYPE, request_id: 'emit-1', data: { emitted: true } });

    server.broadcast({ type: 'session_resumed', session_id: 's2' });
    expect(await first.next()).toEqual({ type: 'session_resumed', session_id: 's2' });
    expect(await second.next()).toEqual({ type: 'session_resumed', session_id: 's2' });
  });
});

describe('shared protocol helpers', () => {
  it('formats the timeout error with the original wsInvoke wording', () => {
    const error = new WsTimeoutError('list_workspaces', 1234);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('WsTimeoutError');
    expect(error.message).toBe('wsInvoke("list_workspaces") timed out after 1234ms');
  });

  it('carries code, publicError and data on WsCommandError', () => {
    const error = new WsCommandError('Denied', { code: 'forbidden', publicError: { message: 'No access' }, data: { id: 1 } });
    expect(error.name).toBe('WsCommandError');
    expect(error.code).toBe('forbidden');
    expect(error.publicError).toEqual({ message: 'No access' });
    expect(error.data).toEqual({ id: 1 });
  });

  it('detects failure envelopes', () => {
    expect(isFailure({ request_id: 'a', error: 'bad', error_code: 'x' })).toBe(true);
    expect(isFailure({ request_id: 'a', data: { ok: true } })).toBe(false);
  });
});
