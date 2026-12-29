export const WORKSPACE_LAYOUT_VERSION = 1;
export const DEFAULT_RIGHT_PANEL_WIDTH_PERCENT = 38;
export const MIN_RIGHT_PANEL_WIDTH_PERCENT = 20;
export const MAX_RIGHT_PANEL_WIDTH_PERCENT = 80;

export const WORKSPACE_STATUSES = ['draft', 'provisioning', 'ready', 'missing', 'archived', 'closed'] as const;
export type WorkspaceStatus = (typeof WORKSPACE_STATUSES)[number];

export const WORKSPACE_TAB_KINDS = [
  'chat',
  'agent',
  'changes',
  'files',
  'terminal',
  'browser',
  'canvas',
  'pullRequest',
  'issue',
  'artifact',
  'insights',
] as const;
export type WorkspaceTabKind = (typeof WORKSPACE_TAB_KINDS)[number];

export const WORKSPACE_DRAWER_KINDS = ['pullRequest', 'agentMerge', 'changes'] as const;
export type WorkspaceDrawerKind = (typeof WORKSPACE_DRAWER_KINDS)[number];

export type WorkspaceStatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent';

export interface WorkspaceTab {
  id: string;
  kind: WorkspaceTabKind;
  label: string;
  title?: string;
  description?: string;
  closable: boolean;
  pinned?: boolean;
  preview?: boolean;
  sessionId?: string;
  terminalId?: string;
  filePath?: string;
  referenceNumber?: number;
  canvasId?: string;
}

export interface WorkspacePaneState {
  tabs: WorkspaceTab[];
  activeTabId: string | null;
}

export interface WorkspaceRightPanelState extends WorkspacePaneState {
  open: boolean;
  widthPercent: number;
}

export interface WorkspaceRightDrawerState {
  open: boolean;
  kind: WorkspaceDrawerKind;
  pullRequestNumber?: number;
  title?: string;
  agentMergeEnabled?: boolean;
}

export interface WorkspaceLayout {
  version: number;
  primary: WorkspacePaneState;
  rightPanel: WorkspaceRightPanelState;
  rightDrawer: WorkspaceRightDrawerState;
  tabOrder: string[];
}

export interface Workspace {
  id: string;
  repositoryId: string;
  name: string;
  branch: string;
  path: string;
  status: WorkspaceStatus;
  layout: WorkspaceLayout;
  createdAt: string;
}

export interface WorkspaceDiffStats {
  insertions: number;
  deletions: number;
}

export interface WorkspaceOpenParams {
  repoId: string;
  branch?: string;
}

export interface WorkspaceUpdatePatch {
  name?: string;
  branch?: string;
  path?: string;
  status?: WorkspaceStatus;
  layout?: WorkspaceLayout;
}

export interface WorkspaceSaveLayoutParams {
  id: string;
  layout: WorkspaceLayout;
}

export interface WorkspaceChangedEvent {
  type: 'opened' | 'closed' | 'updated' | 'layout';
  workspace: Workspace;
}

export interface WorkspaceTabOption {
  kind: WorkspaceTabKind;
  label: string;
  description: string;
}

export const WORKSPACE_ADD_TAB_OPTIONS: WorkspaceTabOption[] = [
  { kind: 'chat', label: 'Chat', description: 'Start a new agent conversation in this workspace' },
  { kind: 'changes', label: 'Changes', description: 'Review uncommitted and branch changes' },
  { kind: 'files', label: 'Files', description: 'Browse and preview workspace files' },
  { kind: 'terminal', label: 'Terminal', description: 'Run commands in a workspace terminal' },
  { kind: 'browser', label: 'Browser', description: 'Preview the running application' },
  { kind: 'canvas', label: 'Canvas', description: 'Open a canvas artifact' },
  { kind: 'insights', label: 'Insights', description: 'Workspace activity and metrics' },
];

const TAB_KIND_LABELS: Record<WorkspaceTabKind, string> = {
  chat: 'Chat',
  agent: 'Agent',
  changes: 'Changes',
  files: 'Files',
  terminal: 'Terminal',
  browser: 'Browser',
  canvas: 'Canvas',
  pullRequest: 'Pull request',
  issue: 'Issue',
  artifact: 'Artifact',
  insights: 'Insights',
};

const TAB_KIND_GLYPHS: Record<WorkspaceTabKind, string> = {
  chat: '✦',
  agent: '◈',
  changes: '±',
  files: '▤',
  terminal: '>_',
  browser: '◎',
  canvas: '▦',
  pullRequest: '⇄',
  issue: '◉',
  artifact: '◇',
  insights: '∿',
};

