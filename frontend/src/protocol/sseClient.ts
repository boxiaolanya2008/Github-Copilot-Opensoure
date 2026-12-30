import {
  DEFAULT_WS_PORT,
  DEFAULT_WS_TOKEN,
  RECONNECT_BASE_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
  WS_QUERY_PARAMS,
  WS_STORAGE_KEYS,
  type ServerEvent,
} from '@shared/protocol';

export type SseStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface SseFrame {
  id?: string;
  event?: string;
  data: string;
  retry?: number;
}

export interface SseMessage {
  event: ServerEvent;
  frame: SseFrame;
  id?: string;
}

export interface SseParser {
  push(chunk: string): void;
  reset(): void;
}

export interface ResolveSseUrlOptions {
  socketUrl?: string;
  token?: string;
  port?: string | number;
  baseUrl?: string;
}

export interface ConnectSseOptions extends ResolveSseUrlOptions {
  url?: string;
  lastEventId?: string | null;
  heartbeatTimeoutMs?: number;
  reconnectBaseDelayMs?: number;
  reconnectMaxDelayMs?: number;
  fetchImpl?: typeof fetch;
}

interface NormalizedSseOptions {
  heartbeatTimeoutMs: number;
  reconnectBaseDelayMs: number;
  reconnectMaxDelayMs: number;
  fetchImpl: typeof fetch | undefined;
}

export const SSE_PATH = '/events';
export const DEFAULT_SSE_HEARTBEAT_TIMEOUT_MS = 45_000;

const messageHandlers = new Set<(message: SseMessage) => void>();
const statusHandlers = new Set<(status: SseStatus) => void>();

let status: SseStatus = 'idle';
let activeUrl: string | null = null;
let activeOptions: NormalizedSseOptions | null = null;
let abortController: AbortController | null = null;
let eventSource: EventSource | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;
let serverRetryMs: number | null = null;
let lastEventId: string | null = null;
let manualClose = false;
let connectionToken = 0;
let disabledUrl: string | null = null;

let pendingMessages: SseMessage[] = [];
let flushScheduled = false;
let flushRafId: number | null = null;

function deliverPendingMessages(): void {
  flushScheduled = false;
  if (flushRafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(flushRafId);
  flushRafId = null;
  if (pendingMessages.length === 0) return;
  const batch = pendingMessages;
  pendingMessages = [];
  for (const message of batch) {
    for (const handler of [...messageHandlers]) {
      try {
        handler(message);
      } catch (err) {
        console.error('[SSE] Handler error for', message.event.type, err);
      }
    }
  }
}

function scheduleFlush(): void {
  if (flushScheduled) return;
  flushScheduled = true;
  if (typeof requestAnimationFrame === 'function') {
    flushRafId = requestAnimationFrame(() => {
      flushRafId = null;
      deliverPendingMessages();
    });
    return;
  }
  if (typeof queueMicrotask === 'function') queueMicrotask(deliverPendingMessages);
  else setTimeout(deliverPendingMessages, 0);
}

export function flushSseMessages(): void {
  deliverPendingMessages();
}

export function createSseParser(onFrame: (frame: SseFrame) => void): SseParser {
  let buffer = '';
  let dataLines: string[] = [];
  let eventName: string | undefined;
  let frameId: string | undefined;
  let retry: number | undefined;
  let started = false;

  const dispatch = (): void => {
    if (dataLines.length > 0 || retry !== undefined) {
      const frame: SseFrame = { data: dataLines.join('\n') };
      if (frameId !== undefined) frame.id = frameId;
      if (eventName !== undefined) frame.event = eventName;
      if (retry !== undefined) frame.retry = retry;
      onFrame(frame);
    }
    dataLines = [];
    eventName = undefined;
    frameId = undefined;
    retry = undefined;
  };

  const processLine = (line: string): void => {
    if (line.length === 0) {
      dispatch();
      return;
    }
    if (line.startsWith(':')) return;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    switch (field) {
      case 'data':
        dataLines.push(value);
        break;
      case 'event':
        eventName = value;
        break;
      case 'id':
        if (!value.includes('\u0000')) frameId = value;
        break;
      case 'retry':
        if (/^\d+$/.test(value)) retry = Number(value);
        break;
      default:
        break;
    }
  };

  return {
    push(chunk: string): void {
      if (!chunk) return;
      if (!started) {
        started = true;
        if (chunk.charCodeAt(0) === 0xfeff) chunk = chunk.slice(1);
      }
      buffer += chunk;
      for (;;) {
        let index = -1;
        let separatorLength = 1;
        for (let cursor = 0; cursor < buffer.length; cursor += 1) {
          const code = buffer.charCodeAt(cursor);
          if (code === 10) {
            index = cursor;
            separatorLength = 1;
            break;
          }
          if (code === 13) {
            if (cursor + 1 >= buffer.length) return;
            index = cursor;
            separatorLength = buffer.charCodeAt(cursor + 1) === 10 ? 2 : 1;
            break;
          }
        }
        if (index === -1) return;
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + separatorLength);
        processLine(line);
      }
    },
    reset(): void {
      buffer = '';
      dataLines = [];
      eventName = undefined;
      frameId = undefined;
      retry = undefined;
      started = false;
    },
  };
}

