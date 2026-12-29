export type CloudProjectAutonomy = 'self_manage' | 'propose' | 'manual';

export type CloudProjectMetricKind =
  | 'success_rate'
  | 'completed_runs'
  | 'failed_runs'
  | 'runs'
  | 'pull_requests_merged'
  | 'pull_requests_merged_per_day';

export type CloudProjectMetricWindow = 'day' | 'week';

export type CloudProjectMetricUnit = '%' | 'count' | 'per_day';

export interface CloudProjectGoalMetric {
  id: string;
  name: string;
  metric: CloudProjectMetricKind;
  target: number;
  window: CloudProjectMetricWindow;
  unit: CloudProjectMetricUnit;
}

export interface CloudProjectGoals {
  text: string;
  maxBytes: number;
  updatedAt: string | null;
  updatedBy: 'you' | 'agent' | null;
  metrics: CloudProjectGoalMetric[];
}

export type CloudProjectTabId = 'overview' | 'automations' | 'sessions';

export type CloudProjectGoalPreviewState = 'live' | 'loading' | 'empty' | 'goal' | 'error';

export type CloudProjectOverviewPreviewState = 'live' | 'loading' | 'empty' | 'error';

export type CloudProjectTabPreviewState = 'live' | 'loading' | 'empty' | 'error' | 'waiting';

export type CloudProjectRecoveryNotice =
  | 'live'
  | 'stuck-no-sandbox'
  | 'stuck-retry'
  | 'needs-attention'
  | 'failed'
  | 'sandbox-not-started'
  | 'needs-authorization';

export interface CloudProjectAppearance {
  icon: string;
  color: string;
}

export interface CloudProjectOutputSettings {
  pullRequests: boolean;
  issues: boolean;
  reports: boolean;
}

export interface CloudProjectPreviews {
  goal: CloudProjectGoalPreviewState;
  overview: CloudProjectOverviewPreviewState;
  automations: CloudProjectTabPreviewState;
  sessions: CloudProjectTabPreviewState;
  recoveryNotice: CloudProjectRecoveryNotice;
}

export interface CloudProjectSettings {
  name: string;
  description: string;
  repositories: string[];
  autonomy: CloudProjectAutonomy;
  instruction: string;
  workerLimit: number;
  goalLabel: string;
  appearance: CloudProjectAppearance;
  output: CloudProjectOutputSettings;
  previews: CloudProjectPreviews;
  createdAt: string;
  updatedAt: string;
}

export interface CloudProject {
  id: string;
  repo: string;
  agent: string;
  goals: CloudProjectGoals;
  settings: CloudProjectSettings;
}

export interface CloudProjectSettingsPatch {
  name?: string;
  description?: string;
  repositories?: string[];
  autonomy?: CloudProjectAutonomy;
  instruction?: string;
  workerLimit?: number;
  goalLabel?: string;
  appearance?: Partial<CloudProjectAppearance>;
  output?: Partial<CloudProjectOutputSettings>;
  previews?: Partial<CloudProjectPreviews>;
}

export interface CloudProjectGoalsPatch {
  text?: string;
  updatedBy?: CloudProjectGoals['updatedBy'];
  metrics?: CloudProjectGoalMetric[];
}

export interface CloudProjectPatch {
  repo?: string;
  agent?: string;
  goals?: CloudProjectGoalsPatch;
  settings?: CloudProjectSettingsPatch;
}

export interface CloudProjectCreateInput {
  repo: string;
  agent: string;
  goals?: CloudProjectGoalsPatch;
  settings?: CloudProjectSettingsPatch;
}

export interface CloudProjectsListResult {
  projects: CloudProject[];
}

export interface CloudProjectGetParams {
  id: string;
}

export interface CloudProjectGetResult {
  project: CloudProject;
}

export interface CloudProjectCreateParams extends CloudProjectCreateInput {}

export interface CloudProjectCreateResult {
  project: CloudProject;
}

export interface CloudProjectUpdateParams {
  id: string;
  patch: CloudProjectPatch;
}

export interface CloudProjectUpdateResult {
  project: CloudProject;
}

export interface CloudProjectDeleteParams {
  id: string;
}

export interface CloudProjectDeleteResult {
  id: string;
  deleted: boolean;
}

export interface CloudProjectChangeEvent {
  action: 'created' | 'updated' | 'deleted';
  id: string;
  project?: CloudProject;
}

export const CLOUD_PROJECT_CHANGED_EVENT = 'cloudProjects.changed';
export const CLOUD_PROJECT_DEFAULT_AGENT = 'copilot';
export const CLOUD_PROJECT_GOAL_MAX_BYTES = 8000;
export const CLOUD_PROJECT_MAX_METRICS = 8;
export const CLOUD_PROJECT_MAX_REPOSITORIES = 50;
export const CLOUD_PROJECT_WORKER_LIMIT_MIN = 1;
export const CLOUD_PROJECT_WORKER_LIMIT_MAX = 50;
export const CLOUD_PROJECT_DEFAULT_GOAL_LABEL = 'copilot';
export const CLOUD_PROJECT_GOAL_LABEL_MAX = 50;
export const CLOUD_PROJECT_NAME_MAX = 80;
export const CLOUD_PROJECT_DESCRIPTION_MAX = 280;
export const CLOUD_PROJECT_INSTRUCTION_MAX = 20000;
export const CLOUD_PROJECT_GOAL_TEXT_DEFAULT = 'Ship improvements customers love.';

