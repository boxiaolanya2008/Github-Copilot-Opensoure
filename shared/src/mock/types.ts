export type AccountKind = 'github' | 'github_enterprise_server' | 'microsoft' | 'google';

export interface Account {
  id: string;
  kind: AccountKind;
  login: string;
  name: string;
  host: string;
  avatarUrl: string;
  secondaryLabel?: string;
  isDefault?: boolean;
  createdAt: string;
  copilotAccess: boolean;
  copilotCapable: boolean;
  isCurrentAppToken: boolean;
  noodlesAuthorized: boolean;
}

export interface Repository {
  id: string;
  host: string;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  visibility: 'public' | 'private' | 'internal';
  private: boolean;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  cloneUrl: string;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  watching: number;
  viewerHasStarred: boolean;
  viewerSubscription: 'subscribed' | 'unsubscribed' | 'ignored';
  openIssuesCount: number;
  createdAt: string;
  updatedAt: string;
  pushedAt: string;
  archived: boolean;
  isArchived: boolean;
  archivedAt: string | null;
  fork: boolean;
  license: { name: string; spdxId: string | null } | null;
  githubAccountId: string;
}

export type WorkspaceLifecycleStatus = 'active' | 'archived' | 'draft';

export type WorkspaceStatus = 'ready' | 'clean' | 'changes' | 'thinking' | 'error';

export interface Workspace {
  id: string;
  name: string;
  repositoryId: string;
  repositoryName: string;
  accountId: string;
  path: string;
  branch: string;
  baseBranch: string;
  isWorktree: boolean;
  lifecycleStatus: WorkspaceLifecycleStatus;
  status: WorkspaceStatus;
  unread: boolean;
  filesChanged: number;
  insertions: number;
  deletions: number;
  pullRequestNumber: number | null;
  activeSessionId: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export type SessionStatus = 'idle' | 'queued' | 'running' | 'completed' | 'failed';

export type SessionExecutionLocation = 'local' | 'cloud' | 'remote';

export interface SessionMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  createdAt: string;
  model?: string;
  toolName?: string;
  toolStatus?: 'running' | 'completed' | 'failed';
  reasoning?: string;
}

export interface Session {
  id: string;
  title: string;
  workspaceId: string | null;
  repositoryId: string | null;
  accountId: string;
  model: string;
  status: SessionStatus;
  executionLocation: SessionExecutionLocation;
  archived: boolean;
  pinned: boolean;
  unread: boolean;
  messageCount: number;
  lastMessagePreview: string;
  messages: SessionMessage[];
  pullRequestNumber: number | null;
  issueNumber: number | null;
  createdAt: string;
  updatedAt: string;
}

export type PullRequestState = 'open' | 'draft' | 'queued' | 'merged' | 'closed';

export type PullRequestCheckState =
  | 'SUCCESS'
  | 'FAILURE'
  | 'ERROR'
  | 'PENDING'
  | 'EXPECTED'
  | 'ACTION_REQUIRED'
  | 'NEUTRAL'
  | 'SKIPPED'
  | 'CANCELLED'
  | 'UNAVAILABLE';

export type PullRequestReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';

export type PullRequestMergeMethod = 'merge' | 'squash' | 'rebase';

export type PullRequestFileStatus = 'added' | 'modified' | 'removed' | 'renamed';

export interface PullRequestAuthor {
  login: string;
  name?: string;
  avatarUrl?: string;
  isBot?: boolean;
}

export interface PullRequestLabel {
  name: string;
  color: string;
}

export interface PullRequestMilestone {
  number: number;
  title: string;
  dueOn?: string | null;
  state?: 'open' | 'closed';
}

export interface PullRequestAssignee {
  login: string;
  name?: string;
  avatarUrl?: string;
}

export interface PullRequestCheck {
  id: string;
  name: string;
  state: PullRequestCheckState;
  description?: string;
  conclusion?: string | null;
  url?: string | null;
  startedAt?: string;
  completedAt?: string;
}

export interface PullRequestReply {
  id: string;
  author: PullRequestAuthor;
  body: string;
  createdAt: string;
}

