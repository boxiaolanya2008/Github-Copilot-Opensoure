import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  CANVAS_CHANGED_EVENT,
  CANVAS_RPC,
  CANVAS_TYPE_CATALOG,
  RpcError,
  createDefaultCanvasState,
  describeCanvasKind,
  isKnownCanvasKind,
  normalizeCanvasKind,
  normalizeCanvasState,
  type CanvasChangedEvent,
  type CanvasRecord,
  type CloseCanvasParams,
  type CloseCanvasResult,
  type GetCanvasParams,
  type ListCanvasesParams,
  type OpenCanvasParams,
  type SaveCanvasStateParams,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';
import { parseJson } from '../db';

export interface CanvasCommandDeps {
  db: DatabaseSync;
}

interface CanvasRow {
  id: string;
  space_id: string | null;
  kind: string;
  title: string;
  state: string | null;
}

function rowToRecord(row: CanvasRow): CanvasRecord {
  return {
    id: row.id,
    spaceId: row.space_id ?? null,
    kind: row.kind,
    title: row.title,
    state: normalizeCanvasState(parseJson(row.state, {})),
  };
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', `${field} must be a non-empty string`);
  }
  return value;
}

function optionalSpaceId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new RpcError('BAD_REQUEST', 'spaceId must be a string');
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as CanvasCommandDeps;

  const selectById = db.prepare('SELECT id, space_id, kind, title, state FROM canvases WHERE id = ?');
  const selectAll = db.prepare('SELECT id, space_id, kind, title, state FROM canvases ORDER BY rowid ASC');
  const selectBySpace = db.prepare('SELECT id, space_id, kind, title, state FROM canvases WHERE space_id = ? ORDER BY rowid ASC');
  const insertCanvas = db.prepare('INSERT INTO canvases (id, space_id, kind, title, state) VALUES (?, ?, ?, ?, ?)');
  const updateState = db.prepare('UPDATE canvases SET state = ? WHERE id = ?');
  const deleteCanvas = db.prepare('DELETE FROM canvases WHERE id = ?');

  function findCanvas(id: string): CanvasRecord {
    const row = selectById.get(id) as CanvasRow | undefined;
    if (!row) throw new RpcError('NOT_FOUND', `Canvas not found: ${id}`);
    return rowToRecord(row);
  }

  registry.register(CANVAS_RPC.list, (raw: ListCanvasesParams | undefined) => {
    const spaceId = optionalSpaceId(raw?.spaceId);
    const rows = (spaceId ? selectBySpace.all(spaceId) : selectAll.all()) as unknown as CanvasRow[];
    return rows.map(rowToRecord);
  });

  registry.register(CANVAS_RPC.registry, () => CANVAS_TYPE_CATALOG.map((descriptor) => ({ ...descriptor })));

  registry.register(CANVAS_RPC.get, (raw: GetCanvasParams) => {
    const id = requireString(raw?.id, 'id');
    return findCanvas(id);
  });

  registry.register(CANVAS_RPC.open, (raw: OpenCanvasParams, ctx) => {
    const rawKind = requireString(raw?.kind, 'kind');
    const kind = normalizeCanvasKind(rawKind);
    if (!isKnownCanvasKind(kind)) {
      throw new RpcError('BAD_REQUEST', `Unknown canvas kind: ${rawKind}`);
    }
    const spaceId = optionalSpaceId(raw?.spaceId);
    const descriptor = describeCanvasKind(kind);
    const title =
      typeof raw?.title === 'string' && raw.title.trim().length > 0
        ? raw.title.trim()
        : descriptor.defaultTitle ?? descriptor.title;
    const rawState = raw?.state === undefined ? createDefaultCanvasState(kind) : normalizeCanvasState(raw.state);
    const state = raw?.state === undefined ? rawState : { ...createDefaultCanvasState(kind), ...rawState };
    const id = `canvas-${randomUUID()}`;
    insertCanvas.run(id, spaceId, kind, title, JSON.stringify(state));
    const canvas: CanvasRecord = { id, spaceId, kind, title, state };
    const event: CanvasChangedEvent = { action: 'opened', canvasId: id, canvas };
    ctx.broadcast(CANVAS_CHANGED_EVENT, event);
    return canvas;
  });

  registry.register(CANVAS_RPC.close, (raw: CloseCanvasParams, ctx): CloseCanvasResult => {
    const id = requireString(raw?.id, 'id');
    findCanvas(id);
    deleteCanvas.run(id);
    const event: CanvasChangedEvent = { action: 'closed', canvasId: id };
    ctx.broadcast(CANVAS_CHANGED_EVENT, event);
    return { id, closed: true };
  });

  registry.register(CANVAS_RPC.saveState, (raw: SaveCanvasStateParams, ctx) => {
    const id = requireString(raw?.id, 'id');
    if (raw?.state === null || typeof raw?.state !== 'object' || Array.isArray(raw?.state)) {
      throw new RpcError('BAD_REQUEST', 'state must be an object');
    }
    findCanvas(id);
    const state = normalizeCanvasState(raw.state);
    updateState.run(JSON.stringify(state), id);
    const canvas = findCanvas(id);
    const event: CanvasChangedEvent = { action: 'updated', canvasId: id, canvas };
    ctx.broadcast(CANVAS_CHANGED_EVENT, event);
    return canvas;
  });
}
