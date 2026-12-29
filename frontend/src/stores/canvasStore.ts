import { createStore, useStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import {
  CANVAS_COMMANDS,
  type CanvasCloseResult,
  type CanvasDeleteResult,
  type CanvasGetResult,
  type CanvasInstance,
  type CanvasListResult,
  type CanvasOpenRequest,
  type CanvasOpenResult,
  type CanvasRegistryEntry,
  type CanvasRegistrySnapshot,
  type CanvasSaveStateResult,
} from '@shared/domain/canvases';

export interface CanvasStoreState {
  instances: Record<string, CanvasInstance>;
  instanceOrder: string[];
  registry: CanvasRegistryEntry[];
  hydrated: boolean;
  registryLoaded: boolean;
  loading: boolean;
  error: string | null;
}

function createInitialState(): CanvasStoreState {
  return {
    instances: {},
    instanceOrder: [],
    registry: [],
    hydrated: false,
    registryLoaded: false,
    loading: false,
    error: null,
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function withInstance(state: CanvasStoreState, instance: CanvasInstance): Partial<CanvasStoreState> {
  return {
    instances: { ...state.instances, [instance.instanceId]: instance },
    instanceOrder: state.instanceOrder.includes(instance.instanceId)
      ? state.instanceOrder
      : [...state.instanceOrder, instance.instanceId],
  };
}

function withoutInstance(state: CanvasStoreState, instanceId: string): Partial<CanvasStoreState> {
  const { [instanceId]: _removed, ...instances } = state.instances;
  return { instances, instanceOrder: state.instanceOrder.filter((id) => id !== instanceId) };
}

export const canvasStore = createStore<CanvasStoreState>(createInitialState(), 'canvas');

export const canvasActions = {
  hydrate(): void {
    canvasStore.setState({ hydrated: true });
    void canvasActions.refreshRegistry();
    void canvasActions.refreshInstances();
  },

  async refreshRegistry(): Promise<CanvasRegistryEntry[]> {
    try {
      const snapshot = await wsInvoke<CanvasRegistrySnapshot>(CANVAS_COMMANDS.registry, {});
      const entries = Array.isArray(snapshot?.entries) ? snapshot.entries : [];
      canvasStore.setState({ registry: entries, registryLoaded: true, error: null });
      return entries;
    } catch (error) {
      canvasStore.setState({ error: errorMessage(error, 'Could not load canvas types.') });
      return canvasStore.getState().registry;
    }
  },

  async refreshInstances(): Promise<CanvasInstance[]> {
    canvasStore.setState({ loading: true });
    try {
      const result = await wsInvoke<CanvasListResult>(CANVAS_COMMANDS.list, {});
      const instances = Array.isArray(result?.instances) ? result.instances : [];
      const map: Record<string, CanvasInstance> = {};
      const order: string[] = [];
      for (const instance of instances) {
        map[instance.instanceId] = instance;
        order.push(instance.instanceId);
      }
      canvasStore.setState({ instances: map, instanceOrder: order, error: null });
      return instances;
    } catch (error) {
      canvasStore.setState({ error: errorMessage(error, 'Could not load open canvases.') });
      return Object.values(canvasStore.getState().instances);
    } finally {
      canvasStore.setState({ loading: false });
    }
  },

  async loadInstance(instanceId: string): Promise<CanvasInstance | null> {
    const existing = canvasStore.getState().instances[instanceId];
    if (existing) return existing;
    try {
      const result = await wsInvoke<CanvasGetResult>(CANVAS_COMMANDS.get, { instanceId });
      const instance = result.instance;
      canvasStore.setState((state) => withInstance(state, instance));
      return instance;
    } catch (error) {
      canvasStore.setState({ error: errorMessage(error, 'This canvas is no longer available.') });
      return null;
    }
  },

  async openCanvas(request: CanvasOpenRequest): Promise<CanvasInstance> {
    try {
      const result = await wsInvoke<CanvasOpenResult>(CANVAS_COMMANDS.open, { ...request });
      const instance = result.instance;
      canvasStore.setState((state) => ({ ...withInstance(state, instance), error: null }));
      return instance;
    } catch (error) {
      const message = errorMessage(error, 'Could not open this canvas.');
      canvasStore.setState({ error: message });
      throw new Error(message);
    }
  },

  async closeCanvas(instanceId: string): Promise<void> {
    try {
      await wsInvoke<CanvasCloseResult>(CANVAS_COMMANDS.close, { instanceId });
      canvasStore.setState((state) => withoutInstance(state, instanceId));
    } catch (error) {
      canvasStore.setState({ error: errorMessage(error, 'Could not close this canvas.') });
    }
  },

  async deleteCanvas(instanceId: string): Promise<void> {
    try {
      await wsInvoke<CanvasDeleteResult>(CANVAS_COMMANDS.delete, { instanceId });
      canvasStore.setState((state) => withoutInstance(state, instanceId));
    } catch (error) {
      canvasStore.setState({ error: errorMessage(error, 'Could not delete this canvas.') });
    }
  },

  async updateCanvasTitle(instanceId: string, title: string): Promise<void> {
    const current = canvasStore.getState().instances[instanceId];
    if (!current) return;
    canvasStore.setState((state) => ({
      instances: { ...state.instances, [instanceId]: { ...current, title, updatedAt: new Date().toISOString() } },
    }));
    try {
      const result = await wsInvoke<CanvasGetResult>(CANVAS_COMMANDS.update, { instanceId, title });
      canvasStore.setState((state) => ({ ...withInstance(state, result.instance), error: null }));
    } catch (error) {
      canvasStore.setState({ error: errorMessage(error, 'Could not rename this canvas.') });
    }
  },

  updateInstance(instanceId: string, patch: Partial<CanvasInstance>): void {
    canvasStore.setState((state) => {
      const current = state.instances[instanceId];
      if (!current) return {};
      return {
        instances: {
          ...state.instances,
          [instanceId]: { ...current, ...patch, updatedAt: new Date().toISOString() },
        },
      };
    });
  },

  async saveCanvasState(instanceId: string, state: Record<string, unknown> | null): Promise<void> {
    const current = canvasStore.getState().instances[instanceId];
    if (current) {
      const next: CanvasInstance = { ...current, updatedAt: new Date().toISOString() };
      if (state === null) delete next.state;
      else next.state = state;
      canvasStore.setState((snapshot) => ({ instances: { ...snapshot.instances, [instanceId]: next } }));
    }
    try {
      await wsInvoke<CanvasSaveStateResult>(CANVAS_COMMANDS.saveState, { instanceId, state });
    } catch (error) {
      canvasStore.setState({ error: errorMessage(error, 'Could not save this canvas.') });
    }
  },
};

export function useCanvasStore<T>(selector: (state: CanvasStoreState) => T): T {
  return useStore(canvasStore, selector);
}

export function useCanvasInstance(instanceId: string | undefined): CanvasInstance | undefined {
  return useCanvasStore((state) => (instanceId ? state.instances[instanceId] : undefined));
}
