import type {
  Workspace,
  WorkspaceChangedEvent,
  WorkspaceLayout,
  WorkspaceOpenParams,
  WorkspaceUpdatePatch,
} from '@shared/domain/workspaces';
import { createStore, useStore } from '../lib/store';
import { invoke, rpcErrorMessage, subscribe } from '../lib/transport';

export interface WorkspaceStoreState {
  workspaces: Workspace[];
  listLoading: boolean;
  listLoaded: boolean;
  listError: string | null;
  detail: Workspace | null;
  detailLoading: boolean;
  detailError: string | null;
  mutating: boolean;
  layoutSaving: boolean;
  savedLayoutAt: string | null;
  actionError: string | null;
}

const initialState: WorkspaceStoreState = {
  workspaces: [],
  listLoading: false,
  listLoaded: false,
  listError: null,
  detail: null,
  detailLoading: false,
  detailError: null,
  mutating: false,
  layoutSaving: false,
  savedLayoutAt: null,
  actionError: null,
};

const store = createStore<WorkspaceStoreState>(initialState);

export const workspaceStore = store;

export function useWorkspaceStore<U>(selector: (state: WorkspaceStoreState) => U): U {
  return useStore(store, selector);
}

function upsertInList(workspaces: Workspace[], workspace: Workspace, prepend = false): Workspace[] {
  const index = workspaces.findIndex((item) => item.id === workspace.id);
  if (index === -1) return prepend ? [workspace, ...workspaces] : [...workspaces, workspace];
  const next = workspaces.slice();
  next[index] = workspace;
  return next;
}

function applyWorkspace(workspace: Workspace, prepend = false): void {
  store.setState((state) => ({
    workspaces: upsertInList(state.workspaces, workspace, prepend),
    detail: state.detail && state.detail.id === workspace.id ? workspace : state.detail,
  }));
}

function isChangedEvent(payload: unknown): payload is WorkspaceChangedEvent {
  if (typeof payload !== 'object' || payload === null) return false;
  const candidate = payload as Partial<WorkspaceChangedEvent>;
  return typeof candidate.type === 'string' && typeof candidate.workspace?.id === 'string';
}

subscribe('workspaces.changed', (payload) => {
  if (!isChangedEvent(payload)) return;
  applyWorkspace(payload.workspace, payload.type === 'opened');
});

export async function loadWorkspaces(options: { force?: boolean } = {}): Promise<Workspace[]> {
  const current = store.getState();
  if (current.listLoading) return current.workspaces;
  if (current.listLoaded && !options.force) return current.workspaces;

  store.setState({ listLoading: true, listError: null });
  try {
    const workspaces = await invoke<Workspace[]>('workspaces.list');
    store.setState({ workspaces, listLoading: false, listLoaded: true });
    return workspaces;
  } catch (error) {
    store.setState({ listLoading: false, listError: rpcErrorMessage(error) });
    throw error;
  }
}

export async function loadWorkspace(id: string): Promise<Workspace> {
  store.setState((state) => ({
    detailLoading: true,
    detailError: null,
    detail: state.detail?.id === id ? state.detail : null,
  }));
  try {
    const workspace = await invoke<Workspace>('workspaces.get', { id });
    store.setState((state) => ({
      detail: workspace,
      detailLoading: false,
      workspaces: state.listLoaded ? upsertInList(state.workspaces, workspace) : state.workspaces,
    }));
    return workspace;
  } catch (error) {
    store.setState({ detailLoading: false, detailError: rpcErrorMessage(error) });
    throw error;
  }
}

export async function openWorkspace(params: WorkspaceOpenParams): Promise<Workspace> {
  store.setState({ mutating: true, actionError: null });
  try {
    const workspace = await invoke<Workspace>('workspaces.open', params);
    store.setState({ mutating: false });
    applyWorkspace(workspace, true);
    return workspace;
  } catch (error) {
    store.setState({ mutating: false, actionError: rpcErrorMessage(error) });
    throw error;
  }
}

export async function closeWorkspace(id: string): Promise<Workspace> {
  store.setState({ mutating: true, actionError: null });
  try {
    const workspace = await invoke<Workspace>('workspaces.close', { id });
    store.setState({ mutating: false });
    applyWorkspace(workspace);
    return workspace;
  } catch (error) {
    store.setState({ mutating: false, actionError: rpcErrorMessage(error) });
    throw error;
  }
}

export async function updateWorkspace(id: string, patch: WorkspaceUpdatePatch): Promise<Workspace> {
  store.setState({ mutating: true, actionError: null });
  try {
    const workspace = await invoke<Workspace>('workspaces.update', { id, patch });
    store.setState({ mutating: false });
    applyWorkspace(workspace);
    return workspace;
  } catch (error) {
    store.setState({ mutating: false, actionError: rpcErrorMessage(error) });
    throw error;
  }
}

export async function saveWorkspaceLayout(id: string, layout: WorkspaceLayout): Promise<Workspace> {
  store.setState({ layoutSaving: true, actionError: null });
  try {
    const workspace = await invoke<Workspace>('workspaces.saveLayout', { id, layout });
    store.setState({ layoutSaving: false, savedLayoutAt: new Date().toISOString() });
    applyWorkspace(workspace);
    return workspace;
  } catch (error) {
    store.setState({ layoutSaving: false, actionError: rpcErrorMessage(error) });
    throw error;
  }
}
