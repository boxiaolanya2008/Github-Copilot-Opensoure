import type { RpcErrorCode } from '../protocol';

export type { RpcErrorCode } from '../protocol';
export type { SessionStatus } from './sessions';
export type { IssueState, WorkItemPriority, WorkItemStatus } from './workItems';
export type { NotificationKind } from './notifications';
export type { WorkspaceStatus } from './workspaces';
export { WORKSPACE_STATUSES, isWorkspaceStatus } from './workspaces';
export { isTerminalRunStatus } from './workflows';

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };
export type JsonArray = JsonValue[];

export type Nullable<T> = T | null;
export type Maybe<T> = T | null | undefined;
export type Dict<T = unknown> = Record<string, T>;
export type Awaitable<T> = T | Promise<T>;
export type ValueOf<T> = T[keyof T];
export type DeepPartial<T> = T extends (infer U)[]
  ? DeepPartial<U>[]
  : T extends ReadonlyArray<infer U>
    ? ReadonlyArray<DeepPartial<U>>
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;
export type DeepReadonly<T> = T extends (infer U)[]
  ? ReadonlyArray<DeepReadonly<U>>
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

export function isNullish(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

export function isJsonValue(value: unknown): value is JsonValue {
  if (value === null) return true;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (isRecord(value)) return Object.values(value).every(isJsonValue);
  return false;
}

export type EntityId = string;

export function createId(prefix = 'id'): string {
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${random}`;
}

export function nowMs(): number {
  return Date.now();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function toIsoString(value: Date | number | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

export function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 10) return false;
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed) && /^\d{4}-\d{2}-\d{2}/.test(value);
}

export interface Timestamped {
  createdAt: string;
  updatedAt: string;
}

export interface Identifiable {
  id: EntityId;
}

export interface BaseEntity extends Identifiable, Timestamped {}

export interface SoftDeletable {
  deletedAt?: string | null;
}

export type SortDirection = 'asc' | 'desc';

export interface SortParams<TField extends string = string> {
  sortBy?: TField;
  sortDirection?: SortDirection;
}

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  cursor?: string | null;
}

export interface NormalizedPagination {
  page: number;
  pageSize: number;
  offset: number;
  cursor: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  nextCursor?: string | null;
}

export function normalizePagination(params: PaginationParams = {}): NormalizedPagination {
  const rawPage = Number.isFinite(params.page) ? Math.floor(params.page as number) : DEFAULT_PAGE;
  const rawSize = Number.isFinite(params.pageSize) ? Math.floor(params.pageSize as number) : DEFAULT_PAGE_SIZE;
  const page = Math.min(Math.max(rawPage, 1), 1_000_000);
  const pageSize = Math.min(Math.max(rawSize, 1), MAX_PAGE_SIZE);
  return { page, pageSize, offset: (page - 1) * pageSize, cursor: params.cursor ?? null };
}

export function buildPaginated<T>(items: T[], params: PaginationParams = {}, total = items.length): Paginated<T> {
  const { page, pageSize, offset } = normalizePagination(params);
  const slice = items.slice(offset, offset + pageSize);
  const hasMore = offset + slice.length < total;
  const result: Paginated<T> = { items: slice, total, page, pageSize, hasMore };
  if (hasMore) result.nextCursor = String(page + 1);
  return result;
}

export type DomainErrorCode =
  | RpcErrorCode
  | 'VALIDATION_FAILED'
  | 'FORBIDDEN'
  | 'RATE_LIMITED'
  | 'CANCELLED';

export interface DomainErrorShape {
  code: DomainErrorCode;
  message: string;
  details?: unknown;
}

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: unknown;

  constructor(code: DomainErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
  }

  static from(error: unknown, fallbackCode: DomainErrorCode = 'INTERNAL'): DomainError {
    if (error instanceof DomainError) return error;
    return new DomainError(fallbackCode, formatErrorMessage(error, 'Unexpected error'));
  }

  toShape(): DomainErrorShape {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}

export type Result<T, E = DomainError> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function isOk<T, E>(result: Result<T, E>): result is { ok: true; value: T } {
  return result.ok;
}

export function isErr<T, E>(result: Result<T, E>): result is { ok: false; error: E } {
  return !result.ok;
}

export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return result.ok ? result.value : fallback;
}

export function formatErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof Error) return error.message.trim() || fallback;
  if (typeof error === 'string') return error.trim() || fallback;
  if (isRecord(error) && typeof error.message === 'string') return error.message.trim() || fallback;
  return fallback;
}

export type PullState = 'open' | 'closed' | 'merged' | 'draft';

export const PULL_STATES: readonly PullState[] = ['open', 'closed', 'merged', 'draft'];

export type RunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export const RUN_STATUSES: readonly RunStatus[] = ['queued', 'running', 'succeeded', 'failed', 'cancelled'];

export function isPullState(value: unknown): value is PullState {
  return typeof value === 'string' && (PULL_STATES as readonly string[]).includes(value);
}

export function isRunStatus(value: unknown): value is RunStatus {
  return typeof value === 'string' && (RUN_STATUSES as readonly string[]).includes(value);
}

export const RPC_METHODS = {
  app: {
    bootstrap: 'app.bootstrap',
    info: 'app.info',
    health: 'app.health',
    ping: 'app.ping',
    getVersion: 'app.getVersion',
  },
  accounts: {
    list: 'accounts.list',
    add: 'accounts.add',
    remove: 'accounts.remove',
    signIn: 'accounts.signIn',
    switch: 'accounts.switch',
    setDefault: 'accounts.setDefault',
  },
  settings: {
    getAll: 'settings.getAll',
    update: 'settings.update',
    reset: 'settings.reset',
    section: 'settings.section',
  },
  sessions: {
    list: 'sessions.list',
    get: 'sessions.get',
    create: 'sessions.create',
    update: 'sessions.update',
    delete: 'sessions.delete',
    sendMessage: 'sessions.sendMessage',
    cancel: 'sessions.cancel',
  },
  workspaces: {
    list: 'workspaces.list',
    get: 'workspaces.get',
    open: 'workspaces.open',
    close: 'workspaces.close',
    update: 'workspaces.update',
    saveLayout: 'workspaces.saveLayout',
  },
  terminal: {
    create: 'terminal.create',
    input: 'terminal.input',
    resize: 'terminal.resize',
    close: 'terminal.close',
    list: 'terminal.list',
  },
  git: {
    status: 'git.status',
    diff: 'git.diff',
    branches: 'git.branches',
    checkout: 'git.checkout',
    commit: 'git.commit',
    log: 'git.log',
  },
  canvases: {
    list: 'canvases.list',
    open: 'canvases.open',
    get: 'canvases.get',
    close: 'canvases.close',
    saveState: 'canvases.saveState',
    registry: 'canvases.registry',
  },
  pulls: {
    list: 'pulls.list',
    get: 'pulls.get',
    create: 'pulls.create',
    update: 'pulls.update',
    merge: 'pulls.merge',
    close: 'pulls.close',
    review: 'pulls.review',
    addComment: 'pulls.addComment',
  },
  issues: {
    list: 'issues.list',
    get: 'issues.get',
    create: 'issues.create',
    update: 'issues.update',
    close: 'issues.close',
    comment: 'issues.comment',
  },
  mywork: {
    list: 'mywork.list',
    update: 'mywork.update',
  },
  inbox: {
    list: 'inbox.list',
    markRead: 'inbox.markRead',
    markAllRead: 'inbox.markAllRead',
  },
  repos: {
    list: 'repos.list',
    get: 'repos.get',
    tree: 'repos.tree',
    file: 'repos.file',
    commits: 'repos.commits',
    create: 'repos.create',
    add: 'repos.add',
    branches: 'repos.branches',
  },
  cloudProjects: {
    list: 'cloudProjects.list',
    get: 'cloudProjects.get',
    create: 'cloudProjects.create',
    update: 'cloudProjects.update',
    delete: 'cloudProjects.delete',
  },
  workflows: {
    list: 'workflows.list',
    get: 'workflows.get',
    create: 'workflows.create',
    update: 'workflows.update',
    delete: 'workflows.delete',
    runs: 'workflows.runs',
    runNow: 'workflows.runNow',
  },
  templates: {
    list: 'templates.list',
  },
  automations: {
    list: 'automations.list',
  },
  factories: {
    list: 'factories.list',
    create: 'factories.create',
    update: 'factories.update',
  },
  dreaming: {
    get: 'dreaming.get',
  },
  extensions: {
    list: 'extensions.list',
    get: 'extensions.get',
    install: 'extensions.install',
    uninstall: 'extensions.uninstall',
    setEnabled: 'extensions.setEnabled',
    updateConfig: 'extensions.updateConfig',
  },
  mcp: {
    listServers: 'mcp.listServers',
    saveServer: 'mcp.saveServer',
    removeServer: 'mcp.removeServer',
  },
  connectors: {
    list: 'connectors.list',
    connect: 'connectors.connect',
    disconnect: 'connectors.disconnect',
  },
  skills: {
    list: 'skills.list',
  },
  voice: {
    startSession: 'voice.startSession',
    stopSession: 'voice.stopSession',
    transcribe: 'voice.transcribe',
    listModels: 'voice.listModels',
    history: 'voice.history',
  },
  notifications: {
    list: 'notifications.list',
    push: 'notifications.push',
    markRead: 'notifications.markRead',
    markAllRead: 'notifications.markAllRead',
    dismiss: 'notifications.dismiss',
  },
  diagnostics: {
    health: 'diagnostics.health',
    report: 'diagnostics.report',
  },
  updates: {
    check: 'updates.check',
  },
  yearInReview: {
    get: 'yearInReview.get',
  },
  productUpdates: {
    list: 'productUpdates.list',
  },
  browser: {
    listTabs: 'browser.listTabs',
    openTab: 'browser.openTab',
    closeTab: 'browser.closeTab',
    navigate: 'browser.navigate',
    history: 'browser.history',
    saveScreenshot: 'browser.saveScreenshot',
  },
  flags: {
    evaluate: 'flags.evaluate',
    set: 'flags.set',
    list: 'flags.list',
  },
  telemetry: {
    track: 'telemetry.track',
    recent: 'telemetry.recent',
  },
  spaces: {
    list: 'spaces.list',
    get: 'spaces.get',
    create: 'spaces.create',
    update: 'spaces.update',
    delete: 'spaces.delete',
    save: 'spaces.save',
  },
  widgets: {
    catalog: 'widgets.catalog',
  },
  window: {
    setTitle: 'window.setTitle',
  },
  clipboard: {
    persist: 'clipboard.persist',
  },
} as const;

type RpcDomain = keyof typeof RPC_METHODS;
type RpcMethodTree = (typeof RPC_METHODS)[RpcDomain];
export type RpcMethodName = RpcMethodTree[keyof RpcMethodTree];

export const RPC_METHOD_NAMES: readonly RpcMethodName[] = Object.freeze(
  Object.values(RPC_METHODS).flatMap((domain) => Object.values(domain)) as RpcMethodName[],
);

export function isRpcMethodName(value: unknown): value is RpcMethodName {
  return typeof value === 'string' && (RPC_METHOD_NAMES as readonly string[]).includes(value);
}

export const RPC_EVENTS = {
  sessionMessage: 'sessions.message',
  sessionDelta: 'sessions.delta',
  sessionUpdated: 'sessions.updated',
  sessionDeleted: 'sessions.deleted',
  sessionStatus: 'sessions.status',
  terminalOutput: 'terminal.output',
  terminalExit: 'terminal.exit',
  notificationCreated: 'notifications.created',
  voiceState: 'voice.state',
  workflowRunUpdated: 'workflows.runUpdated',
  canvasChanged: 'canvases.changed',
} as const;

export type RpcEventName = (typeof RPC_EVENTS)[keyof typeof RPC_EVENTS];
