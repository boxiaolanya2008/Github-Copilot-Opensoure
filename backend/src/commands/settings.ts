import type { DatabaseSync } from 'node:sqlite';
import { deleteKv, readKv, writeKv } from '../db';
import { CommandError, type CommandRegistry } from '../registry';
import {
  PROXY_RPC,
  SETTINGS_RPC,
  SETTING_DEFAULTS,
  coerceSettingValue,
  defaultSettingValue,
  isSensitiveSettingKey,
  type ProxyCredentialInput,
  type ProxyCredentialSummary,
  type SettingResetEvent,
  type SettingValue,
  type SettingsMap,
  type SettingsSnapshot,
} from '../../../shared/src/domain/settings';

const SETTINGS_VALUES_KEY = 'settings:values';
const SETTINGS_REVISION_KEY = 'settings:revision';
const PROXY_CREDENTIAL_KEY = 'settings:proxy_credential';
const SETTING_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9._-]{0,199}$/;

interface SettingsDependencies {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function commandError(message: string, code: string): CommandError {
  return new CommandError(message, { code });
}

function assertKey(value: unknown): string {
  if (typeof value !== 'string' || !SETTING_KEY_PATTERN.test(value)) {
    throw commandError('Invalid setting key.', 'invalid_setting_key');
  }
  if (isSensitiveSettingKey(value)) {
    throw commandError('Secrets are not stored in settings. Use the dedicated credential command instead.', 'sensitive_setting_key');
  }
  return value;
}

function readStoredValues(db: DatabaseSync): SettingsMap {
  const stored = readKv<SettingsMap | null>(db, SETTINGS_VALUES_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const sanitized: SettingsMap = {};
  for (const [key, value] of Object.entries(stored)) {
    if (!SETTING_KEY_PATTERN.test(key) || isSensitiveSettingKey(key)) continue;
    const coerced = coerceSettingValue(key, value);
    if (coerced.ok && coerced.value !== undefined) sanitized[key] = coerced.value;
  }
  return sanitized;
}

function writeStoredValues(db: DatabaseSync, values: SettingsMap): void {
  writeKv(db, SETTINGS_VALUES_KEY, values);
}

function readRevision(db: DatabaseSync): number {
  const revision = readKv<number>(db, SETTINGS_REVISION_KEY, 0);
  return typeof revision === 'number' && Number.isFinite(revision) ? revision : 0;
}

function writeRevision(db: DatabaseSync, revision: number): void {
  writeKv(db, SETTINGS_REVISION_KEY, revision);
}

function buildSnapshot(db: DatabaseSync): SettingsSnapshot {
  const values: SettingsMap = {};
  for (const key of Object.keys(SETTING_DEFAULTS)) values[key] = defaultSettingValue(key);
  const merged = { ...values, ...readStoredValues(db) };
  return { values: merged, settings: { ...merged }, revision: readRevision(db) };
}

function readProxySummary(db: DatabaseSync): ProxyCredentialSummary | null {
  const stored = readKv<Partial<ProxyCredentialInput> | null>(db, PROXY_CREDENTIAL_KEY, null);
  if (!stored || typeof stored.proxy !== 'string' || typeof stored.username !== 'string') return null;
  return { proxy: stored.proxy, username: stored.username, browser: stored.browser === true };
}

export function registerCommands(
  registry: CommandRegistry,
  deps: SettingsDependencies,
): void {
  const register = (type: string, handler: (params: Record<string, unknown>) => unknown) => {
    if (registry.has(type)) return;
    registry.register(type, (params) => handler(params));
  };

  register(SETTINGS_RPC.getSettings, () => buildSnapshot(deps.db));

  register(SETTINGS_RPC.updateSetting, (params) => {
    const key = assertKey(params.key);
    const result = coerceSettingValue(key, params.value);
    if (!result.ok || result.value === undefined) {
      throw commandError(result.error ?? 'Invalid setting value.', result.code ?? 'invalid_setting_value');
    }
    const value: SettingValue = result.value;
    const stored = readStoredValues(deps.db);
    stored[key] = value;
    writeStoredValues(deps.db, stored);
    const revision = readRevision(deps.db) + 1;
    writeRevision(deps.db, revision);
    deps.broadcast({ type: 'setting_changed', key, value, revision });
    return { key, value, revision };
  });

  register(SETTINGS_RPC.resetSetting, (params) => {
    const key = assertKey(params.key);
    const stored = readStoredValues(deps.db);
    delete stored[key];
    writeStoredValues(deps.db, stored);
    const revision = readRevision(deps.db) + 1;
    writeRevision(deps.db, revision);
    const value = defaultSettingValue(key);
    const event: SettingResetEvent = { type: 'setting_reset', key, value, revision };
    deps.broadcast(event);
    return { key, value, revision };
  });

  register(PROXY_RPC.get, () => readProxySummary(deps.db));

  register(PROXY_RPC.save, (params) => {
    const proxy = typeof params.proxy === 'string' ? params.proxy.trim() : '';
    const username = typeof params.username === 'string' ? params.username.trim() : '';
    const password = typeof params.password === 'string' ? params.password : '';
    if (!proxy || !username || !password) {
      throw commandError('Proxy, username, and password are required.', 'invalid_proxy_credential');
    }
    const input: ProxyCredentialInput = { proxy, username, password, browser: params.browser === true };
    writeKv(deps.db, PROXY_CREDENTIAL_KEY, input);
    const summary: ProxyCredentialSummary = { proxy: input.proxy, username: input.username, browser: input.browser };
    return summary;
  });

  register(PROXY_RPC.remove, () => {
    deleteKv(deps.db, PROXY_CREDENTIAL_KEY);
    return { removed: true };
  });
}
