import type { FileLanguageId } from './files';

export const WORKSPACE_COLLECTION = 'workspaces';

export const WORKSPACE_COMMANDS = {
  open: 'workspaces.open',
  list: 'workspaces.list',
  get: 'workspaces.get',
  close: 'workspaces.close',
  remove: 'workspaces.delete',
  archive: 'workspaces.archive',
  pickDirectory: 'workspaces.pickDirectory',
  listFiles: 'workspaces.list_files',
  readFile: 'workspaces.read_file',
  writeFile: 'workspaces.write_file',
  deleteFile: 'workspaces.delete_file',
  mkdir: 'workspaces.mkdir',
  searchFiles: 'workspaces.search_files',
  getChanges: 'workspaces.get_changes',
  fileDiff: 'workspaces.file_diff',
  listBranches: 'workspaces.list_branches',
  checkoutBranch: 'workspaces.checkout_branch',
  createBranch: 'workspaces.create_branch',
  commit: 'workspaces.commit',
  discardFile: 'workspaces.discard_file',
  saveLayout: 'save_workspace_layout',
  getLayout: 'get_workspace_layout',
  listWorkspaces: 'list_workspaces',
  listWorkspacesAndChats: 'list_workspaces_and_chats',
  listManagedWorkspaces: 'list_managed_workspaces',
  listManagedChatSessions: 'list_managed_chat_sessions',
  getWorkspace: 'get_workspace',
  createWorkspace: 'create_workspace',
  deleteWorkspace: 'delete_workspace',
  archiveWorkspace: 'archive_workspace',
  restoreWorkspace: 'restore_workspace',
  renameWorkspace: 'rename_workspace',
  renameWorkspaceBranch: 'rename_workspace_branch',
  setWorkspaceComparisonBase: 'set_workspace_comparison_base',
  setWorkspacePinned: 'set_workspace_pinned',
  retryWorkspaceInit: 'retry_workspace_init',
  runWorkspaceSetup: 'run_workspace_setup',
  getWorkspaceChanges: 'get_workspace_changes',
  getWorkspaceDiskUsage: 'get_workspace_disk_usage',
  listWorkspaceFilePaths: 'list_workspace_file_paths',
  listWorkspaceDirectory: 'list_workspace_directory',
  readWorkspaceFileByPath: 'read_workspace_file_by_path',
  repairWorkspaceDiff: 'repair_workspace_diff',
  downloadWorkspaceEntry: 'download_workspace_entry',
  cancelWorkspaceDownload: 'cancel_workspace_download',
  readWorkspaceTextFile: 'read_workspace_text_file',
  writeWorkspaceTextFile: 'write_workspace_text_file',
  deleteWorkspaceFile: 'delete_workspace_file',
  searchWorkspaceFiles: 'search_workspace_files',
  commitWorkspaceFiles: 'commit_workspace_files',
  createWorkspaceFile: 'create_workspace_file',
  createWorkspaceDirectory: 'create_workspace_directory',
  discardWorkspaceFileChanges: 'discard_workspace_file_changes',
  subscribeWorkspaceChanges: 'subscribe_workspace_changes',
  unsubscribeWorkspaceChanges: 'unsubscribe_workspace_changes',
} as const;

export type WorkspaceCommandName = (typeof WORKSPACE_COMMANDS)[keyof typeof WORKSPACE_COMMANDS];

export const WORKSPACE_EVENTS = {
  created: 'workspace_created',
  deleted: 'workspace_deleted',
  archived: 'workspace_archived',
  changed: 'workspace_changed',
  ready: 'workspace_ready',
  failed: 'workspace_failed',
  initProgress: 'workspace_init_progress',
  fileDraftsSaved: 'workspace_file_drafts_saved',
  reused: 'workspace_reused',
  worktreeMissing: 'workspace_worktree_missing',
} as const;

export type WorkspaceType = 'worktree' | 'branch' | 'folder' | 'cloud';

export type WorkspaceLifecycleStatus = 'loading' | 'creating' | 'ready' | 'failed' | 'archived';

export type WorkspaceExecutionLocation = 'local' | 'remote' | 'cloud';

export type WorkspacePullRequestState = 'open' | 'draft' | 'merged' | 'closed';

