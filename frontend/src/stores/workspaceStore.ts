import { createStore, useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  WORKSPACE_COMMANDS,
  WORKSPACE_DEFAULT_SPLIT_RATIO,
  WORKSPACE_EVENTS,
  WORKSPACE_RIGHT_PANEL_MAX_RATIO,
  WORKSPACE_RIGHT_PANEL_MIN_RATIO,
  WORKSPACE_TAB_LABELS,
  isArchivedWorkspace,
  type WorkspaceChangedFile,
  type WorkspaceChangesSnapshot,
  type WorkspaceDiskUsage,
  type WorkspaceSummary,
  type WorkspaceTab,
  type WorkspaceTabKind,
  type WorkspaceType,
} from '@shared/domain/workspaces';

export type WorkspaceLifecycleFilter = 'all' | 'active' | 'archived';

export interface WorkspaceState {
  workspacesById: Record<string, WorkspaceSummary>;
  workspaceOrder: string[];
  activeWorkspaceId: string | null;
  hasLoaded: boolean;
  isLoading: boolean;
  error: string | null;
  tabsByWorkspace: Record<string, WorkspaceTab[]>;
  activeTabByWorkspace: Record<string, string>;
  isRightPanelOpen: boolean;
  splitRatio: number;
  changesByWorkspace: Record<string, WorkspaceChangesSnapshot>;
  filePathsByWorkspace: Record<string, string[]>;
  directoriesByWorkspace: Record<string, string[]>;
  diskUsageByWorkspace: Record<string, WorkspaceDiskUsage>;
  hoverPreviewWorkspaceId: string | null;
  searchQuery: string;
  lifecycleFilter: WorkspaceLifecycleFilter;
  agentViewByWorkspace: Record<string, 'conversation' | 'changes'>;
}

const initialState: WorkspaceState = {
  workspacesById: {},
  workspaceOrder: [],
  activeWorkspaceId: null,
  hasLoaded: false,
  isLoading: false,
  error: null,
  tabsByWorkspace: {},
  activeTabByWorkspace: {},
  isRightPanelOpen: true,
  splitRatio: WORKSPACE_DEFAULT_SPLIT_RATIO,
  changesByWorkspace: {},
  filePathsByWorkspace: {},
  directoriesByWorkspace: {},
  diskUsageByWorkspace: {},
  hoverPreviewWorkspaceId: null,
  searchQuery: '',
  lifecycleFilter: 'all',
  agentViewByWorkspace: {},
};

export const workspaceStore = createStore<WorkspaceState>(initialState, 'workspaceStore');

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Try again.';
}

function createTab(kind: WorkspaceTabKind): WorkspaceTab {
  return {
    id: kind,
    kind,
    label: WORKSPACE_TAB_LABELS[kind],
    closeable: kind !== 'chat' && kind !== 'changes' && kind !== 'pr',
    pinned: kind === 'chat' || kind === 'changes' || kind === 'pr',
  };
}

export function createDefaultTabs(workspace: WorkspaceSummary): WorkspaceTab[] {
  const tabs: WorkspaceTab[] = [createTab('changes'), createTab('terminal')];
  if (workspace.pullRequest) tabs.push(createTab('pr'));
  tabs.push(createTab('files'));
  return tabs;
}

function upsertWorkspace(state: WorkspaceState, workspace: WorkspaceSummary): Partial<WorkspaceState> {
  const exists = Boolean(state.workspacesById[workspace.id]);
  const order = exists ? state.workspaceOrder : [workspace.id, ...state.workspaceOrder];
  return {
    workspacesById: { ...state.workspacesById, [workspace.id]: workspace },
    workspaceOrder: order,
  };
}

function removeWorkspace(state: WorkspaceState, workspaceId: string): Partial<WorkspaceState> {
  const workspacesById = { ...state.workspacesById };
  delete workspacesById[workspaceId];
  const { [workspaceId]: _removed, ...rest } = state.activeTabByWorkspace;
  return {
    workspacesById,
    workspaceOrder: state.workspaceOrder.filter((id) => id !== workspaceId),
    activeWorkspaceId: state.activeWorkspaceId === workspaceId ? null : state.activeWorkspaceId,
    activeTabByWorkspace: rest,
  };
}

