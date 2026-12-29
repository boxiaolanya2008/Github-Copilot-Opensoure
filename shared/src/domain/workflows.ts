export const WORKFLOW_RPC = {
  listWorkflows: 'list_workflows',
  createWorkflow: 'create_workflow',
  updateWorkflow: 'update_workflow',
  deleteWorkflow: 'delete_workflow',
  runWorkflowNow: 'run_workflow_now',
  cancelWorkflowRun: 'cancel_workflow_run',
  deleteWorkflowRun: 'delete_workflow_run',
  listWorkflowRuns: 'list_workflow_runs',
  getWorkflowRun: 'get_workflow_run',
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
  workflowRunUpdated: 'workflow_run_updated',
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

export type WorkflowStepKind = 'prompt' | 'run_command';

export interface WorkflowStep {
  id?: string;
  kind: WorkflowStepKind;
  title?: string;
  prompt?: string;
  command?: string;
  cwd?: string;
  timeoutMs?: number;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  prompt: string;
  steps?: WorkflowStep[];
  workspaceId?: string | null;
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

export type WorkflowRunStepStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped' | 'cancelled';

export interface WorkflowStepLog {
  timestamp: string;
  level: 'info' | 'error';
  message: string;
}

export interface WorkflowRunStep {
  id: string;
  kind: WorkflowStepKind;
  title?: string;
  prompt?: string;
  command?: string;
  cwd?: string;
  timeoutMs?: number;
  status: WorkflowRunStepStatus;
  startedAt?: string | null;
  finishedAt?: string | null;
  output?: string;
  error?: string | null;
  exitCode?: number | null;
  logs: WorkflowStepLog[];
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
  steps?: WorkflowRunStep[];
  updatedAt?: string;
}

export interface WorkflowGroup {
  id: string;
  name: string;
  description?: string;
  repository?: WorkflowRepositoryRef | null;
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

export const CLOUD_NOT_CONNECTED_CODE = 'cloud_not_connected';

export const CLOUD_NOT_CONNECTED_MESSAGE =
  "Not connected. This local build doesn't have access to the GitHub Cloud API, so cloud automations, cloud projects, software factories, takeoff and dreaming are unavailable.";

export const WORKFLOW_STEP_KIND_LABELS: Record<WorkflowStepKind, string> = {
  prompt: 'Prompt',
  run_command: 'Run command',
};

export const WORKFLOW_RUN_STEP_STATUS_LABELS: Record<WorkflowRunStepStatus, string> = {
  pending: 'Pending',
  running: 'Running',
  succeeded: 'Succeeded',
  failed: 'Failed',
  skipped: 'Skipped',
  cancelled: 'Cancelled',
};

export function workflowStepKindLabel(kind: WorkflowStepKind): string {
  return WORKFLOW_STEP_KIND_LABELS[kind] ?? 'Prompt';
}

export function workflowRunStepStatusLabel(status: WorkflowRunStepStatus): string {
  return WORKFLOW_RUN_STEP_STATUS_LABELS[status] ?? 'Pending';
}

export function effectiveWorkflowSteps(workflow: Pick<Workflow, 'prompt' | 'steps'>): WorkflowStep[] {
  if (Array.isArray(workflow.steps) && workflow.steps.length > 0) return workflow.steps;
  const prompt = workflow.prompt.trim();
  return prompt ? [{ kind: 'prompt', prompt: workflow.prompt }] : [];
}