export interface PullRequestComment {
  id: string;
  commentType: 'issue_comment' | 'review_comment';
  author: PullRequestAuthor;
  body: string;
  createdAt: string;
  updatedAt?: string;
  path?: string;
  line?: number;
  diffHunk?: string;
  reviewState?: PullRequestReviewState;
  resolved?: boolean;
  outdated?: boolean;
  reactions?: Record<string, number>;
  replies?: PullRequestReply[];
}

export interface PullRequestReview {
  id: string;
  author: PullRequestAuthor;
  state: PullRequestReviewState;
  body: string;
  submittedAt: string;
}

export interface PullRequestFile {
  path: string;
  status: PullRequestFileStatus;
  additions: number;
  deletions: number;
  patch?: string;
}

export interface PullRequestCommit {
  sha: string;
  shortSha: string;
  title: string;
  author: PullRequestAuthor;
  authoredAt: string;
  additions?: number;
  deletions?: number;
}

export interface PullRequestLinkedIssue {
  number: number;
  title: string;
  state: 'open' | 'closed';
}

export interface PullRequestTourSection {
  id: string;
  title: string;
  summary: string;
  filePaths: string[];
}

export interface PullRequestTour {
  status: 'ready' | 'outdated' | 'missing';
  sections: PullRequestTourSection[];
  generatedAt?: string;
}

export interface PullRequestAutoMergeRequest {
  enabledBy: PullRequestAuthor;
  mergeMethod: PullRequestMergeMethod;
  enabledAt: string;
}

export interface PullRequestMergeability {
  canMerge: boolean;
  blockers: string[];
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  mergeStateStatus: 'CLEAN' | 'BLOCKED' | 'BEHIND' | 'DIRTY' | 'UNSTABLE' | 'UNKNOWN';
}

export interface PullRequestDetail {
  number: number;
  title: string;
  state: PullRequestState;
  draft: boolean;
  merged: boolean;
  htmlUrl: string;
  owner: string;
  repo: string;
  repoFullName: string;
  authorLogin: string;
  authorAvatarUrl?: string;
  headRef: string;
  baseRef: string;
  createdAt: string;
  updatedAt: string;
  commentsCount: number;
  changedFiles: number;
  additions: number;
  deletions: number;
  checks: PullRequestCheck[];
  reviewDecision?: PullRequestReviewState | 'REVIEW_REQUIRED' | null;
  labels: PullRequestLabel[];
  assignees: PullRequestAssignee[];
  reviewRequested?: boolean;
  body: string;
  mergedAt?: string | null;
  closedAt?: string | null;
  mergedBy?: PullRequestAuthor | null;
  comments: PullRequestComment[];
  reviews: PullRequestReview[];
  files: PullRequestFile[];
  commits: PullRequestCommit[];
  requestedReviewers: PullRequestAuthor[];
  milestone?: PullRequestMilestone | null;
  linkedIssues: PullRequestLinkedIssue[];
  autoMergeRequest?: PullRequestAutoMergeRequest | null;
  mergeability: PullRequestMergeability;
  headSha: string;
  baseSha: string;
  tour?: PullRequestTour | null;
  viewerCanUpdate: boolean;
}

export interface IssueLabel {
  name: string;
  color: string;
  description?: string | null;
}

export interface IssueComment {
  id: string;
  authorLogin: string;
  authorAvatarUrl?: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
}

export interface IssueDetail {
  kind: 'issue';
  number: number;
  title: string;
  state: 'open' | 'closed';
  stateReason?: string | null;
  repoFullName: string;
  owner: string;
  repo: string;
  authorLogin: string;
  authorAvatarUrl?: string;
  labels: IssueLabel[];
  assignees: string[];
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  unread: boolean;
  body: string;
  htmlUrl: string;
  comments: IssueComment[];
}

export type WorkItemKind = 'issue' | 'pull_request';

export type WorkItemReason = 'assigned' | 'created' | 'review_requested' | 'mentioned' | 'authored';

