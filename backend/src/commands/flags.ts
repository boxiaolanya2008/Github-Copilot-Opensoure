import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_FEATURE_FLAGS,
  EXPERIMENT_CATALOG,
  EXPERIMENT_OVERRIDES_SETTING_KEY,
  FEATURE_FLAG_EVENT,
  FEATURE_FLAG_RPC,
  PUBLIC_ACCESS,
  RpcError,
  TELEMETRY_EVENT_MAX_LENGTH,
  evaluateFlagRecord,
  findExperimentDefinition,
  isFeatureFlagValue,
  isValidFlagKey,
  isValidRollout,
  normalizeTelemetryLimit,
  parseFlagValue,
  resolveExperiments,
  sanitizeTelemetryProps,
  type ExperimentView,
  type ExperimentsChangedEvent,
  type ExperimentsListResult,
  type ExperimentsSetOverrideParams,
  type ExperimentsSetOverrideResult,
  type FeatureFlagRecord,
  type FeatureFlagValue,
  type FlagsChangedEvent,
  type FlagsEvaluateParams,
  type FlagsEvaluateResult,
  type FlagsListResult,
  type FlagsSetParams,
  type FlagsSetResult,
  type TelemetryEventRecord,
  type TelemetryProps,
  type TelemetryRecentParams,
  type TelemetryRecentResult,
  type TelemetryRecordedEvent,
  type TelemetryTrackParams,
  type TelemetryTrackResult,
} from '@copilot-rebuild/shared';
import { parseJson } from '../db';
import type { CommandContext, CommandRegistry } from '../registry';

export interface FlagsCommandDeps {
  db: DatabaseSync;
}

interface FlagRow {
  key: string;
  value: string | null;
  rollout: number | null;
}

interface EventRow {
  id: number;
  name: string;
  props: string | null;
  created_at: string;
}

function toFlagRecord(row: FlagRow): FeatureFlagRecord {
  return {
    key: row.key,
    value: parseFlagValue(row.value),
    rollout: isValidRollout(row.rollout) ? row.rollout : 100,
  };
}

function toTelemetryEvent(row: EventRow): TelemetryEventRecord {
  return {
    id: Number(row.id),
    name: row.name,
    props: parseJson<TelemetryProps>(row.props, {}),
    createdAt: row.created_at,
  };
}

function publish(ctx: CommandContext, method: string, params: unknown): void {
  if (typeof ctx.broadcast === 'function') ctx.broadcast(method, params);
  else ctx.emit(method, params);
}

function seedFlags(db: DatabaseSync): void {
  const count = db.prepare('SELECT COUNT(*) AS n FROM flags').get() as { n: number };
  if (count.n > 0) return;
  const insert = db.prepare('INSERT OR IGNORE INTO flags (key, value, rollout) VALUES (?, ?, ?)');
  for (const definition of DEFAULT_FEATURE_FLAGS) {
    insert.run(definition.key, JSON.stringify(definition.defaultValue), definition.defaultRollout);
  }
}

function readExperimentOverrides(db: DatabaseSync): Record<string, boolean> {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(EXPERIMENT_OVERRIDES_SETTING_KEY) as
    | { value: string | null }
    | undefined;
  const stored = parseJson<Record<string, unknown>>(row?.value, {});
  const overrides: Record<string, boolean> = {};
  for (const definition of EXPERIMENT_CATALOG) {
    const value = stored[definition.id];
    if (typeof value === 'boolean') overrides[definition.id] = value;
  }
  return overrides;
}

function writeExperimentOverrides(db: DatabaseSync, overrides: Record<string, boolean>): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(EXPERIMENT_OVERRIDES_SETTING_KEY, JSON.stringify(overrides));
}

