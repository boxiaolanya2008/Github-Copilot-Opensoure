export const WORKFLOW_RPC = {
  listWorkflows: 'list_workflows',
  createWorkflow: 'create_workflow',
  updateWorkflow: 'update_workflow',
  deleteWorkflow: 'delete_workflow',
  runWorkflowNow: 'run_workflow_now',
  cancelWorkflowRun: 'cancel_workflow_run',
  deleteWorkflowRun: 'delete_workflow_run',
  listWorkflowRuns: 'list_workflow_runs',
  listWorkflowRunsBatch: 'list_workflow_runs_batch',
  listCloudWorkflows: 'list_cloud_workflows',
  getCloudWorkflow: 'get_cloud_workflow',
  createCloudWorkflow: 'create_cloud_workflow',
  updateCloudWorkflow: 'update_cloud_workflow',
  deleteCloudWorkflow: 'delete_cloud_workflow',
  listCloudWorkflowRuns: 'list_cloud_workflow_runs',
  getCloudWorkflowRunConversation: 'get_cloud_workflow_run_conversation',
  runCloudWorkflowNow: 'run_cloud_workflow_now',
  automationGrouping: 'automation_grouping',
  getProjectTemplates: 'get_project_templates',
  listCloudProjects: 'list_cloud_projects',
  getCloudProject: 'get_cloud_project',
  createCloudProject: 'create_cloud_project',
  updateCloudProject: 'update_cloud_project',
  deleteCloudProject: 'delete_cloud_project',
  listDreamSummaries: 'list_dream_summaries',
  getDreamMemoryMutations: 'get_dream_memory_mutations',
  listSoftwareFactories: 'list_software_factories',
  getSoftwareFactoryLoop: 'get_software_factory_loop',
  getFactoryAutomationProposals: 'get_factory_automation_proposals',
  getFactoryAutomationProposal: 'get_factory_automation_proposal',
  decideFactoryAutomationProposal: 'decide_factory_automation_proposal',
  createSoftwareFactory: 'create_software_factory',
  takeoffHome: 'takeoff_home',
  takeoffProjectLoop: 'takeoff_project_loop',
  takeoffListAutomations: 'takeoff_list_automations',
  takeoffGetAutomation: 'takeoff_get_automation',
  takeoffUpdateAutomation: 'takeoff_update_automation',
  takeoffSetAutomationEnabled: 'takeoff_set_automation_enabled',
  takeoffRunAutomation: 'takeoff_run_automation',
  takeoffStopAutomationRun: 'takeoff_stop_automation_run',
  takeoffListRepositories: 'takeoff_list_repositories',
  takeoffGetSettings: 'takeoff_get_settings',
  takeoffUpdateSettings: 'takeoff_update_settings',
} as const;

export const WORKFLOW_EVENTS = {
  workflowCreated: 'workflow_created',
  workflowUpdated: 'workflow_updated',
  workflowDeleted: 'workflow_deleted',
  workflowRunStarted: 'workflow_run_started',
  workflowRunCompleted: 'workflow_run_completed',
  workflowRunDeleted: 'workflow_run_deleted',
  cloudWorkflowCreated: 'cloud_workflow_created',
  cloudWorkflowUpdated: 'cloud_workflow_updated',
  cloudWorkflowDeleted: 'cloud_workflow_deleted',
  cloudWorkflowInventoryChanged: 'cloud_workflow_inventory_changed',
  workflowsChanged: 'workflows_changed',
  cloudProjectCreated: 'takeoff_project_created',
  cloudProjectDeleted: 'takeoff_project_deleted',
} as const;

export const WORKFLOW_SOURCE_LABELS = {
  local: 'Local',
  remote: 'Remote',
  cloud: 'Cloud',
  worktree: 'Worktree',
  repository: 'Repository',
  folder: 'Folder',
  chat: 'Chat',
  project: 'Project',
} as const;

export type WorkflowSource = keyof typeof WORKFLOW_SOURCE_LABELS;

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

export interface WorkflowInterval {
  interval: 'manual' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'cron';
  every_minutes?: number;
  schedule_day?: number;
  schedule_hour?: number;
  schedule_minute?: number;
  cron?: string;
}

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
  updatedAt?: string;
}

