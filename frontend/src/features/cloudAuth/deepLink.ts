import { CLOUD_AUTH_SCHEME } from '@shared/domain/cloud';

export { CLOUD_AUTH_SCHEME };
export const CLOUD_AUTH_DEEP_LINK_EVENT = 'myapp://';
export const CLOUD_AUTH_BROADCAST_CHANNEL = 'myapp-auth';
export const CLOUD_AUTH_STORAGE_KEY = 'myapp:auth:callback';

const DEDUPE_WINDOW_MS = 5000;
const CLOUD_AUTH_CALLBACK_BASE = 'myapp://auth/callback';
const AUTH_PATH_SEGMENTS = new Set(['auth', 'callback']);

export interface CloudAuthCallback {
  ticket: string | null;
  code: string | null;
  state: string | null;
  rawUrl: string;
}

export interface DeepLinkWindowGlobal extends Window {
  __TAURI__?: {
    event?: {
      listen?: (
        event: string,
        handler: (event: { payload?: unknown }) => void,
      ) => Promise<() => void> | (() => void);
    };
  };
  __TAURI_INTERNALS__?: unknown;
}

function parseUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('?') || trimmed.startsWith('#')) {
    try {
      return new URL(`${CLOUD_AUTH_CALLBACK_BASE}${trimmed}`);
    } catch {
      return null;
    }
  }
  try {
    return new URL(trimmed);
  } catch {
    return null;
  }
}

function isMyAppAuthTarget(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split('/').map((segment) => segment.toLowerCase()).filter(Boolean);
  if (host) {
    if (host !== 'auth') return false;
    return segments.every((segment) => AUTH_PATH_SEGMENTS.has(segment));
  }
  return segments.length > 0 && segments[0] === 'auth' && segments.slice(1).every((segment) => AUTH_PATH_SEGMENTS.has(segment));
}

export function parseCloudAuthCallback(input: string): CloudAuthCallback | null {
  const parsed = parseUrl(input);
  if (!parsed) return null;
  const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();
  if (scheme === CLOUD_AUTH_SCHEME) {
    if (!isMyAppAuthTarget(parsed)) return null;
  } else if (scheme !== 'http' && scheme !== 'https') {
    return null;
  } else if (!parsed.pathname.includes('/auth') && !parsed.pathname.endsWith('/index.php')) {
    return null;
  }
  const ticket = parsed.searchParams.get('ticket')?.trim() || null;
  const code = parsed.searchParams.get('code')?.trim() || null;
  const state = parsed.searchParams.get('state')?.trim() || null;
  if (!ticket && !code) return null;
  return { ticket, code, state, rawUrl: parsed.toString() };
}

const TICKET_PATTERN = /^[A-Za-z0-9._~+/=-]+$/;

export function extractCloudAuthTicket(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const callback = parseCloudAuthCallback(trimmed);
  if (callback) return callback.ticket;
  if (trimmed.includes('://')) return null;
  if (trimmed.includes('?ticket=')) return parseCloudAuthCallback(`?${trimmed.split('?')[1]}`)?.ticket ?? null;
  return TICKET_PATTERN.test(trimmed) ? trimmed : null;
}

const recentCallbacks = new Map<string, number>();

function callbackKey(callback: CloudAuthCallback): string {
  return callback.ticket ?? `${callback.code ?? ''}:${callback.state ?? ''}`;
}

function acceptCallback(callback: CloudAuthCallback | null, dedupeWindowMs: number): CloudAuthCallback | null {
  if (!callback) return null;
  const key = callbackKey(callback);
  const now = Date.now();
  const seenAt = recentCallbacks.get(key);
  if (seenAt !== undefined && now - seenAt < dedupeWindowMs) return null;
  recentCallbacks.set(key, now);
  for (const [entryKey, entryTime] of recentCallbacks) {
    if (now - entryTime >= dedupeWindowMs) recentCallbacks.delete(entryKey);
  }
  return callback;
}

export function resetCloudAuthDeepLinkDedupe(): void {
  recentCallbacks.clear();
}

export interface CloudAuthDeepLinkOptions {
  onCallback: (callback: CloudAuthCallback) => void;
  window?: DeepLinkWindowGlobal | null;
  location?: Location | null;
  storage?: Storage | null;
  consumeInitialLocation?: boolean;
  dedupeWindowMs?: number;
}

function readDetailUrl(detail: unknown): string | null {
  if (typeof detail === 'string') return detail;
  if (detail && typeof detail === 'object') {
    const record = detail as Record<string, unknown>;
    if (typeof record.rawUrl === 'string') return record.rawUrl;
    if (typeof record.url === 'string') return record.url;
    if (typeof record.href === 'string') return record.href;
  }
  return null;
}