function ensureTabs(state: WorkspaceState, workspace: WorkspaceSummary): Partial<WorkspaceState> {
  const existing = state.tabsByWorkspace[workspace.id];
  if (existing && existing.length > 0) return {};
  const tabs = createDefaultTabs(workspace);
  return {
    tabsByWorkspace: { ...state.tabsByWorkspace, [workspace.id]: tabs },
    activeTabByWorkspace: { ...state.activeTabByWorkspace, [workspace.id]: tabs[0]?.id ?? 'changes' },
  };
}

export async function loadWorkspaces(): Promise<void> {
  if (workspaceStore.getState().isLoading) return;
  workspaceStore.setState({ isLoading: true, error: null });
  try {
    const result = await wsInvoke<{ workspaces?: WorkspaceSummary[] }>(WORKSPACE_COMMANDS.listWorkspacesAndChats, {});
    const workspaces = Array.isArray(result?.workspaces) ? result.workspaces : [];
    const workspacesById: Record<string, WorkspaceSummary> = {};
    for (const workspace of workspaces) workspacesById[workspace.id] = workspace;
    workspaceStore.setState({
      workspacesById,
      workspaceOrder: workspaces.map((workspace) => workspace.id),
      hasLoaded: true,
      isLoading: false,
      error: null,
    });
  } catch (error) {
    workspaceStore.setState({ isLoading: false, hasLoaded: true, error: errorMessage(error) });
  }
}

export async function refreshWorkspace(workspaceId: string): Promise<void> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.getWorkspace, { workspace_id: workspaceId });
    if (!result?.workspace) return;
    workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
  }
}

export async function openWorkspace(workspaceId: string, tabKind?: WorkspaceTabKind): Promise<void> {
  workspaceStore.setState({ activeWorkspaceId: workspaceId });
  const state = workspaceStore.getState();
  if (!state.workspacesById[workspaceId]) await refreshWorkspace(workspaceId);
  const workspace = workspaceStore.getState().workspacesById[workspaceId];
  if (!workspace) return;
  workspaceStore.setState((current) => ensureTabs(current, workspace));
  if (tabKind) openTab(workspaceId, tabKind);
  void loadWorkspaceChanges(workspaceId);
  void loadWorkspaceFiles(workspaceId);
}

export async function createWorkspace(params: {
  name?: string;
  repository_id?: string | null;
  workspace_type?: WorkspaceType;
  base_branch?: string | null;
}): Promise<WorkspaceSummary | null> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.createWorkspace, { ...params });
    if (!result?.workspace) return null;
    workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    return result.workspace;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return null;
  }
}

export async function archiveWorkspace(workspaceId: string, deleteWorktree = false): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.archiveWorkspace, { workspace_id: workspaceId, delete_worktree: deleteWorktree });
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function restoreWorkspace(workspaceId: string): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.restoreWorkspace, { workspace_id: workspaceId });
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function deleteWorkspace(workspaceId: string): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.deleteWorkspace, { workspace_id: workspaceId, force_remote_delete: true });
    workspaceStore.setState((state) => removeWorkspace(state, workspaceId));
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function renameWorkspace(workspaceId: string, name: string): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.renameWorkspace, { workspace_id: workspaceId, name });
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function renameWorkspaceBranch(workspaceId: string, name: string): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.renameWorkspaceBranch, { workspace_id: workspaceId, name });
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function setComparisonBase(workspaceId: string, baseBranch: string): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.setWorkspaceComparisonBase, { workspace_id: workspaceId, base_branch: baseBranch });
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function setWorkspacePinned(workspaceId: string, pinned: boolean): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.setWorkspacePinned, { workspace_id: workspaceId, pinned });
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

function normalizeGitFileStatus(status: unknown): WorkspaceChangedFile['status'] {
  switch (status) {
    case 'added':
    case 'deleted':
    case 'renamed':
    case 'untracked':
    case 'copied':
      return status;
    default:
      return 'modified';
  }
}

