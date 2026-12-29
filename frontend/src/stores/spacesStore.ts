import { createStore, useStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import {
  NEW_DASHBOARD_NAME,
  SPACE_COMMANDS,
  addSpaceWidget,
  cloneWidgetWithId,
  createBuiltinWidget,
  createCustomWidget,
  createRecordWidget,
  duplicateSpaceRecord,
  findWidget,
  removeSpaceWidget,
  renameSpaceWidget,
  replaceSpaceWidget,
  type SpaceCatalogEntry,
  type SpaceGetResponse,
  type SpaceRecord,
  type SpaceSummary,
  type SpaceWidget,
  type SpaceWidgetCatalog,
  type SpaceWidgetDatasets,
  type SpacesListResponse,
  type SpacesReorderResponse,
  type SpacesSaveResponse,
} from '@shared/domain/spaces';

export interface SpacesStoreState {
  spaces: SpaceSummary[];
  lastSpaceId: string | null;
  catalog: SpaceWidgetCatalog;
  activeSpaceId: string | null;
  activeSpace: SpaceRecord | null;
  datasets: SpaceWidgetDatasets;
  initialized: boolean;
  loadingList: boolean;
  loadingSpace: boolean;
  error: string | null;
}

function createInitialState(): SpacesStoreState {
  return {
    spaces: [],
    lastSpaceId: null,
    catalog: { entries: [], sources: [] },
    activeSpaceId: null,
    activeSpace: null,
    datasets: {},
    initialized: false,
    loadingList: false,
    loadingSpace: false,
    error: null,
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function uniqueWidgetId(base: string, existing: Iterable<string>): string {
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function withActiveSpace(space: SpaceRecord): Partial<SpacesStoreState> {
  return { activeSpace: space };
}

export const spacesStore = createStore<SpacesStoreState>(createInitialState(), 'spaces');

export const spacesActions = {
  setError(error: string | null): void {
    spacesStore.setState({ error });
  },

  async init(): Promise<void> {
    await Promise.all([spacesActions.refreshSpaces(), spacesActions.refreshCatalog()]);
    spacesStore.setState({ initialized: true });
  },

  async refreshSpaces(): Promise<void> {
    spacesStore.setState({ loadingList: true, error: null });
    try {
      const response = await wsInvoke<SpacesListResponse>(SPACE_COMMANDS.listSpaces, {});
      spacesStore.setState({
        spaces: Array.isArray(response?.spaces) ? response.spaces : [],
        lastSpaceId: response?.lastSpaceId ?? null,
      });
    } catch (error) {
      spacesStore.setState({ error: errorMessage(error, 'Could not load dashboards.') });
    } finally {
      spacesStore.setState({ loadingList: false });
    }
  },

  async refreshCatalog(): Promise<void> {
    try {
      const catalog = await wsInvoke<SpaceWidgetCatalog>(SPACE_COMMANDS.widgetsCatalog, {});
      if (catalog && Array.isArray(catalog.entries)) {
        spacesStore.setState({ catalog: { entries: catalog.entries, sources: Array.isArray(catalog.sources) ? catalog.sources : [] } });
      }
    } catch (error) {
      spacesStore.setState({ error: errorMessage(error, 'Could not load the widget catalog.') });
    }
  },

  async openSpace(spaceId: string): Promise<void> {
    spacesStore.setState({ activeSpaceId: spaceId, loadingSpace: true, error: null });
    try {
      const response = await wsInvoke<SpaceGetResponse>(SPACE_COMMANDS.getSpace, { spaceId });
      if (spacesStore.getState().activeSpaceId !== spaceId) return;
      spacesStore.setState({
        activeSpace: response.space,
        datasets: response.datasets ?? {},
        lastSpaceId: spaceId,
      });
    } catch (error) {
      if (spacesStore.getState().activeSpaceId !== spaceId) return;
      spacesStore.setState({
        activeSpace: null,
        datasets: {},
        error: errorMessage(error, 'Could not open this dashboard.'),
      });
    } finally {
      if (spacesStore.getState().activeSpaceId === spaceId) spacesStore.setState({ loadingSpace: false });
    }
  },

  async createSpace(name = NEW_DASHBOARD_NAME): Promise<SpaceRecord> {
    const response = await wsInvoke<SpacesSaveResponse>(SPACE_COMMANDS.createSpace, { name });
    const created = response.space;
    spacesStore.setState((state) => ({
      spaces: [...state.spaces.filter((space) => space.id !== created.id), { id: created.id, name: created.name }],
      lastSpaceId: created.id,
      error: null,
    }));
    return created;
  },

  async renameSpace(spaceId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const response = await wsInvoke<SpacesSaveResponse>(SPACE_COMMANDS.updateSpace, { spaceId, name: trimmed });
      spacesStore.setState((state) => ({
        spaces: state.spaces.map((space) => (space.id === spaceId ? { id: spaceId, name: response.space.name } : space)),
        ...(state.activeSpace?.id === spaceId
          ? withActiveSpace(response.space)
          : {}),
        error: null,
      }));
    } catch (error) {
      spacesStore.setState({ error: errorMessage(error, 'Could not rename this dashboard.') });
    }
  },

  async saveActiveSpace(space: SpaceRecord): Promise<void> {
    const state = spacesStore.getState();
    if (state.activeSpace?.id === space.id) spacesStore.setState({ activeSpace: space });
    try {
      const response = await wsInvoke<SpacesSaveResponse>(SPACE_COMMANDS.saveSpace, { spaceId: space.id, space });
      const current = spacesStore.getState();
      if (current.activeSpaceId !== space.id) return;
      spacesStore.setState({ activeSpace: response.space, datasets: response.datasets ?? {}, error: null });
    } catch (error) {
      spacesStore.setState({ error: errorMessage(error, 'Could not save this dashboard.') });
    }
  },

  async deleteSpace(spaceId: string): Promise<{ spaces: SpaceSummary[]; lastSpaceId: string | null } | null> {
    try {
      const response = await wsInvoke<{ deleted: boolean; lastSpaceId: string | null; spaces: SpaceSummary[] }>(SPACE_COMMANDS.deleteSpace, {
        spaceId,
      });
      const spaces = Array.isArray(response.spaces) ? response.spaces : [];
      spacesStore.setState((state) => ({
        spaces,
        lastSpaceId: response.lastSpaceId ?? null,
        error: null,
        ...(state.activeSpaceId === spaceId ? { activeSpaceId: null, activeSpace: null, datasets: {} } : {}),
      }));
      return { spaces, lastSpaceId: response.lastSpaceId ?? null };
    } catch (error) {
      spacesStore.setState({ error: errorMessage(error, 'Could not delete this dashboard.') });
      return null;
    }
  },

  async reorderSpaces(ids: string[]): Promise<void> {
    const previous = spacesStore.getState().spaces;
    const byId = new Map(previous.map((space) => [space.id, space]));
    const optimistic: SpaceSummary[] = [];
    for (const id of ids) {
      const space = byId.get(id);
      if (space) optimistic.push(space);
    }
    if (optimistic.length === previous.length) spacesStore.setState({ spaces: optimistic });
    try {
      const response = await wsInvoke<SpacesReorderResponse>(SPACE_COMMANDS.reorderSpaces, { ids });
      if (Array.isArray(response.spaces)) spacesStore.setState({ spaces: response.spaces, error: null });
    } catch (error) {
      spacesStore.setState({ spaces: previous, error: errorMessage(error, 'Could not reorder dashboards.') });
    }
  },

  async duplicateSpace(spaceId: string): Promise<SpaceRecord | null> {
    try {
      const state = spacesStore.getState();
      const sourceName = state.spaces.find((space) => space.id === spaceId)?.name ?? NEW_DASHBOARD_NAME;
      const copyName = `${Array.from(sourceName).slice(0, 70).join('')} copy`;
      let source: SpaceRecord | null = state.activeSpace?.id === spaceId ? state.activeSpace : null;
      if (!source) {
        const response = await wsInvoke<SpaceGetResponse>(SPACE_COMMANDS.getSpace, { spaceId });
        source = response.space;
      }
      const created = await spacesActions.createSpace(copyName);
      const cloned = duplicateSpaceRecord(source, created.id, copyName);
      const saved = await wsInvoke<SpacesSaveResponse>(SPACE_COMMANDS.saveSpace, { spaceId: created.id, space: cloned });
      return saved.space;
    } catch (error) {
      spacesStore.setState({ error: errorMessage(error, 'Could not duplicate this dashboard.') });
      return null;
    }
  },

  async addWidget(entry: SpaceCatalogEntry): Promise<void> {
    const space = spacesStore.getState().activeSpace;
    if (!space) return;
    const existing = [...space.widgets, ...space.builtinWidgets, ...space.customWidgets].map((widget) => widget.id);
    const id = uniqueWidgetId(entry.id, existing);
    let widget: SpaceWidget | null = null;
    if (entry.family === 'record') widget = createRecordWidget(entry, id);
    else if (entry.family === 'builtin') widget = createBuiltinWidget(entry, id);
    else widget = createCustomWidget(entry, id);
    if (!widget) return;
    await spacesActions.saveActiveSpace(addSpaceWidget(space, widget));
  },

  async renameWidget(widgetId: string, name: string): Promise<void> {
    const space = spacesStore.getState().activeSpace;
    if (!space) return;
    await spacesActions.saveActiveSpace(renameSpaceWidget(space, widgetId, name));
  },

  async updateWidget(updated: SpaceWidget): Promise<void> {
    const space = spacesStore.getState().activeSpace;
    if (!space) return;
    await spacesActions.saveActiveSpace(replaceSpaceWidget(space, updated));
  },

  async duplicateWidget(widgetId: string): Promise<void> {
    const space = spacesStore.getState().activeSpace;
    if (!space) return;
    const widget = findWidget(space, widgetId);
    if (!widget) return;
    const existing = [...space.widgets, ...space.builtinWidgets, ...space.customWidgets].map((entry) => entry.id);
    const id = uniqueWidgetId(`${widget.id}-copy`, existing);
    await spacesActions.saveActiveSpace(addSpaceWidget(space, cloneWidgetWithId(widget, id)));
  },

  async removeWidget(widgetId: string): Promise<void> {
    const space = spacesStore.getState().activeSpace;
    if (!space) return;
    await spacesActions.saveActiveSpace(removeSpaceWidget(space, widgetId));
  },

  async moveWidget(widgetId: string, toSpaceId: string): Promise<void> {
    const space = spacesStore.getState().activeSpace;
    if (!space || toSpaceId === space.id) return;
    const widget = findWidget(space, widgetId);
    if (!widget) return;
    await spacesActions.saveActiveSpace(removeSpaceWidget(space, widgetId));
    try {
      const target = await wsInvoke<SpaceGetResponse>(SPACE_COMMANDS.getSpace, { spaceId: toSpaceId });
      if (findWidget(target.space, widgetId)) return;
      await wsInvoke<SpacesSaveResponse>(SPACE_COMMANDS.saveSpace, { spaceId: toSpaceId, space: addSpaceWidget(target.space, widget) });
    } catch (error) {
      spacesStore.setState({ error: errorMessage(error, 'Could not move this widget.') });
    }
  },
};

export function useSpacesStore<T>(selector: (state: SpacesStoreState) => T): T {
  return useStore(spacesStore, selector);
}