export interface WorkspacePullRequestSummary {
  number: number;
  title: string;
  url: string;
  state: WorkspacePullRequestState;
  provider?: string;
  repositoryFullName?: string;
  checksStatus?: 'success' | 'failure' | 'pending' | 'neutral';
  insertions?: number;
  deletions?: number;
  filesChanged?: number;
}

export interface WorkspaceSessionSummary {
  id: string;
  title?: string;
  workspaceId: string;
  workspaceName?: string;
  workspacePath?: string | null;
  cwd?: string;
  status?: string;
  isRunning?: boolean;
  hasUnread?: boolean;
  pinned?: boolean;
  archivedAt?: string | null;
  model?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  /** Absolute local directory backing this workspace. */
  path?: string;
  isGit?: boolean;
  remoteUrl?: string | null;
  lastOpenedAt?: string | null;
  workspaceType: WorkspaceType;
  lifecycleStatus: WorkspaceLifecycleStatus;
  isInitialized: boolean;
  displayPath: string;
  repositoryId?: string | null;
  repositoryOwner?: string | null;
  repositoryName?: string | null;
  repositoryFullName?: string | null;
  baseBranch?: string | null;
  branch?: string | null;
  parentWorkspaceId?: string | null;
  sessionId?: string | null;
  projectId?: string | null;
  hostId?: string | null;
  executionLocation?: WorkspaceExecutionLocation;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  pinned?: boolean;
  unread?: boolean;
  needsInput?: boolean;
  worktreeMissing?: boolean;
  agentMergeEnabled?: boolean;
  pullRequest?: WorkspacePullRequestSummary | null;
  statusText?: string | null;
  sessionIds?: string[];
  sessionCount?: number;
  latestSession?: WorkspaceSessionSummary | null;
}

export interface WorkspaceListResult {
  workspaces: WorkspaceSummary[];
  sessions?: WorkspaceSessionSummary[];
}

export interface WorkspaceAndChatsResult extends WorkspaceListResult {
  chats: WorkspaceSessionSummary[];
}

export interface WorkspaceGetResult {
  workspace: WorkspaceSummary;
  session: WorkspaceSessionSummary | null;
}

export type WorkspaceChangedFileStatus = 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' | 'copied';

export interface WorkspaceChangedFile {
  path: string;
  oldPath?: string | null;
  status: WorkspaceChangedFileStatus;
  insertions: number;
  deletions: number;
  binary?: boolean;
  hidden?: boolean;
  gitIgnored?: boolean;
}

export interface WorkspaceChangesSnapshot {
  workspaceId: string;
  branch: string;
  baseBranch: string;
  files: WorkspaceChangedFile[];
  insertions: number;
  deletions: number;
  updatedAt: string;
}

export interface WorkspaceDiskUsage {
  workspaceId: string;
  filesBytes: number;
  chatBytes: number;
  totalBytes: number;
}

export interface WorkspaceFileEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size?: number;
}

export interface WorkspaceCreateParams {
  kind?: 'repository' | 'chat' | 'project';
  repository_id?: string | null;
  name?: string;
  workspace_type?: WorkspaceType;
  base_branch?: string | null;
  parent_workspace_id?: string | null;
  existing_workspace_id?: string | null;
}

export type WorkspaceTabKind =
  | 'chat'
  | 'changes'
  | 'pr'
  | 'overview'
  | 'library'
  | 'automations'
  | 'terminal'
  | 'browser'
  | 'cloud-computer'
  | 'files'
  | 'side-chat'
  | 'gists'
  | 'plan'
  | 'my-work'
  | 'insights'
  | 'artifacts'
  | 'canvas';

export interface WorkspaceTab {
  id: string;
  kind: WorkspaceTabKind;
  label: string;
  icon?: string;
  closeable: boolean;
  pinned?: boolean;
}

export interface WorkspacePanelAddItem {
  id: string;
  label: string;
  value: string;
  disabledDescription?: string;
}

