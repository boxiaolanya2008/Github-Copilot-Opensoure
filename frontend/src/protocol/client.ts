import {
  DEFAULT_WS_PORT,
  DEFAULT_WS_TOKEN,
  MAX_QUEUED_MESSAGES,
  MISSING_WS_PARAMS_MESSAGE,
  RECONNECT_BASE_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
  RESPONSE_FRAME_TYPE,
  RPC_TIMEOUT_MS,
  WS_QUERY_PARAMS,
  WS_STORAGE_KEYS,
  WS_URL_REQUIRES_TOKEN_MESSAGE,
  WsCommandError,
  WsTimeoutError,
  WsTransportUnavailableError,
  isFailure,
  type CommandRequest,
  type CommandResponse,
  type InvokeOptions,
  type ServerEvent,
} from '@shared/protocol';
import {
  closeSse,
  connectSse,
  getSseStatus,
  onSseMessage,
  onSseStatus,
  resolveSseUrl,
  type SseStatus,
} from './sseClient';

export type SocketStatus = 'connecting' | 'open' | 'closed';
export type EventTransportMode = 'sse' | 'auto' | 'ws';
export { getSseStatus, onSseStatus };
export type { SseStatus };

export interface ResolveSocketUrlOptions {
  requireExplicitParams?: boolean;
}

interface PendingInvocation {
  command: string;
  frame: CommandRequest;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  timer: ReturnType<typeof setTimeout> | null;
  cleanupAbort: (() => void) | null;
  sent: boolean;
}

const pending = new Map<string, PendingInvocation>();
const queue: PendingInvocation[] = [];
const overflowQueue: PendingInvocation[] = [];
const eventHandlers = new Set<(event: ServerEvent) => void>();
const statusHandlers = new Set<(status: SocketStatus) => void>();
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

const SEEN_EVENT_ID_LIMIT = 2048;
const seenEventIds = new Set<string>();
let eventTransportMode: EventTransportMode = 'sse';
let transportStarted = false;
let sseBridgeAttached = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rememberEventId(id: string): void {
  seenEventIds.add(id);
  if (seenEventIds.size > SEEN_EVENT_ID_LIMIT) {
    const oldest = seenEventIds.values().next().value;
    if (oldest !== undefined) seenEventIds.delete(oldest);
  }
}

function collectEventIds(event: ServerEvent, transportId?: string): string[] {
  const ids: string[] = [];
  const push = (value: unknown, prefix = ''): void => {
    if (typeof value === 'string' && value.length > 0) ids.push(`${prefix}${value}`);
    else if (typeof value === 'number' && Number.isFinite(value)) ids.push(`${prefix}${value}`);
  };
  push(transportId, 'sse:');
  push(event.id);
  push(event.event_id);
  if (isRecord(event.event)) push(event.event.id);
  if (isRecord(event.data)) push(event.data.id);
  push(event.request_id);
  return ids;
}

function dispatchServerEvent(event: ServerEvent, source: 'ws' | 'sse', transportId?: string): void {
  const ids = collectEventIds(event, transportId);
  if (ids.some((id) => seenEventIds.has(id))) return;
  for (const id of ids) rememberEventId(id);
  for (const handler of eventHandlers) {
    try {
      handler(event);
    } catch (err) {
      console.error(`[${source === 'sse' ? 'SSE' : 'WebSocket'}] Handler error for`, event.type, err);
    }
  }
}

function attachSseBridge(): void {
  if (sseBridgeAttached) return;
  sseBridgeAttached = true;
  onSseMessage((message) => {
    if (eventTransportMode === 'ws') return;
    dispatchServerEvent(message.event, 'sse', message.id);
  });
}

attachSseBridge();

function startSseIfNeeded(socketUrl?: string): void {
  if (eventTransportMode === 'ws') return;
  attachSseBridge();
  connectSse({ socketUrl: socketUrl ?? resolveSocketUrl() });
}

export function connectSseEvents(): void {
  transportStarted = true;
  startSseIfNeeded();
}

export function closeSseEvents(): void {
  closeSse();
}

export function setEventTransportMode(mode: EventTransportMode): void {
  if (eventTransportMode === mode) return;
  eventTransportMode = mode;
  if (mode === 'ws') closeSse();
  else if (transportStarted) startSseIfNeeded();
}

export function getEventTransportMode(): EventTransportMode {
  return eventTransportMode;
}

function readStorage(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in private or sandboxed browsing contexts.
  }
}

function removeStorage(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    // Same as writeStorage.
  }
}

const REQUESTER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let cachedRequesterId: string | null = null;

