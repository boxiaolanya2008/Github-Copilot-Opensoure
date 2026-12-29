import type { DatabaseSync } from 'node:sqlite';
import { deleteKv, readKv, writeKv } from '../db';
import type { CloudSession, CloudStatus, CloudUser } from '../../../shared/src/domain/cloud';
import { normalizeCloudBaseUrl, resolveCloudBaseUrl } from './client';

export const CLOUD_SESSION_KV_KEY = 'cloud_session';
export const CLOUD_API_BASE_KV_KEY = 'cloud_api_base';

export interface StoredCloudSession {
  token: string;
  account: CloudUser;
  expiresAt: string | null;
  baseUrl: string;
  updatedAt: string;
}

export interface SaveCloudSessionInput {
  token: string;
  account: CloudUser;
  expiresAt?: string | null;
  baseUrl?: string | null;
  updatedAt?: string;
}

export interface CloudSessionStatus extends CloudStatus {
  expiresAt: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeExpiresAt(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const millis = value < 1_000_000_000_000 ? value * 1000 : value;
    return new Date(millis).toISOString();
  }
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  return null;
}

export function isCloudSessionExpired(session: Pick<StoredCloudSession, 'expiresAt'>, now: number = Date.now()): boolean {
  if (!session.expiresAt) return false;
  const parsed = Date.parse(session.expiresAt);
  if (!Number.isFinite(parsed)) return false;
  return parsed <= now;
}

function normalizeStoredSession(raw: unknown): StoredCloudSession | null {
  if (!isRecord(raw)) return null;
  const token = typeof raw.token === 'string' ? raw.token.trim() : '';
  if (!token) return null;
  const accountValue = isRecord(raw.account) ? raw.account : isRecord(raw.user) ? raw.user : null;
  if (!accountValue) return null;
  const login = typeof accountValue.login === 'string' ? accountValue.login : '';
  const id = accountValue.id;
  if (!login && (typeof id !== 'string' && typeof id !== 'number')) return null;
  const account: CloudUser = {
    id: typeof id === 'string' || typeof id === 'number' ? id : login,
    login: login || String(id),
  };
  if (typeof accountValue.name === 'string') account.name = accountValue.name;
  if (typeof accountValue.email === 'string') account.email = accountValue.email;
  if (typeof accountValue.avatarUrl === 'string') account.avatarUrl = accountValue.avatarUrl;
  if (typeof accountValue.htmlUrl === 'string') account.htmlUrl = accountValue.htmlUrl;
  if (typeof accountValue.provider === 'string') account.provider = accountValue.provider;
  const baseUrl = typeof raw.baseUrl === 'string' && raw.baseUrl.trim().length > 0 ? raw.baseUrl.trim() : '';
  return {
    token,
    account,
    expiresAt: normalizeExpiresAt(raw.expiresAt),
    baseUrl,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
  };
}

export function readCloudBaseUrlSetting(db: DatabaseSync): string | null {
  const stored = readKv<unknown>(db, CLOUD_API_BASE_KV_KEY, null);
  if (typeof stored === 'string' && stored.trim().length > 0) return stored.trim();
  if (isRecord(stored) && typeof stored.baseUrl === 'string' && stored.baseUrl.trim().length > 0) return stored.baseUrl.trim();
  return null;
}

export function saveCloudBaseUrl(db: DatabaseSync, baseUrl: string): string {
  const normalized = normalizeCloudBaseUrl(baseUrl);
  writeKv(db, CLOUD_API_BASE_KV_KEY, normalized);
  return normalized;
}

export function resolveDbCloudBaseUrl(db: DatabaseSync, env: NodeJS.ProcessEnv = process.env): string {
  return resolveCloudBaseUrl(readCloudBaseUrlSetting(db), env);
}

export function readCloudSession(db: DatabaseSync, options: { now?: number } = {}): StoredCloudSession | null {
  const session = normalizeStoredSession(readKv<unknown>(db, CLOUD_SESSION_KV_KEY, null));
  if (!session) return null;
  if (isCloudSessionExpired(session, options.now)) return null;
  return session;
}

export function saveCloudSession(db: DatabaseSync, input: SaveCloudSessionInput): StoredCloudSession {
  const token = typeof input.token === 'string' ? input.token.trim() : '';
  if (!token) throw new Error('Cannot save a cloud session without a token.');
  const baseUrl = input.baseUrl ? resolveCloudBaseUrl(input.baseUrl) : resolveDbCloudBaseUrl(db);
  const session: StoredCloudSession = {
    token,
    account: input.account,
    expiresAt: normalizeExpiresAt(input.expiresAt ?? null),
    baseUrl,
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  };
  writeKv(db, CLOUD_SESSION_KV_KEY, session);
  return session;
}

export function saveCloudSessionFromResult(db: DatabaseSync, input: CloudSession): StoredCloudSession {
  return saveCloudSession(db, {
    token: input.token,
    account: input.account,
    expiresAt: input.expiresAt ?? null,
    baseUrl: input.baseUrl ?? null,
  });
}

export function clearCloudSession(db: DatabaseSync): boolean {
  return deleteKv(db, CLOUD_SESSION_KV_KEY);
}

export function getCloudStatus(db: DatabaseSync, options: { now?: number; env?: NodeJS.ProcessEnv } = {}): CloudSessionStatus {
  const baseUrl = resolveDbCloudBaseUrl(db, options.env ?? process.env);
  const session = readCloudSession(db, { now: options.now });
  if (!session) {
    return { authenticated: false, user: null, account: null, baseUrl, expiresAt: null };
  }
  return {
    authenticated: true,
    user: session.account,
    account: session.account,
    baseUrl: session.baseUrl || baseUrl,
    expiresAt: session.expiresAt,
  };
}
