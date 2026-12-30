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
  type WorkspaceBranchInfo,
  type WorkspaceChangesResult,
  type WorkspaceChangesSnapshot,
  type WorkspaceCommitResult,
  type WorkspaceDeleteResult,
  type WorkspaceLayout,
  type WorkspaceListFilesResult,
  type WorkspacePickDirectoryResult,
  type WorkspaceReadFileResult,
  type WorkspaceSearchResult,
  type WorkspaceSessionSummary,
  type WorkspaceSummary,
  type WorkspaceTab,
  type WorkspaceTabKind,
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
  changesByWorkspace: Record<string, WorkspaceChangesSnapshot | undefined>;
  isGitByWorkspace: Record<string, boolean>;
  hoverPreviewWorkspaceId: string | null;
  searchQuery: string;
  lifecycleFilter: WorkspaceLifecycleFilter;
  agentViewByWorkspace: Record<string, 'conversation' | 'changes'>;
  sessionsByWorkspace: Record<string, WorkspaceSessionSummary[]>;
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
  isGitByWorkspace: {},
  hoverPreviewWorkspaceId: null,
  searchQuery: '',
  lifecycleFilter: 'all',
  agentViewByWorkspace: {},
  sessionsByWorkspace: {},
};

export const workspaceStore = createStore<WorkspaceState>(initialState, 'workspaceStore');

export function workspaceErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Try again.';
}

function errorMessage(error: unknown): string {
  return workspaceErrorMessage(error);
}

function createTab(kind: WorkspaceTabKind): WorkspaceTab {
  return {
    id: kind,
    kind,
    label: WORKSPACE_TAB_LABELS[kind],
    closeable: kind !== 'files' && kind !== 'changes' && kind !== 'terminal',
    pinned: true,
  };
}

export function createDefaultTabs(workspace: WorkspaceSummary): WorkspaceTab[] {
  const tabs: WorkspaceTab[] = [createTab('files'), createTab('changes'), createTab('terminal')];
  if (workspace.pullRequest) tabs.push(createTab('pr'));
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
  const { [workspaceId]: _activeTab, ...restTabs } = state.activeTabByWorkspace;
  const { [workspaceId]: _tabs, ...restTabLists } = state.tabsByWorkspace;
  const { [workspaceId]: _changes, ...restChanges } = state.changesByWorkspace;
  const { [workspaceId]: _isGit, ...restIsGit } = state.isGitByWorkspace;
  const { [workspaceId]: _agentView, ...restAgentViews } = state.agentViewByWorkspace;
  const { [workspaceId]: _sessions, ...restSessions } = state.sessionsByWorkspace;
  return {
    workspacesById,
    workspaceOrder: state.workspaceOrder.filter((id) => id !== workspaceId),
    activeWorkspaceId: state.activeWorkspaceId === workspaceId ? null : state.activeWorkspaceId,
    tabsByWorkspace: restTabLists,
    activeTabByWorkspace: restTabs,
    changesByWorkspace: restChanges,
    isGitByWorkspace: restIsGit,
    agentViewByWorkspace: restAgentViews,
    sessionsByWorkspace: restSessions,
  };
}

interface WorkspaceDeleteSnapshot {
  workspace: WorkspaceSummary | null;
  orderIndex: number;
  activeWorkspaceId: string | null;
  tabs: WorkspaceTab[] | undefined;
  activeTabId: string | undefined;
  changes: WorkspaceChangesSnapshot | undefined;
  isGit: boolean | undefined;
  agentView: 'conversation' | 'changes' | undefined;
  sessions: WorkspaceSessionSummary[] | undefined;
}

function snapshotWorkspaceForDelete(state: WorkspaceState, workspaceId: string): WorkspaceDeleteSnapshot {
  return {
    workspace: state.workspacesById[workspaceId] ?? null,
    orderIndex: state.workspaceOrder.indexOf(workspaceId),
    activeWorkspaceId: state.activeWorkspaceId,
    tabs: state.tabsByWorkspace[workspaceId],
    activeTabId: state.activeTabByWorkspace[workspaceId],
    changes: state.changesByWorkspace[workspaceId],
    isGit: state.isGitByWorkspace[workspaceId],
    agentView: state.agentViewByWorkspace[workspaceId],
    sessions: state.sessionsByWorkspace[workspaceId],
  };
}

