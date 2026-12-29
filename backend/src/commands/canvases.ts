import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { CommandError, type CommandRegistry } from '../registry';
import { listRecords, getRecord, upsertRecord, deleteRecord } from '../db';
import {
  CANVAS_COMMANDS,
  BUILTIN_CANVAS_IDS,
  BUILTIN_CANVAS_LABELS,
  BUILTIN_CANVAS_ARTWORK,
  isBuiltinCanvasId,
  type CanvasInstance,
  type CanvasOpenResult,
  type CanvasRegistryEntry,
  type CanvasRegistryScope,
  type CanvasRegistrySnapshot,
  type CanvasStateRecord,
  type CanvasScope,
  type CanvasPresentation,
  type CanvasLifetime,
  type CanvasListResult,
  type CanvasCloseResult,
  type CanvasSaveStateResult,
} from '../../../shared/src/domain/canvases';

const INSTANCE_COLLECTION = 'canvas_instances';
const STATE_COLLECTION = 'canvas_states';
const REGISTRY_COLLECTION = 'canvas_registry';

const BUILTIN_REGISTRY_ENTRIES: CanvasRegistryEntry[] = BUILTIN_CANVAS_IDS.map((canvasId) => ({
  extensionId: 'builtin',
  canvasId,
  displayName: BUILTIN_CANVAS_LABELS[canvasId],
  description: `${BUILTIN_CANVAS_LABELS[canvasId]} canvas`,
  scope: 'builtin',
  icon: BUILTIN_CANVAS_ARTWORK[canvasId].icon,
  enabled: true,
  builtin: true,
}));

const SAMPLE_EXTENSION_REGISTRY_ENTRIES: CanvasRegistryEntry[] = [
  {
    extensionId: 'plugin:word-agent:word-canvas',
    canvasId: 'word-canvas',
    displayName: 'Word document',
    description: 'Edit Word documents in a hosted canvas.',
    scope: 'extension',
    icon: '/canvas-icons/word.svg',
    pluginId: 'word-agent',
    enabled: true,
  },
  {
    extensionId: 'plugin:excel-agent:excel-canvas',
    canvasId: 'excel-canvas',
    displayName: 'Excel workbook',
    description: 'Edit Excel workbooks in a hosted canvas.',
    scope: 'extension',
    icon: '/canvas-icons/excel.svg',
    pluginId: 'excel-agent',
    enabled: true,
  },
  {
    extensionId: 'plugin:powerpoint-agent:powerpoint-canvas',
    canvasId: 'powerpoint-canvas',
    displayName: 'PowerPoint presentation',
    description: 'Edit PowerPoint presentations in a hosted canvas.',
    scope: 'extension',
    icon: '/canvas-icons/powerpoint.svg',
    pluginId: 'powerpoint-agent',
    enabled: true,
  },
];

const SEED_REGISTRY_ENTRIES: CanvasRegistryEntry[] = [...BUILTIN_REGISTRY_ENTRIES, ...SAMPLE_EXTENSION_REGISTRY_ENTRIES];

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new CommandError(`${field} must be a non-empty string`, { code: 'bad_request' });
  }
  return value;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function isAllowedCanvasUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function ensureRegistrySeeded(db: DatabaseSync): void {
  const existingIds = new Set(listRecords<CanvasRegistryEntry>(db, REGISTRY_COLLECTION).map((entry) => registryId(entry)));
  for (const entry of SEED_REGISTRY_ENTRIES) {
    if (!existingIds.has(registryId(entry))) {
      upsertRecord(db, REGISTRY_COLLECTION, registryId(entry), entry);
    }
  }
}

function registryId(entry: Pick<CanvasRegistryEntry, 'extensionId' | 'canvasId'>): string {
  return `${entry.extensionId}:${entry.canvasId}`;
}

function readRegistry(db: DatabaseSync): CanvasRegistryEntry[] {
  ensureRegistrySeeded(db);
  return listRecords<CanvasRegistryEntry>(db, REGISTRY_COLLECTION);
}

function readAllInstances(db: DatabaseSync): CanvasInstance[] {
  return listRecords<CanvasInstance>(db, INSTANCE_COLLECTION);
}

function isActive(instance: CanvasInstance): boolean {
  return !instance.closedAt;
}

