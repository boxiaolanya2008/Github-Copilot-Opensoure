import { createStore, errorMessage, useStore, type AsyncStatus } from '@/lib/store';
import { invoke, subscribe, subscribeTransportStatus } from '@/lib/transport';
import {
  SPACE_EVENT_NAMES,
  SPACE_RPC,
  createSpaceWidget,
  newSpaceWidgetId,
  normalizeSpaceWidgets,
  type Space,
  type SpacePatch,
  type SpaceWidget,
  type SpaceWidgetCatalogEntry,
  type SpaceWidgetKind,
  type SpacesCreateResult,
  type SpacesDeletedEvent,
  type SpacesDeleteResult,
  type SpacesGetResult,
  type SpacesListResult,
  type SpacesSaveResult,
  type SpacesUpdatedEvent,
  type SpacesUpdateResult,
} from '@shared/domain/spaces';

export interface SpacesState {
  spaces: Space[];
  catalog: SpaceWidgetCatalogEntry[];
  listStatus: AsyncStatus;
  listError: string | null;
  catalogStatus: AsyncStatus;
  actionError: string | null;
  creating: boolean;
  refreshingSpaceIds: string[];
  savingSpaceIds: string[];
  deletingSpaceIds: string[];
  savedAtBySpace: Record<string, number>;
  listRequested: boolean;
}

const initialState: SpacesState = {
  spaces: [],
  catalog: [],
  listStatus: 'idle',
  listError: null,
  catalogStatus: 'idle',
  actionError: null,
  creating: false,
  refreshingSpaceIds: [],
  savingSpaceIds: [],
  deletingSpaceIds: [],
  savedAtBySpace: {},
  listRequested: false,
};

const store = createStore<SpacesState>(initialState);
export const spacesStore = store;

export function useSpacesStore<U>(selector: (state: SpacesState) => U): U {
  return useStore(store, selector);
}

const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();

function withFlag(ids: string[], id: string, active: boolean): string[] {
  if (active) return ids.includes(id) ? ids : [...ids, id];
  return ids.includes(id) ? ids.filter((item) => item !== id) : ids;
}

function upsertSpace(space: Space): void {
  store.setState((state) => {
    const exists = state.spaces.some((item) => item.id === space.id);
    const spaces = exists ? state.spaces.map((item) => (item.id === space.id ? space : item)) : [...state.spaces, space];
    return { ...state, spaces, listStatus: 'ready', listError: null };
  });
}

function removeSpace(spaceId: string): void {
  const timer = pendingSaves.get(spaceId);
  if (timer) {
    clearTimeout(timer);
    pendingSaves.delete(spaceId);
  }
  store.setState((state) => {
    const { [spaceId]: _removed, ...savedAtBySpace } = state.savedAtBySpace;
    return {
      ...state,
      spaces: state.spaces.filter((item) => item.id !== spaceId),
      savedAtBySpace,
      savingSpaceIds: withFlag(state.savingSpaceIds, spaceId, false),
    };
  });
}

function replaceSpaceLocally(spaceId: string, updater: (space: Space) => Space): Space | null {
  const current = store.getState().spaces.find((item) => item.id === spaceId);
  if (!current) return null;
  const next = updater(current);
  upsertSpace(next);
  return next;
}

function applyWidgets(space: Space, widgets: SpaceWidget[]): Space {
  return { ...space, widgets: normalizeSpaceWidgets(widgets, space.layout.columns) };
}

function updateSpaceInStore(spaceId: string, patch: Partial<Space>): void {
  replaceSpaceLocally(spaceId, (space) => ({ ...space, ...patch }));
}

export async function loadCatalog(): Promise<void> {
  if (store.getState().catalogStatus === 'loading' || store.getState().catalogStatus === 'ready') return;
  store.setState({ catalogStatus: 'loading' });
  try {
    const catalog = await invoke<SpaceWidgetCatalogEntry[]>(SPACE_RPC.widgetCatalog);
    store.setState({ catalog: Array.isArray(catalog) ? catalog : [], catalogStatus: 'ready' });
  } catch (error) {
    store.setState({ catalogStatus: 'error', actionError: errorMessage(error) });
  }
}

export async function loadSpaces(): Promise<void> {
  store.setState({ listStatus: 'loading', listError: null, listRequested: true });
  try {
    const result = await invoke<SpacesListResult>(SPACE_RPC.list, {});
    store.setState({ spaces: result.spaces ?? [], listStatus: 'ready', listError: null });
  } catch (error) {
    store.setState({ listStatus: 'error', listError: errorMessage(error) });
  }
}