function listExperimentViews(db: DatabaseSync): ExperimentView[] {
  return resolveExperiments(readExperimentOverrides(db), PUBLIC_ACCESS);
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as FlagsCommandDeps;
  seedFlags(db);

  registry.register<unknown, FlagsListResult>(FEATURE_FLAG_RPC.list, () => {
    const rows = db.prepare('SELECT key, value, rollout FROM flags ORDER BY key ASC').all() as unknown as FlagRow[];
    return { flags: rows.map(toFlagRecord) };
  });

  registry.register<FlagsEvaluateParams, FlagsEvaluateResult>(FEATURE_FLAG_RPC.evaluate, (params) => {
    const userId = typeof params?.userId === 'string' && params.userId.length > 0 ? params.userId : undefined;
    const requestedKeys = Array.isArray(params?.keys)
      ? params.keys.filter((key): key is string => typeof key === 'string' && key.length > 0)
      : null;
    const rows = db.prepare('SELECT key, value, rollout FROM flags ORDER BY key ASC').all() as unknown as FlagRow[];
    const result: FlagsEvaluateResult = {};
    if (requestedKeys) {
      const byKey = new Map(rows.map((row) => [row.key, toFlagRecord(row)]));
      for (const key of requestedKeys) {
        const record = byKey.get(key);
        result[key] = record ? evaluateFlagRecord(record, userId) : false;
      }
      return result;
    }
    for (const row of rows) {
      const record = toFlagRecord(row);
      result[record.key] = evaluateFlagRecord(record, userId);
    }
    return result;
  });

  registry.register<FlagsSetParams, FlagsSetResult>(FEATURE_FLAG_RPC.set, (params, ctx) => {
    const key = typeof params?.key === 'string' ? params.key.trim() : '';
    if (!isValidFlagKey(key)) {
      throw new RpcError('BAD_REQUEST', 'flags.set requires a valid flag key');
    }
    const value = params?.value;
    if (!isFeatureFlagValue(value)) {
      throw new RpcError('BAD_REQUEST', 'flags.set value must be a boolean, number, or string');
    }
    const existing = db.prepare('SELECT key, value, rollout FROM flags WHERE key = ?').get(key) as FlagRow | undefined;
    let rollout: number;
    if (params?.rollout !== undefined) {
      if (!isValidRollout(params.rollout)) {
        throw new RpcError('BAD_REQUEST', 'flags.set rollout must be a number between 0 and 100');
      }
      rollout = Math.round(params.rollout);
    } else {
      rollout = existing && isValidRollout(existing.rollout) ? existing.rollout : 100;
    }
    db.prepare(
      'INSERT INTO flags (key, value, rollout) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, rollout = excluded.rollout',
    ).run(key, JSON.stringify(value), rollout);
    const flag: FeatureFlagRecord = { key, value, rollout };
    publish(ctx, FEATURE_FLAG_EVENT.changed, { flag } satisfies FlagsChangedEvent);
    return { flag };
  });

  registry.register<unknown, ExperimentsListResult>(FEATURE_FLAG_RPC.listExperiments, () => {
    return { experiments: listExperimentViews(db) };
  });

  registry.register<ExperimentsSetOverrideParams, ExperimentsSetOverrideResult>(
    FEATURE_FLAG_RPC.setExperimentOverride,
    (params, ctx) => {
      const id = typeof params?.id === 'string' ? params.id.trim() : '';
      if (!findExperimentDefinition(id)) {
        throw new RpcError('NOT_FOUND', `Unknown experiment: ${id}`);
      }
      const value = params?.value;
      if (value !== null && typeof value !== 'boolean') {
        throw new RpcError('BAD_REQUEST', 'experiments.setOverride value must be true, false, or null');
      }
      const overrides = readExperimentOverrides(db);
      if (value === null) delete overrides[id];
      else overrides[id] = value;
      writeExperimentOverrides(db, overrides);
      const experiment = listExperimentViews(db).find((entry) => entry.id === id);
      if (!experiment) throw new RpcError('NOT_FOUND', `Unknown experiment: ${id}`);
      publish(ctx, FEATURE_FLAG_EVENT.experimentsChanged, { id, value } satisfies ExperimentsChangedEvent);
      return { experiment };
    },
  );

  registry.register<TelemetryTrackParams, TelemetryTrackResult>(FEATURE_FLAG_RPC.trackTelemetry, (params, ctx) => {
    const eventName = typeof params?.event === 'string' ? params.event.trim() : '';
    if (!eventName) throw new RpcError('BAD_REQUEST', 'telemetry.track requires an event name');
    if (eventName.length > TELEMETRY_EVENT_MAX_LENGTH) {
      throw new RpcError('BAD_REQUEST', `telemetry.track event name exceeds ${TELEMETRY_EVENT_MAX_LENGTH} characters`);
    }
    const props = sanitizeTelemetryProps(params?.props);
    const createdAt = new Date().toISOString();
    const inserted = db.prepare('INSERT INTO events (name, props, created_at) VALUES (?, ?, ?)').run(
      eventName,
      JSON.stringify(props),
      createdAt,
    );
    const record: TelemetryEventRecord = {
      id: Number(inserted.lastInsertRowid),
      name: eventName,
      props,
      createdAt,
    };
    publish(ctx, FEATURE_FLAG_EVENT.telemetryRecorded, { event: record } satisfies TelemetryRecordedEvent);
    return { event: record };
  });

  registry.register<TelemetryRecentParams, TelemetryRecentResult>(FEATURE_FLAG_RPC.recentTelemetry, (params) => {
    const limit = normalizeTelemetryLimit(params?.limit);
    const rows = db
      .prepare('SELECT id, name, props, created_at FROM events ORDER BY id DESC LIMIT ?')
      .all(limit) as unknown as EventRow[];
    return { events: rows.map(toTelemetryEvent) };
  });
}
