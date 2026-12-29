import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  RpcError,
  DEFAULT_SPACE_COLUMNS,
  SPACE_EVENT_NAMES,
  SPACE_RPC,
  SPACE_WIDGET_CATALOG,
  createSpaceWidget,
  normalizeSpaceColumns,
  normalizeSpaceDescription,
  normalizeSpaceLayout,
  normalizeSpaceName,
  normalizeSpaceWidgets,
  type Space,
  type SpacePatch,
  type SpaceWidget,
  type SpacesCreateParams,
  type SpacesCreateResult,
  type SpacesDeleteParams,
  type SpacesDeleteResult,
  type SpacesDeletedEvent,
  type SpacesGetParams,
  type SpacesGetResult,
  type SpacesListParams,
  type SpacesListResult,
  type SpacesSaveParams,
  type SpacesSaveResult,
  type SpacesUpdateParams,
  type SpacesUpdateResult,
  type SpacesUpdatedEvent,
  type SpaceWidgetCatalogEntry,
} from '@copilot-rebuild/shared';
import type { CommandContext, CommandRegistry } from '../registry';
import { parseJson } from '../db';

export interface SpacesCommandDeps {
  db: DatabaseSync;
}

interface SpaceRow {
  id: string;
  name: string | null;
  layout: string | null;
  widgets: string | null;
}

interface StoredSpaceLayout {
  columns: number;
  description: string;
  createdAt: string;
  updatedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readStoredLayout(raw: unknown): Partial<StoredSpaceLayout> {
  const record = isRecord(raw) ? raw : {};
  return {
    columns: Number(record.columns),
    description: typeof record.description === 'string' ? record.description : '',
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : '',
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
  };
}

function toSpace(row: SpaceRow): Space {
  const stored = readStoredLayout(parseJson(row.layout, {}));
  const layout = normalizeSpaceLayout({ columns: stored.columns });
  const updatedAt = stored.updatedAt || new Date(0).toISOString();
  const createdAt = stored.createdAt || updatedAt;
  return {
    id: row.id,
    name: normalizeSpaceName(row.name),
    description: normalizeSpaceDescription(stored.description),
    layout,
    widgets: normalizeSpaceWidgets(parseJson(row.widgets, []), layout.columns),
    createdAt,
    updatedAt,
  };
}

function serializeLayout(columns: number, description: string, createdAt: string, updatedAt: string): string {
  const stored: StoredSpaceLayout = { columns, description, createdAt, updatedAt };
  return JSON.stringify(stored);
}

function buildDemoWidgets(): SpaceWidget[] {
  const now = new Date().toISOString();
  const notes = createSpaceWidget('notes', 0, 0);
  notes.config = { text: 'Welcome to your space.\n\nPin notes, track todos and keep nearby repositories in view.' };

  const todo = createSpaceWidget('todo', 1, 0);
  todo.config = {
    items: [
      { id: 'todo-1', text: 'Add a repository shortcut', done: false },
      { id: 'todo-2', text: 'Review open pull requests', done: false },
      { id: 'todo-3', text: 'Set up the space', done: true },
    ],
  };

  const clock = createSpaceWidget('clock', 0, 1);
  const activity = createSpaceWidget('activity', 1, 1);
  activity.config = {
    items: [
      { id: 'act-1', title: 'Space created', detail: 'Starter widgets added automatically', at: now },
    ],
  };

  const shortcuts = createSpaceWidget('shortcuts', 0, 2);
  shortcuts.config = {
    links: [{ id: 'link-1', label: 'GitHub', url: 'https://github.com' }],
  };

  return normalizeSpaceWidgets([notes, todo, clock, activity, shortcuts], DEFAULT_SPACE_COLUMNS);
}

function publish(ctx: CommandContext, method: string, params: unknown): void {
  if (typeof ctx.broadcast === 'function') ctx.broadcast(method, params);
  else ctx.emit(method, params);
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as SpacesCommandDeps;

  function findRow(id: string): SpaceRow | undefined {
    return db.prepare('SELECT id, name, layout, widgets FROM spaces WHERE id = ?').get(id) as SpaceRow | undefined;
  }

  function requireRow(id: string): SpaceRow {
    const row = findRow(id);
    if (!row) throw new RpcError('NOT_FOUND', `Space not found: ${id}`);
    return row;
  }

  function persist(space: Space): Space {
    db.prepare('UPDATE spaces SET name = ?, layout = ?, widgets = ? WHERE id = ?').run(
      space.name,
      serializeLayout(space.layout.columns, space.description, space.createdAt, space.updatedAt),
      JSON.stringify(space.widgets),
      space.id,
    );
    return space;
  }

  function ensureDemoSpace(): void {
    const count = db.prepare('SELECT COUNT(*) AS total FROM spaces').get() as { total: number } | undefined;
    if (Number(count?.total ?? 0) > 0) return;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO spaces (id, name, layout, widgets) VALUES (?, ?, ?, ?)').run(
      `spc-${randomUUID().slice(0, 12)}`,
      'My space',
      serializeLayout(DEFAULT_SPACE_COLUMNS, 'Starter space with a few widgets to rearrange.', now, now),
      JSON.stringify(buildDemoWidgets()),
    );
  }

