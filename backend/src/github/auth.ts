import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { deleteKv, deleteRecord, listRecords, readKv, upsertRecord, writeKv } from '../db';
import { DEFAULT_ACCOUNT_HOST, accountAvatarUrl, type Account } from '../../../shared/src/domain/accounts';
import {
  GithubOAuthRedirectUriError,
  OAUTH_REDIRECT_URI_INVALID_CODE,
  resolveGithubOAuthConfig,
  resolveGithubOAuthRedirectConfig,
} from './oauthConfig';

export { getGithubOAuthStatus, getGithubOAuthConfigStatus, resolveGithubOAuthRedirectConfig, GithubOAuthRedirectUriError } from './oauthConfig';

export const ACCOUNTS_COLLECTION = 'accounts';
export const LAST_ACCOUNT_KV_KEY = 'auth.last_account_id';
const DEVICE_FLOW_SCOPES = 'repo read:user user:email read:org notifications';
const GITHUB_API_VERSION = '2022-11-28';
const USER_AGENT = 'CopilotDesktopReconstruction';

export class GithubAuthError extends Error {
  readonly code: string;
  readonly status: number | undefined;

  constructor(message: string, code: string, status?: number) {
    super(message);
    this.name = 'GithubAuthError';
    this.code = code;
    this.status = status;
  }
}

export interface StoredAccount {
  id: string;
  kind: 'github';
  login: string;
  name: string;
  avatarUrl: string;
  host: string;
  email?: string;
  token: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  isCurrentAppToken?: boolean;
}

export interface GithubIdentity {
  login: string;
  name: string;
  avatarUrl: string;
  email?: string;
}

export interface DeviceCodeGrant {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export type DeviceTokenPollResult =
  | { status: 'pending'; interval?: number }
  | { status: 'authorized'; token: string; scope?: string }
  | { status: 'expired'; message: string }
  | { status: 'error'; message: string };

export function normalizeGithubHost(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_ACCOUNT_HOST;
  let value = raw.trim().toLowerCase();
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  value = value.replace(/[/?#].*$/, '');
  return value.length > 0 ? value : DEFAULT_ACCOUNT_HOST;
}

export function githubApiBase(host: string): string {
  if (host === 'github.com' || host === 'api.github.com') {
    const override = process.env.GITHUB_API_BASE_URL?.trim();
    return (override && override.length > 0 ? override : 'https://api.github.com').replace(/\/+$/, '');
  }
  if (host.endsWith('.ghe.com')) return `https://api.${host}`;
  return `https://${host}/api/v3`;
}

export function githubWebBase(host: string): string {
  if (host === 'github.com' || host === 'api.github.com') {
    const override = process.env.GITHUB_WEB_BASE_URL?.trim();
    return (override && override.length > 0 ? override : 'https://github.com').replace(/\/+$/, '');
  }
  return `https://${host}`;
}

export function getOAuthClientId(db: DatabaseSync): string | null {
  return resolveGithubOAuthConfig(db).clientId;
}

export function getOAuthClientSecret(db: DatabaseSync): string | null {
  return resolveGithubOAuthConfig(db).clientSecret;
}

function resolveRedirectUri(explicit: string | undefined): string {
  if (explicit && explicit.trim().length > 0) return explicit;
  try {
    return resolveGithubOAuthRedirectConfig().redirectUri;
  } catch (caught) {
    if (caught instanceof GithubOAuthRedirectUriError) {
      throw new GithubAuthError(caught.message, OAUTH_REDIRECT_URI_INVALID_CODE);
    }
    throw caught;
  }
}

function redirectUriInvalidMessage(redirectUri: string, detail: string): string {
  return (
    `GitHub rejected the OAuth redirect URI (${redirectUri})${detail ? `: ${detail}` : ''}. ` +
    `Register ${redirectUri} as the Authorization callback URL of your GitHub OAuth App, or set GITHUB_OAUTH_REDIRECT_URI / GITHUB_OAUTH_CALLBACK_PORT to match the registered callback. ` +
    'Alternatively, sign in with the device code flow, which does not use a redirect URI.'
  );
}

export function buildGithubOAuthAuthorizeUrl(
  db: DatabaseSync,
  options: { redirectUri?: string; state: string; host?: string },
): string {
  const { clientId } = resolveGithubOAuthConfig(db);
  if (!clientId) {
    throw new GithubAuthError(
      'GitHub OAuth is not configured. Set GITHUB_OAUTH_CLIENT_ID (and GITHUB_OAUTH_CLIENT_SECRET) or the github.oauthClientId setting.',
      'github_oauth_not_configured',
    );
  }
  const host = normalizeGithubHost(options.host);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: resolveRedirectUri(options.redirectUri),
    state: options.state,
    scope: DEVICE_FLOW_SCOPES,
    allow_signup: 'true',
  });
  return `${githubWebBase(host)}/login/oauth/authorize?${params.toString()}`;
}

export async function exchangeGithubOAuthCode(
  db: DatabaseSync,
  options: { code: string; redirectUri?: string; host?: string },
): Promise<string> {
  const { clientId, clientSecret } = resolveGithubOAuthConfig(db);
  if (!clientId || !clientSecret) {
    throw new GithubAuthError(
      'GitHub OAuth is not configured. Set GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET, or save them in GitHub settings.',
      'github_oauth_not_configured',
    );
  }
  const redirectUri = resolveRedirectUri(options.redirectUri);
  const host = normalizeGithubHost(options.host);
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code: options.code,
    redirect_uri: redirectUri,
  });
  let response: Response;
  try {
    response = await fetch(`${githubWebBase(host)}/login/oauth/access_token`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT },
      body: body.toString(),
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    throw new GithubAuthError(`Could not reach GitHub (${host}): ${message}`, 'github_network_error');
  }
  const text = await response.text();
  const parsed = parseJsonBody(text);
  const payload = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const accessToken = typeof payload.access_token === 'string' ? payload.access_token : '';
  if (accessToken) return accessToken;
  const error = typeof payload.error === 'string' ? payload.error : '';
  const description = typeof payload.error_description === 'string' ? payload.error_description : '';
  if (
    error === 'redirect_uri_mismatch' ||
    error === 'invalid_redirect_uri' ||
    /redirect_uri/i.test(description) ||
    /redirect_uri/i.test(error)
  ) {
    throw new GithubAuthError(
      redirectUriInvalidMessage(redirectUri, description || error),
      OAUTH_REDIRECT_URI_INVALID_CODE,
      response.status,
    );
  }
  if (error === 'bad_verification_code') {
    throw new GithubAuthError('The GitHub authorization code is invalid or has expired. Start sign-in again.', 'github_oauth_bad_code');
  }
  if (error === 'incorrect_client_credentials') {
    throw new GithubAuthError('GitHub OAuth client ID or client secret is incorrect.', 'github_oauth_bad_credentials');
  }
  throw new GithubAuthError(
    description || error || `GitHub token exchange failed (${response.status}).`,
    'github_oauth_error',
    response.status,
  );
}

function parseJsonBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function describeGithubFailure(status: number, data: unknown, headers: Headers, host: string): GithubAuthError {
  const body = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  const detail = typeof body.message === 'string' && body.message.length > 0 ? body.message : '';
  if (status === 401) {
    return new GithubAuthError(
      'GitHub rejected the token (401 Unauthorized). Check that it is valid, not expired, and has the required scopes.',
      'github_unauthorized',
      status,
    );
  }
  const remaining = headers.get('x-ratelimit-remaining');
  const retryAfter = headers.get('retry-after');
  if (status === 429 || (status === 403 && remaining === '0')) {
    const reset = headers.get('x-ratelimit-reset');
    const resetSeconds = reset ? Number(reset) : NaN;
    const retryHint = Number.isFinite(resetSeconds)
      ? ` Try again at ${new Date(resetSeconds * 1000).toISOString()}.`
      : retryAfter
        ? ` Try again in ${retryAfter} seconds.`
        : '';
    return new GithubAuthError(`GitHub rate limit exceeded for ${host}.${retryHint}`, 'github_rate_limited', status);
  }
  if (status === 403) {
    return new GithubAuthError(
      detail ? `GitHub denied access (403 Forbidden): ${detail}` : 'GitHub denied access (403 Forbidden). Check token scopes and organization permissions.',
      'github_forbidden',
      status,
    );
  }
  if (status === 404) {
    return new GithubAuthError(detail ? `GitHub resource not found (404): ${detail}` : 'GitHub resource not found (404).', 'github_not_found', status);
  }
  if (status === 422) {
    return new GithubAuthError(detail ? `GitHub rejected the request (422): ${detail}` : 'GitHub rejected the request (422 Unprocessable Entity).', 'github_error', status);
  }
  return new GithubAuthError(detail ? `GitHub request failed (${status}): ${detail}` : `GitHub request failed (${status}).`, 'github_error', status);
}

