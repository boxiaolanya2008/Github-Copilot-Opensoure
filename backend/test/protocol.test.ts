import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import {
  AUTH_FRAME_ID,
  RpcError,
  WS_UNAUTHORIZED_CLOSE_CODE,
  createRequestFrame,
  type RpcErrorFrame,
  type RpcEventFrame,
  type RpcResponseFrame,
  type ServerFrame,
} from '@copilot-rebuild/shared';
import { startServer, type RunningServer, type ServerOptions } from '../src/server';
import { CommandRegistry } from '../src/registry';
import { EventBus } from '../src/events';

const TOKEN = 'test-secret';

interface CloseInfo {
  code: number;
  reason: string;
}

interface FrameWaiter {
  predicate: (frame: ServerFrame) => boolean;
  resolve: (frame: ServerFrame) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

class TestClient {
  readonly ws: WebSocket;
  readonly opened: Promise<void>;
  readonly frames: ServerFrame[] = [];
  private readonly waiters: FrameWaiter[] = [];
  private closeInfo: CloseInfo | null = null;
  private readonly closeWaiters: Array<(info: CloseInfo) => void> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.opened = new Promise<void>((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
      this.ws.once('close', () => reject(new Error('socket closed before open')));
    });
    this.ws.on('error', () => {
      // Close events carry the useful information for assertions.
    });
    this.ws.on('message', (raw) => {
      const frame = JSON.parse(raw.toString()) as ServerFrame;
      const index = this.waiters.findIndex((waiter) => waiter.predicate(frame));
      if (index >= 0) {
        const [waiter] = this.waiters.splice(index, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(frame);
        return;
      }
      this.frames.push(frame);
    });
    this.ws.on('close', (code, reason) => {
      this.closeInfo = { code, reason: reason.toString() };
      for (const resolve of this.closeWaiters.splice(0)) resolve(this.closeInfo);
    });
  }

  send(frame: unknown): void {
    this.ws.send(typeof frame === 'string' ? frame : JSON.stringify(frame));
  }