export interface WorkItem {
  id: string;
  kind: WorkItemKind;
  number: number;
  title: string;
  repoFullName: string;
  owner: string;
  repo: string;
  state: 'open' | 'closed' | 'merged' | 'draft';
  reason: WorkItemReason;
  authorLogin: string;
  assignees: string[];
  labels: IssueLabel[];
  unread: boolean;
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedWorkView {
  id: string;
  name: string;
  itemType: 'issue' | 'pull_request';
  query: string;
  builtIn?: boolean;
  unreadOnly?: boolean;
}

export type InboxItemKind = 'approval' | 'failing_check' | 'question' | 'missing_secret' | 'dependency' | 'permission';

export interface InboxItemChoice {
  id: string;
  label: string;
}

export interface InboxItemResolution {
  kind: 'permission' | 'input' | 'input_decline';
  approved?: boolean;
  answer?: string;
}

export interface InboxItem {
  id: string;
  kind: InboxItemKind;
  kindLabel: string;
  title: string;
  detail?: string;
  repoFullName?: string;
  issueNumber?: number;
  sessionTitle?: string;
  choices: InboxItemChoice[];
  allowFreeform: boolean;
  read: boolean;
  resolved: boolean;
  createdAt: string;
  resolution?: InboxItemResolution;
}

export type NotificationType = 'default' | 'success' | 'error' | 'attention' | 'loading';

export type NotificationCategory =
  | 'system'
  | 'session'
  | 'pull_request'
  | 'issue'
  | 'workflow'
  | 'update'
  | 'mention';

export interface NotificationRecord {
  id: string;
  title: string;
  description?: string;
  type: NotificationType;
  category: NotificationCategory;
  source?: string;
  actionLabel?: string;
  actionTarget?: string;
  read: boolean;
  dismissed: boolean;
  createdAt: string;
  readAt?: string;
}

export type ExtensionType = 'mcp' | 'plugin' | 'skill' | 'agent-extension' | 'canvas' | 'connector';

export interface ExtensionItem {
  id: string;
  type: ExtensionType;
  name: string;
  rawName: string;
  description: string;
  secondaryLabel?: string;
  version?: string;
  publisher?: string;
  icon?: string;
  iconTreatment?: 'contained' | 'full-bleed';
  enabled: boolean;
  installed: boolean;
  managed?: boolean;
  featured?: boolean;
  categories?: string[];
  tags?: string[];
  source?: string;
  sourceUrl?: string;
  updatedAt?: string;
}

export interface McpServer {
  id: string;
  name: string;
  description: string;
  icon: string;
  config: {
    type: 'local' | 'http' | 'sse';
    command?: string;
    args?: string[];
    url?: string;
    env?: Record<string, string>;
    auth?: 'oauth' | 'none';
  };
  status: 'connected' | 'connecting' | 'failed' | 'needs-auth' | 'disabled' | 'pending';
  source: 'user' | 'plugin' | 'connector' | 'catalog';
  tools: string[];
  authenticated?: boolean;
  gitHubUrl?: string;
  updatedAt: string;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  source: 'personal' | 'project' | 'plugin' | 'builtin' | 'catalog' | 'custom';
  path?: string;
  enabled: boolean;
  userInvocable?: boolean;
  argumentHint?: string;
  pluginName?: string;
  marketplace?: string;
  updatedAt: string;
}

export type ConnectorStatus =
  | 'connected'
  | 'not_connected'
  | 'needs_attention'
  | 'awaiting_consent'
  | 'not_configured'
  | 'not_available';

export interface Connector {
  id: string;
  connectorName: string;
  displayName: string;
  description: string;
  icon: string;
  status: ConnectorStatus;
  source: 'github' | 'custom';
  publisher: string;
  verified: boolean;
  managed?: boolean;
  url?: string;
  updatedAt: string;
}

export interface PluginMarketplace {
  id: string;
  name: string;
  source: string;
  available: boolean;
  managed?: boolean;
  team?: boolean;
  isDefault?: boolean;
  pluginCount?: number;
  updatedAt?: string;
}

export type WorkflowSource =
  | 'local'
  | 'remote'
  | 'cloud'
  | 'worktree'
  | 'repository'
  | 'folder'
  | 'chat'
  | 'project';

export type WorkflowRunStatus =
  | 'queued'
  | 'pending'
  | 'running'
  | 'succeeded'
  | 'blocked'
  | 'completed_with_blocked_actions'
  | 'failed'
  | 'cancelled'
  | 'unavailable';

export type WorkflowTriggerKind = 'manual' | 'scheduled' | 'repository_events';

export interface WorkflowTrigger {
  kind: WorkflowTriggerKind;
  label?: string;
  cron?: string;
  events?: string[];
  repository_id?: string;
  filters?: Record<string, string>;
}

export interface WorkflowUsageLimits {
  run_limit?: number;
  period?: 'run' | 'daily' | 'weekly' | 'monthly';
  credits?: number;
}

export interface WorkflowRepositoryRef {
  owner: string;
  name: string;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  prompt: string;
  repository: WorkflowRepositoryRef | null;
  disabled: boolean;
  triggers: WorkflowTrigger[];
  tools: string[];
  model?: string;
  reasoningEffort?: string;
  runLimit?: number;
  usageLimits?: WorkflowUsageLimits;
  requireActorWritePermission?: boolean;
  createdBy: { login: string; name?: string };
  createdAt: string;
  updatedAt: string;
  currentRevisionId: string;
  source: WorkflowSource;
  groupIds?: string[];
  lastRunAt?: string | null;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  workflowName?: string;
  status: WorkflowRunStatus;
  trigger: 'manual' | 'scheduled' | 'catch_up' | 'api';
  startedAt: string;
  finishedAt?: string | null;
  sessionId?: string | null;
  workspaceId?: string | null;
  repository?: WorkflowRepositoryRef | null;
  error?: string | null;
  blockedActions?: number;
  improvementsAvailable?: boolean;
  summary?: string;
}

export interface CloudProjectRepository {
  id: string;
  fullName: string;
  owner: string;
  name: string;
  private?: boolean;
  defaultBranch?: string;
  pushAccess?: boolean;
}

export interface CloudProjectMetric {
  id: string;
  name: string;
  measure: 'success_rate' | 'failure_rate' | 'prs_merged' | 'prs_merged_per_day' | 'runs' | 'completed_runs' | 'failed_runs';
  comparison: 'at_least' | 'at_most';
  target: number;
  window: '24h' | '7d';
}

export interface CloudProject {
  id: string;
  name: string;
  description?: string;
  goal?: string;
  icon?: string;
  color?: string;
  repositories: CloudProjectRepository[];
  repositoriesComplete?: boolean;
  templateId?: string | null;
  state: 'active' | 'stopped' | 'starting' | 'pending_setup';
  autonomy: 'supervised' | 'semi_autonomous' | 'autonomous' | 'full';
  codeShipping?: 'propose' | 'self_manage' | 'autonomous';
  sessionLimit?: number;
  metrics?: CloudProjectMetric[];
  memory?: { instructions?: string; memoryEnabled?: boolean; updatedAt?: string; updatedBy?: 'agent' | 'user' };
  improvementContext?: Array<{ id: string; kind: 'pull_request' | 'issue' | 'run' | 'session' | 'feedback' | 'note'; title: string; citedBy?: number }>;
  needsYouCount?: number;
  createdBy: { login: string; name?: string };
  createdAt: string;
  updatedAt: string;
  agentReady?: boolean;
  origin?: 'projects' | 'new' | 'shared';
}

export type SpaceItemType = 'issue' | 'pr';

export interface SpaceRecordScope {
  kind: 'global';
  itemType: SpaceItemType;
}

export interface SpaceRecordViewConfig {
  columns?: string[];
  groupBy?: string;
  sort?: string;
}

export interface SpaceRecordView {
  id: string;
  name: string;
  query: string;
  collapsed: boolean;
  scope: SpaceRecordScope;
  viewConfig?: SpaceRecordViewConfig;
}

export type SpaceListRenderMode = 'list' | 'table' | 'board';

export interface SpaceRecordWidget {
  type: 'widget';
  id: string;
  itemType: SpaceItemType;
  repos: string[];
  unreadOnly?: boolean;
  listRenderMode?: SpaceListRenderMode;
  awaitingFilters?: boolean;
  view: SpaceRecordView;
}

export interface SpaceWidgetSize {
  columns: 1;
  rows: number;
}

export interface SpaceActivityFilters {
  scope?: 'author' | 'repository' | 'all';
  author?: string;
  repository?: string;
  interval?: 'day' | 'week';
  ciGroup?: string;
}

export interface SpaceContributionSettings {
  accountId?: string;
  range?: 'last-year' | number;
  repositories?: string[];
  generatedName?: string | null;
}

export interface SpaceCodeScanningFilters {
  severity?: string[];
  state?: string[];
  query?: string;
}

export type BuiltinWidgetKind =
  | 'ci-speed'
  | 'issue-flow'
  | 'backlog-aging'
  | 'pr-volume'
  | 'automations'
  | 'merge-queue'
  | 'actions'
  | 'deployments'
  | 'visual-timeline'
  | 'code-scanning'
  | 'trending-repositories'
  | 'trending-developers'
  | 'contributions';

export interface SpaceBuiltinWidget {
  type: 'builtin';
  id: string;
  kind: BuiltinWidgetKind;
  name: string;
  defaultSize?: SpaceWidgetSize;
  listRenderMode?: Exclude<SpaceListRenderMode, 'board'>;
  repositories?: string[];
  aggregateRepositories?: boolean;
  securityAlertSource?: 'code-scanning' | 'secret-scanning' | 'dependabot' | 'security-alerts';
  securityAlertSeverity?: string[];
  codeScanningFilters?: SpaceCodeScanningFilters;
  contributionSettings?: SpaceContributionSettings;
  activityFilters?: SpaceActivityFilters;
  chartType?: 'line' | 'bar' | 'spark' | 'stacked';
  workflowRunFilters?: Record<string, unknown>;
}

export interface SpaceCustomWidget {
  type: 'custom';
  id: string;
  name: string;
  chartType?: 'line' | 'bar' | 'spark' | 'stacked';
  groupBy?: string;
}

export type SpaceWidget = SpaceRecordWidget | SpaceBuiltinWidget | SpaceCustomWidget;

export interface SpaceLayout {
  columns: string[][];
  columnWidths: number[];
  sizes: Record<string, SpaceWidgetSize>;
  weights: Record<string, number>;
}

export interface SpaceRecord {
  id: string;
  name: string;
  widgets: SpaceRecordWidget[];
  builtinWidgets: SpaceBuiltinWidget[];
  customWidgets: SpaceCustomWidget[];
  layout: SpaceLayout;
  updatedAt: string;
}

export type CanvasScope = 'app' | 'extension' | 'builtin';

export type CanvasPresentation = 'route' | 'window' | 'embedded' | 'dialog';

export type CanvasLifetime = 'persistent' | 'transient';

export type CanvasStatus = 'opening' | 'ready' | 'reconnecting' | 'unavailable' | 'closing' | 'error';

export interface CanvasInstance {
  instanceId: string;
  canvasId: string;
  extensionId: string;
  scope: CanvasScope;
  presentation: CanvasPresentation;
  lifetime: CanvasLifetime;
  title: string;
  url?: string;
  ownerId?: string;
  sessionId?: string;
  projectId?: string;
  hostId?: string;
  status: CanvasStatus;
  generation: number;
  reloadRevision?: number;
  error?: string;
  inWindow?: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  state?: Record<string, unknown>;
}

export interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  defaultValue: boolean;
  kind: 'release' | 'experiment' | 'permission' | 'ops';
  owner: string;
  rolloutPercentage: number;
  tags: string[];
  updatedAt: string;
}