async function githubFetch(
  url: string,
  init: RequestInit,
  options: { host: string; allowStatus?: number[] },
): Promise<{ status: number; data: unknown; headers: Headers }> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    throw new GithubAuthError(`Could not reach GitHub (${options.host}): ${message}`, 'github_network_error');
  }
  const text = await response.text();
  const data = parseJsonBody(text);
  if (!response.ok && !(options.allowStatus ?? []).includes(response.status)) {
    throw describeGithubFailure(response.status, data, response.headers, options.host);
  }
  return { status: response.status, data, headers: response.headers };
}

function githubJsonHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': USER_AGENT,
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function coerceIdentity(data: unknown, host: string, fallbackEmail?: string): GithubIdentity {
  const user = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  const login = typeof user.login === 'string' ? user.login.trim() : '';
  if (!login) {
    throw new GithubAuthError('GitHub did not return a user for this token.', 'github_error');
  }
  const rawName = typeof user.name === 'string' ? user.name.trim() : '';
  const avatar = typeof user.avatar_url === 'string' && user.avatar_url.length > 0 ? user.avatar_url : accountAvatarUrl(login, host, 64);
  const email = typeof user.email === 'string' && user.email.trim().length > 0 ? user.email.trim() : fallbackEmail;
  return { login, name: rawName || login, avatarUrl: avatar, email };
}

async function fetchPrimaryEmail(host: string, token: string): Promise<string | undefined> {
  try {
    const { data } = await githubFetch(
      `${githubApiBase(host)}/user/emails?per_page=100`,
      { method: 'GET', headers: githubJsonHeaders(token) },
      { host, allowStatus: [403, 404] },
    );
    if (!Array.isArray(data)) return undefined;
    const emails = data.filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null);
    const primary = emails.find((entry) => entry.primary === true && typeof entry.email === 'string');
    if (primary && typeof primary.email === 'string') return primary.email;
    const verified = emails.find((entry) => entry.verified === true && typeof entry.email === 'string');
    return verified && typeof verified.email === 'string' ? verified.email : undefined;
  } catch {
    return undefined;
  }
}

export async function githubApiRequest(host: string, token: string, path: string): Promise<unknown> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const { data } = await githubFetch(
    `${githubApiBase(host)}${normalizedPath}`,
    { method: 'GET', headers: githubJsonHeaders(token) },
    { host },
  );
  return data;
}

export async function verifyGithubToken(host: string, token: string): Promise<GithubIdentity> {
  const { data } = await githubFetch(
    `${githubApiBase(host)}/user`,
    { method: 'GET', headers: githubJsonHeaders(token) },
    { host },
  );
  const email = await fetchPrimaryEmail(host, token);
  return coerceIdentity(data, host, email);
}

export async function startDeviceAuthorization(db: DatabaseSync, host: string): Promise<DeviceCodeGrant> {
  const clientId = getOAuthClientId(db);
  if (!clientId) {
    throw new GithubAuthError(
      'GitHub OAuth device flow is not configured. Set the github.oauthClientId setting or GITHUB_OAUTH_CLIENT_ID, or sign in with a personal access token instead.',
      'github_oauth_not_configured',
    );
  }
  const body = new URLSearchParams({ client_id: clientId, scope: DEVICE_FLOW_SCOPES });
  const { data } = await githubFetch(
    `${githubWebBase(host)}/login/device/code`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT },
      body: body.toString(),
    },
    { host, allowStatus: [400, 422] },
  );
  const payload = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  if (typeof payload.error === 'string') {
    const description = typeof payload.error_description === 'string' ? payload.error_description : payload.error;
    throw new GithubAuthError(`GitHub device flow could not start: ${description}`, 'github_oauth_error');
  }
  const deviceCode = typeof payload.device_code === 'string' ? payload.device_code : '';
  const userCode = typeof payload.user_code === 'string' ? payload.user_code : '';
  const verificationUri = typeof payload.verification_uri === 'string' ? payload.verification_uri : '';
  if (!deviceCode || !userCode || !verificationUri) {
    throw new GithubAuthError('GitHub returned an incomplete device authorization response.', 'github_oauth_error');
  }
  const expiresIn = typeof payload.expires_in === 'number' && payload.expires_in > 0 ? payload.expires_in : 900;
  const interval = typeof payload.interval === 'number' && payload.interval > 0 ? payload.interval : 5;
  return { deviceCode, userCode, verificationUri, expiresIn, interval };
}