function normalizeChangesSnapshot(workspaceId: string, result: Record<string, unknown>): WorkspaceChangesSnapshot | null {
  const resultOk = (result.result as { Ok?: Record<string, unknown> } | undefined)?.Ok;
  const payload = resultOk ?? result;
  const raw = payload.changes;
  const workspace = workspaceStore.getState().workspacesById[workspaceId];

  if (Array.isArray(raw)) {
    const files: WorkspaceChangedFile[] = raw.map((entry) => {
      const file = entry as { path?: unknown; oldPath?: unknown; status?: unknown; additions?: unknown; deletions?: unknown };
      return {
        path: typeof file.path === 'string' ? file.path : '',
        oldPath: typeof file.oldPath === 'string' ? file.oldPath : null,
        status: normalizeGitFileStatus(file.status),
        insertions: typeof file.additions === 'number' ? file.additions : 0,
        deletions: typeof file.deletions === 'number' ? file.deletions : 0,
      };
    });
    const stats = (payload.stats as { insertions?: unknown; deletions?: unknown } | undefined) ?? {};
    return {
      workspaceId,
      branch: workspace?.branch ?? '',
      baseBranch: typeof payload.baseBranch === 'string' ? payload.baseBranch : workspace?.baseBranch ?? '',
      files,
      insertions:
        typeof stats.insertions === 'number' ? stats.insertions : files.reduce((total, file) => total + file.insertions, 0),
      deletions:
        typeof stats.deletions === 'number' ? stats.deletions : files.reduce((total, file) => total + file.deletions, 0),
      updatedAt: new Date().toISOString(),
    };
  }

  if (raw && typeof raw === 'object' && Array.isArray((raw as WorkspaceChangesSnapshot).files)) {
    return raw as WorkspaceChangesSnapshot;
  }
  return null;
}

export async function loadWorkspaceChanges(workspaceId: string): Promise<void> {
  try {
    const result = await wsInvoke<Record<string, unknown>>(WORKSPACE_COMMANDS.getWorkspaceChanges, {
      workspace_id: workspaceId,
    });
    if (!result) return;
    const snapshot = normalizeChangesSnapshot(workspaceId, result);
    if (!snapshot) return;
    workspaceStore.setState((state) => ({
      changesByWorkspace: { ...state.changesByWorkspace, [workspaceId]: snapshot },
    }));
  } catch {
    return;
  }
}

export async function loadWorkspaceFiles(workspaceId: string): Promise<void> {
  try {
    const result = await wsInvoke<{ paths?: string[]; directories?: string[] }>(WORKSPACE_COMMANDS.listWorkspaceFilePaths, {
      workspace_id: workspaceId,
    });
    workspaceStore.setState((state) => ({
      filePathsByWorkspace: { ...state.filePathsByWorkspace, [workspaceId]: result?.paths ?? [] },
      directoriesByWorkspace: { ...state.directoriesByWorkspace, [workspaceId]: result?.directories ?? [] },
    }));
  } catch {
    return;
  }
}

export async function loadDiskUsage(workspaceIds: string[]): Promise<void> {
  if (workspaceIds.length === 0) return;
  try {
    const result = await wsInvoke<{ usage?: WorkspaceDiskUsage[] }>(WORKSPACE_COMMANDS.getWorkspaceDiskUsage, {
      workspace_ids: workspaceIds,
    });
    const usage = result?.usage ?? [];
    workspaceStore.setState((state) => {
      const diskUsageByWorkspace = { ...state.diskUsageByWorkspace };
      for (const entry of usage) diskUsageByWorkspace[entry.workspaceId] = entry;
      return { diskUsageByWorkspace };
    });
  } catch {
    return;
  }
}

export function selectWorkspace(workspaceId: string | null): void {
  workspaceStore.setState({ activeWorkspaceId: workspaceId });
}

export function openRightPanel(): void {
  workspaceStore.setState({ isRightPanelOpen: true });
}

export function closeRightPanel(): void {
  workspaceStore.setState({ isRightPanelOpen: false });
}

export function toggleRightPanel(): void {
  workspaceStore.setState((state) => ({ isRightPanelOpen: !state.isRightPanelOpen }));
}

export function setSplitRatio(ratio: number): void {
  const clamped = Math.min(WORKSPACE_RIGHT_PANEL_MAX_RATIO, Math.max(WORKSPACE_RIGHT_PANEL_MIN_RATIO, ratio));
  workspaceStore.setState({ splitRatio: clamped });
}

export function openTab(workspaceId: string, kind: WorkspaceTabKind): void {
  workspaceStore.setState((state) => {
    const tabs = state.tabsByWorkspace[workspaceId] ?? [];
    const existing = tabs.find((tab) => tab.kind === kind);
    const tab = existing ?? createTab(kind);
    const nextTabs = existing ? tabs : [...tabs, tab];
    return {
      tabsByWorkspace: { ...state.tabsByWorkspace, [workspaceId]: nextTabs },
      activeTabByWorkspace: { ...state.activeTabByWorkspace, [workspaceId]: tab.id },
      isRightPanelOpen: true,
    };
  });
}