export const GOAL_METRIC_KINDS: ReadonlyArray<{
  value: CloudProjectMetricKind;
  label: string;
  unit: CloudProjectMetricUnit;
}> = [
  { value: 'success_rate', label: 'Success rate', unit: '%' },
  { value: 'completed_runs', label: 'Completed runs', unit: 'count' },
  { value: 'failed_runs', label: 'Failed runs', unit: 'count' },
  { value: 'runs', label: 'Runs', unit: 'count' },
  { value: 'pull_requests_merged', label: 'Pull requests merged', unit: 'count' },
  { value: 'pull_requests_merged_per_day', label: 'Pull requests merged a day', unit: 'per_day' },
];

export const GOAL_METRIC_WINDOWS: ReadonlyArray<{ value: CloudProjectMetricWindow; label: string }> = [
  { value: 'day', label: 'Last 24 hours' },
  { value: 'week', label: 'Last 7 days' },
];

export const AUTONOMY_OPTIONS: ReadonlyArray<{
  value: CloudProjectAutonomy;
  label: string;
  description: string;
}> = [
  {
    value: 'self_manage',
    label: 'Self manage',
    description: 'The agent plans, ships and follows up on its work without waiting for approval.',
  },
  {
    value: 'propose',
    label: 'Propose first',
    description: 'The agent proposes changes and starts work once you approve them.',
  },
  {
    value: 'manual',
    label: 'Manual',
    description: 'You start every session and the agent only works when asked.',
  },
];

export const GOAL_PREVIEW_STATES: ReadonlyArray<{ value: CloudProjectGoalPreviewState; label: string }> = [
  { value: 'live', label: 'Live' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
  { value: 'goal', label: 'Goal summary' },
  { value: 'error', label: 'Error' },
];

export const OVERVIEW_PREVIEW_STATES: ReadonlyArray<{ value: CloudProjectOverviewPreviewState; label: string }> = [
  { value: 'live', label: 'Live' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
  { value: 'error', label: 'Error' },
];

export const TAB_PREVIEW_STATES: ReadonlyArray<{ value: CloudProjectTabPreviewState; label: string }> = [
  { value: 'live', label: 'Live' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
  { value: 'error', label: 'Error' },
  { value: 'waiting', label: 'Waiting to start' },
];

export const RECOVERY_NOTICES: ReadonlyArray<{
  value: CloudProjectRecoveryNotice;
  label: string;
  tone: 'info' | 'warning' | 'danger';
  description: string;
}> = [
  { value: 'live', label: 'Live', tone: 'info', description: '' },
  {
    value: 'stuck-no-sandbox',
    label: 'Stuck, no cloud instance',
    tone: 'warning',
    description: 'No cloud instance to retry. The project is waiting for a cloud sandbox to run its sessions.',
  },
  {
    value: 'stuck-retry',
    label: 'Stuck, can retry',
    tone: 'warning',
    description: 'This session stopped unexpectedly. Retry it to start a fresh cloud instance.',
  },
  {
    value: 'needs-attention',
    label: 'Needs attention',
    tone: 'warning',
    description: 'A session needs your input before the project can keep going.',
  },
  {
    value: 'failed',
    label: 'Failed',
    tone: 'danger',
    description: 'The last session failed. Check its output, then retry or start a new session.',
  },
  {
    value: 'sandbox-not-started',
    label: "Cloud instance didn't start",
    tone: 'danger',
    description: 'The cloud instance did not start. Try again in a moment.',
  },
  {
    value: 'needs-authorization',
    label: 'Needs authorization',
    tone: 'warning',
    description: 'The cloud project lost access to your GitHub account. Reconnect Cloud Projects in Settings, then try again.',
  },
];

export const CLOUD_PROJECT_COLORS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'blue', label: 'Blue' },
  { value: 'green', label: 'Green' },
  { value: 'purple', label: 'Purple' },
  { value: 'orange', label: 'Orange' },
  { value: 'red', label: 'Red' },
  { value: 'gray', label: 'Gray' },
];

export const CLOUD_PROJECT_ICONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'cloud', label: 'Cloud' },
  { value: 'rocket', label: 'Rocket' },
  { value: 'bug', label: 'Bug' },
  { value: 'shield', label: 'Shield' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'terminal', label: 'Terminal' },
];

export function cloudProjectId(repo: string, agent: string): string {
  return `${repo.trim()}/${agent.trim()}`;
}

export function cloudProjectRoute(repo: string, agent: string): string {
  return `/cloud-projects/${encodeURIComponent(repo)}/${encodeURIComponent(agent)}`;
}

