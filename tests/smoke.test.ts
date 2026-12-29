import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { CommandRegistry, type CommandContext } from '../backend/src/registry';
import { EventBus } from '../backend/src/events';
import { startServer, type RunningServer } from '../backend/src/server';
import {
  AUTH_FRAME_ID,
  RPC_ERROR_CODES,
  WS_PATH,
  WS_UNAUTHORIZED_CLOSE_CODE,
  RpcError,
  createErrorFrame,
  createEventFrame,
  createRequestFrame,
  createSuccessFrame,
  isClientFrame,
  isRpcRequestFrame,
  isRpcResponseFrame,
  isServerFrame,
  parseClientFrame,
  parseServerFrame,
  toRpcErrorShape,
  type RpcRequestFrame,
  type ServerFrame,
} from '../shared/src/protocol';

const TEST_TOKEN = 'secret-token';

interface FrameStream {
  next(predicate: (frame: ServerFrame) => boolean, timeoutMs?: number): Promise<ServerFrame>;
}

function streamFrames(socket: WebSocket): FrameStream {
  const frames: ServerFrame[] = [];
  const waiters: Array<{ predicate: (frame: ServerFrame) => boolean; resolve: (frame: ServerFrame) => void }> = [];
  socket.on('message', (raw) => {
    const frame = parseServerFrame(raw.toString());
    if (!frame) return;
    for (let index = 0; index < waiters.length; index += 1) {
      if (waiters[index].predicate(frame)) {
        const [waiter] = waiters.splice(index, 1);
        waiter.resolve(frame);
        return;
      }
    }
    frames.push(frame);
  });
  return {
    next(predicate, timeoutMs = 3000) {
      const existing = frames.findIndex(predicate);
      if (existing >= 0) return Promise.resolve(frames.splice(existing, 1)[0]);
      return new Promise((resolve, reject) => {
        const waiter = {
          predicate,
          resolve: (frame: ServerFrame) => {
            clearTimeout(timer);
            resolve(frame);
          },
        };
        const timer = setTimeout(() => {
          const pendingIndex = waiters.indexOf(waiter);
          if (pendingIndex >= 0) waiters.splice(pendingIndex, 1);
          reject(new Error('timed out waiting for server frame'));
        }, timeoutMs);
        waiters.push(waiter);
      });
    },
  };
}