export function closeTab(workspaceId: string, tabId: string): void {
  workspaceStore.setState((state) => {
    const tabs = state.tabsByWorkspace[workspaceId] ?? [];
    const target = tabs.find((tab) => tab.id === tabId);
    if (!target || !target.closeable) return {};
    const index = tabs.indexOf(target);
    const nextTabs = tabs.filter((tab) => tab.id !== tabId);
    const activeTabId = state.activeTabByWorkspace[workspaceId];
    const nextActive =
      activeTabId === tabId ? (nextTabs[Math.min(index, nextTabs.length - 1)]?.id ?? '') : activeTabId ?? '';
    return {
      tabsByWorkspace: { ...state.tabsByWorkspace, [workspaceId]: nextTabs },
      activeTabByWorkspace: { ...state.activeTabByWorkspace, [workspaceId]: nextActive },
    };
  });
}

export function setActiveTab(workspaceId: string, tabId: string): void {
  workspaceStore.setState((state) => ({
    activeTabByWorkspace: { ...state.activeTabByWorkspace, [workspaceId]: tabId },
  }));
}

export function setAgentView(workspaceId: string, view: 'conversation' | 'changes'): void {
  workspaceStore.setState((state) => ({
    agentViewByWorkspace: { ...state.agentViewByWorkspace, [workspaceId]: view },
  }));
}

export function setHoverPreviewWorkspaceId(workspaceId: string | null): void {
  workspaceStore.setState({ hoverPreviewWorkspaceId: workspaceId });
}

export function setWorkspaceSearchQuery(searchQuery: string): void {
  workspaceStore.setState({ searchQuery });
}

export function setLifecycleFilter(lifecycleFilter: WorkspaceLifecycleFilter): void {
  workspaceStore.setState({ lifecycleFilter });
}

export function applyWorkspaceEvent(event: { type: string; [key: string]: unknown }): void {
  switch (event.type) {
    case WORKSPACE_EVENTS.created:
    case WORKSPACE_EVENTS.changed: {
      const workspace = event.workspace as WorkspaceSummary | undefined;
      if (!workspace || typeof workspace.id !== 'string') return;
      workspaceStore.setState((state) => upsertWorkspace(state, workspace));
      return;
    }
    case WORKSPACE_EVENTS.deleted:
    case WORKSPACE_EVENTS.archived: {
      const workspaceId = typeof event.workspace_id === 'string' ? event.workspace_id : '';
      if (!workspaceId) return;
      if (event.type === WORKSPACE_EVENTS.deleted) {
        workspaceStore.setState((state) => removeWorkspace(state, workspaceId));
        return;
      }
      workspaceStore.setState((state) => {
        const existing = state.workspacesById[workspaceId];
        if (!existing) return {};
        return upsertWorkspace(state, { ...existing, lifecycleStatus: 'archived', archivedAt: new Date().toISOString() });
      });
      return;
    }
    default:
      return;
  }
}

export function subscribeWorkspaceEvents(): () => void {
  return onServerEvent((event) => applyWorkspaceEvent(event));
}

export function selectWorkspaceList(state: WorkspaceState): WorkspaceSummary[] {
  const query = state.searchQuery.trim().toLowerCase();
  return state.workspaceOrder
    .map((id) => state.workspacesById[id])
    .filter((workspace): workspace is WorkspaceSummary => Boolean(workspace))
    .filter((workspace) => {
      if (state.lifecycleFilter === 'active' && isArchivedWorkspace(workspace)) return false;
      if (state.lifecycleFilter === 'archived' && !isArchivedWorkspace(workspace)) return false;
      if (!query) return true;
      return [workspace.name, workspace.branch, workspace.repositoryFullName, workspace.displayPath]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
}

export function useWorkspaceStore<U>(selector: (state: WorkspaceState) => U): U {
  return useStore(workspaceStore, selector);
}

export function useActiveWorkspace(): WorkspaceSummary | null {
  return useStore(workspaceStore, (state) => (state.activeWorkspaceId ? state.workspacesById[state.activeWorkspaceId] ?? null : null));
}
