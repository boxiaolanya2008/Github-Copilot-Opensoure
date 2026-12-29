import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { countRecords, getRecord, listRecords, readKv, upsertRecord } from '../db';
import type {
  CloudCreateFactoryInput,
  CloudCreateProjectInput,
  CloudDreamRun,
  CloudDreamRunListResult,
  CloudDreamRunResult,
  CloudFactory,
  CloudFactoryListResult,
  CloudFactoryResult,
  CloudItemResult,
  CloudListQuery,
  CloudListResult,
  CloudProject,
  CloudProjectListResult,
  CloudProjectResult,
  CloudStartDreamInput,
  CloudStartWorkflowRunInput,
  CloudTakeoffProject,
  CloudTakeoffProjectListResult,
  CloudTakeoffProjectResult,
  CloudWorkflow,
  CloudWorkflowListResult,
  CloudWorkflowResult,
  CloudWorkflowRun,
  CloudWorkflowRunResult,
} from '../../../shared/src/domain/cloud';
import type { CloudProjectRepository, DreamRun, SoftwareFactory, TakeoffAutomation, WorkflowRepositoryRef } from '../../../shared/src/domain/workflows';

export const CLOUD_DATA_COLLECTIONS = {
  projects: 'cloud:projects',
  workflows: 'cloud:workflows',
  runs: 'cloud:runs',
  takeoff: 'cloud:takeoff',
  dreams: 'cloud:dreams',
  factories: 'cloud:factories',
} as const;

export type CloudDataResource = keyof typeof CLOUD_DATA_COLLECTIONS;

export const CLOUD_SESSION_KV_KEY = 'cloud_session';
export const CLOUD_BASE_URL_ENV = 'CLOUD_API_BASE';
export const DEFAULT_CLOUD_DATA_BASE_URL = 'http://kcool.work';
export const DEFAULT_CLOUD_PROXY_TIMEOUT_MS = 4_000;

export const CLOUD_DATA_ERROR_CODES = {
  invalidRequest: 'invalid_request',
  projectNotFound: 'project_not_found',
  workflowNotFound: 'workflow_not_found',
  takeoffProjectNotFound: 'takeoff_project_not_found',
  dreamNotFound: 'dream_not_found',
  factoryNotFound: 'factory_not_found',
  cloudUnavailable: 'cloud_unavailable',
  invalidResponse: 'invalid_response',
  timeout: 'timeout',
} as const;

export type CloudDataErrorCode = (typeof CLOUD_DATA_ERROR_CODES)[keyof typeof CLOUD_DATA_ERROR_CODES];

export class CloudDataError extends Error {
  readonly code: CloudDataErrorCode;
  readonly status?: number;