export interface WorkflowGroup {
  id: string;
  name: string;
  description?: string;
  repository: WorkflowRepositoryRef;
  memberIds: string[];
  version: number;
  updatedAt: string;
  improverId?: string | null;
}

export interface CloudWorkflowTrigger {
  event?: string;
  cron?: string;
  label?: string;
  filters?: Record<string, string>;
}

export interface CloudWorkflow {
  id: string;
  name: string;
  description?: string;
  prompt: string;
  disabled: boolean;
  repository: WorkflowRepositoryRef;
  model?: string;
  reasoningEffort?: string;
  tools: string[];
  triggers: CloudWorkflowTrigger[];
  runLimit?: number;
  usageLimits?: WorkflowUsageLimits;
  requireActorWritePermission?: boolean;
  createdBy: { login: string; name?: string };
  createdAt: string;
  updatedAt: string;
  currentRevisionId: string;
  environment?: string;
  branch?: string;
}

export interface CloudWorkflowRun {
  id: string;
  workflowId: string;
  status: WorkflowRunStatus;
  trigger: 'manual' | 'scheduled' | 'catch_up';
  startedAt: string;
  finishedAt?: string | null;
  sessionId?: string | null;
  runUrl?: string;
  error?: string | null;
  attention?: { severity: 'critical' | 'warning'; message: string; suggested_fix?: string } | null;
  summary?: string;
  updatedAt?: string;
}

export interface CloudRunMessage {
  id: string;
  role: 'assistant' | 'user' | 'tool';
  text: string;
  createdAt: string;
}

export interface CloudWorkflowRunConversation {
  runId: string;
  messages: CloudRunMessage[];
  status: WorkflowRunStatus;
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

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  featured?: boolean;
  prompt?: string;
}

export interface AutomationTemplate {
  title: string;
  description: string;
  values: {
    name: string;
    prompt: string;
    interval: WorkflowInterval['interval'];
    schedule_day?: number;
    schedule_hour?: number;
  };
}

export interface SoftwareFactory {
  id: string;
  name: string;
  repository: WorkflowRepositoryRef;
  description?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  currentRevisionId: string;
}

export interface FactoryImprovementField {
  key: string;
  label: string;
  current?: string;
  proposed?: string;
  kind?: 'text' | 'inline';
}

export interface FactoryImprovementProposal {
  id: string;
  factoryId: string;
  workflowId: string;
  workflowName: string;
  status: 'pending' | 'applied' | 'dismissed' | 'stale';
  summary: string;
  proposedBy?: { login: string; name?: string };
  createdAt: string;
  sourceSessionId?: string | null;
  fields: FactoryImprovementField[];
  instructions?: string;
  updatedAt?: string;
}

export interface DreamMemoryChange {
  id: string;
  changeKind: 'added' | 'updated' | 'removed';
  memoryId: string;
  title?: string;
  previousText?: string | null;
  updatedText?: string | null;
  previousFile?: string;
  updatedFile?: string;
  createdAt: string;
}

export interface DreamRun {
  id: string;
  accountId: string;
  scope: 'personal' | 'repository';
  kind: 'memory_curation' | 'repository_customization' | 'code_review_customization';
  label: string;
  status: 'running' | 'completed' | 'completed_with_warnings' | 'failed' | 'cancelled' | 'awaiting_result';
  startedAt: string;
  finishedAt?: string | null;
  repository?: WorkflowRepositoryRef | null;
  summary?: string | null;
  outcome: 'proposed_changes' | 'no_changes' | 'no_pull_request' | 'unknown';
  pullRequestUrl?: string | null;
  changes: DreamMemoryChange[];
  partial?: boolean;
}

export interface TakeoffAutomation {
  id: string;
  name: string;
  description?: string;
  prompt?: string;
  repository: WorkflowRepositoryRef;
  enabled: boolean;
  schedule?: string;
  lastRunAt?: string | null;
  status: 'active' | 'paused' | 'proposal';
}

