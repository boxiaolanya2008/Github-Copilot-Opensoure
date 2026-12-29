import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  WORKFLOW_EVENTS,
  PROJECT_TEMPLATES,
  WORKFLOW_RPC,
  type CloudProject,
  type CloudProjectRepository,
  type CloudRunMessage,
  type CloudWorkflow,
  type CloudWorkflowRun,
  type DreamMemoryChange,
  type DreamRun,
  type FactoryImprovementProposal,
  type SoftwareFactory,
  type TakeoffAutomation,
  type TakeoffProjectSettings,
  type Workflow,
  type WorkflowGroup,
  type WorkflowRepositoryRef,
  type WorkflowRun,
  type WorkflowTrigger,
} from '../../../shared/src/domain/workflows';
import type { CommandRegistry, CommandContext } from '../registry';
import { readKv, writeKv } from '../db';

interface CommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

const SEED_FLAG_KEY = 'workflows_domain_seed';

class WorkflowCommandError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'WorkflowCommandError';
    this.code = code;
  }
}

function listRecords<T>(db: DatabaseSync, collection: string): T[] {
  const rows = db.prepare('SELECT data FROM records WHERE collection = ? ORDER BY updated_at ASC').all(collection) as Array<{ data: string }>;
  const items: T[] = [];
  for (const row of rows) {
    try {
      items.push(JSON.parse(row.data) as T);
    } catch {
      // Ignore corrupt rows so one bad record does not hide the rest of the collection.
    }
  }
  return items;
}

function getRecord<T>(db: DatabaseSync, collection: string, id: string): T | undefined {
  const row = db.prepare('SELECT data FROM records WHERE collection = ? AND id = ?').get(collection, id) as { data: string } | undefined;
  if (!row) return undefined;
  try {
    return JSON.parse(row.data) as T;
  } catch {
    return undefined;
  }
}

function putRecord<T extends { id: string; updatedAt?: string }>(db: DatabaseSync, collection: string, record: T): T {
  const updatedAt = record.updatedAt ?? new Date().toISOString();
  db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  ).run(collection, record.id, JSON.stringify({ ...record, updatedAt }), updatedAt);
  return { ...record, updatedAt };
}

function deleteRecord(db: DatabaseSync, collection: string, id: string): boolean {
  const result = db.prepare('DELETE FROM records WHERE collection = ? AND id = ?').run(collection, id);
  return Number(result.changes) > 0;
}

function stringParam(params: Record<string, unknown>, key: string): string | undefined {
  const value = params[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function requiredId(params: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = stringParam(params, key);
    if (value) return value;
  }
  throw new WorkflowCommandError(`Missing required parameter: ${keys[0]}`, 'invalid_request');
}

function repoFromParam(value: unknown): WorkflowRepositoryRef | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const owner = typeof record.owner === 'string' ? record.owner : '';
  const name = typeof record.name === 'string' ? record.name : typeof record.repo === 'string' ? record.repo : '';
  if (!owner || !name) return null;
  return { owner, name };
}

function isoDaysAgo(days: number, hours = 0): string {
  return new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString();
}

