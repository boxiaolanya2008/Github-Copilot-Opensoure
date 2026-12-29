import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getRecord, listRecords, upsertRecord } from '../db';
import { readCloudSession, resolveDbCloudBaseUrl, type CloudFetch, type StoredCloudSession } from '../cloud';
import {
  CLOUD_COMMANDS,
  buildCloudUrl,
  type CloudCreateFactoryInput,
  type CloudCreateProjectInput,
  type CloudDreamRun,
  type CloudDreamRunResult,
  type CloudFactory,
  type CloudFactoryResult,
  type CloudItemResult,
  type CloudListResult,
  type CloudProject,
  type CloudProjectResult,
  type CloudStartDreamInput,
  type CloudStartWorkflowRunInput,
  type CloudTakeoffProject,
  type CloudWorkflow,
  type CloudWorkflowRun,
  type CloudWorkflowRunResult,
} from '../../../shared/src/domain/cloud';
import type { WorkflowRepositoryRef, WorkflowRunStatus } from '../../../shared/src/domain/workflows';
import type { CommandRegistry } from '../registry';

export interface CloudDataDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
  fetchImpl?: CloudFetch;
  now?: () => number;
  timeoutMs?: number;
}

const DEFAULT_PROXY_TIMEOUT_MS = 8_000;
const COLLECTIONS = {
  projects: 'cloud_projects',
  workflows: 'cloud_workflows',
  workflowRuns: 'cloud_workflow_runs',
  takeoffProjects: 'cloud_takeoff_projects',
  dreams: 'cloud_dreams',
  factories: 'cloud_factories',
} as const;
const ENDPOINTS = {
  projects: '/api/projects.php',
  workflows: '/api/workflows.php',
  workflowRuns: '/api/workflow_runs.php',
  takeoffProjects: '/api/takeoff_projects.php',
  dreams: '/api/dreams.php',
  factories: '/api/factories.php',
} as const;

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function stringParam(params: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = text(params[key]);
    if (value) return value;
  }
  return undefined;
}

function requiredParam(params: Record<string, unknown>, ...keys: string[]): string {
  const value = stringParam(params, ...keys);
  if (!value) throw commandError(`Missing required parameter: ${keys[0]}`, 'invalid_request');
  return value;
}

function repositoryFrom(value: unknown): WorkflowRepositoryRef | null {
  if (!isRecord(value)) return null;
  const owner = text(value.owner);
  const name = text(value.name) ?? text(value.repo);
  if (!owner || !name) return null;
  return { owner, name };
}

function localActor(db: DatabaseSync): { login: string; name?: string } {
  const accounts = listRecords<{ login?: string; name?: string; isDefault?: boolean }>(db, 'accounts');
  const account = accounts.find((entry) => entry.isDefault && text(entry.login)) ?? accounts.find((entry) => text(entry.login));
  if (account && text(account.login)) return { login: account.login as string, name: text(account.name) };
  return { login: 'local' };
}

function unwrapData(payload: unknown): unknown {
  if (!isRecord(payload)) return payload;
  for (const key of ['data', 'result', 'payload']) {
    const inner = payload[key];
    if (isRecord(inner) || Array.isArray(inner)) return inner;
  }
  return payload;
}

function extractItems(payload: unknown, key: string): unknown[] {
  const root = unwrapData(payload);
  if (Array.isArray(root)) return root;
  if (!isRecord(root)) return [];
  for (const field of ['items', key, 'results', 'list']) {
    if (Array.isArray(root[field])) return root[field] as unknown[];
  }
  return [];
}

function extractItem(payload: unknown, key: string): Record<string, unknown> | null {
  const root = unwrapData(payload);
  if (!isRecord(root)) return null;
  for (const candidate of [root.item, root[key], root]) {
    if (!isRecord(candidate)) continue;
    if (isRecord(candidate.item)) return candidate.item;
    if (isRecord(candidate.data) && text(candidate.data.id) !== undefined) return candidate.data;
    if (candidate.id !== undefined || text(candidate.name)) return candidate;
  }
  return root;
}

