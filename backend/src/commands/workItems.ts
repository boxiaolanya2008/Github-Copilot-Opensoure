import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import {
  DEFAULT_VIEWER_LOGIN,
  WORK_ITEM_COMMANDS,
  githubAvatarUrl,
  issueHtmlUrl,
  issueKey,
  matchesIssueFilter,
  parseIssueQuery,
  sortIssues,
  type CreateIssueResult,
  type InboxItem,
  type InboxListResult,
  type InboxRespondInput,
  type InboxRespondResult,
  type IssueComment,
  type IssueCommentResult,
  type IssueDetail,
  type IssueLabel,
  type IssueListResult,
  type IssueMutationResult,
  type IssueSummary,
  type MyWorkListResult,
  type RepoAssignee,
  type SavedWorkView,
} from '../../../shared/src/domain/workItems';
import {
  createInboxItemSeedRows,
  createIssueSeedRows,
  createWorkItemSeedRows,
} from '../../../shared/src/mock/backendRecords';

interface Dependencies {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

const ISSUES = 'issues';
const WORK_ITEMS = 'work_items';
const INBOX_ITEMS = 'inbox_items';

const LABEL_COLORS: Record<string, string> = {
  bug: 'd73a4a',
  enhancement: 'a2eeef',
  documentation: '0075ca',
  'good first issue': '7057ff',
  question: 'd876e3',
  triage: 'fbca04',
};

const KNOWN_USERS: RepoAssignee[] = [
  { login: 'octocat', name: 'The Octocat', avatarUrl: githubAvatarUrl('octocat') },
  { login: 'mona', name: 'Mona Lisa', avatarUrl: githubAvatarUrl('mona') },
  { login: 'maya-reed', name: 'Maya Reed', avatarUrl: githubAvatarUrl('maya-reed') },
  { login: 'devin-okafor', name: 'Devin Okafor', avatarUrl: githubAvatarUrl('devin-okafor') },
  { login: 'priya-patel', name: 'Priya Patel', avatarUrl: githubAvatarUrl('priya-patel') },
  { login: 'lena-wu', name: 'Lena Wu', avatarUrl: githubAvatarUrl('lena-wu') },
  { login: 'copilot-swe-agent[bot]', name: 'Copilot', avatarUrl: githubAvatarUrl('copilot-swe-agent'), isCopilot: true },
];

function listRecords<T>(db: DatabaseSync, collection: string): T[] {
  const rows = db.prepare('SELECT data FROM records WHERE collection = ? ORDER BY id').all(collection) as Array<{ data: string }>;
  const result: T[] = [];
  for (const row of rows) {
    try {
      result.push(JSON.parse(row.data) as T);
    } catch {
      continue;
    }
  }
  return result;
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

function putRecord(db: DatabaseSync, collection: string, id: string, data: unknown): void {
  db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  ).run(collection, id, JSON.stringify(data), new Date().toISOString());
}

function fail(message: string, code: string): never {
  const error = new Error(message) as Error & { code?: string };
  error.code = code;
  throw error;
}

function str(params: Record<string, unknown>, key: string): string {
  const value = params[key];
  return typeof value === 'string' ? value.trim() : '';
}

function num(params: Record<string, unknown>, key: string): number {
  const value = params[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return NaN;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim();
      if (entry && typeof entry === 'object' && 'name' in entry) {
        const name = (entry as { name?: unknown }).name;
        return typeof name === 'string' ? name.trim() : '';
      }
      return '';
    })
    .filter((entry) => entry.length > 0);
}

function nowIso(): string {
  return new Date().toISOString();
}

function label(name: string): IssueLabel {
  const key = name.toLowerCase();
  return { name, color: LABEL_COLORS[key] ?? 'ededed' };
}