export type TemplateCategory = 'session' | 'automation' | 'project';

export interface Template {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  prompt: string;
  icon?: string;
  interval?: 'manual' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'cron';
  featured?: boolean;
}

export type ModelVendor = 'anthropic' | 'openai' | 'google' | 'github';

export interface ModelInfo {
  id: string;
  name: string;
  vendor: ModelVendor;
  providerId: string;
  family: string;
  version: string;
  description: string;
  icon: string;
  maxContextTokens: number;
  maxOutputTokens: number;
  reasoningEfforts: string[];
  defaultReasoningEffort: string | null;
  multiplier: number;
  billing: 'included' | 'premium' | 'usage';
  isDefault: boolean;
  supportsTools: boolean;
  supportsVision: boolean;
  releasedAt: string;
}

export interface YearInReviewBusiestDay {
  name: string;
  sessions: number;
}

export interface YearInReviewDeepestConversation {
  status: 'available' | 'unavailable';
  title: string | null;
  turns: number;
}

export interface YearInReview {
  year: number;
  sessions: number;
  days_with_sessions: number;
  busiest_day: YearInReviewBusiestDay;
  deepest_conversation: YearInReviewDeepestConversation;
  longest_streak: number;
  favorite_weekday: string;
  favorite_hour: number;
  repository_count: number;
  repositories: string[];
  models: string[];
}

