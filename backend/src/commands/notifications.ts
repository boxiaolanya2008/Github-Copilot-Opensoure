import type { DatabaseSync } from 'node:sqlite';
import {
  NOTIFICATION_COMMANDS,
  NOTIFICATION_EVENTS,
  NOTIFICATION_SOURCE_GITHUB,
  type NotificationCategory,
  type NotificationDismissResult,
  type NotificationListResult,
  type NotificationMarkReadResult,
  type NotificationRecord,
  type NotificationSubjectKind,
  type ToastTone,
} from '../../../shared/src/domain/notifications';
import {
  GITHUB_SIGN_IN_REQUIRED_MESSAGE,
  GithubApiError,
  buildWebUrl,
  normalizeGithubHost,
} from '../../../shared/src/domain/github';
import { readKv, writeKv } from '../db';
import { getGithubClient, type GithubClient } from '../github/client';
import type { CommandRegistry } from '../registry';

export interface NotificationCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

interface GithubNotificationThread {
  id: string;
  unread?: boolean;
  reason?: string;
  updated_at?: string;
  last_read_at?: string | null;
  subject?: {
    title?: string;
    url?: string | null;
    latest_comment_url?: string | null;
    type?: string;
  };
  repository?: {
    full_name?: string;
    html_url?: string;
    name?: string;
    owner?: { login?: string };
  };
  url?: string;
}

interface LocalNotificationState {
  read: Record<string, string>;
  dismissed: Record<string, string>;
}

interface SnapshotOptions {
  includeDismissed: boolean;
  limit: number;
  unreadOnly: boolean;
}

const LOCAL_STATE_KV_KEY = 'notifications.localState';
const RECORD_ID_PREFIX = 'github:';
const GITHUB_PAGE_SIZE = 50;
const MAX_GITHUB_PAGES = 10;
const DEFAULT_LIMIT = 50;

const SUBJECT_KIND_BY_TYPE: Record<string, NotificationSubjectKind> = {
  PullRequest: 'pull_request',
  Issue: 'issue',
  Discussion: 'discussion',
  Release: 'release',
  Commit: 'commit',
  CheckSuite: 'workflow',
  CheckRun: 'workflow',
  WorkflowRun: 'workflow',
  RepositoryVulnerabilityAlert: 'security',
  RepositoryDependabotAlertsThread: 'security',
  SecurityAdvisory: 'security',
  RepositoryInvitation: 'repository',
};

const ACTION_LABELS: Record<NotificationSubjectKind, string> = {
  pull_request: 'View pull request',
  issue: 'View issue',
  discussion: 'View discussion',
  release: 'View release',
  commit: 'View commit',
  workflow: 'View workflow run',
  security: 'View security alert',
  repository: 'View repository',
  other: 'View on GitHub',
};

const REASON_LABELS: Record<string, string> = {
  approval_requested: 'Approval requested',
  assign: 'Assigned to you',
  author: 'You authored this',
  ci_activity: 'CI activity',
  comment: 'New comment',
  invited: 'Invitation',
  manual: 'Subscribed',
  mention: 'You were mentioned',
  review_requested: 'Review requested',
  security_alert: 'Security alert',
  security_advisory: 'Security advisory',
  state_change: 'State changed',
  subscribed: 'Watching',
  team_mention: 'Team mentioned',
};

const URGENT_REASONS = new Set([
  'approval_requested',
  'assign',
  'mention',
  'review_requested',
  'security_alert',
  'team_mention',
]);

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNotFoundError(error: unknown): boolean {
  return error instanceof GithubApiError && (error.code === 'github_not_found' || error.status === 404);
}

function readLocalState(db: DatabaseSync): LocalNotificationState {
  const raw = readKv<unknown>(db, LOCAL_STATE_KV_KEY, null);
  const state: LocalNotificationState = { read: {}, dismissed: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
  const record = raw as Record<string, unknown>;
  for (const key of ['read', 'dismissed'] as const) {
    const source = record[key];
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const [threadId, timestamp] of Object.entries(source as Record<string, unknown>)) {
      if (typeof timestamp === 'string' && timestamp.length > 0) state[key][threadId] = timestamp;
    }
  }
  return state;
}

function writeLocalState(db: DatabaseSync, state: LocalNotificationState): void {
  writeKv(db, LOCAL_STATE_KV_KEY, state);
}

