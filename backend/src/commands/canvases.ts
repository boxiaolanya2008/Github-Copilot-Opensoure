import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { CommandError, type CommandRegistry } from '../registry';
import { listRecords, getRecord, upsertRecord, deleteRecord } from '../db';
import {
  CANVAS_COLLECTION,
  CANVAS_COMMANDS,
  CANVAS_TYPE_DEFINITIONS,
  createCanvasRegistrySnapshot,
  createDefaultCanvasState,
  isBuiltinCanvasId,
  normalizeCanvasState,
  type CanvasCloseResult,
  type CanvasDeleteResult,
  type CanvasGetResult,
  type CanvasInstance,
  type CanvasLifetime,
  type CanvasListResult,
  type CanvasOpenResult,
  type CanvasPresentation,
  type CanvasRegistrySnapshot,
  type CanvasSaveStateResult,
  type CanvasScope,
} from '../../../shared/src/domain/canvases';

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new CommandError(`${field} must be a non-empty string`, { code: 'bad_request' });
  }
  return value;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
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

function readInstance(db: DatabaseSync, instanceId: string): CanvasInstance {
  const instance = getRecord<CanvasInstance>(db, CANVAS_COLLECTION, instanceId);
  if (!instance) throw new CommandError('This canvas is no longer available', { code: 'not_found' });
  return instance;
}

function isActive(instance: CanvasInstance): boolean {
  return !instance.closedAt;
}