function restoreWorkspaceAfterFailedDelete(state: WorkspaceState, workspaceId: string, snapshot: WorkspaceDeleteSnapshot): Partial<WorkspaceState> {
  if (!snapshot.workspace) return {};
  const order = state.workspaceOrder.filter((id) => id !== workspaceId);
  const index = snapshot.orderIndex >= 0 ? Math.min(snapshot.orderIndex, order.length) : 0;
  order.splice(index, 0, workspaceId);
  return {
    workspacesById: { ...state.workspacesById, [workspaceId]: snapshot.workspace },
    workspaceOrder: order,
    activeWorkspaceId: state.activeWorkspaceId === null ? snapshot.activeWorkspaceId : state.activeWorkspaceId,
    ...(snapshot.tabs ? { tabsByWorkspace: { ...state.tabsByWorkspace, [workspaceId]: snapshot.tabs } } : {}),
    ...(snapshot.activeTabId !== undefined ? { activeTabByWorkspace: { ...state.activeTabByWorkspace, [workspaceId]: snapshot.activeTabId } } : {}),
    ...(snapshot.changes !== undefined ? { changesByWorkspace: { ...state.changesByWorkspace, [workspaceId]: snapshot.changes } } : {}),
    ...(snapshot.isGit !== undefined ? { isGitByWorkspace: { ...state.isGitByWorkspace, [workspaceId]: snapshot.isGit } } : {}),
    ...(snapshot.agentView !== undefined ? { agentViewByWorkspace: { ...state.agentViewByWorkspace, [workspaceId]: snapshot.agentView } } : {}),
    ...(snapshot.sessions !== undefined ? { sessionsByWorkspace: { ...state.sessionsByWorkspace, [workspaceId]: snapshot.sessions } } : {}),
  };
}

function ensureTabs(state: WorkspaceState, workspace: WorkspaceSummary): Partial<WorkspaceState> {
  const existing = state.tabsByWorkspace[workspace.id];
  if (existing && existing.length > 0) return {};
  const tabs = createDefaultTabs(workspace);
  return {
    tabsByWorkspace: { ...state.tabsByWorkspace, [workspace.id]: tabs },
    activeTabByWorkspace: { ...state.activeTabByWorkspace, [workspace.id]: tabs[0]?.id ?? 'files' },
  };
}

function layoutForWorkspace(workspaceId: string): WorkspaceLayout {
  const state = workspaceStore.getState();
  return {
    tabs: state.tabsByWorkspace[workspaceId] ?? [],
    activeTabId: state.activeTabByWorkspace[workspaceId] ?? null,
    splitRatio: state.splitRatio,
    isRightPanelOpen: state.isRightPanelOpen,
  };
}

function persistLayout(workspaceId: string): void {
  if (!workspaceStore.getState().workspacesById[workspaceId]) return;
  void wsInvoke(WORKSPACE_COMMANDS.saveLayout, { workspace_id: workspaceId, layout: layoutForWorkspace(workspaceId) }).catch(() => {
    // Layout persistence is best effort; the workspace stays usable without it.
  });
}

function groupSessionsByWorkspace(
  sessions: unknown,
  workspaces: WorkspaceSummary[],
): Record<string, WorkspaceSessionSummary[]> {
  const grouped: Record<string, WorkspaceSessionSummary[]> = {};
  for (const workspace of workspaces) {
    if (Array.isArray(workspace.sessionIds) || workspace.sessionCount !== undefined) {
      grouped[workspace.id] = [];
    }
  }
  const list = Array.isArray(sessions) ? sessions : [];
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null) continue;
    const raw = entry as Record<string, unknown>;
    const id = typeof raw.id === 'string' ? raw.id : '';
    const workspaceId =
      typeof raw.workspaceId === 'string' ? raw.workspaceId : typeof raw.workspace_id === 'string' ? raw.workspace_id : '';
    if (!id || !workspaceId) continue;
    const summary: WorkspaceSessionSummary = {
      id,
      ...(typeof raw.title === 'string' ? { title: raw.title } : {}),
      workspaceId,
      ...(typeof raw.workspaceName === 'string' ? { workspaceName: raw.workspaceName } : {}),
      ...(typeof raw.workspacePath === 'string' || raw.workspacePath === null ? { workspacePath: raw.workspacePath as string | null } : {}),
      ...(typeof raw.cwd === 'string' ? { cwd: raw.cwd } : {}),
      ...(typeof raw.status === 'string' ? { status: raw.status } : {}),
      isRunning: raw.isRunning === true,
      hasUnread: raw.hasUnread === true || raw.unread === true,
      pinned: raw.pinned === true,
      archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : null,
      ...(typeof raw.model === 'string' ? { model: raw.model } : {}),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    };
    const current = grouped[workspaceId] ?? [];
    current.push(summary);
    grouped[workspaceId] = current;
  }
  for (const workspace of workspaces) {
    const latest = workspace.latestSession;
    if (latest && !(grouped[workspace.id] ?? []).some((session) => session.id === latest.id)) {
      grouped[workspace.id] = [latest, ...(grouped[workspace.id] ?? [])];
    }
    (grouped[workspace.id] ?? []).sort((left, right) => {
      if (Boolean(left.pinned) !== Boolean(right.pinned)) return left.pinned ? -1 : 1;
      return right.updatedAt.localeCompare(left.updatedAt);
    });
  }
  return grouped;
}