function recordIdFor(threadId: string): string {
  return `${RECORD_ID_PREFIX}${threadId}`;
}

function threadIdFromRecordId(id: string): string | null {
  if (id.startsWith(RECORD_ID_PREFIX)) {
    const rest = id.slice(RECORD_ID_PREFIX.length).trim();
    return rest.length > 0 ? rest : null;
  }
  return /^\d+$/.test(id) ? id : null;
}

function isThreadRead(thread: GithubNotificationThread, state: LocalNotificationState): boolean {
  return thread.unread === false || Boolean(state.read[thread.id]);
}

function resolveSubjectKind(subjectType: string | undefined): NotificationSubjectKind {
  if (!subjectType) return 'other';
  return SUBJECT_KIND_BY_TYPE[subjectType] ?? 'other';
}

function resolveCategory(kind: NotificationSubjectKind, reason: string | undefined): NotificationCategory {
  if (kind === 'pull_request') return 'pull_request';
  if (kind === 'issue') return 'issue';
  if (kind === 'workflow') return 'workflow';
  if (kind === 'release') return 'update';
  if (kind === 'discussion') return 'mention';
  if (reason === 'mention' || reason === 'team_mention') return 'mention';
  return 'system';
}

function resolveTone(thread: GithubNotificationThread, read: boolean): ToastTone {
  if (thread.reason === 'security_alert' || thread.reason === 'security_advisory') return 'error';
  if (!read && thread.reason && URGENT_REASONS.has(thread.reason)) return 'attention';
  return 'default';
}