/** Built-in entries of the original "Add to panel" searchable menu (label + search value). */
export const WORKSPACE_ADD_TO_PANEL_ITEMS: WorkspacePanelAddItem[] = [
  { id: 'right-panel-add-overview', label: 'Overview', value: 'overview agents delegated work add tab' },
  { id: 'right-panel-add-library', label: 'Library', value: 'library shared context outputs sources add tab' },
  { id: 'right-panel-add-automations', label: 'Automations', value: 'routines automations schedules recurring add tab' },
  { id: 'right-panel-add-changes', label: 'Changes', value: 'changes diff delegated work add tab' },
  { id: 'right-panel-add-terminal', label: 'Terminal', value: 'terminal shell add tab' },
  { id: 'right-panel-add-browser', label: 'Browser', value: 'browser web preview add tab' },
  { id: 'right-panel-add-cloud-computer', label: 'Cloud Computer', value: 'cloud computer desktop sandbox screen add tab' },
  { id: 'right-panel-add-files', label: 'Files', value: 'files file tree browse add tab' },
  { id: 'right-panel-add-side-chat', label: 'Side chat', value: 'side chat conversation add tab' },
  { id: 'right-panel-add-gists', label: 'Gists', value: 'gists gist snippets github add tab' },
  { id: 'right-panel-add-plan', label: 'Plan', value: 'plan todos checklist tasks add tab' },
  { id: 'right-panel-add-my-work', label: 'My work', value: 'my work issues pull requests inbox add tab' },
  { id: 'right-panel-add-insights', label: 'Insights', value: 'insights session timeline tool time add tab' },
];

export const WORKSPACE_ADD_TO_PANEL_PLACEHOLDER = 'Add to panel…';
export const WORKSPACE_ADD_TO_PANEL_LABEL = 'Add to panel';
export const WORKSPACE_ADD_TO_PANEL_GROUPS = ['Built-in', 'Installed extensions', 'Discover more', 'Side chats'] as const;

export const WORKSPACE_ADD_TO_PANEL_DISCOVER = [
  { id: 'right-panel-create-canvas', label: 'Create a canvas' },
  { id: 'right-panel-discover-canvases', label: 'Discover more canvases' },
] as const;

export const WORKSPACE_TAB_KIND_TO_ADD_ITEM: Record<string, string> = {
  overview: 'right-panel-add-overview',
  library: 'right-panel-add-library',
  automations: 'right-panel-add-automations',
  changes: 'right-panel-add-changes',
  terminal: 'right-panel-add-terminal',
  browser: 'right-panel-add-browser',
  'cloud-computer': 'right-panel-add-cloud-computer',
  files: 'right-panel-add-files',
  'side-chat': 'right-panel-add-side-chat',
  gists: 'right-panel-add-gists',
  plan: 'right-panel-add-plan',
  'my-work': 'right-panel-add-my-work',
  insights: 'right-panel-add-insights',
};

export const WORKSPACE_TAB_LABELS: Record<WorkspaceTabKind, string> = {
  chat: 'Chat',
  changes: 'Changes',
  pr: 'PR',
  overview: 'Overview',
  library: 'Library',
  automations: 'Automations',
  terminal: 'Terminal',
  browser: 'Browser',
  'cloud-computer': 'Cloud Computer',
  files: 'Files',
  'side-chat': 'Side chat',
  gists: 'Gists',
  plan: 'Plan',
  'my-work': 'My work',
  insights: 'Insights',
  artifacts: 'Artifacts',
  canvas: 'Canvas',
};

export const WORKSPACE_TAB_ADDABLE_KINDS: WorkspaceTabKind[] = [
  'overview',
  'library',
  'automations',
  'changes',
  'terminal',
  'browser',
  'cloud-computer',
  'files',
  'side-chat',
  'gists',
  'plan',
  'my-work',
  'insights',
];

export const WORKSPACE_STATUS_LABELS: Record<WorkspaceLifecycleStatus, string> = {
  loading: 'Loading',
  creating: 'Creating',
  ready: 'Ready',
  failed: 'Error',
  archived: 'Archived',
};

export const WORKSPACE_TYPE_LABELS: Record<WorkspaceType, string> = {
  worktree: 'Worktree',
  branch: 'Branch',
  folder: 'Folder',
  cloud: 'Cloud',
};

export const WORKSPACE_PR_STATE_LABELS: Record<WorkspacePullRequestState, string> = {
  open: 'Open',
  draft: 'Draft',
  merged: 'Merged',
  closed: 'Closed',
};