function seedWorkflowDomain(db: DatabaseSync): void {
  if (readKv<boolean>(db, SEED_FLAG_KEY, false)) return;
  const repo: WorkflowRepositoryRef = { owner: 'octocat', name: 'github-app' };
  const author = { login: 'octocat', name: 'The Octocat' };

  const workflows: Workflow[] = [
    {
      id: 'wf_issue_triage',
      name: 'Issue triage',
      description: 'Review the latest GitHub issues and propose priorities and owners.',
      prompt: 'Review the latest GitHub issues and propose priorities and owners.',
      repository: repo,
      disabled: false,
      triggers: [{ kind: 'scheduled', cron: '0 9 * * *', label: 'Daily' }],
      tools: ['github/get_issue', 'github/update_issue_labels', 'github/add_issue_comment'],
      model: 'auto',
      createdBy: author,
      createdAt: isoDaysAgo(21),
      updatedAt: isoDaysAgo(3),
      currentRevisionId: 'rev_wf_issue_triage_2',
      source: 'local',
      groupIds: ['grp_quality'],
      lastRunAt: isoDaysAgo(0, 2),
    },
    {
      id: 'wf_changelog_draft',
      name: 'Changelog draft',
      description: 'Summarize key merged PRs this week into a release-note draft.',
      prompt: 'Summarize key merged PRs this week into a release-note draft.',
      repository: repo,
      disabled: false,
      triggers: [{ kind: 'scheduled', cron: '0 10 * * 1', label: 'Weekly' }],
      tools: ['github/list_pull_requests', 'github/create_pull_request'],
      model: 'auto',
      createdBy: author,
      createdAt: isoDaysAgo(18),
      updatedAt: isoDaysAgo(5),
      currentRevisionId: 'rev_wf_changelog_draft_1',
      source: 'local',
      groupIds: [],
      lastRunAt: isoDaysAgo(4),
    },
    {
      id: 'wf_repo_audit',
      name: 'Repo audit',
      description: 'Audit open PRs and identify blockers or risky changes.',
      prompt: 'Audit open PRs and identify blockers or risky changes.',
      repository: repo,
      disabled: false,
      triggers: [{ kind: 'manual' }],
      tools: ['github/list_pull_requests', 'github/submit_pending_pull_request_review'],
      createdBy: author,
      createdAt: isoDaysAgo(12),
      updatedAt: isoDaysAgo(2),
      currentRevisionId: 'rev_wf_repo_audit_1',
      source: 'local',
      groupIds: ['grp_quality'],
      lastRunAt: isoDaysAgo(1),
    },
    {
      id: 'wf_telemetry_review',
      name: 'Telemetry review',
      description: 'Review a PR for user-facing changes and suggest required telemetry events and properties.',
      prompt: 'Review a PR for user-facing changes and suggest required telemetry events and properties.',
      repository: repo,
      disabled: true,
      triggers: [{ kind: 'repository_events', events: ['pull_request.opened', 'pull_request.synchronize'], label: 'Pull request' }],
      tools: ['github/add_pull_request_review_comment'],
      createdBy: author,
      createdAt: isoDaysAgo(9),
      updatedAt: isoDaysAgo(9),
      currentRevisionId: 'rev_wf_telemetry_review_1',
      source: 'local',
      groupIds: [],
      lastRunAt: null,
    },
  ];

  const runs: WorkflowRun[] = [
    {
      id: 'run_issue_triage_1',
      workflowId: 'wf_issue_triage',
      status: 'succeeded',
      trigger: 'scheduled',
      startedAt: isoDaysAgo(0, 2),
      finishedAt: isoDaysAgo(0, 1),
      sessionId: 'chat_run_issue_triage_1',
      repository: repo,
      summary: 'Triaged 14 issues and proposed priorities and owners.',
    },
    {
      id: 'run_issue_triage_2',
      workflowId: 'wf_issue_triage',
      status: 'failed',
      trigger: 'scheduled',
      startedAt: isoDaysAgo(1, 2),
      finishedAt: isoDaysAgo(1, 1),
      sessionId: 'chat_run_issue_triage_2',
      error: 'Request failed with status 502: GitHub API was temporarily unavailable.',
      repository: repo,
    },
    {
      id: 'run_repo_audit_1',
      workflowId: 'wf_repo_audit',
      status: 'completed_with_blocked_actions',
      trigger: 'manual',
      startedAt: isoDaysAgo(1),
      finishedAt: isoDaysAgo(1),
      sessionId: 'chat_run_repo_audit_1',
      blockedActions: 2,
      repository: repo,
      summary: 'Found 3 risky changes and posted review comments.',
    },
    {
      id: 'run_changelog_1',
      workflowId: 'wf_changelog_draft',
      status: 'running',
      trigger: 'scheduled',
      startedAt: isoDaysAgo(0, 1),
      sessionId: 'chat_run_changelog_1',
      repository: repo,
    },
  ];

  const cloudWorkflows: CloudWorkflow[] = [
    {
      id: 'cwf_nightly_triage',
      name: 'Nightly issue triage',
      description: 'Review the latest GitHub issues and propose priorities and owners.',
      prompt: 'Review the latest GitHub issues and propose priorities and owners.',
      disabled: false,
      repository: repo,
      model: 'auto',
      tools: ['github/get_issue', 'github/update_issue_labels', 'github/add_issue_comment'],
      triggers: [{ event: 'schedule', cron: '0 9 * * *', label: 'Daily' }],
      createdBy: author,
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(1),
      currentRevisionId: 'rev_cwf_nightly_triage_1',
      environment: 'GitHub Cloud',
      branch: 'main',
    },
    {
      id: 'cwf_pr_review',
      name: 'Pull request review',
      description: 'Review new pull requests and report risky changes.',
      prompt: 'Review new pull requests and report risky changes.',
      disabled: false,
      repository: repo,
      tools: ['github/submit_pending_pull_request_review', 'github/add_pull_request_review_comment'],
      triggers: [{ event: 'pull_request', label: 'Pull request', filters: { types: 'opened,synchronize' } }],
      createdBy: author,
      createdAt: isoDaysAgo(8),
      updatedAt: isoDaysAgo(2),
      currentRevisionId: 'rev_cwf_pr_review_1',
      environment: 'GitHub Cloud',
      branch: 'main',
    },
  ];

  const cloudRuns: CloudWorkflowRun[] = [
    {
      id: 'crun_nightly_1',
      workflowId: 'cwf_nightly_triage',
      status: 'succeeded',
      trigger: 'scheduled',
      startedAt: isoDaysAgo(0, 3),
      finishedAt: isoDaysAgo(0, 2),
      sessionId: 'cloud_session_nightly_1',
      summary: 'Triaged 9 new issues and labeled 4 as needs triage.',
    },
    {
      id: 'crun_nightly_2',
      workflowId: 'cwf_nightly_triage',
      status: 'failed',
      trigger: 'scheduled',
      startedAt: isoDaysAgo(1, 3),
      finishedAt: isoDaysAgo(1, 2),
      error: 'The workflow run failed because the repository was not trusted.',
      attention: { severity: 'warning', message: 'Run failed before the agent could start.', suggested_fix: 'Check the repository trust settings.' },
    },
    {
      id: 'crun_pr_1',
      workflowId: 'cwf_pr_review',
      status: 'running',
      trigger: 'manual',
      startedAt: isoDaysAgo(0, 1),
    },
  ];

  const groups: WorkflowGroup[] = [
    {
      id: 'grp_quality',
      name: 'Code quality',
      description: 'Improve triage and review quality across repositories.',
      repository: repo,
      memberIds: ['wf_issue_triage', 'wf_repo_audit'],
      version: 3,
      updatedAt: isoDaysAgo(2),
      improverId: 'cwf_pr_review',
    },
  ];

  const cloudProjects: CloudProject[] = [
    {
      id: 'cp_checkout',
      name: 'Checkout reliability',
      description: 'Keep checkout fast and reliable.',
      goal: 'Make checkout reliable: no failed payouts and p95 checkout under 2s.',
      icon: 'Castle',
      color: 'blue',
      repositories: [
        { id: 'repo_github_app', fullName: 'octocat/github-app', owner: 'octocat', name: 'github-app', private: false, defaultBranch: 'main', pushAccess: true },
      ],
      repositoriesComplete: true,
      templateId: 'chief-of-staff',
      state: 'active',
      autonomy: 'semi_autonomous',
      codeShipping: 'propose',
      sessionLimit: 3,
      metrics: [
        { id: 'metric_success', name: 'Success rate', measure: 'success_rate', comparison: 'at_least', target: 90, window: '7d' },
        { id: 'metric_runs', name: 'Runs', measure: 'runs', comparison: 'at_least', target: 20, window: '7d' },
      ],
      memory: { instructions: 'Focus on reducing failed runs before increasing automation.', memoryEnabled: true, updatedAt: isoDaysAgo(1), updatedBy: 'agent' },
      improvementContext: [{ id: 'ctx_pr_1', kind: 'pull_request', title: 'Fix retry handling on checkout webhook', citedBy: 2 }],
      needsYouCount: 1,
      createdBy: author,
      createdAt: isoDaysAgo(16),
      updatedAt: isoDaysAgo(0, 4),
      agentReady: true,
      origin: 'projects',
    },
    {
      id: 'cp_docs',
      name: 'Docs refresh',
      description: 'Keep documentation in sync with releases.',
      goal: 'Ship improvements customers love.',
      icon: 'Inbox',
      color: 'green',
      repositories: [
        { id: 'repo_docs', fullName: 'octocat/docs', owner: 'octocat', name: 'docs', private: false, defaultBranch: 'main', pushAccess: false },
      ],
      repositoriesComplete: true,
      templateId: 'kpi-watch',
      state: 'stopped',
      autonomy: 'supervised',
      sessionLimit: 2,
      metrics: [],
      improvementContext: [],
      needsYouCount: 0,
      createdBy: author,
      createdAt: isoDaysAgo(30),
      updatedAt: isoDaysAgo(11),
      agentReady: false,
      origin: 'projects',
    },
  ];

  const factories: SoftwareFactory[] = [
    {
      id: 'sf_quality',
      name: 'Code quality',
      repository: repo,
      description: 'Improve automations that triage issues and review pull requests.',
      enabled: true,
      createdAt: isoDaysAgo(10),
      updatedAt: isoDaysAgo(1),
      currentRevisionId: 'sfrev_quality_2',
    },
  ];

  const proposals: FactoryImprovementProposal[] = [
    {
      id: 'prop_1',
      factoryId: 'sf_quality',
      workflowId: 'wf_issue_triage',
      workflowName: 'Issue triage',
      status: 'pending',
      summary: 'Ask for reproduction steps before assigning priority.',
      proposedBy: author,
      createdAt: isoDaysAgo(0, 5),
      sourceSessionId: 'chat_run_issue_triage_1',
      instructions:
        'Review the latest GitHub issues and propose priorities and owners. When a bug report has no reproduction steps, ask the reporter for them before assigning a priority.',
      fields: [
        {
          key: 'instructions',
          label: 'Instructions',
          kind: 'inline',
          current: 'Review the latest GitHub issues and propose priorities and owners.',
          proposed:
            'Review the latest GitHub issues and propose priorities and owners. When a bug report has no reproduction steps, ask the reporter for them before assigning a priority.',
        },
        { key: 'reasoning_effort', label: 'Reasoning effort', current: '(empty / default)', proposed: 'medium' },
        { key: 'triggers', label: 'Triggers and schedule', current: 'Daily at 9:00 AM', proposed: 'Daily at 9:00 AM' },
      ],
    },
    {
      id: 'prop_2',
      factoryId: 'sf_quality',
      workflowId: 'wf_repo_audit',
      workflowName: 'Repo audit',
      status: 'pending',
      summary: 'Include draft pull requests in the audit.',
      proposedBy: author,
      createdAt: isoDaysAgo(0, 7),
      sourceSessionId: 'chat_run_repo_audit_1',
      instructions: 'Audit open PRs, including drafts, and identify blockers or risky changes.',
      fields: [
        {
          key: 'instructions',
          label: 'Instructions',
          kind: 'inline',
          current: 'Audit open PRs and identify blockers or risky changes.',
          proposed: 'Audit open PRs, including drafts, and identify blockers or risky changes.',
        },
      ],
    },
  ];

  const dreamRuns: DreamRun[] = [
    {
      id: 'dr_personal_1',
      accountId: 'octocat',
      scope: 'personal',
      kind: 'memory_curation',
      label: 'Memory curation',
      status: 'completed',
      startedAt: isoDaysAgo(0, 4),
      finishedAt: isoDaysAgo(0, 3),
      summary: 'Updated 2 memories and added 1 new memory from recent sessions.',
      outcome: 'no_pull_request',
      partial: false,
      changes: [
        {
          id: 'dm_1',
          changeKind: 'updated',
          memoryId: 'mem_prefers_small_prs',
          title: 'Prefers small pull requests',
          previousText: 'Prefers pull requests under 400 lines.',
          updatedText: 'Prefers pull requests under 400 lines with a short summary at the top.',
          createdAt: isoDaysAgo(0, 3),
        },
        {
          id: 'dm_2',
          changeKind: 'added',
          memoryId: 'mem_runs_typecheck',
          title: 'Runs typecheck before pushing',
          updatedText: 'Always run the targeted typecheck before pushing changes.',
          createdAt: isoDaysAgo(0, 3),
        },
      ],
    },
    {
      id: 'dr_personal_running',
      accountId: 'octocat',
      scope: 'personal',
      kind: 'memory_curation',
      label: 'Memory curation',
      status: 'running',
      startedAt: isoDaysAgo(0, 1),
      summary: null,
      outcome: 'unknown',
      changes: [],
    },
    {
      id: 'dr_repo_1',
      accountId: 'octocat',
      scope: 'repository',
      kind: 'repository_customization',
      label: 'Repository customization',
      status: 'completed_with_warnings',
      startedAt: isoDaysAgo(1),
      finishedAt: isoDaysAgo(1),
      repository: repo,
      summary: 'Proposed repository guidance updates in a pull request.',
      outcome: 'proposed_changes',
      pullRequestUrl: 'https://github.com/octocat/github-app/pull/42',
      partial: true,
      changes: [
        {
          id: 'dm_3',
          changeKind: 'added',
          memoryId: 'mem_review_guidance',
          title: 'Review guidance',
          updatedText: 'Ask for tests when changing workflow run status handling.',
          updatedFile: '.github/instructions/review.instructions.md',
          createdAt: isoDaysAgo(1),
        },
        {
          id: 'dm_4',
          changeKind: 'removed',
          memoryId: 'mem_old_conventions',
          title: 'Old conventions',
          previousText: 'Use the legacy CSS class names for new pages.',
          previousFile: '.github/instructions/style.instructions.md',
          createdAt: isoDaysAgo(1),
        },
      ],
    },
  ];

  for (const workflow of workflows) putRecord(db, 'workflows', workflow);
  for (const run of runs) putRecord(db, 'workflow_runs', { ...run, updatedAt: run.finishedAt ?? run.startedAt });
  for (const workflow of cloudWorkflows) putRecord(db, 'cloud_workflows', workflow);
  for (const run of cloudRuns) putRecord(db, 'cloud_workflow_runs', { ...run, updatedAt: run.finishedAt ?? run.startedAt });
  for (const group of groups) putRecord(db, 'workflow_groups', group);
  for (const project of cloudProjects) putRecord(db, 'cloud_projects', project);
  for (const factory of factories) putRecord(db, 'software_factories', factory);
  for (const proposal of proposals) putRecord(db, 'factory_proposals', { ...proposal, updatedAt: proposal.createdAt });
  for (const run of dreamRuns) putRecord(db, 'dream_runs', { ...run, updatedAt: run.finishedAt ?? run.startedAt });
  writeKv(db, SEED_FLAG_KEY, true);
}

