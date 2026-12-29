import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  RpcError,
  PROJECT_INSTRUCTIONS_BYTE_LIMIT,
  WORKFLOW_EVENT_NAMES,
  WORKFLOW_RPC,
  byteLength,
  createDefaultFactoryStages,
  createDefaultWorkflowSteps,
  isFactoryAutonomyLevel,
  isFactoryCodeShipping,
  isSoftwareFactoryStatus,
  isWorkflowRunStatus,
  normalizeDreamingScope,
  normalizeFactoryStages,
  normalizeWorkflowName,
  normalizeWorkflowSteps,
  normalizeWorkflowTrigger,
  type AccountAutonomyDefaults,
  type AutomationGroup,
  type AutomationSummary,
  type AutomationsListResult,
  type DreamingGetParams,
  type DreamingGetResult,
  type DreamingRun,
  type DreamingScopeKind,
  type DreamingTimelineEntry,
  type FactoriesCreateParams,
  type FactoriesCreateResult,
  type FactoriesListResult,
  type FactoriesUpdateParams,
  type FactoriesUpdateResult,
  type FactoryDraft,
  type MemoryChange,
  type ProjectAutonomyOverride,
  type ProjectProfile,
  type ProjectProfileGetParams,
  type ProjectProfileGetResult,
  type ProjectProfileListResult,
  type ProjectProfilePatch,
  type ProjectProfileUpdateParams,
  type ProjectProfileUpdateResult,
  type SoftwareFactory,
  type TemplatesListResult,
  type Workflow,
  type WorkflowPatch,
  type WorkflowRun,
  type WorkflowRunLogEntry,
  type WorkflowRunStatus,
  type WorkflowRunTrigger,
  type WorkflowTemplate,
  type WorkflowsChangedEvent,
  type WorkflowsCreateParams,
  type WorkflowsCreateResult,
  type WorkflowsDeleteParams,
  type WorkflowsDeleteResult,
  type WorkflowsGetParams,
  type WorkflowsGetResult,
  type WorkflowsListParams,
  type WorkflowsListResult,
  type WorkflowsRunNowParams,
  type WorkflowsRunNowResult,
  type WorkflowsRunUpdatedEvent,
  type WorkflowsRunsParams,
  type WorkflowsRunsResult,
  type WorkflowsUpdateParams,
  type WorkflowsUpdateResult,
} from '@copilot-rebuild/shared';
import { parseJson } from '../db';
import type { CommandContext, CommandRegistry } from '../registry';

export interface WorkflowsCommandDeps {
  db: DatabaseSync;
}

interface WorkflowRow {
  id: string;
  name: string | null;
  description: string | null;
  trigger: string | null;
  steps: string | null;
  enabled: number | null;
  last_run_at: string | null;
}

interface WorkflowRunRow {
  id: string;
  workflow_id: string;
  status: string | null;
  started_at: string;
  finished_at: string | null;
  log: string | null;
  workflow_name?: string | null;
}

interface SoftwareFactoryRow {
  id: string;
  name: string | null;
  description: string | null;
  goal: string | null;
  repository: string | null;
  autonomy: string | null;
  code_shipping: string | null;
  status: string | null;
  stages: string | null;
  draft_title: string | null;
  draft_prompt: string | null;
  created_at: string;
  updated_at: string;
}

interface ProjectProfileRow {
  project_id: string;
  name: string | null;
  repository: string | null;
  description: string | null;
  instructions: string | null;
  memory_enabled: number | null;
  autonomy: string | null;
  code_shipping: string | null;
  repository_overrides: string | null;
  updated_at: string;
}

interface StoredRunPayload {
  trigger?: WorkflowRunTrigger;
  summary?: string | null;
  error?: string | null;
  entries?: WorkflowRunLogEntry[];
}

