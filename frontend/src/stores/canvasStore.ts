import { createStore, useStore } from '@/lib/store';
import { invoke, subscribe } from '@/lib/transport';
import {
  CANVAS_CHANGED_EVENT,
  CANVAS_RPC,
  type CanvasChangedEvent,
  type CanvasRecord,
  type CanvasStateValue,
  type CanvasTypeDescriptor,
  type CloseCanvasResult,
  type OpenCanvasParams,
} from '@shared/domain/canvases';

export interface CanvasStoreState {
  canvases: CanvasRecord[];
  registry: CanvasTypeDescriptor[];
  activeCanvasId: string | null;
  listLoading: boolean;
  registryLoading: boolean;
  opening: boolean;
  savingCanvasIds: string[];
  error: string | null;
  registryError: string | null;
}

const initialState: CanvasStoreState = {
  canvases: [],
  registry: [],
  activeCanvasId: null,
  listLoading: false,
  registryLoading: false,
  opening: false,
  savingCanvasIds: [],
  error: null,
  registryError: null,
};

const store = createStore<CanvasStoreState>(initialState);
export const canvasStore = store;

export function useCanvasStore<U>(selector: (state: CanvasStoreState) => U): U {
  return useStore(store, selector);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function upsertCanvas(canvases: CanvasRecord[], canvas: CanvasRecord): CanvasRecord[] {
  const index = canvases.findIndex((item) => item.id === canvas.id);
  if (index === -1) return [...canvases, canvas];
  const next = [...canvases];
  next[index] = canvas;
  return next;
}

function resolveActiveId(canvases: CanvasRecord[], activeId: string | null): string | null {
  if (activeId && canvases.some((item) => item.id === activeId)) return activeId;
  return canvases.length > 0 ? canvases[canvases.length - 1].id : null;
}

function withSaving(id: string, active: boolean): string[] {
  const current = store.getState().savingCanvasIds;
  if (active) return current.includes(id) ? current : [...current, id];
  return current.includes(id) ? current.filter((item) => item !== id) : current;
}

function isCanvasChangedEvent(payload: unknown): payload is CanvasChangedEvent {
  if (!payload || typeof payload !== 'object') return false;
  const candidate = payload as Partial<CanvasChangedEvent>;
  if (typeof candidate.canvasId !== 'string') return false;
  if (candidate.action === 'closed') return true;
  if (candidate.action !== 'opened' && candidate.action !== 'updated') return false;
  return typeof candidate.canvas?.id === 'string';
}

function applyCanvasChanged(payload: unknown): void {
  if (!isCanvasChangedEvent(payload)) return;
  const state = store.getState();
  if (payload.action === 'closed') {
    const canvases = state.canvases.filter((item) => item.id !== payload.canvasId);
    store.setState({
      canvases,
      activeCanvasId: state.activeCanvasId === payload.canvasId ? resolveActiveId(canvases, null) : state.activeCanvasId,
    });
    return;
  }
  const canvas = payload.canvas as CanvasRecord;
  const canvases = upsertCanvas(state.canvases, canvas);
  store.setState({
    canvases,
    activeCanvasId: state.activeCanvasId ?? canvas.id,
  });
}

subscribe(CANVAS_CHANGED_EVENT, applyCanvasChanged);

export function selectActiveCanvas(state: CanvasStoreState): CanvasRecord | null {
  if (!state.activeCanvasId) return null;
  return state.canvases.find((item) => item.id === state.activeCanvasId) ?? null;
}

export function getCanvasDescriptor(kind: string, title?: string): CanvasTypeDescriptor | undefined {
  const registry = store.getState().registry;
  const match = registry.find((item) => item.kind === kind);
  if (match) return match;
  return undefined;
}

export async function loadCanvasRegistry(): Promise<void> {
  if (store.getState().registryLoading) return;
  store.setState({ registryLoading: true, registryError: null });
  try {
    const registry = await invoke<CanvasTypeDescriptor[]>(CANVAS_RPC.registry);
    store.setState({ registry, registryLoading: false });
  } catch (error) {
    store.setState({ registryLoading: false, registryError: errorMessage(error) });
  }
}

export async function loadCanvases(spaceId?: string): Promise<void> {
  store.setState({ listLoading: true, error: null });
  try {
    const canvases = await invoke<CanvasRecord[]>(CANVAS_RPC.list, spaceId ? { spaceId } : {});
    const current = store.getState();
    store.setState({
      canvases,
      activeCanvasId: resolveActiveId(canvases, current.activeCanvasId),
      listLoading: false,
    });
  } catch (error) {
    store.setState({ listLoading: false, error: errorMessage(error) });
  }
}

export async function openCanvas(params: OpenCanvasParams): Promise<CanvasRecord | null> {
  store.setState({ opening: true, error: null });
  try {
    const canvas = await invoke<CanvasRecord>(CANVAS_RPC.open, params);
    store.setState((state) => ({
      canvases: upsertCanvas(state.canvases, canvas),
      activeCanvasId: canvas.id,
      opening: false,
    }));
    return canvas;
  } catch (error) {
    store.setState({ opening: false, error: errorMessage(error) });
    return null;
  }
}

export async function closeCanvas(id: string): Promise<boolean> {
  store.setState({ error: null });
  try {
    await invoke<CloseCanvasResult>(CANVAS_RPC.close, { id });
    store.setState((state) => {
      const canvases = state.canvases.filter((item) => item.id !== id);
      return {
        canvases,
        activeCanvasId: state.activeCanvasId === id ? resolveActiveId(canvases, null) : state.activeCanvasId,
      };
    });
    return true;
  } catch (error) {
    store.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function refreshCanvas(id: string): Promise<CanvasRecord | null> {
  try {
    const canvas = await invoke<CanvasRecord>(CANVAS_RPC.get, { id });
    store.setState((state) => ({ canvases: upsertCanvas(state.canvases, canvas), error: null }));
    return canvas;
  } catch (error) {
    store.setState({ error: errorMessage(error) });
    return null;
  }
}

export async function saveCanvasState(id: string, state: CanvasStateValue): Promise<boolean> {
  const previous = store.getState().canvases.find((item) => item.id === id);
  if (!previous) {
    store.setState({ error: `Canvas not found: ${id}` });
    return false;
  }
  store.setState((current) => ({
    canvases: upsertCanvas(current.canvases, { ...previous, state }),
    savingCanvasIds: withSaving(id, true),
  }));
  try {
    const saved = await invoke<CanvasRecord>(CANVAS_RPC.saveState, { id, state });
    store.setState((current) => ({
      canvases: upsertCanvas(current.canvases, saved),
      savingCanvasIds: withSaving(id, false),
      error: null,
    }));
    return true;
  } catch (error) {
    store.setState((current) => ({
      canvases: upsertCanvas(current.canvases, previous),
      savingCanvasIds: withSaving(id, false),
      error: errorMessage(error),
    }));
    return false;
  }
}

export function selectCanvas(id: string | null): void {
  store.setState({ activeCanvasId: id });
}

export function clearCanvasError(): void {
  store.setState({ error: null, registryError: null });
}