export type ActivityEventType =
  | 'session_created'
  | 'session_completed'
  | 'pull_request_opened'
  | 'pull_request_merged'
  | 'issue_opened'
  | 'issue_closed'
  | 'commit_pushed'
  | 'workflow_run'
  | 'security_alert';

export interface ActivityEvent {
  id: string;
  type: ActivityEventType;
  actorLogin: string;
  actorAvatarUrl?: string;
  summary: string;
  repoFullName?: string | null;
  sessionId?: string | null;
  issueNumber?: number | null;
  pullRequestNumber?: number | null;
  workflowId?: string | null;
  createdAt: string;
  url?: string;
}

export type SecurityAlertKind = 'code-scanning' | 'secret-scanning' | 'dependabot';

export type SecurityAlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'note' | 'error' | 'warning';

export type SecurityAlertState = 'open' | 'dismissed' | 'fixed';

export interface SecurityAlert {
  id: string;
  kind: SecurityAlertKind;
  number: number;
  severity: SecurityAlertSeverity;
  state: SecurityAlertState;
  title: string;
  repository: string;
  location?: string | null;
  ruleId?: string | null;
  tool?: string | null;
  packageName?: string | null;
  description?: string;
  createdAt: string;
  updatedAt: string;
  fixedAt?: string | null;
  dismissedReason?: string | null;
  dismissedBy?: string | null;
  url: string;
}