async function proxyRequest(
  deps: CloudDataDeps,
  session: StoredCloudSession,
  method: 'GET' | 'POST',
  path: string,
  options: { query?: Record<string, string | undefined>; body?: unknown } = {},
): Promise<unknown | undefined> {
  const fetchImpl = deps.fetchImpl ?? (typeof globalThis.fetch === 'function' ? (globalThis.fetch.bind(globalThis) as CloudFetch) : undefined);
  if (!fetchImpl) return undefined;
  let url: string;
  try {
    const target = new URL(buildCloudUrl(session.baseUrl || resolveDbCloudBaseUrl(deps.db), path));
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value.length > 0) target.searchParams.set(key, value);
    }
    url = target.toString();
  } catch {
    return undefined;
  }
  const timeoutMs = deps.timeoutMs ?? DEFAULT_PROXY_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(url, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${session.token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) return undefined;
    const raw = await response.text();
    if (!raw.trim()) return undefined;
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function normalizeProject(raw: Record<string, unknown>, db: DatabaseSync, nowIso: string): CloudProject {
  const id = text(raw.id) ?? `cp_${randomUUID().slice(0, 8)}`;
  const repositories = Array.isArray(raw.repositories)
    ? raw.repositories.filter(isRecord).map((entry) => ({
        id: text(entry.id) ?? `repo_${randomUUID().slice(0, 8)}`,
        fullName: text(entry.fullName) ?? text(entry.full_name) ?? `${text(entry.owner) ?? 'local'}/${text(entry.name) ?? 'repo'}`,
        owner: text(entry.owner) ?? 'local',
        name: text(entry.name) ?? 'repo',
        private: entry.private === true,
        defaultBranch: text(entry.defaultBranch) ?? text(entry.default_branch),
        pushAccess: entry.pushAccess === true,
      }))
    : [];
  const state = text(raw.state);
  const autonomy = text(raw.autonomy);
  const createdBy = isRecord(raw.createdBy) && text(raw.createdBy.login) ? (raw.createdBy as { login: string; name?: string }) : localActor(db);
  return {
    id,
    name: text(raw.name) ?? 'Untitled project',
    description: text(raw.description),
    goal: text(raw.goal),
    icon: text(raw.icon),
    color: text(raw.color),
    repositories,
    repositoriesComplete: true,
    templateId: text(raw.templateId) ?? null,
    state: state === 'active' || state === 'stopped' || state === 'starting' || state === 'pending_setup' ? state : 'active',
    autonomy: autonomy === 'supervised' || autonomy === 'semi_autonomous' || autonomy === 'autonomous' || autonomy === 'full' ? autonomy : 'supervised',
    createdBy,
    createdAt: text(raw.createdAt) ?? text(raw.created_at) ?? nowIso,
    updatedAt: text(raw.updatedAt) ?? text(raw.updated_at) ?? nowIso,
    origin: 'projects',
  };
}

function normalizeWorkflow(raw: Record<string, unknown>, db: DatabaseSync, nowIso: string): CloudWorkflow {
  const triggers = Array.isArray(raw.triggers) ? raw.triggers.filter(isRecord) : [];
  const createdBy = isRecord(raw.createdBy) && text(raw.createdBy.login) ? (raw.createdBy as { login: string; name?: string }) : localActor(db);
  return {
    id: text(raw.id) ?? `cwf_${randomUUID().slice(0, 8)}`,
    name: text(raw.name) ?? 'Untitled workflow',
    description: text(raw.description),
    prompt: text(raw.prompt) ?? '',
    disabled: raw.disabled === true,
    repository: repositoryFrom(raw.repository) ?? { owner: 'local', name: 'workspace' },
    model: text(raw.model),
    reasoningEffort: text(raw.reasoningEffort),
    tools: Array.isArray(raw.tools) ? raw.tools.filter((tool): tool is string => typeof tool === 'string') : [],
    triggers: triggers.map((trigger) => ({
      event: text(trigger.event),
      cron: text(trigger.cron),
      label: text(trigger.label),
      filters: isRecord(trigger.filters) ? (trigger.filters as Record<string, string>) : undefined,
    })),
    createdBy,
    createdAt: text(raw.createdAt) ?? nowIso,
    updatedAt: text(raw.updatedAt) ?? nowIso,
    currentRevisionId: text(raw.currentRevisionId) ?? 'rev_local',
    environment: text(raw.environment),
    branch: text(raw.branch),
  };
}

const RUN_STATUSES: readonly WorkflowRunStatus[] = ['queued', 'pending', 'running', 'succeeded', 'blocked', 'completed_with_blocked_actions', 'failed', 'cancelled', 'unavailable'];

function normalizeWorkflowRun(raw: Record<string, unknown>, workflowId: string, nowIso: string): CloudWorkflowRun {
  const status = text(raw.status);
  const trigger = text(raw.trigger);
  return {
    id: text(raw.id) ?? `crun_${randomUUID().slice(0, 8)}`,
    workflowId: text(raw.workflowId) ?? workflowId,
    status: RUN_STATUSES.includes(status as WorkflowRunStatus) ? (status as WorkflowRunStatus) : 'queued',
    trigger: trigger === 'manual' || trigger === 'scheduled' || trigger === 'catch_up' ? trigger : 'manual',
    startedAt: text(raw.startedAt) ?? text(raw.started_at) ?? nowIso,
    finishedAt: text(raw.finishedAt) ?? text(raw.finished_at) ?? null,
    sessionId: text(raw.sessionId) ?? null,
    runUrl: text(raw.runUrl) ?? text(raw.run_url),
    error: text(raw.error) ?? null,
    summary: text(raw.summary),
    updatedAt: text(raw.updatedAt) ?? text(raw.updated_at) ?? nowIso,
  };
}

function normalizeTakeoffProject(raw: Record<string, unknown>, db: DatabaseSync, nowIso: string): CloudTakeoffProject {
  const state = text(raw.state);
  return {
    id: text(raw.id) ?? `takeoff_${randomUUID().slice(0, 8)}`,
    name: text(raw.name) ?? 'Untitled Takeoff project',
    description: text(raw.description),
    repository: repositoryFrom(raw.repository),
    branch: text(raw.branch),
    state: state === 'active' || state === 'paused' || state === 'proposal' || state === 'archived' ? state : 'active',
    automations: Array.isArray(raw.automations) ? (raw.automations as CloudTakeoffProject['automations']) : [],
    createdBy: isRecord(raw.createdBy) && text(raw.createdBy.login) ? (raw.createdBy as { login: string; name?: string }) : localActor(db),
    createdAt: text(raw.createdAt) ?? text(raw.created_at) ?? nowIso,
    updatedAt: text(raw.updatedAt) ?? text(raw.updated_at) ?? nowIso,
  };
}

function normalizeDreamRun(raw: Record<string, unknown>, nowIso: string): CloudDreamRun {
  const scope = text(raw.scope);
  const kind = text(raw.kind);
  const status = text(raw.status);
  const outcome = text(raw.outcome);
  const statuses: CloudDreamRun['status'][] = ['running', 'completed', 'completed_with_warnings', 'failed', 'cancelled', 'awaiting_result'];
  const outcomes: CloudDreamRun['outcome'][] = ['proposed_changes', 'no_changes', 'no_pull_request', 'unknown'];
  return {
    id: text(raw.id) ?? `dr_${randomUUID().slice(0, 8)}`,
    accountId: text(raw.accountId) ?? 'local',
    scope: scope === 'repository' ? 'repository' : 'personal',
    kind: kind === 'repository_customization' || kind === 'code_review_customization' ? kind : 'memory_curation',
    label: text(raw.label) ?? 'Dream run',
    status: statuses.includes(status as CloudDreamRun['status']) ? (status as CloudDreamRun['status']) : 'running',
    startedAt: text(raw.startedAt) ?? text(raw.started_at) ?? nowIso,
    finishedAt: text(raw.finishedAt) ?? text(raw.finished_at) ?? null,
    repository: repositoryFrom(raw.repository),
    summary: text(raw.summary) ?? null,
    outcome: outcomes.includes(outcome as CloudDreamRun['outcome']) ? (outcome as CloudDreamRun['outcome']) : 'unknown',
    pullRequestUrl: text(raw.pullRequestUrl) ?? null,
    changes: Array.isArray(raw.changes) ? (raw.changes as CloudDreamRun['changes']) : [],
  };
}

function normalizeFactory(raw: Record<string, unknown>, nowIso: string): CloudFactory {
  return {
    id: text(raw.id) ?? `sf_${randomUUID().slice(0, 8)}`,
    name: text(raw.name) ?? 'Untitled factory',
    repository: repositoryFrom(raw.repository) ?? { owner: 'local', name: 'workspace' },
    description: text(raw.description),
    enabled: raw.enabled !== false,
    createdAt: text(raw.createdAt) ?? text(raw.created_at) ?? nowIso,
    updatedAt: text(raw.updatedAt) ?? text(raw.updated_at) ?? nowIso,
    currentRevisionId: text(raw.currentRevisionId) ?? 'rev_local',
  };
}

function seedProjects(db: DatabaseSync, nowIso: string): CloudProject[] {
  const actor = localActor(db);
  return [
    normalizeProject(
      {
        id: 'local_cp_assistant',
        name: 'Personal assistant',
        description: 'Local project draft stored on this computer while the cloud is unreachable.',
        goal: 'Track notes, follow-ups and small automation tasks.',
        state: 'active',
        autonomy: 'supervised',
      },
      db,
      nowIso,
    ),
    normalizeProject(
      {
        id: 'local_cp_maintenance',
        name: 'Repository maintenance',
        description: 'Scheduled dependency and documentation upkeep.',
        state: 'stopped',
        autonomy: 'semi_autonomous',
        createdBy: actor,
      },
      db,
      nowIso,
    ),
  ];
}

function seedWorkflows(db: DatabaseSync, nowIso: string): CloudWorkflow[] {
  return [
    normalizeWorkflow(
      {
        id: 'local_cwf_nightly_triage',
        name: 'Nightly triage',
        description: 'Summarize new issues and label what needs attention.',
        prompt: 'Review issues opened in the last 24 hours and summarize the ones that need a maintainer.',
        triggers: [{ event: 'issues.opened', label: 'Issue opened' }],
      },
      db,
      nowIso,
    ),
    normalizeWorkflow(
      {
        id: 'local_cwf_pr_review',
        name: 'Pull request review',
        description: 'Post a first-pass review on newly opened pull requests.',
        prompt: 'Review the pull request diff and list risky changes before a maintainer reads it.',
        triggers: [{ event: 'pull_request.opened', label: 'Pull request opened' }],
      },
      db,
      nowIso,
    ),
  ];
}

function seedTakeoffProjects(db: DatabaseSync, nowIso: string): CloudTakeoffProject[] {
  return [
    normalizeTakeoffProject(
      {
        id: 'local_takeoff_starter',
        name: 'Starter workspace',
        description: 'Local Takeoff project kept on this computer.',
        state: 'active',
      },
      db,
      nowIso,
    ),
  ];
}

function seedDreams(nowIso: string): CloudDreamRun[] {
  return [
    normalizeDreamRun(
      {
        id: 'local_dr_memory',
        scope: 'personal',
        kind: 'memory_curation',
        label: 'Memory curation',
        status: 'completed',
        outcome: 'no_changes',
        summary: 'No memory updates were needed.',
      },
      nowIso,
    ),
  ];
}

function seedFactories(nowIso: string): CloudFactory[] {
  return [
    normalizeFactory(
      {
        id: 'local_sf_workspace',
        name: 'Local factory',
        description: 'Local software factory draft stored on this computer.',
        repository: { owner: 'local', name: 'workspace' },
      },
      nowIso,
    ),
  ];
}

type SeedFactory<T> = (db: DatabaseSync, nowIso: string) => T[];

function ensureLocal<T extends { id: string }>(db: DatabaseSync, collection: string, seed: SeedFactory<T>, nowIso: string): T[] {
  const existing = listRecords<T>(db, collection);
  if (existing.length > 0) return existing;
  const seeded = seed(db, nowIso);
  for (const item of seeded) upsertRecord(db, collection, item.id, item);
  return seeded;
}

function filterAndSlice<T extends { name?: string; description?: string; label?: string }>(items: T[], params: Record<string, unknown>): T[] {
  const query = stringParam(params, 'query', 'q', 'search')?.toLowerCase();
  const filtered = query
    ? items.filter((item) => [item.name, item.description, item.label].some((field) => typeof field === 'string' && field.toLowerCase().includes(query)))
    : items;
  const rawLimit = typeof params.limit === 'number' ? params.limit : Number(params.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : undefined;
  return limit ? filtered.slice(0, limit) : filtered;
}

function localList<T extends { id: string; name?: string; description?: string; label?: string }>(
  db: DatabaseSync,
  collection: string,
  seed: SeedFactory<T>,
  params: Record<string, unknown>,
  nowIso: string,
): CloudListResult<T> {
  const items = filterAndSlice(ensureLocal(db, collection, seed, nowIso), params);
  return { items, source: 'local', total: items.length };
}

function localGet<T extends { id: string }>(
  db: DatabaseSync,
  collection: string,
  seed: SeedFactory<T>,
  id: string,
  nowIso: string,
): CloudItemResult<T> {
  ensureLocal(db, collection, seed, nowIso);
  const item = getRecord<T>(db, collection, id);
  if (!item) throw commandError(`Not found: ${id}`, 'not_found');
  return { item, source: 'local' };
}

function saveLocal<T extends { id: string }>(db: DatabaseSync, collection: string, item: T): T {
  upsertRecord(db, collection, item.id, item);
  return item;
}

export function registerCommands(registry: CommandRegistry, deps: CloudDataDeps): void {
  const { db } = deps;
  const now = deps.now ?? (() => Date.now());
  const nowIso = () => new Date(now()).toISOString();
  const currentSession = () => readCloudSession(db, { now: now() });

  const registerIfAbsent = (type: string, handler: (params: Record<string, unknown>) => unknown | Promise<unknown>) => {
    if (registry.has(type)) return;
    registry.register(type, (params) => handler(params));
  };

  const cloudList = async <T extends { id: string }>(
    params: Record<string, unknown>,
    collection: string,
    endpoint: string,
    payloadKey: string,
    normalize: (raw: Record<string, unknown>) => T,
    seed: SeedFactory<T>,
  ): Promise<CloudListResult<T>> => {
    const session = currentSession();
    if (session) {
      const payload = await proxyRequest(deps, session, 'GET', endpoint, { query: { q: stringParam(params, 'query', 'q') } });
      if (payload !== undefined) {
        const items = filterAndSlice(
          extractItems(payload, payloadKey)
            .filter(isRecord)
            .map(normalize) as Array<T & { name?: string; description?: string }>,
          params,
        );
        return { items, source: 'cloud', total: items.length };
      }
    }
    return localList<T>(db, collection, seed, params, nowIso());
  };

  const cloudGet = async <T extends { id: string }>(
    id: string,
    collection: string,
    endpoint: string,
    payloadKey: string,
    normalize: (raw: Record<string, unknown>) => T,
    seed: SeedFactory<T>,
  ): Promise<CloudItemResult<T>> => {
    const session = currentSession();
    if (session) {
      const payload = await proxyRequest(deps, session, 'GET', endpoint, { query: { id } });
      if (payload !== undefined) {
        const raw = extractItem(payload, payloadKey);
        if (raw) return { item: normalize(raw), source: 'cloud' };
      }
    }
    return localGet<T>(db, collection, seed, id, nowIso());
  };

  const createProject = async (params: Record<string, unknown>): Promise<CloudProjectResult> => {
    const name = requiredParam(params, 'name');
    const repository = repositoryFrom(params.repository ?? params.repo);
    const input: CloudCreateProjectInput = {
      name,
      description: stringParam(params, 'description'),
      goal: stringParam(params, 'goal'),
      repository,
    };
    const session = currentSession();
    if (session) {
      const payload = await proxyRequest(deps, session, 'POST', ENDPOINTS.projects, { body: input });
      const raw = payload !== undefined ? extractItem(payload, 'project') : null;
      if (raw) return { item: normalizeProject(raw, db, nowIso()), source: 'cloud' };
    }
    const timestamp = nowIso();
    const project: CloudProject = {
      id: `cp_${randomUUID()}`,
      name,
      description: input.description,
      goal: input.goal,
      repositories: repository
        ? [
            {
              id: `repo_${randomUUID().slice(0, 8)}`,
              fullName: `${repository.owner}/${repository.name}`,
              owner: repository.owner,
              name: repository.name,
            },
          ]
        : [],
      repositoriesComplete: true,
      templateId: null,
      state: 'active',
      autonomy: 'supervised',
      createdBy: localActor(db),
      createdAt: timestamp,
      updatedAt: timestamp,
      origin: 'projects',
    };
    saveLocal(db, COLLECTIONS.projects, project);
    return { item: project, source: 'local' };
  };

  const startWorkflowRun = async (params: Record<string, unknown>): Promise<CloudWorkflowRunResult> => {
    const workflowId = requiredParam(params, 'workflow_id', 'workflowId', 'id');
    const input: CloudStartWorkflowRunInput = {
      workflowId,
      branch: stringParam(params, 'branch'),
      prompt: stringParam(params, 'prompt'),
    };
    const session = currentSession();
    if (session) {
      const payload = await proxyRequest(deps, session, 'POST', ENDPOINTS.workflowRuns, {
        body: { workflow_id: input.workflowId, branch: input.branch, prompt: input.prompt },
      });
      const raw = payload !== undefined ? extractItem(payload, 'run') : null;
      if (raw) return { item: normalizeWorkflowRun(raw, workflowId, nowIso()), source: 'cloud' };
    }
    const timestamp = nowIso();
    const run: CloudWorkflowRun = {
      id: `crun_${randomUUID()}`,
      workflowId,
      status: 'queued',
      trigger: 'manual',
      startedAt: timestamp,
      finishedAt: null,
      sessionId: null,
      error: null,
      summary: input.prompt ?? 'Queued locally while the cloud is unreachable.',
      updatedAt: timestamp,
    };
    saveLocal(db, COLLECTIONS.workflowRuns, run);
    return { item: run, source: 'local' };
  };

  const startDream = async (params: Record<string, unknown>): Promise<CloudDreamRunResult> => {
    const scopeRaw = stringParam(params, 'scope');
    const kindRaw = stringParam(params, 'kind');
    const input: CloudStartDreamInput = {
      scope: scopeRaw === 'repository' ? 'repository' : 'personal',
      kind: kindRaw === 'repository_customization' || kindRaw === 'code_review_customization' ? kindRaw : 'memory_curation',
      label: stringParam(params, 'label'),
      repository: repositoryFrom(params.repository),
      prompt: stringParam(params, 'prompt'),
    };
    const session = currentSession();
    if (session) {
      const payload = await proxyRequest(deps, session, 'POST', ENDPOINTS.dreams, {
        body: { scope: input.scope, kind: input.kind, label: input.label, repository: input.repository, prompt: input.prompt },
      });
      const raw = payload !== undefined ? extractItem(payload, 'dream') : null;
      if (raw) return { item: normalizeDreamRun(raw, nowIso()), source: 'cloud' };
    }
    const timestamp = nowIso();
    const dream: CloudDreamRun = {
      id: `dr_${randomUUID()}`,
      accountId: localActor(db).login,
      scope: input.scope ?? 'personal',
      kind: input.kind ?? 'memory_curation',
      label: input.label ?? 'Dream run',
      status: 'running',
      startedAt: timestamp,
      finishedAt: null,
      repository: input.repository ?? null,
      summary: input.prompt ?? null,
      outcome: 'unknown',
      pullRequestUrl: null,
      changes: [],
    };
    saveLocal(db, COLLECTIONS.dreams, dream);
    return { item: dream, source: 'local' };
  };

  const createFactory = async (params: Record<string, unknown>): Promise<CloudFactoryResult> => {
    const name = requiredParam(params, 'name');
    const repository = repositoryFrom(params.repository ?? params.repo) ?? { owner: 'local', name: 'workspace' };
    const input: CloudCreateFactoryInput = { name, repository, description: stringParam(params, 'description') };
    const session = currentSession();
    if (session) {
      const payload = await proxyRequest(deps, session, 'POST', ENDPOINTS.factories, {
        body: { name: input.name, repository: input.repository, description: input.description },
      });
      const raw = payload !== undefined ? extractItem(payload, 'factory') : null;
      if (raw) return { item: normalizeFactory(raw, nowIso()), source: 'cloud' };
    }
    const timestamp = nowIso();
    const factory: CloudFactory = {
      id: `sf_${randomUUID()}`,
      name,
      repository,
      description: input.description,
      enabled: true,
      createdAt: timestamp,
      updatedAt: timestamp,
      currentRevisionId: 'rev_local',
    };
    saveLocal(db, COLLECTIONS.factories, factory);
    return { item: factory, source: 'local' };
  };

  registerIfAbsent(CLOUD_COMMANDS.listProjects, (params) =>
    cloudList<CloudProject>(
      params,
      COLLECTIONS.projects,
      ENDPOINTS.projects,
      'projects',
      (raw) => normalizeProject(raw, db, nowIso()),
      seedProjects,
    ),
  );
  registerIfAbsent(CLOUD_COMMANDS.createProject, createProject);
  registerIfAbsent(CLOUD_COMMANDS.getProject, (params) =>
    cloudGet<CloudProject>(
      requiredParam(params, 'id', 'project_id', 'projectId'),
      COLLECTIONS.projects,
      ENDPOINTS.projects,
      'project',
      (raw) => normalizeProject(raw, db, nowIso()),
      seedProjects,
    ),
  );
  registerIfAbsent(CLOUD_COMMANDS.listWorkflows, async (params) => {
    const result = await cloudList<CloudWorkflow>(
      params,
      COLLECTIONS.workflows,
      ENDPOINTS.workflows,
      'workflows',
      (raw) => normalizeWorkflow(raw, db, nowIso()),
      seedWorkflows,
    );
    if (result.source === 'cloud') return result;
    const runs = listRecords<CloudWorkflowRun>(db, COLLECTIONS.workflowRuns).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return { ...result, runs };
  });
  registerIfAbsent(CLOUD_COMMANDS.getWorkflow, (params) =>
    cloudGet<CloudWorkflow>(
      requiredParam(params, 'id', 'workflow_id', 'workflowId'),
      COLLECTIONS.workflows,
      ENDPOINTS.workflows,
      'workflow',
      (raw) => normalizeWorkflow(raw, db, nowIso()),
      seedWorkflows,
    ),
  );
  registerIfAbsent(CLOUD_COMMANDS.startWorkflowRun, startWorkflowRun);
  registerIfAbsent(CLOUD_COMMANDS.listTakeoffProjects, (params) =>
    cloudList<CloudTakeoffProject>(
      params,
      COLLECTIONS.takeoffProjects,
      ENDPOINTS.takeoffProjects,
      'projects',
      (raw) => normalizeTakeoffProject(raw, db, nowIso()),
      seedTakeoffProjects,
    ),
  );
  registerIfAbsent(CLOUD_COMMANDS.getTakeoffProject, (params) =>
    cloudGet<CloudTakeoffProject>(
      requiredParam(params, 'id', 'project_id', 'projectId'),
      COLLECTIONS.takeoffProjects,
      ENDPOINTS.takeoffProjects,
      'project',
      (raw) => normalizeTakeoffProject(raw, db, nowIso()),
      seedTakeoffProjects,
    ),
  );
  registerIfAbsent(CLOUD_COMMANDS.listDreams, (params) =>
    cloudList<CloudDreamRun>(
      params,
      COLLECTIONS.dreams,
      ENDPOINTS.dreams,
      'dreams',
      (raw) => normalizeDreamRun(raw, nowIso()),
      (_db, iso) => seedDreams(iso),
    ),
  );
  registerIfAbsent(CLOUD_COMMANDS.startDream, startDream);
  registerIfAbsent(CLOUD_COMMANDS.listFactories, (params) =>
    cloudList<CloudFactory>(
      params,
      COLLECTIONS.factories,
      ENDPOINTS.factories,
      'factories',
      (raw) => normalizeFactory(raw, nowIso()),
      (_db, iso) => seedFactories(iso),
    ),
  );
  registerIfAbsent(CLOUD_COMMANDS.createFactory, createFactory);
  registerIfAbsent(CLOUD_COMMANDS.getFactory, (params) =>
    cloudGet<CloudFactory>(
      requiredParam(params, 'id', 'factory_id', 'factoryId'),
      COLLECTIONS.factories,
      ENDPOINTS.factories,
      'factory',
      (raw) => normalizeFactory(raw, nowIso()),
      (_db, iso) => seedFactories(iso),
    ),
  );
}