function buildTriggersFromParams(params: Record<string, unknown>): WorkflowTrigger[] {
  const raw = params.triggers;
  if (Array.isArray(raw)) {
    const triggers: WorkflowTrigger[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      const kind = record.kind;
      if (kind !== 'manual' && kind !== 'scheduled' && kind !== 'repository_events') continue;
      triggers.push({
        kind,
        label: typeof record.label === 'string' ? record.label : undefined,
        cron: typeof record.cron === 'string' ? record.cron : undefined,
        events: Array.isArray(record.events) ? record.events.filter((e): e is string => typeof e === 'string') : undefined,
        filters: record.filters && typeof record.filters === 'object' ? (record.filters as Record<string, string>) : undefined,
      });
    }
    if (triggers.length > 0) return triggers;
  }
  const interval = typeof params.interval === 'string' ? params.interval : undefined;
  if (interval && interval !== 'manual') {
    if (interval === 'cron' && typeof params.cron === 'string' && params.cron.length > 0) {
      return [{ kind: 'scheduled', cron: params.cron, label: 'CRON' }];
    }
    const minute = Number(params.schedule_minute ?? 0);
    const hour = Number(params.schedule_hour ?? 9);
    if (interval === 'hourly') return [{ kind: 'scheduled', cron: `${minute} * * * *`, label: 'Hourly' }];
    if (interval === 'daily') return [{ kind: 'scheduled', cron: `${minute} ${hour} * * *`, label: 'Daily' }];
    if (interval === 'weekly') {
      const day = Number(params.schedule_day ?? 1);
      return [{ kind: 'scheduled', cron: `${minute} ${hour} * * ${day}`, label: 'Weekly' }];
    }
    if (interval === 'monthly') return [{ kind: 'scheduled', cron: `${minute} ${hour} 1 * *`, label: 'Monthly' }];
  }
  return [{ kind: 'manual' }];
}

function workflowToolList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function hasTool(workflow: { tools?: unknown }, name: string): boolean {
  return Array.isArray(workflow.tools) && workflow.tools.includes(name);
}

function takeoffAutomationFromWorkflow(workflow: Workflow | CloudWorkflow): TakeoffAutomation {
  const scheduleTrigger = workflow.triggers.find((t) => 'kind' in t ? t.kind === 'scheduled' : Boolean(t.cron || t.event === 'schedule'));
  const lastRun = 'lastRunAt' in workflow ? workflow.lastRunAt ?? null : null;
  return {
    id: workflow.id,
    name: workflow.name,
    description: workflow.description,
    prompt: workflow.prompt,
    repository: workflow.repository as WorkflowRepositoryRef,
    enabled: !workflow.disabled,
    schedule: scheduleTrigger ? ('cron' in scheduleTrigger ? scheduleTrigger.cron : undefined) ?? scheduleTrigger.label : undefined,
    lastRunAt: lastRun,
    status: workflow.disabled ? 'paused' : 'active',
  };
}

