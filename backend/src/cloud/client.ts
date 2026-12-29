import {
  CLOUD_API_BASE_ENV,
  CLOUD_AUTH_RETURN_URL,
  CLOUD_ERROR_CODES,
  CLOUD_ME_PATH,
  CLOUD_TOKEN_PATH,
  CLOUD_WEB_AUTH_PATH,
  DEFAULT_CLOUD_API_BASE,
  buildCloudUrl,
  type CloudErrorCode,
  type CloudUser,
} from '../../../shared/src/domain/cloud';

export const DEFAULT_CLOUD_TIMEOUT_MS = 15_000;

export type CloudFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface CloudClientOptions {
  baseUrl?: string | null;
  fetchImpl?: CloudFetch;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface CloudTokenExchangeResult {
  token: string;
  user: CloudUser | null;
  expiresAt: string | null;
  baseUrl: string;
}

export class CloudClientError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(message: string, code: string, options?: { status?: number; cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'CloudClientError';
    this.code = code;
    this.status = options?.status;
  }
}

const KNOWN_ERROR_CODES = new Set<string>(Object.values(CLOUD_ERROR_CODES));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return undefined;
}

export function normalizeCloudBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new CloudClientError(`Invalid cloud API base URL: ${raw}`, 'invalid_base_url');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new CloudClientError(`Cloud API base URL must use http or https: ${raw}`, 'invalid_base_url');
  }
  return trimmed;
}

// Priority: CLOUD_API_BASE env, then the stored setting, then the built-in kcool.work default.
export function resolveCloudBaseUrl(settingBase?: string | null, env: NodeJS.ProcessEnv = process.env): string {
  const candidates = [env[CLOUD_API_BASE_ENV], settingBase, DEFAULT_CLOUD_API_BASE];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) return normalizeCloudBaseUrl(candidate);
  }
  return DEFAULT_CLOUD_API_BASE;
}

export function buildAuthUrl(options?: CloudClientOptions | string | null, state?: string | null): string {
  const settingBase = typeof options === 'string' ? options : options?.baseUrl;
  const params = new URLSearchParams({ return: CLOUD_AUTH_RETURN_URL });
  const trimmedState = typeof state === 'string' ? state.trim() : '';
  if (trimmedState) params.set('state', trimmedState);
  return `${buildCloudUrl(resolveCloudBaseUrl(settingBase), CLOUD_WEB_AUTH_PATH)}?${params.toString()}`;
}

function extractErrorInfo(payload: unknown, fallbackText: string): { code?: string; message?: string } {
  if (isRecord(payload)) {
    const candidates = [payload, ...(isRecord(payload.data) ? [payload.data] : []), ...(isRecord(payload.error) ? [payload.error] : [])];
    let code: string | undefined;
    let message: string | undefined;
    for (const record of candidates) {
      code = code ?? firstString(record.code, record.error_code, record.errorCode, typeof record.error === 'string' ? record.error : undefined);
      message = message ?? firstString(record.message, record.error_description, record.detail, typeof record.error === 'string' ? record.error : undefined);
    }
    return { code, message };
  }
  const text = typeof payload === 'string' ? payload : fallbackText;
  const trimmed = text.trim();
  return { message: trimmed ? trimmed.slice(0, 400) : undefined };
}

function mapErrorCode(raw: string | undefined, status?: number): string {
  const lowered = raw?.trim().toLowerCase() ?? '';
  if (lowered) {
    if (KNOWN_ERROR_CODES.has(lowered)) return lowered;
    if (lowered.includes('expired')) return CLOUD_ERROR_CODES.ticketExpired;
    if (lowered.includes('invalid') && lowered.includes('ticket')) return CLOUD_ERROR_CODES.ticketInvalid;
    if (lowered.includes('unauthorized') || lowered.includes('unauthenticated')) return CLOUD_ERROR_CODES.unauthorized;
    if (lowered.includes('not_authenticated') || lowered.includes('not authenticated')) return CLOUD_ERROR_CODES.notAuthenticated;
  }
  if (status !== undefined) {
    if (status === 400 || status === 422) return CLOUD_ERROR_CODES.ticketInvalid;
    if (status === 401 || status === 403) return CLOUD_ERROR_CODES.unauthorized;
    if (status === 408) return CLOUD_ERROR_CODES.timeout;
    if (status === 404 || status === 405) return CLOUD_ERROR_CODES.invalidResponse;
    if (status >= 500) return CLOUD_ERROR_CODES.cloudUnavailable;
  }
  return CLOUD_ERROR_CODES.networkError;
}

function httpError(status: number, payload: unknown, label: string): CloudClientError {
  const info = extractErrorInfo(payload, '');
  const code = mapErrorCode(info.code, status);
  const detail = info.message || `HTTP ${status}`;
  return new CloudClientError(`${label} failed (${status}): ${detail}`, code, { status });
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
}

function describeCause(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as { cause?: unknown }).cause;
    if (cause instanceof Error) return ` (${cause.message})`;
    return ` (${err.message})`;
  }
  return '';
}