export interface TakeoffProjectSettings {
  projectId: string;
  autonomy: CloudProject['autonomy'];
  codeShipping: NonNullable<CloudProject['codeShipping']>;
  repositoryAutonomy: Record<string, { autonomy: CloudProject['autonomy']; codeShipping?: CloudProject['codeShipping'] }>;
  environments: string[];
  connectors: Array<{ id: string; name: string; status: 'connected' | 'disconnected' | 'reconnect_required' }>;
}

export const WORKFLOW_RUN_STATUS_LABELS: Record<WorkflowRunStatus, string> = {
  queued: 'Queued',
  pending: 'Queued',
  running: 'Running',
  succeeded: 'Succeeded',
  blocked: 'Blocked',
  completed_with_blocked_actions: 'Completed with blocked actions',
  failed: 'Failed',
  cancelled: 'Unavailable',
  unavailable: 'Unavailable',
};

export const CLOUD_RUN_ATTENTION_LABELS = {
  critical: 'Critical',
  warning: 'Warning',
} as const;

export function workflowRunStatusLabel(status: WorkflowRunStatus): string {
  return WORKFLOW_RUN_STATUS_LABELS[status] ?? 'Unavailable';
}

export function workflowTriggerLabel(trigger: Pick<WorkflowTrigger, 'kind'>): string {
  switch (trigger.kind) {
    case 'scheduled':
      return 'Scheduled';
    case 'repository_events':
      return 'Repository events';
    default:
      return 'Manual';
  }
}

export function workflowSourceLabel(source: WorkflowSource): string {
  return WORKFLOW_SOURCE_LABELS[source] ?? 'Local';
}

export function describeWorkflowTriggerSummary(triggers: WorkflowTrigger[]): string {
  const kinds = new Set(triggers.map((t) => t.kind));
  if (kinds.has('scheduled') && kinds.has('repository_events')) return 'Scheduled and repository events';
  if (kinds.has('scheduled')) return 'Scheduled';
  if (kinds.has('repository_events')) return 'Repository events';
  return 'Manual';
}

export function describeWorkflowRunTrigger(trigger: WorkflowRun['trigger']): string {
  switch (trigger) {
    case 'scheduled':
      return 'Scheduled';
    case 'catch_up':
      return 'Catch-up';
    case 'api':
      return 'API';
    default:
      return 'Manual';
  }
}

export function describeDreamRunStatus(status: DreamRun['status']): string {
  switch (status) {
    case 'running':
      return 'Running';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    case 'completed_with_warnings':
      return 'Completed with warnings';
    case 'awaiting_result':
      return 'Awaiting result';
    case 'completed':
      return 'Completed';
    default:
      return 'Status unavailable';
  }
}

export function describeDreamScope(scope: DreamRun['scope']): string {
  return scope === 'repository' ? 'Repository customization' : 'Personal';
}

export function dreamChangeKindLabel(kind: DreamMemoryChange['changeKind']): string {
  switch (kind) {
    case 'added':
      return 'Added';
    case 'updated':
      return 'Updated';
    case 'removed':
      return 'Removed';
    default:
      return 'Unknown change';
  }
}

export function repositoryFullName(ref: WorkflowRepositoryRef | null | undefined): string {
  return ref ? `${ref.owner}/${ref.name}` : '';
}