  constructor(message: string, code: CloudDataErrorCode, options?: { status?: number; cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'CloudDataError';
    this.code = code;
    this.status = options?.status;
  }
}

export type CloudDataFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface CloudDataOptions {
  fetchImpl?: CloudDataFetch;
  baseUrl?: string | null;
  token?: string | null;
  now?: () => string;
  seed?: boolean;
  proxy?: boolean;
  proxyTimeoutMs?: number;
  accountId?: string | null;
  env?: Record<string, string | undefined>;
}

export interface CloudDataStore {
  listProjects(params?: CloudListQuery): Promise<CloudProjectListResult>;
  createProject(input: CloudCreateProjectInput): Promise<CloudProjectResult>;
  getProject(id: string): Promise<CloudProjectResult>;
  listWorkflows(params?: CloudListQuery): Promise<CloudWorkflowListResult>;
  getWorkflow(id: string): Promise<CloudWorkflowResult>;
  startWorkflowRun(input: CloudStartWorkflowRunInput): Promise<CloudWorkflowRunResult>;
  listTakeoffProjects(params?: CloudListQuery): Promise<CloudTakeoffProjectListResult>;
  getTakeoffProject(id: string): Promise<CloudTakeoffProjectResult>;
  listDreams(params?: CloudListQuery): Promise<CloudDreamRunListResult>;
  startDream(input?: CloudStartDreamInput): Promise<CloudDreamRunResult>;
  listFactories(params?: CloudListQuery): Promise<CloudFactoryListResult>;
  createFactory(input: CloudCreateFactoryInput): Promise<CloudFactoryResult>;
  getFactory(id: string): Promise<CloudFactoryResult>;
}

const SEED_CREATED_AT = '2026-01-15T09:00:00.000Z';
const SEED_UPDATED_AT = '2026-01-20T16:30:00.000Z';
const SEED_ACTOR = { login: 'cloud-demo', name: 'Cloud Demo' };

function seedProjects(): CloudProject[] {
  const storefront: CloudProjectRepository = {
    id: 'repo_acme_storefront',
    fullName: 'acme/storefront',
    owner: 'acme',
    name: 'storefront',
    private: true,
    defaultBranch: 'main',
    pushAccess: true,
  };
  const docs: CloudProjectRepository = {
    id: 'repo_acme_docs',
    fullName: 'acme/docs',
    owner: 'acme',
    name: 'docs',
    private: false,
    defaultBranch: 'main',
    pushAccess: true,
  };
  return [
    {
      id: 'cp_checkout',
      name: 'Checkout reliability',
      description: 'Keep checkout critical paths healthy with triage and review automations.',
      goal: 'Reduce checkout failures before they reach customers.',
      repositories: [storefront],
      repositoriesComplete: true,
      templateId: 'reliability',
      state: 'active',
      autonomy: 'semi_autonomous',
      codeShipping: 'propose',
      sessionLimit: 5,
      needsYouCount: 1,
      createdBy: SEED_ACTOR,
      createdAt: SEED_CREATED_AT,
      updatedAt: SEED_UPDATED_AT,
      agentReady: true,
      origin: 'projects',
    },
    {
      id: 'cp_docs',
      name: 'Docs refresh',
      description: 'Draft and review documentation updates for the public API.',
      goal: 'Ship accurate guides for every public endpoint.',
      repositories: [docs],
      repositoriesComplete: false,
      state: 'pending_setup',
      autonomy: 'supervised',
      codeShipping: 'propose',
      sessionLimit: 2,
      needsYouCount: 0,
      createdBy: SEED_ACTOR,
      createdAt: SEED_CREATED_AT,
      updatedAt: SEED_CREATED_AT,
      agentReady: false,
      origin: 'new',
    },
  ];
}

function seedWorkflows(): CloudWorkflow[] {
  return [
    {
      id: 'cwf_nightly_triage',
      name: 'Nightly issue triage',
      description: 'Group and label new issues every night.',
      prompt: 'Review issues opened in the last 24 hours, group duplicates and apply labels.',
      disabled: false,
      repository: { owner: 'acme', name: 'storefront' },
      model: 'auto',
      tools: ['github', 'issues'],
      triggers: [{ event: 'schedule', cron: '0 2 * * *', label: 'Nightly' }],
      runLimit: 3,
      createdBy: SEED_ACTOR,
      createdAt: SEED_CREATED_AT,
      updatedAt: SEED_UPDATED_AT,
      currentRevisionId: 'rev_cwf_nightly_triage_1',
      environment: 'cloud',
      branch: 'main',
    },
    {
      id: 'cwf_pr_review',
      name: 'Pull request review',
      description: 'Summarize incoming pull requests and flag risky changes.',
      prompt: 'Review the pull request diff and leave a concise risk summary.',
      disabled: false,
      repository: { owner: 'acme', name: 'storefront' },
      tools: ['github', 'pull_requests'],
      triggers: [{ event: 'pull_request', label: 'Pull request opened' }],
      runLimit: 2,
      createdBy: SEED_ACTOR,
      createdAt: SEED_CREATED_AT,
      updatedAt: SEED_UPDATED_AT,
      currentRevisionId: 'rev_cwf_pr_review_1',
      environment: 'cloud',
      branch: 'main',
    },
  ];
}

function seedRuns(): CloudWorkflowRun[] {
  return [
    {
      id: 'crun_nightly_1',
      workflowId: 'cwf_nightly_triage',
      status: 'succeeded',
      trigger: 'scheduled',
      startedAt: '2026-01-20T02:00:00.000Z',
      finishedAt: '2026-01-20T02:04:12.000Z',
      summary: 'Triaged 12 new issues: 3 duplicates closed, 9 labeled.',
      updatedAt: '2026-01-20T02:04:12.000Z',
    },
    {
      id: 'crun_nightly_2',
      workflowId: 'cwf_nightly_triage',
      status: 'failed',
      trigger: 'manual',
      startedAt: '2026-01-20T15:10:00.000Z',
      finishedAt: '2026-01-20T15:10:20.000Z',
      error: 'Repository permission denied.',
      attention: {
        severity: 'warning',
        message: 'The workflow token can no longer write labels.',
        suggested_fix: 'Reconnect the repository with write access.',
      },
      updatedAt: '2026-01-20T15:10:20.000Z',
    },
    {
      id: 'crun_pr_1',
      workflowId: 'cwf_pr_review',
      status: 'running',
      trigger: 'manual',
      startedAt: '2026-01-20T16:25:00.000Z',
      updatedAt: '2026-01-20T16:25:00.000Z',
    },
  ];
}

function seedTakeoffProjects(): CloudTakeoffProject[] {
  const repository: WorkflowRepositoryRef = { owner: 'acme', name: 'storefront' };
  const automations: TakeoffAutomation[] = [
    {
      id: 'to_auto_triage',
      name: 'Issue triage',
      description: 'Label and route incoming issues.',
      prompt: 'Triage new issues and assign owners.',
      repository,
      enabled: true,
      schedule: '0 9 * * 1-5',
      lastRunAt: '2026-01-20T09:00:00.000Z',
      status: 'active',
    },
    {
      id: 'to_auto_docs',
      name: 'Docs sync',
      description: 'Keep API docs in sync with releases.',
      repository: { owner: 'acme', name: 'docs' },
      enabled: false,
      status: 'paused',
    },
  ];
  return [
    {
      id: 'to_checkout',
      name: 'Checkout Takeoff',
      description: 'Roll out autonomy for the checkout team one automation at a time.',
      repository,
      branch: 'main',
      state: 'active',
      automations,
      settings: {
        projectId: 'to_checkout',
        autonomy: 'semi_autonomous',
        codeShipping: 'propose',
        repositoryAutonomy: { 'acme/storefront': { autonomy: 'semi_autonomous', codeShipping: 'propose' } },
        environments: ['staging', 'production'],
        connectors: [{ id: 'conn_github', name: 'GitHub', status: 'connected' }],
      },
      createdBy: SEED_ACTOR,
      createdAt: SEED_CREATED_AT,
      updatedAt: SEED_UPDATED_AT,
    },
    {
      id: 'to_docs',
      name: 'Docs Takeoff',
      description: 'Draft documentation updates for review.',
      repository: { owner: 'acme', name: 'docs' },
      branch: 'main',
      state: 'paused',
      automations: [],
      settings: {
        projectId: 'to_docs',
        autonomy: 'supervised',
        codeShipping: 'propose',
        repositoryAutonomy: {},
        environments: ['staging'],
        connectors: [],
      },
      createdBy: SEED_ACTOR,
      createdAt: SEED_CREATED_AT,
      updatedAt: SEED_CREATED_AT,
    },
  ];
}

function seedDreams(): CloudDreamRun[] {
  return [
    {
      id: 'dr_personal_1',
      accountId: SEED_ACTOR.login,
      scope: 'personal',
      kind: 'memory_curation',
      label: 'Personal memory curation',
      status: 'completed',
      startedAt: '2026-01-19T03:00:00.000Z',
      finishedAt: '2026-01-19T03:02:40.000Z',
      summary: 'Consolidated 4 memory entries and proposed 2 updates.',
      outcome: 'proposed_changes',
      changes: [
        {
          id: 'chg_mem_1',
          changeKind: 'updated',
          memoryId: 'mem_review_style',
          title: 'Preferred review style',
          previousText: 'Reviews should be brief.',
          updatedText: 'Reviews should be brief and always list blocking issues first.',
          createdAt: '2026-01-19T03:02:40.000Z',
        },
      ],
    },
    {
      id: 'dr_repo_1',
      accountId: SEED_ACTOR.login,
      scope: 'repository',
      kind: 'repository_customization',
      label: 'storefront customizations',
      status: 'failed',
      startedAt: '2026-01-20T04:00:00.000Z',
      finishedAt: '2026-01-20T04:00:35.000Z',
      repository: { owner: 'acme', name: 'storefront' },
      summary: 'Repository instructions could not be generated.',
      outcome: 'unknown',
      changes: [],
    },
  ];
}

function seedFactories(): CloudFactory[] {
  return [
    {
      id: 'sf_quality',
      name: 'Quality factory',
      description: 'Keeps tests and review automations aligned with team standards.',
      repository: { owner: 'acme', name: 'storefront' },
      enabled: true,
      createdAt: SEED_CREATED_AT,
      updatedAt: SEED_UPDATED_AT,
      currentRevisionId: 'rev_sf_quality_1',
    },
  ];
}

const SEED_BUILDERS: { [K in CloudDataResource]: () => unknown[] } = {
  projects: seedProjects,
  workflows: seedWorkflows,
  runs: seedRuns,
  takeoff: seedTakeoffProjects,
  dreams: seedDreams,
  factories: seedFactories,
};

export function seedCloudData(db: DatabaseSync, resource?: CloudDataResource): void {
  const resources: CloudDataResource[] = resource ? [resource] : (Object.keys(SEED_BUILDERS) as CloudDataResource[]);
  for (const key of resources) {
    const collection = CLOUD_DATA_COLLECTIONS[key];
    if (countRecords(db, collection) > 0) continue;
    for (const item of SEED_BUILDERS[key]()) {
      const record = item as { id: string };
      upsertRecord(db, collection, record.id, record);
    }
  }
}

interface ResolvedProxy {
  token: string;
  baseUrl: string;
}

interface StoredSessionShape {
  token?: unknown;
  expiresAt?: unknown;
  baseUrl?: unknown;
  account?: { login?: unknown; id?: unknown };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function readStoredSession(db: DatabaseSync, nowIso: string): { token: string; baseUrl?: string; accountId?: string } | null {
  const raw = readKv<unknown>(db, CLOUD_SESSION_KV_KEY, null);
  if (!isRecord(raw)) return null;
  const session = raw as StoredSessionShape;
  const token = typeof session.token === 'string' ? session.token.trim() : '';
  if (!token) return null;
  if (typeof session.expiresAt === 'string' && session.expiresAt.trim().length > 0) {
    const expiresAt = Date.parse(session.expiresAt);
    if (Number.isFinite(expiresAt) && expiresAt <= Date.parse(nowIso)) return null;
  }
  const accountId = firstString(session.account?.login, session.account?.id);
  return { token, baseUrl: firstString(session.baseUrl), accountId };
}

function resolveProxy(db: DatabaseSync, options: CloudDataOptions, nowIso: string): ResolvedProxy | null {
  if (options.proxy === false) return null;
  const session = readStoredSession(db, nowIso);
  const token = options.token !== undefined ? (options.token ?? '').trim() : (session?.token ?? '');
  if (!token) return null;
  const baseUrl = normalizeBaseUrl(
    firstString(
      options.baseUrl,
      session?.baseUrl,
      options.env?.[CLOUD_BASE_URL_ENV],
      process.env[CLOUD_BASE_URL_ENV],
      DEFAULT_CLOUD_DATA_BASE_URL,
    ) ?? DEFAULT_CLOUD_DATA_BASE_URL,
  );
  return { token, baseUrl };
}

function resolveAccountId(db: DatabaseSync, options: CloudDataOptions, nowIso: string): string {
  if (typeof options.accountId === 'string' && options.accountId.trim()) return options.accountId.trim();
  const session = readStoredSession(db, nowIso);
  if (session?.accountId) return session.accountId;
  return 'local';
}

function collectList(payload: unknown, depth = 0): unknown[] | null {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload) || depth > 2) return null;
  for (const key of ['items', 'data', 'results', 'projects', 'workflows', 'runs', 'takeoff_projects', 'dreams', 'factories']) {
    const candidate = payload[key];
    if (!Array.isArray(candidate) && !isRecord(candidate)) continue;
    const found = collectList(candidate, depth + 1);
    if (found) return found;
  }
  return null;
}

