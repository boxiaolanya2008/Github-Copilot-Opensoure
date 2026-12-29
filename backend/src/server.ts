import { WebSocketServer, type WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { CommandRequest, CommandResponse } from '@copilot-rebuild/shared';
import type { CommandRegistry } from './registry';

export interface ServerOptions {
  port: number;
  token: string;
  registry: CommandRegistry;
}

export interface RunningServer {
  port: number;
  broadcast: (payload: unknown) => void;
  close: () => Promise<void>;
}

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const wss = new WebSocketServer({ port: options.port });
  const sockets = new Map<string, WebSocket>();

  const broadcast = (payload: unknown) => {
    const text = JSON.stringify(payload);
    for (const socket of sockets.values()) {
      if (socket.readyState === socket.OPEN) socket.send(text);
    }
  };

  wss.on('connection', (socket: WebSocket, request: IncomingMessage) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const token = url.searchParams.get('token') ?? url.searchParams.get('ws_token');
    const clientId = randomUUID();

    if (token !== options.token) {
      socket.send(JSON.stringify({ request_id: 'auth', error: 'Invalid or missing token', error_code: 'unauthorized', data: null }));
      socket.close(4401, 'unauthorized');
      return;
    }

    sockets.set(clientId, socket);
    const send = (payload: unknown) => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(payload));
    };

    socket.on('message', async (raw) => {
      let frame: CommandRequest;
      try {
        frame = JSON.parse(String(raw)) as CommandRequest;
      } catch {
        send({ request_id: '', error: 'Malformed JSON frame', error_code: 'bad_request', data: null });
        return;
      }
      if (!frame || typeof frame.type !== 'string') return;
      const { type, request_id, ...params } = frame;
      const ctx = { clientId, send, broadcast };
      try {
        const data = await options.registry.dispatch(type, params, ctx);
        if (request_id) send({ request_id, data: data ?? null });
      } catch (err) {
        const code = (err as { code?: string }).code ?? 'internal_error';
        const message = err instanceof Error ? err.message : String(err);
        if (request_id) send({ request_id, error: message, error_code: code, data: null });
      }
    });

    socket.on('close', () => sockets.delete(clientId));
  });

  await new Promise<void>((resolve, reject) => {
    wss.once('listening', () => resolve());
    wss.once('error', reject);
  });

  const address = wss.address();
  const port = typeof address === 'object' && address ? address.port : options.port;

  return {
    port,
    broadcast,
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets.values()) socket.terminate();
        wss.close(() => resolve());
      }),
  };
}
