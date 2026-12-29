import type { DatabaseSync } from 'node:sqlite';
import { RpcError } from '@copilot-rebuild/shared';
import {
  SETTING_DEFAULTS,
  SETTING_SECTIONS,
  SETTING_SPECS,
  coerceSettingValue,
  getSettingKeysForSection,
  type SettingSectionId,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';

export interface SettingsCommandDeps {
  db: DatabaseSync;
}

interface SettingsRow {
  key: string;
  value: string | null;
}

function decodeStoredValue(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function readStoredSettings(db: DatabaseSync): Record<string, unknown> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as unknown as SettingsRow[];
  const settings: Record<string, unknown> = {};
  for (const row of rows) settings[row.key] = decodeStoredValue(row.value);
  return settings;
}

function writeSetting(db: DatabaseSync, key: string, value: unknown): void {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    JSON.stringify(value),
  );
}

function deleteSetting(db: DatabaseSync, key: string): void {
  db.prepare('DELETE FROM settings WHERE key = ?').run(key);
}

function requireKey(params: unknown): string {
  const key = (params as { key?: unknown } | null | undefined)?.key;
  if (typeof key !== 'string' || key.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', 'Setting key must be a non-empty string');
  }
  return key;
}

function defaultForKey(key: string): unknown {
  return Object.prototype.hasOwnProperty.call(SETTING_DEFAULTS, key) ? SETTING_DEFAULTS[key] : null;
}

function applySetting(db: DatabaseSync, key: string, value: unknown): unknown {
  let coerced: unknown;
  try {
    coerced = coerceSettingValue(key, value);
  } catch (err) {
    throw new RpcError('BAD_REQUEST', err instanceof Error ? err.message : String(err));
  }
  writeSetting(db, key, coerced);
  return coerced;
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as SettingsCommandDeps;

  registry.register('settings.getAll', () => {
    const stored = readStoredSettings(db);
    return { ...SETTING_DEFAULTS, ...stored };
  });

  registry.register('settings.update', (params, ctx) => {
    const key = requireKey(params);
    const rawValue = (params as { value?: unknown }).value;
    const value = applySetting(db, key, rawValue);
    ctx.broadcast('settings.updated', { key, value });
    return { key, value };
  });

  registry.register('settings.reset', (params, ctx) => {
    const rawParams = params as { key?: unknown } | null | undefined;
    if (rawParams?.key === undefined || rawParams?.key === null) {
      for (const spec of SETTING_SPECS) deleteSetting(db, spec.key);
      const settings = { ...SETTING_DEFAULTS };
      ctx.broadcast('settings.reloaded', { settings });
      return { settings };
    }
    const key = requireKey(params);
    deleteSetting(db, key);
    const value = defaultForKey(key);
    ctx.broadcast('settings.updated', { key, value });
    return { key, value };
  });

  registry.register('settings.section', (params) => {
    const section = (params as { section?: unknown } | null | undefined)?.section;
    const known = SETTING_SECTIONS.some((entry) => entry.id === section);
    if (typeof section !== 'string' || !known) {
      throw new RpcError('BAD_REQUEST', `Unknown settings section: ${String(section)}`);
    }
    const keys = new Set(getSettingKeysForSection(section as SettingSectionId));
    const stored = readStoredSettings(db);
    const sectionSettings: Record<string, unknown> = {};
    for (const key of keys) {
      sectionSettings[key] = Object.prototype.hasOwnProperty.call(stored, key) ? stored[key] : defaultForKey(key);
    }
    return sectionSettings;
  });
}