function envValue(name: 'VITE_WS_TOKEN' | 'VITE_WS_PORT' | 'VITE_SSE_URL'): string | undefined {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  return env?.[name];
}

function readStorage(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function resolveSseUrl(options: ResolveSseUrlOptions = {}): string {
  if (options.socketUrl) {
    const socket = new URL(options.socketUrl, 'ws://127.0.0.1');
    const token = options.token ?? socket.searchParams.get('token') ?? socket.searchParams.get('ws_token') ?? DEFAULT_WS_TOKEN;
    const port = options.port ?? (socket.port || String(DEFAULT_WS_PORT));
    socket.protocol = socket.protocol === 'wss:' ? 'https:' : 'http:';
    socket.pathname = SSE_PATH;
    socket.search = '';
    socket.hash = '';
    socket.searchParams.set('token', token);
    socket.searchParams.set(WS_QUERY_PARAMS.port, String(port));
    return socket.toString();
  }

  const search = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const token =
    options.token ??
    search.get('token') ??
    search.get('ws_token') ??
    readStorage(WS_STORAGE_KEYS.token) ??
    envValue('VITE_WS_TOKEN') ??
    DEFAULT_WS_TOKEN;
  const portSource =
    options.port ??
    search.get(WS_QUERY_PARAMS.port) ??
    readStorage(WS_STORAGE_KEYS.port) ??
    envValue('VITE_WS_PORT') ??
    DEFAULT_WS_PORT;
  const port = Number(portSource);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid WebSocket port: ${portSource}`);

  let base = options.baseUrl ?? envValue('VITE_SSE_URL');
  if (!base) {
    const browserHttp =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
      window.location.port !== '5173';
    base = browserHttp ? window.location.origin : `http://127.0.0.1:${port}`;
  }
  const url = new URL(SSE_PATH, base);
  url.searchParams.set('token', token);
  url.searchParams.set(WS_QUERY_PARAMS.port, String(port));
  return url.toString();
}

export function getSseStatus(): SseStatus {
  return status;
}

export function getSseLastEventId(): string | null {
  return lastEventId;
}

export function onSseStatus(handler: (status: SseStatus) => void): () => void {
  statusHandlers.add(handler);
  return () => statusHandlers.delete(handler);
}

export function onSseMessage(handler: (message: SseMessage) => void): () => void {
  messageHandlers.add(handler);
  return () => messageHandlers.delete(handler);
}

function setStatus(next: SseStatus): void {
  if (status === next) return;
  status = next;
  for (const handler of statusHandlers) handler(next);
}

function clearTimers(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (heartbeatTimer) {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function emitFrame(frame: SseFrame): void {
  if (frame.retry !== undefined) serverRetryMs = frame.retry;
  if (frame.id !== undefined && frame.id.length > 0) lastEventId = frame.id;
  let payload: unknown = null;
  try {
    payload = JSON.parse(frame.data);
  } catch {
    payload = null;
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return;
  const record = payload as Record<string, unknown>;
  const type = typeof record.type === 'string' && record.type.length > 0 ? record.type : undefined;
  let event: ServerEvent | null = null;
  if (type) event = record as ServerEvent;
  else if (frame.event && frame.event !== 'message') event = { ...record, type: frame.event };
  if (!event) return;
  const message: SseMessage = { event, frame };
  if (frame.id !== undefined) message.id = frame.id;
  pendingMessages.push(message);
  scheduleFlush();
}

function buildRequestUrl(url: string, since: string | null): string {
  if (!since) return url;
  if (!/^-?\d+$/.test(since)) return url;
  const parsed = new URL(url, 'http://localhost');
  parsed.searchParams.set('since', since);
  return parsed.toString();
}

function resetHeartbeat(token: number): void {
  if (heartbeatTimer) clearTimeout(heartbeatTimer);
  const options = activeOptions;
  if (!options) return;
  heartbeatTimer = setTimeout(() => {
    if (token !== connectionToken) return;
    abortController?.abort();
  }, options.heartbeatTimeoutMs);
}

function scheduleReconnect(token: number): void {
  if (token !== connectionToken || manualClose) return;
  if (heartbeatTimer) {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = null;
  }
  abortController = null;
  const options = activeOptions;
  if (!options) return;
  setStatus('reconnecting');
  const delay =
    serverRetryMs !== null
      ? Math.min(serverRetryMs, options.reconnectMaxDelayMs)
      : Math.min(options.reconnectBaseDelayMs * Math.max(1, reconnectAttempt + 1), options.reconnectMaxDelayMs);
  reconnectAttempt += 1;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (token !== connectionToken || manualClose) return;
    void connectFetch(token);
  }, Math.max(0, delay));
}

async function connectFetch(token: number): Promise<void> {
  const options = activeOptions;
  const url = activeUrl;
  if (!options || !url) return;
  const fetchImpl = options.fetchImpl;
  if (!fetchImpl) return;

  const controller = new AbortController();
  abortController = controller;
  const headers: Record<string, string> = { Accept: 'text/event-stream', 'Cache-Control': 'no-cache' };
  if (lastEventId) headers['Last-Event-ID'] = lastEventId;
  const requestUrl = buildRequestUrl(url, lastEventId);

  let response: Response;
  try {
    response = await fetchImpl(requestUrl, { method: 'GET', headers, signal: controller.signal, cache: 'no-store' });
  } catch {
    if (token === connectionToken && !manualClose) scheduleReconnect(token);
    return;
  }
  if (token !== connectionToken) {
    controller.abort();
    return;
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403 || response.status === 404 || response.status === 405) {
      disabledUrl = url;
      closeInternal(false);
      return;
    }
    scheduleReconnect(token);
    return;
  }
  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  if (contentType && !contentType.includes('text/event-stream')) {
    disabledUrl = url;
    closeInternal(false);
    return;
  }
  const body = response.body;
  if (!body || typeof body.getReader !== 'function') {
    scheduleReconnect(token);
    return;
  }

  reconnectAttempt = 0;
  setStatus('open');
  resetHeartbeat(token);
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser(emitFrame);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (token !== connectionToken) break;
      resetHeartbeat(token);
      parser.push(decoder.decode(value, { stream: true }));
    }
  } catch {
    if (token === connectionToken && !manualClose) scheduleReconnect(token);
    return;
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Stream is already closed or aborted.
    }
  }
  if (token !== connectionToken) return;
  if (manualClose) {
    setStatus('closed');
    return;
  }
  scheduleReconnect(token);
}