function parseLabels(value: unknown): IssueLabel[] {
  if (!Array.isArray(value)) return [];
  const result: IssueLabel[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      const name = entry.trim();
      if (name) result.push(label(name));
      continue;
    }
    if (entry && typeof entry === 'object') {
      const name = typeof (entry as { name?: unknown }).name === 'string' ? ((entry as { name: string }).name).trim() : '';
      if (!name) continue;
      const rawColor = (entry as { color?: unknown }).color;
      const color = typeof rawColor === 'string' && rawColor ? rawColor.replace(/^#/, '') : LABEL_COLORS[name.toLowerCase()] ?? 'ededed';
      const description = (entry as { description?: unknown }).description;
      result.push({ name, color, ...(typeof description === 'string' ? { description } : {}) });
    }
  }
  return result;
}

function toSummary(issue: IssueDetail): IssueSummary {
  const { body: _body, comments: _comments, htmlUrl: _htmlUrl, ...summary } = issue;
  return summary;
}

interface StoredIssue {
  recordId: string;
  issue: IssueDetail;
}

interface LegacyComment {
  id?: string;
  issueId?: string;
  author?: string;
  authorLogin?: string;
  body?: string;
  createdAt?: string;
}

function resolveOwnerRepo(db: DatabaseSync, raw: Record<string, unknown>): { owner: string; repo: string } {
  if (typeof raw.owner === 'string' && raw.owner && typeof raw.repo === 'string' && raw.repo) return { owner: raw.owner, repo: raw.repo };
  if (typeof raw.repoFullName === 'string' && raw.repoFullName.includes('/')) {
    const [owner, repo] = raw.repoFullName.split('/');
    if (owner && repo) return { owner, repo };
  }
  const repositoryId = typeof raw.repositoryId === 'string' ? raw.repositoryId : '';
  if (repositoryId) {
    const repository = getRecord<{ owner?: string; name?: string; fullName?: string }>(db, 'repositories', repositoryId);
    if (repository?.owner && repository.name) return { owner: repository.owner, repo: repository.name };
    if (typeof repository?.fullName === 'string' && repository.fullName.includes('/')) {
      const [owner, repo] = repository.fullName.split('/');
      if (owner && repo) return { owner, repo };
    }
  }
  const idMatch = /^issue_(.+)_\d+$/.exec(String(raw.id ?? ''));
  if (idMatch?.[1]) return { owner: 'octocat', repo: idMatch[1] };
  return { owner: 'octocat', repo: 'repository' };
}