export async function pollDeviceAccessToken(db: DatabaseSync, host: string, deviceCode: string): Promise<DeviceTokenPollResult> {
  const clientId = getOAuthClientId(db);
  if (!clientId) {
    return {
      status: 'error',
      message: 'GitHub OAuth device flow is not configured. Set the github.oauthClientId setting or GITHUB_OAUTH_CLIENT_ID.',
    };
  }
  const body = new URLSearchParams({
    client_id: clientId,
    device_code: deviceCode,
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  });
  let response: Response;
  try {
    response = await fetch(`${githubWebBase(host)}/login/oauth/access_token`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT },
      body: body.toString(),
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    return { status: 'error', message: `Could not reach GitHub (${host}): ${message}` };
  }
  const text = await response.text();
  const parsed = parseJsonBody(text);
  const payload = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const accessToken = typeof payload.access_token === 'string' ? payload.access_token : '';
  if (accessToken) {
    return { status: 'authorized', token: accessToken, scope: typeof payload.scope === 'string' ? payload.scope : undefined };
  }
  const error = typeof payload.error === 'string' ? payload.error : '';
  const description = typeof payload.error_description === 'string' ? payload.error_description : '';
  if (error === 'authorization_pending') return { status: 'pending' };
  if (error === 'slow_down') {
    const interval = typeof payload.interval === 'number' && payload.interval > 0 ? payload.interval : undefined;
    return { status: 'pending', interval };
  }
  if (error === 'expired_token') {
    return { status: 'expired', message: 'The device code expired. Start sign-in again to get a new code.' };
  }
  if (error === 'access_denied') {
    return { status: 'error', message: 'GitHub authorization was denied. Try again and approve the request in your browser.' };
  }
  if (error === 'device_flow_disabled') {
    return { status: 'error', message: 'Device flow is disabled for this GitHub OAuth app. Sign in with a personal access token instead.' };
  }
  if (error) {
    return { status: 'error', message: description || `GitHub authorization failed: ${error}` };
  }
  if (!response.ok) {
    return { status: 'error', message: description || `GitHub authorization failed (${response.status}).` };
  }
  return { status: 'error', message: 'GitHub returned an unexpected token response.' };
}

function isStoredAccount(value: unknown): value is StoredAccount {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    record.kind === 'github' &&
    typeof record.login === 'string' &&
    record.login.length > 0 &&
    typeof record.host === 'string' &&
    typeof record.token === 'string' &&
    record.token.length > 0
  );
}