  waitForFrame(predicate: (frame: ServerFrame) => boolean, timeoutMs = 2000): Promise<ServerFrame> {
    const existing = this.frames.findIndex(predicate);
    if (existing >= 0) {
      return Promise.resolve(this.frames.splice(existing, 1)[0]);
    }
    return new Promise<ServerFrame>((resolve, reject) => {
      const waiter: FrameWaiter = {
        predicate,
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = this.waiters.indexOf(waiter);
          if (index >= 0) this.waiters.splice(index, 1);
          reject(new Error('Timed out waiting for server frame'));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  waitForResponse(id: string, timeoutMs = 2000): Promise<RpcResponseFrame> {
    return this.waitForFrame(
      (frame) => frame.kind === 'res' && frame.id === id,
      timeoutMs,
    ) as Promise<RpcResponseFrame>;
  }

  waitForClose(timeoutMs = 2000): Promise<CloseInfo> {
    if (this.closeInfo) return Promise.resolve(this.closeInfo);
    return new Promise<CloseInfo>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for close')), timeoutMs);
      this.closeWaiters.push((info) => {
        clearTimeout(timer);
        resolve(info);
      });
    });
  }

  async request(method: string, params?: unknown, id = `req-${Math.random().toString(16).slice(2)}`): Promise<RpcResponseFrame> {
    this.send(createRequestFrame(id, method, params));
    return this.waitForResponse(id);
  }

  close(): void {
    if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
      this.ws.close();
    }
  }
}

interface Harness {
  server: RunningServer;
  registry: CommandRegistry;
  bus: EventBus;
  url: string;
}

const openClients: TestClient[] = [];
const runningServers: RunningServer[] = [];

function trackClient(client: TestClient): TestClient {
  openClients.push(client);
  return client;
}

async function startHarness(
  configure: (registry: CommandRegistry, bus: EventBus) => void = () => {},
  options: Pick<ServerOptions, 'requestTimeoutMs'> = {},
): Promise<Harness> {
  const registry = new CommandRegistry();
  const bus = new EventBus();
  configure(registry, bus);
  const server = await startServer({ port: 0, token: TOKEN, registry, bus, ...options });
  runningServers.push(server);
  return { server, registry, bus, url: `ws://127.0.0.1:${server.port}/ws` };
}

async function connect(url: string, query = ''): Promise<TestClient> {
  const client = trackClient(new TestClient(`${url}${query}`));
  await client.opened;
  return client;
}

function expectErrorFrame(frame: RpcResponseFrame): RpcErrorFrame {
  expect(frame.ok).toBe(false);
  if (frame.ok) throw new Error('Expected an error frame');
  return frame;
}

function expectEventFrame(frame: ServerFrame): RpcEventFrame {
  expect(frame.kind).toBe('event');
  if (frame.kind !== 'event') throw new Error('Expected an event frame');
  return frame;
}

afterEach(async () => {
  for (const client of openClients.splice(0)) client.close();
  for (const server of runningServers.splice(0)) await server.close();
});

describe('WebSocket RPC protocol', () => {
  it('authenticates with a query token and serves requests', async () => {
    const harness = await startHarness((registry) => {
      registry.register('echo', (params) => params);
    });
    const client = await connect(harness.url, `?token=${TOKEN}`);

    const response = await client.request('echo', { value: 42 }, 'echo-1');

    expect(response).toEqual({ kind: 'res', id: 'echo-1', ok: true, result: { value: 42 } });
  });

  it('accepts the ws_token query alias', async () => {
    const harness = await startHarness((registry) => {
      registry.register('ping', () => 'pong');
    });
    const client = await connect(harness.url, `?ws_token=${TOKEN}`);

    const response = await client.request('ping', undefined, 'ping-1');

    expect(response.ok).toBe(true);
    if (response.ok) expect(response.result).toBe('pong');
  });

  it('authenticates with an auth frame when the query carries no token', async () => {
    const harness = await startHarness((registry) => {
      registry.register('greet', ({ name }: { name: string }) => `hello ${name}`);
    });
    const client = await connect(harness.url);

    client.send({ kind: 'auth', token: TOKEN });
    const response = await client.request('greet', { name: 'world' }, 'greet-1');

    expect(response).toEqual({ kind: 'res', id: 'greet-1', ok: true, result: 'hello world' });
  });

  it('rejects an invalid query token and closes with the unauthorized code', async () => {
    const harness = await startHarness();
    const client = await connect(harness.url, '?token=wrong-token');

    const response = await client.waitForResponse(AUTH_FRAME_ID);
    const error = expectErrorFrame(response);
    expect(error.error.code).toBe('UNAUTHORIZED');

    const closeInfo = await client.waitForClose();
    expect(closeInfo.code).toBe(WS_UNAUTHORIZED_CLOSE_CODE);
  });

  it('rejects an invalid auth frame token and closes the socket', async () => {
    const harness = await startHarness();
    const client = await connect(harness.url);

    client.send({ kind: 'auth', token: 'wrong-token' });
    const response = await client.waitForResponse(AUTH_FRAME_ID);
    expect(expectErrorFrame(response).error.code).toBe('UNAUTHORIZED');

    const closeInfo = await client.waitForClose();
    expect(closeInfo.code).toBe(WS_UNAUTHORIZED_CLOSE_CODE);
  });

  it('rejects requests sent before authentication', async () => {
    const harness = await startHarness((registry) => {
      registry.register('ping', () => 'pong');
    });
    const client = await connect(harness.url);

    client.send(createRequestFrame('early-1', 'ping'));
    const response = await client.waitForResponse('early-1');
    expect(expectErrorFrame(response).error.code).toBe('UNAUTHORIZED');

    const closeInfo = await client.waitForClose();
    expect(closeInfo.code).toBe(WS_UNAUTHORIZED_CLOSE_CODE);
  });

  it('returns NOT_FOUND for unknown RPC methods', async () => {
    const harness = await startHarness();
    const client = await connect(harness.url, `?token=${TOKEN}`);

    const response = await client.request('does.not.exist', { id: 1 }, 'missing-1');
    const error = expectErrorFrame(response);

    expect(error.error.code).toBe('NOT_FOUND');
    expect(error.error.message).toContain('does.not.exist');
  });

  it('converts handler exceptions into error frames', async () => {
    const harness = await startHarness((registry) => {
      registry.register('boom', () => {
        throw new Error('handler exploded');
      });
      registry.register('conflict', () => {
        throw new RpcError('CONFLICT', 'already exists', { field: 'name' });
      });
      registry.register('unsupported', async () => {
        throw new RpcError('UNSUPPORTED', 'not available');
      });
    });
    const client = await connect(harness.url, `?token=${TOKEN}`);

    const internalError = expectErrorFrame(await client.request('boom', undefined, 'boom-1'));
    expect(internalError.error.code).toBe('INTERNAL');
    expect(internalError.error.message).toContain('handler exploded');

    const conflictError = expectErrorFrame(await client.request('conflict', undefined, 'conflict-1'));
    expect(conflictError.error).toEqual({ code: 'CONFLICT', message: 'already exists', details: { field: 'name' } });

    const unsupportedError = expectErrorFrame(await client.request('unsupported', undefined, 'unsupported-1'));
    expect(unsupportedError.error.code).toBe('UNSUPPORTED');
  });

  it('answers malformed JSON with BAD_REQUEST and keeps the connection usable', async () => {
    const harness = await startHarness((registry) => {
      registry.register('echo', (params) => params);
    });
    const client = await connect(harness.url, `?token=${TOKEN}`);

    client.send('{not valid json');
    const badFrame = expectErrorFrame(await client.waitForResponse(''));
    expect(badFrame.error.code).toBe('BAD_REQUEST');

    const goodResponse = await client.request('echo', ['ok'], 'after-bad-1');
    expect(goodResponse.ok).toBe(true);
  });

  it('times out handlers that exceed the request timeout', async () => {
    const harness = await startHarness(
      (registry) => {
        registry.register('slow', () => new Promise((resolve) => setTimeout(() => resolve('late-result'), 120)));
        registry.register('fast', () => 'quick');
      },
      { requestTimeoutMs: 30 },
    );
    const client = await connect(harness.url, `?token=${TOKEN}`);

    const response = await client.request('slow', undefined, 'slow-1');
    const error = expectErrorFrame(response);
    expect(error.error.code).toBe('TIMEOUT');
    expect(error.error.message).toContain('slow');

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(client.frames.some((frame) => frame.kind === 'res' && frame.id === 'slow-1')).toBe(false);

    const fastResponse = await client.request('fast', undefined, 'fast-1');
    expect(fastResponse.ok).toBe(true);
  });

  it('broadcasts events to all authenticated clients and emits only to the caller', async () => {
    const harness = await startHarness((registry) => {
      registry.register('announce', (_params, ctx) => {
        ctx.broadcast('sessions.updated', { sessionId: 's-1' });
        ctx.emit('sessions.ack', { ok: true });
        return { announced: true };
      });
    });
    const caller = await connect(harness.url, `?token=${TOKEN}`);
    const observer = await connect(harness.url, `?token=${TOKEN}`);

    const response = await caller.request('announce', undefined, 'announce-1');
    expect(response.ok).toBe(true);

    const callerBroadcast = expectEventFrame(
      await caller.waitForFrame((frame) => frame.kind === 'event' && frame.method === 'sessions.updated'),
    );
    expect(callerBroadcast.params).toEqual({ sessionId: 's-1' });

    const observerBroadcast = expectEventFrame(
      await observer.waitForFrame((frame) => frame.kind === 'event' && frame.method === 'sessions.updated'),
    );
    expect(observerBroadcast.params).toEqual({ sessionId: 's-1' });

    const callerAck = expectEventFrame(
      await caller.waitForFrame((frame) => frame.kind === 'event' && frame.method === 'sessions.ack'),
    );
    expect(callerAck.params).toEqual({ ok: true });

    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(observer.frames.some((frame) => frame.kind === 'event' && frame.method === 'sessions.ack')).toBe(false);
  });

  it('stops delivering broadcasts to clients after they disconnect', async () => {
    const harness = await startHarness();
    const leaving = await connect(harness.url, `?token=${TOKEN}`);
    const staying = await connect(harness.url, `?token=${TOKEN}`);

    leaving.close();
    await leaving.waitForClose();

    harness.bus.broadcast('notifications.created', { id: 'n-1' });

    const event = expectEventFrame(
      await staying.waitForFrame((frame) => frame.kind === 'event' && frame.method === 'notifications.created'),
    );
    expect(event.params).toEqual({ id: 'n-1' });
    expect(leaving.frames.some((frame) => frame.kind === 'event' && frame.method === 'notifications.created')).toBe(false);
  });
});