function getRequesterId(): string {
  if (cachedRequesterId) return cachedRequesterId;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const stored = sessionStorage.getItem(WS_STORAGE_KEYS.requesterId);
      if (stored && REQUESTER_ID_PATTERN.test(stored)) {
        cachedRequesterId = stored;
        return stored;
      }
    }
  } catch {
    // sessionStorage may be blocked in sandboxed frames.
  }
  const created = makeRequestId();
  cachedRequesterId = created;
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(WS_STORAGE_KEYS.requesterId, created);
  } catch {
    // Same as getItem above.
  }
  return created;
}

function appendTransportParams(rawUrl: string): string {
  const url = new URL(rawUrl);
  url.searchParams.set(WS_QUERY_PARAMS.requesterId, getRequesterId());
  url.searchParams.set(WS_QUERY_PARAMS.sessionChannels, 'false');
  return url.toString();
}

function envValue(name: 'VITE_WS_URL' | 'VITE_WS_PORT' | 'VITE_WS_TOKEN'): string | undefined {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  return env?.[name];
}

function withToken(rawUrl: string, token: string): string {
  const relative = rawUrl.startsWith('/') && !rawUrl.startsWith('//');
  const base = typeof window === 'undefined' ? 'http://localhost' : window.location.href;
  const url = new URL(rawUrl, base);
  if (relative) url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
    throw new Error(`Invalid WebSocket URL protocol: ${url.protocol}`);
  }
  url.searchParams.set('token', token);
  return url.toString();
}