function normalizeStoredIssue(db: DatabaseSync, recordId: string, raw: Record<string, unknown>): IssueDetail {
  const { owner, repo } = resolveOwnerRepo(db, raw);
  const numberValue = typeof raw.number === 'number' ? raw.number : Number(raw.number);
  const number = Number.isFinite(numberValue) ? Math.trunc(numberValue) : 0;
  const state = raw.state === 'closed' ? 'closed' : 'open';
  const authorLogin =
    typeof raw.authorLogin === 'string' && raw.authorLogin
      ? raw.authorLogin
      : typeof raw.author === 'string' && raw.author
        ? raw.author
        : DEFAULT_VIEWER_LOGIN;
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : nowIso();
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt;
  let comments: IssueComment[];
  if (Array.isArray(raw.comments)) {
    comments = (raw.comments as IssueComment[]).map((comment, index) => ({
      id: String(comment.id ?? `comment-${recordId}-${index}`),
      authorLogin: String(comment.authorLogin ?? DEFAULT_VIEWER_LOGIN),
      authorAvatarUrl: comment.authorAvatarUrl ?? githubAvatarUrl(String(comment.authorLogin ?? DEFAULT_VIEWER_LOGIN)),
      body: String(comment.body ?? ''),
      createdAt: String(comment.createdAt ?? nowIso()),
      ...(comment.updatedAt ? { updatedAt: comment.updatedAt } : {}),
    }));
  } else {
    const legacyId = typeof raw.id === 'string' ? raw.id : recordId;
    comments = listRecords<LegacyComment>(db, 'issue_comments')
      .filter((comment) => comment.issueId === legacyId)
      .map((comment) => {
        const login = comment.authorLogin ?? comment.author ?? DEFAULT_VIEWER_LOGIN;
        return {
          id: String(comment.id ?? `comment-${legacyId}`),
          authorLogin: login,
          authorAvatarUrl: githubAvatarUrl(login),
          body: String(comment.body ?? ''),
          createdAt: String(comment.createdAt ?? nowIso()),
        };
      });
  }
  const commentCount = typeof raw.commentCount === 'number' && comments.length === 0 ? raw.commentCount : comments.length;
  const repoFullName = `${owner}/${repo}`;
  return {
    kind: 'issue',
    number,
    title: typeof raw.title === 'string' ? raw.title : '',
    state,
    stateReason: typeof raw.stateReason === 'string' ? raw.stateReason : state === 'closed' ? 'completed' : null,
    repoFullName,
    owner,
    repo,
    authorLogin,
    authorAvatarUrl: typeof raw.authorAvatarUrl === 'string' && raw.authorAvatarUrl ? raw.authorAvatarUrl : githubAvatarUrl(authorLogin),
    labels: parseLabels(raw.labels),
    assignees: stringList(raw.assignees),
    commentCount,
    createdAt,
    updatedAt,
    closedAt: typeof raw.closedAt === 'string' ? raw.closedAt : state === 'closed' ? updatedAt : null,
    unread: raw.unread === true,
    body: typeof raw.body === 'string' ? raw.body : '',
    htmlUrl: typeof raw.htmlUrl === 'string' && raw.htmlUrl ? raw.htmlUrl : issueHtmlUrl(owner, repo, number),
    comments,
  };
}

function readAllIssues(db: DatabaseSync): StoredIssue[] {
  const rows = db.prepare('SELECT id, data FROM records WHERE collection = ? ORDER BY id').all(ISSUES) as Array<{ id: string; data: string }>;
  const stored: StoredIssue[] = [];
  for (const row of rows) {
    try {
      const raw = JSON.parse(row.data) as Record<string, unknown>;
      stored.push({ recordId: row.id, issue: normalizeStoredIssue(db, row.id, raw) });
    } catch {
      continue;
    }
  }
  return stored;
}

function ensureSeeds(db: DatabaseSync): void {
  const issueCount = db.prepare('SELECT COUNT(*) AS count FROM records WHERE collection = ?').get(ISSUES) as { count: number } | undefined;
  if (!issueCount || issueCount.count === 0) {
    for (const row of createIssueSeedRows()) {
      putRecord(db, ISSUES, row.id, normalizeStoredIssue(db, row.id, row));
    }
  }
  const viewCount = db.prepare('SELECT COUNT(*) AS count FROM records WHERE collection = ?').get(WORK_ITEMS) as { count: number } | undefined;
  if (!viewCount || viewCount.count === 0) {
    for (const view of createWorkItemSeedRows()) putRecord(db, WORK_ITEMS, view.id, view);
  }
  const inboxCount = db.prepare('SELECT COUNT(*) AS count FROM records WHERE collection = ?').get(INBOX_ITEMS) as { count: number } | undefined;
  if (!inboxCount || inboxCount.count === 0) {
    for (const item of createInboxItemSeedRows()) putRecord(db, INBOX_ITEMS, item.id, item);
  }
}

function findIssue(db: DatabaseSync, owner: string, repo: string, number: number): StoredIssue {
  const wantedOwner = owner.toLowerCase();
  const wantedRepo = repo.toLowerCase();
  const stored = readAllIssues(db).find(
    (entry) =>
      entry.issue.number === number
      && entry.issue.owner.toLowerCase() === wantedOwner
      && entry.issue.repo.toLowerCase() === wantedRepo,
  );
  if (!stored) fail("Couldn't load this issue. Please try again.", 'not_found');
  return stored;
}

