import { createStore, useStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import {
  CANVAS_COMMANDS,
  BUILTIN_CANVAS_ARTWORK,
  BUILTIN_CANVAS_IDS,
  BUILTIN_CANVAS_LABELS,
  type CanvasCloseResult,
  type CanvasInstance,
  type CanvasListResult,
  type CanvasOpenRequest,
  type CanvasOpenResult,
  type CanvasRegistryEntry,
  type CanvasRegistrySnapshot,
  type CanvasSaveStateResult,
} from '@shared/domain/canvases';

const FALLBACK_REGISTRY: CanvasRegistryEntry[] = BUILTIN_CANVAS_IDS.map((canvasId) => ({
  extensionId: 'builtin',
  canvasId,
  displayName: BUILTIN_CANVAS_LABELS[canvasId],
  description: `${BUILTIN_CANVAS_LABELS[canvasId]} canvas`,
  scope: 'builtin',
  icon: BUILTIN_CANVAS_ARTWORK[canvasId].icon,
  enabled: true,
  builtin: true,
}));

export interface CanvasStoreState {
  instances: Record<string, CanvasInstance>;
  instanceOrder: string[];
  registry: CanvasRegistryEntry[];
  hydrated: boolean;
  registryLoaded: boolean;
}

function createInitialState(): CanvasStoreState {
  return {
    instances: {},
    instanceOrder: [],
    registry: FALLBACK_REGISTRY,
    hydrated: false,
    registryLoaded: false,
  };
}

function makeInstanceId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `canvas-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function localInstanceFromRequest(request: CanvasOpenRequest): CanvasInstance {
  const now = new Date().toISOString();
  return {
    instanceId: makeInstanceId(),
    canvasId: request.canvasId,
    extensionId: request.extensionId ?? 'app:canvas',
    scope: request.scope ?? 'app',
    presentation: request.presentation ?? 'route',
    lifetime: request.lifetime ?? 'persistent',
    title: request.title ?? request.canvasId,
    url: request.url,
    ownerId: request.ownerId,
    sessionId: request.sessionId,
    projectId: request.projectId,
    hostId: request.hostId,
    inWindow: request.inWindow,
    status: request.url ? 'ready' : 'unavailable',
    generation: 1,
    reloadRevision: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export const canvasStore = createStore<CanvasStoreState>(createInitialState());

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
      if (entries.length > 0) canvasStore.setState({ registry: entries, registryLoaded: true });
      return entries;
    } catch {
      return canvasStore.getState().registry;
    }
  },

  async refreshInstances(): Promise<CanvasInstance[]> {
    try {
      const result = await wsInvoke<CanvasListResult>(CANVAS_COMMANDS.list, {});
      const instances = Array.isArray(result?.instances) ? result.instances : [];
      const merged: Record<string, CanvasInstance> = {};
      for (const instance of instances) merged[instance.instanceId] = instance;
      for (const [id, instance] of Object.entries(canvasStore.getState().instances)) {
        if (!merged[id] && instance.url && instance.scope !== 'builtin') merged[id] = instance;
      }
      canvasStore.setState({ instances: merged, instanceOrder: Object.keys(merged) });
      return Object.values(merged);
    } catch {
      return Object.values(canvasStore.getState().instances);
    }
  },

  async openCanvas(request: CanvasOpenRequest): Promise<CanvasInstance> {
    let instance: CanvasInstance;
    try {
      const result = await wsInvoke<CanvasOpenResult>(CANVAS_COMMANDS.open, { ...request });
      instance = result.instance;
    } catch {
      instance = localInstanceFromRequest(request);
    }
    canvasStore.setState((state) => ({
      instances: { ...state.instances, [instance.instanceId]: instance },
      instanceOrder: state.instanceOrder.includes(instance.instanceId) ? state.instanceOrder : [...state.instanceOrder, instance.instanceId],
    }));
    return instance;
  },

  async closeCanvas(instanceId: string): Promise<void> {
    const instance = canvasStore.getState().instances[instanceId];
    canvasStore.setState((state) => {
      const { [instanceId]: _removed, ...instances } = state.instances;
      return { instances, instanceOrder: state.instanceOrder.filter((id) => id !== instanceId) };
    });
    if (!instance) return;
    try {
      await wsInvoke<CanvasCloseResult>(CANVAS_COMMANDS.close, { instanceId });
    } catch {
      // The local instance is already closed; backend bookkeeping is best-effort.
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
    canvasActions.updateInstance(instanceId, { state: state ?? undefined });
    try {
      await wsInvoke<CanvasSaveStateResult>(CANVAS_COMMANDS.saveState, { instanceId, state });
    } catch {
      // Local state stays saved in the client store.
    }
  },
};

export function useCanvasStore<T>(selector: (state: CanvasStoreState) => T): T {
  return useStore(canvasStore, selector);
}

export function useCanvasInstance(instanceId: string | undefined): CanvasInstance | undefined {
  return useCanvasStore((state) => (instanceId ? state.instances[instanceId] : undefined));
}
