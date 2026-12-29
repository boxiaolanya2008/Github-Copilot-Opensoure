export const WORKSPACE_COLLECTION = 'workspaces';

export const WORKSPACE_COMMANDS = {
  listWorkspaces: 'list_workspaces',
  listWorkspacesAndChats: 'list_workspaces_and_chats',
  listManagedWorkspaces: 'list_managed_workspaces',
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

export interface WorkspaceSummary {
  id: string;
  name: string;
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
}

export interface WorkspaceListResult {
  workspaces: WorkspaceSummary[];
}

export interface WorkspaceAndChatsResult extends WorkspaceListResult {
  chats: unknown[];
}

export interface WorkspaceGetResult {
  workspace: WorkspaceSummary;
  session: null;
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
