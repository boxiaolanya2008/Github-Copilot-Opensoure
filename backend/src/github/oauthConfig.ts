import type { DatabaseSync } from 'node:sqlite';
import { readKv } from '../db';

export const GITHUB_OAUTH_CLIENT_ID_ENV = 'GITHUB_OAUTH_CLIENT_ID';
export const GITHUB_OAUTH_CLIENT_SECRET_ENV = 'GITHUB_OAUTH_CLIENT_SECRET';
export const GITHUB_OAUTH_CALLBACK_PORT_ENV = 'GITHUB_OAUTH_CALLBACK_PORT';
export const GITHUB_OAUTH_REDIRECT_URI_ENV = 'GITHUB_OAUTH_REDIRECT_URI';
export const GITHUB_OAUTH_CLIENT_ID_SETTING = 'github.oauthClientId';
export const GITHUB_OAUTH_CLIENT_SECRET_SETTING = 'github.oauthClientSecret';
export const SETTINGS_VALUES_KV_KEY = 'settings:values';

export const DEFAULT_OAUTH_CLIENT_ID = 'Ov23liT9zxGqEEvcIdbS';
export const DEFAULT_OAUTH_CLIENT_SECRET = 'a17d1b4f6beae26784eda03ed387ff4bd0e0bf05';
export const DEFAULT_OAUTH_CALLBACK_PORT = 53682;
export const DEFAULT_OAUTH_CALLBACK_PATH = '/oauth/github/callback';
export const OAUTH_REDIRECT_URI_INVALID_CODE = 'github_oauth_redirect_uri_invalid';

export type GithubOAuthConfigSource = 'env' | 'settings' | 'builtin' | null;

export interface GithubOAuthConfig {
  clientId: string | null;
  clientSecret: string | null;
  source: GithubOAuthConfigSource;
}

export interface GithubOAuthStatus {
  configured: boolean;
  clientIdConfigured: boolean;
  clientSecretConfigured: boolean;
  source: GithubOAuthConfigSource;
}

export interface GithubOAuthConfigStatus extends GithubOAuthStatus {
  redirectUri: string | null;
  browserAvailable: boolean;
  redirectUriError?: string;
}

export interface GithubOAuthRedirectConfig {
  callbackPort: number;
  callbackPath: string;
  redirectUri: string;
  customRedirectUri: boolean;
}

export class GithubOAuthRedirectUriError extends Error {
  readonly code = OAUTH_REDIRECT_URI_INVALID_CODE;

  constructor(message: string) {
    super(message);
    this.name = 'GithubOAuthRedirectUriError';
  }
}

