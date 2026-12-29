import type { DatabaseSync } from 'node:sqlite';
import {
  INBOX_KIND_ORDER,
  RpcError,
  WORK_ITEM_EVENTS,
  WORK_ITEM_KINDS,
  WORK_ITEM_PRIORITY_ORDER,
  WORK_ITEM_RPC,
  WORK_ITEM_STATUS_ORDER,
  type InboxItem,
  type InboxKind,
  type InboxListParams,
  type InboxListResult,
  type InboxMarkAllReadResult,
  type InboxMarkReadParams,
  type InboxMarkReadResult,
  type Issue,
  type IssueChangedEvent,
  type IssueComment,
  type IssueCommentParams,
  type IssueCreateParams,
  type IssueDetail,
  type IssueListParams,
  type IssueListResult,
  type IssueLocator,
  type IssuePatch,
  type IssueRepositoryFacet,
  type IssueState,
  type IssueUpdateParams,
  type MyWorkListResult,
  type MyWorkUpdateParams,
  type WorkItem,
  type WorkItemKind,
  type WorkItemPatch,
  type WorkItemPriority,
  type WorkItemStatus,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';
import { parseJson } from '../db';

export interface WorkItemsCommandDeps {
  db: DatabaseSync;
}

type SqlRow = Record<string, any>;

const ISSUE_COMMENT_SCHEMA = `CREATE TABLE IF NOT EXISTS issue_comments (id TEXT PRIMARY KEY, repo_id TEXT, issue_number INTEGER, author TEXT, body TEXT, created_at TEXT)`;

const ISSUE_SELECT = `SELECT i.*, (SELECT COUNT(*) FROM issue_comments c WHERE c.repo_id = i.repo_id AND c.issue_number = i.number) AS comment_count FROM issues i`;

const REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;

function normalizeRepo(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const value = entry.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

function normalizeIssueNumber(raw: unknown): number {
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RpcError('BAD_REQUEST', 'A positive issue number is required');
  }
  return value;
}

function mapIssue(row: SqlRow): Issue {
  return {
    id: String(row.id),
    repoId: String(row.repo_id),
    number: Number(row.number),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    author: String(row.author ?? ''),
    state: row.state === 'closed' ? 'closed' : 'open',
    labels: parseJson<string[]>(row.labels, []).filter((label) => typeof label === 'string'),
    assignees: parseJson<string[]>(row.assignees, []).filter((assignee) => typeof assignee === 'string'),
    commentCount: Number(row.comment_count ?? 0),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

function mapComment(row: SqlRow): IssueComment {
  return {
    id: String(row.id),
    repoId: String(row.repo_id),
    issueNumber: Number(row.issue_number),
    author: String(row.author ?? ''),
    body: String(row.body ?? ''),
    createdAt: String(row.created_at ?? ''),
  };
}

function mapWorkItem(row: SqlRow): WorkItem {
  return {
    id: String(row.id),
    kind: WORK_ITEM_KINDS.includes(row.kind) ? (row.kind as WorkItemKind) : 'issue',
    title: String(row.title ?? ''),
    subtitle: String(row.subtitle ?? ''),
    repoId: String(row.repo_id ?? ''),
    status: WORK_ITEM_STATUS_ORDER.includes(row.status) ? (row.status as WorkItemStatus) : 'todo',
    priority: WORK_ITEM_PRIORITY_ORDER.includes(row.priority) ? (row.priority as WorkItemPriority) : 'medium',
    dueAt: row.due_at ? String(row.due_at) : null,
    updatedAt: String(row.updated_at ?? ''),
  };
}

function mapInboxItem(row: SqlRow): InboxItem {
  return {
    id: String(row.id),
    kind: INBOX_KIND_ORDER.includes(row.kind) ? (row.kind as InboxKind) : 'mention',
    title: String(row.title ?? ''),
    source: String(row.source ?? ''),
    read: Number(row.read) === 1,
    createdAt: String(row.created_at ?? ''),
  };
}

function currentAuthor(db: DatabaseSync): string {
  const row = db.prepare('SELECT login FROM accounts ORDER BY is_default DESC, created_at ASC LIMIT 1').get() as SqlRow | undefined;
  return row?.login ? String(row.login) : 'octocat';
}

function findIssueRow(db: DatabaseSync, locator: IssueLocator): SqlRow {
  const number = normalizeIssueNumber(locator.number);
  const repo = normalizeRepo(locator.repo);
  const row = repo
    ? db.prepare(`${ISSUE_SELECT} WHERE i.number = ? AND lower(i.repo_id) = lower(?) ORDER BY i.updated_at DESC LIMIT 1`).get(number, repo)
    : db.prepare(`${ISSUE_SELECT} WHERE i.number = ? ORDER BY i.updated_at DESC LIMIT 1`).get(number);
  if (!row) {
    throw new RpcError('NOT_FOUND', repo ? `Issue #${number} was not found in ${repo}` : `Issue #${number} was not found`);
  }
  return row as SqlRow;
}

function findIssueRowById(db: DatabaseSync, id: string): SqlRow {
  const row = db.prepare(`${ISSUE_SELECT} WHERE i.id = ? LIMIT 1`).get(id);
  if (!row) throw new RpcError('NOT_FOUND', `Issue ${id} was not found`);
  return row as SqlRow;
}

function readIssueDetail(db: DatabaseSync, row: SqlRow): IssueDetail {
  const issue = mapIssue(row);
  const comments = db
    .prepare('SELECT * FROM issue_comments WHERE repo_id = ? AND issue_number = ? ORDER BY created_at ASC, id ASC')
    .all(issue.repoId, issue.number) as SqlRow[];
  return { issue, comments: comments.map(mapComment) };
}

function isValidIsoDate(raw: string): boolean {
  return !Number.isNaN(new Date(raw).getTime());
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as WorkItemsCommandDeps;
  db.exec(ISSUE_COMMENT_SCHEMA);
  seedWorkItems(db);

  const unreadCount = (): number => {
    const row = db.prepare('SELECT COUNT(*) AS n FROM inbox_items WHERE read = 0').get() as SqlRow;
    return Number(row?.n ?? 0);
  };

  registry.register<IssueListParams | undefined, IssueListResult>(WORK_ITEM_RPC.issuesList, (params) => {
    const query = params ?? {};
    const rows = db.prepare(`${ISSUE_SELECT} ORDER BY i.updated_at DESC, i.number DESC`).all() as SqlRow[];
    const all = rows.map(mapIssue);

    const facets = new Map<string, IssueRepositoryFacet>();
    const labels = new Set<string>();
    for (const issue of all) {
      const facet = facets.get(issue.repoId) ?? { id: issue.repoId, openCount: 0, totalCount: 0 };
      facet.totalCount += 1;
      if (issue.state === 'open') facet.openCount += 1;
      facets.set(issue.repoId, facet);
      for (const label of issue.labels) labels.add(label);
    }

    const state = query.state === 'open' || query.state === 'closed' ? query.state : 'all';
    const repo = normalizeRepo(query.repo);
    const label = typeof query.label === 'string' ? query.label.trim() : '';
    const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';

    const items = all.filter((issue) => {
      if (state !== 'all' && issue.state !== state) return false;
      if (repo && issue.repoId.toLowerCase() !== repo.toLowerCase()) return false;
      if (label && !issue.labels.includes(label)) return false;
      if (search) {
        const haystack = `${issue.title}\n${issue.body}\n${issue.repoId}\n#${issue.number}\n${issue.author}\n${issue.labels.join(' ')}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    return {
      items,
      repositories: [...facets.values()].sort((a, b) => a.id.localeCompare(b.id)),
      labels: [...labels].sort((a, b) => a.localeCompare(b)),
    };
  });

  registry.register<IssueLocator, IssueDetail>(WORK_ITEM_RPC.issuesGet, (params) => {
    if (!params || typeof params !== 'object') throw new RpcError('BAD_REQUEST', 'An issue locator is required');
    return readIssueDetail(db, findIssueRow(db, params));
  });

  registry.register<IssueCreateParams, Issue>((WORK_ITEM_RPC.issuesCreate), (params, ctx) => {
    const input = (params ?? {}) as IssueCreateParams;
    const repo = normalizeRepo(input.repo);
    if (!repo || !REPO_PATTERN.test(repo)) throw new RpcError('BAD_REQUEST', 'A repository in owner/name form is required');
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (!title) throw new RpcError('BAD_REQUEST', 'Issue title is required');
    const body = typeof input.body === 'string' ? input.body : '';
    const labels = normalizeList(input.labels);
    const assignees = normalizeList(input.assignees);

    const maxRow = db.prepare('SELECT COALESCE(MAX(number), 0) AS n FROM issues').get() as SqlRow;
    const number = Number(maxRow?.n ?? 0) + 1;
    const now = new Date().toISOString();
    const id = `issue-${repo.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-${number}`;

    db.prepare(
      'INSERT INTO issues (id, repo_id, number, title, body, author, state, labels, assignees, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(id, repo, number, title, body, currentAuthor(db), 'open', JSON.stringify(labels), JSON.stringify(assignees), now, now);

    ctx.broadcast(WORK_ITEM_EVENTS.issuesChanged, { repoId: repo, number } satisfies IssueChangedEvent);
    return mapIssue(findIssueRowById(db, id));
  });

  registry.register<IssueUpdateParams, Issue>(WORK_ITEM_RPC.issuesUpdate, (params, ctx) => {
    if (!params || typeof params !== 'object') throw new RpcError('BAD_REQUEST', 'An issue update is required');
    const row = findIssueRow(db, params);
    const current = mapIssue(row);
    const patch = (params.patch ?? {}) as IssuePatch;

    const title = patch.title !== undefined ? String(patch.title).trim() : current.title;
    if (!title) throw new RpcError('BAD_REQUEST', 'Issue title cannot be empty');
    const body = patch.body !== undefined ? String(patch.body) : current.body;
    let state: IssueState = current.state;
    if (patch.state !== undefined) {
      if (patch.state !== 'open' && patch.state !== 'closed') throw new RpcError('BAD_REQUEST', 'Issue state must be open or closed');
      state = patch.state;
    }
    const labels = patch.labels !== undefined ? normalizeList(patch.labels) : current.labels;
    const assignees = patch.assignees !== undefined ? normalizeList(patch.assignees) : current.assignees;

    db.prepare('UPDATE issues SET title = ?, body = ?, state = ?, labels = ?, assignees = ?, updated_at = ? WHERE id = ?').run(
      title,
      body,
      state,
      JSON.stringify(labels),
      JSON.stringify(assignees),
      new Date().toISOString(),
      current.id,
    );

    ctx.broadcast(WORK_ITEM_EVENTS.issuesChanged, { repoId: current.repoId, number: current.number } satisfies IssueChangedEvent);
    return mapIssue(findIssueRowById(db, current.id));
  });

  registry.register<IssueLocator, Issue>(WORK_ITEM_RPC.issuesClose, (params, ctx) => {
    if (!params || typeof params !== 'object') throw new RpcError('BAD_REQUEST', 'An issue locator is required');
    const current = mapIssue(findIssueRow(db, params));
    db.prepare('UPDATE issues SET state = ?, updated_at = ? WHERE id = ?').run('closed', new Date().toISOString(), current.id);
    ctx.broadcast(WORK_ITEM_EVENTS.issuesChanged, { repoId: current.repoId, number: current.number } satisfies IssueChangedEvent);
    return mapIssue(findIssueRowById(db, current.id));
  });

  registry.register<IssueCommentParams, IssueComment>(WORK_ITEM_RPC.issuesComment, (params, ctx) => {
    if (!params || typeof params !== 'object') throw new RpcError('BAD_REQUEST', 'A comment body is required');
    const body = typeof params.body === 'string' ? params.body.trim() : '';
    if (!body) throw new RpcError('BAD_REQUEST', 'Comment body is required');
    const issue = mapIssue(findIssueRow(db, params));
    const now = new Date().toISOString();
    const id = `comment-${issue.number}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    db.prepare('INSERT INTO issue_comments (id, repo_id, issue_number, author, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      issue.repoId,
      issue.number,
      currentAuthor(db),
      body,
      now,
    );
    db.prepare('UPDATE issues SET updated_at = ? WHERE id = ?').run(now, issue.id);
    ctx.broadcast(WORK_ITEM_EVENTS.issuesChanged, { repoId: issue.repoId, number: issue.number } satisfies IssueChangedEvent);
    return { id, repoId: issue.repoId, issueNumber: issue.number, author: currentAuthor(db), body, createdAt: now };
  });

  registry.register<void, MyWorkListResult>(WORK_ITEM_RPC.myWorkList, () => {
    const rows = db.prepare('SELECT * FROM work_items ORDER BY updated_at DESC, id ASC').all() as SqlRow[];
    return { items: rows.map(mapWorkItem) };
  });

  registry.register<MyWorkUpdateParams, WorkItem>(WORK_ITEM_RPC.myWorkUpdate, (params, ctx) => {
    if (!params || typeof params !== 'object' || typeof params.id !== 'string' || !params.id) {
      throw new RpcError('BAD_REQUEST', 'A work item id is required');
    }
    const row = db.prepare('SELECT * FROM work_items WHERE id = ? LIMIT 1').get(params.id) as SqlRow | undefined;
    if (!row) throw new RpcError('NOT_FOUND', `Work item ${params.id} was not found`);
    const current = mapWorkItem(row);
    const patch = (params.patch ?? {}) as WorkItemPatch;

    let kind: WorkItemKind = current.kind;
    if ((patch as { kind?: unknown }).kind !== undefined) {
      const requested = (patch as { kind?: unknown }).kind;
      if (!WORK_ITEM_KINDS.includes(requested as WorkItemKind)) throw new RpcError('BAD_REQUEST', 'Unknown work item kind');
      kind = requested as WorkItemKind;
    }

    let status: WorkItemStatus = current.status;
    if (patch.status !== undefined) {
      if (!WORK_ITEM_STATUS_ORDER.includes(patch.status)) throw new RpcError('BAD_REQUEST', 'Unknown work item status');
      status = patch.status;
    }

    let priority: WorkItemPriority = current.priority;
    if (patch.priority !== undefined) {
      if (!WORK_ITEM_PRIORITY_ORDER.includes(patch.priority)) throw new RpcError('BAD_REQUEST', 'Unknown work item priority');
      priority = patch.priority;
    }

    const title = patch.title !== undefined ? String(patch.title).trim() : current.title;
    if (!title) throw new RpcError('BAD_REQUEST', 'Work item title cannot be empty');
    const subtitle = patch.subtitle !== undefined ? String(patch.subtitle).trim() : current.subtitle;

    let dueAt = current.dueAt;
    if (patch.dueAt !== undefined) {
      if (patch.dueAt === null || patch.dueAt === '') {
        dueAt = null;
      } else if (isValidIsoDate(String(patch.dueAt))) {
        dueAt = String(patch.dueAt);
      } else {
        throw new RpcError('BAD_REQUEST', 'Due date must be a valid date');
      }
    }

    db.prepare('UPDATE work_items SET kind = ?, title = ?, subtitle = ?, status = ?, priority = ?, due_at = ?, updated_at = ? WHERE id = ?').run(
      kind,
      title,
      subtitle,
      status,
      priority,
      dueAt,
      new Date().toISOString(),
      current.id,
    );
    const updated = db.prepare('SELECT * FROM work_items WHERE id = ? LIMIT 1').get(current.id) as SqlRow;
    const item = mapWorkItem(updated);
    ctx.broadcast(WORK_ITEM_EVENTS.myWorkChanged, item);
    return item;
  });

  registry.register<InboxListParams | undefined, InboxListResult>(WORK_ITEM_RPC.inboxList, (params) => {
    const kind = params?.kind && params.kind !== 'all' ? params.kind : undefined;
    if (kind && !INBOX_KIND_ORDER.includes(kind)) throw new RpcError('BAD_REQUEST', `Unknown inbox kind: ${kind}`);
    const rows = kind
      ? (db.prepare('SELECT * FROM inbox_items WHERE kind = ? ORDER BY read ASC, created_at DESC').all(kind) as SqlRow[])
      : (db.prepare('SELECT * FROM inbox_items ORDER BY read ASC, created_at DESC').all() as SqlRow[]);
    return { items: rows.map(mapInboxItem), unreadCount: unreadCount() };
  });

  registry.register<InboxMarkReadParams, InboxMarkReadResult>(WORK_ITEM_RPC.inboxMarkRead, (params, ctx) => {
    if (!params || typeof params !== 'object' || typeof params.id !== 'string' || !params.id) {
      throw new RpcError('BAD_REQUEST', 'An inbox item id is required');
    }
    const row = db.prepare('SELECT * FROM inbox_items WHERE id = ? LIMIT 1').get(params.id) as SqlRow | undefined;
    if (!row) throw new RpcError('NOT_FOUND', `Inbox item ${params.id} was not found`);
    const read = params.read === false ? 0 : 1;
    db.prepare('UPDATE inbox_items SET read = ? WHERE id = ?').run(read, params.id);
    const updated = db.prepare('SELECT * FROM inbox_items WHERE id = ? LIMIT 1').get(params.id) as SqlRow;
    ctx.broadcast(WORK_ITEM_EVENTS.inboxChanged, { id: params.id, read: read === 1 });
    return { item: mapInboxItem(updated), unreadCount: unreadCount() };
  });

  registry.register<void, InboxMarkAllReadResult>(WORK_ITEM_RPC.inboxMarkAllRead, (_params, ctx) => {
    const result = db.prepare('UPDATE inbox_items SET read = 1 WHERE read = 0').run();
    const markedCount = Number((result as { changes?: number | bigint }).changes ?? 0);
    ctx.broadcast(WORK_ITEM_EVENTS.inboxChanged, { all: true });
    return { markedCount, unreadCount: unreadCount() };
  });
}

function seedWorkItems(db: DatabaseSync): void {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
  const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

  const issueCount = db.prepare('SELECT COUNT(*) AS n FROM issues').get() as SqlRow;
  if (Number(issueCount?.n ?? 0) === 0) {
    const insertIssue = db.prepare(
      'INSERT INTO issues (id, repo_id, number, title, body, author, state, labels, assignees, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const issues: Array<[string, number, string, string, string, IssueState, string[], string[], number, number]> = [
      [
        'octocat/hello-world',
        1,
        'Login button does not respond on Safari',
        'Clicking **Sign in** on macOS Safari does nothing. Chrome and Firefox work.\n\nSteps:\n1. Open the app in Safari\n2. Enter credentials\n3. Click Sign in',
        'monalisa',
        'open',
        ['bug', 'ui'],
        ['octocat'],
        52,
        5,
      ],
      [
        'octocat/hello-world',
        2,
        'Add dark mode support to the desktop shell',
        'The shell should follow the system theme and remember a manual override in settings.',
        'octocat',
        'open',
        ['enhancement'],
        ['monalisa'],
        120,
        30,
      ],
      [
        'octocat/hello-world',
        3,
        'Docs: quickstart sample fails on Node 24',
        'The quickstart calls a removed `url.parse` overload. Update the sample to use `new URL()`.',
        'hubot',
        'closed',
        ['documentation'],
        [],
        200,
        40,
      ],
      [
        'octocat/hello-world',
        4,
        'Crash when opening a workspace with a detached HEAD',
        'Opening a workspace whose git HEAD is detached throws while reading the current branch. It should fall back to the commit SHA.',
        'monalisa',
        'open',
        ['bug', 'priority:high'],
        ['octocat'],
        26,
        3,
      ],
      [
        'octocat/linguist',
        5,
        'Dart language detection misses .dart_gen files',
        'Generated Dart files are counted as plain text, which skews the repository language bar.',
        'hubot',
        'open',
        ['bug'],
        ['octocat'],
        18,
        2,
      ],
      [
        'octocat/linguist',
        6,
        'Add Kotlin notebook support',
        '`.ipynb` files using the Kotlin kernel should be detected as Kotlin notebooks.',
        'octocat',
        'open',
        ['enhancement'],
        [],
        90,
        12,
      ],
      [
        'octocat/copilot-chat',
        7,
        'Inbox does not remember last selected filter',
        'After reloading the inbox, the kind filter resets to All instead of restoring the last choice.',
        'monalisa',
        'open',
        ['bug', 'inbox'],
        ['octocat'],
        9,
        1,
      ],
      [
        'octocat/copilot-chat',
        8,
        'Expose issue templates in the New issue dialog',
        'When a repository has `.github/ISSUE_TEMPLATE`, prefill the dialog with the chosen template.',
        'octocat',
        'open',
        ['enhancement'],
        ['monalisa'],
        72,
        20,
      ],
      [
        'octocat/copilot-chat',
        9,
        'WebSocket reconnect loop after token expiry',
        'The transport keeps retrying with a stale token and never surfaces the unauthorized error.',
        'hubot',
        'closed',
        ['bug'],
        ['octocat'],
        140,
        48,
      ],
    ];

    for (const [repo, number, title, body, author, state, labels, assignees, createdHours, updatedHours] of issues) {
      insertIssue.run(
        `issue-${repo.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-${number}`,
        repo,
        number,
        title,
        body,
        author,
        state,
        JSON.stringify(labels),
        JSON.stringify(assignees),
        hoursAgo(createdHours),
        hoursAgo(updatedHours),
      );
    }

    const insertComment = db.prepare(
      'INSERT INTO issue_comments (id, repo_id, issue_number, author, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const comments: Array<[string, number, string, string, number]> = [
      ['octocat/hello-world', 1, 'octocat', 'I can reproduce this on Safari 17. The click handler is attached inside a `pointerdown` listener that Safari never fires for buttons.', 40],
      ['octocat/hello-world', 1, 'hubot', 'Looks like a duplicate of the focus trap issue in #12.', 20],
      ['octocat/hello-world', 4, 'octocat', 'The workspace reader assumes `git symbolic-ref` succeeds. Detached HEAD needs a `git rev-parse HEAD` fallback.', 12],
      ['octocat/hello-world', 4, 'monalisa', 'Happy to review a patch — keep the fallback behind the existing git helper.', 6],
      ['octocat/linguist', 5, 'octocat', 'Generated `.dart_gen` files should be excluded by default, similar to `.g.dart`.', 4],
      ['octocat/copilot-chat', 7, 'octocat', 'The filter should be persisted per account in local storage.', 1],
    ];
    for (const [repo, issueNumber, author, body, hours] of comments) {
      insertComment.run(`comment-${issueNumber}-${hours}`, repo, issueNumber, author, body, hoursAgo(hours));
    }
  }

  const workCount = db.prepare('SELECT COUNT(*) AS n FROM work_items').get() as SqlRow;
  if (Number(workCount?.n ?? 0) === 0) {
    const insertWorkItem = db.prepare(
      'INSERT INTO work_items (id, kind, title, subtitle, repo_id, status, priority, due_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const items: Array<[string, WorkItemKind, string, string, string, WorkItemStatus, WorkItemPriority, string | null, number]> = [
      ['work-1', 'issue', 'Login button does not respond on Safari', 'octocat/hello-world #1', 'octocat/hello-world', 'in_progress', 'high', daysFromNow(2), 2],
      ['work-2', 'pull_request', 'Fix Safari click handler on sign-in', 'octocat/hello-world #12 · review requested', 'octocat/hello-world', 'in_review', 'urgent', daysFromNow(1), 1],
      ['work-3', 'issue', 'Add dark mode support to the desktop shell', 'octocat/hello-world #2', 'octocat/hello-world', 'todo', 'medium', null, 8],
      ['work-4', 'review_request', 'Review: Dart detection refactor', 'octocat/linguist #28', 'octocat/linguist', 'in_review', 'medium', daysFromNow(3), 4],
      ['work-5', 'security_alert', 'Dependabot: ws < 8.18.0 denial of service', 'octocat/copilot-chat · high', 'octocat/copilot-chat', 'todo', 'urgent', daysFromNow(1), 3],
      ['work-6', 'issue', 'Crash when opening a workspace with a detached HEAD', 'octocat/hello-world #4', 'octocat/hello-world', 'todo', 'high', null, 6],
      ['work-7', 'pull_request', 'Docs: quickstart for Node 24', 'octocat/hello-world #14 · merged', 'octocat/hello-world', 'done', 'low', daysFromNow(-1), 24],
      ['work-8', 'issue', 'Inbox does not remember last selected filter', 'octocat/copilot-chat #7', 'octocat/copilot-chat', 'in_progress', 'medium', daysFromNow(5), 5],
    ];
    for (const [id, kind, title, subtitle, repoId, status, priority, dueAt, updatedHours] of items) {
      insertWorkItem.run(id, kind, title, subtitle, repoId, status, priority, dueAt, hoursAgo(updatedHours));
    }
  }

  const inboxCount = db.prepare('SELECT COUNT(*) AS n FROM inbox_items').get() as SqlRow;
  if (Number(inboxCount?.n ?? 0) === 0) {
    const insertInbox = db.prepare('INSERT INTO inbox_items (id, kind, title, source, read, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    const inbox: Array<[string, InboxKind, string, string, number, number]> = [
      ['inbox-1', 'mention', 'octocat mentioned you in octocat/hello-world#4', 'octocat/hello-world', 0, 1],
      ['inbox-2', 'review_request', 'Review requested on octocat/hello-world#12', 'octocat/hello-world', 0, 2],
      ['inbox-3', 'ci_failure', 'Checks failed on octocat/linguist#28', 'octocat/linguist', 0, 3],
      ['inbox-4', 'assignment', 'monalisa assigned you to octocat/copilot-chat#7', 'octocat/copilot-chat', 0, 5],
      ['inbox-5', 'comment', 'hubot commented on octocat/hello-world#1', 'octocat/hello-world', 1, 9],
      ['inbox-6', 'security_alert', 'Dependabot alert on ws in octocat/copilot-chat', 'octocat/copilot-chat', 0, 12],
      ['inbox-7', 'mention', 'monalisa mentioned you in octocat/linguist#5', 'octocat/linguist', 1, 26],
      ['inbox-8', 'review_request', 'Review requested on octocat/hello-world#14', 'octocat/hello-world', 1, 48],
    ];
    for (const [id, kind, title, source, read, hours] of inbox) {
      insertInbox.run(id, kind, title, source, read, hoursAgo(hours));
    }
  }
}