function resolveWebUrl(host: string, thread: GithubNotificationThread): string | undefined {
  const repository = thread.repository;
  const fullName = typeof repository?.full_name === 'string' && repository.full_name.length > 0 ? repository.full_name : undefined;
  const repoUrl =
    typeof repository?.html_url === 'string' && repository.html_url.length > 0
      ? repository.html_url
      : fullName
        ? buildWebUrl(`/${fullName}`, host)
        : undefined;
  const subjectUrl = typeof thread.subject?.url === 'string' ? thread.subject.url : '';
  if (!subjectUrl || !fullName) return repoUrl;
  const patterns: Array<[RegExp, (match: RegExpExecArray) => string]> = [
    [/\/repos\/[^/]+\/[^/]+\/pulls\/(\d+)/, (match) => buildWebUrl(`/${fullName}/pull/${match[1]}`, host)],
    [/\/repos\/[^/]+\/[^/]+\/issues\/(\d+)/, (match) => buildWebUrl(`/${fullName}/issues/${match[1]}`, host)],
    [/\/repos\/[^/]+\/[^/]+\/discussions\/(\d+)/, (match) => buildWebUrl(`/${fullName}/discussions/${match[1]}`, host)],
    [/\/repos\/[^/]+\/[^/]+\/commits\/([^/?#]+)/, (match) => buildWebUrl(`/${fullName}/commit/${match[1]}`, host)],
    [/\/repos\/[^/]+\/[^/]+\/actions\/runs\/(\d+)/, (match) => buildWebUrl(`/${fullName}/actions/runs/${match[1]}`, host)],
  ];
  for (const [pattern, build] of patterns) {
    const matched = pattern.exec(subjectUrl);
    if (matched) return build(matched);
  }
  return repoUrl;
}

function describeThread(thread: GithubNotificationThread, repository: string | undefined): string | undefined {
  const parts: string[] = [];
  if (thread.reason) parts.push(REASON_LABELS[thread.reason] ?? thread.reason.replace(/_/g, ' '));
  if (repository) parts.push(repository);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function mapThread(thread: GithubNotificationThread, state: LocalNotificationState, host: string): NotificationRecord {
  const read = isThreadRead(thread, state);
  const repository =
    typeof thread.repository?.full_name === 'string' && thread.repository.full_name.length > 0
      ? thread.repository.full_name
      : undefined;
  const subjectKind = resolveSubjectKind(thread.subject?.type);
  const createdAt = typeof thread.updated_at === 'string' && thread.updated_at.length > 0 ? thread.updated_at : new Date().toISOString();
  const actionTarget = resolveWebUrl(host, thread);
  const title = typeof thread.subject?.title === 'string' && thread.subject.title.trim().length > 0 ? thread.subject.title.trim() : 'GitHub notification';
  return {
    id: recordIdFor(thread.id),
    threadId: thread.id,
    title,
    description: describeThread(thread, repository),
    type: resolveTone(thread, read),
    category: resolveCategory(subjectKind, thread.reason),
    source: NOTIFICATION_SOURCE_GITHUB,
    repository,
    reason: thread.reason,
    subjectKind,
    actionLabel: actionTarget ? ACTION_LABELS[subjectKind] : undefined,
    actionTarget,
    read,
    dismissed: Boolean(state.dismissed[thread.id]),
    createdAt,
    updatedAt: createdAt,
    readAt: state.read[thread.id],
  };
}

function buildSnapshot(
  threads: GithubNotificationThread[],
  state: LocalNotificationState,
  host: string,
  options: SnapshotOptions,
): { notifications: NotificationRecord[]; unreadCount: number } {
  const records = threads.map((thread) => mapThread(thread, state, host));
  const visible = records.filter((record) => {
    if (!options.includeDismissed && record.dismissed) return false;
    if (options.unreadOnly && record.read) return false;
    return true;
  });
  visible.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const unreadCount = records.filter((record) => !record.read && !record.dismissed).length;
  return { notifications: visible.slice(0, options.limit), unreadCount };
}

async function fetchThreads(client: GithubClient, unreadOnly: boolean, maxPages = 1): Promise<GithubNotificationThread[]> {
  const threads: GithubNotificationThread[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const response = await client.request<GithubNotificationThread[]>({
      path: '/notifications',
      query: { all: unreadOnly ? false : true, per_page: GITHUB_PAGE_SIZE, page },
      cache: false,
      etag: false,
    });
    const batch = Array.isArray(response.data) ? response.data : [];
    for (const thread of batch) {
      if (thread && typeof thread.id === 'string' && thread.id.length > 0) threads.push(thread);
    }
    if (batch.length < GITHUB_PAGE_SIZE) break;
  }
  return threads;
}

function optionalLimit(params: Record<string, unknown>): number {
  const value = params.limit;
  if (value === undefined || value === null) return DEFAULT_LIMIT;
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw commandError('limit must be a positive integer', 'invalid_params');
  }
  return Math.min(value, 500);
}

export function registerCommands(registry: CommandRegistry, deps: NotificationCommandDeps): void {
  const { db, broadcast } = deps;

  registry.register(NOTIFICATION_COMMANDS.list, async (params): Promise<NotificationListResult> => {
    const includeDismissed = params.includeDismissed === true;
    const unreadOnly = params.unreadOnly === true;
    const limit = optionalLimit(params);
    const client = getGithubClient({ db });
    const account = client.getActiveAccount();
    if (!account?.token) {
      return { notifications: [], unreadCount: 0, signedIn: false };
    }
    try {
      const maxPages = Math.max(1, Math.min(MAX_GITHUB_PAGES, Math.ceil(limit / GITHUB_PAGE_SIZE)));
      const threads = await fetchThreads(client, unreadOnly, maxPages);
      const state = readLocalState(db);
      const snapshot = buildSnapshot(threads, state, normalizeGithubHost(account.host), {
        includeDismissed,
        limit,
        unreadOnly,
      });
      return { ...snapshot, signedIn: true };
    } catch (error) {
      if (error instanceof GithubApiError && error.code === 'github_unauthorized') {
        return { notifications: [], unreadCount: 0, signedIn: false, error: GITHUB_SIGN_IN_REQUIRED_MESSAGE };
      }
      return { notifications: [], unreadCount: 0, signedIn: true, error: errorMessage(error) };
    }
  });

  async function markRead(params: Record<string, unknown>): Promise<NotificationMarkReadResult> {
    const all = params.all === true;
    const requestedIds = Array.isArray(params.ids)
      ? params.ids.filter((id): id is string => typeof id === 'string')
      : [];
    if (!all && requestedIds.length === 0) {
      throw commandError('ids or all is required', 'invalid_params');
    }
    const client = getGithubClient({ db });
    const account = client.getActiveAccount();
    if (!account?.token) {
      throw commandError(GITHUB_SIGN_IN_REQUIRED_MESSAGE, 'github_unauthorized');
    }
    const host = normalizeGithubHost(account.host);
    try {
      const now = new Date().toISOString();
      const state = readLocalState(db);
      const markedIds: string[] = [];
      if (all) {
        const before = await fetchThreads(client, false);
        for (const thread of before) {
          if (!isThreadRead(thread, state)) markedIds.push(recordIdFor(thread.id));
        }
        await client.request({
          method: 'PUT',
          path: '/notifications',
          body: { last_read_at: now },
          cache: false,
          etag: false,
        });
        for (const thread of before) state.read[thread.id] = state.read[thread.id] ?? now;
        writeLocalState(db, state);
        const after = await fetchThreads(client, false);
        const snapshot = buildSnapshot(after, state, host, { includeDismissed: false, limit: DEFAULT_LIMIT, unreadOnly: false });
        broadcast({ type: NOTIFICATION_EVENTS.markedRead, ids: markedIds, unreadCount: snapshot.unreadCount });
        return { markedIds, unreadCount: snapshot.unreadCount, signedIn: true };
      }
      const threads = await fetchThreads(client, false);
      const seen = new Set<string>();
      for (const id of requestedIds) {
        const threadId = threadIdFromRecordId(id);
        if (!threadId || seen.has(threadId)) continue;
        seen.add(threadId);
        const known = threads.find((thread) => thread.id === threadId);
        if (known && isThreadRead(known, state)) continue;
        try {
          await client.request({
            method: 'PATCH',
            path: `/notifications/threads/${encodeURIComponent(threadId)}`,
            cache: false,
            etag: false,
          });
        } catch (error) {
          if (!isNotFoundError(error)) throw error;
        }
        state.read[threadId] = now;
        markedIds.push(recordIdFor(threadId));
      }
      writeLocalState(db, state);
      const snapshot = buildSnapshot(threads, state, host, { includeDismissed: false, limit: DEFAULT_LIMIT, unreadOnly: false });
      broadcast({ type: NOTIFICATION_EVENTS.markedRead, ids: markedIds, unreadCount: snapshot.unreadCount });
      return { markedIds, unreadCount: snapshot.unreadCount, signedIn: true };
    } catch (error) {
      if (error instanceof GithubApiError && error.code === 'github_unauthorized') {
        return { markedIds: [], unreadCount: 0, signedIn: false, error: GITHUB_SIGN_IN_REQUIRED_MESSAGE };
      }
      return { markedIds: [], unreadCount: 0, signedIn: true, error: errorMessage(error) };
    }
  }

  registry.register(NOTIFICATION_COMMANDS.markRead, (params) => markRead(params));

  registry.register(NOTIFICATION_COMMANDS.markAllRead, (params) => markRead({ ...params, all: true }));

  registry.register(NOTIFICATION_COMMANDS.dismiss, async (params): Promise<NotificationDismissResult> => {
    const id = params.id;
    if (typeof id !== 'string' || id.length === 0) throw commandError('id must be a non-empty string', 'invalid_params');
    const threadId = threadIdFromRecordId(id);
    if (!threadId) throw commandError('id must be a GitHub notification id', 'invalid_params');
    const client = getGithubClient({ db });
    const account = client.getActiveAccount();
    if (!account?.token) {
      throw commandError(GITHUB_SIGN_IN_REQUIRED_MESSAGE, 'github_unauthorized');
    }
    const host = normalizeGithubHost(account.host);
    try {
      const now = new Date().toISOString();
      try {
        await client.request({
          method: 'PATCH',
          path: `/notifications/threads/${encodeURIComponent(threadId)}`,
          cache: false,
          etag: false,
        });
      } catch (error) {
        if (!isNotFoundError(error)) throw error;
      }
      const state = readLocalState(db);
      state.read[threadId] = state.read[threadId] ?? now;
      state.dismissed[threadId] = now;
      writeLocalState(db, state);
      const threads = await fetchThreads(client, false);
      const snapshot = buildSnapshot(threads, state, host, { includeDismissed: false, limit: DEFAULT_LIMIT, unreadOnly: false });
      const dismissedId = recordIdFor(threadId);
      broadcast({ type: NOTIFICATION_EVENTS.dismissed, id: dismissedId, unreadCount: snapshot.unreadCount });
      return { dismissedId, unreadCount: snapshot.unreadCount, signedIn: true };
    } catch (error) {
      if (error instanceof GithubApiError && error.code === 'github_unauthorized') {
        return { dismissedId: id, unreadCount: 0, signedIn: false, error: GITHUB_SIGN_IN_REQUIRED_MESSAGE };
      }
      return { dismissedId: id, unreadCount: 0, signedIn: true, error: errorMessage(error) };
    }
  });
}
