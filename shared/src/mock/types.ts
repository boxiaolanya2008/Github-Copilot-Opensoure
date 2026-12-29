export type MockPlan = 'free' | 'pro' | 'pro-plus' | 'business' | 'enterprise';

export interface MockAccount {
  id: string;
  login: string;
  name: string;
  email: string;
  avatarUrl: string;
  host: string;
  isDefault: boolean;
  plan: MockPlan;
  createdAt: string;
}

export interface MockRepository {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  description: string;
  private: boolean;
  fork: boolean;
  defaultBranch: string;
  language: string;
  stars: number;
  forks: number;
  openIssues: number;
  topics: string[];
  url: string;
  updatedAt: string;
}

export type MockSessionStatus =
  | 'answer-required'
  | 'failed'
  | 'interrupted'
  | 'paused'
  | 'working'
  | 'loading'
  | 'completed'
  | 'merge-ready'
  | 'agent-merge-updates'
  | 'idle';

export type MockMessageRole = 'user' | 'assistant' | 'tool' | 'system';

export type MockMessageKind = 'text' | 'tool-call' | 'tool-result' | 'status' | 'plan' | 'error';

export interface MockMessage {
  id: string;
  sessionId: string;
  role: MockMessageRole;
  kind: MockMessageKind;
  content: string;
  toolName: string | null;
  createdAt: string;
}

export interface MockSession {
  id: string;
  title: string;
  model: string;
  status: MockSessionStatus;
  workspaceId: string | null;
  repoId: string | null;
  messageCount: number;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  messages: MockMessage[];
}

export interface MockWorkspace {
  id: string;
  repoId: string;
  name: string;
  branch: string;
  path: string;
  status: 'clean' | 'dirty' | 'conflicted';
  ahead: number;
  behind: number;
  changes: { added: number; modified: number; deleted: number };
  layout: {
    sidebarWidth: number;
    panel: 'chat' | 'editor' | 'terminal' | 'browser' | 'canvas';
    splitRatio: number;
  };
  createdAt: string;
  lastOpenedAt: string;
}

export type MockPullRequestState = 'open' | 'closed' | 'merged';

export interface MockPullRequestCheck {
  id: string;
  name: string;
  workflow: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: 'success' | 'failure' | 'neutral' | 'skipped' | 'cancelled' | null;
  durationMs: number;
}

export interface MockPullRequestComment {
  id: string;
  author: string;
  path: string | null;
  line: number | null;
  body: string;
  resolved: boolean;
  createdAt: string;
}

export interface MockPullRequest {
  id: string;
  repoId: string;
  number: number;
  title: string;
  body: string;
  author: string;
  state: MockPullRequestState;
  draft: boolean;
  headRef: string;
  baseRef: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  labels: string[];
  reviewers: string[];
  reviewDecision: 'approved' | 'changes_requested' | 'review_required' | null;
  mergeable: boolean;
  checks: MockPullRequestCheck[];
  comments: MockPullRequestComment[];
  createdAt: string;
  updatedAt: string;
}

export interface MockLabel {
  name: string;
  color: string;
  description?: string;
}

export interface MockIssue {
  id: string;
  repoId: string;
  number: number;
  title: string;
  body: string;
  author: string;
  state: 'open' | 'closed';
  labels: MockLabel[];
  assignees: string[];
  milestone: string | null;
  commentsCount: number;
  createdAt: string;
  updatedAt: string;
}

export type MockWorkItemKind = 'pull-request' | 'issue' | 'review' | 'todo' | 'security';

export type MockPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface MockWorkItem {
  id: string;
  kind: MockWorkItemKind;
  title: string;
  subtitle: string;
  repoId: string;
  status: 'todo' | 'in_progress' | 'blocked' | 'in_review' | 'done';
  priority: MockPriority;
  dueAt: string | null;
  updatedAt: string;
}

export type MockInboxKind = 'review-request' | 'mention' | 'assign' | 'ci-failed' | 'comment' | 'security';

export interface MockInboxItem {
  id: string;
  kind: MockInboxKind;
  title: string;
  source: string;
  repoId: string;
  actor: string;
  read: boolean;
  createdAt: string;
}

