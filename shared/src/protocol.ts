export const RPC_ERROR_CODES = [
  'UNAUTHORIZED',
  'BAD_REQUEST',
  'NOT_FOUND',
  'CONFLICT',
  'TIMEOUT',
  'INTERNAL',
  'UNSUPPORTED',
] as const;

export type RpcErrorCode = (typeof RPC_ERROR_CODES)[number];

export interface RpcErrorShape {
  code: RpcErrorCode;
  message: string;
  details?: unknown;
}

export interface RpcRequestFrame {
  kind: 'req';
  id: string;
  method: string;
  params?: unknown;
}

export interface RpcSuccessFrame {
  kind: 'res';
  id: string;
  ok: true;
  result: unknown;
}

export interface RpcErrorFrame {
  kind: 'res';
  id: string;
  ok: false;
  error: RpcErrorShape;
}

export type RpcResponseFrame = RpcSuccessFrame | RpcErrorFrame;

export interface RpcEventFrame {
  kind: 'event';
  method: string;
  params?: unknown;
}

export interface RpcAuthFrame {
  kind: 'auth';
  token: string;
}

export type ClientFrame = RpcRequestFrame | RpcAuthFrame;
export type ServerFrame = RpcResponseFrame | RpcEventFrame;

export const WS_PATH = '/ws';
export const DEFAULT_WS_PORT = 7801;
export const DEFAULT_WS_TOKEN = 'dev-token';
export const RPC_TIMEOUT_MS = 15000;
export const SERVER_RPC_TIMEOUT_MS = 30000;
export const AUTH_FRAME_ID = 'auth';
export const WS_UNAUTHORIZED_CLOSE_CODE = 4401;
export const RECONNECT_BASE_DELAY_MS = 500;
export const RECONNECT_MAX_DELAY_MS = 5000;

export interface RpcErrorPayload {
  code: RpcErrorCode;
  message: string;
  details?: unknown;
}

export class RpcError extends Error {
  readonly code: RpcErrorCode;
  readonly details?: unknown;

  constructor(code: RpcErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'RpcError';
    this.code = code;
    this.details = details;
  }
}

export class WsTimeoutError extends Error {
  readonly method: string;
  readonly timeoutMs: number;

  constructor(method: string, timeoutMs: number) {
    super(`RPC ${method} timed out after ${timeoutMs}ms`);
    this.name = 'WsTimeoutError';
    this.method = method;
    this.timeoutMs = timeoutMs;
  }
}

export class WsTransportUnavailableError extends Error {
  constructor(message = 'WebSocket transport is not connected') {
    super(message);
    this.name = 'WsTransportUnavailableError';
  }
}

export function isRpcErrorCode(value: unknown): value is RpcErrorCode {
  return typeof value === 'string' && (RPC_ERROR_CODES as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isRpcErrorShape(value: unknown): value is RpcErrorShape {
  if (!isRecord(value)) return false;
  return isRpcErrorCode(value.code) && typeof value.message === 'string';
}

export function isRpcAuthFrame(value: unknown): value is RpcAuthFrame {
  return isRecord(value) && value.kind === 'auth' && typeof value.token === 'string';
}

export function isRpcRequestFrame(value: unknown): value is RpcRequestFrame {
  if (!isRecord(value) || value.kind !== 'req') return false;
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.method === 'string' && value.method.length > 0;
}

export function isClientFrame(value: unknown): value is ClientFrame {
  return isRpcAuthFrame(value) || isRpcRequestFrame(value);
}

export function isRpcResponseFrame(value: unknown): value is RpcResponseFrame {
  if (!isRecord(value) || value.kind !== 'res') return false;
  if (typeof value.id !== 'string' || typeof value.ok !== 'boolean') return false;
  if (value.ok) return true;
  return isRpcErrorShape(value.error);
}

export function isRpcEventFrame(value: unknown): value is RpcEventFrame {
  return isRecord(value) && value.kind === 'event' && typeof value.method === 'string';
}

export function isServerFrame(value: unknown): value is ServerFrame {
  return isRpcResponseFrame(value) || isRpcEventFrame(value);
}

export function parseClientFrame(raw: string): ClientFrame | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return isClientFrame(parsed) ? parsed : null;
}

export function parseServerFrame(raw: string): ServerFrame | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return isServerFrame(parsed) ? parsed : null;
}

export function createRequestFrame(id: string, method: string, params?: unknown): RpcRequestFrame {
  return params === undefined ? { kind: 'req', id, method } : { kind: 'req', id, method, params };
}

export function createSuccessFrame(id: string, result: unknown): RpcSuccessFrame {
  return { kind: 'res', id, ok: true, result: result ?? null };
}

export function createErrorFrame(id: string, error: RpcErrorShape): RpcErrorFrame {
  return { kind: 'res', id, ok: false, error };
}

export function createEventFrame(method: string, params?: unknown): RpcEventFrame {
  return params === undefined ? { kind: 'event', method } : { kind: 'event', method, params };
}

export function toRpcErrorShape(error: unknown): RpcErrorShape {
  if (error instanceof RpcError) {
    const shape: RpcErrorShape = { code: isRpcErrorCode(error.code) ? error.code : 'INTERNAL', message: error.message };
    if (error.details !== undefined) shape.details = error.details;
    return shape;
  }
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'INTERNAL', message: message || 'Unexpected server error' };
}

export interface BootstrapData {
  account: unknown;
  accounts: unknown[];
  settings: Record<string, unknown>;
  featureFlags: Record<string, boolean>;
  recentItems: unknown[];
  onboarding: { completed: boolean };
}

export interface RpcMethodContract {
  method: string;
  params?: unknown;
  result?: unknown;
}