export async function loadWorkspaces(): Promise<void> {
  if (workspaceStore.getState().isLoading) return;
  workspaceStore.setState({ isLoading: true, error: null });
  try {
    const result = await wsInvoke<{ workspaces?: WorkspaceSummary[]; sessions?: unknown[]; chats?: unknown[] }>(
      WORKSPACE_COMMANDS.listWorkspacesAndChats,
      {},
    );
    const workspaces = Array.isArray(result?.workspaces) ? result.workspaces : [];
    const workspacesById: Record<string, WorkspaceSummary> = {};
    for (const workspace of workspaces) workspacesById[workspace.id] = workspace;
    workspaceStore.setState({
      workspacesById,
      workspaceOrder: workspaces.map((workspace) => workspace.id),
      sessionsByWorkspace: groupSessionsByWorkspace(result?.sessions ?? result?.chats, workspaces),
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
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.get, { id: workspaceId });
    if (!result?.workspace) return;
    workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
  }
}

export async function openLocalWorkspace(path: string, name?: string): Promise<WorkspaceSummary | null> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.open, name ? { path, name } : { path });
    if (!result?.workspace) return null;
    workspaceStore.setState((state) => ({ ...upsertWorkspace(state, result.workspace as WorkspaceSummary), error: null }));
    return result.workspace;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return null;
  }
}

export async function openGithubWorkspace(repoFullName: string, branch?: string): Promise<WorkspaceSummary | null> {
  try {
    const params: Record<string, unknown> = { repoFullName };
    if (branch && branch.trim().length > 0) params.branch = branch.trim();
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.open, params, { timeoutMs: 16 * 60 * 1000 });
    if (!result?.workspace) return null;
    workspaceStore.setState((state) => ({ ...upsertWorkspace(state, result.workspace as WorkspaceSummary), error: null }));
    return result.workspace;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return null;
  }
}

export async function pickDirectory(path?: string): Promise<WorkspacePickDirectoryResult> {
  return wsInvoke<WorkspacePickDirectoryResult>(WORKSPACE_COMMANDS.pickDirectory, path ? { path } : {});
}

export async function openWorkspace(workspaceId: string, tabKind?: WorkspaceTabKind): Promise<void> {
  workspaceStore.setState({ activeWorkspaceId: workspaceId });
  const state = workspaceStore.getState();
  if (!state.workspacesById[workspaceId]) await refreshWorkspace(workspaceId);
  const workspace = workspaceStore.getState().workspacesById[workspaceId];
  if (!workspace) return;
  workspaceStore.setState((current) => ensureTabs(current, workspace));
  if (!workspaceStore.getState().tabsByWorkspace[workspaceId]?.length) {
    workspaceStore.setState((current) => ensureTabs(current, workspace));
  }
  try {
    const layout = await wsInvoke<{ layout?: WorkspaceLayout | null }>(WORKSPACE_COMMANDS.getLayout, { workspace_id: workspaceId });
    const stored = layout?.layout;
    if (stored) {
      workspaceStore.setState((current) => {
        const tabs = Array.isArray(stored.tabs) && stored.tabs.length > 0 ? stored.tabs : current.tabsByWorkspace[workspaceId] ?? createDefaultTabs(workspace);
        const activeTabId =
          typeof stored.activeTabId === 'string' && tabs.some((tab) => tab.id === stored.activeTabId)
            ? stored.activeTabId
            : tabs[0]?.id ?? 'files';
        return {
          tabsByWorkspace: { ...current.tabsByWorkspace, [workspaceId]: tabs },
          activeTabByWorkspace: { ...current.activeTabByWorkspace, [workspaceId]: activeTabId },
          splitRatio: typeof stored.splitRatio === 'number' ? stored.splitRatio : current.splitRatio,
          isRightPanelOpen: typeof stored.isRightPanelOpen === 'boolean' ? stored.isRightPanelOpen : current.isRightPanelOpen,
        };
      });
    }
  } catch {
    // No stored layout or layout command unavailable: default tabs stay in place.
  }
  if (tabKind) openTab(workspaceId, tabKind);
  if (workspace.isGit) void loadWorkspaceChanges(workspaceId);
}