function readSettingsValues(db: DatabaseSync): Record<string, unknown> {
  const stored = readKv<Record<string, unknown> | null>(db, SETTINGS_VALUES_KV_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  return stored;
}

function trimmedEnv(name: string, env: NodeJS.ProcessEnv): string | null {
  const value = env[name]?.trim();
  return value ? value : null;
}

function trimmedSetting(values: Record<string, unknown>, key: string): string | null {
  const value = values[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveCredential(
  envName: string,
  settingKey: string,
  settings: Record<string, unknown>,
  builtin: string,
  env: NodeJS.ProcessEnv,
): { value: string | null; source: GithubOAuthConfigSource } {
  const fromEnv = trimmedEnv(envName, env);
  if (fromEnv) return { value: fromEnv, source: 'env' };
  const fromSettings = trimmedSetting(settings, settingKey);
  if (fromSettings) return { value: fromSettings, source: 'settings' };
  const fallback = builtin.trim();
  if (fallback) return { value: fallback, source: 'builtin' };
  return { value: null, source: null };
}

export function resolveGithubOAuthConfig(db: DatabaseSync, env: NodeJS.ProcessEnv = process.env): GithubOAuthConfig {
  const settings = readSettingsValues(db);
  const id = resolveCredential(GITHUB_OAUTH_CLIENT_ID_ENV, GITHUB_OAUTH_CLIENT_ID_SETTING, settings, DEFAULT_OAUTH_CLIENT_ID, env);
  const secret = resolveCredential(
    GITHUB_OAUTH_CLIENT_SECRET_ENV,
    GITHUB_OAUTH_CLIENT_SECRET_SETTING,
    settings,
    DEFAULT_OAUTH_CLIENT_SECRET,
    env,
  );
  const source: GithubOAuthConfigSource = id.source ?? secret.source;
  return { clientId: id.value, clientSecret: secret.value, source };
}

export function parseGithubOAuthCallbackPort(raw: string | undefined): number {
  const value = raw?.trim() ?? '';
  if (!value) return DEFAULT_OAUTH_CALLBACK_PORT;
  if (!/^\d+$/.test(value)) {
    throw new GithubOAuthRedirectUriError(
      `GITHUB_OAUTH_CALLBACK_PORT must be an integer TCP port between 1024 and 65535 (received "${value}"). Fix the value, or sign in with the device code flow instead.`,
    );
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new GithubOAuthRedirectUriError(
      `GITHUB_OAUTH_CALLBACK_PORT must be between 1024 and 65535 (received "${value}"). Fix the value, or sign in with the device code flow instead.`,
    );
  }
  return port;
}

function invalidRedirectUri(raw: string, expected: string, reason: string): GithubOAuthRedirectUriError {
  return new GithubOAuthRedirectUriError(
    `GITHUB_OAUTH_REDIRECT_URI "${raw}" is invalid: ${reason}. It must match the local callback ${expected} (same loopback host, port and ${DEFAULT_OAUTH_CALLBACK_PATH} path), and that exact URL must be registered as the Authorization callback URL of the GitHub OAuth App. Otherwise set GITHUB_OAUTH_CALLBACK_PORT to match the registered callback port, or sign in with the device code flow instead.`,
  );
}

export function resolveGithubOAuthRedirectConfig(env: NodeJS.ProcessEnv = process.env): GithubOAuthRedirectConfig {
  const callbackPort = parseGithubOAuthCallbackPort(env[GITHUB_OAUTH_CALLBACK_PORT_ENV]);
  const callbackPath = DEFAULT_OAUTH_CALLBACK_PATH;
  const localRedirectUri = `http://127.0.0.1:${callbackPort}${callbackPath}`;
  const raw = env[GITHUB_OAUTH_REDIRECT_URI_ENV]?.trim();
  if (!raw) {
    return { callbackPort, callbackPath, redirectUri: localRedirectUri, customRedirectUri: false };
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw invalidRedirectUri(raw, localRedirectUri, 'it is not a valid URL');
  }
  if (parsed.protocol !== 'http:') {
    throw invalidRedirectUri(raw, localRedirectUri, 'only http:// loopback callbacks are supported');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw invalidRedirectUri(raw, localRedirectUri, 'the host must be 127.0.0.1 or localhost');
  }
  if (parsed.port !== String(callbackPort)) {
    throw invalidRedirectUri(raw, localRedirectUri, `the port must match GITHUB_OAUTH_CALLBACK_PORT (${callbackPort})`);
  }
  if (parsed.pathname !== callbackPath) {
    throw invalidRedirectUri(raw, localRedirectUri, `the path must be ${callbackPath}`);
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw invalidRedirectUri(raw, localRedirectUri, 'credentials, query strings and fragments are not allowed');
  }
  return {
    callbackPort,
    callbackPath,
    redirectUri: `${parsed.protocol}//${host}:${parsed.port}${parsed.pathname}`,
    customRedirectUri: true,
  };
}

export function isGithubOAuthBrowserAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.CI === 'true' || env.GITHUB_OAUTH_BROWSER_DISABLED === '1') return false;
  if (process.platform === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY) return false;
  return true;
}

export function getGithubOAuthConfigStatus(db: DatabaseSync, env: NodeJS.ProcessEnv = process.env): GithubOAuthConfigStatus {
  const status = getGithubOAuthStatus(db, env);
  const browserAvailable = isGithubOAuthBrowserAvailable(env);
  try {
    const { redirectUri } = resolveGithubOAuthRedirectConfig(env);
    return { ...status, redirectUri, browserAvailable };
  } catch (caught) {
    if (caught instanceof GithubOAuthRedirectUriError) {
      return { ...status, redirectUri: null, browserAvailable, redirectUriError: caught.message };
    }
    throw caught;
  }
}

export function getGithubOAuthStatus(db: DatabaseSync, env: NodeJS.ProcessEnv = process.env): GithubOAuthStatus {
  const config = resolveGithubOAuthConfig(db, env);
  const clientIdConfigured = config.clientId !== null;
  const clientSecretConfigured = config.clientSecret !== null;
  return {
    configured: clientIdConfigured && clientSecretConfigured,
    clientIdConfigured,
    clientSecretConfigured,
    source: config.source,
  };
}