function collectItem(payload: unknown, depth = 0): Record<string, unknown> | null {
  if (!isRecord(payload) || depth > 3) return null;
  if (payload.id !== undefined) return payload;
  for (const key of ['item', 'data', 'result', 'project', 'workflow', 'run', 'dream', 'factory', 'takeoff_project']) {
    const candidate = payload[key];
    if (!isRecord(candidate)) continue;
    const found = collectItem(candidate, depth + 1);
    if (found) return found;
  }
  return null;
}

function itemMatchesId(item: unknown, id: string): boolean {
  return isRecord(item) && (item.id === id || item.projectId === id || item.project_id === id);
}

async function readJsonResponse(response: Response): Promise<unknown> {
  let text = '';
  try {
    text = await response.text();
  } catch {
    return undefined;
  }
  if (!text.trim()) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

interface CloudRequest {
  resource: CloudDataResource;
  method: 'GET' | 'POST';
  action: string;
  query?: Record<string, string | undefined>;
  body?: unknown;
}

function buildResourceUrl(proxy: ResolvedProxy, path: string, query?: Record<string, string | undefined>): string {
  const url = new URL(`${proxy.baseUrl}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value.length > 0) url.searchParams.set(key, value);
    }
  }
  return url.toString();
}

async function requestCloud(request: CloudRequest, proxy: ResolvedProxy, options: CloudDataOptions): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? (globalThis.fetch as CloudDataFetch | undefined);
  if (typeof fetchImpl !== 'function') {
    throw new CloudDataError(`${request.action}: fetch is not available.`, CLOUD_DATA_ERROR_CODES.cloudUnavailable);
  }
  const timeoutMs = options.proxyTimeoutMs ?? DEFAULT_CLOUD_PROXY_TIMEOUT_MS;
  const paths = [`/api/${request.resource}.php`, `/api/${request.resource}`];
  let lastError: CloudDataError | null = null;
  for (let index = 0; index < paths.length; index += 1) {
    const url = buildResourceUrl(proxy, paths[index], request.query);
    const controller = new AbortController();
    let timedOut = false;
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : null;
    try {
      const response = await fetchImpl(url, {
        method: request.method,
        headers: {
          authorization: `Bearer ${proxy.token}`,
          accept: 'application/json',
          ...(request.body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        body: request.body !== undefined ? JSON.stringify(request.body) : undefined,
        signal: controller.signal,
      });
      if ((response.status === 404 || response.status === 405) && index < paths.length - 1) {
        lastError = new CloudDataError(`${request.action}: ${url} returned HTTP ${response.status}.`, CLOUD_DATA_ERROR_CODES.cloudUnavailable, {
          status: response.status,
        });
        continue;
      }
      const payload = await readJsonResponse(response);
      if (!response.ok) {
        throw new CloudDataError(`${request.action}: ${url} returned HTTP ${response.status}.`, CLOUD_DATA_ERROR_CODES.cloudUnavailable, {
          status: response.status,
        });
      }
      return payload;
    } catch (err) {
      if (err instanceof CloudDataError) throw err;
      if (timedOut) {
        throw new CloudDataError(`${request.action}: request timed out after ${Math.round(timeoutMs)}ms.`, CLOUD_DATA_ERROR_CODES.timeout, { cause: err });
      }
      throw new CloudDataError(
        `${request.action}: unable to reach ${proxy.baseUrl} (${err instanceof Error ? err.message : String(err)}).`,
        CLOUD_DATA_ERROR_CODES.cloudUnavailable,
        { cause: err },
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError ?? new CloudDataError(`${request.action}: cloud endpoint unavailable.`, CLOUD_DATA_ERROR_CODES.cloudUnavailable);
}

function toRepositoryRef(value: unknown): WorkflowRepositoryRef | null {
  if (!isRecord(value)) return null;
  const owner = firstString(value.owner);
  const name = firstString(value.name, value.repo);
  if (!owner || !name) return null;
  return { owner, name };
}

function toProjectRepository(ref: WorkflowRepositoryRef): CloudProjectRepository {
  return {
    id: `repo_${ref.owner}_${ref.name}`,
    fullName: `${ref.owner}/${ref.name}`,
    owner: ref.owner,
    name: ref.name,
    defaultBranch: 'main',
    pushAccess: true,
  };
}

function matchesQuery<T extends { id: string }>(item: T, query: string): boolean {
  const haystack = JSON.stringify(item).toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function applyListQuery<T extends { id: string }>(items: T[], params?: CloudListQuery): T[] {
  const query = params?.query?.trim();
  const filtered = query ? items.filter((item) => matchesQuery(item, query)) : items;
  const limit = typeof params?.limit === 'number' && Number.isFinite(params.limit) && params.limit > 0 ? Math.floor(params.limit) : undefined;
  return limit !== undefined ? filtered.slice(0, limit) : filtered;
}

function listResult<T>(items: T[], source: 'cloud' | 'local'): CloudListResult<T> {
  return { items, source, total: items.length };
}

function itemResult<T>(item: T, source: 'cloud' | 'local'): CloudItemResult<T> {
  return { item, source };
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new CloudDataError(message, CLOUD_DATA_ERROR_CODES.invalidRequest);
  }
  return value.trim();
}

function requireRepository(value: unknown, message: string): WorkflowRepositoryRef {
  const ref = toRepositoryRef(value);
  if (!ref) throw new CloudDataError(message, CLOUD_DATA_ERROR_CODES.invalidRequest);
  return ref;
}

export function createCloudDataStore(db: DatabaseSync, options: CloudDataOptions = {}): CloudDataStore {
  const nowIso = () => (options.now ? options.now() : new Date().toISOString());
  const seedEnabled = options.seed !== false;

  const ensureSeeded = (resource: CloudDataResource) => {
    if (seedEnabled && countRecords(db, CLOUD_DATA_COLLECTIONS[resource]) === 0) seedCloudData(db, resource);
  };

  const localList = <T>(resource: CloudDataResource): T[] => {
    ensureSeeded(resource);
    return listRecords<T>(db, CLOUD_DATA_COLLECTIONS[resource]);
  };

  const localGet = <T>(resource: CloudDataResource, id: string): T | undefined => {
    ensureSeeded(resource);
    return getRecord<T>(db, CLOUD_DATA_COLLECTIONS[resource], id);
  };

  const saveLocal = <T extends { id: string }>(resource: CloudDataResource, record: T): T => {
    upsertRecord(db, CLOUD_DATA_COLLECTIONS[resource], record.id, record);
    return record;
  };

  const proxyOrNull = (): ResolvedProxy | null => resolveProxy(db, options, nowIso());

  async function proxyList<T>(resource: CloudDataResource, params?: CloudListQuery): Promise<CloudListResult<T> | null> {
    const proxy = proxyOrNull();
    if (!proxy) return null;
    try {
      const payload = await requestCloud(
        {
          resource,
          method: 'GET',
          action: `list ${resource}`,
          query: { query: params?.query, limit: params?.limit !== undefined ? String(params.limit) : undefined, cursor: params?.cursor },
        },
        proxy,
        options,
      );
      const list = collectList(payload);
      if (!list) return null;
      return listResult(list as T[], 'cloud');
    } catch {
      return null;
    }
  }

  async function proxyGet<T>(resource: CloudDataResource, id: string): Promise<CloudItemResult<T> | null> {
    const proxy = proxyOrNull();
    if (!proxy) return null;
    try {
      const payload = await requestCloud({ resource, method: 'GET', action: `get ${resource}`, query: { id } }, proxy, options);
      const item = collectItem(payload);
      if (item) return itemResult(item as unknown as T, 'cloud');
      const list = collectList(payload);
      const found = list?.find((candidate) => itemMatchesId(candidate, id));
      if (found) return itemResult(found as T, 'cloud');
      return null;
    } catch {
      return null;
    }
  }

  async function proxyCreate<T>(resource: CloudDataResource, body: unknown): Promise<CloudItemResult<T> | null> {
    const proxy = proxyOrNull();
    if (!proxy) return null;
    try {
      const payload = await requestCloud({ resource, method: 'POST', action: `create ${resource}`, body }, proxy, options);
      const item = collectItem(payload);
      if (!item) return null;
      return itemResult(item as unknown as T, 'cloud');
    } catch {
      return null;
    }
  }

  return {
    async listProjects(params) {
      return (await proxyList<CloudProject>('projects', params)) ?? listResult(applyListQuery(localList<CloudProject>('projects'), params), 'local');
    },

    async createProject(input) {
      const name = requireString(input?.name, 'Project name is required.');
      const repository = toRepositoryRef(input.repository);
      const remote = await proxyCreate<CloudProject>('projects', {
        name,
        description: input.description,
        goal: input.goal,
        repository: input.repository ?? null,
      });
      if (remote) return remote;
      const timestamp = nowIso();
      const repositories = repository ? [toProjectRepository(repository)] : [];
      const project: CloudProject = {
        id: `cp_${randomUUID()}`,
        name,
        description: input.description,
        goal: input.goal,
        repositories,
        repositoriesComplete: Boolean(repository),
        state: 'pending_setup',
        autonomy: 'supervised',
        codeShipping: 'propose',
        sessionLimit: 2,
        needsYouCount: 0,
        createdBy: { login: resolveAccountId(db, options, timestamp) },
        createdAt: timestamp,
        updatedAt: timestamp,
        agentReady: Boolean(repository),
        origin: 'new',
      };
      return itemResult(saveLocal('projects', project), 'local');
    },

    async getProject(id) {
      const projectId = requireString(id, 'Project id is required.');
      const remote = await proxyGet<CloudProject>('projects', projectId);
      if (remote) return remote;
      const project = localGet<CloudProject>('projects', projectId);
      if (!project) throw new CloudDataError(`Project not found: ${projectId}`, CLOUD_DATA_ERROR_CODES.projectNotFound);
      return itemResult(project, 'local');
    },

    async listWorkflows(params) {
      return (
        (await proxyList<CloudWorkflow>('workflows', params)) ??
        listResult(applyListQuery(localList<CloudWorkflow>('workflows'), params), 'local')
      );
    },

    async getWorkflow(id) {
      const workflowId = requireString(id, 'Workflow id is required.');
      const remote = await proxyGet<CloudWorkflow>('workflows', workflowId);
      if (remote) return remote;
      const workflow = localGet<CloudWorkflow>('workflows', workflowId);
      if (!workflow) throw new CloudDataError(`Workflow not found: ${workflowId}`, CLOUD_DATA_ERROR_CODES.workflowNotFound);
      return itemResult(workflow, 'local');
    },

    async startWorkflowRun(input) {
      const workflowId = requireString(input?.workflowId, 'Workflow id is required.');
      const remote = await proxyCreate<CloudWorkflowRun>('runs', {
        workflow_id: workflowId,
        branch: input.branch,
        prompt: input.prompt,
      });
      if (remote) return remote;
      ensureSeeded('workflows');
      const workflow = getRecord<CloudWorkflow>(db, CLOUD_DATA_COLLECTIONS.workflows, workflowId);
      if (!workflow) throw new CloudDataError(`Workflow not found: ${workflowId}`, CLOUD_DATA_ERROR_CODES.workflowNotFound);
      if (workflow.disabled) throw new CloudDataError(`Workflow is disabled: ${workflowId}`, CLOUD_DATA_ERROR_CODES.invalidRequest);
      const timestamp = nowIso();
      const run: CloudWorkflowRun = {
        id: `crun_${randomUUID()}`,
        workflowId,
        status: 'queued',
        trigger: 'manual',
        startedAt: timestamp,
        summary: input.prompt?.trim() ? input.prompt.trim().slice(0, 500) : undefined,
        updatedAt: timestamp,
      };
      return itemResult(saveLocal('runs', run), 'local');
    },

    async listTakeoffProjects(params) {
      return (
        (await proxyList<CloudTakeoffProject>('takeoff', params)) ??
        listResult(applyListQuery(localList<CloudTakeoffProject>('takeoff'), params), 'local')
      );
    },

    async getTakeoffProject(id) {
      const projectId = requireString(id, 'Takeoff project id is required.');
      const remote = await proxyGet<CloudTakeoffProject>('takeoff', projectId);
      if (remote) return remote;
      const project = localGet<CloudTakeoffProject>('takeoff', projectId);
      if (!project) throw new CloudDataError(`Takeoff project not found: ${projectId}`, CLOUD_DATA_ERROR_CODES.takeoffProjectNotFound);
      return itemResult(project, 'local');
    },

    async listDreams(params) {
      return (
        (await proxyList<CloudDreamRun>('dreams', params)) ??
        listResult(applyListQuery(localList<CloudDreamRun>('dreams'), params), 'local')
      );
    },

    async startDream(input = {}) {
      const scope = input.scope === 'repository' ? 'repository' : 'personal';
      const repository = toRepositoryRef(input.repository);
      const kind = input.kind ?? (scope === 'personal' ? 'memory_curation' : 'repository_customization');
      const remote = await proxyCreate<CloudDreamRun>('dreams', {
        scope,
        kind,
        label: input.label,
        repository: input.repository ?? null,
        prompt: input.prompt,
      });
      if (remote) return remote;
      const timestamp = nowIso();
      const label = input.label?.trim() || (repository ? `${repository.owner}/${repository.name} ${kind.replace(/_/g, ' ')}` : `Personal ${kind.replace(/_/g, ' ')}`);
      const dream: DreamRun = {
        id: `dr_${randomUUID()}`,
        accountId: resolveAccountId(db, options, timestamp),
        scope,
        kind,
        label,
        status: 'running',
        startedAt: timestamp,
        repository,
        summary: input.prompt?.trim() || null,
        outcome: 'unknown',
        changes: [],
      };
      return itemResult(saveLocal('dreams', dream as CloudDreamRun), 'local');
    },

    async listFactories(params) {
      return (
        (await proxyList<CloudFactory>('factories', params)) ??
        listResult(applyListQuery(localList<CloudFactory>('factories'), params), 'local')
      );
    },

    async createFactory(input) {
      const name = requireString(input?.name, 'Factory name is required.');
      const repository = requireRepository(input.repository, 'Factory repository with owner and name is required.');
      const remote = await proxyCreate<CloudFactory>('factories', {
        name,
        repository,
        description: input.description,
      });
      if (remote) return remote;
      const timestamp = nowIso();
      const id = `sf_${randomUUID()}`;
      const factory: SoftwareFactory = {
        id,
        name,
        repository,
        description: input.description,
        enabled: true,
        createdAt: timestamp,
        updatedAt: timestamp,
        currentRevisionId: `rev_${id}`,
      };
      return itemResult(saveLocal('factories', factory as CloudFactory), 'local');
    },

    async getFactory(id) {
      const factoryId = requireString(id, 'Factory id is required.');
      const remote = await proxyGet<CloudFactory>('factories', factoryId);
      if (remote) return remote;
      const factory = localGet<CloudFactory>('factories', factoryId);
      if (!factory) throw new CloudDataError(`Factory not found: ${factoryId}`, CLOUD_DATA_ERROR_CODES.factoryNotFound);
      return itemResult(factory, 'local');
    },
  };
}