export function normalizeWorkflowName(name: string): string {
  return name.trim();
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: 'chief-of-staff', name: 'Chief of staff', description: 'Keep priorities clear and coordinate sessions and projects.', icon: 'Castle', color: 'blue', featured: true, prompt: "I'd like help with a bit of everything." },
  { id: 'inbox', name: 'Inbox', description: 'Catch me up on the most relevant and recent notifications and messages.', icon: 'Inbox', color: 'blue', prompt: "Catch up on what's new and what needs attention." },
  { id: 'bug-reporter', name: 'Bug reporter', description: 'Turn rough reports into clear, and reproducible GitHub issues.', icon: 'Bug', color: 'red', prompt: 'Turn rough bug reports into clear, reproducible GitHub issues.' },
  { id: 'product-demos', name: 'Product demos', description: 'Create engaging feature demos or explanations in short video format.', icon: 'Clapperboard', color: 'green', prompt: 'Create engaging feature demos or explanations in short video format.' },
  { id: 'kpi-watch', name: 'KPI watch', description: 'Track key metrics and get a concise report.', icon: 'ChartPie', color: 'green', prompt: 'Track key metrics and get a concise report.' },
  { id: 'epic-builder', name: 'Epic builder', description: 'Plan and coordinate a feature per project from issue to shipped.', icon: 'Route', color: 'violet', prompt: 'Plan and coordinate a feature per project from issue to shipped.' },
  { id: 'ci-fixer', name: 'CI fixer', description: 'Find real CI failures and prepare focused fixes.', icon: 'Wrench', color: 'red', prompt: 'Find real CI failures and prepare focused fixes.' },
  { id: 'ci-speedup', name: 'CI speedup', description: 'Reduce CI time without losing validation or coverage.', icon: 'Gauge', color: 'red', prompt: 'Reduce CI time without losing validation or coverage.' },
  { id: 'test-cleanup', name: 'Test cleanup', description: 'Cut low-value test cost while keeping meaningful coverage.', icon: 'FlaskConical', color: 'red', prompt: 'Cut low-value test cost while keeping meaningful coverage.' },
  { id: 'flag-retirement', name: 'Flag retirement', description: 'Retire a stable feature flag safely and in stages.', icon: 'Flag', color: 'red', prompt: 'Retire a stable feature flag safely and in stages.' },
  { id: 'qa', name: 'Q&A', description: 'Get quick answers and keep deeper research organized.', icon: 'MessagesSquare', color: 'neutral', prompt: 'Get quick answers and keep deeper research organized.' },
];

export const AUTOMATION_TEMPLATES: AutomationTemplate[] = [
  {
    title: 'Issue triage',
    description: 'Review the latest GitHub issues and propose priorities and owners.',
    values: { name: 'Issue triage', prompt: 'Review the latest GitHub issues and propose priorities and owners.', interval: 'daily', schedule_hour: 9 },
  },
  {
    title: 'Changelog draft',
    description: 'Summarize key merged PRs this week into a release-note draft.',
    values: { name: 'Changelog draft', prompt: 'Summarize key merged PRs this week into a release-note draft.', interval: 'weekly', schedule_day: 1, schedule_hour: 10 },
  },
  {
    title: 'Repo audit',
    description: 'Audit open PRs and identify blockers or risky changes.',
    values: { name: 'Repo audit', prompt: 'Audit open PRs and identify blockers or risky changes.', interval: 'manual' },
  },
  {
    title: 'Telemetry review',
    description: 'Review a PR for user-facing changes and suggest required telemetry events and properties.',
    values: {
      name: 'Telemetry review',
      prompt:
        'Review the current PR diff for user-facing product changes. Identify whether telemetry is required for new or changed feature usage, feature states, settings enablement, staff/non-staff analysis, unique-user analysis, and user-visible failure states. If telemetry is needed, draft concrete event names, safe low-cardinality properties, restricted properties for sensitive diagnostics, and the frontend or backend owner for each event. If telemetry is not needed, explain why.',
      interval: 'manual',
    },
  },
  {
    title: 'Performance improvements',
    description: 'Identify 10 performance improvements, then open a PR for the highest-impact, lowest-effort one.',
    values: {
      name: 'Performance improvements',
      prompt: 'Identify 10 performance improvements, then open a PR for the highest-impact, lowest-effort one.',
      interval: 'weekly',
      schedule_day: 3,
      schedule_hour: 9,
    },
  },
  {
    title: 'Accessibility audit',
    description: 'Review PRs merged yesterday and summarize any accessibility issues.',
    values: { name: 'Accessibility audit', prompt: 'Review PRs merged yesterday and summarize any accessibility issues.', interval: 'daily', schedule_hour: 8 },
  },
  {
    title: 'Cost tips',
    description: 'Get personalized tips to reduce token usage and cost.',
    values: { name: 'Cost tips', prompt: '/chronicle cost-tips', interval: 'weekly', schedule_day: 1, schedule_hour: 9 },
  },
];