function attachEventSource(source: EventSource, token: number): void {
  eventSource = source;
  const handle = (raw: Event, fallbackEvent?: string): void => {
    if (token !== connectionToken) return;
    const message = raw as MessageEvent<string>;
    const frame: SseFrame = { data: typeof message.data === 'string' ? message.data : String(message.data) };
    if (message.lastEventId) frame.id = message.lastEventId;
    if (fallbackEvent) frame.event = fallbackEvent;
    emitFrame(frame);
  };
  source.onopen = () => {
    if (token !== connectionToken) return;
    reconnectAttempt = 0;
    setStatus('open');
  };
  source.onerror = () => {
    if (token !== connectionToken || manualClose) return;
    if (source.readyState === 2) {
      eventSource = null;
      scheduleReconnect(token);
    } else {
      setStatus('reconnecting');
    }
  };
  source.onmessage = (event) => handle(event, 'message');
  source.addEventListener('server_event', (event) => handle(event, 'server_event'));
}

function closeInternal(manual: boolean): void {
  deliverPendingMessages();
  if (manual) manualClose = true;
  connectionToken += 1;
  clearTimers();
  abortController?.abort();
  abortController = null;
  eventSource?.close();
  eventSource = null;
  activeUrl = null;
  activeOptions = null;
  if (manual) {
    reconnectAttempt = 0;
    serverRetryMs = null;
  }
  setStatus('closed');
}

export function connectSse(options: ConnectSseOptions = {}): void {
  let url: string;
  try {
    url = options.url ?? resolveSseUrl(options);
  } catch (err) {
    console.warn('[SSE] Unable to resolve endpoint', err);
    return;
  }
  if (disabledUrl === url) return;
  if (activeUrl === url && (status === 'open' || status === 'connecting' || status === 'reconnecting')) return;

  clearTimers();
  abortController?.abort();
  abortController = null;
  eventSource?.close();
  eventSource = null;

  manualClose = false;
  connectionToken += 1;
  const token = connectionToken;
  activeUrl = url;
  reconnectAttempt = 0;
  serverRetryMs = null;
  if (options.lastEventId !== undefined) lastEventId = options.lastEventId;
  const fetchImpl = options.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  activeOptions = {
    heartbeatTimeoutMs: options.heartbeatTimeoutMs ?? DEFAULT_SSE_HEARTBEAT_TIMEOUT_MS,
    reconnectBaseDelayMs: options.reconnectBaseDelayMs ?? RECONNECT_BASE_DELAY_MS,
    reconnectMaxDelayMs: options.reconnectMaxDelayMs ?? RECONNECT_MAX_DELAY_MS,
    fetchImpl,
  };
  setStatus('connecting');
  if (fetchImpl) {
    void connectFetch(token);
    return;
  }
  if (typeof EventSource !== 'undefined') {
    attachEventSource(new EventSource(url), token);
    return;
  }
  manualClose = true;
  setStatus('closed');
}

export function closeSse(): void {
  closeInternal(true);
  lastEventId = null;
  disabledUrl = null;
}