const STATUS_LABELS: Record<WorkspaceStatus, string> = {
  draft: 'Draft',
  provisioning: 'Provisioning',
  ready: 'Ready',
  missing: 'Missing worktree',
  archived: 'Archived',
  closed: 'Closed',
};

const STATUS_TONES: Record<WorkspaceStatus, WorkspaceStatusTone> = {
  draft: 'neutral',
  provisioning: 'warning',
  ready: 'success',
  missing: 'danger',
  archived: 'neutral',
  closed: 'neutral',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function newTabId(kind: WorkspaceTabKind): string {
  const suffix =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `tab-${kind}-${suffix}`;
}

export function isWorkspaceStatus(value: unknown): value is WorkspaceStatus {
  return typeof value === 'string' && (WORKSPACE_STATUSES as readonly string[]).includes(value);
}

export function isWorkspaceTabKind(value: unknown): value is WorkspaceTabKind {
  return typeof value === 'string' && (WORKSPACE_TAB_KINDS as readonly string[]).includes(value);
}

export function isWorkspaceDrawerKind(value: unknown): value is WorkspaceDrawerKind {
  return typeof value === 'string' && (WORKSPACE_DRAWER_KINDS as readonly string[]).includes(value);
}

export function workspaceTabKindLabel(kind: WorkspaceTabKind): string {
  return TAB_KIND_LABELS[kind];
}

export function workspaceTabKindGlyph(kind: WorkspaceTabKind): string {
  return TAB_KIND_GLYPHS[kind];
}

export function workspaceStatusLabel(status: WorkspaceStatus): string {
  return STATUS_LABELS[status];
}

export function workspaceStatusTone(status: WorkspaceStatus): WorkspaceStatusTone {
  return STATUS_TONES[status];
}

export function isWorkspaceClosed(workspace: Pick<Workspace, 'status'>): boolean {
  return workspace.status === 'closed' || workspace.status === 'archived';
}

export function isWorkspaceTabClosableByDefault(kind: WorkspaceTabKind): boolean {
  return kind !== 'chat' && kind !== 'changes';
}

export function createWorkspaceTab(kind: WorkspaceTabKind, overrides: Partial<WorkspaceTab> = {}): WorkspaceTab {
  return {
    id: newTabId(kind),
    kind,
    label: workspaceTabKindLabel(kind),
    closable: isWorkspaceTabClosableByDefault(kind),
    ...overrides,
  };
}

export function createDefaultWorkspaceLayout(): WorkspaceLayout {
  const chatTab = createWorkspaceTab('chat', { id: 'tab-chat', label: 'Chat', closable: false, pinned: true });
  const changesTab = createWorkspaceTab('changes', { id: 'tab-changes', label: 'Changes', closable: false, pinned: true });
  const filesTab = createWorkspaceTab('files', { id: 'tab-files', label: 'Files' });
  return {
    version: WORKSPACE_LAYOUT_VERSION,
    primary: {
      tabs: [chatTab, changesTab, filesTab],
      activeTabId: chatTab.id,
    },
    rightPanel: {
      open: false,
      tabs: [],
      activeTabId: null,
      widthPercent: DEFAULT_RIGHT_PANEL_WIDTH_PERCENT,
    },
    rightDrawer: {
      open: false,
      kind: 'pullRequest',
      agentMergeEnabled: false,
    },
    tabOrder: [chatTab.id, changesTab.id, filesTab.id],
  };
}

function normalizeTab(raw: unknown): WorkspaceTab | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null;
  if (!isWorkspaceTabKind(raw.kind)) return null;
  const kind = raw.kind;
  const label = typeof raw.label === 'string' && raw.label.length > 0 ? raw.label : workspaceTabKindLabel(kind);
  const tab: WorkspaceTab = {
    id: raw.id,
    kind,
    label,
    closable: typeof raw.closable === 'boolean' ? raw.closable : isWorkspaceTabClosableByDefault(kind),
  };
  if (typeof raw.title === 'string') tab.title = raw.title;
  if (typeof raw.description === 'string') tab.description = raw.description;
  if (typeof raw.pinned === 'boolean') tab.pinned = raw.pinned;
  if (typeof raw.preview === 'boolean') tab.preview = raw.preview;
  if (typeof raw.sessionId === 'string') tab.sessionId = raw.sessionId;
  if (typeof raw.terminalId === 'string') tab.terminalId = raw.terminalId;
  if (typeof raw.filePath === 'string') tab.filePath = raw.filePath;
  if (typeof raw.referenceNumber === 'number' && Number.isFinite(raw.referenceNumber)) tab.referenceNumber = raw.referenceNumber;
  if (typeof raw.canvasId === 'string') tab.canvasId = raw.canvasId;
  return tab;
}

