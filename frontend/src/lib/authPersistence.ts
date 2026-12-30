import type { Account } from '@shared/domain/accounts';

export const AUTH_COOKIE_NAME = 'copilot_last_account';
export const AUTH_STORAGE_KEY = 'copilot.auth.lastAccount';
export const AUTH_PERSISTENCE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface PersistedAuthSession {
  accountId: string;
  login: string;
  kind: Account['kind'];
  savedAt: number;
  expiresAt: number;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readCookieValue(name: string): string | null {
  if (typeof document === 'undefined' || typeof document.cookie !== 'string') return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(prefix)) continue;
    const raw = trimmed.slice(prefix.length);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

function writeCookieValue(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax`;
  } catch {
    // Cookies may be blocked in sandboxed or private contexts.
  }
}

function clearCookieValue(name: string): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // Same as writeCookieValue.
  }
}

function parsePersisted(raw: string | null, now: number): PersistedAuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const accountId = typeof parsed.accountId === 'string' ? parsed.accountId : '';
    const login = typeof parsed.login === 'string' ? parsed.login : '';
    const kind = typeof parsed.kind === 'string' && parsed.kind.length > 0 ? (parsed.kind as Account['kind']) : 'github';
    const savedAt = typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0;
    const expiresAt = typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt) ? parsed.expiresAt : 0;
    if (!accountId || !login || expiresAt <= now) return null;
    return { accountId, login, kind, savedAt, expiresAt };
  } catch {
    return null;
  }
}

export function readPersistedAuth(now: number = Date.now()): PersistedAuthSession | null {
  const store = storage();
  if (store) {
    try {
      const raw = store.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = parsePersisted(raw, now);
        if (parsed) return parsed;
        store.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // Ignore unreadable localStorage and fall back to the cookie.
    }
  }
  const cookieRaw = readCookieValue(AUTH_COOKIE_NAME);
  const fromCookie = parsePersisted(cookieRaw, now);
  if (fromCookie) return fromCookie;
  if (cookieRaw) clearCookieValue(AUTH_COOKIE_NAME);
  return null;
}

export function writePersistedAuth(
  account: Pick<Account, 'id' | 'login' | 'kind'>,
  now: number = Date.now(),
): PersistedAuthSession {
  const session: PersistedAuthSession = {
    accountId: account.id,
    login: account.login,
    kind: account.kind,
    savedAt: now,
    expiresAt: now + AUTH_PERSISTENCE_TTL_MS,
  };
  const serialized = JSON.stringify(session);
  const store = storage();
  if (store) {
    try {
      store.setItem(AUTH_STORAGE_KEY, serialized);
    } catch {
      // The cookie below still carries the session when localStorage is unavailable.
    }
  }
  writeCookieValue(AUTH_COOKIE_NAME, serialized, Math.floor(AUTH_PERSISTENCE_TTL_MS / 1000));
  return session;
}

export function clearPersistedAuth(): void {
  const store = storage();
  if (store) {
    try {
      store.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Same as writePersistedAuth.
    }
  }
  clearCookieValue(AUTH_COOKIE_NAME);
}

export function hasPersistedAuthSession(now: number = Date.now()): boolean {
  return readPersistedAuth(now) !== null;
}