export interface GistFile {
  filename: string;
  language: string;
  content: string;
  truncated?: boolean;
}

export interface Gist {
  id: string;
  gistId: string;
  gistName: string;
  description: string;
  isPublic: boolean;
  ownerLogin: string;
  files: GistFile[];
  fileCount: number;
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface OfficeDocumentMockContent {
  children?: string[];
  sheets?: string[];
  columns?: string[];
  rows?: Array<Record<string, string>>;
  sections?: string[];
  slides?: string[];
}

export interface OfficeDocument {
  id: string;
  name: string;
  path: string;
  kind: 'folder' | 'file';
  parentId: string | null;
  detail: string;
  mediaType?: string;
  canvasId?: 'word' | 'excel' | 'powerpoint' | 'editor';
  mockContent?: OfficeDocumentMockContent;
}

export interface SeedBundle {
  version: number;
  generatedAt: string;
  accounts: Account[];
  repositories: Repository[];
  workspaces: Workspace[];
  sessions: Session[];
  pullRequests: PullRequestDetail[];
  issues: IssueDetail[];
  workItems: WorkItem[];
  inboxItems: InboxItem[];
  notifications: NotificationRecord[];
  extensions: ExtensionItem[];
  mcpServers: McpServer[];
  skills: Skill[];
  connectors: Connector[];
  marketplaces: PluginMarketplace[];
  workflows: Workflow[];
  workflowRuns: WorkflowRun[];
  cloudProjects: CloudProject[];
  spaces: SpaceRecord[];
  canvases: CanvasInstance[];
  flags: FeatureFlag[];
  templates: Template[];
  models: ModelInfo[];
  yearInReview: YearInReview;
  activityFeed: ActivityEvent[];
  securityAlerts: SecurityAlert[];
  gists: Gist[];
  officeDocuments: OfficeDocument[];
}