export function registerCommands(registry: CommandRegistry, deps: CommandDeps): void {
  seedWorkflowDomain(deps.db);

  const emit = (event: string, payload: Record<string, unknown>) => {
    deps.broadcast({ type: event, ...payload });
  };

  const loadWorkflow = (id: string): Workflow => {
    const workflow = getRecord<Workflow>(deps.db, 'workflows', id);
    if (!workflow) throw new WorkflowCommandError('That automation wasn\'t found. Choose another automation from the list.', 'workflow_not_found');
    return workflow;
  };

  const loadCloudWorkflow = (id: string): CloudWorkflow => {
    const workflow = getRecord<CloudWorkflow>(deps.db, 'cloud_workflows', id);
    if (!workflow) {
      throw new WorkflowCommandError('This cloud automation may have been deleted or may not be available from one of your GitHub repositories.', 'workflow_not_found');
    }
    return workflow;
  };

  const createRunForWorkflow = (workflow: Workflow, trigger: WorkflowRun['trigger'], ctx: CommandContext): WorkflowRun => {
    const run: WorkflowRun = {
      id: `run_${randomUUID()}`,
      workflowId: workflow.id,
      workflowName: workflow.name,
      status: 'running',
      trigger,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      sessionId: `chat_${randomUUID()}`,
      repository: workflow.repository,
    };
    putRecord(deps.db, 'workflow_runs', { ...run, updatedAt: run.startedAt });
    workflow.lastRunAt = run.startedAt;
    putRecord(deps.db, 'workflows', workflow);
    emit(WORKFLOW_EVENTS.workflowRunStarted, { workflowId: workflow.id, run });
    return run;
  };

  registry.register(WORKFLOW_RPC.listWorkflows, () => {
    const workflows = listRecords<Workflow>(deps.db, 'workflows');
    return { workflows, hasLoaded: true };
  });

  registry.register(WORKFLOW_RPC.createWorkflow, (params, ctx) => {
    const now = new Date().toISOString();
    const name = stringParam(params, 'name')?.trim() || 'Scheduled automation';
    const prompt = stringParam(params, 'prompt') ?? '';
    const repository = repoFromParam(params.repository);
    const triggers = buildTriggersFromParams(params);

    if (params.run_in_cloud === true && repository) {
      const cloudWorkflow: CloudWorkflow = {
        id: `cwf_${randomUUID()}`,
        name,
        description: stringParam(params, 'description'),
        prompt,
        disabled: params.disabled === true,
        repository,
        model: stringParam(params, 'model'),
        reasoningEffort: stringParam(params, 'reasoning_effort'),
        tools: workflowToolList(params.tools),
        triggers: triggers.map((t) => ({ event: t.kind === 'scheduled' ? 'schedule' : t.kind, cron: t.cron, label: t.label, filters: t.filters })),
        runLimit: typeof params.run_limit === 'number' ? params.run_limit : undefined,
        requireActorWritePermission: params.require_actor_write_permission === true,
        createdBy: { login: 'octocat', name: 'The Octocat' },
        createdAt: now,
        updatedAt: now,
        currentRevisionId: `rev_${randomUUID()}`,
        environment: stringParam(params, 'environment') ?? 'GitHub Cloud',
        branch: stringParam(params, 'branch'),
      };
      putRecord(deps.db, 'cloud_workflows', cloudWorkflow);
      emit(WORKFLOW_EVENTS.cloudWorkflowCreated, { workflow: cloudWorkflow });
      emit(WORKFLOW_EVENTS.workflowsChanged, {});
      return { workflow: cloudWorkflow, cloud: true };
    }

    const workflow: Workflow = {
      id: `wf_${randomUUID()}`,
      name,
      description: stringParam(params, 'description'),
      prompt,
      repository,
      disabled: params.disabled === true,
      triggers,
      tools: workflowToolList(params.tools),
      model: stringParam(params, 'model'),
      reasoningEffort: stringParam(params, 'reasoning_effort'),
      runLimit: typeof params.run_limit === 'number' ? params.run_limit : undefined,
      usageLimits: params.usage_limits && typeof params.usage_limits === 'object' ? (params.usage_limits as Workflow['usageLimits']) : undefined,
      requireActorWritePermission: params.require_actor_write_permission === true,
      createdBy: { login: 'octocat', name: 'The Octocat' },
      createdAt: now,
      updatedAt: now,
      currentRevisionId: `rev_${randomUUID()}`,
      source: repository ? 'local' : 'chat',
      groupIds: [],
      lastRunAt: null,
    };
    putRecord(deps.db, 'workflows', workflow);
    emit(WORKFLOW_EVENTS.workflowCreated, { workflow });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    if (params.run_now === true) {
      const run = createRunForWorkflow(workflow, 'manual', ctx);
      return { workflow, run };
    }
    return { workflow };
  });

  registry.register(WORKFLOW_RPC.updateWorkflow, (params) => {
    const id = requiredId(params, 'id', 'workflow_id');
    const existing = loadWorkflow(id);
    const next: Workflow = { ...existing, updatedAt: new Date().toISOString(), currentRevisionId: `rev_${randomUUID()}` };
    if (typeof params.name === 'string') next.name = params.name;
    if (typeof params.description === 'string') next.description = params.description;
    if (typeof params.prompt === 'string') next.prompt = params.prompt;
    if (typeof params.disabled === 'boolean') next.disabled = params.disabled;
    if (typeof params.model === 'string') next.model = params.model;
    if (typeof params.reasoning_effort === 'string') next.reasoningEffort = params.reasoning_effort;
    if (typeof params.run_limit === 'number') next.runLimit = params.run_limit;
    if (params.tools !== undefined) next.tools = workflowToolList(params.tools);
    if (params.triggers !== undefined) next.triggers = buildTriggersFromParams(params);
    else if (typeof params.interval === 'string') next.triggers = buildTriggersFromParams(params);
    if (params.repository !== undefined) next.repository = repoFromParam(params.repository);
    if (typeof params.require_actor_write_permission === 'boolean') next.requireActorWritePermission = params.require_actor_write_permission;
    if (params.usage_limits && typeof params.usage_limits === 'object') next.usageLimits = params.usage_limits as Workflow['usageLimits'];
    const saved = putRecord(deps.db, 'workflows', next);
    emit(WORKFLOW_EVENTS.workflowUpdated, { workflow: saved });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    return { workflow: saved };
  });

  registry.register(WORKFLOW_RPC.deleteWorkflow, (params) => {
    const id = requiredId(params, 'id', 'workflow_id');
    if (!deleteRecord(deps.db, 'workflows', id)) {
      throw new WorkflowCommandError('That automation wasn\'t found. Choose another automation from the list.', 'workflow_not_found');
    }
    for (const run of listRecords<WorkflowRun>(deps.db, 'workflow_runs')) {
      if (run.workflowId === id) deleteRecord(deps.db, 'workflow_runs', run.id);
    }
    for (const group of listRecords<WorkflowGroup>(deps.db, 'workflow_groups')) {
      if (group.memberIds.includes(id)) {
        putRecord(deps.db, 'workflow_groups', { ...group, memberIds: group.memberIds.filter((memberId) => memberId !== id), updatedAt: new Date().toISOString() });
      }
    }
    emit(WORKFLOW_EVENTS.workflowDeleted, { workflowId: id });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    return { ok: true };
  });

  registry.register(WORKFLOW_RPC.runWorkflowNow, (params, ctx) => {
    const id = requiredId(params, 'id', 'workflow_id', 'automation_id');
    const workflow = loadWorkflow(id);
    if (workflow.disabled) throw new WorkflowCommandError('Enable this automation before starting a run.', 'workflow_disabled');
    return { run: createRunForWorkflow(workflow, 'manual', ctx) };
  });

  registry.register(WORKFLOW_RPC.listWorkflowRuns, (params) => {
    const workflowId = stringParam(params, 'workflow_id') ?? stringParam(params, 'id');
    const limit = typeof params.limit === 'number' && params.limit > 0 ? params.limit : 50;
    const all = listRecords<WorkflowRun>(deps.db, 'workflow_runs')
      .filter((run) => !workflowId || run.workflowId === workflowId)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    const runs = all.slice(0, limit);
    return { runs, total: all.length, next_cursor: all.length > limit ? String(limit) : null };
  });

  registry.register(WORKFLOW_RPC.listWorkflowRunsBatch, (params) => {
    const ids = Array.isArray(params.workflow_ids) ? params.workflow_ids.filter((id): id is string => typeof id === 'string') : [];
    const runsByWorkflow: Record<string, WorkflowRun[]> = {};
    for (const id of ids) runsByWorkflow[id] = [];
    for (const run of listRecords<WorkflowRun>(deps.db, 'workflow_runs').sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))) {
      if (!ids.length || ids.includes(run.workflowId)) {
        (runsByWorkflow[run.workflowId] ??= []).push(run);
      }
    }
    return { runs_by_workflow: runsByWorkflow };
  });

  registry.register(WORKFLOW_RPC.cancelWorkflowRun, (params, ctx) => {
    const id = requiredId(params, 'run_id', 'id');
    const run = getRecord<WorkflowRun>(deps.db, 'workflow_runs', id);
    if (run) {
      const next: WorkflowRun = { ...run, status: 'cancelled', finishedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      putRecord(deps.db, 'workflow_runs', next);
      emit(WORKFLOW_EVENTS.workflowRunCompleted, { workflowId: run.workflowId, run: next });
      return { run: next };
    }
    const cloudRun = getRecord<CloudWorkflowRun>(deps.db, 'cloud_workflow_runs', id);
    if (cloudRun) {
      const next: CloudWorkflowRun = { ...cloudRun, status: 'cancelled', finishedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      putRecord(deps.db, 'cloud_workflow_runs', next);
      emit(WORKFLOW_EVENTS.workflowRunCompleted, { workflowId: cloudRun.workflowId, run: next });
      return { run: next };
    }
    void ctx;
    throw new WorkflowCommandError('That automation run wasn\'t found. Open Automations to choose another run.', 'workflow_run_not_found');
  });

  registry.register(WORKFLOW_RPC.deleteWorkflowRun, (params) => {
    const id = requiredId(params, 'run_id', 'id');
    if (!deleteRecord(deps.db, 'workflow_runs', id) && !deleteRecord(deps.db, 'cloud_workflow_runs', id)) {
      throw new WorkflowCommandError('That automation run wasn\'t found. Open Automations to choose another run.', 'workflow_run_not_found');
    }
    emit(WORKFLOW_EVENTS.workflowRunDeleted, { runId: id });
    return { ok: true };
  });

  registry.register(WORKFLOW_RPC.listCloudWorkflows, () => {
    return { workflows: listRecords<CloudWorkflow>(deps.db, 'cloud_workflows') };
  });

  registry.register(WORKFLOW_RPC.getCloudWorkflow, (params) => {
    const id = requiredId(params, 'id', 'workflow_id');
    const workflow = loadCloudWorkflow(id);
    const runs = listRecords<CloudWorkflowRun>(deps.db, 'cloud_workflow_runs')
      .filter((run) => run.workflowId === id)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return { workflow, runs };
  });

  registry.register(WORKFLOW_RPC.createCloudWorkflow, (params) => {
    const now = new Date().toISOString();
    const repository = repoFromParam(params.repository);
    if (!repository) throw new WorkflowCommandError('No repository is selected yet.', 'invalid_request');
    const workflow: CloudWorkflow = {
      id: `cwf_${randomUUID()}`,
      name: stringParam(params, 'name') ?? 'Scheduled automation',
      description: stringParam(params, 'description'),
      prompt: stringParam(params, 'prompt') ?? '',
      disabled: params.disabled === true,
      repository,
      model: stringParam(params, 'model'),
      reasoningEffort: stringParam(params, 'reasoning_effort'),
      tools: workflowToolList(params.tools),
      triggers: Array.isArray(params.triggers)
        ? (params.triggers as CloudWorkflow['triggers'])
        : buildTriggersFromParams(params).map((t) => ({ event: t.kind === 'scheduled' ? 'schedule' : t.kind, cron: t.cron, label: t.label })),
      runLimit: typeof params.run_limit === 'number' ? params.run_limit : undefined,
      usageLimits: params.usage_limits && typeof params.usage_limits === 'object' ? (params.usage_limits as CloudWorkflow['usageLimits']) : undefined,
      requireActorWritePermission: params.require_actor_write_permission === true,
      createdBy: { login: 'octocat', name: 'The Octocat' },
      createdAt: now,
      updatedAt: now,
      currentRevisionId: `rev_${randomUUID()}`,
      environment: stringParam(params, 'environment') ?? 'GitHub Cloud',
      branch: stringParam(params, 'branch'),
    };
    putRecord(deps.db, 'cloud_workflows', workflow);
    emit(WORKFLOW_EVENTS.cloudWorkflowCreated, { workflow });
    emit(WORKFLOW_EVENTS.cloudWorkflowInventoryChanged, { workflow });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    return { workflow };
  });

  registry.register(WORKFLOW_RPC.updateCloudWorkflow, (params) => {
    const id = requiredId(params, 'id', 'workflow_id');
    const existing = loadCloudWorkflow(id);
    if (typeof params.expected_revision_id === 'string' && params.expected_revision_id !== existing.currentRevisionId) {
      throw new WorkflowCommandError('Someone changed this automation since you opened it. Refresh and try again.', 'automation_revision_conflict');
    }
    const next: CloudWorkflow = { ...existing, updatedAt: new Date().toISOString(), currentRevisionId: `rev_${randomUUID()}` };
    if (typeof params.name === 'string') next.name = params.name;
    if (typeof params.description === 'string') next.description = params.description;
    if (typeof params.prompt === 'string') next.prompt = params.prompt;
    if (typeof params.disabled === 'boolean') next.disabled = params.disabled;
    if (typeof params.model === 'string') next.model = params.model;
    if (typeof params.reasoning_effort === 'string') next.reasoningEffort = params.reasoning_effort;
    if (typeof params.run_limit === 'number') next.runLimit = params.run_limit;
    if (params.tools !== undefined) next.tools = workflowToolList(params.tools);
    if (params.triggers !== undefined) next.triggers = params.triggers as CloudWorkflow['triggers'];
    if (params.usage_limits && typeof params.usage_limits === 'object') next.usageLimits = params.usage_limits as CloudWorkflow['usageLimits'];
    if (typeof params.require_actor_write_permission === 'boolean') next.requireActorWritePermission = params.require_actor_write_permission;
    if (typeof params.environment === 'string') next.environment = params.environment;
    if (typeof params.branch === 'string') next.branch = params.branch;
    const saved = putRecord(deps.db, 'cloud_workflows', next);
    emit(WORKFLOW_EVENTS.cloudWorkflowUpdated, { workflow: saved });
    emit(WORKFLOW_EVENTS.cloudWorkflowInventoryChanged, { workflow: saved });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    return { workflow: saved };
  });

  registry.register(WORKFLOW_RPC.deleteCloudWorkflow, (params) => {
    const id = requiredId(params, 'id', 'workflow_id');
    if (!deleteRecord(deps.db, 'cloud_workflows', id)) {
      throw new WorkflowCommandError('Cloud automation not found', 'workflow_not_found');
    }
    for (const run of listRecords<CloudWorkflowRun>(deps.db, 'cloud_workflow_runs')) {
      if (run.workflowId === id) deleteRecord(deps.db, 'cloud_workflow_runs', run.id);
    }
    emit(WORKFLOW_EVENTS.cloudWorkflowDeleted, { workflowId: id });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    return { ok: true };
  });

  registry.register(WORKFLOW_RPC.listCloudWorkflowRuns, (params) => {
    const workflowId = requiredId(params, 'workflow_id', 'id');
    const runs = listRecords<CloudWorkflowRun>(deps.db, 'cloud_workflow_runs')
      .filter((run) => run.workflowId === workflowId)
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return { runs };
  });

  registry.register(WORKFLOW_RPC.getCloudWorkflowRunConversation, (params) => {
    const runId = requiredId(params, 'run_id', 'id');
    const run = getRecord<CloudWorkflowRun>(deps.db, 'cloud_workflow_runs', runId);
    if (!run) throw new WorkflowCommandError('That automation run wasn\'t found. Open Automations to choose another run.', 'workflow_run_not_found');
    const messages: CloudRunMessage[] = [
      { id: `${runId}_m1`, role: 'user', text: 'Run the automation for the latest repository activity.', createdAt: run.startedAt },
      {
        id: `${runId}_m2`,
        role: 'assistant',
        text: run.summary ?? run.error ?? 'The conversation for this cloud run is no longer accessible.',
        createdAt: run.finishedAt ?? run.startedAt,
      },
    ];
    return { conversation: { runId, messages, status: run.status } };
  });

  registry.register(WORKFLOW_RPC.runCloudWorkflowNow, (params, ctx) => {
    const id = requiredId(params, 'workflow_id', 'id', 'automation_id');
    const workflow = loadCloudWorkflow(id);
    if (workflow.disabled) throw new WorkflowCommandError('Enable this automation before starting a run.', 'workflow_disabled');
    const run: CloudWorkflowRun = {
      id: `crun_${randomUUID()}`,
      workflowId: workflow.id,
      status: 'running',
      trigger: 'manual',
      startedAt: new Date().toISOString(),
      finishedAt: null,
    };
    putRecord(deps.db, 'cloud_workflow_runs', { ...run, updatedAt: run.startedAt });
    emit(WORKFLOW_EVENTS.workflowRunStarted, { workflowId: workflow.id, run });
    void ctx;
    return { run };
  });

  registry.register(WORKFLOW_RPC.automationGrouping, (params) => {
    const operation = stringParam(params, 'operation') ?? stringParam(params, 'command') ?? 'list_groups';
    const groupId = stringParam(params, 'tag_id') ?? stringParam(params, 'group_id');
    const repo = repoFromParam(params.repository ?? params.repo);
    switch (operation) {
      case 'list':
      case 'list_groups':
        return { groups: listRecords<WorkflowGroup>(deps.db, 'workflow_groups') };
      case 'get':
      case 'get_group': {
        const group = groupId ? getRecord<WorkflowGroup>(deps.db, 'workflow_groups', groupId) : undefined;
        if (!group) throw new WorkflowCommandError('Couldn\'t load automation group', 'automation_grouping_http_404');
        return { group };
      }
      case 'create':
      case 'create_group': {
        const name = stringParam(params, 'name') ?? 'Group';
        const group: WorkflowGroup = {
          id: `grp_${randomUUID()}`,
          name,
          description: stringParam(params, 'description'),
          repository: repo ?? { owner: 'octocat', name: 'github-app' },
          memberIds: [],
          version: 1,
          updatedAt: new Date().toISOString(),
          improverId: null,
        };
        putRecord(deps.db, 'workflow_groups', group);
        return { group };
      }
      case 'update':
      case 'update_group': {
        const group = groupId ? getRecord<WorkflowGroup>(deps.db, 'workflow_groups', groupId) : undefined;
        if (!group) throw new WorkflowCommandError('Couldn\'t load automation group', 'automation_grouping_http_404');
        const next: WorkflowGroup = {
          ...group,
          name: typeof params.name === 'string' ? params.name : group.name,
          description: typeof params.description === 'string' ? params.description : group.description,
          version: group.version + 1,
          updatedAt: new Date().toISOString(),
        };
        putRecord(deps.db, 'workflow_groups', next);
        return { group: next };
      }
      case 'delete':
      case 'delete_group': {
        if (!groupId || !deleteRecord(deps.db, 'workflow_groups', groupId)) {
          throw new WorkflowCommandError('Couldn\'t load automation group', 'automation_grouping_http_404');
        }
        return { ok: true };
      }
      case 'change_membership': {
        const automationId = stringParam(params, 'automation_id');
        const tagId = stringParam(params, 'tag_id');
        const attached = params.attached === true;
        if (!automationId || !tagId) throw new WorkflowCommandError('Missing automation or group', 'invalid_request');
        const group = getRecord<WorkflowGroup>(deps.db, 'workflow_groups', tagId);
        if (!group) throw new WorkflowCommandError('Couldn\'t load automation group', 'automation_grouping_http_404');
        const expectedVersion = typeof params.expected_version === 'number' ? params.expected_version : undefined;
        if (expectedVersion !== undefined && expectedVersion !== group.version) {
          throw new WorkflowCommandError('Group access changed. Refresh before trying again.', 'automation_grouping_http_409');
        }
        if (attached && group.memberIds.includes(automationId)) {
          throw new WorkflowCommandError('This automation already belongs to a group. Remove its existing membership before adding it to this group.', 'automation_grouping_already_assigned');
        }
        const memberIds = attached ? [...new Set([...group.memberIds, automationId])] : group.memberIds.filter((id) => id !== automationId);
        const next = putRecord(deps.db, 'workflow_groups', { ...group, memberIds, version: group.version + 1, updatedAt: new Date().toISOString() });
        const workflow = getRecord<Workflow>(deps.db, 'workflows', automationId);
        if (workflow) {
          const groupIds = attached ? [...new Set([...(workflow.groupIds ?? []), tagId])] : (workflow.groupIds ?? []).filter((id) => id !== tagId);
          putRecord(deps.db, 'workflows', { ...workflow, groupIds, updatedAt: new Date().toISOString() });
        }
        return {
          membership: { automation_id: automationId, tag_ids: next.memberIds, tag_membership_version: next.version },
        };
      }
      case 'get_membership': {
        const automationId = stringParam(params, 'automation_id');
        const groups = listRecords<WorkflowGroup>(deps.db, 'workflow_groups').filter((g) => groupsInclude(g, automationId));
        return {
          membership: {
            automation_id: automationId,
            tag_ids: groups.map((g) => g.id),
            tag_membership_version: groups.reduce((max, g) => Math.max(max, g.version), 0),
          },
        };
      }
      default:
        return { groups: listRecords<WorkflowGroup>(deps.db, 'workflow_groups') };
    }
  });

  registry.register(WORKFLOW_RPC.getProjectTemplates, () => ({ templates: PROJECT_TEMPLATES }));

  registry.register(WORKFLOW_RPC.listCloudProjects, (params) => {
    const origin = stringParam(params, 'origin');
    const projects = listRecords<CloudProject>(deps.db, 'cloud_projects').filter((p) => !origin || (p.origin ?? 'projects') === origin);
    return { projects };
  });

  registry.register(WORKFLOW_RPC.getCloudProject, (params) => {
    const id = requiredId(params, 'project_id', 'id');
    const project = getRecord<CloudProject>(deps.db, 'cloud_projects', id);
    if (!project) throw new WorkflowCommandError('Cloud Projects couldn\'t find this. It may have been deleted.', 'takeoff_not_found');
    return { project };
  });

  registry.register(WORKFLOW_RPC.createCloudProject, (params, ctx) => {
    const repo = repoFromParam(params.repository);
    const repositories: CloudProjectRepository[] = Array.isArray(params.repositories)
      ? (params.repositories as unknown[]).map((item) => {
          if (typeof item === 'string') {
            const [owner, name] = item.split('/');
            return { id: `repo_${item}`, fullName: item, owner: owner ?? 'octocat', name: name ?? item, pushAccess: true };
          }
          const record = (item ?? {}) as Record<string, unknown>;
          const fullName = typeof record.fullName === 'string' ? record.fullName : `${String(record.owner ?? 'octocat')}/${String(record.name ?? 'repo')}`;
          return {
            id: typeof record.id === 'string' ? record.id : `repo_${fullName}`,
            fullName,
            owner: typeof record.owner === 'string' ? record.owner : fullName.split('/')[0],
            name: typeof record.name === 'string' ? record.name : fullName.split('/')[1] ?? 'repo',
            private: record.private === true,
            defaultBranch: typeof record.defaultBranch === 'string' ? record.defaultBranch : 'main',
            pushAccess: record.pushAccess !== false,
          };
        })
      : repo
        ? [{ id: `repo_${repo.owner}_${repo.name}`, fullName: `${repo.owner}/${repo.name}`, owner: repo.owner, name: repo.name, pushAccess: true }]
        : [];
    const now = new Date().toISOString();
    const project: CloudProject = {
      id: `cp_${randomUUID()}`,
      name: stringParam(params, 'name') ?? 'New project',
      description: stringParam(params, 'description'),
      goal: stringParam(params, 'goal'),
      icon: stringParam(params, 'icon') ?? 'Castle',
      color: stringParam(params, 'color') ?? 'blue',
      repositories,
      repositoriesComplete: true,
      templateId: stringParam(params, 'template_id') ?? null,
      state: 'active',
      autonomy: (stringParam(params, 'autonomy') as CloudProject['autonomy']) ?? 'supervised',
      codeShipping: (stringParam(params, 'code_shipping') as CloudProject['codeShipping']) ?? 'propose',
      sessionLimit: typeof params.session_limit === 'number' ? params.session_limit : 3,
      metrics: [],
      memory: { memoryEnabled: true },
      improvementContext: [],
      needsYouCount: 0,
      createdBy: { login: 'octocat', name: 'The Octocat' },
      createdAt: now,
      updatedAt: now,
      agentReady: true,
      origin: 'new',
    };
    putRecord(deps.db, 'cloud_projects', project);
    emit(WORKFLOW_EVENTS.cloudProjectCreated, { project });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    void ctx;
    return { project };
  });

  registry.register(WORKFLOW_RPC.updateCloudProject, (params) => {
    const id = requiredId(params, 'project_id', 'id');
    const existing = getRecord<CloudProject>(deps.db, 'cloud_projects', id);
    if (!existing) throw new WorkflowCommandError('This project is no longer available.', 'takeoff_not_found');
    const next: CloudProject = { ...existing, updatedAt: new Date().toISOString() };
    if (typeof params.name === 'string') next.name = params.name;
    if (typeof params.description === 'string') next.description = params.description;
    if (typeof params.goal === 'string') next.goal = params.goal;
    if (typeof params.state === 'string' && ['active', 'stopped', 'starting', 'pending_setup'].includes(params.state)) next.state = params.state as CloudProject['state'];
    if (typeof params.autonomy === 'string') next.autonomy = params.autonomy as CloudProject['autonomy'];
    if (typeof params.code_shipping === 'string') next.codeShipping = params.code_shipping as CloudProject['codeShipping'];
    if (typeof params.session_limit === 'number') next.sessionLimit = params.session_limit;
    if (Array.isArray(params.repositories)) next.repositories = params.repositories as CloudProjectRepository[];
    if (Array.isArray(params.metrics)) next.metrics = params.metrics as CloudProject['metrics'];
    if (Array.isArray(params.improvement_context)) next.improvementContext = params.improvement_context as CloudProject['improvementContext'];
    if (typeof params.icon === 'string') next.icon = params.icon;
    if (typeof params.color === 'string') next.color = params.color;
    if (params.memory && typeof params.memory === 'object') {
      next.memory = { ...(existing.memory ?? {}), ...(params.memory as CloudProject['memory']), updatedAt: new Date().toISOString() };
    }
    const saved = putRecord(deps.db, 'cloud_projects', next);
    emit('takeoff_charter_changed', { project: saved });
    return { project: saved };
  });

  registry.register(WORKFLOW_RPC.deleteCloudProject, (params) => {
    const id = requiredId(params, 'project_id', 'id');
    if (!deleteRecord(deps.db, 'cloud_projects', id)) {
      throw new WorkflowCommandError('Cloud Projects couldn\'t find this. It may have been deleted.', 'takeoff_not_found');
    }
    emit(WORKFLOW_EVENTS.cloudProjectDeleted, { projectId: id });
    emit(WORKFLOW_EVENTS.workflowsChanged, {});
    return { ok: true };
  });

  registry.register(WORKFLOW_RPC.listDreamSummaries, (params) => {
    const accountId = stringParam(params, 'account_id');
    const scope = stringParam(params, 'scope');
    const runs = listRecords<DreamRun>(deps.db, 'dream_runs')
      .filter((run) => (!accountId || run.accountId === accountId) && (!scope || run.scope === scope))
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return { runs };
  });

  registry.register(WORKFLOW_RPC.getDreamMemoryMutations, (params) => {
    const runId = requiredId(params, 'run_id', 'id');
    const run = getRecord<DreamRun>(deps.db, 'dream_runs', runId);
    if (!run) throw new WorkflowCommandError('Dreaming isn\'t available for this account or run.', 'dream_memory_unavailable');
    const limit = typeof params.limit === 'number' && params.limit > 0 ? params.limit : 50;
    const offset = typeof params.cursor === 'string' ? Number(params.cursor) || 0 : 0;
    const changes: DreamMemoryChange[] = run.changes.slice(offset, offset + limit);
    return {
      changes,
      total: run.changes.length,
      next_cursor: offset + limit < run.changes.length ? String(offset + limit) : null,
      partial: run.partial === true,
    };
  });

  registry.register(WORKFLOW_RPC.listSoftwareFactories, () => ({ factories: listRecords<SoftwareFactory>(deps.db, 'software_factories') }));

  registry.register(WORKFLOW_RPC.createSoftwareFactory, (params) => {
    const repository = repoFromParam(params.repository) ?? { owner: 'octocat', name: 'github-app' };
    const now = new Date().toISOString();
    const factory: SoftwareFactory = {
      id: `sf_${randomUUID()}`,
      name: stringParam(params, 'name') ?? 'Software factory',
      repository,
      description: stringParam(params, 'description'),
      enabled: true,
      createdAt: now,
      updatedAt: now,
      currentRevisionId: `sfrev_${randomUUID()}`,
    };
    putRecord(deps.db, 'software_factories', factory);
    return { factory };
  });

  registry.register(WORKFLOW_RPC.getSoftwareFactoryLoop, (params) => {
    const id = stringParam(params, 'factory_id') ?? stringParam(params, 'automation_id') ?? stringParam(params, 'id');
    const factories = listRecords<SoftwareFactory>(deps.db, 'software_factories');
    const factory = id ? factories.find((f) => f.id === id) : factories[0];
    if (!factory) throw new WorkflowCommandError('Software factory not found', 'workflow_not_found');
    const proposals = listRecords<FactoryImprovementProposal>(deps.db, 'factory_proposals').filter((p) => p.factoryId === factory.id);
    return { factory, proposals };
  });

  registry.register(WORKFLOW_RPC.getFactoryAutomationProposals, (params) => {
    const factoryId = stringParam(params, 'factory_id');
    const proposals = listRecords<FactoryImprovementProposal>(deps.db, 'factory_proposals').filter((p) => !factoryId || p.factoryId === factoryId);
    return { proposals };
  });

  registry.register(WORKFLOW_RPC.getFactoryAutomationProposal, (params) => {
    const id = requiredId(params, 'id', 'proposal_id');
    const proposal = getRecord<FactoryImprovementProposal>(deps.db, 'factory_proposals', id);
    if (!proposal) throw new WorkflowCommandError('This improvement is no longer pending.', 'takeoff_proposal_not_pending');
    return { proposal };
  });

  registry.register(WORKFLOW_RPC.decideFactoryAutomationProposal, (params) => {
    const id = requiredId(params, 'id', 'proposal_id');
    const proposal = getRecord<FactoryImprovementProposal>(deps.db, 'factory_proposals', id);
    if (!proposal) throw new WorkflowCommandError('This improvement is no longer pending.', 'takeoff_proposal_not_pending');
    const decision = stringParam(params, 'decision');
    if (decision !== 'apply' && decision !== 'dismiss') throw new WorkflowCommandError('Invalid decision', 'invalid_request');
    const next: FactoryImprovementProposal = {
      ...proposal,
      status: decision === 'apply' ? 'applied' : 'dismissed',
      updatedAt: new Date().toISOString(),
    };
    putRecord(deps.db, 'factory_proposals', next);
    if (decision === 'apply') {
      const workflow = getRecord<Workflow>(deps.db, 'workflows', proposal.workflowId);
      if (workflow) {
        const nextWorkflow: Workflow = {
          ...workflow,
          prompt: proposal.instructions ?? workflow.prompt,
          reasoningEffort: proposal.fields.find((f) => f.key === 'reasoning_effort')?.proposed ?? workflow.reasoningEffort,
          updatedAt: new Date().toISOString(),
          currentRevisionId: `rev_${randomUUID()}`,
        };
        putRecord(deps.db, 'workflows', nextWorkflow);
        emit(WORKFLOW_EVENTS.workflowUpdated, { workflow: nextWorkflow });
      }
    }
    emit('factory_automation_proposal_decision', { proposal: next, decision });
    return { proposal: next };
  });

  registry.register(WORKFLOW_RPC.takeoffHome, () => ({ projects: listRecords<CloudProject>(deps.db, 'cloud_projects') }));

  registry.register(WORKFLOW_RPC.takeoffProjectLoop, (params) => {
    const id = requiredId(params, 'project_id', 'id');
    const project = getRecord<CloudProject>(deps.db, 'cloud_projects', id);
    if (!project) throw new WorkflowCommandError('This project is no longer available. Choose another project from the sidebar.', 'takeoff_not_found');
    const automations: TakeoffAutomation[] = [
      ...listRecords<Workflow>(deps.db, 'workflows').filter((w) => w.repository && project.repositories.some((r) => r.fullName === `${w.repository?.owner}/${w.repository?.name}`)).map(takeoffAutomationFromWorkflow),
      ...listRecords<CloudWorkflow>(deps.db, 'cloud_workflows').filter((w) => project.repositories.some((r) => r.fullName === `${w.repository.owner}/${w.repository.name}`)).map(takeoffAutomationFromWorkflow),
    ];
    return { project, automations };
  });

  registry.register(WORKFLOW_RPC.takeoffListAutomations, () => ({
    automations: [
      ...listRecords<Workflow>(deps.db, 'workflows').map(takeoffAutomationFromWorkflow),
      ...listRecords<CloudWorkflow>(deps.db, 'cloud_workflows').map(takeoffAutomationFromWorkflow),
    ],
  }));

  registry.register(WORKFLOW_RPC.takeoffGetAutomation, (params) => {
    const id = requiredId(params, 'id', 'automation_id');
    const workflow = getRecord<Workflow>(deps.db, 'workflows', id) ?? getRecord<CloudWorkflow>(deps.db, 'cloud_workflows', id);
    if (!workflow) throw new WorkflowCommandError('That automation wasn\'t found. Choose another automation from the list.', 'workflow_not_found');
    return { automation: takeoffAutomationFromWorkflow(workflow) };
  });

  registry.register(WORKFLOW_RPC.takeoffUpdateAutomation, (params) => {
    const id = requiredId(params, 'id', 'automation_id');
    const workflow = getRecord<Workflow>(deps.db, 'workflows', id);
    if (workflow) {
      const next: Workflow = {
        ...workflow,
        name: typeof params.name === 'string' ? params.name : workflow.name,
        prompt: typeof params.prompt === 'string' ? params.prompt : workflow.prompt,
        description: typeof params.description === 'string' ? params.description : workflow.description,
        updatedAt: new Date().toISOString(),
        currentRevisionId: `rev_${randomUUID()}`,
      };
      const saved = putRecord(deps.db, 'workflows', next);
      return { automation: takeoffAutomationFromWorkflow(saved) };
    }
    const cloud = getRecord<CloudWorkflow>(deps.db, 'cloud_workflows', id);
    if (cloud) {
      const next: CloudWorkflow = {
        ...cloud,
        name: typeof params.name === 'string' ? params.name : cloud.name,
        prompt: typeof params.prompt === 'string' ? params.prompt : cloud.prompt,
        updatedAt: new Date().toISOString(),
        currentRevisionId: `rev_${randomUUID()}`,
      };
      const saved = putRecord(deps.db, 'cloud_workflows', next);
      return { automation: takeoffAutomationFromWorkflow(saved) };
    }
    throw new WorkflowCommandError('That automation wasn\'t found. Choose another automation from the list.', 'workflow_not_found');
  });

  registry.register(WORKFLOW_RPC.takeoffSetAutomationEnabled, (params) => {
    const id = requiredId(params, 'id', 'automation_id');
    const enabled = params.enabled !== false;
    const workflow = getRecord<Workflow>(deps.db, 'workflows', id);
    if (workflow) {
      const saved = putRecord(deps.db, 'workflows', { ...workflow, disabled: !enabled, updatedAt: new Date().toISOString() });
      return { automation: takeoffAutomationFromWorkflow(saved) };
    }
    const cloud = getRecord<CloudWorkflow>(deps.db, 'cloud_workflows', id);
    if (cloud) {
      const saved = putRecord(deps.db, 'cloud_workflows', { ...cloud, disabled: !enabled, updatedAt: new Date().toISOString() });
      return { automation: takeoffAutomationFromWorkflow(saved) };
    }
    throw new WorkflowCommandError('That automation wasn\'t found. Choose another automation from the list.', 'workflow_not_found');
  });

  registry.register(WORKFLOW_RPC.takeoffRunAutomation, (params, ctx) => {
    const id = requiredId(params, 'id', 'automation_id');
    const workflow = loadWorkflow(id);
    return { run: createRunForWorkflow(workflow, 'manual', ctx) };
  });

  registry.register(WORKFLOW_RPC.takeoffStopAutomationRun, (params, ctx) => {
    const id = requiredId(params, 'run_id', 'id');
    const run = getRecord<WorkflowRun>(deps.db, 'workflow_runs', id);
    if (!run) throw new WorkflowCommandError('That automation run wasn\'t found. Open Automations to choose another run.', 'workflow_run_not_found');
    const next: WorkflowRun = { ...run, status: 'cancelled', finishedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    putRecord(deps.db, 'workflow_runs', next);
    emit(WORKFLOW_EVENTS.workflowRunCompleted, { workflowId: run.workflowId, run: next });
    void ctx;
    return { run: next };
  });

  registry.register(WORKFLOW_RPC.takeoffListRepositories, (params) => {
    const projectId = stringParam(params, 'project_id');
    const projects = listRecords<CloudProject>(deps.db, 'cloud_projects');
    const project = projectId ? projects.find((p) => p.id === projectId) : undefined;
    if (project) return { repositories: project.repositories };
    const seen = new Map<string, CloudProjectRepository>();
    for (const p of projects) for (const r of p.repositories) seen.set(r.fullName, r);
    return { repositories: [...seen.values()] };
  });

  const readSettings = (projectId: string): TakeoffProjectSettings => {
    const project = getRecord<CloudProject>(deps.db, 'cloud_projects', projectId);
    if (!project) throw new WorkflowCommandError('This project is no longer available.', 'takeoff_not_found');
    const stored = getRecord<TakeoffProjectSettings>(deps.db, 'takeoff_settings', projectId);
    if (stored) return stored;
    return {
      projectId,
      autonomy: project.autonomy,
      codeShipping: project.codeShipping ?? 'propose',
      repositoryAutonomy: {},
      environments: ['GitHub Cloud'],
      connectors: [],
    };
  };

  registry.register(WORKFLOW_RPC.takeoffGetSettings, (params) => {
    const projectId = requiredId(params, 'project_id');
    return { settings: readSettings(projectId) };
  });

  registry.register(WORKFLOW_RPC.takeoffUpdateSettings, (params) => {
    const projectId = requiredId(params, 'project_id');
    const current = readSettings(projectId);
    const next: TakeoffProjectSettings = {
      ...current,
      autonomy: typeof params.autonomy === 'string' ? (params.autonomy as TakeoffProjectSettings['autonomy']) : current.autonomy,
      codeShipping: typeof params.code_shipping === 'string' ? (params.code_shipping as TakeoffProjectSettings['codeShipping']) : current.codeShipping,
      environments: Array.isArray(params.environments) ? params.environments.filter((e): e is string => typeof e === 'string') : current.environments,
      repositoryAutonomy:
        params.repository_autonomy && typeof params.repository_autonomy === 'object'
          ? (params.repository_autonomy as TakeoffProjectSettings['repositoryAutonomy'])
          : current.repositoryAutonomy,
      connectors: Array.isArray(params.connectors) ? (params.connectors as TakeoffProjectSettings['connectors']) : current.connectors,
    };
    putRecord(deps.db, 'takeoff_settings', { ...next, id: projectId, updatedAt: new Date().toISOString() } as TakeoffProjectSettings & { id: string; updatedAt: string });
    return { settings: next };
  });
}

function groupsInclude(group: WorkflowGroup, automationId: string | undefined): boolean {
  return Boolean(automationId && group.memberIds.includes(automationId));
}

export { hasTool };
