import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import { SERVER_RPC_TIMEOUT_MS, WS_PATH } from '@copilot-rebuild/shared';
import type { CommandRegistry } from './registry';
import type { EventBus } from './events';
import { RpcConnection } from './protocol';

export interface ServerOptions {
  port: number;
  token: string;
  registry: CommandRegistry;
  bus: EventBus;
  requestTimeoutMs?: number;
  host?: string;
  path?: string;
}

export interface RunningServer {
  port: number;
  close: () => Promise<void>;
}

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const wss = new WebSocketServer({
    port: options.port,
    path: options.path ?? WS_PATH,
    ...(options.host ? { host: options.host } : {}),
  });
  const connections = new Map<string, RpcConnection>();
  const requestTimeoutMs = options.requestTimeoutMs ?? SERVER_RPC_TIMEOUT_MS;

  wss.on('connection', (socket, request) => {
    const clientId = randomUUID();
    const connection = new RpcConnection(socket, request, {
      clientId,
      token: options.token,
      registry: options.registry,
      bus: options.bus,
      requestTimeoutMs,
      onClose: (closedId) => {
        connections.delete(closedId);
        options.bus.removeClient(closedId);
      },
    });
    connections.set(clientId, connection);
    connection.start();
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    wss.once('error', onError);
    wss.once('listening', () => {
      wss.off('error', onError);
      resolve();
    });
  });

  wss.on('error', (error) => {
    console.error('[ws] server error', error);
  });

  const address = wss.address();
  const port = typeof address === 'object' && address ? address.port : options.port;

  return {
    port,
    close: () =>
      new Promise<void>((resolve) => {
        for (const connection of connections.values()) connection.terminate();
        connections.clear();
        wss.close(() => resolve());
      }),
  };
}
