import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { deleteRecord, listRecords, readKv, upsertRecord } from '../db';
import { CommandError, type CommandRegistry } from '../registry';
import {
  FEATURE_FLAG_EVENT,
  FLAG_COMMANDS,
  TELEMETRY_COMMANDS,
  TELEMETRY_SETTING_KEY,
  createFeatureFlagSnapshot,
  isKnownFeatureFlag,
  type FeatureFlagOverride,
  type FeatureFlagSnapshot,
  type FlagsSetResult,
  type TelemetryEvent,
  type TelemetryRecentResult,
  type TelemetryTrackResult,
} from '../../../shared/src/domain/flags';

const FLAGS_COLLECTION = 'flags';
const EVENTS_COLLECTION = 'events';
const SETTINGS_VALUES_KEY = 'settings:values';
const MAX_EVENTS = 500;
const DEFAULT_EVENT_LIMIT = 100;

interface CommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function commandError(message: string, code: string): CommandError {
  return new CommandError(message, { code });
}

function readOverrides(db: DatabaseSync): Map<string, FeatureFlagOverride> {
  const overrides = new Map<string, FeatureFlagOverride>();
  for (const record of listRecords<Partial<FeatureFlagOverride>>(db, FLAGS_COLLECTION)) {
    if (!record || typeof record.id !== 'string' || typeof record.value !== 'boolean') continue;
    if (!isKnownFeatureFlag(record.id)) continue;
    overrides.set(record.id, {
      id: record.id,
      value: record.value,
      ...(typeof record.updatedAt === 'string' ? { updatedAt: record.updatedAt } : {}),
    });
  }
  return overrides;
}

function readTelemetryEnabled(db: DatabaseSync): boolean {
  const settings = readKv<Record<string, unknown> | null>(db, SETTINGS_VALUES_KEY, null);
  return settings !== null && typeof settings === 'object' && settings[TELEMETRY_SETTING_KEY] === true;
}

function createFlagsService(deps: CommandDeps) {
  const { db } = deps;
  const backendInstanceId = `backend-${randomUUID()}`;
  let revision = 1;

  const version = () => ({ backendInstanceId, revision });

  function snapshot(): FeatureFlagSnapshot {
    return createFeatureFlagSnapshot(readOverrides(db), version());
  }

  function set(params: Record<string, unknown>): FlagsSetResult {
    const id = params.id;
    if (typeof id !== 'string' || id.length === 0) throw commandError('id must be a non-empty string', 'invalid_params');
    if (!isKnownFeatureFlag(id)) throw commandError(`Unknown flag: ${id}`, 'not_found');
    const rawValue = params.value;
    if (rawValue !== null && typeof rawValue !== 'boolean') {
      throw commandError('value must be a boolean or null', 'invalid_params');
    }

    let saved = false;
    if (rawValue === null) {
      deleteRecord(db, FLAGS_COLLECTION, id);
    } else {
      upsertRecord<FeatureFlagOverride>(db, FLAGS_COLLECTION, id, {
        id,
        value: rawValue,
        updatedAt: new Date().toISOString(),
      });
      saved = true;
    }

    revision += 1;
    const next = snapshot();
    const flag = next.flags.find((item) => item.id === id);
    const effectiveValue = flag ? flag.value : false;
    deps.broadcast({ type: FEATURE_FLAG_EVENT, id, value: effectiveValue, revision });
    return { saved, id, value: effectiveValue, snapshot: next };
  }

  return { snapshot, set };
}

function pruneEvents(db: DatabaseSync): void {
  db.prepare(
    `DELETE FROM records WHERE collection = ? AND id NOT IN (
       SELECT id FROM records WHERE collection = ? ORDER BY updated_at DESC, id DESC LIMIT ?
     )`,
  ).run(EVENTS_COLLECTION, EVENTS_COLLECTION, MAX_EVENTS);
}

function readEvents(db: DatabaseSync, limit: number, name?: string): TelemetryEvent[] {
  const all = listRecords<TelemetryEvent>(db, EVENTS_COLLECTION).filter(
    (event) => event && typeof event.name === 'string' && (name === undefined || event.name === name),
  );
  all.sort((a, b) => (a.timestamp < b.timestamp ? 1 : a.timestamp > b.timestamp ? -1 : a.id < b.id ? 1 : -1));
  return all.slice(0, limit);
}

export function registerCommands(registry: CommandRegistry, deps: CommandDeps): void {
  const { db } = deps;
  const service = createFlagsService(deps);

  registry.register(FLAG_COMMANDS.evaluate, () => service.snapshot());

  registry.register(FLAG_COMMANDS.list, () => service.snapshot());

  registry.register(FLAG_COMMANDS.set, (params) => service.set(params));

  registry.register(TELEMETRY_COMMANDS.track, (params): TelemetryTrackResult => {
    const name = params.name;
    if (typeof name !== 'string' || name.length === 0) throw commandError('name must be a non-empty string', 'invalid_params');
    if (!readTelemetryEnabled(db)) return { accepted: false, id: '' };
    const rawProperties = params.properties;
    const properties: Record<string, unknown> =
      typeof rawProperties === 'object' && rawProperties !== null && !Array.isArray(rawProperties)
        ? { ...(rawProperties as Record<string, unknown>) }
        : {};
    const timestamp =
      typeof params.timestamp === 'string' && params.timestamp.length > 0 ? params.timestamp : new Date().toISOString();
    const id = randomUUID();
    const event: TelemetryEvent = { id, name, properties, timestamp };
    upsertRecord<TelemetryEvent>(db, EVENTS_COLLECTION, id, event);
    pruneEvents(db);
    return { accepted: true, id };
  });

  registry.register(TELEMETRY_COMMANDS.recent, (params): TelemetryRecentResult => {
    const rawLimit = typeof params.limit === 'number' && Number.isFinite(params.limit) ? Math.floor(params.limit) : DEFAULT_EVENT_LIMIT;
    const limit = Math.min(Math.max(rawLimit, 1), MAX_EVENTS);
    const name = typeof params.name === 'string' && params.name.length > 0 ? params.name : undefined;
    return { events: readEvents(db, limit, name) };
  });
}
