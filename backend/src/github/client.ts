import type { DatabaseSync } from 'node:sqlite';
import { readKv } from '../db';
import {
  DOTCOM_HOST,
  GITHUB_API_ACCEPT,
  GITHUB_API_VERSION,
  GITHUB_SIGN_IN_REQUIRED_MESSAGE,
  GithubApiError,
  buildGithubApiUrl,
  normalizeGithubHost,
  type GithubQuery,
} from '../../../shared/src/domain/github';
import { GithubCache, createGithubCache } from './cache';

export const GITHUB_ACCOUNTS_COLLECTION = 'accounts';
export const GITHUB_USER_AGENT = 'copilot-desktop-rebuild/0.2';

const DEFAULT_TIMEOUT_MS = 30_000;
const GITHUB_ACCOUNT_KINDS = new Set(['github', 'github_enterprise_server']);

export interface GithubAccountRecord {
  id: string;
  login: string;
  name?: string;
  avatarUrl?: string;
  host: string;
  kind: string;
  token?: string;
  isDefault: boolean;
}

export interface GithubClientDeps {
  db: DatabaseSync;
  fetch?: typeof fetch;
  cache?: GithubCache;
  userAgent?: string;
}

export type GithubHttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' | 'HEAD';

export interface GithubRequestOptions {
  method?: GithubHttpMethod | string;
  path: string;
  query?: GithubQuery;
  body?: unknown;
  host?: string;
  token?: string;
  etag?: string | false;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  cache?: boolean;
}

export interface GithubResponse<T = unknown> {
  status: number;
  data: T;
  headers: Record<string, string>;
  etag?: string;
  notModified?: boolean;
  url: string;
}

export interface GithubClient {
  request<T = unknown>(options: GithubRequestOptions): Promise<GithubResponse<T>>;
  getActiveAccount(): GithubAccountRecord | null;
  clearCache(): void;
  readonly cache: GithubCache;
}

function pickString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

function toAccountRecord(raw: unknown, fallbackId?: string): GithubAccountRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const id = pickString(record, ['id', 'accountId', 'account_id']) ?? fallbackId;
  const login = pickString(record, ['login', 'username']);
  if (!id || !login) return null;
  const kind = pickString(record, ['kind']) ?? 'github';
  if (!GITHUB_ACCOUNT_KINDS.has(kind)) return null;
  const host = normalizeGithubHost(pickString(record, ['host', 'hostname']) ?? DOTCOM_HOST);
  const isDefault = record.isDefault === true || record.is_default === true;
  return {
    id,
    login,
    name: pickString(record, ['name']),
    avatarUrl: pickString(record, ['avatarUrl', 'avatar_url']),
    host,
    kind,
    token: pickString(record, ['token', 'accessToken', 'access_token']),
    isDefault,
  };
}

function loadAccountsFromRecords(db: DatabaseSync): GithubAccountRecord[] {
  let rows: Array<{ id: string; data: string | null }>;
  try {
    rows = db.prepare('SELECT id, data FROM records WHERE collection = ? ORDER BY updated_at ASC, id ASC').all(GITHUB_ACCOUNTS_COLLECTION) as Array<{
      id: string;
      data: string | null;
    }>;
  } catch {
    return [];
  }
  const accounts: GithubAccountRecord[] = [];
  for (const row of rows) {
    let parsed: unknown = row.data;
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        continue;
      }
    }
    const account = toAccountRecord(parsed, row.id);
    if (account) accounts.push(account);
  }
  return accounts;
}

function loadAccountsFromKv(db: DatabaseSync): GithubAccountRecord[] {
  const stored = readKv<unknown>(db, 'accounts', null);
  if (!Array.isArray(stored)) return [];
  const accounts: GithubAccountRecord[] = [];
  for (const item of stored) {
    const account = toAccountRecord(item);
    if (account) accounts.push(account);
  }
  return accounts;
}

export function listGithubAccounts(db: DatabaseSync): GithubAccountRecord[] {
  const fromRecords = loadAccountsFromRecords(db);
  return fromRecords.length > 0 ? fromRecords : loadAccountsFromKv(db);
}

function extractAccountId(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    return pickString(record, ['accountId', 'account_id', 'activeAccountId', 'active_account_id', 'id']) ?? null;
  }
  return null;
}

export function readActiveAccountId(db: DatabaseSync): string | null {
  const direct = extractAccountId(readKv<unknown>(db, 'accounts.activeAccountId', null));
  if (direct) return direct;
  const legacy = extractAccountId(readKv<unknown>(db, 'activeAccountId', null));
  if (legacy) return legacy;
  const settings = readKv<unknown>(db, 'settings:values', null);
  if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
    const record = settings as Record<string, unknown>;
    const fromSettings =
      extractAccountId(record['accounts.activeAccountId']) ??
      extractAccountId(record['github.activeAccountId']) ??
      extractAccountId(record['activeAccountId']);
    if (fromSettings) return fromSettings;
  }
  return null;
}