export function loadStoredAccounts(db: DatabaseSync): StoredAccount[] {
  const rows = listRecords<unknown>(db, ACCOUNTS_COLLECTION);
  const accounts: StoredAccount[] = [];
  for (const row of rows) {
    if (isStoredAccount(row)) {
      accounts.push({
        ...row,
        name: typeof row.name === 'string' && row.name.length > 0 ? row.name : row.login,
        avatarUrl: typeof row.avatarUrl === 'string' ? row.avatarUrl : accountAvatarUrl(row.login, row.host, 64),
        isDefault: row.isDefault === true,
      });
      continue;
    }
    const legacyId = typeof row === 'object' && row !== null ? (row as Record<string, unknown>).id : undefined;
    if (typeof legacyId === 'string' && legacyId.length > 0) deleteRecord(db, ACCOUNTS_COLLECTION, legacyId);
  }
  return accounts.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function saveStoredAccount(db: DatabaseSync, account: StoredAccount): void {
  upsertRecord(db, ACCOUNTS_COLLECTION, account.id, account);
}

function ensureSingleDefault(db: DatabaseSync, accounts: StoredAccount[]): StoredAccount[] {
  if (accounts.length === 0) return accounts;
  const defaultIndex = accounts.findIndex((account) => account.isDefault);
  if (defaultIndex < 0) {
    const next = accounts.map((account, index) => (index === 0 ? { ...account, isDefault: true } : account));
    saveStoredAccount(db, next[0]);
    return next;
  }
  let changed = false;
  const next = accounts.map((account, index) => {
    if (account.isDefault && index !== defaultIndex) {
      changed = true;
      const updated = { ...account, isDefault: false };
      saveStoredAccount(db, updated);
      return updated;
    }
    return account;
  });
  return changed ? next : accounts;
}

export function toPublicAccount(record: StoredAccount): Account {
  const { token: _token, ...rest } = record;
  return { ...rest, hasToken: record.token.trim().length > 0 };
}

export function publicAccounts(db: DatabaseSync): Account[] {
  return loadStoredAccounts(db).map(toPublicAccount);
}

export function findStoredAccount(db: DatabaseSync, accountId: string): StoredAccount | undefined {
  return loadStoredAccounts(db).find((account) => account.id === accountId);
}

export function getLastStoredAccountId(db: DatabaseSync): string | null {
  const value = readKv<string | null>(db, LAST_ACCOUNT_KV_KEY, null);
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function recordLastStoredAccount(db: DatabaseSync, accountId: string): void {
  writeKv(db, LAST_ACCOUNT_KV_KEY, accountId);
}

export function getActiveStoredAccount(db: DatabaseSync): StoredAccount | undefined {
  const accounts = loadStoredAccounts(db);
  const lastId = getLastStoredAccountId(db);
  return accounts.find((account) => account.isDefault) ?? (lastId ? accounts.find((account) => account.id === lastId) : undefined) ?? accounts[0];
}

export function upsertAccountFromIdentity(
  db: DatabaseSync,
  rawHost: string,
  token: string,
  identity: GithubIdentity,
): StoredAccount {
  const host = normalizeGithubHost(rawHost);
  const accounts = loadStoredAccounts(db);
  const now = new Date().toISOString();
  const existingIndex = accounts.findIndex(
    (account) => account.host.toLowerCase() === host && account.login.toLowerCase() === identity.login.toLowerCase(),
  );
  let record: StoredAccount;
  if (existingIndex >= 0) {
    record = {
      ...accounts[existingIndex],
      login: identity.login,
      name: identity.name,
      avatarUrl: identity.avatarUrl,
      email: identity.email ?? accounts[existingIndex].email,
      token,
      updatedAt: now,
    };
    accounts[existingIndex] = record;
  } else {
    record = {
      id: `acct_${randomUUID()}`,
      kind: 'github',
      login: identity.login,
      name: identity.name,
      avatarUrl: identity.avatarUrl,
      host,
      email: identity.email,
      token,
      isDefault: accounts.length === 0,
      createdAt: now,
      updatedAt: now,
      isCurrentAppToken: true,
    };
    accounts.push(record);
  }
  saveStoredAccount(db, record);
  ensureSingleDefault(db, accounts);
  recordLastStoredAccount(db, record.id);
  return record;
}

export function setDefaultStoredAccount(db: DatabaseSync, accountId: string): StoredAccount[] {
  const accounts = loadStoredAccounts(db);
  const target = accounts.find((account) => account.id === accountId);
  if (!target) {
    const error = new Error(`Account not found: ${accountId}`) as Error & { code?: string };
    error.code = 'not_found';
    throw error;
  }
  const next = accounts.map((account) => {
    const isDefault = account.id === accountId;
    if (account.isDefault === isDefault) return account;
    const updated = { ...account, isDefault };
    saveStoredAccount(db, updated);
    return updated;
  });
  recordLastStoredAccount(db, accountId);
  return next;
}

export function removeStoredAccount(db: DatabaseSync, accountId: string): { found: boolean; remaining: StoredAccount[] } {
  const accounts = loadStoredAccounts(db);
  if (!accounts.some((account) => account.id === accountId)) return { found: false, remaining: accounts };
  deleteRecord(db, ACCOUNTS_COLLECTION, accountId);
  const remaining = ensureSingleDefault(
    db,
    accounts.filter((account) => account.id !== accountId),
  );
  if (remaining.length > 0) recordLastStoredAccount(db, remaining.find((account) => account.isDefault)?.id ?? remaining[0].id);
  else deleteKv(db, LAST_ACCOUNT_KV_KEY);
  return { found: true, remaining };
}

export function clearStoredAccounts(db: DatabaseSync): void {
  for (const account of loadStoredAccounts(db)) deleteRecord(db, ACCOUNTS_COLLECTION, account.id);
  deleteKv(db, LAST_ACCOUNT_KV_KEY);
}

export function updateStoredAccountProfile(db: DatabaseSync, account: StoredAccount, identity: GithubIdentity): StoredAccount {
  const updated: StoredAccount = {
    ...account,
    login: identity.login,
    name: identity.name,
    avatarUrl: identity.avatarUrl,
    email: identity.email ?? account.email,
    updatedAt: new Date().toISOString(),
  };
  saveStoredAccount(db, updated);
  return updated;
}
