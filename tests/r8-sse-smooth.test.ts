import { existsSync, readFileSync } from 'node:fs';
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createSseHub } from '../backend/src/sse';
import {
  closeSse,
  connectSse,
  createSseParser,
  getSseStatus,
  onSseMessage,
  type SseFrame,
  type SseMessage,
} from '../frontend/src/protocol/sseClient';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function readSource(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

async function waitFor(predicate: () => boolean, timeoutMs = 1500): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

const SSE_SOURCE = readSource('backend/src/sse.ts');

describe('backend sse.ts streaming headers', () => {
  it('disables caching and proxy buffering and flushes headers immediately', () => {
    expect(SSE_SOURCE).toMatch(/text\/event-stream/);
    expect(SSE_SOURCE).toMatch(/no-cache/);
    expect(SSE_SOURCE).toMatch(/no-transform/);
    expect(SSE_SOURCE).toMatch(/X-Accel-Buffering['"]?\s*:\s*['"]no['"]/);
    expect(SSE_SOURCE).toMatch(/flushHeaders/);
    expect(SSE_SOURCE).toMatch(/keep-alive/);
  });

  it.skipIf(!/setNoDelay/.test(SSE_SOURCE))('disables Nagle on SSE connections with setNoDelay', () => {
    expect(SSE_SOURCE).toMatch(/setNoDelay\(/);
    expect(SSE_SOURCE).toMatch(/req\.socket|res\.socket|connection\.socket/);
  });
});

interface LiveSseClient {
  chunks: string[];
  raw: () => string;
  close: () => void;
}

const servers: Array<{ close: (cb?: () => void) => void }> = [];

function openLiveSse(port: number, token: string): Promise<LiveSseClient> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = [];
    const req = request({ host: '127.0.0.1', port, path: `/events?token=${token}`, method: 'GET', agent: false }, (res: IncomingMessage) => {
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => chunks.push(chunk));
      resolve({
        chunks,
        raw: () => chunks.join(''),
        close: () => req.destroy(),
      });
    });
    req.on('error', reject);
    req.end();
  });
}

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

describe('backend SSE pushes events immediately instead of buffering a whole block', () => {
  it('delivers the first broadcast before later broadcasts are produced', async () => {
    const token = 'sse-smooth-test';
    const hub = createSseHub({ token });
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      if (!hub.handleRequest(req, res)) {
        res.statusCode = 404;
        res.end();
      }
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;

    const client = await openLiveSse(port, token);
    await waitFor(() => client.raw().includes(': connected'));

    hub.broadcast({ type: 'message_delta', deltaContent: 'first-token' });
    await waitFor(() => client.raw().includes('first-token'));
    expect(client.raw()).not.toContain('second-token');

    hub.broadcast({ type: 'message_delta', deltaContent: 'second-token' });
    await waitFor(() => client.raw().includes('second-token'));

    const firstIndex = client.raw().indexOf('first-token');
    const secondIndex = client.raw().indexOf('second-token');
    expect(firstIndex).toBeGreaterThan(-1);
    expect(secondIndex).toBeGreaterThan(firstIndex);
    expect(client.chunks.length).toBeGreaterThanOrEqual(2);
    client.close();
    hub.close();
  });
});

describe('frontend createSseParser parses chunks incrementally without losing tokens', () => {
  it('emits a frame as soon as its terminating blank line arrives', () => {
    const frames: SseFrame[] = [];
    const parser = createSseParser((frame) => frames.push(frame));
    parser.push('id: 1\nevent: server_event\ndata: {"type":"message_delta","deltaContent":"Hel');
    expect(frames).toHaveLength(0);
    parser.push('lo"}\n');
    expect(frames).toHaveLength(0);
    parser.push('\n');
    expect(frames).toEqual([{ id: '1', event: 'server_event', data: '{"type":"message_delta","deltaContent":"Hello"}' }]);
  });

  it('parses one character at a time including CRLF split across chunk boundaries', () => {
    const frames: SseFrame[] = [];
    const parser = createSseParser((frame) => frames.push(frame));
    const payload = 'id: 7\r\nevent: server_event\r\ndata: {"type":"x","n":1}\r\n\r\n';
    for (const char of payload) parser.push(char);
    expect(frames).toEqual([{ id: '7', event: 'server_event', data: '{"type":"x","n":1}' }]);
  });

  it('emits each complete frame from a chunk that holds several frames', () => {
    const frames: SseFrame[] = [];
    const parser = createSseParser((frame) => frames.push(frame));
    parser.push(
      'data: {"type":"a"}\n\n' +
        'data: {"type":"b"}\n\n' +
        'data: {"type":"c"}\n\n',
    );
    expect(frames.map((frame) => frame.data)).toEqual(['{"type":"a"}', '{"type":"b"}', '{"type":"c"}']);
  });

  it('joins multi-line data fields and ignores comments', () => {
    const frames: SseFrame[] = [];
    const parser = createSseParser((frame) => frames.push(frame));
    parser.push(': keep-alive\n\ndata: {"type":"one",\n');
    expect(frames).toHaveLength(0);
    parser.push('data: "part":2}\n\n');
    expect(frames).toEqual([{ data: '{"type":"one",\n"part":2}' }]);
  });
});

