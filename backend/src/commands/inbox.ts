import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import { getActiveAccount, getGithubClient, type GithubAccountRecord } from '../github/client';
import {
  GithubApiError,
  GITHUB_SIGN_IN_REQUIRED_MESSAGE,
  normalizeGithubHost,
  type GithubQuery,
} from '../../../shared/src/domain/github';
import {
  INBOX_COMMANDS,
  INBOX_EVENTS,
  INBOX_LEGACY_COMMANDS,
  MY_WORK_GROUPS,
  emptyMyWorkCounts,
  emptyMyWorkGroups,
  inboxReasonLabel,
  workItemKindLabel,
  type InboxListResult,
  type InboxMarkAllReadResult,
  type InboxMarkReadResult,
  type InboxNotification,
  type InboxReplyComment,
  type InboxRespondResult,
  type MyWorkCounts,
  type MyWorkGroup,
  type MyWorkGroupSummary,
  type MyWorkItem,
  type MyWorkListResult,
  type WorkItemKind,
  type WorkItemLabel,
  type WorkItemState,
} from '../../../shared/src/domain/inbox';

export interface InboxCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

type RawRecord = Record<string, unknown>;

const DEFAULT_PER_PAGE = 50;

function asRecord(value: unknown): RawRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as RawRecord) : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return NaN;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function errorMessage(error: unknown): string {
  if (error instanceof GithubApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'GitHub request failed.';
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof GithubApiError && (error.code === 'github_unauthorized' || error.status === 401);
}

function rethrowGithub(error: unknown): never {
  if (error instanceof GithubApiError) throw commandError(error.message, error.code);
  if (error instanceof Error) throw commandError(error.message, 'github_error');
  throw commandError(String(error), 'github_error');
}

function clampPerPage(value: unknown): number {
  const parsed = asNumber(value);
  if (!Number.isFinite(parsed)) return DEFAULT_PER_PAGE;
  return Math.max(1, Math.min(DEFAULT_PER_PAGE, Math.trunc(parsed)));
}

function extractRepo(raw: RawRecord): string {
  const htmlUrl = asString(raw.html_url);
  const htmlMatch = htmlUrl ? /^https?:\/\/[^/]+\/([^/]+)\/([^/]+)\/(?:issues|pull)\/\d+/.exec(htmlUrl) : null;
  if (htmlMatch) return `${htmlMatch[1]}/${htmlMatch[2]}`;
  const repositoryUrl = asString(raw.repository_url);
  const repoMatch = repositoryUrl ? /\/repos\/([^/]+)\/([^/]+?)\/?$/.exec(repositoryUrl) : null;
  if (repoMatch) return `${repoMatch[1]}/${repoMatch[2]}`;
  const repository = asRecord(raw.repository);
  const fullName = asString(repository?.full_name);
  if (fullName?.includes('/')) return fullName;
  return '';
}

function normalizeLabels(value: unknown): WorkItemLabel[] {
  if (!Array.isArray(value)) return [];
  const labels: WorkItemLabel[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && entry.trim()) {
      labels.push({ name: entry.trim(), color: 'ededed' });
      continue;
    }
    const record = asRecord(entry);
    const name = asString(record?.name);
    if (!name) continue;
    const color = (asString(record?.color) ?? 'ededed').replace(/^#/, '');
    labels.push({ name, color });
  }
  return labels;
}

function normalizeAssignees(raw: RawRecord): string[] {
  const assignees = new Set<string>();
  if (Array.isArray(raw.assignees)) {
    for (const entry of raw.assignees) {
      if (typeof entry === 'string' && entry.trim()) assignees.add(entry.trim());
      else {
        const login = asString(asRecord(entry)?.login);
        if (login) assignees.add(login);
      }
    }
  }
  const single = asString(asRecord(raw.assignee)?.login);
  if (single) assignees.add(single);
  return [...assignees];
}

function normalizeIssueItem(raw: RawRecord, group: MyWorkGroup): MyWorkItem | null {
  const number = asNumber(raw.number);
  if (!Number.isSafeInteger(number) || number <= 0) return null;
  const repoFullName = extractRepo(raw);
  if (!repoFullName) return null;
  const isPull = Boolean(raw.pull_request) || Boolean(raw.pull_request_url);
  const kind: WorkItemKind = isPull ? 'pull_request' : 'issue';
  const prRecord = asRecord(raw.pull_request);
  const mergedAt = asString(prRecord?.merged_at) ?? asString(raw.merged_at);
  const draft = raw.draft === true;
  let state: WorkItemState;
  if (isPull && mergedAt) state = 'merged';
  else if (raw.state === 'closed') state = 'closed';
  else if (isPull && draft) state = 'draft';
  else state = 'open';
  const authorRecord = asRecord(raw.user);
  const authorLogin = asString(authorRecord?.login) ?? 'ghost';
  const authorAvatarUrl = asString(authorRecord?.avatar_url) ?? null;
  const createdAt = asString(raw.created_at) ?? new Date().toISOString();
  const updatedAt = asString(raw.updated_at) ?? createdAt;
  const htmlUrl = asString(raw.html_url) ?? `https://github.com/${repoFullName}/${isPull ? 'pull' : 'issues'}/${number}`;
  return {
    id: `${kind}:${repoFullName.toLowerCase()}#${number}`,
    kind,
    kindLabel: workItemKindLabel(kind),
    group,
    number,
    title: asString(raw.title) ?? `#${number}`,
    state,
    repoFullName,
    authorLogin,
    authorAvatarUrl,
    labels: normalizeLabels(raw.labels),
    assignees: normalizeAssignees(raw),
    commentCount: Number.isFinite(asNumber(raw.comments)) ? Math.max(0, Math.trunc(asNumber(raw.comments))) : 0,
    createdAt,
    updatedAt,
    htmlUrl,
    isDraft: isPull && draft && state === 'draft',
    unread: false,
    notificationId: null,
    reason: null,
    reasonLabel: null,
  };
}

function subjectKind(subjectType: string, apiSegment: string | null): WorkItemKind {
  switch (subjectType) {
    case 'Issue':
      return 'issue';
    case 'PullRequest':
      return 'pull_request';
    case 'Discussion':
      return 'discussion';
    case 'Release':
      return 'release';
    case 'Commit':
      return 'commit';
    case 'CheckSuite':
      return 'check_suite';
    default:
      if (apiSegment === 'issues') return 'issue';
      if (apiSegment === 'pulls') return 'pull_request';
      if (apiSegment === 'discussions') return 'discussion';
      return 'notification';
  }
}

function normalizeNotification(raw: RawRecord, host: string): InboxNotification | null {
  const id = asString(raw.id) ?? (typeof raw.id === 'number' ? String(raw.id) : '');
  if (!id) return null;
  const subject = asRecord(raw.subject) ?? {};
  const repository = asRecord(raw.repository) ?? {};
  const repoFullName = asString(repository.full_name) ?? '';
  const [owner = '', repo = ''] = repoFullName.includes('/') ? repoFullName.split('/') : ['', ''];
  const subjectType = asString(subject.type) ?? 'Unknown';
  const subjectUrl = asString(subject.url) ?? '';
  const subjectHtmlUrl = asString(subject.html_url);
  const match = /\/(issues|pulls|discussions)\/(\d+)(?:\/|$)/.exec(subjectUrl);
  const number = match ? Number(match[2]) : null;
  const kind = subjectKind(subjectType, match?.[1] ?? null);
  const repoHtml = asString(repository.html_url) ?? (repoFullName ? `https://${host}/${repoFullName}` : `https://${host}`);
  let htmlUrl = subjectHtmlUrl ?? repoHtml;
  if (!subjectHtmlUrl) {
    if (number !== null) {
      const segment = kind === 'pull_request' ? 'pull' : kind === 'discussion' ? 'discussions' : 'issues';
      htmlUrl = `${repoHtml}/${segment}/${number}`;
    } else if (subjectType === 'Release') {
      htmlUrl = `${repoHtml}/releases`;
    } else if (subjectType === 'Commit') {
      htmlUrl = `${repoHtml}/commits`;
    } else if (subjectType === 'CheckSuite') {
      htmlUrl = `${repoHtml}/actions`;
    }
  }
  const reason = (asString(raw.reason) ?? 'subscribed').toLowerCase();
  return {
    id,
    kind,
    kindLabel: workItemKindLabel(kind),
    title: asString(subject.title) ?? '(no title)',
    repoFullName,
    owner,
    repo,
    number,
    reason,
    reasonLabel: inboxReasonLabel(reason),
    unread: raw.unread !== false,
    updatedAt: asString(raw.updated_at) ?? new Date().toISOString(),
    htmlUrl,
    apiUrl: asString(raw.url) ?? '',
    subjectType,
  };
}

function notificationToWorkItem(item: InboxNotification): MyWorkItem {
  return {
    id: `notification:${item.id}`,
    kind: item.kind,
    kindLabel: item.kindLabel,
    group: 'notifications',
    number: item.number,
    title: item.title,
    state: 'open',
    repoFullName: item.repoFullName,
    authorLogin: '',
    authorAvatarUrl: null,
    labels: [],
    assignees: [],
    commentCount: 0,
    createdAt: item.updatedAt,
    updatedAt: item.updatedAt,
    htmlUrl: item.htmlUrl,
    isDraft: false,
    unread: item.unread,
    notificationId: item.id,
    reason: item.reason,
    reasonLabel: item.reasonLabel,
  };
}

function workItemMergeKey(item: MyWorkItem): string {
  if (item.number !== null && item.repoFullName) {
    const family = item.kind === 'pull_request' ? 'pr' : item.kind === 'issue' ? 'issue' : item.kind;
    return `${item.repoFullName.toLowerCase()}#${item.number}:${family}`;
  }
  return item.id;
}

function signedOutMyWork(): MyWorkListResult {
  return {
    signedIn: false,
    login: null,
    avatarUrl: null,
    items: [],
    counts: emptyMyWorkCounts(),
    groups: emptyMyWorkGroups(),
    errors: {},
    message: GITHUB_SIGN_IN_REQUIRED_MESSAGE,
    fetchedAt: new Date().toISOString(),
  };
}

function signedOutInbox(all: boolean): InboxListResult {
  return {
    signedIn: false,
    login: null,
    items: [],
    unread: 0,
    total: 0,
    all,
    message: GITHUB_SIGN_IN_REQUIRED_MESSAGE,
    fetchedAt: new Date().toISOString(),
  };
}

function parseOwnerRepo(value: string): { owner: string; repo: string } | null {
  const cleaned = value.trim().replace(/^https?:\/\/[^/]+\//, '').replace(/\/+$/, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  return { owner: parts[0], repo: parts[1] };
}

export function registerCommands(registry: CommandRegistry, deps: InboxCommandDeps): void {
  const { db, broadcast } = deps;

  const activeAccount = (): GithubAccountRecord | null => {
    const account = getActiveAccount(db);
    return account && account.token ? account : null;
  };

  const myworkList = async (params: Record<string, unknown>): Promise<MyWorkListResult> => {
    const account = activeAccount();
    if (!account) return signedOutMyWork();
    const client = getGithubClient({ db });
    const host = normalizeGithubHost(account.host);
    const perPage = clampPerPage(params.per_page ?? params.limit);
    const errors: Partial<Record<MyWorkGroup, string>> = {};

    const [assignedResult, reviewResult, authoredResult, notificationsResult] = await Promise.allSettled([
      client.request<unknown>({
        path: '/issues',
        query: { filter: 'assigned', state: 'open', sort: 'updated', per_page: perPage },
      }),
      client.request<unknown>({
        path: '/search/issues',
        query: { q: 'is:pr is:open review-requested:@me', sort: 'updated', order: 'desc', per_page: perPage },
      }),
      client.request<unknown>({
        path: '/search/issues',
        query: { q: 'is:pr is:open author:@me', sort: 'updated', order: 'desc', per_page: perPage },
      }),
      client.request<unknown>({
        path: '/notifications',
        query: { all: 'false', per_page: perPage },
      }),
    ]);

    const settled = [assignedResult, reviewResult, authoredResult, notificationsResult];
    if (settled.every((result) => result.status === 'rejected' && isUnauthorized(result.reason))) {
      return signedOutMyWork();
    }

    const items: MyWorkItem[] = [];
    const seen = new Map<string, MyWorkItem>();
    const addItem = (item: MyWorkItem | null) => {
      if (!item) return;
      const key = workItemMergeKey(item);
      const existing = seen.get(key);
      if (existing) {
        if (item.unread && !existing.unread) {
          existing.unread = true;
          existing.notificationId = existing.notificationId ?? item.notificationId;
          existing.reason = existing.reason ?? item.reason;
          existing.reasonLabel = existing.reasonLabel ?? item.reasonLabel;
        }
        return;
      }
      seen.set(key, item);
      items.push(item);
    };

    const collect = (
      group: MyWorkGroup,
      result: PromiseSettledResult<{ data: unknown }>,
      mapItem: (raw: RawRecord) => MyWorkItem | null,
    ) => {
      if (result.status === 'rejected') {
        if (!isUnauthorized(result.reason)) errors[group] = errorMessage(result.reason);
        return;
      }
      const data = result.value.data;
      const raws = Array.isArray(data) ? data : asRecord(data)?.items;
      if (!Array.isArray(raws)) return;
      for (const raw of raws) {
        const record = asRecord(raw);
        if (!record) continue;
        addItem(mapItem(record));
      }
    };

    collect('assigned', assignedResult, (raw) => (raw.pull_request ? null : normalizeIssueItem(raw, 'assigned')));
    collect('review_requested', reviewResult, (raw) => normalizeIssueItem(raw, 'review_requested'));
    collect('authored', authoredResult, (raw) => normalizeIssueItem(raw, 'authored'));
    collect('notifications', notificationsResult, (raw) => {
      const notification = normalizeNotification(raw, host);
      return notification ? notificationToWorkItem(notification) : null;
    });

    items.sort((left, right) => {
      const leftTime = Date.parse(left.updatedAt);
      const rightTime = Date.parse(right.updatedAt);
      const delta = (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
      return delta !== 0 ? delta : left.id.localeCompare(right.id);
    });

    const counts: MyWorkCounts = {
      total: items.length,
      unread: items.filter((item) => item.unread).length,
      assigned: items.filter((item) => item.group === 'assigned').length,
      reviewRequested: items.filter((item) => item.group === 'review_requested').length,
      authored: items.filter((item) => item.group === 'authored').length,
      notifications: items.filter((item) => item.group === 'notifications').length,
    };
    const groups: MyWorkGroupSummary[] = MY_WORK_GROUPS.map((group) => {
      const groupItems = items.filter((item) => item.group === group.id);
      return {
        group: group.id,
        label: group.label,
        count: groupItems.length,
        unread: groupItems.filter((item) => item.unread).length,
      };
    });

    return {
      signedIn: true,
      login: account.login,
      avatarUrl: account.avatarUrl ?? null,
      items,
      counts,
      groups,
      errors,
      message: null,
      fetchedAt: new Date().toISOString(),
    };
  };

  const inboxList = async (params: Record<string, unknown>): Promise<InboxListResult> => {
    const all = params.all === true || params.all === 'true';
    const account = activeAccount();
    if (!account) return signedOutInbox(all);
    const client = getGithubClient({ db });
    const host = normalizeGithubHost(account.host);
    const query: GithubQuery = { all: all ? 'true' : 'false', per_page: clampPerPage(params.per_page ?? params.limit) };
    if (params.participating === true || params.participating === 'true') query.participating = 'true';
    const since = asString(params.since);
    if (since) query.since = since;
    try {
      const response = await client.request<unknown>({ path: '/notifications', query });
      const raws = Array.isArray(response.data) ? response.data : [];
      const items: InboxNotification[] = [];
      for (const raw of raws) {
        const record = asRecord(raw);
        if (!record) continue;
        const item = normalizeNotification(record, host);
        if (item) items.push(item);
      }
      items.sort((left, right) => {
        const leftTime = Date.parse(left.updatedAt);
        const rightTime = Date.parse(right.updatedAt);
        const delta = (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
        return delta !== 0 ? delta : left.id.localeCompare(right.id);
      });
      return {
        signedIn: true,
        login: account.login,
        items,
        unread: items.filter((item) => item.unread).length,
        total: items.length,
        all,
        message: null,
        fetchedAt: new Date().toISOString(),
      };
    } catch (error) {
      if (isUnauthorized(error)) return signedOutInbox(all);
      rethrowGithub(error);
    }
  };

  const inboxMarkAllRead = async (params: Record<string, unknown>): Promise<InboxMarkAllReadResult> => {
    const account = activeAccount();
    if (!account) throw commandError(GITHUB_SIGN_IN_REQUIRED_MESSAGE, 'github_unauthorized');
    const lastReadAt = asString(params.last_read_at) ?? asString(params.lastReadAt) ?? new Date().toISOString();
    const client = getGithubClient({ db });
    try {
      await client.request({
        method: 'PUT',
        path: '/notifications',
        body: { last_read_at: lastReadAt },
        cache: false,
      });
    } catch (error) {
      rethrowGithub(error);
    }
    broadcast({ type: INBOX_EVENTS.updated, action: 'mark_all_read', lastReadAt });
    return { ok: true, lastReadAt };
  };

  const inboxMarkRead = async (params: Record<string, unknown>): Promise<InboxMarkReadResult> => {
    const id = asString(params.id) ?? asString(params.thread_id) ?? asString(params.threadId);
    if (!id) {
      await inboxMarkAllRead(params);
      return { ok: true, id: null };
    }
    const account = activeAccount();
    if (!account) throw commandError(GITHUB_SIGN_IN_REQUIRED_MESSAGE, 'github_unauthorized');
    const client = getGithubClient({ db });
    try {
      await client.request({
        method: 'PATCH',
        path: `/notifications/threads/${encodeURIComponent(id)}`,
        cache: false,
      });
    } catch (error) {
      rethrowGithub(error);
    }
    broadcast({ type: INBOX_EVENTS.updated, action: 'mark_read', id });
    return { ok: true, id };
  };

  const inboxRespond = async (params: Record<string, unknown>): Promise<InboxRespondResult> => {
    const account = activeAccount();
    if (!account) throw commandError(GITHUB_SIGN_IN_REQUIRED_MESSAGE, 'github_unauthorized');
    const rawBody =
      typeof params.body === 'string'
        ? params.body
        : typeof params.text === 'string'
          ? params.text
          : typeof params.comment === 'string'
            ? params.comment
            : '';
    const body = rawBody.trim();
    if (!body) throw commandError('Add a comment before replying.', 'bad_request');

    const rawId = asString(params.id) ?? '';
    const threadId = /^\d+$/.test(rawId) ? rawId : null;
    const repoSource = asString(params.repoFullName) ?? asString(params.repo) ?? asString(params.repo_full_name) ?? '';
    let repoRef = repoSource ? parseOwnerRepo(repoSource) : null;
    let number = asNumber(params.number ?? params.issueNumber ?? params.issue_number);
    if ((!repoRef || !Number.isSafeInteger(number) || number <= 0) && rawId.includes('#')) {
      const [repoPart, numberPart] = rawId.split('#');
      if (!repoRef && repoPart) repoRef = parseOwnerRepo(repoPart);
      const parsedNumber = Number(numberPart);
      if ((!Number.isSafeInteger(number) || number <= 0) && Number.isSafeInteger(parsedNumber) && parsedNumber > 0) number = parsedNumber;
    }
    if (!repoRef) throw commandError('Missing repository reference for this reply.', 'bad_request');
    if (!Number.isSafeInteger(number) || number <= 0) throw commandError('Missing issue or pull request number for this reply.', 'bad_request');

    const client = getGithubClient({ db });
    let commentData: unknown;
    try {
      const response = await client.request<unknown>({
        method: 'POST',
        path: `/repos/${encodeURIComponent(repoRef.owner)}/${encodeURIComponent(repoRef.repo)}/issues/${number}/comments`,
        body: { body },
        cache: false,
      });
      commentData = response.data;
    } catch (error) {
      rethrowGithub(error);
    }

    if (threadId) {
      try {
        await client.request({
          method: 'PATCH',
          path: `/notifications/threads/${encodeURIComponent(threadId)}`,
          cache: false,
        });
      } catch {
        // The reply is already posted; a failed read-state update should not discard it.
      }
    }

    const commentRecord = asRecord(commentData) ?? {};
    const user = asRecord(commentRecord.user);
    const comment: InboxReplyComment = {
      id: asString(commentRecord.id) ?? String(commentRecord.id ?? `${repoRef.owner}/${repoRef.repo}#${number}`),
      htmlUrl: asString(commentRecord.html_url) ?? null,
      body: typeof commentRecord.body === 'string' ? commentRecord.body : body,
      authorLogin: asString(user?.login) ?? account.login,
      authorAvatarUrl: asString(user?.avatar_url) ?? account.avatarUrl ?? null,
      createdAt: asString(commentRecord.created_at) ?? new Date().toISOString(),
    };

    broadcast({ type: INBOX_EVENTS.updated, action: 'respond', id: threadId, repoFullName: `${repoRef.owner}/${repoRef.repo}`, number });
    return { ok: true, itemId: threadId, comment };
  };

  const register = (type: string, handler: (params: Record<string, unknown>) => unknown): void => {
    if (registry.has(type)) return;
    registry.register(type, (params) => handler(params));
  };

  register(INBOX_COMMANDS.myWorkList, myworkList);
  register(INBOX_LEGACY_COMMANDS.myWorkList, myworkList);
  register(INBOX_COMMANDS.inboxList, inboxList);
  register(INBOX_COMMANDS.inboxMarkRead, inboxMarkRead);
  register(INBOX_COMMANDS.inboxMarkAllRead, inboxMarkAllRead);
  register(INBOX_COMMANDS.inboxRespond, inboxRespond);
}