export function getActiveAccount(db: DatabaseSync): GithubAccountRecord | null {
  const accounts = listGithubAccounts(db);
  if (accounts.length === 0) return null;
  const withToken = accounts.filter((account) => Boolean(account.token));
  const pool = withToken.length > 0 ? withToken : accounts;
  const fallback = pool.find((account) => account.isDefault);
  if (fallback) return fallback;
  const activeId = readActiveAccountId(db);
  if (activeId) {
    const matched = pool.find((account) => account.id === activeId);
    if (matched) return matched;
  }
  return pool[0] ?? null;
}

export function getActiveAccountToken(db: DatabaseSync): string | null {
  return getActiveAccount(db)?.token ?? null;
}

function isRateLimitResponse(status: number, headers: Record<string, string>, message?: string): boolean {
  if (status === 429) return true;
  if (status !== 403) return false;
  if (headers['x-ratelimit-remaining'] === '0') return true;
  if (headers['retry-after'] !== undefined) return true;
  return typeof message === 'string' && /rate limit/i.test(message);
}

function parseRetryAfter(headers: Record<string, string>, resetHeader: string | undefined): number | undefined {
  const retryAfter = headers['retry-after'];
  if (retryAfter !== undefined) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  }
  if (resetHeader) {
    const reset = Number(resetHeader);
    if (Number.isFinite(reset) && reset > 0) return Math.max(0, Math.ceil(reset - Date.now() / 1000));
  }
  return undefined;
}

function extractGithubMessage(data: unknown): string | undefined {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined;
  const record = data as Record<string, unknown>;
  const message = typeof record.message === 'string' && record.message.trim().length > 0 ? record.message.trim() : undefined;
  const errors = Array.isArray(record.errors) ? record.errors : [];
  const details: string[] = [];
  for (const entry of errors) {
    if (typeof entry === 'string' && entry.trim()) {
      details.push(entry.trim());
    } else if (entry && typeof entry === 'object') {
      const item = entry as Record<string, unknown>;
      const field = typeof item.field === 'string' ? item.field : undefined;
      const code = typeof item.code === 'string' ? item.code : undefined;
      const detail = typeof item.message === 'string' ? item.message : undefined;
      const label = [field, code].filter((part): part is string => Boolean(part)).join(' ');
      if (label && detail) details.push(`${label}: ${detail}`);
      else if (label) details.push(label);
      else if (detail) details.push(detail);
    }
  }
  if (details.length === 0) return message;
  return message ? `${message} (${details.join('; ')})` : details.join('; ');
}

function headersToRecord(headers: Headers): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((value, key) => {
    record[key.toLowerCase()] = value;
  });
  return record;
}

function buildFailure(status: number, data: unknown, headers: Record<string, string>): GithubApiError {
  const message = extractGithubMessage(data);
  const init = { status, data, headers };
  if (status === 401) {
    return new GithubApiError('github_unauthorized', message ?? GITHUB_SIGN_IN_REQUIRED_MESSAGE, init);
  }
  if (isRateLimitResponse(status, headers, message)) {
    const retryAfterSeconds = parseRetryAfter(headers, headers['x-ratelimit-reset']);
    const resetSeconds = Number(headers['x-ratelimit-reset']);
    const resetAt = Number.isFinite(resetSeconds) && resetSeconds > 0 ? new Date(resetSeconds * 1000).toISOString() : undefined;
    const fallback =
      retryAfterSeconds !== undefined
        ? `GitHub API rate limit exceeded. Retry in ${retryAfterSeconds} seconds.`
        : 'GitHub API rate limit exceeded. Please try again later.';
    return new GithubApiError('github_rate_limited', message ?? fallback, { ...init, retryAfterSeconds, resetAt });
  }
  if (status === 403) {
    return new GithubApiError('github_forbidden', message ?? 'You do not have permission to perform this action on GitHub.', init);
  }
  if (status === 404) {
    return new GithubApiError('github_not_found', message ?? 'The requested GitHub resource was not found.', init);
  }
  if (status === 422) {
    return new GithubApiError('github_validation_failed', message ?? 'GitHub rejected the request as invalid.', init);
  }
  return new GithubApiError('github_error', message ?? `GitHub request failed with status ${status}.`, init);
}

function resolveApiBaseOverride(host: string): string | null {
  if (host !== DOTCOM_HOST && host !== 'www.github.com' && host !== 'api.github.com') return null;
  const override = process.env.GITHUB_API_BASE_URL?.trim();
  if (!override) return null;
  return override.replace(/\/+$/, '');
}