  ensureDemoSpace();

  registry.register<SpacesListParams, SpacesListResult>(SPACE_RPC.list, (params) => {
    const rows = db.prepare('SELECT id, name, layout, widgets FROM spaces ORDER BY rowid ASC').all() as unknown as SpaceRow[];
    const query = params?.query?.trim().toLowerCase() ?? '';
    const spaces = rows
      .map(toSpace)
      .filter((space) => {
        if (!query) return true;
        return space.name.toLowerCase().includes(query) || space.description.toLowerCase().includes(query);
      });
    return { spaces };
  });

  registry.register<SpacesGetParams, SpacesGetResult>(SPACE_RPC.get, (params) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'spaces.get requires an id');
    return { space: toSpace(requireRow(id)) };
  });

  registry.register<SpacesCreateParams, SpacesCreateResult>(SPACE_RPC.create, (params, ctx) => {
    const rawName = typeof params?.name === 'string' ? params.name.trim() : '';
    if (!rawName) throw new RpcError('BAD_REQUEST', 'spaces.create requires a name');
    const now = new Date().toISOString();
    const id = `spc-${randomUUID().slice(0, 12)}`;
    const description = normalizeSpaceDescription(params?.description);
    const layout = normalizeSpaceLayout({ columns: DEFAULT_SPACE_COLUMNS });
    db.prepare('INSERT INTO spaces (id, name, layout, widgets) VALUES (?, ?, ?, ?)').run(
      id,
      normalizeSpaceName(rawName),
      serializeLayout(layout.columns, description, now, now),
      JSON.stringify([]),
    );
    const space: Space = {
      id,
      name: normalizeSpaceName(rawName),
      description,
      layout,
      widgets: [],
      createdAt: now,
      updatedAt: now,
    };
    publish(ctx, SPACE_EVENT_NAMES.updated, { space } satisfies SpacesUpdatedEvent);
    return { space };
  });

  registry.register<SpacesUpdateParams, SpacesUpdateResult>(SPACE_RPC.update, (params, ctx) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'spaces.update requires an id');
    const current = toSpace(requireRow(id));
    const patch: SpacePatch = params?.patch ?? {};
    let nextName = current.name;
    if (patch.name !== undefined) {
      const rawName = typeof patch.name === 'string' ? patch.name.trim() : '';
      if (!rawName) throw new RpcError('BAD_REQUEST', 'Space name cannot be empty');
      nextName = normalizeSpaceName(rawName);
    }
    const nextDescription =
      patch.description !== undefined ? normalizeSpaceDescription(patch.description) : current.description;
    const nextColumns =
      patch.layout?.columns !== undefined ? normalizeSpaceColumns(patch.layout.columns) : current.layout.columns;
    const next: Space = {
      ...current,
      name: nextName,
      description: nextDescription,
      layout: { columns: nextColumns },
      widgets: normalizeSpaceWidgets(current.widgets, nextColumns),
      updatedAt: new Date().toISOString(),
    };
    persist(next);
    publish(ctx, SPACE_EVENT_NAMES.updated, { space: next } satisfies SpacesUpdatedEvent);
    return { space: next };
  });

  registry.register<SpacesDeleteParams, SpacesDeleteResult>(SPACE_RPC.delete, (params, ctx) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'spaces.delete requires an id');
    requireRow(id);
    db.prepare('DELETE FROM spaces WHERE id = ?').run(id);
    publish(ctx, SPACE_EVENT_NAMES.deleted, { id } satisfies SpacesDeletedEvent);
    return { id, deleted: true };
  });

  registry.register<SpacesSaveParams, SpacesSaveResult>(SPACE_RPC.save, (params, ctx) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'spaces.save requires an id');
    const current = toSpace(requireRow(id));
    const nextColumns =
      params?.layout?.columns !== undefined ? normalizeSpaceColumns(params.layout.columns) : current.layout.columns;
    const nextWidgets = params?.widgets !== undefined ? params.widgets : current.widgets;
    const next: Space = {
      ...current,
      layout: { columns: nextColumns },
      widgets: normalizeSpaceWidgets(nextWidgets, nextColumns),
      updatedAt: new Date().toISOString(),
    };
    persist(next);
    publish(ctx, SPACE_EVENT_NAMES.updated, { space: next } satisfies SpacesUpdatedEvent);
    return { space: next };
  });

  registry.register<Record<string, never>, SpaceWidgetCatalogEntry[]>(SPACE_RPC.widgetCatalog, () =>
    SPACE_WIDGET_CATALOG.map((entry) => ({ ...entry })),
  );
}
