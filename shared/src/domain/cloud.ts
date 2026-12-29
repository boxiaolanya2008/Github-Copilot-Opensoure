import type {
  CloudProject,
  CloudWorkflow,
  CloudWorkflowRun,
  DreamRun,
  SoftwareFactory,
  TakeoffAutomation,
  TakeoffProjectSettings,
  WorkflowRepositoryRef,
} from './workflows';

export type {
  CloudProject,
  CloudWorkflow,
  CloudWorkflowRun,
};

export const CLOUD_AUTH_SCHEME = 'myapp';
export const CLOUD_AUTH_DEEP_LINK_ORIGIN = 'myapp://auth/callback';
export const CLOUD_AUTH_RETURN_URL = CLOUD_AUTH_DEEP_LINK_ORIGIN;
export const DEFAULT_CLOUD_API_BASE = 'https://kcool.work';
export const CLOUD_API_BASE_ENV = 'CLOUD_API_BASE';
export const CLOUD_WEB_AUTH_PATH = '/index.php';
export const CLOUD_TOKEN_PATH = '/api/token.php';
export const CLOUD_ME_PATH = '/api/me.php';

export const CLOUD_COMMANDS = {
  authStart: 'cloud_auth_start',
  authComplete: 'cloud_auth_complete',
  authCancel: 'cloud_auth_cancel',
  status: 'cloud_status',
  me: 'cloud_me',
  logout: 'cloud_logout',
  listProjects: 'cloud_list_projects',
  createProject: 'cloud_create_project',
  getProject: 'cloud_get_project',
  listWorkflows: 'cloud_list_workflows',
  getWorkflow: 'cloud_get_workflow',
  startWorkflowRun: 'cloud_start_workflow_run',
  listTakeoffProjects: 'cloud_list_takeoff_projects',
  getTakeoffProject: 'cloud_get_takeoff_project',
  listDreams: 'cloud_list_dreams',
  startDream: 'cloud_start_dream',
  listFactories: 'cloud_list_factories',
  createFactory: 'cloud_create_factory',
  getFactory: 'cloud_get_factory',
} as const;

export type CloudCommandName = (typeof CLOUD_COMMANDS)[keyof typeof CLOUD_COMMANDS];

export const CLOUD_EVENTS = {
  authSucceeded: 'cloud_auth_succeeded',
  authFailed: 'cloud_auth_failed',
  authCancelled: 'cloud_auth_cancelled',
  statusChanged: 'cloud_status_changed',
  sessionExpired: 'cloud_session_expired',
} as const;

export type CloudEventName = (typeof CLOUD_EVENTS)[keyof typeof CLOUD_EVENTS];

export const CLOUD_ERROR_CODES = {
  authCancelled: 'auth_cancelled',
  stateMismatch: 'state_mismatch',
  ticketExpired: 'ticket_expired',
  ticketInvalid: 'ticket_invalid',
  unauthorized: 'unauthorized',
  notAuthenticated: 'not_authenticated',
  invalidResponse: 'invalid_response',
  networkError: 'network_error',
  timeout: 'timeout',
  cloudUnavailable: 'cloud_unavailable',
} as const;

export type CloudErrorCode = (typeof CLOUD_ERROR_CODES)[keyof typeof CLOUD_ERROR_CODES];

export interface CloudUser {
  id: string | number;
  login: string;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  htmlUrl?: string | null;
  provider?: string;
}

export type CloudAccount = CloudUser;

export interface CloudSession {
  token: string;
  account: CloudAccount;
  expiresAt?: string | null;
  baseUrl?: string;
  createdAt?: string;
}

export interface CloudStatus {
  authenticated: boolean;
  user?: CloudUser | null;
  account?: CloudAccount | null;
  baseUrl?: string;
}

export interface CloudAuthStartResult {
  authUrl: string;
  state?: string;
  opened?: boolean;
}

export interface CloudAuthCompleteInput {
  ticket: string;
}

export interface CloudAuthCompleteResult {
  authenticated: true;
  account: CloudAccount;
  user: CloudUser;
  session?: CloudSession;
}

export type CloudSource = 'cloud' | 'local';

export interface CloudListQuery {
  query?: string;
  limit?: number;
  cursor?: string;
}

export interface CloudListResult<T> {
  items: T[];
  source: CloudSource;
  total?: number;
}

export interface CloudItemResult<T> {
  item: T;
  source: CloudSource;
}

export interface CloudCreateProjectInput {
  name: string;
  description?: string;
  goal?: string;
  repository?: WorkflowRepositoryRef | null;
}

export interface CloudStartWorkflowRunInput {
  workflowId: string;
  branch?: string;
  prompt?: string;
}

export interface CloudStartDreamInput {
  scope?: 'personal' | 'repository';
  kind?: DreamRun['kind'];
  label?: string;
  repository?: WorkflowRepositoryRef | null;
  prompt?: string;
}

export interface CloudCreateFactoryInput {
  name: string;
  repository: WorkflowRepositoryRef;
  description?: string;
}

export interface CloudTakeoffProject {
  id: string;
  name: string;
  description?: string;
  repository?: WorkflowRepositoryRef | null;
  branch?: string;
  state: 'active' | 'paused' | 'proposal' | 'archived';
  automations?: TakeoffAutomation[];
  settings?: TakeoffProjectSettings;
  createdBy?: { login: string; name?: string };
  createdAt: string;
  updatedAt: string;
  source?: CloudSource;
}

export type CloudDreamRun = DreamRun;
export type CloudFactory = SoftwareFactory;

export type CloudProjectListResult = CloudListResult<CloudProject>;
export type CloudProjectResult = CloudItemResult<CloudProject>;
export type CloudWorkflowListResult = CloudListResult<CloudWorkflow>;
export type CloudWorkflowResult = CloudItemResult<CloudWorkflow>;
export type CloudWorkflowRunResult = CloudItemResult<CloudWorkflowRun>;
export type CloudTakeoffProjectListResult = CloudListResult<CloudTakeoffProject>;
export type CloudTakeoffProjectResult = CloudItemResult<CloudTakeoffProject>;
export type CloudDreamRunListResult = CloudListResult<CloudDreamRun>;
export type CloudDreamRunResult = CloudItemResult<CloudDreamRun>;
export type CloudFactoryListResult = CloudListResult<CloudFactory>;
export type CloudFactoryResult = CloudItemResult<CloudFactory>;

export function resolveCloudApiBase(env?: Record<string, string | undefined>): string {
  const raw = env?.[CLOUD_API_BASE_ENV]?.trim();
  const base = raw ? raw : DEFAULT_CLOUD_API_BASE;
  return base.replace(/\/+$/, '');
}

export function buildCloudUrl(base: string, path: string): string {
  const normalizedBase = base.trim().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export function generateCloudAuthState(): string {
  return globalThis.crypto.randomUUID();
}

export function buildCloudAuthUrl(base?: string, state?: string): string {
  const authUrl = buildCloudUrl(base ?? DEFAULT_CLOUD_API_BASE, CLOUD_WEB_AUTH_PATH);
  const params = new URLSearchParams({
    return: CLOUD_AUTH_RETURN_URL,
    state: state ?? generateCloudAuthState(),
  });
  return `${authUrl}?${params.toString()}`;
}
