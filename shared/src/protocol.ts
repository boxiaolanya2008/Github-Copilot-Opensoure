export const DEFAULT_WS_PORT = 7801;
export const DEFAULT_WS_TOKEN = 'dev-token';
export const RPC_TIMEOUT_MS = 30000;

export interface CommandRequest {
  type: string;
  request_id: string;
  [key: string]: unknown;
}

export interface CommandSuccess {
  request_id: string;
  data?: unknown;
}

export interface CommandFailure {
  request_id: string;
  error: string;
  error_code?: string;
  public_error?: unknown;
  data?: unknown;
}

export type CommandResponse = CommandSuccess | CommandFailure;

export interface ServerEvent {
  type: string;
  [key: string]: unknown;
}

export function isFailure(response: CommandResponse): response is CommandFailure {
  return typeof (response as CommandFailure).error === 'string' && (response as CommandFailure).error.length > 0;
}

export class WsCommandError extends Error {
  readonly code?: string;
  readonly publicError?: unknown;
  readonly data?: unknown;

  constructor(message: string, options: { code?: string; publicError?: unknown; data?: unknown } = {}) {
    super(message);
    this.name = 'WsCommandError';
    this.code = options.code;
    this.publicError = options.publicError;
    this.data = options.data;
  }
}

export class WsTimeoutError extends Error {
  constructor(command: string, timeoutMs: number) {
    super(`wsInvoke("${command}") timed out after ${timeoutMs}ms`);
    this.name = 'WsTimeoutError';
  }
}

export class WsTransportUnavailableError extends Error {
  constructor(message = 'WebSocket transport is not available.') {
    super(message);
    this.name = 'WsTransportUnavailableError';
  }
}

export type InvokeOptions = {
  timeoutMs?: number;
  queueIfDisconnected?: boolean;
  signal?: AbortSignal;
  onRequestId?: (requestId: string) => void;
};