function resolveAccountLogin(login: string, accountId: string): string {
  if (login) return login;
  if (accountId === 'octocat') return DEFAULT_VIEWER_LOGIN;
  return DEFAULT_VIEWER_LOGIN;
}

export function registerCommands(registry: CommandRegistry, deps: Dependencies): void {
  const { db, broadcast } = deps;

  const listIssues = (params: Record<string, unknown>): IssueListResult => {
    ensureSeeds(db);
    const owner = str(params, 'owner');
    const repo = str(params, 'repo');
    const accountId = str(params, 'account_id');
    const query = str(params, 'query');
    const repos = stringList(params.repos);
    const includeClosed = params.include_closed === true || params.includeClosed === true;
    const viewer = resolveAccountLogin('', accountId);
    let issues = readAllIssues(db).map((entry) => entry.issue);
    if (owner && repo) {
      const fullName = `${owner}/${repo}`.toLowerCase();
      issues = issues.filter((issue) => issue.repoFullName.toLowerCase() === fullName);
    } else if (repos.length > 0) {
      const wanted = new Set(repos.map((entry) => entry.toLowerCase()));
      issues = issues.filter((issue) => wanted.has(issue.repoFullName.toLowerCase()));
    }
    const hasExplicitState = /(^|\s)(state|is):/i.test(query);
    const filter = parseIssueQuery(query || 'state:open', viewer);
    if (includeClosed && !hasExplicitState) filter.state = 'all';
    const filtered = sortIssues(
      issues.filter((issue) => matchesIssueFilter(issue, filter)),
      filter.sort,
      filter.order,
    );
    return { issues: filtered.map(toSummary), total: filtered.length, hasMore: false };
  };

  const getIssue = (params: Record<string, unknown>): IssueDetail => {
    ensureSeeds(db);
    const owner = str(params, 'owner');
    const repo = str(params, 'repo');
    const number = num(params, 'number');
    if (!owner || !repo || !Number.isSafeInteger(number) || number <= 0) fail('Invalid issue reference.', 'bad_request');
    return findIssue(db, owner, repo, number).issue;
  };

  const updateIssue = (stored: StoredIssue, mutate: (draft: IssueDetail) => void): StoredIssue => {
    const draft: IssueDetail = {
      ...stored.issue,
      comments: [...stored.issue.comments],
      labels: [...stored.issue.labels],
      assignees: [...stored.issue.assignees],
    };
    mutate(draft);
    draft.commentCount = draft.comments.length;
    draft.updatedAt = nowIso();
    putRecord(db, ISSUES, stored.recordId, draft);
    return { recordId: stored.recordId, issue: draft };
  };

  const createIssue = (params: Record<string, unknown>): CreateIssueResult => {
    ensureSeeds(db);
    const owner = str(params, 'owner');
    const repo = str(params, 'repo');
    const title = str(params, 'title');
    const body = typeof params.body === 'string' ? params.body : '';
    const accountId = str(params, 'account_id');
    if (!owner || !repo) fail('Select a repository', 'bad_request');
    if (!title) fail('Add a title', 'bad_request');
    const existing = readAllIssues(db)
      .map((entry) => entry.issue)
      .filter((issue) => issue.owner.toLowerCase() === owner.toLowerCase() && issue.repo.toLowerCase() === repo.toLowerCase());
    const nextNumber = existing.reduce((max, issue) => Math.max(max, issue.number), 0) + 1;
    const authorLogin = resolveAccountLogin('', accountId);
    const assignees = stringList(params.assignees);
    const labels = parseLabels(params.labels);
    const issue: IssueDetail = {
      kind: 'issue',
      number: nextNumber,
      title,
      state: 'open',
      stateReason: null,
      repoFullName: `${owner}/${repo}`,
      owner,
      repo,
      authorLogin,
      authorAvatarUrl: githubAvatarUrl(authorLogin),
      labels,
      assignees,
      commentCount: 0,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      closedAt: null,
      unread: false,
      body,
      htmlUrl: issueHtmlUrl(owner, repo, nextNumber),
      comments: [],
    };
    putRecord(db, ISSUES, issueKey(owner, repo, nextNumber), issue);
    broadcast({ type: 'issue_created', issue: { ...toSummary(issue), htmlUrl: issue.htmlUrl } });
    return { issue: { ...toSummary(issue), htmlUrl: issue.htmlUrl, body: issue.body } };
  };

  const requireIssueParams = (params: Record<string, unknown>): { owner: string; repo: string; number: number } => {
    const owner = str(params, 'owner');
    const repo = str(params, 'repo');
    const number = num(params, 'number');
    if (!owner || !repo || !Number.isSafeInteger(number) || number <= 0) fail('Invalid issue reference.', 'bad_request');
    return { owner, repo, number };
  };

  const updateIssueTitle = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    let stored = findIssue(db, owner, repo, number);
    const title = str(params, 'title');
    if (!title) fail('Add a title', 'bad_request');
    if (typeof params.expected_title === 'string' && params.expected_title !== stored.issue.title) {
      fail('This title changed after you started editing. Refresh it before re-applying your edit.', 'conflict');
    }
    stored = updateIssue(stored, (draft) => {
      draft.title = title;
    });
    broadcast({ type: 'issue_updated', issue: toSummary(stored.issue) });
    return { issue: stored.issue };
  };

  const updateIssueBody = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    let stored = findIssue(db, owner, repo, number);
    const body = typeof params.body === 'string' ? params.body : '';
    if (typeof params.expected_body === 'string' && params.expected_body !== stored.issue.body) {
      fail('This issue changed after you started editing. Refresh it before re-applying your edit.', 'conflict');
    }
    stored = updateIssue(stored, (draft) => {
      draft.body = body;
    });
    broadcast({ type: 'issue_updated', issue: toSummary(stored.issue) });
    return { issue: stored.issue };
  };

  const setIssueLabels = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    const stored = findIssue(db, owner, repo, number);
    const labels = parseLabels(params.labels);
    const updated = updateIssue(stored, (draft) => {
      draft.labels = labels;
    });
    broadcast({ type: 'issue_updated', issue: toSummary(updated.issue) });
    return { issue: updated.issue };
  };

  const setIssueAssignees = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    const stored = findIssue(db, owner, repo, number);
    const assignees = stringList(params.assignees);
    const updated = updateIssue(stored, (draft) => {
      draft.assignees = assignees;
    });
    broadcast({ type: 'issue_updated', issue: toSummary(updated.issue) });
    return { issue: updated.issue };
  };

  const closeIssue = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    const stored = findIssue(db, owner, repo, number);
    const stateReason = str(params, 'state_reason') || 'completed';
    const updated = updateIssue(stored, (draft) => {
      draft.state = 'closed';
      draft.stateReason = stateReason;
      draft.closedAt = nowIso();
    });
    broadcast({ type: 'issue_closed', issue: toSummary(updated.issue) });
    return { issue: updated.issue };
  };

  const reopenIssue = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    const stored = findIssue(db, owner, repo, number);
    const updated = updateIssue(stored, (draft) => {
      draft.state = 'open';
      draft.stateReason = null;
      draft.closedAt = null;
    });
    broadcast({ type: 'issue_reopened', issue: toSummary(updated.issue) });
    return { issue: updated.issue };
  };

  const createIssueComment = (params: Record<string, unknown>): IssueCommentResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    const stored = findIssue(db, owner, repo, number);
    const body = typeof params.body === 'string' ? params.body.trim() : '';
    if (!body) fail('Add a comment', 'bad_request');
    const comment: IssueComment = {
      id: `comment-${randomUUID()}`,
      authorLogin: resolveAccountLogin('', str(params, 'account_id')),
      authorAvatarUrl: githubAvatarUrl(DEFAULT_VIEWER_LOGIN),
      body,
      createdAt: nowIso(),
    };
    const updated = updateIssue(stored, (draft) => {
      draft.comments = [...draft.comments, comment];
    });
    broadcast({ type: 'issue_comment_created', owner, repo, number, comment });
    return { comment, issue: updated.issue };
  };

  const deleteIssueComment = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    const stored = findIssue(db, owner, repo, number);
    const commentId = str(params, 'comment_id');
    const updated = updateIssue(stored, (draft) => {
      draft.comments = draft.comments.filter((comment) => comment.id !== commentId);
    });
    return { issue: updated.issue };
  };

  const getRepoAssignees = (params: Record<string, unknown>): RepoAssignee[] => {
    ensureSeeds(db);
    const query = str(params, 'query').replace(/^@/, '').toLowerCase();
    if (!query) return KNOWN_USERS;
    return KNOWN_USERS.filter((user) => user.login.toLowerCase().includes(query) || (user.name ?? '').toLowerCase().includes(query));
  };

  const myWorkList = (): MyWorkListResult => {
    ensureSeeds(db);
    const issues = readAllIssues(db).map((entry) => entry.issue);
    const views = listRecords<SavedWorkView>(db, WORK_ITEMS)
      .filter((view) => view.itemType === 'issue')
      .sort((left, right) => Number(Boolean(right.builtIn)) - Number(Boolean(left.builtIn)));
    const open = issues.filter((issue) => issue.state === 'open').length;
    const closed = issues.filter((issue) => issue.state === 'closed').length;
    const unread = issues.filter((issue) => issue.unread).length;
    const assigned = issues.filter(
      (issue) => issue.state === 'open' && issue.assignees.some((login) => login.toLowerCase() === DEFAULT_VIEWER_LOGIN),
    ).length;
    return { views, counts: { open, closed, unread, total: issues.length, assigned } };
  };

  const readInbox = (): InboxListResult => {
    ensureSeeds(db);
    const items = listRecords<InboxItem>(db, INBOX_ITEMS).sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
    return { items, unread: items.filter((item) => !item.read).length, total: items.length };
  };

  const respondInbox = (params: Record<string, unknown>): InboxRespondResult => {
    ensureSeeds(db);
    const id = str(params, 'id');
    const item = getRecord<InboxItem>(db, INBOX_ITEMS, id);
    if (!item) fail('The inbox item is no longer available.', 'not_found');
    if (item.resolved) fail('This item has already been resolved.', 'conflict');
    const kind = str(params, 'kind') as InboxRespondInput['kind'];
    let resolution: InboxItem['resolution'];
    if (item.kind === 'permission') {
      const approved = params.approved === true || str(params, 'choice') === 'Approve';
      resolution = { kind: 'permission', approved };
    } else if (kind === 'skip') {
      resolution = { kind: 'input_decline' };
    } else {
      const answer = kind === 'choice' ? str(params, 'choice') : typeof params.text === 'string' ? params.text.trim() : '';
      if (!answer) fail('Add an answer before sending.', 'bad_request');
      resolution = { kind: 'input', answer };
    }
    const updated: InboxItem = { ...item, read: true, resolved: true, resolution };
    putRecord(db, INBOX_ITEMS, id, updated);
    broadcast({ type: 'inbox_item_resolved', item: updated });
    return { item: updated };
  };

  const markInboxRead = (params: Record<string, unknown>): InboxListResult => {
    ensureSeeds(db);
    const id = str(params, 'id');
    const ids = stringList(params.ids);
    const all = readInbox().items;
    const targetIds = id ? [id] : ids.length > 0 ? ids : all.map((item) => item.id);
    const changed: InboxItem[] = [];
    for (const targetId of targetIds) {
      const item = getRecord<InboxItem>(db, INBOX_ITEMS, targetId);
      if (!item || item.read) continue;
      const updated = { ...item, read: true };
      putRecord(db, INBOX_ITEMS, targetId, updated);
      changed.push(updated);
    }
    if (changed.length > 0) broadcast({ type: 'inbox_updated', items: changed });
    return readInbox();
  };

  const updateIssueAlias = (params: Record<string, unknown>): IssueMutationResult => {
    ensureSeeds(db);
    const { owner, repo, number } = requireIssueParams(params);
    let current = findIssue(db, owner, repo, number);
    if (typeof params.title === 'string' && params.title.trim()) {
      current = updateIssue(current, (draft) => {
        draft.title = params.title as string;
      });
    }
    if (typeof params.body === 'string') {
      current = updateIssue(current, (draft) => {
        draft.body = params.body as string;
      });
    }
    if (Array.isArray(params.labels)) {
      current = updateIssue(current, (draft) => {
        draft.labels = parseLabels(params.labels);
      });
    }
    if (Array.isArray(params.assignees)) {
      current = updateIssue(current, (draft) => {
        draft.assignees = stringList(params.assignees);
      });
    }
    const state = str(params, 'state');
    if (state === 'closed') {
      current = updateIssue(current, (draft) => {
        draft.state = 'closed';
        draft.stateReason = str(params, 'state_reason') || 'completed';
        draft.closedAt = nowIso();
      });
    } else if (state === 'open') {
      current = updateIssue(current, (draft) => {
        draft.state = 'open';
        draft.stateReason = null;
        draft.closedAt = null;
      });
    }
    broadcast({ type: 'issue_updated', issue: toSummary(current.issue) });
    return { issue: current.issue };
  };

  const wrap =
    <T>(handler: (params: Record<string, unknown>) => T) =>
    (params: Record<string, unknown>) =>
      handler(params);

  const register = (type: string, handler: (params: Record<string, unknown>) => unknown): void => {
    if (!registry.has(type)) registry.register(type, wrap(handler));
  };

  register(WORK_ITEM_COMMANDS.listInboxIssues, listIssues);
  register(WORK_ITEM_COMMANDS.getIssue, getIssue);
  register(WORK_ITEM_COMMANDS.createIssue, createIssue);
  register(WORK_ITEM_COMMANDS.updateIssueTitle, updateIssueTitle);
  register(WORK_ITEM_COMMANDS.updateIssueBody, updateIssueBody);
  register(WORK_ITEM_COMMANDS.setIssueLabels, setIssueLabels);
  register(WORK_ITEM_COMMANDS.setIssueAssignees, setIssueAssignees);
  register(WORK_ITEM_COMMANDS.closeIssue, closeIssue);
  register(WORK_ITEM_COMMANDS.reopenIssue, reopenIssue);
  register(WORK_ITEM_COMMANDS.createIssueComment, createIssueComment);
  register(WORK_ITEM_COMMANDS.deleteIssueComment, deleteIssueComment);
  register(WORK_ITEM_COMMANDS.getRepoAssignees, getRepoAssignees);
  register(WORK_ITEM_COMMANDS.myWorkList, myWorkList);
  register(WORK_ITEM_COMMANDS.inboxList, readInbox);
  register(WORK_ITEM_COMMANDS.inboxRespond, respondInbox);
  register(WORK_ITEM_COMMANDS.inboxMarkRead, markInboxRead);
  register(WORK_ITEM_COMMANDS.issuesList, listIssues);
  register(WORK_ITEM_COMMANDS.issuesGet, getIssue);
  register(WORK_ITEM_COMMANDS.issuesCreate, createIssue);
  register(WORK_ITEM_COMMANDS.issuesUpdate, updateIssueAlias);
  register(WORK_ITEM_COMMANDS.issuesClose, closeIssue);
}