export async function createWorkspace(params: {
  path?: string;
  repoFullName?: string;
  branch?: string;
  name?: string;
}): Promise<WorkspaceSummary | null> {
  if (params.path) return openLocalWorkspace(params.path, params.name);
  if (params.repoFullName) return openGithubWorkspace(params.repoFullName, params.branch);
  return null;
}

export async function archiveWorkspace(workspaceId: string): Promise<boolean> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.archive, { id: workspaceId });
    if (result?.workspace) workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function restoreWorkspace(workspaceId: string): Promise<boolean> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.restoreWorkspace, { workspace_id: workspaceId });
    if (result?.workspace) workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function deleteWorkspace(workspaceId: string): Promise<boolean> {
  const snapshot = snapshotWorkspaceForDelete(workspaceStore.getState(), workspaceId);
  workspaceStore.setState((state) => ({ ...removeWorkspace(state, workspaceId), error: null }));
  try {
    await wsInvoke<WorkspaceDeleteResult>(WORKSPACE_COMMANDS.deleteWorkspace, { workspace_id: workspaceId });
    return true;
  } catch (error) {
    workspaceStore.setState((state) => ({
      ...restoreWorkspaceAfterFailedDelete(state, workspaceId, snapshot),
      error: errorMessage(error),
    }));
    return false;
  }
}

export async function renameWorkspace(workspaceId: string, name: string): Promise<boolean> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.renameWorkspace, { workspace_id: workspaceId, name });
    if (result?.workspace) workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function renameWorkspaceBranch(workspaceId: string, name: string): Promise<boolean> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.renameWorkspaceBranch, { workspace_id: workspaceId, name });
    if (result?.workspace) workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function setComparisonBase(workspaceId: string, baseBranch: string): Promise<boolean> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary }>(WORKSPACE_COMMANDS.setWorkspaceComparisonBase, {
      workspace_id: workspaceId,
      base_branch: baseBranch,
    });
    if (result?.workspace) workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    void loadWorkspaceChanges(workspaceId);
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function setWorkspacePinned(workspaceId: string, pinned: boolean): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.setWorkspacePinned, { workspace_id: workspaceId, pinned });
    const existing = workspaceStore.getState().workspacesById[workspaceId];
    if (existing) workspaceStore.setState((state) => upsertWorkspace(state, { ...existing, pinned }));
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function loadWorkspaceChanges(workspaceId: string): Promise<void> {
  try {
    const result = await wsInvoke<WorkspaceChangesResult>(WORKSPACE_COMMANDS.getChanges, { id: workspaceId });
    if (!result) return;
    const isGit = result.isGit !== false;
    const snapshot = result.changes ?? null;
    workspaceStore.setState((state) => ({
      changesByWorkspace: { ...state.changesByWorkspace, [workspaceId]: snapshot ?? undefined },
      isGitByWorkspace: { ...state.isGitByWorkspace, [workspaceId]: isGit },
    }));
  } catch {
    workspaceStore.setState((state) => ({
      isGitByWorkspace: { ...state.isGitByWorkspace, [workspaceId]: false },
    }));
  }
}

export async function loadFileDiff(workspaceId: string, path: string, status?: string): Promise<string> {
  const result = await wsInvoke<{ diff?: string }>(WORKSPACE_COMMANDS.fileDiff, { id: workspaceId, path, ...(status ? { status } : {}) });
  return result?.diff ?? '';
}

