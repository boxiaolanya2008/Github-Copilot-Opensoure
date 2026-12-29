import type { DatabaseSync } from 'node:sqlite';
import { readKv, writeKv } from '../db';
import type { CommandRegistry } from '../registry';

const APP_STATE_VALUES_KEY = 'app_state:values';
const LEGACY_IMPORTED_KEY = 'app_state:legacy_imported';
const CHECKS_BOOTSTRAP = { schemaVersion: 1, status: 'unregistered' } as const;

export interface AppCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function readValues(db: DatabaseSync): Record<string, string> {
  const stored = readKv<Record<string, string> | null>(db, APP_STATE_VALUES_KEY, null);
  return stored && typeof stored === 'object' ? { ...stored } : {};
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeValues(base: unknown, incoming: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(incoming)) return incoming;
  const result: Record<string, unknown> = { ...base };
  for (const [key, next] of Object.entries(incoming)) {
    result[key] = isPlainObject(next) && isPlainObject(result[key]) ? mergeValues(result[key], next) : next;
  }
  return result;
}

function mergeJsonStrings(base: string | undefined, incoming: string): string {
  let parsedBase: unknown;
  let parsedIncoming: unknown;
  try {
    parsedBase = base ? JSON.parse(base) : undefined;
    parsedIncoming = JSON.parse(incoming);
  } catch {
    return incoming;
  }
  if (!isPlainObject(parsedBase) || !isPlainObject(parsedIncoming)) return incoming;
  return JSON.stringify(mergeValues(parsedBase, parsedIncoming));
}

function requireKey(params: Record<string, unknown>): string {
  const key = params.key;
  if (typeof key !== 'string' || key.length === 0) throw commandError('key must be a non-empty string', 'invalid_params');
  return key;
}

function requireString(params: Record<string, unknown>, field: string): string {
  const value = params[field];
  if (typeof value !== 'string') throw commandError(`${field} must be a string`, 'invalid_params');
  return value;
}

export function registerCommands(registry: CommandRegistry, { db, broadcast }: AppCommandDeps): void {
  const persist = (key: string, value: string | null) => {
    const values = readValues(db);
    if (value === null) delete values[key];
    else values[key] = value;
    writeKv(db, APP_STATE_VALUES_KEY, values);
    broadcast({ type: 'app_state_value', key, value });
  };

  registry.register('bootstrap_app_state', (params) => {
    const values = readValues(db);
    const alreadyImported = readKv<boolean>(db, LEGACY_IMPORTED_KEY, false);
    if (!alreadyImported) {
      let changed = false;
      for (const field of ['legacyAppearance', 'legacyWebviewSettings']) {
        const legacy = params[field];
        if (!isPlainObject(legacy)) continue;
        for (const [key, value] of Object.entries(legacy)) {
          if (typeof value !== 'string' || key in values) continue;
          values[key] = value;
          changed = true;
        }
      }
      if (changed) writeKv(db, APP_STATE_VALUES_KEY, values);
      writeKv(db, LEGACY_IMPORTED_KEY, true);
    }
    return {
      values,
      userSettings: null,
      checksStorageBootstrap: CHECKS_BOOTSTRAP,
      graphicsCompatibilityMode: false,
    };
  });

  registry.register('get_app_state', () => ({
    values: readValues(db),
    userSettings: null,
    checksStorageBootstrap: CHECKS_BOOTSTRAP,
    graphicsCompatibilityMode: false,
  }));

  registry.register('set_app_state_value', (params) => {
    const key = requireKey(params);
    const value = requireString(params, 'value');
    persist(key, value);
    return null;
  });

  registry.register('set_app_state_value_merged', (params) => {
    const key = requireKey(params);
    const value = requireString(params, 'value');
    const baseValue = typeof params.baseValue === 'string' ? params.baseValue : undefined;
    const values = readValues(db);
    const merged = mergeJsonStrings(values[key] ?? baseValue, value);
    persist(key, merged);
    return merged;
  });

  registry.register('set_app_state_value_if_unchanged', (params) => {
    const key = requireKey(params);
    const expectedValue = params.expectedValue;
    const value = params.value;
    if (expectedValue !== null && typeof expectedValue !== 'string') {
      throw commandError('expectedValue must be a string or null', 'invalid_params');
    }
    if (value !== null && typeof value !== 'string') {
      throw commandError('value must be a string or null', 'invalid_params');
    }
    const values = readValues(db);
    const current = values[key] ?? null;
    if (current !== expectedValue) return { applied: false, value: current };
    persist(key, value);
    return { applied: true, value };
  });
}