const EXTRA_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS software_factories (
    id TEXT PRIMARY KEY,
    name TEXT,
    description TEXT,
    goal TEXT,
    repository TEXT,
    autonomy TEXT,
    code_shipping TEXT,
    status TEXT,
    stages TEXT,
    draft_title TEXT,
    draft_prompt TEXT,
    created_at TEXT,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS project_profiles (
    project_id TEXT PRIMARY KEY,
    name TEXT,
    repository TEXT,
    description TEXT,
    instructions TEXT,
    memory_enabled INTEGER DEFAULT 1,
    autonomy TEXT,
    code_shipping TEXT,
    repository_overrides TEXT,
    updated_at TEXT
  )`,
];

const DEFAULT_REPOSITORY = 'octocat/copilot-desktop';
const DEFAULT_DRIFT_REPOSITORY = 'octocat/hello-world';
const ACCOUNT_DEFAULTS: AccountAutonomyDefaults = { autonomy: 'suggest', codeShipping: 'draft-pr' };
const RUN_LOG_LEVELS = ['info', 'success', 'warning', 'error'];
const RUN_TRIGGERS: WorkflowRunTrigger[] = ['manual', 'scheduled', 'catch-up'];

function publish(ctx: CommandContext, method: string, params: unknown): void {
  if (typeof ctx.broadcast === 'function') ctx.broadcast(method, params);
  else ctx.emit(method, params);
}

function isCloudWorkflowId(id: string): boolean {
  return id.startsWith('cloud-');
}

function toWorkflow(row: WorkflowRow): Workflow {
  return {
    id: row.id,
    name: row.name || 'Untitled automation',
    description: row.description ?? '',
    trigger: normalizeWorkflowTrigger(parseJson(row.trigger, { kind: 'manual' })),
    steps: normalizeWorkflowSteps(parseJson(row.steps, [])),
    enabled: Number(row.enabled ?? 1) !== 0,
    lastRunAt: row.last_run_at ?? null,
  };
}

function normalizeLogEntries(raw: unknown): WorkflowRunLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: WorkflowRunLogEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const level = RUN_LOG_LEVELS.includes(entry.level as string) ? (entry.level as WorkflowRunLogEntry['level']) : 'info';
    entries.push({
      at: typeof entry.at === 'string' ? entry.at : '',
      level,
      stepId: typeof entry.stepId === 'string' ? entry.stepId : null,
      message: typeof entry.message === 'string' ? entry.message : '',
    });
  }
  return entries;
}

function toRun(row: WorkflowRunRow): WorkflowRun {
  const stored = parseJson<StoredRunPayload | WorkflowRunLogEntry[]>(row.log, []);
  const payload: StoredRunPayload = Array.isArray(stored) ? { entries: stored } : stored ?? {};
  const status: WorkflowRunStatus = isWorkflowRunStatus(row.status) ? row.status : 'succeeded';
  const trigger: WorkflowRunTrigger = RUN_TRIGGERS.includes(payload.trigger as WorkflowRunTrigger)
    ? (payload.trigger as WorkflowRunTrigger)
    : 'scheduled';
  const startedMs = Date.parse(row.started_at);
  const finishedMs = row.finished_at ? Date.parse(row.finished_at) : Number.NaN;
  const durationMs = Number.isFinite(startedMs) && Number.isFinite(finishedMs) ? Math.max(0, finishedMs - startedMs) : null;
  const run: WorkflowRun = {
    id: row.id,
    workflowId: row.workflow_id,
    status,
    trigger,
    startedAt: row.started_at,
    finishedAt: row.finished_at ?? null,
    durationMs,
    summary: typeof payload.summary === 'string' ? payload.summary : null,
    error: typeof payload.error === 'string' ? payload.error : null,
    log: normalizeLogEntries(payload.entries),
  };
  if (row.workflow_name) run.workflowName = row.workflow_name;
  return run;
}

function encodeRunPayload(run: WorkflowRun): string {
  const payload: StoredRunPayload = {
    trigger: run.trigger,
    summary: run.summary,
    error: run.error,
    entries: run.log,
  };
  return JSON.stringify(payload);
}

function toFactory(row: SoftwareFactoryRow): SoftwareFactory {
  const autonomy = isFactoryAutonomyLevel(row.autonomy) ? row.autonomy : 'manual';
  const codeShipping = isFactoryCodeShipping(row.code_shipping) ? row.code_shipping : 'draft-pr';
  const status = isSoftwareFactoryStatus(row.status) ? row.status : 'draft';
  return {
    id: row.id,
    name: row.name || 'Untitled factory',
    description: row.description ?? '',
    goal: row.goal ?? '',
    repository: row.repository || DEFAULT_REPOSITORY,
    autonomy,
    codeShipping,
    status,
    stages: normalizeFactoryStages(parseJson(row.stages, [])),
    draftTitle: row.draft_title ?? null,
    draftPrompt: row.draft_prompt ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDraft(factory: SoftwareFactory): FactoryDraft {
  return {
    id: `draft-${factory.id}`,
    factoryId: factory.id,
    title: factory.draftTitle || factory.name,
    prompt: factory.draftPrompt || factory.goal,
    repository: factory.repository,
    autonomy: factory.autonomy,
    status: factory.status,
    updatedAt: factory.updatedAt,
  };
}

function sanitizeRepositoryOverrides(input: unknown): Record<string, ProjectAutonomyOverride> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const result: Record<string, ProjectAutonomyOverride> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const repo = key.trim();
    if (!repo || !value || typeof value !== 'object') continue;
    const raw = value as Record<string, unknown>;
    const override: ProjectAutonomyOverride = {};
    if (isFactoryAutonomyLevel(raw.autonomy)) override.autonomy = raw.autonomy;
    if (isFactoryCodeShipping(raw.codeShipping)) override.codeShipping = raw.codeShipping;
    result[repo] = override;
  }
  return result;
}

function toProjectProfile(row: ProjectProfileRow): ProjectProfile {
  return {
    projectId: row.project_id,
    name: row.name || row.project_id,
    repository: row.repository ?? '',
    description: row.description ?? '',
    instructions: row.instructions ?? '',
    memoryEnabled: Number(row.memory_enabled ?? 1) !== 0,
    autonomy: isFactoryAutonomyLevel(row.autonomy) ? row.autonomy : 'suggest',
    codeShipping: isFactoryCodeShipping(row.code_shipping) ? row.code_shipping : 'draft-pr',
    repositoryOverrides: sanitizeRepositoryOverrides(parseJson(row.repository_overrides, {})),
    updatedAt: row.updated_at,
  };
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'item';
}

function hashString(value: string): number {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function seedWorkflowData(db: DatabaseSync): void {
  const marker = db.prepare("SELECT value FROM settings WHERE key = 'workflows.demoSeeded'").get() as { value?: string } | undefined;
  if (marker) return;

  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const insertWorkflow = db.prepare(
    'INSERT OR IGNORE INTO workflows (id, name, description, trigger, steps, enabled, last_run_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const insertRun = db.prepare(
    'INSERT OR IGNORE INTO workflow_runs (id, workflow_id, status, started_at, finished_at, log) VALUES (?, ?, ?, ?, ?, ?)',
  );

  const makeLog = (startedMs: number, durationMs: number, stepTitles: string[], finalMessage: string, failed: boolean): WorkflowRunLogEntry[] => {
    const entries: WorkflowRunLogEntry[] = [
      { at: new Date(startedMs).toISOString(), level: 'info', stepId: null, message: 'Run started.' },
    ];
    const stepSpan = stepTitles.length > 0 ? (durationMs * 0.8) / stepTitles.length : 0;
    stepTitles.forEach((title, index) => {
      const isLast = index === stepTitles.length - 1;
      entries.push({
        at: new Date(startedMs + stepSpan * (index + 1)).toISOString(),
        level: failed && isLast ? 'error' : 'success',
        stepId: `step-${index + 1}`,
        message: failed && isLast ? `${title}: failed and stopped the run.` : `${title}: completed.`,
      });
    });
    entries.push({
      at: new Date(startedMs + durationMs).toISOString(),
      level: failed ? 'error' : 'success',
      stepId: null,
      message: finalMessage,
    });
    return entries;
  };

  const weeklySteps = normalizeWorkflowSteps([
    { id: 'step-1', title: 'Collect new issues', kind: 'prompt', detail: 'Review issues opened in the last seven days and group them by area.' },
    { id: 'step-2', title: 'Apply labels', kind: 'tool', tool: 'github/label_issue', detail: 'Label obvious bugs, documentation gaps, and feature requests.' },
    { id: 'step-3', title: 'Write triage summary', kind: 'notify', detail: 'Post a short summary of items that need a maintainer decision.' },
  ]);
  const reviewSteps = normalizeWorkflowSteps([
    { id: 'step-1', title: 'Summarize pull request', kind: 'prompt', detail: 'Read the diff and describe the intent, risks, and missing tests.' },
    { id: 'step-2', title: 'Run targeted checks', kind: 'tool', tool: 'shell', detail: 'Execute the package tests that cover the changed files.' },
    { id: 'step-3', title: 'Verify review checklist', kind: 'check', detail: 'Confirm tests, docs, and changelog coverage before approving.' },
  ]);
  const docsSteps = normalizeWorkflowSteps([
    { id: 'step-1', title: 'Scan changed pages', kind: 'prompt', detail: 'Find documentation pages affected by the latest commits.' },
    { id: 'step-2', title: 'Check links', kind: 'check', detail: 'Run the link checker and list any broken links.' },
    { id: 'step-3', title: 'Draft updates', kind: 'notify', detail: 'Summarize the pages that need a refresh.' },
  ]);
  const releaseSteps = normalizeWorkflowSteps([
    { id: 'step-1', title: 'Collect merged pull requests', kind: 'prompt', detail: 'Gather merged pull requests since the last release tag.' },
    { id: 'step-2', title: 'Draft release notes', kind: 'prompt', detail: 'Group changes into features, fixes, and maintenance notes.' },
    { id: 'step-3', title: 'Publish draft', kind: 'notify', detail: 'Open a release notes pull request for editorial review.' },
  ]);
  const securitySteps = normalizeWorkflowSteps([
    { id: 'step-1', title: 'Audit dependencies', kind: 'tool', tool: 'shell', detail: 'Run the dependency audit against the lockfile.' },
    { id: 'step-2', title: 'Verify advisories', kind: 'check', detail: 'Confirm whether reported advisories affect shipped code.' },
    { id: 'step-3', title: 'File security report', kind: 'notify', detail: 'Summarize findings that require a maintainer decision.' },
  ]);

  const workflows = [
    {
      id: 'wf-weekly-triage',
      name: 'Weekly issue triage',
      description: 'Review new issues every Monday, apply labels, and summarize what needs maintainer attention.',
      trigger: { kind: 'weekly', dayOfWeek: 1, hour: 9, minute: 0 },
      steps: weeklySteps,
      enabled: 1,
      lastRunAt: iso(-2 * 86400000),
    },
    {
      id: 'wf-pr-review',
      name: 'Pull request review',
      description: 'Summarize new pull requests, run targeted checks, and verify the review checklist.',
      trigger: { kind: 'repository-event', event: 'pull_request.opened' },
      steps: reviewSteps,
      enabled: 1,
      lastRunAt: iso(-5 * 3600000),
    },
    {
      id: 'wf-docs-sync',
      name: 'Docs sync',
      description: 'Scan documentation pages for drift every evening and report broken links.',
      trigger: { kind: 'daily', hour: 18, minute: 30 },
      steps: docsSteps,
      enabled: 0,
      lastRunAt: iso(-26 * 3600000),
    },
    {
      id: 'cloud-release-notes',
      name: 'Weekly release notes',
      description: 'Collect merged pull requests and draft release notes on GitHub every Thursday.',
      trigger: { kind: 'weekly', dayOfWeek: 4, hour: 16, minute: 0 },
      steps: releaseSteps,
      enabled: 1,
      lastRunAt: iso(-6 * 86400000),
    },
    {
      id: 'cloud-security-sweep',
      name: 'Nightly security sweep',
      description: 'Audit dependencies overnight and report advisories that affect shipped code.',
      trigger: { kind: 'daily', hour: 2, minute: 0 },
      steps: securitySteps,
      enabled: 1,
      lastRunAt: iso(-10 * 3600000),
    },
  ];

  for (const workflow of workflows) {
    insertWorkflow.run(
      workflow.id,
      workflow.name,
      workflow.description,
      JSON.stringify(workflow.trigger),
      JSON.stringify(workflow.steps),
      workflow.enabled,
      workflow.lastRunAt,
    );
  }

  const seededRuns: Array<{
    id: string;
    workflowId: string;
    status: WorkflowRunStatus;
    trigger: WorkflowRunTrigger;
    startedOffsetMs: number;
    durationMs: number;
    stepTitles: string[];
    summary: string;
    error: string | null;
  }> = [
    {
      id: 'run-triage-1',
      workflowId: 'wf-weekly-triage',
      status: 'succeeded',
      trigger: 'scheduled',
      startedOffsetMs: -2 * 86400000 - 42000,
      durationMs: 42000,
      stepTitles: ['Collect new issues', 'Apply labels', 'Write triage summary'],
      summary: 'Triaged 9 new issues and flagged 2 for maintainer review.',
      error: null,
    },
    {
      id: 'run-pr-review-1',
      workflowId: 'wf-pr-review',
      status: 'succeeded',
      trigger: 'scheduled',
      startedOffsetMs: -5 * 3600000 - 76000,
      durationMs: 76000,
      stepTitles: ['Summarize pull request', 'Run targeted checks', 'Verify review checklist'],
      summary: 'Reviewed pull request #148, checks passed, no missing coverage found.',
      error: null,
    },
    {
      id: 'run-docs-sync-1',
      workflowId: 'wf-docs-sync',
      status: 'failed',
      trigger: 'scheduled',
      startedOffsetMs: -26 * 3600000 - 18000,
      durationMs: 18000,
      stepTitles: ['Scan changed pages', 'Check links'],
      summary: 'Stopped while checking documentation links.',
      error: 'Check failed: link checker reported 3 broken links.',
    },
    {
      id: 'run-release-notes-1',
      workflowId: 'cloud-release-notes',
      status: 'succeeded',
      trigger: 'scheduled',
      startedOffsetMs: -6 * 86400000 - 95000,
      durationMs: 95000,
      stepTitles: ['Collect merged pull requests', 'Draft release notes', 'Publish draft'],
      summary: 'Drafted release notes for 12 merged pull requests.',
      error: null,
    },
    {
      id: 'run-security-sweep-1',
      workflowId: 'cloud-security-sweep',
      status: 'blocked',
      trigger: 'scheduled',
      startedOffsetMs: -10 * 3600000 - 54000,
      durationMs: 54000,
      stepTitles: ['Audit dependencies', 'Verify advisories'],
      summary: 'Completed with blocked actions: dependency audit requires review.',
      error: null,
    },
  ];

  for (const run of seededRuns) {
    const startedMs = now + run.startedOffsetMs;
    const log = makeLog(startedMs, run.durationMs, run.stepTitles, run.summary, run.status === 'failed');
    const payload: StoredRunPayload = { trigger: run.trigger, summary: run.summary, error: run.error, entries: log };
    insertRun.run(
      run.id,
      run.workflowId,
      run.status,
      new Date(startedMs).toISOString(),
      new Date(startedMs + run.durationMs).toISOString(),
      JSON.stringify(payload),
    );
  }

  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('workflows.demoSeeded', ?)").run(JSON.stringify(true));
}

function seedFactoryData(db: DatabaseSync): void {
  const count = db.prepare('SELECT COUNT(*) AS n FROM software_factories').get() as { n: number };
  if (count.n > 0) return;
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO software_factories (id, name, description, goal, repository, autonomy, code_shipping, status, stages, draft_title, draft_prompt, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const releaseStages = createDefaultFactoryStages().map((stage) => {
    if (stage.kind === 'plan') return { ...stage, status: 'succeeded' as const, detail: 'Scoped the release into 6 tasks with verification commands.' };
    if (stage.kind === 'implement') return { ...stage, status: 'succeeded' as const, detail: 'All 6 tasks landed on the release branch.' };
    if (stage.kind === 'review') return { ...stage, status: 'running' as const, detail: 'Reviewing the release branch for regressions.' };
    return stage;
  });
  const dependencyStages = createDefaultFactoryStages().map((stage) =>
    stage.kind === 'plan' ? { ...stage, status: 'succeeded' as const, detail: 'Grouped pending dependency updates by risk.' } : stage,
  );

  insert.run(
    'sf-release-train',
    'Release train',
    'Prepare and ship a weekly release train with changelog and verification.',
    'Cut a release every Thursday, group merged pull requests, run the full verification suite, and open the release pull request.',
    'octocat/copilot-desktop',
    'suggest',
    'draft-pr',
    'active',
    JSON.stringify(releaseStages),
    null,
    null,
    now,
    now,
  );
  insert.run(
    'sf-docs-factory',
    'Docs factory',
    'Keep getting started guides and API references aligned with shipped behavior.',
    'Refresh onboarding documentation whenever a feature flag changes or a public API moves.',
    'octocat/docs-site',
    'manual',
    'pull-request',
    'draft',
    JSON.stringify(createDefaultFactoryStages()),
    'Getting started refresh',
    'Update the getting started guides for the new workflow templates and autonomy settings.',
    now,
    now,
  );
  insert.run(
    'sf-dependency-bot',
    'Dependency maintenance',
    'Approve safe patch updates and open grouped pull requests.',
    'Apply low-risk patch and minor dependency updates, run the test suite, and merge when checks pass.',
    'octocat/copilot-desktop',
    'on-their-own',
    'auto-merge',
    'paused',
    JSON.stringify(dependencyStages),
    null,
    null,
    now,
    now,
  );
}

function seedProjectProfileData(db: DatabaseSync): void {
  const count = db.prepare('SELECT COUNT(*) AS n FROM project_profiles').get() as { n: number };
  if (count.n > 0) return;
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO project_profiles (project_id, name, repository, description, instructions, memory_enabled, autonomy, code_shipping, repository_overrides, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insert.run(
    'proj-desktop-app',
    'Copilot Desktop',
    'octocat/copilot-desktop',
    'Desktop client for GitHub Copilot workspaces and automations.',
    'Focus on the copilot-desktop repository. Open draft pull requests. Summarize your work in bullet points.',
    1,
    'suggest',
    'draft-pr',
    JSON.stringify({ 'octocat/copilot-web': { autonomy: 'manual', codeShipping: 'pull-request' } }),
    now,
  );
  insert.run(
    'proj-docs-site',
    'Docs site',
    'octocat/docs-site',
    'Public documentation and getting started guides.',
    'Keep changes scoped to documentation. Link every new page from the navigation.',
    1,
    'manual',
    'pull-request',
    JSON.stringify({}),
    now,
  );
  insert.run(
    'proj-infra',
    'Platform infrastructure',
    'octocat/infra',
    'Shared deployment modules, workflows, and monitoring.',
    'Prefer small reviewable pull requests. Never deploy without passing the infrastructure checks.',
    0,
    'on-their-own',
    'auto-merge',
    JSON.stringify({}),
    now,
  );
}

const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'tpl-weekly-triage',
    name: 'Weekly issue triage',
    description: 'Review new issues every Monday, apply labels, and summarize what needs maintainer attention.',
    kind: 'template',
    category: 'Scheduled',
    trigger: { kind: 'weekly', dayOfWeek: 1, hour: 9, minute: 0 },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Collect new issues', kind: 'prompt', detail: 'Review issues opened in the last seven days and group them by area.' },
      { id: 'step-2', title: 'Apply labels', kind: 'tool', tool: 'github/label_issue', detail: 'Label obvious bugs, documentation gaps, and feature requests.' },
      { id: 'step-3', title: 'Write triage summary', kind: 'notify', detail: 'Post a short summary of items that need a maintainer decision.' },
    ]),
    tags: ['triage', 'issues', 'labels'],
    usageCount: 128,
  },
  {
    id: 'tpl-pr-review',
    name: 'Pull request review',
    description: 'Summarize new pull requests, run targeted checks, and verify the review checklist.',
    kind: 'template',
    category: 'Code review',
    trigger: { kind: 'repository-event', event: 'pull_request.opened' },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Summarize pull request', kind: 'prompt', detail: 'Read the diff and describe the intent, risks, and missing tests.' },
      { id: 'step-2', title: 'Run targeted checks', kind: 'tool', tool: 'shell', detail: 'Execute the package tests that cover the changed files.' },
      { id: 'step-3', title: 'Verify review checklist', kind: 'check', detail: 'Confirm tests, docs, and changelog coverage before approving.' },
    ]),
    tags: ['review', 'pull-requests', 'checks'],
    usageCount: 94,
  },
  {
    id: 'tpl-release-notes',
    name: 'Release notes draft',
    description: 'Collect merged pull requests since the last tag and open a release notes pull request.',
    kind: 'template',
    category: 'Documentation',
    trigger: { kind: 'weekly', dayOfWeek: 4, hour: 16, minute: 0 },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Collect merged pull requests', kind: 'prompt', detail: 'Gather merged pull requests since the last release tag.' },
      { id: 'step-2', title: 'Draft release notes', kind: 'prompt', detail: 'Group changes into features, fixes, and maintenance notes.' },
      { id: 'step-3', title: 'Publish draft', kind: 'notify', detail: 'Open a release notes pull request for editorial review.' },
    ]),
    tags: ['release', 'changelog', 'docs'],
    usageCount: 61,
  },
  {
    id: 'tpl-dependency-audit',
    name: 'Dependency audit',
    description: 'Run a dependency audit every night and report advisories that affect shipped code.',
    kind: 'template',
    category: 'Maintenance',
    trigger: { kind: 'daily', hour: 2, minute: 0 },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Audit dependencies', kind: 'tool', tool: 'shell', detail: 'Run the dependency audit against the lockfile.' },
      { id: 'step-2', title: 'Verify advisories', kind: 'check', detail: 'Confirm whether reported advisories affect shipped code.' },
      { id: 'step-3', title: 'File security report', kind: 'notify', detail: 'Summarize findings that require a maintainer decision.' },
    ]),
    tags: ['security', 'dependencies', 'audit'],
    usageCount: 47,
  },
  {
    id: 'tpl-stale-issues',
    name: 'Stale issue cleanup',
    description: 'Find issues without recent activity, ask for updates, and label stale items.',
    kind: 'template',
    category: 'Maintenance',
    trigger: { kind: 'weekly', dayOfWeek: 5, hour: 15, minute: 0 },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Find stale issues', kind: 'prompt', detail: 'List open issues with no activity for 60 days.' },
      { id: 'step-2', title: 'Apply stale label', kind: 'tool', tool: 'github/update_issue_labels', detail: 'Add the stale label to issues that qualify.' },
      { id: 'step-3', title: 'Post reminder', kind: 'notify', detail: 'Comment with a reminder and close after another 14 days.' },
    ]),
    tags: ['issues', 'cleanup', 'stale'],
    usageCount: 33,
  },
  {
    id: 'tpl-nightly-smoke',
    name: 'Nightly smoke tests',
    description: 'Run the smoke suite every night and open an issue when a check fails.',
    kind: 'template',
    category: 'Scheduled',
    trigger: { kind: 'daily', hour: 3, minute: 0 },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Run smoke suite', kind: 'tool', tool: 'shell', detail: 'Execute the smoke test suite against the default branch.' },
      { id: 'step-2', title: 'Verify results', kind: 'check', detail: 'Confirm every smoke test passed or report the failing set.' },
      { id: 'step-3', title: 'Open failure issue', kind: 'notify', detail: 'File an issue with the failing tests and logs.' },
    ]),
    tags: ['tests', 'nightly', 'smoke'],
    usageCount: 58,
  },
  {
    id: 'skill-changelog',
    name: 'Changelog generator',
    description: 'Turn an existing agent skill into an automation that drafts changelog entries from merged work.',
    kind: 'skill',
    category: 'Documentation',
    trigger: { kind: 'manual' },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Load changelog skill', kind: 'prompt', detail: 'Follow the CHANGELOG skill instructions to group merged changes.' },
      { id: 'step-2', title: 'Write changelog entry', kind: 'notify', detail: 'Append the grouped entry to the project changelog.' },
    ]),
    tags: ['skill', 'changelog'],
    repository: 'github/awesome-copilot',
    skillPath: '.github/skills/changelog/SKILL.md',
    usageCount: 21,
  },
  {
    id: 'skill-test-planner',
    name: 'Test plan builder',
    description: 'Use a repository skill to produce a focused test plan for a pull request.',
    kind: 'skill',
    category: 'Code review',
    trigger: { kind: 'repository-event', event: 'pull_request.opened' },
    steps: normalizeWorkflowSteps([
      { id: 'step-1', title: 'Plan tests from diff', kind: 'prompt', detail: 'Apply the test-plan skill to the pull request diff.' },
      { id: 'step-2', title: 'Post test plan', kind: 'notify', detail: 'Comment with concrete verification steps and commands.' },
    ]),
    tags: ['skill', 'tests', 'review'],
    repository: 'octocat/copilot-desktop',
    skillPath: '.claude/skills/test-plan/SKILL.md',
    usageCount: 17,
  },
];

function buildDreamingRuns(accountId: string, scope: DreamingScopeKind, repository: string | null): DreamingRun[] {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const scopeSlug = scope === 'personal' ? 'personal' : slugify(repository ?? 'repository');
  const seed = hashString(`${accountId}:${scope}:${repository ?? ''}`);
  const repoLabel = repository ?? DEFAULT_DRIFT_REPOSITORY;
  const memoryTopics = ['Review preferences', 'Build commands', 'Code style notes', 'Release checklist', 'Flaky test notes'];
  const definitions: Array<{
    offsetDays: number;
    status: DreamingRun['status'];
    summary: string;
    changes: number;
    failureReason: string | null;
    nextStep: string | null;
    durationMs: number;
  }> = [
    {
      offsetDays: 1,
      status: 'succeeded',
      summary: 'Consolidated durable memories from recent sessions and opened a cleanup pull request.',
      changes: 3,
      failureReason: null,
      nextStep: null,
      durationMs: 142000,
    },
    {
      offsetDays: 3,
      status: 'no-changes',
      summary: 'Reviewed recent sessions and found no memory changes worth keeping.',
      changes: 0,
      failureReason: null,
      nextStep: null,
      durationMs: 48000,
    },
    {
      offsetDays: 5,
      status: 'failed',
      summary: 'Stopped before memory consolidation finished.',
      changes: 0,
      failureReason: 'GitHub API quota was exhausted before memory consolidation finished.',
      nextStep: 'Retry when the GitHub API quota resets.',
      durationMs: 21000,
    },
    {
      offsetDays: 7,
      status: 'succeeded',
      summary: 'Updated repository memories with new build and release guidance.',
      changes: 2,
      failureReason: null,
      nextStep: null,
      durationMs: 118000,
    },
  ];

  return definitions.map((definition, index) => {
    const runStartMs = midnight - definition.offsetDays * 86400000 + 3600000;
    const finishedMs = runStartMs + definition.durationMs;
    const prNumber = scope === 'repository' && definition.status === 'succeeded' ? 170 + index + (seed % 20) : null;
    const createdRun: DreamingRun = {
      id: `dream-${slugify(accountId)}-${scopeSlug}-${index + 1}`,
      accountId,
      scope,
      repository: scope === 'repository' ? repoLabel : null,
      status: definition.status,
      startedAt: new Date(runStartMs).toISOString(),
      finishedAt: new Date(finishedMs).toISOString(),
      summary: definition.summary,
      changesProposed: definition.changes,
      pullRequestNumber: prNumber,
      pullRequestUrl: prNumber ? `https://github.com/${repoLabel}/pull/${prNumber}` : null,
      failureReason: definition.failureReason,
      nextStep: definition.nextStep,
      timeline: [],
      memoryChanges: [],
    };

    const timeline: DreamingTimelineEntry[] = [
      { at: new Date(runStartMs).toISOString(), label: 'Session review', detail: 'Collected recent sessions and repository activity.', tone: 'neutral' },
    ];
    if (definition.status === 'failed') {
      timeline.push({
        at: new Date(finishedMs).toISOString(),
        label: 'Run failed',
        detail: definition.failureReason ?? 'The run failed before reporting memory changes.',
        tone: 'danger',
      });
    } else {
      timeline.push({
        at: new Date(runStartMs + definition.durationMs * 0.45).toISOString(),
        label: 'Memory consolidation',
        detail: definition.changes > 0 ? `Evaluated ${definition.changes + 2} candidate memories.` : 'No candidate memories passed the retention bar.',
        tone: definition.changes > 0 ? 'accent' : 'neutral',
      });
      timeline.push({
        at: new Date(finishedMs).toISOString(),
        label: definition.changes > 0 ? 'Changes proposed' : 'Run complete',
        detail: definition.changes > 0 ? `Proposed ${definition.changes} memory changes.` : 'Finished without proposing changes.',
        tone: definition.changes > 0 ? 'success' : 'neutral',
      });
    }
    createdRun.timeline = timeline;

    const memoryChanges: MemoryChange[] = [];
    for (let changeIndex = 0; changeIndex < definition.changes; changeIndex += 1) {
      const kind: MemoryChange['kind'] = changeIndex === 0 ? 'added' : changeIndex === 1 ? 'updated' : 'removed';
      const topic = memoryTopics[(seed + index + changeIndex) % memoryTopics.length];
      memoryChanges.push({
        id: `mem-${createdRun.id}-${changeIndex + 1}`,
        kind,
        memoryId: `memory-${slugify(topic)}-${index}-${changeIndex}`,
        title: topic,
        before: kind === 'added' ? null : `Earlier note about ${topic.toLowerCase()} kept in memory.`,
        after: kind === 'removed' ? null : `Refined note about ${topic.toLowerCase()} captured from recent sessions.`,
        createdAt: new Date(finishedMs - changeIndex * 1000).toISOString(),
      });
    }
    createdRun.memoryChanges = memoryChanges;
    return createdRun;
  });
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as WorkflowsCommandDeps;
  for (const statement of EXTRA_SCHEMA) db.exec(statement);
  seedWorkflowData(db);
  seedFactoryData(db);
  seedProjectProfileData(db);

  function listWorkflowRows(): WorkflowRow[] {
    return db.prepare('SELECT * FROM workflows ORDER BY (last_run_at IS NULL), last_run_at DESC, rowid DESC').all() as unknown as WorkflowRow[];
  }

  function findWorkflowRow(id: string): WorkflowRow | undefined {
    return db.prepare('SELECT * FROM workflows WHERE id = ?').get(id) as WorkflowRow | undefined;
  }

  function requireWorkflowRow(id: string): WorkflowRow {
    if (!id) throw new RpcError('BAD_REQUEST', 'A workflow id is required');
    const row = findWorkflowRow(id);
    if (!row) throw new RpcError('NOT_FOUND', `Workflow not found: ${id}`);
    return row;
  }

  function listRunRows(workflowId?: string, limit = 50): WorkflowRunRow[] {
    const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
    if (workflowId) {
      return db
        .prepare(
          `SELECT r.*, w.name AS workflow_name FROM workflow_runs r LEFT JOIN workflows w ON w.id = r.workflow_id
           WHERE r.workflow_id = ? ORDER BY r.started_at DESC, r.rowid DESC LIMIT ?`,
        )
        .all(workflowId, safeLimit) as unknown as WorkflowRunRow[];
    }
    return db
      .prepare(
        `SELECT r.*, w.name AS workflow_name FROM workflow_runs r LEFT JOIN workflows w ON w.id = r.workflow_id
         ORDER BY r.started_at DESC, r.rowid DESC LIMIT ?`,
      )
      .all(safeLimit) as unknown as WorkflowRunRow[];
  }

  function latestRunByWorkflow(): Map<string, WorkflowRun> {
    const rows = db
      .prepare(
        `SELECT r.*, w.name AS workflow_name FROM workflow_runs r LEFT JOIN workflows w ON w.id = r.workflow_id
         ORDER BY r.started_at DESC, r.rowid DESC`,
      )
      .all() as unknown as WorkflowRunRow[];
    const latest = new Map<string, WorkflowRun>();
    for (const row of rows) {
      if (!latest.has(row.workflow_id)) latest.set(row.workflow_id, toRun(row));
    }
    return latest;
  }

  function withLatestRun(workflow: Workflow, latest: Map<string, WorkflowRun>): Workflow {
    return { ...workflow, latestRun: latest.get(workflow.id) ?? null };
  }

  function insertRun(workflow: Workflow, run: WorkflowRun): void {
    db.prepare(
      'INSERT INTO workflow_runs (id, workflow_id, status, started_at, finished_at, log) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(run.id, workflow.id, run.status, run.startedAt, run.finishedAt, encodeRunPayload(run));
  }

  function simulateRun(workflow: Workflow): WorkflowRun {
    const now = Date.now();
    const stepDurationMs = 850;
    const failingStep = workflow.steps.find((step) => step.kind === 'check' && /\b(fail|error|broken)\b/i.test(step.detail));
    const executedSteps = failingStep ? workflow.steps.slice(0, workflow.steps.indexOf(failingStep) + 1) : workflow.steps;
    const totalMs = Math.max(1400, executedSteps.length * stepDurationMs + 500);
    const startedMs = now - totalMs;
    const runId = `run-${randomUUID().slice(0, 8)}`;
    const log: WorkflowRunLogEntry[] = [
      {
        at: new Date(startedMs).toISOString(),
        level: 'info',
        stepId: null,
        message: `Manual run started for "${workflow.name}".`,
      },
    ];
    let error: string | null = null;
    executedSteps.forEach((step, index) => {
      const isFailing = failingStep?.id === step.id;
      const at = new Date(startedMs + stepDurationMs * (index + 1)).toISOString();
      if (isFailing) {
        error = `Check failed: ${step.title}`;
        log.push({ at, level: 'error', stepId: step.id, message: `${step.title} failed: ${step.detail || 'check did not pass.'}` });
        return;
      }
      const detail = step.kind === 'tool' && step.tool ? `${step.tool} — ${step.detail}` : step.detail;
      log.push({ at, level: 'success', stepId: step.id, message: `${step.title}: ${detail || 'completed.'}` });
    });
    const finishedAt = new Date(now).toISOString();
    const summary = error
      ? `Run stopped at "${failingStep?.title ?? 'check'}" and needs attention.`
      : `Completed ${executedSteps.length} ${executedSteps.length === 1 ? 'step' : 'steps'} for "${workflow.name}".`;
    log.push({ at: finishedAt, level: error ? 'error' : 'success', stepId: null, message: summary });
    return {
      id: runId,
      workflowId: workflow.id,
      workflowName: workflow.name,
      status: error ? 'failed' : 'succeeded',
      trigger: 'manual',
      startedAt: new Date(startedMs).toISOString(),
      finishedAt,
      durationMs: totalMs,
      summary,
      error,
      log,
    };
  }

  registry.register<WorkflowsListParams | undefined, WorkflowsListResult>(WORKFLOW_RPC.list, (params) => {
    const query = params?.query?.trim().toLowerCase() ?? '';
    const enabledFilter = params?.enabled;
    const latest = latestRunByWorkflow();
    const workflows = listWorkflowRows()
      .map((row) => withLatestRun(toWorkflow(row), latest))
      .filter((workflow) => {
        if (enabledFilter !== undefined && workflow.enabled !== enabledFilter) return false;
        if (!query) return true;
        return (
          workflow.name.toLowerCase().includes(query) ||
          workflow.description.toLowerCase().includes(query) ||
          workflow.id.toLowerCase().includes(query)
        );
      });
    return { workflows };
  });

  registry.register<WorkflowsGetParams, WorkflowsGetResult>(WORKFLOW_RPC.get, (params) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'workflows.get requires an id');
    const row = requireWorkflowRow(id);
    const runs = listRunRows(id, 20).map(toRun);
    const workflow: Workflow = { ...toWorkflow(row), latestRun: runs[0] ?? null };
    return { workflow, runs };
  });

  registry.register<WorkflowsCreateParams, WorkflowsCreateResult>(WORKFLOW_RPC.create, (params, ctx) => {
    const name = normalizeWorkflowName(params?.name);
    if (!name) throw new RpcError('BAD_REQUEST', 'Workflow name is required');
    const description = typeof params?.description === 'string' ? params.description.trim() : '';
    const trigger = normalizeWorkflowTrigger(params?.trigger);
    const parsedSteps = normalizeWorkflowSteps(params?.steps);
    const steps = parsedSteps.length > 0 ? parsedSteps : createDefaultWorkflowSteps(name);
    const enabled = params?.enabled === undefined ? 1 : params.enabled ? 1 : 0;
    const id = `wf-${slugify(name)}-${randomUUID().slice(0, 6)}`;
    db.prepare(
      'INSERT INTO workflows (id, name, description, trigger, steps, enabled, last_run_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, name, description, JSON.stringify(trigger), JSON.stringify(steps), enabled, null);
    const workflow: Workflow = { ...toWorkflow(requireWorkflowRow(id)), latestRun: null };
    publish(ctx, WORKFLOW_EVENT_NAMES.changed, { reason: 'created', workflowId: id } satisfies WorkflowsChangedEvent);
    return { workflow };
  });

  registry.register<WorkflowsUpdateParams, WorkflowsUpdateResult>(WORKFLOW_RPC.update, (params, ctx) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'workflows.update requires an id');
    const currentRow = requireWorkflowRow(id);
    const current = toWorkflow(currentRow);
    const patch: WorkflowPatch = params?.patch ?? {};
    let nextName = current.name;
    if (patch.name !== undefined) {
      nextName = normalizeWorkflowName(patch.name);
      if (!nextName) throw new RpcError('BAD_REQUEST', 'Workflow name is required');
    }
    const nextDescription = patch.description !== undefined ? String(patch.description).trim() : current.description;
    const nextTrigger = patch.trigger !== undefined ? normalizeWorkflowTrigger(patch.trigger) : current.trigger;
    const nextSteps = patch.steps !== undefined ? normalizeWorkflowSteps(patch.steps) : current.steps;
    const nextEnabled = patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : current.enabled ? 1 : 0;
    db.prepare(
      'UPDATE workflows SET name = ?, description = ?, trigger = ?, steps = ?, enabled = ? WHERE id = ?',
    ).run(nextName, nextDescription, JSON.stringify(nextTrigger), JSON.stringify(nextSteps), nextEnabled, id);
    const latest = latestRunByWorkflow();
    const workflow = withLatestRun(toWorkflow(requireWorkflowRow(id)), latest);
    publish(ctx, WORKFLOW_EVENT_NAMES.changed, { reason: 'updated', workflowId: id } satisfies WorkflowsChangedEvent);
    return { workflow };
  });

  registry.register<WorkflowsDeleteParams, WorkflowsDeleteResult>(WORKFLOW_RPC.delete, (params, ctx) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'workflows.delete requires an id');
    requireWorkflowRow(id);
    db.prepare('DELETE FROM workflow_runs WHERE workflow_id = ?').run(id);
    db.prepare('DELETE FROM workflows WHERE id = ?').run(id);
    publish(ctx, WORKFLOW_EVENT_NAMES.changed, { reason: 'deleted', workflowId: id } satisfies WorkflowsChangedEvent);
    return { id, deleted: true };
  });

  registry.register<WorkflowsRunsParams | undefined, WorkflowsRunsResult>(WORKFLOW_RPC.runs, (params) => {
    const workflowId = params?.workflowId?.trim() || undefined;
    if (workflowId && !findWorkflowRow(workflowId)) {
      throw new RpcError('NOT_FOUND', `Workflow not found: ${workflowId}`);
    }
    const limit = params?.limit ?? 50;
    return { runs: listRunRows(workflowId, limit).map(toRun) };
  });

  registry.register<WorkflowsRunNowParams, WorkflowsRunNowResult>(WORKFLOW_RPC.runNow, (params, ctx) => {
    const workflowId = params?.workflowId;
    if (!workflowId) throw new RpcError('BAD_REQUEST', 'workflows.runNow requires a workflowId');
    const row = requireWorkflowRow(workflowId);
    const current = toWorkflow(row);
    if (!current.enabled) throw new RpcError('CONFLICT', 'This automation is disabled. Enable it before running.');
    const run = simulateRun(current);
    insertRun(current, run);
    db.prepare('UPDATE workflows SET last_run_at = ? WHERE id = ?').run(run.finishedAt, workflowId);
    const latest = latestRunByWorkflow();
    const workflow = withLatestRun(toWorkflow(requireWorkflowRow(workflowId)), latest);
    publish(ctx, WORKFLOW_EVENT_NAMES.runUpdated, { workflowId, run } satisfies WorkflowsRunUpdatedEvent);
    publish(ctx, WORKFLOW_EVENT_NAMES.changed, { reason: 'updated', workflowId } satisfies WorkflowsChangedEvent);
    return { workflow, run };
  });

  registry.register<undefined, TemplatesListResult>(WORKFLOW_RPC.templatesList, () => {
    return { templates: WORKFLOW_TEMPLATES.map((template) => ({ ...template })) };
  });

  registry.register<undefined, AutomationsListResult>(WORKFLOW_RPC.automationsList, () => {
    const workflows = listWorkflowRows().map(toWorkflow);
    const allRuns = listRunRows(undefined, 200).map(toRun);
    const runsByWorkflow = new Map<string, WorkflowRun[]>();
    for (const run of allRuns) {
      const list = runsByWorkflow.get(run.workflowId) ?? [];
      list.push(run);
      runsByWorkflow.set(run.workflowId, list);
    }

    const groupDefinitions: Array<{ id: string; name: string; description: string; ownerType: AutomationGroup['ownerType']; repository: string | null; match: (workflow: Workflow) => boolean }> = [
      {
        id: 'group-cloud',
        name: 'Cloud automations',
        description: 'Automations that run on GitHub-managed runners and report back to this desktop.',
        ownerType: 'shared',
        repository: DEFAULT_REPOSITORY,
        match: (workflow) => isCloudWorkflowId(workflow.id),
      },
      {
        id: 'group-repository-events',
        name: 'Repository events',
        description: 'Automations triggered by pull requests, issues, comments, or pushes.',
        ownerType: 'personal',
        repository: null,
        match: (workflow) => workflow.trigger.kind === 'repository-event',
      },
      {
        id: 'group-scheduled',
        name: 'Scheduled automations',
        description: 'Automations that run on an hourly, daily, or weekly cadence.',
        ownerType: 'personal',
        repository: null,
        match: (workflow) => workflow.trigger.kind === 'hourly' || workflow.trigger.kind === 'daily' || workflow.trigger.kind === 'weekly',
      },
      {
        id: 'group-manual',
        name: 'Manual runs',
        description: 'Automations started on demand from the gallery or a workflow run.',
        ownerType: 'personal',
        repository: null,
        match: (workflow) => workflow.trigger.kind === 'manual',
      },
    ];

    const membership = new Map<string, string>();
    for (const group of groupDefinitions) {
      for (const workflow of workflows) {
        if (membership.has(workflow.id)) continue;
        if (group.match(workflow)) membership.set(workflow.id, group.id);
      }
    }

    const automations: AutomationSummary[] = workflows.map((workflow) => {
      const recentRuns = (runsByWorkflow.get(workflow.id) ?? []).slice(0, 5);
      const latestRun = recentRuns[0] ?? null;
      const cloud = isCloudWorkflowId(workflow.id);
      const status: AutomationSummary['status'] = !workflow.enabled
        ? 'disabled'
        : latestRun?.status === 'blocked'
          ? 'needs-input'
          : 'active';
      return {
        workflow: { ...workflow, latestRun },
        source: cloud ? 'cloud' : 'local',
        ownership: cloud ? 'shared' : 'personal',
        repository: cloud ? DEFAULT_REPOSITORY : null,
        status,
        latestRun,
        recentRuns,
        pendingImprovements: latestRun?.status === 'failed' ? 1 : 0,
        groupId: membership.get(workflow.id) ?? null,
      };
    });

    const groups: AutomationGroup[] = groupDefinitions
      .map((definition): AutomationGroup => {
        const members = workflows.filter((workflow) => membership.get(workflow.id) === definition.id);
        const memberIds = members.map((workflow) => workflow.id);
        const hasAttention = members.some((workflow) => {
          const latest = runsByWorkflow.get(workflow.id)?.[0];
          return latest?.status === 'failed' || latest?.status === 'blocked';
        });
        return {
          id: definition.id,
          name: definition.name,
          description: definition.description,
          repository: definition.repository,
          memberIds,
          ownerType: definition.ownerType,
          status: hasAttention ? 'attention' : 'ready',
        };
      })
      .filter((group) => group.memberIds.length > 0);

    const counts = {
      total: automations.length,
      active: automations.filter((item) => item.status === 'active').length,
      disabled: automations.filter((item) => item.status === 'disabled').length,
      needsInput: automations.filter((item) => item.status === 'needs-input').length,
      groups: groups.length,
    };
    return { automations, groups, counts };
  });

  registry.register<undefined, FactoriesListResult>(WORKFLOW_RPC.factoriesList, () => {
    const rows = db.prepare('SELECT * FROM software_factories ORDER BY updated_at DESC, rowid DESC').all() as unknown as SoftwareFactoryRow[];
    const factories = rows.map(toFactory);
    const drafts = factories.filter((factory) => factory.status === 'draft').map(toDraft);
    return { factories, drafts };
  });

  registry.register<FactoriesCreateParams, FactoriesCreateResult>(WORKFLOW_RPC.factoriesCreate, (params) => {
    const name = normalizeWorkflowName(params?.name);
    if (!name) throw new RpcError('BAD_REQUEST', 'Factory name is required');
    const now = new Date().toISOString();
    const id = `sf-${slugify(name)}-${randomUUID().slice(0, 6)}`;
    const description = typeof params?.description === 'string' ? params.description.trim() : '';
    const goal = typeof params?.goal === 'string' ? params.goal.trim() : '';
    const repository = typeof params?.repository === 'string' && params.repository.trim() ? params.repository.trim() : DEFAULT_REPOSITORY;
    const autonomy = isFactoryAutonomyLevel(params?.autonomy) ? params.autonomy : 'manual';
    const codeShipping = isFactoryCodeShipping(params?.codeShipping) ? params.codeShipping : 'draft-pr';
    const parsedStages = normalizeFactoryStages(params?.stages);
    const stages = parsedStages.length > 0 ? parsedStages : createDefaultFactoryStages();
    db.prepare(
      `INSERT INTO software_factories (id, name, description, goal, repository, autonomy, code_shipping, status, stages, draft_title, draft_prompt, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, name, description, goal, repository, autonomy, codeShipping, 'draft', JSON.stringify(stages), name, goal, now, now);
    const row = db.prepare('SELECT * FROM software_factories WHERE id = ?').get(id) as unknown as SoftwareFactoryRow;
    return { factory: toFactory(row) };
  });

  registry.register<FactoriesUpdateParams, FactoriesUpdateResult>(WORKFLOW_RPC.factoriesUpdate, (params) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'factories.update requires an id');
    const row = db.prepare('SELECT * FROM software_factories WHERE id = ?').get(id) as SoftwareFactoryRow | undefined;
    if (!row) throw new RpcError('NOT_FOUND', `Factory not found: ${id}`);
    const current = toFactory(row);
    const patch = params?.patch ?? {};
    let nextName = current.name;
    if (patch.name !== undefined) {
      nextName = normalizeWorkflowName(patch.name);
      if (!nextName) throw new RpcError('BAD_REQUEST', 'Factory name is required');
    }
    const nextDescription = patch.description !== undefined ? String(patch.description).trim() : current.description;
    const nextGoal = patch.goal !== undefined ? String(patch.goal).trim() : current.goal;
    const nextRepository = patch.repository !== undefined && patch.repository.trim() ? patch.repository.trim() : current.repository;
    const nextAutonomy = patch.autonomy !== undefined && isFactoryAutonomyLevel(patch.autonomy) ? patch.autonomy : current.autonomy;
    const nextCodeShipping =
      patch.codeShipping !== undefined && isFactoryCodeShipping(patch.codeShipping) ? patch.codeShipping : current.codeShipping;
    const nextStatus = patch.status !== undefined && isSoftwareFactoryStatus(patch.status) ? patch.status : current.status;
    const nextStages = patch.stages !== undefined ? normalizeFactoryStages(patch.stages) : current.stages;
    const nextDraftTitle = patch.draftTitle !== undefined ? patch.draftTitle?.trim() || null : current.draftTitle;
    const nextDraftPrompt = patch.draftPrompt !== undefined ? patch.draftPrompt?.trim() || null : current.draftPrompt;
    const updatedAt = new Date().toISOString();
    db.prepare(
      `UPDATE software_factories SET name = ?, description = ?, goal = ?, repository = ?, autonomy = ?, code_shipping = ?, status = ?, stages = ?, draft_title = ?, draft_prompt = ?, updated_at = ? WHERE id = ?`,
    ).run(
      nextName,
      nextDescription,
      nextGoal,
      nextRepository,
      nextAutonomy,
      nextCodeShipping,
      nextStatus,
      JSON.stringify(nextStages),
      nextDraftTitle,
      nextDraftPrompt,
      updatedAt,
      id,
    );
    const updated = db.prepare('SELECT * FROM software_factories WHERE id = ?').get(id) as unknown as SoftwareFactoryRow;
    return { factory: toFactory(updated) };
  });

  function listProjectProfileRows(): ProjectProfileRow[] {
    return db.prepare('SELECT * FROM project_profiles ORDER BY updated_at DESC, name ASC').all() as unknown as ProjectProfileRow[];
  }

  registry.register<undefined, ProjectProfileListResult>(WORKFLOW_RPC.projectProfileList, () => {
    return {
      profiles: listProjectProfileRows().map(toProjectProfile),
      accountDefaults: { ...ACCOUNT_DEFAULTS },
    };
  });

  registry.register<ProjectProfileGetParams, ProjectProfileGetResult>(WORKFLOW_RPC.projectProfileGet, (params) => {
    const projectId = params?.projectId;
    if (!projectId) throw new RpcError('BAD_REQUEST', 'projectProfile.get requires a projectId');
    const row = db.prepare('SELECT * FROM project_profiles WHERE project_id = ?').get(projectId) as ProjectProfileRow | undefined;
    if (!row) throw new RpcError('NOT_FOUND', `Project not found: ${projectId}`);
    return { profile: toProjectProfile(row), accountDefaults: { ...ACCOUNT_DEFAULTS } };
  });

  registry.register<ProjectProfileUpdateParams, ProjectProfileUpdateResult>(WORKFLOW_RPC.projectProfileUpdate, (params) => {
    const projectId = params?.projectId;
    if (!projectId) throw new RpcError('BAD_REQUEST', 'projectProfile.update requires a projectId');
    const row = db.prepare('SELECT * FROM project_profiles WHERE project_id = ?').get(projectId) as ProjectProfileRow | undefined;
    if (!row) throw new RpcError('NOT_FOUND', `Project not found: ${projectId}`);
    const current = toProjectProfile(row);
    const patch: ProjectProfilePatch = params?.patch ?? {};
    let nextName = current.name;
    if (patch.name !== undefined) {
      nextName = normalizeWorkflowName(patch.name);
      if (!nextName) throw new RpcError('BAD_REQUEST', 'Project name is required');
    }
    const nextRepository = patch.repository !== undefined ? String(patch.repository).trim() : current.repository;
    const nextDescription = patch.description !== undefined ? String(patch.description) : current.description;
    const nextInstructions = patch.instructions !== undefined ? String(patch.instructions) : current.instructions;
    const instructionBytes = byteLength(nextInstructions);
    if (instructionBytes > PROJECT_INSTRUCTIONS_BYTE_LIMIT) {
      throw new RpcError(
        'BAD_REQUEST',
        `Instructions are ${instructionBytes} bytes. Shorten to ${PROJECT_INSTRUCTIONS_BYTE_LIMIT} bytes or fewer to save.`,
      );
    }
    const nextMemoryEnabled = patch.memoryEnabled !== undefined ? Boolean(patch.memoryEnabled) : current.memoryEnabled;
    const nextAutonomy = patch.autonomy !== undefined && isFactoryAutonomyLevel(patch.autonomy) ? patch.autonomy : current.autonomy;
    const nextCodeShipping =
      patch.codeShipping !== undefined && isFactoryCodeShipping(patch.codeShipping) ? patch.codeShipping : current.codeShipping;
    const nextOverrides = patch.repositoryOverrides !== undefined ? sanitizeRepositoryOverrides(patch.repositoryOverrides) : current.repositoryOverrides;
    const updatedAt = new Date().toISOString();
    db.prepare(
      `UPDATE project_profiles SET name = ?, repository = ?, description = ?, instructions = ?, memory_enabled = ?, autonomy = ?, code_shipping = ?, repository_overrides = ?, updated_at = ? WHERE project_id = ?`,
    ).run(
      nextName,
      nextRepository,
      nextDescription,
      nextInstructions,
      nextMemoryEnabled ? 1 : 0,
      nextAutonomy,
      nextCodeShipping,
      JSON.stringify(nextOverrides),
      updatedAt,
      projectId,
    );
    const updated = db.prepare('SELECT * FROM project_profiles WHERE project_id = ?').get(projectId) as unknown as ProjectProfileRow;
    return { profile: toProjectProfile(updated) };
  });

  registry.register<DreamingGetParams, DreamingGetResult>(WORKFLOW_RPC.dreamingGet, (params) => {
    const accountId = params?.accountId?.trim();
    if (!accountId) throw new RpcError('BAD_REQUEST', 'dreaming.get requires an accountId');
    const scopeParam = typeof params?.scope === 'string' ? params.scope : 'personal';
    const normalized = normalizeDreamingScope(scopeParam);
    const repository = normalized.repository ?? DEFAULT_DRIFT_REPOSITORY;
    const personalRuns = buildDreamingRuns(accountId, 'personal', null);
    const repositoryRuns = buildDreamingRuns(accountId, 'repository', repository);
    const runs = normalized.scope === 'personal' ? personalRuns : repositoryRuns;
    const runId = typeof params?.runId === 'string' && params.runId.trim() ? params.runId.trim() : '';
    const run = runId ? runs.find((candidate) => candidate.id === runId) ?? null : runs[0] ?? null;
    return { run, runs, personalRuns, repositoryRuns, memoryDetailsAvailable: true };
  });
}