export interface WorkspaceDirectoryListingResult extends WorkspaceListFilesResult {
  truncated?: boolean;
}

export async function listWorkspaceDirectory(
  workspaceId: string,
  path = '',
  options: { recursive?: boolean } = {},
): Promise<WorkspaceDirectoryListingResult> {
  return wsInvoke<WorkspaceDirectoryListingResult>(WORKSPACE_COMMANDS.listFiles, {
    id: workspaceId,
    path,
    ...(options.recursive ? { recursive: true } : {}),
  });
}

export async function readWorkspaceFile(workspaceId: string, path: string): Promise<WorkspaceReadFileResult> {
  return wsInvoke<WorkspaceReadFileResult>(WORKSPACE_COMMANDS.readFile, { id: workspaceId, path });
}

export async function writeWorkspaceFile(workspaceId: string, path: string, content: string): Promise<{ path: string; size: number }> {
  return wsInvoke<{ path: string; size: number }>(WORKSPACE_COMMANDS.writeFile, { id: workspaceId, path, content });
}

export async function deleteWorkspaceFile(workspaceId: string, path: string): Promise<void> {
  await wsInvoke(WORKSPACE_COMMANDS.deleteFile, { id: workspaceId, path });
}

export async function mkdirWorkspace(workspaceId: string, path: string): Promise<void> {
  await wsInvoke(WORKSPACE_COMMANDS.mkdir, { id: workspaceId, path });
}

export async function searchWorkspaceFiles(workspaceId: string, query: string): Promise<WorkspaceSearchResult> {
  return wsInvoke<WorkspaceSearchResult>(WORKSPACE_COMMANDS.searchFiles, { id: workspaceId, query });
}

export async function listBranches(workspaceId: string): Promise<WorkspaceBranchInfo[]> {
  const result = await wsInvoke<{ branches?: WorkspaceBranchInfo[] }>(WORKSPACE_COMMANDS.listBranches, { id: workspaceId });
  return Array.isArray(result?.branches) ? result.branches : [];
}

export async function checkoutBranch(workspaceId: string, branch: string): Promise<boolean> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary; branch?: string }>(WORKSPACE_COMMANDS.checkoutBranch, {
      id: workspaceId,
      branch,
    });
    if (result?.workspace) workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    void loadWorkspaceChanges(workspaceId);
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function createWorkspaceBranch(workspaceId: string, name: string): Promise<boolean> {
  try {
    const result = await wsInvoke<{ workspace?: WorkspaceSummary; branch?: string }>(WORKSPACE_COMMANDS.createBranch, {
      id: workspaceId,
      name,
    });
    if (result?.workspace) workspaceStore.setState((state) => upsertWorkspace(state, result.workspace as WorkspaceSummary));
    void loadWorkspaceChanges(workspaceId);
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
  }
}

export async function commitWorkspace(workspaceId: string, message: string, paths?: string[]): Promise<WorkspaceCommitResult | null> {
  try {
    const result = await wsInvoke<WorkspaceCommitResult>(WORKSPACE_COMMANDS.commit, {
      id: workspaceId,
      message,
      ...(paths && paths.length > 0 ? { paths } : {}),
    });
    void loadWorkspaceChanges(workspaceId);
    return result;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return null;
  }
}