function normalizeTabs(raw: unknown): WorkspaceTab[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const tabs: WorkspaceTab[] = [];
  for (const entry of raw) {
    const tab = normalizeTab(entry);
    if (!tab || seen.has(tab.id)) continue;
    seen.add(tab.id);
    tabs.push(tab);
  }
  return tabs;
}

function normalizeActiveTabId(tabs: WorkspaceTab[], rawActive: unknown): string | null {
  if (typeof rawActive === 'string' && tabs.some((tab) => tab.id === rawActive)) return rawActive;
  return tabs[0]?.id ?? null;
}

function normalizePane(raw: unknown): WorkspacePaneState {
  const source = isRecord(raw) ? raw : {};
  const tabs = normalizeTabs(source.tabs);
  return {
    tabs,
    activeTabId: normalizeActiveTabId(tabs, source.activeTabId),
  };
}

function normalizeDrawer(raw: unknown): WorkspaceRightDrawerState {
  const source = isRecord(raw) ? raw : {};
  const kind: WorkspaceDrawerKind = isWorkspaceDrawerKind(source.kind) ? source.kind : 'pullRequest';
  const drawer: WorkspaceRightDrawerState = {
    open: source.open === true,
    kind,
  };
  if (typeof source.pullRequestNumber === 'number' && Number.isFinite(source.pullRequestNumber)) {
    drawer.pullRequestNumber = source.pullRequestNumber;
  }
  if (typeof source.title === 'string') drawer.title = source.title;
  if (typeof source.agentMergeEnabled === 'boolean') drawer.agentMergeEnabled = source.agentMergeEnabled;
  return drawer;
}

export function normalizeWorkspaceLayout(input: unknown): WorkspaceLayout {
  const fallback = createDefaultWorkspaceLayout();
  if (!isRecord(input)) return fallback;

  const primary = normalizePane(input.primary);
  const rightSource = isRecord(input.rightPanel) ? input.rightPanel : {};
  const rightTabs = normalizeTabs(rightSource.tabs);
  const rawWidth =
    typeof rightSource.widthPercent === 'number' && Number.isFinite(rightSource.widthPercent)
      ? rightSource.widthPercent
      : DEFAULT_RIGHT_PANEL_WIDTH_PERCENT;
  const rightPanel: WorkspaceRightPanelState = {
    open: rightSource.open === true,
    tabs: rightTabs,
    activeTabId: normalizeActiveTabId(rightTabs, rightSource.activeTabId),
    widthPercent: clamp(Math.round(rawWidth), MIN_RIGHT_PANEL_WIDTH_PERCENT, MAX_RIGHT_PANEL_WIDTH_PERCENT),
  };

  const tabOrder: string[] = [];
  const knownIds = new Set([...primary.tabs, ...rightTabs].map((tab) => tab.id));
  if (Array.isArray(input.tabOrder)) {
    for (const id of input.tabOrder) {
      if (typeof id === 'string' && knownIds.has(id) && !tabOrder.includes(id)) tabOrder.push(id);
    }
  }
  for (const id of knownIds) {
    if (!tabOrder.includes(id)) tabOrder.push(id);
  }

  return {
    version: WORKSPACE_LAYOUT_VERSION,
    primary,
    rightPanel,
    rightDrawer: normalizeDrawer(input.rightDrawer),
    tabOrder,
  };
}

export function parseWorkspaceLayout(raw: string | null | undefined): WorkspaceLayout {
  if (typeof raw !== 'string' || raw.length === 0) return createDefaultWorkspaceLayout();
  try {
    return normalizeWorkspaceLayout(JSON.parse(raw) as unknown);
  } catch {
    return createDefaultWorkspaceLayout();
  }
}

export function findWorkspaceTab(layout: WorkspaceLayout, tabId: string | null | undefined): WorkspaceTab | null {
  if (!tabId) return null;
  return (
    layout.primary.tabs.find((tab) => tab.id === tabId) ??
    layout.rightPanel.tabs.find((tab) => tab.id === tabId) ??
    null
  );
}