function resolveBaseSocketUrl(options: ResolveSocketUrlOptions): string {
  const search = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const queryToken = search.get(WS_QUERY_PARAMS.token);
  const queryPort = search.get(WS_QUERY_PARAMS.port);
  const queryUrl = search.get(WS_QUERY_PARAMS.url);
  const token = queryToken ?? readStorage(WS_STORAGE_KEYS.token) ?? envValue('VITE_WS_TOKEN') ?? DEFAULT_WS_TOKEN;
  const hasExplicitQuery = queryPort !== null || queryToken !== null;

  if (queryUrl !== null) {
    if (queryToken === null) throw new Error(WS_URL_REQUIRES_TOKEN_MESSAGE);
    const resolved = withToken(queryUrl, token);
    writeStorage(WS_STORAGE_KEYS.url, queryUrl);
    writeStorage(WS_STORAGE_KEYS.token, token);
    return resolved;
  }

  if (!hasExplicitQuery) {
    const storedUrl = readStorage(WS_STORAGE_KEYS.url);
    const storedToken = readStorage(WS_STORAGE_KEYS.token);
    if (storedUrl && storedToken) return withToken(storedUrl, storedToken);
    const envUrl = envValue('VITE_WS_URL');
    if (envUrl) return withToken(envUrl, token);
  }

  if (hasExplicitQuery) removeStorage(WS_STORAGE_KEYS.url);
  const portSource = queryPort ?? readStorage(WS_STORAGE_KEYS.port) ?? envValue('VITE_WS_PORT');
  if (portSource !== null && portSource !== undefined) {
    const port = Number(portSource);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid WebSocket port: ${portSource}`);
    writeStorage(WS_STORAGE_KEYS.port, String(port));
    writeStorage(WS_STORAGE_KEYS.token, token);
    return `ws://127.0.0.1:${port}?token=${encodeURIComponent(token)}`;
  }

  if (options.requireExplicitParams) throw new Error(MISSING_WS_PARAMS_MESSAGE);

  if (typeof window === 'undefined' || window.location.protocol === 'file:' || window.location.port === '5173') {
    return `ws://127.0.0.1:${DEFAULT_WS_PORT}?token=${encodeURIComponent(token)}`;
  }
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/ws?token=${encodeURIComponent(token)}`;
}

export function resolveSocketUrl(options: ResolveSocketUrlOptions = {}): string {
  return appendTransportParams(resolveBaseSocketUrl(options));
}

function removeFromQueues(entry: PendingInvocation): void {
  const inQueue = queue.indexOf(entry);
  if (inQueue !== -1) queue.splice(inQueue, 1);
  const inOverflow = overflowQueue.indexOf(entry);
  if (inOverflow !== -1) overflowQueue.splice(inOverflow, 1);
}

function settlePending(requestId: string): PendingInvocation | null {
  const entry = pending.get(requestId);
  if (!entry) return null;
  pending.delete(requestId);
  if (entry.timer !== null) clearTimeout(entry.timer);
  entry.cleanupAbort?.();
  removeFromQueues(entry);
  return entry;
}

function rejectAllPending(reason: unknown): void {
  const entries = [...pending.values()];
  pending.clear();
  queue.length = 0;
  overflowQueue.length = 0;
  for (const entry of entries) {
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.cleanupAbort?.();
    entry.reject(reason);
  }
}

function sendFrame(entry: PendingInvocation): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify(entry.frame));
    entry.sent = true;
  } catch {
    const settled = settlePending(entry.frame.request_id as string);
    settled?.reject(new WsTransportUnavailableError('WebSocket transport rejected the command.'));
  }
}

function flushQueues(): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  const flush = [...queue, ...overflowQueue];
  queue.length = 0;
  overflowQueue.length = 0;
  for (const entry of flush) {
    if (pending.has(entry.frame.request_id as string)) sendFrame(entry);
  }
}

function scheduleReconnect(): void {
  if (manualClose || reconnectTimer) return;
  const delay = Math.min(RECONNECT_BASE_DELAY_MS * Math.max(1, reconnectAttempt + 1), RECONNECT_MAX_DELAY_MS);
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectSocket();
  }, delay);
}

export function connectSocket(): void {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  manualClose = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  let url: string;
  try {
    url = resolveSocketUrl();
  } catch (err) {
    setStatus('closed');
    rejectAllPending(new WsTransportUnavailableError(err instanceof Error ? err.message : String(err)));
    scheduleReconnect();
    return;
  }
  setStatus('connecting');
  transportStarted = true;
  if (eventTransportMode !== 'ws') {
    try {
      startSseIfNeeded(url);
    } catch (err) {
      console.warn('[SSE] Unable to resolve endpoint', err);
    }
  }
  const ws = new WebSocket(url);
  socket = ws;

  ws.onopen = () => {
    if (socket !== ws) return;
    reconnectAttempt = 0;
    setStatus('open');
    flushQueues();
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
      const entry = settlePending(requestId);
      if (!entry) return;
      const response = frame as unknown as CommandResponse;
      if (isFailure(response)) {
        entry.reject(
          new WsCommandError(response.error, {
            code: response.error_code,
            publicError: response.public_error,
            data: response.data,
          }),
        );
      } else {
        entry.resolve((response as { data?: unknown }).data ?? null);
      }
      return;
    }
    if (typeof frame.type === 'string' && frame.type !== RESPONSE_FRAME_TYPE) {
      if (eventTransportMode === 'sse' && getSseStatus() === 'open') return;
      dispatchServerEvent(frame as ServerEvent, 'ws');
    }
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
  transportStarted = false;
  closeSse();
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  reconnectAttempt = 0;
  const ws = socket;
  socket = null;
  rejectAllPending(new WsTransportUnavailableError('WebSocket connection lost.'));
  setStatus('closed');
  ws?.close();
}

function makeRequestId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function enqueue(entry: PendingInvocation): void {
  if (queue.length >= MAX_QUEUED_MESSAGES) overflowQueue.push(entry);
  else queue.push(entry);
  connectSocket();
}

export function wsInvoke<T = unknown>(command: string, params: Record<string, unknown> = {}, options: InvokeOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? RPC_TIMEOUT_MS;
  if (options.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));

  const requestId = makeRequestId();
  const frame: CommandRequest = { ...params, type: command, request_id: requestId };
  options.onRequestId?.(requestId);

  return new Promise<T>((resolve, reject) => {
    const entry: PendingInvocation = {
      command,
      frame,
      resolve: resolve as (value: unknown) => void,
      reject,
      timer: null,
      cleanupAbort: null,
      sent: false,
    };
    entry.timer =
      timeoutMs > 0
        ? setTimeout(() => {
            const settled = settlePending(requestId);
            if (settled) settled.reject(new WsTimeoutError(command, timeoutMs));
          }, timeoutMs)
        : null;

    if (options.signal) {
      const onAbort = () => {
        const settled = settlePending(requestId);
        if (settled) settled.reject(new DOMException('Aborted', 'AbortError'));
      };
      options.signal.addEventListener('abort', onAbort, { once: true });
      entry.cleanupAbort = () => options.signal?.removeEventListener('abort', onAbort);
    }

    pending.set(requestId, entry);

    if (socket && socket.readyState === WebSocket.OPEN) {
      sendFrame(entry);
      return;
    }
    if (options.queueIfDisconnected === false || command === 'track_telemetry') {
      const settled = settlePending(requestId);
      settled?.reject(new WsTransportUnavailableError('WebSocket transport rejected the command.'));
      return;
    }
    enqueue(entry);
  });
}
