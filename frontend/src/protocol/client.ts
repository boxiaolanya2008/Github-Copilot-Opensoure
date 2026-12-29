import {
  DEFAULT_WS_PORT,
  DEFAULT_WS_TOKEN,
  RPC_TIMEOUT_MS,
  WsCommandError,
  WsTimeoutError,
  WsTransportUnavailableError,
  isFailure,
  type CommandResponse,
  type InvokeOptions,
  type ServerEvent,
} from '@shared/protocol';

export type SocketStatus = 'connecting' | 'open' | 'closed';

interface Pending {
  command: string;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
  abort?: () => void;
}

const pending = new Map<string, Pending>();
const eventHandlers = new Set<(event: ServerEvent) => void>();
const statusHandlers = new Set<(status: SocketStatus) => void>();
const queued: Array<{ command: string; params: Record<string, unknown>; options: InvokeOptions }> = [];
let socket: WebSocket | null = null;
let status: SocketStatus = 'closed';
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;
let manualClose = false;

function setStatus(next: SocketStatus): void {
  if (status === next) return;
  status = next;
  for (const handler of statusHandlers) handler(next);
}

export function getSocketStatus(): SocketStatus {
  return status;
}

export function onSocketStatus(handler: (status: SocketStatus) => void): () => void {
  statusHandlers.add(handler);
  return () => statusHandlers.delete(handler);
}

export function onServerEvent(handler: (event: ServerEvent) => void): () => void {
  eventHandlers.add(handler);
  return () => eventHandlers.delete(handler);
}

function resolveSocketUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const wsToken = params.get('ws_token') || localStorage.getItem('copilot:browser-websocket-token') || import.meta.env.VITE_WS_TOKEN || DEFAULT_WS_TOKEN;
  const explicitUrl = params.get('ws_url') || import.meta.env.VITE_WS_URL;
  if (explicitUrl) {
    try {
      const url = new URL(explicitUrl);
      if (url.protocol === 'ws:' || url.protocol === 'wss:') {
        url.searchParams.set('token', wsToken);
        return url.toString();
      }
    } catch {
      return null;
    }
  }
  const queryPort = params.get('ws_port') || localStorage.getItem('copilot:browser-websocket-port');
  if (queryPort) {
    const port = Number(queryPort);
    if (Number.isInteger(port) && port >= 1 && port <= 65535) return `ws://127.0.0.1:${port}?token=${encodeURIComponent(wsToken)}`;
  }
  const envPort = import.meta.env.VITE_WS_PORT || String(DEFAULT_WS_PORT);
  if (window.location.port === '5173' || window.location.protocol === 'file:') {
    return `ws://127.0.0.1:${envPort}?token=${encodeURIComponent(wsToken)}`;
  }
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/ws?token=${encodeURIComponent(wsToken)}`;
}

function rejectAllPending(reason: unknown): void {
  for (const [id, entry] of pending) {
    clearTimeout(entry.timer);
    entry.abort?.();
    entry.reject(reason);
    pending.delete(id);
  }
}

function flushQueued(): void {
  while (queued.length > 0 && status === 'open') {
    const next = queued.shift();
    if (next) void wsInvoke(next.command, next.params, next.options).catch(() => {});
  }
}

function scheduleReconnect(): void {
  if (manualClose || reconnectTimer) return;
  const delay = Math.min(500 * 2 ** reconnectAttempt, 5000);
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectSocket();
  }, delay);
}

export function connectSocket(): void {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  manualClose = false;
  const url = resolveSocketUrl();
  if (!url) {
    setStatus('closed');
    return;
  }
  setStatus('connecting');
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const ws = new WebSocket(url);
  socket = ws;

  ws.onopen = () => {
    reconnectAttempt = 0;
    setStatus('open');
    flushQueued();
  };

  ws.onmessage = (event) => {
    let frame: Record<string, unknown>;
    try {
      frame = JSON.parse(String(event.data)) as Record<string, unknown>;
    } catch {
      return;
    }
    const requestId = frame.request_id;
    if (typeof requestId === 'string' && pending.has(requestId)) {
      const entry = pending.get(requestId)!;
      pending.delete(requestId);
      clearTimeout(entry.timer);
      entry.abort?.();
      const response = frame as unknown as CommandResponse;
      if (isFailure(response)) {
        entry.reject(new WsCommandError(response.error, { code: response.error_code, publicError: response.public_error, data: response.data }));
      } else {
        entry.resolve((response as { data?: unknown }).data ?? null);
      }
      return;
    }
    if (typeof frame.type === 'string') {
      for (const handler of eventHandlers) handler(frame as ServerEvent);
    }
  };

  ws.onerror = () => {
    if (socket === ws) setStatus('closed');
  };

  ws.onclose = () => {
    if (socket !== ws) return;
    socket = null;
    rejectAllPending(new WsTransportUnavailableError('WebSocket connection lost.'));
    setStatus('closed');
    scheduleReconnect();
  };
}

export function closeSocket(): void {
  manualClose = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  socket?.close();
  socket = null;
  setStatus('closed');
}

function makeRequestId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function wsInvoke<T = unknown>(command: string, params: Record<string, unknown> = {}, options: InvokeOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? RPC_TIMEOUT_MS;
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    if (options.queueIfDisconnected !== false) {
      queued.push({ command, params, options });
      connectSocket();
      return new Promise<T>((resolve, reject) => {
        const wait = setInterval(() => {
          if (status === 'open') {
            clearInterval(wait);
            void wsInvoke<T>(command, params, { ...options, queueIfDisconnected: false }).then(resolve, reject);
          }
        }, 50);
        setTimeout(() => {
          clearInterval(wait);
          reject(new WsTransportUnavailableError('WebSocket transport rejected the command.'));
        }, timeoutMs);
      });
    }
    return Promise.reject(new WsTransportUnavailableError('WebSocket transport rejected the command.'));
  }

  const requestId = makeRequestId();
  options.onRequestId?.(requestId);
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const entry = pending.get(requestId);
      if (!entry) return;
      pending.delete(requestId);
      entry.abort?.();
      reject(new WsTimeoutError(command, timeoutMs));
    }, timeoutMs);
    const abort = () => {
      const entry = pending.get(requestId);
      if (!entry) return;
      pending.delete(requestId);
      clearTimeout(entry.timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    pending.set(requestId, { command, resolve: resolve as (value: unknown) => void, reject, timer, abort });
    if (options.signal) {
      if (options.signal.aborted) {
        abort();
        return;
      }
      options.signal.addEventListener('abort', abort, { once: true });
    }
    socket!.send(JSON.stringify({ type: command, request_id: requestId, ...params }));
  });
}