export function registerCloudAuthDeepLink(options: CloudAuthDeepLinkOptions): () => void {
  const win = options.window === undefined ? (typeof window === 'undefined' ? null : (window as DeepLinkWindowGlobal)) : options.window;
  const location = options.location === undefined ? (typeof window === 'undefined' ? null : window.location) : options.location;
  const storage = options.storage === undefined ? (() => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  })() : options.storage;
  const dedupeWindowMs = options.dedupeWindowMs ?? DEDUPE_WINDOW_MS;
  const disposers: Array<() => void> = [];
  const consumedKeys = new Set<string>();

  const handleUrl = (rawUrl: string | null | undefined): boolean => {
    if (!rawUrl) return false;
    const callback = acceptCallback(parseCloudAuthCallback(rawUrl), dedupeWindowMs);
    if (!callback) return false;
    options.onCallback(callback);
    return true;
  };

  const handleEvent = (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    handleUrl(readDetailUrl(detail) ?? readDetailUrl(event));
  };

  if (win) {
    win.addEventListener(CLOUD_AUTH_DEEP_LINK_EVENT, handleEvent);
    disposers.push(() => win.removeEventListener(CLOUD_AUTH_DEEP_LINK_EVENT, handleEvent));
  }

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel(CLOUD_AUTH_BROADCAST_CHANNEL);
      channel.onmessage = (event) => {
        const data = event.data as unknown;
        if (typeof data === 'string') handleUrl(data);
        else if (data && typeof data === 'object') {
          const record = data as Record<string, unknown>;
          handleUrl(readDetailUrl(record.url ?? record) ?? readDetailUrl(record));
        }
      };
      disposers.push(() => channel?.close());
    }
  } catch {
    channel = null;
  }

  if (win) {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== CLOUD_AUTH_STORAGE_KEY || !event.newValue) return;
      const raw = event.newValue;
      try {
        storage?.removeItem(CLOUD_AUTH_STORAGE_KEY);
      } catch {
        // Removal may fail in restricted storage contexts; dedupe still protects us.
      }
      handleUrl(raw);
    };
    win.addEventListener('storage', onStorage);
    disposers.push(() => win.removeEventListener('storage', onStorage));
  }

  const checkLocation = () => {
    if (!location) return;
    const search = location.search ?? '';
    if (!search || search === '?') return;
    const key = `${location.pathname}${search}`;
    if (consumedKeys.has(key)) return;
    if (handleUrl(search)) consumedKeys.add(key);
  };

  const consumeInitial = options.consumeInitialLocation !== false;
  if (consumeInitial) {
    try {
      const current = storage?.getItem(CLOUD_AUTH_STORAGE_KEY);
      if (current) {
        storage?.removeItem(CLOUD_AUTH_STORAGE_KEY);
        handleUrl(current);
      }
    } catch {
      // Storage access is optional.
    }
    checkLocation();
    if (win) {
      win.addEventListener('popstate', checkLocation);
      win.addEventListener('hashchange', checkLocation);
      disposers.push(() => win.removeEventListener('popstate', checkLocation));
      disposers.push(() => win.removeEventListener('hashchange', checkLocation));
    }
  }

  const tauriListen = win?.__TAURI__?.event?.listen;
  if (typeof tauriListen === 'function') {
    try {
      const pending = tauriListen('deep-link://new-url', (event) => {
        const payload = event?.payload;
        if (Array.isArray(payload)) payload.forEach((url) => handleUrl(typeof url === 'string' ? url : readDetailUrl(url)));
        else handleUrl(readDetailUrl(payload));
      });
      if (pending && typeof (pending as Promise<() => void>).then === 'function') {
        void (pending as Promise<() => void>).then((unlisten) => {
          if (typeof unlisten === 'function') disposers.push(unlisten);
        }).catch(() => {});
      } else if (typeof pending === 'function') {
        disposers.push(pending as () => void);
      }
    } catch {
      // Tauri deep-link plugin is optional.
    }
  }

  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        dispose();
      } catch {
        // Ignore teardown errors from optional bridges.
      }
    }
  };
}

export interface NotifyCloudAuthOptions {
  window?: Window | null;
  storage?: Storage | null;
  broadcastChannelName?: string;
}

export function notifyCloudAuthCallback(url: string, target?: NotifyCloudAuthOptions): void {
  const win = target?.window === undefined ? (typeof window === 'undefined' ? null : window) : target.window;
  if (win) {
    win.dispatchEvent(new CustomEvent(CLOUD_AUTH_DEEP_LINK_EVENT, { detail: url }));
  }
  try {
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(target?.broadcastChannelName ?? CLOUD_AUTH_BROADCAST_CHANNEL);
      channel.postMessage({ type: 'myapp-auth', url });
      channel.close();
    }
  } catch {
    // BroadcastChannel is optional.
  }
  try {
    const storage = target?.storage === undefined ? (typeof localStorage === 'undefined' ? null : localStorage) : target.storage;
    storage?.setItem(CLOUD_AUTH_STORAGE_KEY, url);
  } catch {
    // Storage is optional.
  }
}
