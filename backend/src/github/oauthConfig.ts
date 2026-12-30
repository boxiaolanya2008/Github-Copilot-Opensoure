import type { DatabaseSync } from 'node:sqlite';
import { readKv } from '../db';

export const GITHUB_OAUTH_CLIENT_ID_ENV = 'GITHUB_OAUTH_CLIENT_ID';
export const GITHUB_OAUTH_CLIENT_SECRET_ENV = 'GITHUB_OAUTH_CLIENT_SECRET';
export const GITHUB_OAUTH_CLIENT_ID_SETTING = 'github.oauthClientId';
export const GITHUB_OAUTH_CLIENT_SECRET_SETTING = 'github.oauthClientSecret';
export const SETTINGS_VALUES_KV_KEY = 'settings:values';

export const DEFAULT_OAUTH_CLIENT_ID = 'Ov23liT9zxGqEEvcIdbS';
export const DEFAULT_OAUTH_CLIENT_SECRET = 'a17d1b4f6beae26784eda03ed387ff4bd0e0bf05';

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

function readSettingsValues(db: DatabaseSync): Record<string, unknown> {
  const stored = readKv<Record<string, unknown> | null>(db, SETTINGS_VALUES_KV_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  return stored;
}

function trimmedEnv(name: string): string | null {
  const value = process.env[name]?.trim();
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
): { value: string | null; source: GithubOAuthConfigSource } {
  const fromEnv = trimmedEnv(envName);
  if (fromEnv) return { value: fromEnv, source: 'env' };
  const fromSettings = trimmedSetting(settings, settingKey);
  if (fromSettings) return { value: fromSettings, source: 'settings' };
  const fallback = builtin.trim();
  if (fallback) return { value: fallback, source: 'builtin' };
  return { value: null, source: null };
}

export function resolveGithubOAuthConfig(db: DatabaseSync): GithubOAuthConfig {
  const settings = readSettingsValues(db);
  const id = resolveCredential(GITHUB_OAUTH_CLIENT_ID_ENV, GITHUB_OAUTH_CLIENT_ID_SETTING, settings, DEFAULT_OAUTH_CLIENT_ID);
  const secret = resolveCredential(GITHUB_OAUTH_CLIENT_SECRET_ENV, GITHUB_OAUTH_CLIENT_SECRET_SETTING, settings, DEFAULT_OAUTH_CLIENT_SECRET);
  const source: GithubOAuthConfigSource = id.source ?? secret.source;
  return { clientId: id.value, clientSecret: secret.value, source };
}

export function getGithubOAuthStatus(db: DatabaseSync): GithubOAuthStatus {
  const config = resolveGithubOAuthConfig(db);
  const clientIdConfigured = config.clientId !== null;
  const clientSecretConfigured = config.clientSecret !== null;
  return {
    configured: clientIdConfigured && clientSecretConfigured,
    clientIdConfigured,
    clientSecretConfigured,
    source: config.source,
  };
}