export async function discardWorkspaceFile(workspaceId: string, path: string): Promise<boolean> {
  try {
    await wsInvoke(WORKSPACE_COMMANDS.discardFile, { id: workspaceId, path });
    void loadWorkspaceChanges(workspaceId);
    return true;
  } catch (error) {
    workspaceStore.setState({ error: errorMessage(error) });
    return false;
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
  persistLayout(workspaceId);
}

export function closeTab(workspaceId: string, tabId: string): void {
  let changed = false;
  workspaceStore.setState((state) => {
    const tabs = state.tabsByWorkspace[workspaceId] ?? [];
    const target = tabs.find((tab) => tab.id === tabId);
    if (!target || !target.closeable) return {};
    changed = true;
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
  if (changed) persistLayout(workspaceId);
}

export function setActiveTab(workspaceId: string, tabId: string): void {
  workspaceStore.setState((state) => ({
    activeTabByWorkspace: { ...state.activeTabByWorkspace, [workspaceId]: tabId },
  }));
  persistLayout(workspaceId);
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

export function sessionsForWorkspace(workspaceId: string): WorkspaceSessionSummary[] {
  return workspaceStore.getState().sessionsByWorkspace[workspaceId] ?? [];
}

export function selectSessionsByWorkspace(state: WorkspaceState): Record<string, WorkspaceSessionSummary[]> {
  return state.sessionsByWorkspace;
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
      return [workspace.name, workspace.branch, workspace.repositoryFullName, workspace.path ?? workspace.displayPath]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
}

export function selectRecentWorkspaceId(state: Pick<WorkspaceState, 'workspaceOrder' | 'workspacesById'>): string | null {
  let recent: WorkspaceSummary | null = null;
  for (const id of state.workspaceOrder) {
    const workspace = state.workspacesById[id];
    if (!workspace || isArchivedWorkspace(workspace)) continue;
    if (!recent || (workspace.lastOpenedAt ?? '') > (recent.lastOpenedAt ?? '')) recent = workspace;
  }
  return recent?.id ?? null;
}

export type MentionWorkspaceCollection =
  | readonly WorkspaceSummary[]
  | Readonly<Record<string, WorkspaceSummary>>;

export interface MentionWorkspaceSources {
  explicitWorkspaceId?: string | null;
  sessionWorkspaceId?: string | null;
  sessionWorkspacePath?: string | null;
  activeWorkspaceId?: string | null;
  recentWorkspaceId?: string | null;
}

function normalizeWorkspacePathRef(value: string): string {
  const trimmed = value.trim().replace(/\\/g, '/');
  return trimmed.length > 1 ? trimmed.replace(/\/+$/, '') : trimmed;
}

function workspaceCollectionList(workspaces: MentionWorkspaceCollection): WorkspaceSummary[] {
  return Array.isArray(workspaces) ? [...workspaces] : Object.values(workspaces);
}

export function matchWorkspaceId(candidate: string, workspaces: MentionWorkspaceCollection): string | null {
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  const list = workspaceCollectionList(workspaces);
  if (list.length === 0) return null;
  const lower = trimmed.toLowerCase();
  const byId = list.find((workspace) => workspace.id === trimmed) ?? list.find((workspace) => workspace.id.toLowerCase() === lower);
  if (byId) return byId.id;
  const normalizedCandidate = normalizeWorkspacePathRef(trimmed);
  if (normalizedCandidate.length > 0) {
    const pathValues = (workspace: WorkspaceSummary) => [workspace.path, workspace.displayPath].filter((value): value is string => typeof value === 'string');
    const exactPath = list.find((workspace) =>
      pathValues(workspace).some((value) => normalizeWorkspacePathRef(value) === normalizedCandidate),
    );
    if (exactPath) return exactPath.id;
    const lowerCandidate = normalizedCandidate.toLowerCase();
    const loosePath = list.find((workspace) =>
      pathValues(workspace).some((value) => normalizeWorkspacePathRef(value).toLowerCase() === lowerCandidate),
    );
    if (loosePath) return loosePath.id;
  }
  const byName = list.filter(
    (workspace) =>
      workspace.name.trim().toLowerCase() === lower ||
      (workspace.repositoryFullName ?? '').trim().toLowerCase() === lower,
  );
  return byName.length === 1 ? byName[0].id : null;
}

export function resolveMentionWorkspaceId(
  sources: MentionWorkspaceSources,
  workspaces?: MentionWorkspaceCollection | null,
): string | null {
  const known = workspaces ? workspaceCollectionList(workspaces) : [];
  for (const candidate of [
    sources.explicitWorkspaceId,
    sources.sessionWorkspaceId,
    sources.sessionWorkspacePath,
    sources.activeWorkspaceId,
    sources.recentWorkspaceId,
  ]) {
    if (typeof candidate !== 'string' || candidate.trim().length === 0) continue;
    const trimmed = candidate.trim();
    if (known.length > 0) {
      const matched = matchWorkspaceId(trimmed, known);
      if (matched) return matched;
      continue;
    }
    return trimmed;
  }
  return null;
}

export function useWorkspaceStore<U>(selector: (state: WorkspaceState) => U): U {
  return useStore(workspaceStore, selector);
}

export function useActiveWorkspace(): WorkspaceSummary | null {
  return useStore(workspaceStore, (state) => (state.activeWorkspaceId ? state.workspacesById[state.activeWorkspaceId] ?? null : null));
}