function applySavedState(db: DatabaseSync, instance: CanvasInstance): CanvasInstance {
  const saved = getRecord<CanvasStateRecord>(db, STATE_COLLECTION, instance.instanceId);
  if (!saved) return instance;
  return { ...instance, state: saved.state ?? undefined };
}

function resolveScope(params: Record<string, unknown>, canvasId: string, extensionId: string): CanvasScope {
  const requested = params.scope;
  if (requested === 'app' || requested === 'extension' || requested === 'builtin') return requested;
  if (isBuiltinCanvasId(canvasId) && (extensionId === 'builtin' || extensionId === '')) return 'builtin';
  return 'app';
}

function resolvePresentation(value: unknown): CanvasPresentation {
  if (value === 'route' || value === 'window' || value === 'embedded' || value === 'dialog') return value;
  return 'route';
}

function resolveLifetime(value: unknown): CanvasLifetime {
  return value === 'transient' ? 'transient' : 'persistent';
}

function resolveInstanceId(params: Record<string, unknown>): string {
  if (typeof params.instanceId === 'string' && params.instanceId.length > 0) return params.instanceId;
  if (typeof params.instance_id === 'string' && params.instance_id.length > 0) return params.instance_id;
  throw new CommandError('instanceId must be a non-empty string', { code: 'bad_request' });
}

function buildRegistrySnapshot(entries: CanvasRegistryEntry[], params: Record<string, unknown>): CanvasRegistrySnapshot {
  const scopeFilter = typeof params.scope === 'string' ? params.scope : undefined;
  const extensionFilter = optionalString(params.extensionId);
  const filtered = entries.filter((entry) => {
    if (scopeFilter && entry.scope !== scopeFilter) return false;
    if (extensionFilter && entry.extensionId !== extensionFilter) return false;
    if (params.enabledOnly === true && entry.enabled === false) return false;
    return true;
  });
  const scopes = new Map<string, CanvasRegistryScope>();
  for (const entry of filtered) {
    const group = scopes.get(entry.extensionId) ?? {
      extensionId: entry.extensionId,
      displayName: entry.extensionId === 'builtin' ? 'Builtin' : entry.displayName,
      entries: [],
    };
    group.entries.push(entry);
    scopes.set(entry.extensionId, group);
  }
  return { entries: filtered, scopes: [...scopes.values()] };
}

