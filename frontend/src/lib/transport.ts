import {
  AUTH_FRAME_ID,
  DEFAULT_WS_PORT,
  DEFAULT_WS_TOKEN,
  RECONNECT_BASE_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
  RPC_TIMEOUT_MS,
  RpcError,
  WS_PATH,
  WS_UNAUTHORIZED_CLOSE_CODE,
  WsTimeoutError,
  WsTransportUnavailableError,
  createRequestFrame,
  parseServerFrame,
  type RpcErrorCode,
  type RpcErrorShape,
  type RpcRequestFrame,
} from '@shared/protocol';

export type TransportStatus = 'connecting' | 'online' | 'offline';

export interface InvokeOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

interface PendingRequest {
  frame: RpcRequestFrame;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
  cleanupAbort: (() => void) | null;
}

const pending = new Map<string, PendingRequest>();
const eventHandlers = new Map<string, Set<(payload: unknown) => void>>();
const statusListeners = new Set<(status: TransportStatus) => void>();

let socket: WebSocket | null = null;
let status: TransportStatus = 'offline';
let reconnectAttempt = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let manualClose = true;
let started = false;

function setStatus(next: TransportStatus): void {
  if (status === next) return;
  status = next;
  for (const listener of statusListeners) listener(next);
}

export function getTransportStatus(): TransportStatus {
  return status;
}

export function subscribeTransportStatus(listener: (status: TransportStatus) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function readStorage(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function readQuery(): URLSearchParams {
  if (typeof window === 'undefined') return new URLSearchParams();
  return new URL(window.location.href).searchParams;
}

function resolveSocketUrl(): string {
  const params = readQuery();
  const token = params.get('ws_token') || import.meta.env.VITE_WS_TOKEN || readStorage('copilot-rebuild.wsToken') || DEFAULT_WS_TOKEN;
  const explicit = params.get('ws_url') || import.meta.env.VITE_WS_URL || readStorage('copilot-rebuild.wsUrl');
  if (explicit) {
    const separator = explicit.includes('?') ? '&' : '?';
    return `${explicit}${separator}token=${encodeURIComponent(token)}`;
  }

  const rawPort = params.get('ws_port') || readStorage('copilot-rebuild.wsPort');
  if (rawPort) {
    const port = Number(rawPort);
    if (Number.isInteger(port) && port >= 1 && port <= 65535) {
      return `ws://127.0.0.1:${port}${WS_PATH}?token=${encodeURIComponent(token)}`;
    }
  }

  if (typeof window === 'undefined') {
    return `ws://127.0.0.1:${DEFAULT_WS_PORT}${WS_PATH}?token=${encodeURIComponent(token)}`;
  }
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}${WS_PATH}?token=${encodeURIComponent(token)}`;
}

function rejectAllPending(reason: unknown): void {
  for (const [id, entry] of pending) {
    clearTimeout(entry.timer);
    entry.cleanupAbort?.();
    entry.reject(reason);
    pending.delete(id);
  }
}

function transmit(entry: PendingRequest): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify(entry.frame));
  } catch {
    // The close handler schedules a reconnect and pending requests are resent.
  }
}

function flushPending(): void {
  for (const entry of pending.values()) transmit(entry);
}

function scheduleReconnect(): void {
  if (manualClose || reconnectTimer) return;
  const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** reconnectAttempt, RECONNECT_MAX_DELAY_MS);
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectTransport();
  }, delay);
}

function handleServerFrame(raw: string): void {
  const frame = parseServerFrame(raw);
  if (!frame) return;

  if (frame.kind === 'event') {
    const handlers = eventHandlers.get(frame.method);
    if (!handlers) return;
    for (const handler of handlers) {
      try {
        handler(frame.params);
      } catch (error) {
        console.error(`[transport] Event handler for ${frame.method} failed`, error);
      }
    }
    return;
  }

  if (!frame.ok && frame.id === AUTH_FRAME_ID && frame.error.code === 'UNAUTHORIZED') {
    return;
  }

  const entry = pending.get(frame.id);
  if (!entry) return;
  pending.delete(frame.id);
  clearTimeout(entry.timer);
  entry.cleanupAbort?.();
  if (frame.ok) entry.resolve(frame.result);
  else entry.reject(new RpcError(frame.error.code, frame.error.message, frame.error.details));
}

export function connectTransport(): void {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  manualClose = false;
  started = true;
  setStatus('connecting');
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  let ws: WebSocket;
  try {
    ws = new WebSocket(resolveSocketUrl());
  } catch {
    setStatus('offline');
    scheduleReconnect();
    return;
  }
  socket = ws;

  ws.onopen = () => {
    if (socket !== ws) return;
    reconnectAttempt = 0;
    setStatus('online');
    flushPending();
  };

  ws.onmessage = (event) => {
    if (socket !== ws) return;
    handleServerFrame(String(event.data));
  };

  ws.onerror = () => {
    if (socket === ws) setStatus('offline');
  };

  ws.onclose = (event) => {
    if (socket !== ws) return;
    socket = null;

    if (event.code === WS_UNAUTHORIZED_CLOSE_CODE) {
      started = false;
      manualClose = true;
      rejectAllPending(new RpcError('UNAUTHORIZED', 'WebSocket authentication failed'));
      setStatus('offline');
      return;
    }

    if (manualClose) {
      setStatus('offline');
      return;
    }

    setStatus('offline');
    scheduleReconnect();
  };
}

export function closeTransport(): void {
  manualClose = true;
  started = false;
  reconnectAttempt = 0;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const current = socket;
  socket = null;
  if (current) current.close();
  setStatus('offline');
  rejectAllPending(new WsTransportUnavailableError('WebSocket transport closed'));
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createAbortError(): Error {
  const error = new Error('The RPC request was aborted');
  error.name = 'AbortError';
  return error;
}

export function invoke<T = unknown>(method: string, params?: unknown, options: InvokeOptions = {}): Promise<T> {
  if (!started || manualClose) {
    return Promise.reject(new WsTransportUnavailableError());
  }
  if (options.signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  const id = makeId();
  const timeoutMs = options.timeoutMs && options.timeoutMs > 0 ? options.timeoutMs : RPC_TIMEOUT_MS;

  return new Promise<T>((resolve, reject) => {
    const cleanupAbort = (): void => {
      options.signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = (): void => {
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      clearTimeout(entry.timer);
      entry.cleanupAbort?.();
      reject(createAbortError());
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const timer = setTimeout(() => {
      if (!pending.delete(id)) return;
      cleanupAbort();
      reject(new WsTimeoutError(method, timeoutMs));
    }, timeoutMs);

    const entry: PendingRequest = {
      frame: createRequestFrame(id, method, params),
      resolve: resolve as (value: unknown) => void,
      reject,
      timer,
      cleanupAbort,
    };
    pending.set(id, entry);
    transmit(entry);
  });
}

export function subscribe(method: string, handler: (payload: unknown) => void): () => void {
  let handlers = eventHandlers.get(method);
  if (!handlers) {
    handlers = new Set();
    eventHandlers.set(method, handlers);
  }
  handlers.add(handler);
  return () => {
    handlers?.delete(handler);
    if (handlers && handlers.size === 0) eventHandlers.delete(method);
  };
}

export function rpcErrorCode(error: unknown): RpcErrorCode | null {
  if (error instanceof RpcError) return error.code;
  return null;
}

export function rpcErrorMessage(error: unknown): string {
  if (error instanceof RpcError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}

export type { RpcErrorShape };