function buildRequestUrl(path: string, query: GithubQuery | undefined, host: string): string {
  if (/^https?:\/\//i.test(path)) return buildGithubApiUrl(path, query, host);
  const override = resolveApiBaseOverride(host);
  if (override) {
    const suffix = path.startsWith('/') ? path : `/${path}`;
    return buildGithubApiUrl(`${override}${suffix}`, query, host);
  }
  return buildGithubApiUrl(path, query, host);
}

const defaultCaches = new WeakMap<object, GithubCache>();

function resolveCache(db: DatabaseSync, explicit?: GithubCache): GithubCache {
  if (explicit) return explicit;
  const existing = defaultCaches.get(db);
  if (existing) return existing;
  const created = createGithubCache();
  defaultCaches.set(db, created);
  return created;
}

export function getGithubClient(deps: GithubClientDeps): GithubClient {
  const { db } = deps;
  const fetchImpl = deps.fetch ?? fetch;
  const cache = resolveCache(db, deps.cache);
  const userAgent = deps.userAgent ?? GITHUB_USER_AGENT;

  async function request<T = unknown>(options: GithubRequestOptions): Promise<GithubResponse<T>> {
    const method = (options.method ?? 'GET').toUpperCase();
    const account = getActiveAccount(db);
    const token = options.token ?? account?.token;
    if (!token) {
      throw new GithubApiError('github_unauthorized', GITHUB_SIGN_IN_REQUIRED_MESSAGE, { status: 401 });
    }
    const host = normalizeGithubHost(options.host ?? account?.host ?? DOTCOM_HOST);
    const url = buildRequestUrl(options.path, options.query, host);
    const useCache = method === 'GET' && options.etag !== false && options.cache !== false;
    const cached = useCache ? cache.get(token, url) : undefined;
    const explicitEtag = typeof options.etag === 'string' ? options.etag : undefined;

    const headers: Record<string, string> = {
      Accept: GITHUB_API_ACCEPT,
      'X-GitHub-Api-Version': GITHUB_API_VERSION,
      'User-Agent': userAgent,
      Authorization: `Bearer ${token}`,
      ...options.headers,
    };
    if (explicitEtag) headers['If-None-Match'] = explicitEtag;
    else if (cached) headers['If-None-Match'] = cached.etag;

    let body: string | undefined;
    if (options.body !== undefined && options.body !== null && method !== 'GET' && method !== 'HEAD') {
      body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      if (!Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json';
      }
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    let timedOut = false;
    const onAbort = () => controller.abort(options.signal?.reason);
    if (options.signal) {
      if (options.signal.aborted) controller.abort(options.signal.reason);
      else options.signal.addEventListener('abort', onAbort, { once: true });
    }
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : undefined;

    let response: Response;
    try {
      response = await fetchImpl(url, { method, headers, body, signal: controller.signal, redirect: 'follow' });
    } catch (error) {
      if (options.signal?.aborted) throw error;
      const message = timedOut
        ? `GitHub request timed out after ${timeoutMs}ms.`
        : `GitHub request failed: ${error instanceof Error ? error.message : String(error)}`;
      throw new GithubApiError('github_error', message, { status: 0 });
    } finally {
      if (timer) clearTimeout(timer);
      if (options.signal) options.signal.removeEventListener('abort', onAbort);
    }

    const responseHeaders = headersToRecord(response.headers);
    const text = await response.text();
    let data: unknown = null;
    if (text.length > 0) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (response.status === 304) {
      if (!cached || !useCache) {
        throw new GithubApiError('github_error', 'GitHub returned 304 Not Modified without a cached response.', {
          status: 304,
          headers: responseHeaders,
        });
      }
      const mergedHeaders = { ...cached.headers, ...responseHeaders };
      const entry = { ...cached, headers: mergedHeaders, storedAt: Date.now() };
      cache.set(token, url, entry);
      return {
        status: cached.status,
        data: cached.data as T,
        headers: mergedHeaders,
        etag: cached.etag,
        notModified: true,
        url,
      };
    }

    if (!response.ok) {
      if (response.status === 401) cache.deleteForToken(token);
      throw buildFailure(response.status, data, responseHeaders);
    }

    const etag = responseHeaders['etag'];
    if (useCache && etag && response.status === 200 && method === 'GET') {
      cache.set(token, url, { etag, status: response.status, data, headers: responseHeaders, storedAt: Date.now() });
    }
    const result: GithubResponse<T> = { status: response.status, data: data as T, headers: responseHeaders, url };
    if (etag) result.etag = etag;
    return result;
  }

  return {
    request,
    getActiveAccount: () => getActiveAccount(db),
    clearCache: () => cache.clear(),
    cache,
  };
}

export type GithubFetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface GithubFetchOptions {
  token?: string;
  fetch?: typeof fetch;
  userAgent?: string;
}

export function getGithubFetch(db: DatabaseSync, options: GithubFetchOptions = {}): GithubFetch {
  const fetchImpl = options.fetch ?? fetch;
  const userAgent = options.userAgent ?? GITHUB_USER_AGENT;
  return (input, init) => {
    const token = options.token ?? getActiveAccountToken(db);
    if (!token) throw new GithubApiError('github_unauthorized', GITHUB_SIGN_IN_REQUIRED_MESSAGE, { status: 401 });
    const headers = new Headers(init?.headers);
    if (!headers.has('Accept')) headers.set('Accept', GITHUB_API_ACCEPT);
    if (!headers.has('X-GitHub-Api-Version')) headers.set('X-GitHub-Api-Version', GITHUB_API_VERSION);
    if (!headers.has('User-Agent')) headers.set('User-Agent', userAgent);
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    return fetchImpl(input, { ...init, headers });
  };
}