export async function refreshSpace(spaceId: string): Promise<Space | null> {
  store.setState((state) => ({ refreshingSpaceIds: withFlag(state.refreshingSpaceIds, spaceId, true) }));
  try {
    const result = await invoke<SpacesGetResult>(SPACE_RPC.get, { id: spaceId });
    upsertSpace(result.space);
    return result.space;
  } catch (error) {
    store.setState({ actionError: errorMessage(error) });
    return null;
  } finally {
    store.setState((state) => ({ refreshingSpaceIds: withFlag(state.refreshingSpaceIds, spaceId, false) }));
  }
}

export async function createSpace(name: string, description = ''): Promise<Space | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;
  store.setState({ creating: true, actionError: null });
  try {
    const result = await invoke<SpacesCreateResult>(SPACE_RPC.create, { name: trimmed, description });
    upsertSpace(result.space);
    return result.space;
  } catch (error) {
    store.setState({ actionError: errorMessage(error) });
    return null;
  } finally {
    store.setState({ creating: false });
  }
}

export async function updateSpace(spaceId: string, patch: SpacePatch): Promise<Space | null> {
  store.setState({ actionError: null });
  try {
    const result = await invoke<SpacesUpdateResult>(SPACE_RPC.update, { id: spaceId, patch });
    if (result.space) upsertSpace(result.space);
    return result.space;
  } catch (error) {
    store.setState({ actionError: errorMessage(error) });
    return null;
  }
}

export async function renameSpace(spaceId: string, name: string): Promise<Space | null> {
  const trimmed = name.trim();
  const current = store.getState().spaces.find((item) => item.id === spaceId);
  if (!trimmed) return current ?? null;
  if (current && current.name === trimmed) return current;
  if (current) updateSpaceInStore(spaceId, { name: trimmed });
  const result = await updateSpace(spaceId, { name: trimmed });
  if (!result && current) upsertSpace(current);
  return result;
}

export async function updateSpaceDescription(spaceId: string, description: string): Promise<Space | null> {
  const current = store.getState().spaces.find((item) => item.id === spaceId);
  const nextDescription = description.trim();
  if (current && current.description === nextDescription) return current;
  if (current) updateSpaceInStore(spaceId, { description: nextDescription });
  const result = await updateSpace(spaceId, { description: nextDescription });
  if (!result && current) upsertSpace(current);
  return result;
}

export async function deleteSpace(spaceId: string): Promise<boolean> {
  store.setState((state) => ({
    deletingSpaceIds: withFlag(state.deletingSpaceIds, spaceId, true),
    actionError: null,
  }));
  try {
    await invoke<SpacesDeleteResult>(SPACE_RPC.delete, { id: spaceId });
    removeSpace(spaceId);
    return true;
  } catch (error) {
    store.setState({ actionError: errorMessage(error) });
    return false;
  } finally {
    store.setState((state) => ({ deletingSpaceIds: withFlag(state.deletingSpaceIds, spaceId, false) }));
  }
}

export async function saveSpace(
  spaceId: string,
  changes: { layout?: Space['layout']; widgets?: SpaceWidget[] },
): Promise<Space | null> {
  store.setState((state) => ({
    savingSpaceIds: withFlag(state.savingSpaceIds, spaceId, true),
    actionError: null,
  }));
  try {
    const result = await invoke<SpacesSaveResult>(SPACE_RPC.save, { id: spaceId, ...changes });
    const saved = result.space;
    if (!saved) return null;
    store.setState((state) => ({
      spaces: state.spaces.map((item) => (item.id === saved.id ? saved : item)),
      savedAtBySpace: { ...state.savedAtBySpace, [saved.id]: Date.now() },
    }));
    return saved;
  } catch (error) {
    store.setState({ actionError: errorMessage(error) });
    return null;
  } finally {
    store.setState((state) => ({ savingSpaceIds: withFlag(state.savingSpaceIds, spaceId, false) }));
  }
}

function scheduleSave(spaceId: string, delayMs: number): void {
  const existing = pendingSaves.get(spaceId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    pendingSaves.delete(spaceId);
    const space = store.getState().spaces.find((item) => item.id === spaceId);
    if (!space) return;
    void saveSpace(spaceId, { layout: space.layout, widgets: space.widgets });
  }, delayMs);
  pendingSaves.set(spaceId, timer);
}

function commitWidgetsLocally(spaceId: string, next: SpaceWidget[]): SpaceWidget[] | null {
  const updated = replaceSpaceLocally(spaceId, (space) => applyWidgets(space, next));
  return updated ? updated.widgets : null;
}

function shortestColumn(space: Space): number {
  const counts = Array.from({ length: space.layout.columns }, () => 0);
  for (const widget of space.widgets) {
    if (widget.column >= 0 && widget.column < counts.length) counts[widget.column] += 1;
  }
  let target = 0;
  for (let index = 1; index < counts.length; index += 1) {
    if (counts[index] < counts[target]) target = index;
  }
  return target;
}