export function registerCommands(
  registry: CommandRegistry,
  deps: { db: DatabaseSync; broadcast: (payload: unknown) => void },
): void {
  const { db, broadcast } = deps;

  registry.register(CANVAS_COMMANDS.registry, (params): CanvasRegistrySnapshot => {
    const snapshot = createCanvasRegistrySnapshot();
    const scopeFilter = typeof params.scope === 'string' ? params.scope : undefined;
    const extensionFilter = optionalString(params.extensionId);
    const entries = snapshot.entries.filter((entry) => {
      if (scopeFilter && entry.scope !== scopeFilter) return false;
      if (extensionFilter && entry.extensionId !== extensionFilter) return false;
      if (params.enabledOnly === true && entry.enabled === false) return false;
      return true;
    });
    if (!scopeFilter && !extensionFilter && params.enabledOnly !== true) return snapshot;
    const scopes = snapshot.scopes
      .map((scope) => ({ ...scope, entries: scope.entries.filter((entry) => entries.includes(entry)) }))
      .filter((scope) => scope.entries.length > 0);
    return { entries, scopes };
  });

  registry.register(CANVAS_COMMANDS.list, (params): CanvasListResult => {
    const scope = typeof params.scope === 'string' ? (params.scope as CanvasScope) : undefined;
    const ownerId = optionalString(params.ownerId);
    const sessionId = optionalString(params.sessionId);
    const includeClosed = params.includeClosed === true;
    const instances = listRecords<CanvasInstance>(db, CANVAS_COLLECTION)
      .filter((instance) => (includeClosed ? true : isActive(instance)))
      .filter((instance) => (scope ? instance.scope === scope : true))
      .filter((instance) => (ownerId ? instance.ownerId === ownerId : true))
      .filter((instance) => (sessionId ? instance.sessionId === sessionId : true))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    return { instances };
  });

  registry.register(CANVAS_COMMANDS.get, (params): CanvasGetResult => {
    return { instance: readInstance(db, resolveInstanceId(params)) };
  });

  registry.register(CANVAS_COMMANDS.open, (params): CanvasOpenResult => {
    const canvasId = asString(params.canvasId, 'canvasId');
    if (!isBuiltinCanvasId(canvasId)) {
      throw new CommandError(`Unknown canvas type: ${canvasId}`, { code: 'bad_request' });
    }
    const definition = CANVAS_TYPE_DEFINITIONS.find((entry) => entry.canvasId === canvasId)!;
    const presentation = resolvePresentation(params.presentation);
    const lifetime = resolveLifetime(params.lifetime);
    const ownerId = optionalString(params.ownerId);
    const sessionId = optionalString(params.sessionId);
    const projectId = optionalString(params.projectId);
    const hostId = optionalString(params.hostId);
    const title = optionalString(params.title) ?? definition.displayName;
    const now = new Date().toISOString();
    const rawState = params.state && typeof params.state === 'object' && !Array.isArray(params.state) ? params.state : undefined;
    const state = normalizeCanvasState(canvasId, rawState ?? createDefaultCanvasState(canvasId));

    const instance: CanvasInstance = {
      instanceId: randomUUID(),
      canvasId,
      extensionId: optionalString(params.extensionId) ?? 'builtin',
      scope: 'builtin',
      presentation,
      lifetime,
      title,
      ...(ownerId ? { ownerId } : {}),
      ...(sessionId ? { sessionId } : {}),
      ...(projectId ? { projectId } : {}),
      ...(hostId ? { hostId } : {}),
      ...(params.inWindow === true ? { inWindow: true } : {}),
      status: 'ready',
      generation: 1,
      reloadRevision: 0,
      createdAt: now,
      updatedAt: now,
      state,
    };
    upsertRecord(db, CANVAS_COLLECTION, instance.instanceId, instance);
    broadcast({ type: 'canvas_opened', instance });
    return { instance, created: true };
  });

  registry.register(CANVAS_COMMANDS.update, (params): CanvasGetResult => {
    const instanceId = resolveInstanceId(params);
    const instance = readInstance(db, instanceId);
    const now = new Date().toISOString();
    const next: CanvasInstance = { ...instance, updatedAt: now };
    if (params.title !== undefined) {
      if (typeof params.title !== 'string' || !params.title.trim()) {
        throw new CommandError('title must be a non-empty string', { code: 'bad_request' });
      }
      next.title = params.title.trim().slice(0, 200);
    }
    if (params.state !== undefined) {
      if (params.state === null) delete next.state;
      else if (typeof params.state === 'object' && !Array.isArray(params.state)) {
        next.state = normalizeCanvasState(instance.canvasId, params.state);
      } else {
        throw new CommandError('state must be an object or null', { code: 'bad_request' });
      }
    }
    upsertRecord(db, CANVAS_COLLECTION, instanceId, next);
    broadcast({ type: 'canvas_updated', instance: next });
    return { instance: next };
  });

  registry.register(CANVAS_COMMANDS.saveState, (params): CanvasSaveStateResult => {
    const instanceId = resolveInstanceId(params);
    const instance = readInstance(db, instanceId);
    const rawState = params.state;
    let state: Record<string, unknown> | null;
    if (rawState === null || rawState === undefined) {
      state = null;
    } else if (typeof rawState === 'object' && !Array.isArray(rawState)) {
      state = normalizeCanvasState(instance.canvasId, rawState);
    } else {
      throw new CommandError('state must be an object or null', { code: 'bad_request' });
    }
    const savedAt = new Date().toISOString();
    const next: CanvasInstance = { ...instance, updatedAt: savedAt };
    if (state === null) delete next.state;
    else next.state = state;
    upsertRecord(db, CANVAS_COLLECTION, instanceId, next);
    broadcast({ type: 'canvas_state_saved', instance_id: instanceId, state });
    return { instanceId, savedAt };
  });

  registry.register(CANVAS_COMMANDS.close, (params): CanvasCloseResult => {
    const instanceId = resolveInstanceId(params);
    const instance = readInstance(db, instanceId);
    const now = new Date().toISOString();
    const closed: CanvasInstance = { ...instance, status: 'closing', closedAt: now, updatedAt: now };
    upsertRecord(db, CANVAS_COLLECTION, instanceId, closed);
    broadcast({ type: 'canvas_closed', instance_id: instanceId, instance: closed });
    return { instanceId, closed: true };
  });

  registry.register(CANVAS_COMMANDS.delete, (params): CanvasDeleteResult => {
    const instanceId = resolveInstanceId(params);
    readInstance(db, instanceId);
    deleteRecord(db, CANVAS_COLLECTION, instanceId);
    broadcast({ type: 'canvas_deleted', instance_id: instanceId });
    return { instanceId, deleted: true };
  });
}
