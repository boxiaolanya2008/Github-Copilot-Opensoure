import type { DatabaseSync } from 'node:sqlite';
import { readKv, writeKv } from '../db';
import type { CommandRegistry } from '../registry';
import {
  PROXY_RPC,
  SETTINGS_RPC,
  SETTING_DEFAULTS,
  defaultSettingValue,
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

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function readStoredValues(db: DatabaseSync): SettingsMap {
  const stored = readKv<SettingsMap | null>(db, SETTINGS_VALUES_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  return { ...stored };
}

function readRevision(db: DatabaseSync): number {
  const revision = readKv<number>(db, SETTINGS_REVISION_KEY, 0);
  return typeof revision === 'number' && Number.isFinite(revision) ? revision : 0;
}

function writeRevision(db: DatabaseSync, revision: number): void {
  writeKv(db, SETTINGS_REVISION_KEY, revision);
}

function assertKey(value: unknown): string {
  if (typeof value !== 'string' || !SETTING_KEY_PATTERN.test(value)) {
    throw commandError('Invalid setting key.', 'invalid_setting_key');
  }
  return value;
}

function normalizeValue(value: unknown): SettingValue {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
    throw commandError('Invalid setting value.', 'invalid_setting_value');
  }
  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) throw new Error('undefined');
    return JSON.parse(serialized) as SettingValue;
  } catch {
    throw commandError('Invalid setting value.', 'invalid_setting_value');
  }
}

function buildSnapshot(db: DatabaseSync): SettingsSnapshot {
  const stored = readStoredValues(db);
  const values: SettingsMap = {};
  for (const key of Object.keys(SETTING_DEFAULTS)) values[key] = defaultSettingValue(key);
  return { values: { ...values, ...stored }, settings: { ...values, ...stored }, revision: readRevision(db) };
}

export function registerCommands(
  registry: CommandRegistry,
  deps: SettingsDependencies,
): void {
  registry.register(SETTINGS_RPC.getSettings, () => buildSnapshot(deps.db));

  registry.register(SETTINGS_RPC.updateSetting, (params) => {
    const key = assertKey(params.key);
    const value = normalizeValue(params.value);
    const stored = readStoredValues(deps.db);
    stored[key] = value;
    writeKv(deps.db, SETTINGS_VALUES_KEY, stored);
    const revision = readRevision(deps.db) + 1;
    writeRevision(deps.db, revision);
    deps.broadcast({ type: 'setting_changed', key, value, revision });
    return { key, value, revision };
  });

  registry.register(SETTINGS_RPC.resetSetting, (params) => {
    const key = assertKey(params.key);
    const stored = readStoredValues(deps.db);
    delete stored[key];
    writeKv(deps.db, SETTINGS_VALUES_KEY, stored);
    const revision = readRevision(deps.db) + 1;
    writeRevision(deps.db, revision);
    const value = defaultSettingValue(key);
    const event: SettingResetEvent = { type: 'setting_reset', key, value, revision };
    deps.broadcast(event);
    return { key, value, revision };
  });

  registry.register(PROXY_RPC.save, (params) => {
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

  registry.register(PROXY_RPC.remove, () => {
    deps.db.prepare('DELETE FROM kv WHERE key = ?').run(PROXY_CREDENTIAL_KEY);
    return { removed: true };
  });
}