async function readPayload(response: Response): Promise<unknown> {
  if (typeof response.text === 'function') {
    const text = await response.text();
    if (!text.trim()) return undefined;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }
  if (typeof response.json === 'function') {
    try {
      return (await response.json()) as unknown;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function requestJson(url: string, init: RequestInit, options: CloudClientOptions, label: string): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? (globalThis.fetch as CloudFetch | undefined);
  if (typeof fetchImpl !== 'function') {
    throw new CloudClientError(`${label}: fetch is not available.`, CLOUD_ERROR_CODES.networkError);
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_CLOUD_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;
  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  let response: Response;
  try {
    response = await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw new CloudClientError(`${label}: request timed out after ${Math.round(timeoutMs)}ms.`, CLOUD_ERROR_CODES.timeout, { cause: err });
    }
    if (options.signal?.aborted || isAbortError(err)) {
      throw new CloudClientError(`${label}: request was aborted.`, CLOUD_ERROR_CODES.networkError, { cause: err });
    }
    throw new CloudClientError(`${label}: unable to reach ${url}${describeCause(err)}.`, CLOUD_ERROR_CODES.networkError, { cause: err });
  } finally {
    if (timer) clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
  let payload: unknown;
  try {
    payload = await readPayload(response);
  } catch (err) {
    throw new CloudClientError(`${label}: unreadable response body${describeCause(err)}.`, CLOUD_ERROR_CODES.invalidResponse, { status: response.status });
  }
  if (!response.ok) throw httpError(response.status, payload, label);
  if (payload === undefined) {
    throw new CloudClientError(`${label}: empty response body.`, CLOUD_ERROR_CODES.invalidResponse, { status: response.status });
  }
  return payload;
}

function extractTokenPayload(payload: unknown): { token: string; expiresAt: string | null } | null {
  const records: Record<string, unknown>[] = [];
  if (isRecord(payload)) {
    records.push(payload);
    for (const key of ['data', 'session', 'result']) {
      if (isRecord(payload[key])) records.push(payload[key] as Record<string, unknown>);
    }
  }
  for (const record of records) {
    const token = firstString(record.token, record.access_token, record.accessToken, record.session_token, record.sessionToken);
    if (!token) continue;
    const expiresAt = firstString(record.expires_at, record.expiresAt, record.expiry, record.expires) ?? null;
    return { token, expiresAt };
  }
  return null;
}

export async function exchangeTicket(ticket: string, options: CloudClientOptions = {}): Promise<CloudTokenExchangeResult> {
  const trimmed = typeof ticket === 'string' ? ticket.trim() : '';
  if (!trimmed) {
    throw new CloudClientError('A cloud login ticket is required.', CLOUD_ERROR_CODES.ticketInvalid);
  }
  const baseUrl = resolveCloudBaseUrl(options.baseUrl);
  const url = buildCloudUrl(baseUrl, CLOUD_TOKEN_PATH);
  const payload = await requestJson(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({ ticket: trimmed }).toString(),
    },
    options,
    'Cloud ticket exchange',
  );
  const extracted = extractTokenPayload(payload);
  if (!extracted) {
    const info = extractErrorInfo(payload, '');
    const code = info.code ? mapErrorCode(info.code) : CLOUD_ERROR_CODES.invalidResponse;
    throw new CloudClientError(
      info.message ? `Cloud ticket exchange failed: ${info.message}` : 'Cloud ticket exchange returned no session token.',
      code,
    );
  }
  return { token: extracted.token, user: normalizeCloudUser(payload), expiresAt: extracted.expiresAt, baseUrl };
}

function findUserRecord(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) return null;
  const identityKeys = ['login', 'username', 'user_name', 'handle', 'email', 'avatar_url', 'avatarUrl'];
  if (identityKeys.some((key) => typeof payload[key] === 'string' && (payload[key] as string).length > 0)) return payload;
  for (const key of ['data', 'user', 'account', 'profile', 'result']) {
    const nested = payload[key];
    if (isRecord(nested)) {
      const found = findUserRecord(nested);
      if (found) return found;
    }
  }
  if (payload.id !== undefined && payload.id !== null) return payload;
  return null;
}

export function normalizeCloudUser(payload: unknown): CloudUser | null {
  const record = findUserRecord(payload);
  if (!record) return null;
  const login = firstString(record.login, record.username, record.user_name, record.handle);
  const rawId = record.id;
  const id = typeof rawId === 'string' || typeof rawId === 'number' ? rawId : login;
  if (id === undefined && !login) return null;
  const user: CloudUser = { id: id ?? login ?? '', login: login ?? String(id) };
  const name = firstString(record.name, record.display_name, record.displayName);
  if (name) user.name = name;
  const email = firstString(record.email);
  if (email) user.email = email;
  const avatarUrl = firstString(record.avatar_url, record.avatarUrl, record.avatar);
  if (avatarUrl) user.avatarUrl = avatarUrl;
  const htmlUrl = firstString(record.html_url, record.htmlUrl);
  if (htmlUrl) user.htmlUrl = htmlUrl;
  const provider = firstString(record.provider);
  if (provider) user.provider = provider;
  return user;
}

export async function fetchMe(token: string, options: CloudClientOptions = {}): Promise<CloudUser> {
  const trimmed = typeof token === 'string' ? token.trim() : '';
  if (!trimmed) {
    throw new CloudClientError('No cloud session token is stored.', CLOUD_ERROR_CODES.notAuthenticated);
  }
  const baseUrl = resolveCloudBaseUrl(options.baseUrl);
  const url = buildCloudUrl(baseUrl, CLOUD_ME_PATH);
  const payload = await requestJson(
    url,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${trimmed}`, Accept: 'application/json' },
    },
    options,
    'Cloud profile request',
  );
  const user = normalizeCloudUser(payload);
  if (!user) {
    throw new CloudClientError('Cloud profile response did not contain a user.', CLOUD_ERROR_CODES.invalidResponse);
  }
  return user;
}

export type { CloudErrorCode };
