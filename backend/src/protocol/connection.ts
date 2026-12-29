import type { IncomingMessage } from 'node:http';
import type { RawData, WebSocket } from 'ws';
import {
  AUTH_FRAME_ID,
  WS_UNAUTHORIZED_CLOSE_CODE,
  createErrorFrame,
  createSuccessFrame,
  isRpcAuthFrame,
  isRpcRequestFrame,
  toRpcErrorShape,
  type RpcAuthFrame,
  type RpcErrorCode,
  type RpcRequestFrame,
  type ServerFrame,
} from '@copilot-rebuild/shared';
import type { CommandContext, CommandRegistry } from '../registry';
import type { EventBus } from '../events';

export interface ConnectionOptions {
  clientId: string;
  token: string;
  registry: CommandRegistry;
  bus: EventBus;
  requestTimeoutMs: number;
  onClose: (clientId: string) => void;
}

function readQueryToken(request: IncomingMessage): { present: boolean; value: string | null } {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.searchParams.has('token')) return { present: true, value: url.searchParams.get('token') };
  if (url.searchParams.has('ws_token')) return { present: true, value: url.searchParams.get('ws_token') };
  return { present: false, value: null };
}

function rawDataToString(raw: RawData): string {
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return Buffer.concat(raw).toString('utf8');
  if (raw instanceof ArrayBuffer) return Buffer.from(raw).toString('utf8');
  return raw.toString('utf8');
}

export class RpcConnection {
  private authenticated = false;
  private terminating = false;
  private closed = false;
  private closeNotified = false;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    private readonly socket: WebSocket,
    private readonly request: IncomingMessage,
    private readonly options: ConnectionOptions,
  ) {}

  start(): void {
    this.socket.on('message', (raw) => this.handleRaw(raw));
    this.socket.on('error', () => {
      // The close event that follows performs cleanup.
    });
    this.socket.on('close', () => this.handleClose());

    const query = readQueryToken(this.request);
    if (!query.present) return;
    if (query.value === this.options.token && this.options.token.length > 0) {
      this.markAuthenticated();
    } else {
      this.rejectUnauthorized(AUTH_FRAME_ID);
    }
  }

  terminate(): void {
    this.clearTimers();
    this.socket.terminate();
  }

  private markAuthenticated(): void {
    if (this.authenticated) return;
    this.authenticated = true;
    this.options.bus.addClient(this.options.clientId, (frame) => this.sendFrame(frame));
  }

  private handleRaw(raw: RawData): void {
    if (this.closed || this.terminating) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawDataToString(raw));
    } catch {
      this.sendError('', 'BAD_REQUEST', 'Malformed JSON frame');
      return;
    }
    this.handleFrame(parsed);
  }

  private handleFrame(frame: unknown): void {
    if (!this.authenticated) {
      if (isRpcAuthFrame(frame)) {
        if (this.isValidToken(frame.token)) this.markAuthenticated();
        else this.rejectUnauthorized(AUTH_FRAME_ID);
        return;
      }
      if (isRpcRequestFrame(frame)) {
        this.rejectUnauthorized(frame.id);
        return;
      }
      this.sendError('', 'BAD_REQUEST', 'Authentication required');
      return;
    }

    if (isRpcRequestFrame(frame)) {
      void this.dispatchRequest(frame);
      return;
    }
    if (isRpcAuthFrame(frame)) {
      if (!this.isValidToken((frame as RpcAuthFrame).token)) this.rejectUnauthorized(AUTH_FRAME_ID);
      return;
    }
    this.sendError('', 'BAD_REQUEST', 'Unsupported frame');
  }

  private isValidToken(candidate: string): boolean {
    return this.options.token.length > 0 && candidate === this.options.token;
  }

  private rejectUnauthorized(id: string): void {
    if (this.terminating) return;
    this.terminating = true;
    this.sendError(id, 'UNAUTHORIZED', 'Invalid or missing token');
    this.socket.close(WS_UNAUTHORIZED_CLOSE_CODE, 'unauthorized');
  }

  private async dispatchRequest(frame: RpcRequestFrame): Promise<void> {
    const { id, method, params } = frame;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const settle = (): boolean => {
      if (settled) return false;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        this.timers.delete(timer);
        timer = null;
      }
      return true;
    };

    if (this.options.requestTimeoutMs > 0) {
      timer = setTimeout(() => {
        if (!settle()) return;
        this.sendError(id, 'TIMEOUT', `RPC ${method} timed out after ${this.options.requestTimeoutMs}ms`);
      }, this.options.requestTimeoutMs);
      this.timers.add(timer);
    }

    try {
      const result = await this.options.registry.dispatch(method, params, this.createCommandContext());
      if (!settle()) return;
      this.sendFrame(createSuccessFrame(id, result));
    } catch (error) {
      if (!settle()) return;
      this.sendFrame(createErrorFrame(id, toRpcErrorShape(error)));
    }
  }

  private createCommandContext(): CommandContext {
    const { clientId, bus } = this.options;
    return {
      clientId,
      emit: (method, params) => bus.sendTo(clientId, method, params),
      broadcast: (method, params) => bus.broadcast(method, params),
    };
  }

  private sendError(id: string, code: RpcErrorCode, message: string): void {
    this.sendFrame(createErrorFrame(id, { code, message }));
  }

  private sendFrame(frame: ServerFrame): void {
    if (this.closed || this.socket.readyState !== this.socket.OPEN) return;
    try {
      this.socket.send(JSON.stringify(frame));
    } catch {
      // A broken socket is cleaned up by its close handler.
    }
  }

  private clearTimers(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  private handleClose(): void {
    if (this.closeNotified) return;
    this.closeNotified = true;
    this.closed = true;
    this.clearTimers();
    this.options.onClose(this.options.clientId);
  }
}