export function metricUnitForKind(kind: CloudProjectMetricKind): CloudProjectMetricUnit {
  return GOAL_METRIC_KINDS.find((option) => option.value === kind)?.unit ?? 'count';
}

export function metricKindLabel(kind: CloudProjectMetricKind): string {
  return GOAL_METRIC_KINDS.find((option) => option.value === kind)?.label ?? kind;
}

export function autonomyLabel(autonomy: CloudProjectAutonomy): string {
  return AUTONOMY_OPTIONS.find((option) => option.value === autonomy)?.label ?? autonomy;
}

export function recoveryNoticeCopy(notice: CloudProjectRecoveryNotice) {
  return RECOVERY_NOTICES.find((option) => option.value === notice) ?? RECOVERY_NOTICES[0];
}

export function createDefaultGoalMetric(
  metric: CloudProjectMetricKind = 'success_rate',
  overrides: Partial<CloudProjectGoalMetric> = {},
): CloudProjectGoalMetric {
  const unit = metricUnitForKind(metric);
  return {
    id: overrides.id ?? `metric-${Math.random().toString(36).slice(2, 10)}`,
    name: overrides.name ?? metricKindLabel(metric),
    metric,
    target: overrides.target ?? (unit === '%' ? 95 : 1),
    window: overrides.window ?? 'week',
    unit,
  };
}

export function createDefaultGoals(overrides: Partial<CloudProjectGoals> = {}): CloudProjectGoals {
  return {
    text: overrides.text ?? CLOUD_PROJECT_GOAL_TEXT_DEFAULT,
    maxBytes: overrides.maxBytes ?? CLOUD_PROJECT_GOAL_MAX_BYTES,
    updatedAt: overrides.updatedAt ?? null,
    updatedBy: overrides.updatedBy ?? null,
    metrics: overrides.metrics ? [...overrides.metrics] : [],
  };
}

export function createDefaultPreviews(overrides: Partial<CloudProjectPreviews> = {}): CloudProjectPreviews {
  return {
    goal: overrides.goal ?? 'live',
    overview: overrides.overview ?? 'live',
    automations: overrides.automations ?? 'live',
    sessions: overrides.sessions ?? 'live',
    recoveryNotice: overrides.recoveryNotice ?? 'live',
  };
}

export function createDefaultSettings(
  now = new Date().toISOString(),
  overrides: Partial<Omit<CloudProjectSettings, 'appearance' | 'output' | 'previews'>> & {
    appearance?: Partial<CloudProjectAppearance>;
    output?: Partial<CloudProjectOutputSettings>;
    previews?: Partial<CloudProjectPreviews>;
  } = {},
): CloudProjectSettings {
  return {
    name: overrides.name ?? 'Untitled project',
    description: overrides.description ?? '',
    repositories: overrides.repositories ? [...overrides.repositories] : [],
    autonomy: overrides.autonomy ?? 'propose',
    instruction: overrides.instruction ?? '',
    workerLimit: overrides.workerLimit ?? 3,
    goalLabel: overrides.goalLabel ?? CLOUD_PROJECT_DEFAULT_GOAL_LABEL,
    appearance: {
      icon: overrides.appearance?.icon ?? 'cloud',
      color: overrides.appearance?.color ?? 'blue',
    },
    output: {
      pullRequests: overrides.output?.pullRequests ?? true,
      issues: overrides.output?.issues ?? true,
      reports: overrides.output?.reports ?? false,
    },
    previews: createDefaultPreviews(overrides.previews),
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  };
}

export function validateGoalText(text: string, maxBytes: number = CLOUD_PROJECT_GOAL_MAX_BYTES): string | null {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > maxBytes) {
    return `The goal doesn't fit this project's ${maxBytes.toLocaleString()}-byte instructions limit. Shorten it to save.`;
  }
  return null;
}

export function validateGoalMetricInput(input: {
  name: string;
  metric: CloudProjectMetricKind;
  target: number;
  window: CloudProjectMetricWindow;
}): string | null {
  const name = input.name.trim();
  if (!name) return 'Enter a name for the metric.';
  if (name.length > 60) return 'A name is at most 60 characters.';
  if (!GOAL_METRIC_KINDS.some((kind) => kind.value === input.metric)) return 'Choose a metric to track.';
  if (!Number.isFinite(input.target) || input.target < 0) return 'Enter a target of 0 or more.';
  if (input.metric === 'success_rate' && input.target > 100) return 'Enter a target percentage from 0 to 100.';
  if (input.target > 1_000_000_000) return 'Enter a target of at most 1,000,000,000.';
  if (input.window !== 'day' && input.window !== 'week') return 'Choose a time window.';
  return null;
}

export function validateWorkerLimit(value: number): string | null {
  if (!Number.isInteger(value) || value < CLOUD_PROJECT_WORKER_LIMIT_MIN) {
    return 'The session limit must be a whole number of at least 1.';
  }
  if (value > CLOUD_PROJECT_WORKER_LIMIT_MAX) {
    return `The session limit can be at most ${CLOUD_PROJECT_WORKER_LIMIT_MAX}.`;
  }
  return null;
}
