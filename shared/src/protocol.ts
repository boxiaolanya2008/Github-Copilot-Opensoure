export const DEFAULT_WS_PORT = 7801;
export const DEFAULT_WS_TOKEN = 'dev-token';
export const RPC_TIMEOUT_MS = 30000;
export const MAX_QUEUED_MESSAGES = 100;
// Original backoff is linear: min(3000 * max(1, attempt + 1), 15000).
export const RECONNECT_BASE_DELAY_MS = 3000;
export const RECONNECT_MAX_DELAY_MS = 15000;

export const RESPONSE_FRAME_TYPE = 'command_result';
export const SERVER_HELLO_EVENT = 'server_hello';

// Storage and query keys kept compatible with the original bundle's browser-mode transport.
export const WS_STORAGE_KEYS = {
  port: 'copilot:browser-websocket-port',
  token: 'copilot:browser-websocket-token',
  url: 'copilot:browser-websocket-url',
  requesterId: 'copilot:websocket-requester-id',
} as const;

export const WS_QUERY_PARAMS = {
  port: 'ws_port',
  token: 'ws_token',
  url: 'ws_url',
  requesterId: 'requester_id',
  sessionChannels: 'session_channels',
} as const;

export const WS_ERROR_CODES = {
  unauthorized: 'unauthorized',
  unknownCommand: 'unknown_command',
  badRequest: 'bad_request',
  internalError: 'internal_error',
} as const;

export const MISSING_WS_PARAMS_MESSAGE =
  'Running outside Tauri: add ?ws_port=PORT&ws_token=TOKEN to the URL (find values in ~/.copilot/run/ws.port and ~/.copilot/run/ws.token)';

export const WS_URL_REQUIRES_TOKEN_MESSAGE = 'ws_url requires ws_token in the same query';

export const WS_CLOSE_CODE_UNAUTHORIZED = 4401;

export interface CommandRequest {
  type: string;
  request_id?: string;
  [key: string]: unknown;
}

export interface CommandSuccess {
  type?: typeof RESPONSE_FRAME_TYPE;
  request_id: string;
  data?: unknown;
}

export interface CommandFailure {
  type?: typeof RESPONSE_FRAME_TYPE;
  request_id?: string;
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
  readonly publicError: unknown;
  readonly data: unknown;

  constructor(message: string, options: { code?: string; publicError?: unknown; data?: unknown } = {}) {
    super(message);
    this.name = 'WsCommandError';
    this.code = options.code;
    this.publicError = options.publicError ?? null;
    this.data = options.data;
  }
}

export class WsTimeoutError extends Error {
  readonly command: string;
  readonly timeoutMs: number;

  constructor(command: string, timeoutMs: number) {
    super(`wsInvoke("${command}") timed out after ${timeoutMs}ms`);
    this.name = 'WsTimeoutError';
    this.command = command;
    this.timeoutMs = timeoutMs;
  }
}

export { WsTimeoutError as WsInvokeTimeoutError };

export class WsTransportUnavailableError extends Error {
  constructor(message = 'WebSocket transport rejected the command.') {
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
