import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { deleteRecord, listRecords, upsertRecord } from '../db';
import type { CommandRegistry } from '../registry';
import {
  FLAG_COMMANDS,
  FLAG_SCOPES,
  LOCAL_FEATURE_FLAGS,
  SEED_EXPERIMENTS,
  TELEMETRY_COMMANDS,
  evaluateExperiments,
  type EvaluateFlagsParams,
  type EvaluateFlagsResult,
  type ExperimentAudience,
  type ExperimentPlatform,
  type FeatureFlagRecord,
  type FlagOverrideScope,
  type FlagsListResult,
  type FlagsSetResult,
  type TelemetryEvent,
  type TelemetryRecentResult,
  type TelemetryTrackResult,
} from '../../../shared/src/domain/flags';

const FLAGS_COLLECTION = 'flags';
const EVENTS_COLLECTION = 'events';
const MAX_EVENTS = 500;
const DEFAULT_EVENT_LIMIT = 100;
const VALID_AUDIENCES: ReadonlySet<string> = new Set(['all_users', 'staff', 'github_staff', 'microsoft_staff', 'dev']);
const VALID_PLATFORMS: ReadonlySet<string> = new Set(['macos', 'windows', 'linux']);

interface StoredFlagOverride {
  id: string;
  kind: 'experiment' | 'feature';
  value: boolean;
  updatedAt: string;
}

interface CommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function experimentKey(id: string): string {
  return `experiment:${id}`;
}

function featureKey(id: string): string {
  return `feature:${id}`;
}

function currentPlatform(): ExperimentPlatform {
  if (process.platform === 'darwin') return 'macos';
  if (process.platform === 'win32') return 'windows';
  return 'linux';
}

function parseAccessLevel(value: unknown): ExperimentAudience {
  if (typeof value === 'string') {
    if (value === 'current') return 'dev';
    if (value === 'staff_gh') return 'github_staff';
    if (value === 'staff_msft') return 'microsoft_staff';
    if (VALID_AUDIENCES.has(value)) return value as ExperimentAudience;
  }
  return 'dev';
}

function parsePlatform(value: unknown): ExperimentPlatform | null {
  if (value === null || value === undefined) return currentPlatform();
  if (typeof value === 'string') {
    if (VALID_PLATFORMS.has(value)) return value as ExperimentPlatform;
    if (value === 'current') return currentPlatform();
  }
  return null;
}

function readOverrides(db: DatabaseSync): { experiments: Record<string, boolean>; features: Record<string, boolean> } {
  const experiments: Record<string, boolean> = {};
  const features: Record<string, boolean> = {};
  const records = listRecords<Partial<StoredFlagOverride>>(db, FLAGS_COLLECTION);
  for (const record of records) {
    if (!record || typeof record.id !== 'string' || typeof record.value !== 'boolean') continue;
    if (record.kind === 'experiment') experiments[record.id] = record.value;
    else if (record.kind === 'feature') features[record.id] = record.value;
  }
  return { experiments, features };
}