export const WORKSPACE_DEFAULT_SPLIT_RATIO = 0.38;
export const WORKSPACE_DEFAULT_RIGHT_PANEL_WIDTH = 38;
export const WORKSPACE_RIGHT_PANEL_MIN_RATIO = 0.2;
export const WORKSPACE_RIGHT_PANEL_MAX_RATIO = 0.75;

export const WORKSPACE_EMPTY_CHANGES_TEXT = 'No changesets yet. The agent has not produced edits for this session.';
export const WORKSPACE_NO_CHANGES_TEXT = 'No changes yet';
export const WORKSPACE_ARCHIVED_NOTICE = 'This session is archived. Restore it to continue working on it.';
export const WORKSPACE_SESSIONS_EMPTY_TITLE = 'No sessions yet';
export const WORKSPACE_SESSIONS_EMPTY_DESCRIPTION = 'Sessions you open will appear here.';
export const WORKSPACE_PREPARING_SESSION_TEXT = 'Preparing session…';
export const WORKSPACE_INITIALIZATION_FAILED_TEXT = 'Initialization failed';
export const WORKSPACE_SESSION_ACTIONS_LABEL = 'Session actions';
export const WORKSPACE_ARCHIVE_SESSION_LABEL = 'Archive session';
export const WORKSPACE_RESTORE_LABEL = 'Restore';
export const WORKSPACE_LOADING_FILES_TEXT = 'Loading files…';
export const WORKSPACE_NO_FILES_TEXT = 'No files found';
export const WORKSPACE_SESSIONS_LOADING_TEXT = 'Loading sessions…';
export const WORKSPACE_SESSIONS_NO_RESULTS_TITLE = 'No sessions found';
export const WORKSPACE_SESSIONS_NO_RESULTS_DESCRIPTION = 'Try a different search or adjust your filters.';
export const WORKSPACE_SESSIONS_SHOW_ALL_LABEL = 'Show all sessions';
export const WORKSPACE_SEARCH_SESSIONS_LABEL = 'Search sessions';
export const WORKSPACE_SEARCH_SESSIONS_PLACEHOLDER = 'Search…';
export const WORKSPACE_WHERE_TO_WORK_LABEL = 'Where to work';
export const WORKSPACE_NEW_WORKTREE_LABEL = 'New worktree';
export const WORKSPACE_CURRENT_CHECKOUT_LABEL = 'Current checkout';
export const WORKSPACE_CHECKOUT_BRANCH_LABEL = 'Checkout branch';
export const WORKSPACE_BASE_BRANCH_LABEL = 'Base branch';
export const WORKSPACE_KEEP_CURRENT_BRANCH_LABEL = 'Keep current branch';
export const WORKSPACE_DEFAULT_COMPARISON_LABEL = 'Default comparison';
export const WORKSPACE_CLONED_TO_COMPUTER_TEXT = 'Repository cloned to this computer.';

export function isArchivedWorkspace(workspace: WorkspaceSummary | null | undefined): boolean {
  if (!workspace) return false;
  return workspace.lifecycleStatus === 'archived' || Boolean(workspace.archivedAt);
}

export function workspaceDisplayName(workspace: WorkspaceSummary): string {
  return workspace.name.trim().length > 0 ? workspace.name : 'Untitled session';
}

export function workspacePrBadgeLabel(workspace: WorkspaceSummary): string | null {
  const pr = workspace.pullRequest;
  if (!pr) return null;
  if (typeof pr.number === 'number' && pr.number > 0) return `#${pr.number}`;
  return 'Pull request';
}

export function formatWorkspaceBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export interface WorkspaceOpenParams {
  path?: string;
  repoFullName?: string;
  branch?: string;
  name?: string;
}

export interface WorkspaceDirectoryChoice {
  name: string;
  path: string;
}

export interface WorkspacePickDirectoryResult {
  path: string;
  parent: string | null;
  roots: WorkspaceDirectoryChoice[];
  directories: WorkspaceDirectoryChoice[];
}

export const WORKSPACE_PICK_LOCAL_FOLDER_COMMAND = 'pick_local_folder';

export interface WorkspacePickLocalFolderParams {
  title?: string;
  initialPath?: string;
}

export interface WorkspacePickLocalFolderResult {
  path: string | null;
  cancelled: boolean;
  error?: string;
}

export interface WorkspaceListFilesResult {
  path: string;
  entries: WorkspaceFileEntry[];
}