export interface MockNotification {
  id: string;
  kind: 'session' | 'workflow' | 'pull-request' | 'system' | 'release';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export type MockExtensionKind = 'extension' | 'mcp' | 'skill' | 'connector' | 'plugin';

export interface MockExtension {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  kind: MockExtensionKind;
  icon: string;
  installed: boolean;
  enabled: boolean;
  version: string;
  category: string;
  tags: string[];
  marketplaceSource: string;
}

export type MockMcpTransport = 'stdio' | 'http' | 'sse';

export interface MockMcpServer {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  transport: MockMcpTransport;
  command?: string;
  args?: string[];
  url?: string;
  icon: string;
  enabled: boolean;
  toolCount: number;
}

export type MockConnectorStatus = 'connected' | 'disconnected' | 'authorization_required' | 'pending';

export interface MockConnector {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  category: string;
  icon: string;
  status: MockConnectorStatus;
  scopes: string[];
  account?: string;
  connectedAt?: string;
  enabled: boolean;
}

export interface MockSkill {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  scope: 'builtin' | 'user' | 'project' | 'plugin';
  version: string;
  slashCommand: string;
  argumentHint: string;
  enabled: boolean;
}

export interface MockExtensionsCatalog {
  extensions: MockExtension[];
  mcpServers: MockMcpServer[];
  skills: MockSkill[];
  connectors: MockConnector[];
}

export interface MockWorkflowStep {
  id: string;
  name: string;
  action: 'checkout' | 'setup-node' | 'run-agent' | 'run-tests' | 'build' | 'review' | 'deploy' | 'notify';
  command?: string;
  timeoutSeconds: number;
}

export interface MockWorkflow {
  id: string;
  name: string;
  description: string;
  trigger: 'manual' | 'push' | 'schedule' | 'pull_request' | 'issue_labeled';
  schedule: string | null;
  repoId: string;
  enabled: boolean;
  steps: MockWorkflowStep[];
  lastRunAt: string | null;
  createdAt: string;
}

export interface MockWorkflowRun {
  id: string;
  workflowId: string;
  status: 'queued' | 'running' | 'success' | 'failure' | 'cancelled';
  trigger: 'manual' | 'push' | 'schedule' | 'pull_request' | 'issue_labeled';
  commitSha: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  log: string[];
}

export interface MockCloudProject {
  id: string;
  name: string;
  repoId: string;
  agent: string;
  status: 'idle' | 'running' | 'needs-attention' | 'completed';
  environment: 'codespace' | 'cloud' | 'self-hosted';
  branch: string;
  goals: string[];
  settings: { autoMerge: boolean; maxParallelTasks: number; notifyOnFailure: boolean };
  lastActivityAt: string;
  createdAt: string;
}

export interface MockSpaceWidget {
  id: string;
  kind: 'notes' | 'pull-requests' | 'issues' | 'contributions' | 'shortcuts' | 'terminal' | 'canvas';
  title: string;
  colSpan: 1 | 2 | 3;
  order: number;
  config: Record<string, string | number | boolean>;
}

export interface MockSpace {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  widgetIds: string[];
  widgets: MockSpaceWidget[];
  createdAt: string;
  updatedAt: string;
}

export type MockCanvasKind = 'editor' | 'browser' | 'word' | 'excel' | 'powerpoint' | 'terminal' | 'gists';

export interface MockCanvas {
  id: string;
  spaceId: string;
  kind: MockCanvasKind;
  title: string;
  icon: string;
  state: { content: string; language?: string; url?: string; cwd?: string; gistId?: string };
  createdAt: string;
  updatedAt: string;
}

export interface MockFeatureFlag {
  key: string;
  value: boolean;
  rollout: number;
  description: string;
  source: 'remote' | 'local' | 'override';
  updatedAt: string;
}

export interface MockTemplate {
  id: string;
  kind: 'prompt' | 'workflow' | 'canvas' | 'document';
  name: string;
  description: string;
  category: string;
  icon: string;
  body: string;
  tags: string[];
  builtIn: boolean;
}

export interface MockModel {
  id: string;
  name: string;
  providerId: string;
  providerName: string;
  vendor: string;
  family: string;
  icon: string;
  contextWindow: number;
  maxOutputTokens: number;
  pricing: { inputPerMillion: number; outputPerMillion: number; cacheReadPerMillion: number };
  capabilities: ('tools' | 'vision' | 'reasoning' | 'streaming')[];
  available: boolean;
  default: boolean;
}

export interface MockDailyStat {
  date: string;
  sessions: number;
  messages: number;
  additions: number;
  deletions: number;
  reviews: number;
}

export interface MockWeeklyStats {
  weekStart: string;
  weekEnd: string;
  sessionsStarted: number;
  messagesSent: number;
  linesAdded: number;
  linesRemoved: number;
  pullRequestsMerged: number;
  reviewsCompleted: number;
  activeDays: number;
  currentStreakDays: number;
  daily: MockDailyStat[];
}

export interface MockAchievement {
  id: string;
  title: string;
  description: string;
  unlockedAt: string | null;
  icon: string;
}

export interface MockMonthlyStat {
  month: string;
  sessions: number;
  mergedPullRequests: number;
}

export interface MockYearInReview {
  year: number;
  totalSessions: number;
  totalMessages: number;
  linesShipped: number;
  pullRequestsMerged: number;
  reposTouched: number;
  topLanguage: string;
  topModel: string;
  longestStreakDays: number;
  achievements: MockAchievement[];
  monthly: MockMonthlyStat[];
}

export interface MockActivityEntry {
  id: string;
  kind: 'commit' | 'pull-request' | 'review' | 'issue' | 'release' | 'session';
  actor: string;
  title: string;
  repoId: string;
  createdAt: string;
}

export interface MockSecurityAlert {
  id: string;
  repoId: string;
  kind: 'dependabot' | 'code-scanning' | 'secret-scanning';
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  packageName: string | null;
  advisoryId: string | null;
  state: 'open' | 'dismissed' | 'fixed';
  createdAt: string;
  fixedAt: string | null;
}

export interface MockContributor {
  login: string;
  name: string;
  avatarUrl: string;
  role: 'maintainer' | 'contributor' | 'bot';
  contributions: number;
  topLanguage: string;
  repositories: string[];
}

export interface MockGistFile {
  name: string;
  language: string;
  content: string;
}

export interface MockGist {
  id: string;
  description: string;
  owner: string;
  isPublic: boolean;
  files: MockGistFile[];
  commentsCount: number;
  stars: number;
  createdAt: string;
  updatedAt: string;
}

export interface MockOfficeDocumentBase {
  id: string;
  title: string;
  fileName: string;
  owner: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

export interface MockWordDocument extends MockOfficeDocumentBase {
  kind: 'word';
  sections: { heading: string; body: string }[];
}

export interface MockExcelSheet {
  name: string;
  columns: string[];
  rows: (string | number)[][];
  formulas: Record<string, string>;
}

export interface MockExcelDocument extends MockOfficeDocumentBase {
  kind: 'excel';
  sheets: MockExcelSheet[];
}

export interface MockPowerPointSlide {
  id: string;
  title: string;
  bullets: string[];
  notes: string;
}

export interface MockPowerPointDocument extends MockOfficeDocumentBase {
  kind: 'powerpoint';
  slides: MockPowerPointSlide[];
}

export type MockOfficeDocument = MockWordDocument | MockExcelDocument | MockPowerPointDocument;

export interface MockSeedBundle {
  accounts: MockAccount[];
  repositories: MockRepository[];
  sessions: MockSession[];
  workspaces: MockWorkspace[];
  pullRequests: MockPullRequest[];
  issues: MockIssue[];
  workItems: MockWorkItem[];
  inboxItems: MockInboxItem[];
  notifications: MockNotification[];
  extensions: MockExtension[];
  mcpServers: MockMcpServer[];
  skills: MockSkill[];
  connectors: MockConnector[];
  workflows: MockWorkflow[];
  workflowRuns: MockWorkflowRun[];
  cloudProjects: MockCloudProject[];
  spaces: MockSpace[];
  canvases: MockCanvas[];
  flags: MockFeatureFlag[];
  templates: MockTemplate[];
  models: MockModel[];
  weeklyStats: MockWeeklyStats;
  yearInReview: MockYearInReview;
  activityFeed: MockActivityEntry[];
  securityAlerts: MockSecurityAlert[];
  contributors: MockContributor[];
  gists: MockGist[];
  officeDocuments: MockOfficeDocument[];
}