export function registerCommands(
  registry: CommandRegistry,
  deps: { db: DatabaseSync; broadcast: (payload: unknown) => void },
): void {
  const { db, broadcast } = deps;

  registry.register(CANVAS_COMMANDS.registry, (params) => {
    return buildRegistrySnapshot(readRegistry(db), params);
  });

  registry.register(CANVAS_COMMANDS.list, (params) => {
    const scope = typeof params.scope === 'string' ? (params.scope as CanvasScope) : undefined;
    const ownerId = optionalString(params.ownerId);
    const sessionId = optionalString(params.sessionId);
    const includeClosed = params.includeClosed === true;
    const instances = readAllInstances(db)
      .filter((instance) => (includeClosed ? true : isActive(instance)))
      .filter((instance) => (scope ? instance.scope === scope : true))
      .filter((instance) => (ownerId ? instance.ownerId === ownerId : true))
      .filter((instance) => (sessionId ? instance.sessionId === sessionId : true))
      .map((instance) => applySavedState(db, instance))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    const result: CanvasListResult = { instances };
    return result;
  });

  registry.register(CANVAS_COMMANDS.open, (params) => {
    const canvasId = asString(params.canvasId, 'canvasId');
    const extensionId = optionalString(params.extensionId) ?? (isBuiltinCanvasId(canvasId) ? 'builtin' : 'app:canvas');
    const scope = resolveScope(params, canvasId, extensionId);
    const presentation = resolvePresentation(params.presentation);
    const lifetime = resolveLifetime(params.lifetime);
    const ownerId = optionalString(params.ownerId);
    const sessionId = optionalString(params.sessionId);
    const projectId = optionalString(params.projectId);
    const hostId = optionalString(params.hostId);
    const registryEntry = readRegistry(db).find((entry) => entry.extensionId === extensionId && entry.canvasId === canvasId);
    const requestedUrl = optionalString(params.url) ?? registryEntry?.url;
    const url = requestedUrl && isAllowedCanvasUrl(requestedUrl) ? requestedUrl : undefined;
    const title = optionalString(params.title) ?? registryEntry?.displayName ?? BUILTIN_CANVAS_LABELS[canvasId as keyof typeof BUILTIN_CANVAS_LABELS] ?? canvasId;

    const existing = readAllInstances(db).find(
      (instance) =>
        isActive(instance) &&
        instance.canvasId === canvasId &&
        instance.extensionId === extensionId &&
        instance.ownerId === ownerId &&
        instance.sessionId === sessionId &&
        instance.presentation === presentation,
    );
    if (existing) {
      const result: CanvasOpenResult = { instance: applySavedState(db, existing), created: false };
      return result;
    }

    const now = new Date().toISOString();
    const initialState = params.state && typeof params.state === 'object' && !Array.isArray(params.state)
      ? (params.state as Record<string, unknown>)
      : undefined;
    const instance: CanvasInstance = {
      instanceId: randomUUID(),
      canvasId,
      extensionId,
      scope,
      presentation,
      lifetime,
      title,
      ...(url ? { url } : {}),
      ...(ownerId ? { ownerId } : {}),
      ...(sessionId ? { sessionId } : {}),
      ...(projectId ? { projectId } : {}),
      ...(hostId ? { hostId } : {}),
      ...(params.inWindow === true ? { inWindow: true } : {}),
      status: 'opening',
      generation: 1,
      reloadRevision: 0,
      createdAt: now,
      updatedAt: now,
      ...(initialState ? { state: initialState } : {}),
    };
    upsertRecord(db, INSTANCE_COLLECTION, instance.instanceId, instance);
    if (initialState) {
      const stateRecord: CanvasStateRecord = { instanceId: instance.instanceId, canvasId, state: initialState, savedAt: now };
      upsertRecord(db, STATE_COLLECTION, instance.instanceId, stateRecord);
    }
    broadcast({ type: 'canvas_opened', instance });
    const result: CanvasOpenResult = { instance, created: true };
    return result;
  });

  registry.register(CANVAS_COMMANDS.close, (params) => {
    const instanceId = resolveInstanceId(params);
    const instance = getRecord<CanvasInstance>(db, INSTANCE_COLLECTION, instanceId);
    if (!instance) {
      throw new CommandError('This canvas is no longer available', { code: 'not_found' });
    }
    const saved = getRecord<CanvasStateRecord>(db, STATE_COLLECTION, instanceId);
    const now = new Date().toISOString();
    const closed: CanvasInstance = {
      ...applySavedState(db, instance),
      status: 'closing',
      closedAt: now,
      updatedAt: now,
    };
    upsertRecord(db, INSTANCE_COLLECTION, instanceId, closed);
    if (params.discardState === true && saved) deleteRecord(db, STATE_COLLECTION, instanceId);
    broadcast({ type: 'canvas_closed', instance_id: instanceId, instance: closed });
    const result: CanvasCloseResult = { instanceId, closed: true };
    return result;
  });

  registry.register(CANVAS_COMMANDS.saveState, (params) => {
    const instanceId = resolveInstanceId(params);
    const instance = getRecord<CanvasInstance>(db, INSTANCE_COLLECTION, instanceId);
    if (!instance) {
      throw new CommandError('This canvas is no longer available', { code: 'not_found' });
    }
    const rawState = params.state;
    let state: Record<string, unknown> | null;
    if (rawState === null || rawState === undefined) {
      state = null;
    } else if (typeof rawState === 'object' && !Array.isArray(rawState)) {
      state = rawState as Record<string, unknown>;
    } else {
      throw new CommandError('state must be an object or null', { code: 'bad_request' });
    }
    const savedAt = new Date().toISOString();
    const record: CanvasStateRecord = { instanceId, canvasId: instance.canvasId, state, savedAt };
    upsertRecord(db, STATE_COLLECTION, instanceId, record);
    upsertRecord(db, INSTANCE_COLLECTION, instanceId, { ...instance, state: state ?? undefined, updatedAt: savedAt });
    broadcast({ type: 'canvas_state_saved', instance_id: instanceId, state });
    const result: CanvasSaveStateResult = { instanceId, savedAt };
    return result;
  });
}