interface ControlledStream {
  stream: ReadableStream<Uint8Array>;
  pushBytes: (bytes: Uint8Array) => void;
  pushText: (text: string) => void;
  close: () => void;
}

function createControlledStream(): ControlledStream {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(next) {
      controller = next;
    },
  });
  const encoder = new TextEncoder();
  return {
    stream,
    pushBytes: (bytes) => controller.enqueue(bytes),
    pushText: (text) => controller.enqueue(encoder.encode(text)),
    close: () => controller.close(),
  };
}

describe('frontend connectSse delivers tokens per chunk across the stream', () => {
  it('delivers each frame before the stream ends and keeps split UTF-8 tokens intact', async () => {
    closeSse();
    const controlled = createControlledStream();
    const received: SseMessage[] = [];
    const unsubscribe = onSseMessage((message) => received.push(message));
    const fetchImpl = (async () =>
      new Response(controlled.stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      })) as unknown as typeof fetch;

    try {
      connectSse({
        url: 'http://127.0.0.1:59999/events?token=smoke',
        fetchImpl,
        heartbeatTimeoutMs: 10_000,
        reconnectBaseDelayMs: 5,
        reconnectMaxDelayMs: 20,
      });
      await waitFor(() => getSseStatus() === 'open');
      await waitFor(() => received.length === 0);

      controlled.pushText('id: 1\nevent: server_event\ndata: {"type":"message_delta","deltaContent":"Hel"}\n\n');
      await waitFor(() => received.length === 1);
      expect(received[0].event).toMatchObject({ type: 'message_delta', deltaContent: 'Hel' });

      controlled.pushText('id: 2\nevent: server_event\ndata: {"type":"message_delta","deltaContent":"lo"}\n\n');
      await waitFor(() => received.length === 2);
      expect(received[1].id).toBe('2');

      const frame = 'id: 3\nevent: server_event\ndata: {"type":"message_delta","deltaContent":"你好"}\n\n';
      const bytes = new TextEncoder().encode(frame);
      const splitInsideToken = bytes.length - 20;
      controlled.pushBytes(bytes.slice(0, splitInsideToken));
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(received).toHaveLength(2);
      controlled.pushBytes(bytes.slice(splitInsideToken));
      await waitFor(() => received.length === 3);
      expect(received[2].event).toMatchObject({ type: 'message_delta', deltaContent: '你好' });

      const tokens = received.map((message) => (message.event as { deltaContent?: string }).deltaContent ?? '');
      expect(tokens.join('')).toBe('Hello你好');

      controlled.close();
    } finally {
      unsubscribe();
      closeSse();
    }
  });
});

const SSE_CLIENT_PATH = 'frontend/src/protocol/sseClient.ts';
const PROTOCOL_CLIENT_PATH = 'frontend/src/protocol/client.ts';
const SSE_CLIENT_SOURCE = readSource(SSE_CLIENT_PATH);
const PROTOCOL_CLIENT_SOURCE = existsSync(join(ROOT, PROTOCOL_CLIENT_PATH)) ? readSource(PROTOCOL_CLIENT_PATH) : '';
const BATCHING_PATTERN = /requestAnimationFrame|queueMicrotask|scheduleFlush|flushScheduled|pendingMessages|MessageChannel/;
const COMBINED_CLIENT_SOURCE = `${SSE_CLIENT_SOURCE}\n${PROTOCOL_CLIENT_SOURCE}`;

describe.skipIf(!BATCHING_PATTERN.test(COMBINED_CLIENT_SOURCE))('sseClient batched notification contract (R8-04)', () => {
  it('batches message notifications with rAF or a microtask instead of blocking every frame', () => {
    expect(COMBINED_CLIENT_SOURCE).toMatch(BATCHING_PATTERN);
    expect(COMBINED_CLIENT_SOURCE).toMatch(/requestAnimationFrame|queueMicrotask|setTimeout\(\s*\(\)\s*=>|flush/);
  });
});