export interface WorkspaceReadFileResult {
  path: string;
  content: string;
  size: number;
  binary: boolean;
  truncated: boolean;
  language: FileLanguageId;
}

export interface WorkspaceWriteFileResult {
  path: string;
  size: number;
}

export interface WorkspaceSearchMatch {
  path: string;
  name: string;
  kind: 'file' | 'directory';
}

export interface WorkspaceSearchResult {
  query: string;
  matches: WorkspaceSearchMatch[];
}

export interface WorkspaceChangesResult {
  changes: WorkspaceChangesSnapshot;
  isGit: boolean;
}

export interface WorkspaceFileDiffResult {
  path: string;
  diff: string;
}

export interface WorkspaceBranchInfo {
  name: string;
  current: boolean;
}

export interface WorkspaceListBranchesResult {
  branches: WorkspaceBranchInfo[];
  current: string | null;
}

export interface WorkspaceCommitResult {
  hash: string;
  message: string;
  output: string;
}

export interface WorkspaceLayout {
  tabs?: WorkspaceTab[];
  activeTabId?: string | null;
  splitRatio?: number;
  isRightPanelOpen?: boolean;
}

/**
 * Result of `delete_workspace` / `workspaces.delete`.
 * The backend only removes the record; the directory on disk is never touched.
 * Sessions that belonged to the workspace are kept and detached (their `workspaceId` is cleared),
 * mirroring the original app where deleting a session keeps history and the folder stays on the machine.
 */
export interface WorkspaceDeleteResult {
  workspace_id: string;
  workspaceId: string;
  name: string;
  deleted: true;
  /** Sessions detached from the deleted workspace (ids, order preserved). */
  detachedSessionIds: string[];
  detachedSessionCount: number;
  /** Always false: the workspace folder is not removed from the machine. */
  filesDeleted: false;
}

/**
 * Confirmation shown before a workspace is removed, following the original "Remove repository" wording:
 * the folder stays on the machine, only the workspace record goes away.
 */
export interface WorkspaceDeleteConfirmation {
  title: string;
  body: string;
  actionLabel: string;
  description: string;
  danger: true;
  detachedSessionCount: number;
  affectsSessions: boolean;
}

export const WORKSPACE_DELETE_NOTE = 'The folder on your machine is not removed.';
export const WORKSPACE_DELETE_TITLE = 'Remove workspace?';
export const WORKSPACE_DELETE_ACTION_LABEL = 'Remove workspace';

export function workspaceDeleteDetachedSessionCount(workspace: WorkspaceSummary | null | undefined): number {
  if (!workspace) return 0;
  if (typeof workspace.sessionCount === 'number') return Math.max(0, workspace.sessionCount);
  if (Array.isArray(workspace.sessionIds)) return workspace.sessionIds.length;
  return workspace.sessionId ? 1 : 0;
}

export function workspaceDeleteAffectsSessions(workspace: WorkspaceSummary | null | undefined): boolean {
  return workspaceDeleteDetachedSessionCount(workspace) > 0;
}

export function buildWorkspaceDeleteConfirmation(
  workspace: Pick<WorkspaceSummary, 'name' | 'displayPath' | 'sessionId' | 'sessionIds' | 'sessionCount'> & {
    path?: string;
  },
): WorkspaceDeleteConfirmation {
  const detachedSessionCount = workspaceDeleteDetachedSessionCount(workspace as WorkspaceSummary);
  const path = workspace.path ?? workspace.displayPath;
  const sessionsLine =
    detachedSessionCount === 1
      ? 'Its 1 session is kept and shown outside this workspace.'
      : detachedSessionCount > 1
        ? `Its ${detachedSessionCount} sessions are kept and shown outside this workspace.`
        : '';
  const body = [
    `Removes ${workspace.name} from the sidebar. ${WORKSPACE_DELETE_NOTE} (${path})`,
    sessionsLine,
  ]
    .filter((part) => part.length > 0)
    .join(' ');
  return {
    title: WORKSPACE_DELETE_TITLE,
    body,
    actionLabel: WORKSPACE_DELETE_ACTION_LABEL,
    description: WORKSPACE_DELETE_NOTE,
    danger: true,
    detachedSessionCount,
    affectsSessions: detachedSessionCount > 0,
  };
}