function openSocket(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

function waitForClose(socket: WebSocket): Promise<number> {
  if (socket.readyState === WebSocket.CLOSED) return Promise.reject(new Error('socket already closed before close was observed'));
  return new Promise((resolve) => socket.once('close', (code) => resolve(code)));
}

function requestFrame(id: string, method: string, params?: unknown): RpcRequestFrame {
  return createRequestFrame(id, method, params);
}

describe('shared protocol frames', () => {
  it('exposes the full error code catalogue', () => {
    expect(RPC_ERROR_CODES).toContain('UNAUTHORIZED');
    expect(RPC_ERROR_CODES).toContain('NOT_FOUND');
    expect(RPC_ERROR_CODES).toContain('TIMEOUT');
  });

  it('round-trips request, success, error and event frames', () => {
    const request = requestFrame('r1', 'app.bootstrap', { verbose: true });
    expect(parseClientFrame(JSON.stringify(request))).toEqual(request);

    const success = createSuccessFrame('r1', { ready: true });
    expect(isRpcResponseFrame(success)).toBe(true);
    expect(parseServerFrame(JSON.stringify(success))).toEqual(success);

    const failure = createErrorFrame('r2', { code: 'NOT_FOUND', message: 'missing method' });
    expect(isRpcResponseFrame(failure)).toBe(true);
    expect(isServerFrame(failure)).toBe(true);

    const event = createEventFrame('sessions.updated', { session: { id: 'ses-1' } });
    expect(parseServerFrame(JSON.stringify(event))).toEqual(event);
    expect(isServerFrame(event)).toBe(true);
  });

  it('rejects malformed or incomplete frames', () => {
    expect(parseClientFrame('not json')).toBeNull();
    expect(parseClientFrame(JSON.stringify({ kind: 'req', id: '', method: 'x' }))).toBeNull();
    expect(isRpcRequestFrame({ kind: 'req', id: 'r1', method: '' })).toBe(false);
    expect(isClientFrame({ kind: 'auth' })).toBe(false);
    expect(parseServerFrame(JSON.stringify({ kind: 'res', id: 'r1', ok: false, error: { code: 'WAT', message: 'x' } }))).toBeNull();
    expect(isServerFrame({ kind: 'event' })).toBe(false);
  });

  it('normalizes thrown errors into wire error shapes', () => {
    expect(toRpcErrorShape(new RpcError('CONFLICT', 'already exists', { id: 'a' }))).toEqual({
      code: 'CONFLICT',
      message: 'already exists',
      details: { id: 'a' },
    });
    expect(toRpcErrorShape(new Error('boom'))).toEqual({ code: 'INTERNAL', message: 'boom' });
    expect(toRpcErrorShape('plain text')).toEqual({ code: 'INTERNAL', message: 'plain text' });
  });
});

describe('websocket rpc server', () => {
  let server: RunningServer | null = null;
  const sockets: WebSocket[] = [];

  afterEach(async () => {
    for (const socket of sockets.splice(0)) {
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.terminate();
    }
    if (server) {
      await server.close();
      server = null;
    }
  });

  async function bootRegistry(): Promise<{ registry: CommandRegistry; bus: EventBus }> {
    const registry = new CommandRegistry();
    const bus = new EventBus();
    registry.register('app.bootstrap', () => ({
      account: { id: 'acc-1', login: 'octocat' },
      accounts: [{ id: 'acc-1', login: 'octocat' }],
      settings: { 'appearance.theme': 'system' },
      featureFlags: {},
      recentItems: [],
      onboarding: { completed: true },
    }));
    registry.register('test.echo', (params: unknown) => ({ echo: params ?? null }));
    registry.register('test.ping', (_params: unknown, ctx: CommandContext) => {
      ctx.broadcast('test.pinged', { at: 'now' });
      return { pong: true };
    });
    return { registry, bus };
  }

  async function bootServer(): Promise<{ port: number; bus: EventBus }> {
    const { registry, bus } = await bootRegistry();
    server = await startServer({ port: 0, token: TEST_TOKEN, registry, bus, requestTimeoutMs: 2000 });
    return { port: server.port, bus };
  }

  it('rejects a connection without a token and closes with 4401', async () => {
    const { port } = await bootServer();
    const socket = await openSocket(`ws://127.0.0.1:${port}${WS_PATH}`);
    sockets.push(socket);
    const stream = streamFrames(socket);
    socket.send(JSON.stringify(requestFrame('req-1', 'app.bootstrap')));

    const response = await stream.next((frame) => frame.kind === 'res');
    expect(response).toMatchObject({ kind: 'res', id: 'req-1', ok: false, error: { code: 'UNAUTHORIZED' } });
    await expect(waitForClose(socket)).resolves.toBe(WS_UNAUTHORIZED_CLOSE_CODE);
  });

  it('authenticates via query token and dispatches rpc calls', async () => {
    const { port } = await bootServer();
    const socket = await openSocket(`ws://127.0.0.1:${port}${WS_PATH}?token=${TEST_TOKEN}`);
    sockets.push(socket);
    const stream = streamFrames(socket);

    socket.send(JSON.stringify(requestFrame('req-1', 'app.bootstrap')));
    const bootstrap = await stream.next((frame) => frame.kind === 'res' && frame.id === 'req-1');
    expect(bootstrap).toMatchObject({ ok: true });
    if (bootstrap.kind === 'res' && bootstrap.ok) {
      expect(bootstrap.result).toMatchObject({ onboarding: { completed: true } });
    }

    socket.send(JSON.stringify(requestFrame('req-2', 'missing.method')));
    const missing = await stream.next((frame) => frame.kind === 'res' && frame.id === 'req-2');
    expect(missing).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });

    socket.send(JSON.stringify(requestFrame('req-3', 'test.echo', { value: 42 })));
    const echoed = await stream.next((frame) => frame.kind === 'res' && frame.id === 'req-3');
    expect(echoed).toMatchObject({ ok: true, result: { echo: { value: 42 } } });

    socket.send(JSON.stringify(requestFrame('req-4', 'test.ping')));
    const event = await stream.next((frame) => frame.kind === 'event' && frame.method === 'test.pinged');
    expect(event).toMatchObject({ kind: 'event', params: { at: 'now' } });
    const pong = await stream.next((frame) => frame.kind === 'res' && frame.id === 'req-4');
    expect(pong).toMatchObject({ ok: true, result: { pong: true } });
  });

  it('authenticates with an auth frame and rejects bad tokens with the auth id', async () => {
    const { port } = await bootServer();
    const socket = await openSocket(`ws://127.0.0.1:${port}${WS_PATH}`);
    sockets.push(socket);
    const stream = streamFrames(socket);

    socket.send(JSON.stringify({ kind: 'auth', token: TEST_TOKEN }));
    socket.send(JSON.stringify(requestFrame('req-1', 'test.echo', 'hello')));
    const echoed = await stream.next((frame) => frame.kind === 'res' && frame.id === 'req-1');
    expect(echoed).toMatchObject({ ok: true, result: { echo: 'hello' } });

    const rejected = await openSocket(`ws://127.0.0.1:${port}${WS_PATH}`);
    sockets.push(rejected);
    const rejectedStream = streamFrames(rejected);
    rejected.send(JSON.stringify({ kind: 'auth', token: 'wrong' }));
    const failure = await rejectedStream.next((frame) => frame.kind === 'res');
    expect(failure).toMatchObject({ id: AUTH_FRAME_ID, ok: false, error: { code: 'UNAUTHORIZED' } });
    await expect(waitForClose(rejected)).resolves.toBe(WS_UNAUTHORIZED_CLOSE_CODE);
  });

  it('returns BAD_REQUEST for malformed json frames', async () => {
    const { port } = await bootServer();
    const socket = await openSocket(`ws://127.0.0.1:${port}${WS_PATH}?token=${TEST_TOKEN}`);
    sockets.push(socket);
    const stream = streamFrames(socket);

    socket.send('{broken');
    const response = await stream.next((frame) => frame.kind === 'res');
    expect(response).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });
});