export function addWidget(spaceId: string, kind: SpaceWidgetKind, column?: number): Space | null {
  const space = store.getState().spaces.find((item) => item.id === spaceId);
  if (!space) return null;
  const targetColumn = column !== undefined && column >= 0 && column < space.layout.columns ? column : shortestColumn(space);
  const siblings = space.widgets.filter((widget) => widget.column === targetColumn);
  const widget = createSpaceWidget(kind, targetColumn, siblings.length);
  const widgets = commitWidgetsLocally(spaceId, [...space.widgets, widget]);
  if (!widgets) return null;
  void saveSpace(spaceId, { widgets });
  return store.getState().spaces.find((item) => item.id === spaceId) ?? null;
}

export function removeWidget(spaceId: string, widgetId: string): Space | null {
  const space = store.getState().spaces.find((item) => item.id === spaceId);
  if (!space) return null;
  const widgets = commitWidgetsLocally(
    spaceId,
    space.widgets.filter((widget) => widget.id !== widgetId),
  );
  if (!widgets) return null;
  void saveSpace(spaceId, { widgets });
  return store.getState().spaces.find((item) => item.id === spaceId) ?? null;
}

export function dropWidget(spaceId: string, widgetId: string, targetColumn: number, targetIndex: number): void {
  const space = store.getState().spaces.find((item) => item.id === spaceId);
  if (!space) return;
  const moving = space.widgets.find((widget) => widget.id === widgetId);
  if (!moving) return;
  const column = Math.min(space.layout.columns - 1, Math.max(0, targetColumn));
  const remaining = space.widgets
    .filter((widget) => widget.id !== widgetId)
    .map((widget) => ({ ...widget }));
  const columnWidgets = remaining
    .filter((widget) => widget.column === column)
    .sort((left, right) => left.order - right.order);
  const clampedIndex = Math.min(columnWidgets.length, Math.max(0, targetIndex));
  columnWidgets.splice(clampedIndex, 0, { ...moving, column, order: clampedIndex });
  const others = remaining.filter((widget) => widget.column !== column);
  const next = normalizeSpaceWidgets([...others, ...columnWidgets], space.layout.columns);
  if (JSON.stringify(next) === JSON.stringify(normalizeSpaceWidgets(space.widgets, space.layout.columns))) return;
  const widgets = commitWidgetsLocally(spaceId, next);
  if (!widgets) return;
  void saveSpace(spaceId, { widgets });
}

export function moveWidget(spaceId: string, widgetId: string, direction: 'up' | 'down' | 'left' | 'right'): void {
  const space = store.getState().spaces.find((item) => item.id === spaceId);
  if (!space) return;
  const widget = space.widgets.find((item) => item.id === widgetId);
  if (!widget) return;
  if (direction === 'up' || direction === 'down') {
    const delta = direction === 'up' ? -1 : 1;
    dropWidget(spaceId, widgetId, widget.column, widget.order + delta);
    return;
  }
  const targetColumn = widget.column + (direction === 'left' ? -1 : 1);
  if (targetColumn < 0 || targetColumn >= space.layout.columns) return;
  const targetCount = space.widgets.filter((item) => item.column === targetColumn).length;
  dropWidget(spaceId, widgetId, targetColumn, targetCount);
}

export function updateWidgetConfig(
  spaceId: string,
  widgetId: string,
  configPatch: Record<string, unknown>,
  options: { immediate?: boolean } = {},
): void {
  const space = store.getState().spaces.find((item) => item.id === spaceId);
  if (!space) return;
  const next = space.widgets.map((widget) =>
    widget.id === widgetId ? { ...widget, config: { ...widget.config, ...configPatch } } : widget,
  );
  const widgets = commitWidgetsLocally(spaceId, next);
  if (!widgets) return;
  if (options.immediate) {
    void saveSpace(spaceId, { widgets });
  } else {
    scheduleSave(spaceId, 350);
  }
}

export function setSpaceColumns(spaceId: string, columns: number): void {
  const space = store.getState().spaces.find((item) => item.id === spaceId);
  if (!space) return;
  const nextLayout = { columns };
  const updated = replaceSpaceLocally(spaceId, (current) => ({
    ...current,
    layout: nextLayout,
    widgets: normalizeSpaceWidgets(current.widgets, columns),
  }));
  if (!updated) return;
  void saveSpace(spaceId, { layout: nextLayout, widgets: updated.widgets });
}

export function clearSpacesError(): void {
  store.setState({ actionError: null });
}

subscribe(SPACE_EVENT_NAMES.updated, (payload) => {
  const event = payload as SpacesUpdatedEvent;
  if (!event?.space?.id) return;
  upsertSpace(event.space);
});

subscribe(SPACE_EVENT_NAMES.deleted, (payload) => {
  const event = payload as SpacesDeletedEvent;
  if (!event?.id) return;
  removeSpace(event.id);
});

subscribeTransportStatus((status) => {
  if (status !== 'online') return;
  if (store.getState().listRequested) void loadSpaces();
});

export { newSpaceWidgetId };