function createFlagsService(deps: CommandDeps) {
  const { db } = deps;
  const backendInstanceId = `backend-${randomUUID()}`;
  const temporaryOverrides = new Map<string, boolean>();
  let revision = 1;

  function evaluate(params: EvaluateFlagsParams = {}): EvaluateFlagsResult {
    const { experiments } = readOverrides(db);
    const accessLevel = params.accessLevel ?? 'dev';
    return evaluateExperiments(SEED_EXPERIMENTS, {
      accessLevel,
      platform: params.platform ?? currentPlatform(),
      overrides: experiments,
      temporaryOverrides: Object.fromEntries(temporaryOverrides),
      includeInspector: params.includeInspector === true,
      backendInstanceId,
      revision,
      accountId: params.accountId ?? 'octocat',
    });
  }

  function listFlags(params: Record<string, unknown>): FlagsListResult {
    const accessLevel = parseAccessLevel(params.accessLevel);
    const platform = parsePlatform(params.platform);
    const result = evaluate({ accessLevel, platform });
    const { features } = readOverrides(db);
    const flags: FeatureFlagRecord[] = LOCAL_FEATURE_FLAGS.map((id) => ({
      id,
      value: features[id] ?? result.snapshot.experiments.find((item) => item.id === id)?.enabled ?? false,
    }));
    return {
      accessLevel,
      platform,
      experiments: result.snapshot.experiments,
      enabledExperimentIds: result.snapshot.enabledExperimentIds,
      flags,
      version: result.snapshot.version ?? { backendInstanceId, revision },
    };
  }

  function setFlag(params: Record<string, unknown>): FlagsSetResult {
    const clearTemporary = params.clearTemporary === true;
    if (clearTemporary) {
      temporaryOverrides.clear();
      revision += 1;
      const result = evaluate({
        accessLevel: parseAccessLevel(params.accessLevel),
        platform: parsePlatform(params.platform),
        includeInspector: true,
      });
      return { saved: false, id: '', value: null, snapshot: result.snapshot, inspector: result.inspector };
    }

    const id = params.id;
    if (typeof id !== 'string' || id.length === 0) throw commandError('id must be a non-empty string', 'invalid_params');
    const rawValue = params.value;
    if (rawValue !== null && typeof rawValue !== 'boolean') throw commandError('value must be a boolean or null', 'invalid_params');

    const scope = (params.scope as FlagOverrideScope | undefined) ?? inferScope(id);
    const updatedAt = new Date().toISOString();
    let saved = false;

    if (scope === FLAG_SCOPES.temporary) {
      if (!SEED_EXPERIMENTS.some((experiment) => experiment.id === id)) {
        throw commandError(`Unknown experiment: ${id}`, 'not_found');
      }
      if (rawValue === null) temporaryOverrides.delete(id);
      else temporaryOverrides.set(id, rawValue);
    } else if (scope === FLAG_SCOPES.feature) {
      if (!LOCAL_FEATURE_FLAGS.includes(id) && !SEED_EXPERIMENTS.some((experiment) => experiment.id === id)) {
        throw commandError(`Unknown flag: ${id}`, 'not_found');
      }
      if (rawValue === null) saved = deleteRecord(db, FLAGS_COLLECTION, featureKey(id));
      else {
        upsertRecord<StoredFlagOverride>(db, FLAGS_COLLECTION, featureKey(id), { id, kind: 'feature', value: rawValue, updatedAt });
        saved = true;
      }
    } else {
      const definition = SEED_EXPERIMENTS.find((experiment) => experiment.id === id);
      if (!definition) throw commandError(`Unknown experiment: ${id}`, 'not_found');
      if (definition.forceDisabledRemotely) throw commandError(`${id} is forced off by remote configuration.`, 'flags_forced_off');
      if (definition.disabledByPolicy) throw commandError(`${id} is disabled by a Copilot policy.`, 'flags_policy_disabled');
      if (rawValue === null) saved = deleteRecord(db, FLAGS_COLLECTION, experimentKey(id));
      else {
        upsertRecord<StoredFlagOverride>(db, FLAGS_COLLECTION, experimentKey(id), {
          id,
          kind: 'experiment',
          value: rawValue,
          updatedAt,
        });
        saved = true;
      }
    }

    revision += 1;
    const result = evaluate({
      accessLevel: parseAccessLevel(params.accessLevel),
      platform: parsePlatform(params.platform),
      includeInspector: true,
    });
    return {
      saved,
      id,
      value: rawValue,
      snapshot: result.snapshot,
      inspector: result.inspector,
    };
  }

  function inferScope(id: string): FlagOverrideScope {
    if (SEED_EXPERIMENTS.some((experiment) => experiment.id === id)) return FLAG_SCOPES.experiment;
    if (LOCAL_FEATURE_FLAGS.includes(id)) return FLAG_SCOPES.feature;
    return FLAG_SCOPES.experiment;
  }

  return { evaluate, listFlags, setFlag };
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

  registry.register(FLAG_COMMANDS.evaluate, (params) => {
    const includeInspector = params.includeInspector === true;
    const result = service.evaluate({
      accessLevel: parseAccessLevel(params.accessLevel ?? params.role),
      platform: parsePlatform(params.platform),
      includeInspector,
    });
    return includeInspector ? result : { snapshot: result.snapshot };
  });

  registry.register(FLAG_COMMANDS.list, (params) => service.listFlags(params));

  registry.register(FLAG_COMMANDS.set, (params) => service.setFlag(params));

  registry.register(TELEMETRY_COMMANDS.track, (params): TelemetryTrackResult => {
    const name = params.name;
    if (typeof name !== 'string' || name.length === 0) throw commandError('name must be a non-empty string', 'invalid_params');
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
