import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  PULL_REQUEST_EVENTS,
  RpcError,
  deriveDisplayState,
  evaluatePullRequestMerge,
  type PullRequestCheck,
  type PullRequestCheckState,
  type PullRequestComment,
  type PullRequestDetail,
  type PullRequestFile,
  type PullRequestFileChangeKind,
  type PullRequestListCounts,
  type PullRequestListResult,
  type PullRequestMergeMethod,
  type PullRequestRepositoryRef,
  type PullRequestReview,
  type PullRequestReviewVerdict,
  type PullRequestState,
  type PullRequestStateFilter,
  type PullRequestSummary,
  type PullRequestUpdateAction,
  type PullRequestsUpdatedEvent,
} from '@copilot-rebuild/shared';
import type { CommandContext, CommandRegistry } from '../registry';

interface PullRequestCommandDeps {
  db: DatabaseSync;
}

interface PullRequestRow {
  id: string;
  repo_id: string;
  number: number;
  title: string;
  body: string | null;
  author: string | null;
  state: string | null;
  draft: number | null;
  head_ref: string | null;
  base_ref: string | null;
  additions: number | null;
  deletions: number | null;
  created_at: string | null;
  updated_at: string | null;
}

interface CheckRow {
  id: string;
  pr_id: string;
  name: string;
  status: string | null;
}

interface ReviewRow {
  id: string;
  pr_id: string;
  author: string | null;
  verdict: string | null;
  body: string | null;
  created_at: string | null;
}

interface CommentRow {
  id: string;
  pr_id: string;
  path: string | null;
  line: number | null;
  author: string | null;
  body: string | null;
  resolved: number | null;
  created_at: string | null;
}

interface FileRow {
  pr_id: string;
  path: string;
  change_kind: string | null;
  additions: number | null;
  deletions: number | null;
  summary: string | null;
}

interface RepositoryRow {
  id: string;
  owner: string;
  name: string;
}

interface PullRequestRelations {
  checks: PullRequestCheck[];
  reviews: PullRequestReview[];
  comments: PullRequestComment[];
  files: PullRequestFile[];
}

const DEFAULT_REPO_ID = 'repo-1';
const DEFAULT_OWNER = 'octocat';
const DEFAULT_REPO_NAME = 'copilot-desktop';
const DEFAULT_BASE_REF = 'main';

const CHECK_STATES: readonly PullRequestCheckState[] = [
  'queued',
  'in_progress',
  'success',
  'failure',
  'neutral',
  'skipped',
  'cancelled',
  'timed_out',
  'action_required',
];

const MERGE_METHODS: readonly PullRequestMergeMethod[] = ['merge', 'squash', 'rebase'];
const REVIEW_VERDICTS: readonly PullRequestReviewVerdict[] = ['approve', 'request_changes', 'comment'];
const STATE_FILTERS: readonly PullRequestStateFilter[] = ['open', 'draft', 'closed', 'merged', 'all'];
const FILE_CHANGE_KINDS: readonly PullRequestFileChangeKind[] = ['added', 'modified', 'removed', 'renamed'];

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as PullRequestCommandDeps;
  ensurePullRequestSchema(db);
  seedPullRequestsIfEmpty(db);

  registry.register('pulls.list', (params) => {
    const input = params == null ? {} : requireObject(params);
    return listPullRequests(db, {
      repo: optionalString(input.repo),
      state: optionalString(input.state) as PullRequestStateFilter | undefined,
      author: optionalString(input.author),
      search: optionalString(input.search),
    });
  });

  registry.register('pulls.get', (params) => {
    const input = requireObject(params);
    const row = requirePullRequestRow(db, optionalString(input.repo), parsePullRequestNumber(input.number));
    return loadPullRequestDetail(db, row.id);
  });

  registry.register('pulls.create', (params, ctx) => {
    const input = requireObject(params);
    const title = requireTrimmedString(input.title, 'Title is required.');
    const headRef = requireTrimmedString(input.headRef, 'Source branch is required.');
    const baseRef = optionalString(input.baseRef)?.trim() || DEFAULT_BASE_REF;
    if (headRef === baseRef) {
      throw new RpcError('BAD_REQUEST', 'Source and target branch must differ.');
    }
    const repository = findRepository(db, optionalString(input.repo));
    const body = optionalString(input.body) ?? '';
    const draft = input.draft === true ? 1 : 0;
    const now = nowIso();
    const maxRow = db
      .prepare('SELECT MAX(number) AS maxNumber FROM pull_requests WHERE repo_id = ?')
      .get(repository.id) as { maxNumber: number | null } | undefined;
    const number = Number(maxRow?.maxNumber ?? 0) + 1;
    const id = `pr-${randomUUID()}`;

    db.prepare(
      `INSERT INTO pull_requests (id, repo_id, number, title, body, author, state, draft, head_ref, base_ref, additions, deletions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, repository.id, number, title, body, resolveDefaultAuthor(db), 'open', draft, headRef, baseRef, 0, 0, now, now);

    emitPullRequestUpdated(ctx, repository.id, number, 'created');
    return loadPullRequestDetail(db, id);
  });

  registry.register('pulls.update', (params, ctx) => {
    const input = requireObject(params);
    const row = requirePullRequestRow(db, optionalString(input.repo), parsePullRequestNumber(input.number));
    const patch = input.patch == null ? {} : requireObject(input.patch);
    const assignments: string[] = [];
    const values: Array<string | number> = [];
    let action: PullRequestUpdateAction = 'updated';

    if (patch.title !== undefined) {
      assignments.push('title = ?');
      values.push(requireTrimmedString(patch.title, 'Title cannot be empty.'));
    }
    if (patch.body !== undefined) {
      assignments.push('body = ?');
      values.push(typeof patch.body === 'string' ? patch.body : '');
    }
    if (patch.draft !== undefined) {
      if (typeof patch.draft !== 'boolean') throw new RpcError('BAD_REQUEST', 'Draft must be a boolean.');
      assignments.push('draft = ?');
      values.push(patch.draft ? 1 : 0);
    }
    if (patch.baseRef !== undefined) {
      assignments.push('base_ref = ?');
      values.push(requireTrimmedString(patch.baseRef, 'Target branch cannot be empty.'));
    }
    if (patch.state !== undefined) {
      if (patch.state !== 'open' && patch.state !== 'closed') {
        throw new RpcError('BAD_REQUEST', 'State must be "open" or "closed".');
      }
      const currentState = normalizeState(row.state);
      if (currentState === 'merged') {
        throw new RpcError('CONFLICT', 'Merged pull requests cannot change state.');
      }
      if (patch.state === 'open' && currentState === 'closed') action = 'reopened';
      if (patch.state === 'closed' && currentState === 'open') action = 'closed';
      assignments.push('state = ?');
      values.push(patch.state);
    }

    if (assignments.length === 0) return loadPullRequestDetail(db, row.id);

    assignments.push('updated_at = ?');
    values.push(nowIso());
    db.prepare(`UPDATE pull_requests SET ${assignments.join(', ')} WHERE id = ?`).run(...values, row.id);
    emitPullRequestUpdated(ctx, row.repo_id, row.number, action);
    return loadPullRequestDetail(db, row.id);
  });

  registry.register('pulls.merge', (params, ctx) => {
    const input = requireObject(params);
    const row = requirePullRequestRow(db, optionalString(input.repo), parsePullRequestNumber(input.number));
    const method = optionalString(input.method) ?? 'merge';
    if (!MERGE_METHODS.includes(method as PullRequestMergeMethod)) {
      throw new RpcError('BAD_REQUEST', 'Merge method must be merge, squash, or rebase.');
    }
    const detail = loadPullRequestDetail(db, row.id);
    if (!detail.canMerge) {
      throw new RpcError('CONFLICT', detail.mergeBlockers[0] ?? 'Merge blocked', { blockers: detail.mergeBlockers });
    }
    db.prepare("UPDATE pull_requests SET state = 'merged', updated_at = ? WHERE id = ?").run(nowIso(), row.id);
    emitPullRequestUpdated(ctx, row.repo_id, row.number, 'merged');
    return loadPullRequestDetail(db, row.id);
  });

  registry.register('pulls.close', (params, ctx) => {
    const input = requireObject(params);
    const row = requirePullRequestRow(db, optionalString(input.repo), parsePullRequestNumber(input.number));
    const currentState = normalizeState(row.state);
    if (currentState === 'merged') {
      throw new RpcError('CONFLICT', 'Merged pull requests cannot be closed.');
    }
    if (currentState === 'closed') return loadPullRequestDetail(db, row.id);
    db.prepare("UPDATE pull_requests SET state = 'closed', updated_at = ? WHERE id = ?").run(nowIso(), row.id);
    emitPullRequestUpdated(ctx, row.repo_id, row.number, 'closed');
    return loadPullRequestDetail(db, row.id);
  });

  registry.register('pulls.review', (params, ctx) => {
    const input = requireObject(params);
    const row = requirePullRequestRow(db, optionalString(input.repo), parsePullRequestNumber(input.number));
    if (normalizeState(row.state) !== 'open') {
      throw new RpcError('CONFLICT', 'Only open pull requests can be reviewed.');
    }
    const verdict = input.verdict as PullRequestReviewVerdict;
    if (!REVIEW_VERDICTS.includes(verdict)) {
      throw new RpcError('BAD_REQUEST', 'Review verdict must be approve, request_changes, or comment.');
    }
    const body = optionalString(input.body)?.trim() ?? '';
    const now = nowIso();
    db.prepare('INSERT INTO pr_reviews (id, pr_id, author, verdict, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      `review-${randomUUID()}`,
      row.id,
      resolveDefaultAuthor(db),
      verdict,
      body,
      now,
    );
    touchPullRequest(db, row.id, now);
    emitPullRequestUpdated(ctx, row.repo_id, row.number, 'reviewed');
    return loadPullRequestDetail(db, row.id);
  });

  registry.register('pulls.addComment', (params, ctx) => {
    const input = requireObject(params);
    const row = requirePullRequestRow(db, optionalString(input.repo), parsePullRequestNumber(input.number));
    const body = requireTrimmedString(input.body, 'Comment body cannot be empty.');
    const path = optionalString(input.path)?.trim() || null;
    let line: number | null = null;
    if (input.line !== undefined && input.line !== null) {
      const parsedLine = Number(input.line);
      if (!Number.isInteger(parsedLine) || parsedLine < 1) {
        throw new RpcError('BAD_REQUEST', 'Line number must be a positive integer.');
      }
      line = parsedLine;
    }
    if (line !== null && path === null) {
      throw new RpcError('BAD_REQUEST', 'Comment path is required when commenting on a line.');
    }
    const now = nowIso();
    db.prepare(
      'INSERT INTO pr_comments (id, pr_id, path, line, author, body, resolved, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
    ).run(`comment-${randomUUID()}`, row.id, path, line, resolveDefaultAuthor(db), body, now);
    touchPullRequest(db, row.id, now);
    emitPullRequestUpdated(ctx, row.repo_id, row.number, 'commented');
    return loadPullRequestDetail(db, row.id);
  });

  registry.register('pulls.updateComment', (params, ctx) => {
    const input = requireObject(params);
    const row = requirePullRequestRow(db, optionalString(input.repo), parsePullRequestNumber(input.number));
    const commentId = requireTrimmedString(input.commentId, 'Comment id is required.');
    const patch = input.patch == null ? {} : requireObject(input.patch);
    const comment = db.prepare('SELECT * FROM pr_comments WHERE id = ? AND pr_id = ?').get(commentId, row.id) as CommentRow | undefined;
    if (!comment) {
      throw new RpcError('NOT_FOUND', 'Review comment was not found.');
    }
    if (patch.body !== undefined) {
      const body = requireTrimmedString(patch.body, 'Comment body cannot be empty.');
      db.prepare('UPDATE pr_comments SET body = ? WHERE id = ?').run(body, comment.id);
    }
    if (patch.resolved !== undefined) {
      if (typeof patch.resolved !== 'boolean') throw new RpcError('BAD_REQUEST', 'Resolved must be a boolean.');
      const flag = patch.resolved ? 1 : 0;
      if (comment.path !== null) {
        db.prepare('UPDATE pr_comments SET resolved = ? WHERE pr_id = ? AND path IS ? AND line IS ?').run(
          flag,
          row.id,
          comment.path,
          comment.line,
        );
      } else {
        db.prepare('UPDATE pr_comments SET resolved = ? WHERE id = ?').run(flag, comment.id);
      }
    }
    touchPullRequest(db, row.id, nowIso());
    emitPullRequestUpdated(ctx, row.repo_id, row.number, 'comment_updated');
    return loadPullRequestDetail(db, row.id);
  });
}

function ensurePullRequestSchema(db: DatabaseSync): void {
  db.exec(
    'CREATE TABLE IF NOT EXISTS pr_reviews (id TEXT PRIMARY KEY, pr_id TEXT, author TEXT, verdict TEXT, body TEXT, created_at TEXT)',
  );
  db.exec(
    `CREATE TABLE IF NOT EXISTS pr_files (
      pr_id TEXT,
      path TEXT,
      change_kind TEXT,
      additions INTEGER DEFAULT 0,
      deletions INTEGER DEFAULT 0,
      summary TEXT,
      PRIMARY KEY (pr_id, path)
    )`,
  );
}

function nowIso(): string {
  return new Date().toISOString();
}

function touchPullRequest(db: DatabaseSync, prId: string, timestamp: string): void {
  db.prepare('UPDATE pull_requests SET updated_at = ? WHERE id = ?').run(timestamp, prId);
}

function emitPullRequestUpdated(ctx: CommandContext, repoId: string, number: number, action: PullRequestUpdateAction): void {
  const event: PullRequestsUpdatedEvent = { repoId, number, action };
  ctx.broadcast(PULL_REQUEST_EVENTS.updated, event);
}

function requireObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new RpcError('BAD_REQUEST', 'Invalid parameters.');
  }
  return value as Record<string, unknown>;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function requireTrimmedString(value: unknown, message: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length === 0) throw new RpcError('BAD_REQUEST', message);
  return text;
}

function parsePullRequestNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new RpcError('BAD_REQUEST', 'Pull request number must be a positive integer.');
  }
  return parsed;
}

function normalizeState(raw: unknown): PullRequestState {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'closed' || value === 'merged') return value;
  return 'open';
}

function normalizeCheckState(raw: unknown): PullRequestCheckState {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if ((CHECK_STATES as readonly string[]).includes(value)) return value as PullRequestCheckState;
  if (value === 'pending' || value === 'expected' || value === 'queued') return 'queued';
  if (value === 'error') return 'failure';
  return 'queued';
}

function normalizeVerdict(raw: unknown): PullRequestReviewVerdict {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if ((REVIEW_VERDICTS as readonly string[]).includes(value)) return value as PullRequestReviewVerdict;
  if (value === 'approved') return 'approve';
  if (value === 'changes_requested' || value === 'requested_changes') return 'request_changes';
  return 'comment';
}

function normalizeFileChangeKind(raw: unknown): PullRequestFileChangeKind {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if ((FILE_CHANGE_KINDS as readonly string[]).includes(value)) return value as PullRequestFileChangeKind;
  return 'modified';
}

function normalizeStateFilter(raw: unknown): PullRequestStateFilter {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if ((STATE_FILTERS as readonly string[]).includes(value)) return value as PullRequestStateFilter;
  return 'open';
}

function resolveDefaultAuthor(db: DatabaseSync): string {
  const row = db.prepare('SELECT login FROM accounts ORDER BY is_default DESC, created_at ASC LIMIT 1').get() as
    | { login?: string | null }
    | undefined;
  return row?.login || DEFAULT_OWNER;
}

function listRepositoryRows(db: DatabaseSync): RepositoryRow[] {
  return db.prepare('SELECT id, owner, name FROM repositories').all() as unknown as RepositoryRow[];
}

function toRepositoryRef(row: RepositoryRow): PullRequestRepositoryRef {
  const owner = row.owner || DEFAULT_OWNER;
  const name = row.name || row.id;
  return { id: row.id, owner, name, fullName: `${owner}/${name}` };
}

function findRepository(db: DatabaseSync, raw?: string | null): PullRequestRepositoryRef {
  const rows = listRepositoryRows(db);
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    const preferred = rows.find((row) => row.id === DEFAULT_REPO_ID) ?? rows[0];
    if (preferred) return toRepositoryRef(preferred);
    return {
      id: DEFAULT_REPO_ID,
      owner: DEFAULT_OWNER,
      name: DEFAULT_REPO_NAME,
      fullName: `${DEFAULT_OWNER}/${DEFAULT_REPO_NAME}`,
    };
  }
  const lowered = trimmed.toLowerCase();
  const byId = rows.find((row) => row.id === trimmed);
  if (byId) return toRepositoryRef(byId);
  const byFullName = rows.find((row) => `${row.owner}/${row.name}`.toLowerCase() === lowered);
  if (byFullName) return toRepositoryRef(byFullName);
  const byName = rows.find((row) => row.name.toLowerCase() === lowered);
  if (byName) return toRepositoryRef(byName);
  if (trimmed.includes('/')) {
    const [owner, ...rest] = trimmed.split('/');
    const name = rest.join('/');
    if (owner && name) {
      return { id: lowered, owner, name, fullName: `${owner}/${name}` };
    }
  }
  return { id: lowered, owner: DEFAULT_OWNER, name: trimmed, fullName: `${DEFAULT_OWNER}/${trimmed}` };
}

function buildRepositoryLookup(db: DatabaseSync): (repoId: string) => PullRequestRepositoryRef {
  const byId = new Map<string, PullRequestRepositoryRef>();
  for (const row of listRepositoryRows(db)) byId.set(row.id, toRepositoryRef(row));
  return (repoId: string) => {
    const known = byId.get(repoId);
    if (known) return known;
    if (repoId.includes('/')) {
      const [owner, ...rest] = repoId.split('/');
      const name = rest.join('/');
      if (owner && name) return { id: repoId, owner, name, fullName: `${owner}/${name}` };
    }
    return { id: repoId, owner: DEFAULT_OWNER, name: repoId, fullName: `${DEFAULT_OWNER}/${repoId}` };
  };
}

function findPullRequestRow(db: DatabaseSync, repoParam: string | undefined, number: number): PullRequestRow | undefined {
  const trimmed = (repoParam ?? '').trim();
  if (trimmed) {
    const repository = findRepository(db, trimmed);
    return db.prepare('SELECT * FROM pull_requests WHERE repo_id = ? AND number = ?').get(repository.id, number) as
      | PullRequestRow
      | undefined;
  }
  const preferred = db.prepare('SELECT * FROM pull_requests WHERE repo_id = ? AND number = ?').get(DEFAULT_REPO_ID, number) as
    | PullRequestRow
    | undefined;
  if (preferred) return preferred;
  return db.prepare('SELECT * FROM pull_requests WHERE number = ? ORDER BY updated_at DESC LIMIT 1').get(number) as
    | PullRequestRow
    | undefined;
}

function requirePullRequestRow(db: DatabaseSync, repoParam: string | undefined, number: number): PullRequestRow {
  const row = findPullRequestRow(db, repoParam, number);
  if (!row) throw new RpcError('NOT_FOUND', `Pull request #${number} was not found.`);
  return row;
}

function emptyRelations(): PullRequestRelations {
  return { checks: [], reviews: [], comments: [], files: [] };
}

function loadRelations(db: DatabaseSync, prIds: string[]): Map<string, PullRequestRelations> {
  const result = new Map<string, PullRequestRelations>();
  if (prIds.length === 0) return result;
  for (const id of prIds) result.set(id, emptyRelations());
  const placeholders = prIds.map(() => '?').join(', ');

  const checkRows = db
    .prepare(`SELECT id, pr_id, name, status FROM pr_checks WHERE pr_id IN (${placeholders}) ORDER BY rowid ASC`)
    .all(...prIds) as unknown as CheckRow[];
  for (const row of checkRows) {
    result.get(row.pr_id)?.checks.push({ id: row.id, name: row.name, state: normalizeCheckState(row.status) });
  }

  const reviewRows = db
    .prepare(
      `SELECT id, pr_id, author, verdict, body, created_at FROM pr_reviews WHERE pr_id IN (${placeholders}) ORDER BY created_at ASC, rowid ASC`,
    )
    .all(...prIds) as unknown as ReviewRow[];
  for (const row of reviewRows) {
    result.get(row.pr_id)?.reviews.push({
      id: row.id,
      author: row.author || 'unknown',
      verdict: normalizeVerdict(row.verdict),
      body: row.body ?? '',
      submittedAt: row.created_at ?? '',
    });
  }

  const commentRows = db
    .prepare(
      `SELECT id, pr_id, path, line, author, body, resolved, created_at FROM pr_comments WHERE pr_id IN (${placeholders}) ORDER BY created_at ASC, rowid ASC`,
    )
    .all(...prIds) as unknown as CommentRow[];
  for (const row of commentRows) {
    result.get(row.pr_id)?.comments.push({
      id: row.id,
      pullRequestId: row.pr_id,
      author: row.author || 'unknown',
      body: row.body ?? '',
      path: row.path ?? null,
      line: row.line ?? null,
      resolved: Boolean(row.resolved),
      createdAt: row.created_at ?? '',
    });
  }

  const fileRows = db
    .prepare(
      `SELECT pr_id, path, change_kind, additions, deletions, summary FROM pr_files WHERE pr_id IN (${placeholders}) ORDER BY rowid ASC`,
    )
    .all(...prIds) as unknown as FileRow[];
  for (const row of fileRows) {
    result.get(row.pr_id)?.files.push({
      path: row.path,
      changeKind: normalizeFileChangeKind(row.change_kind),
      additions: Number(row.additions ?? 0),
      deletions: Number(row.deletions ?? 0),
      summary: row.summary ?? '',
    });
  }

  return result;
}

function composeDetail(
  row: PullRequestRow,
  relations: PullRequestRelations,
  repository: PullRequestRepositoryRef,
): PullRequestDetail {
  const state = normalizeState(row.state);
  const draft = Boolean(row.draft);
  const evaluation = evaluatePullRequestMerge({ state, draft, checks: relations.checks, reviews: relations.reviews });
  const createdAt = row.created_at ?? nowIso();
  const updatedAt = row.updated_at ?? createdAt;
  const fileAdditions = relations.files.reduce((sum, file) => sum + file.additions, 0);
  const fileDeletions = relations.files.reduce((sum, file) => sum + file.deletions, 0);
  const additions = row.additions ?? fileAdditions;
  const deletions = row.deletions ?? fileDeletions;
  const commentCount = relations.comments.length;
  const unresolvedCommentCount = relations.comments.filter((comment) => comment.path !== null && !comment.resolved).length;

  return {
    id: row.id,
    repoId: row.repo_id,
    repository,
    number: row.number,
    title: row.title,
    author: row.author || 'unknown',
    state,
    draft,
    headRef: row.head_ref || '',
    baseRef: row.base_ref || DEFAULT_BASE_REF,
    additions,
    deletions,
    changedFiles: relations.files.length,
    createdAt,
    updatedAt,
    commentCount,
    unresolvedCommentCount,
    reviewCount: relations.reviews.length,
    checksRollup: evaluation.checksRollup,
    checkSummary: evaluation.checkSummary,
    reviewDecision: evaluation.reviewDecision,
    mergeable: evaluation.mergeable,
    mergeStateStatus: evaluation.mergeStateStatus,
    canMerge: evaluation.canMerge,
    mergeBlockers: evaluation.mergeBlockers,
    body: row.body ?? '',
    checks: relations.checks,
    reviews: relations.reviews,
    comments: relations.comments,
    files: relations.files,
    diffStat: { additions, deletions, changedFiles: relations.files.length },
  };
}

function buildDetails(db: DatabaseSync, rows: PullRequestRow[]): PullRequestDetail[] {
  if (rows.length === 0) return [];
  const relations = loadRelations(
    db,
    rows.map((row) => row.id),
  );
  const lookup = buildRepositoryLookup(db);
  return rows.map((row) => composeDetail(row, relations.get(row.id) ?? emptyRelations(), lookup(row.repo_id)));
}

function loadPullRequestDetail(db: DatabaseSync, id: string): PullRequestDetail {
  const row = db.prepare('SELECT * FROM pull_requests WHERE id = ?').get(id) as PullRequestRow | undefined;
  if (!row) throw new RpcError('NOT_FOUND', 'Pull request was not found.');
  return buildDetails(db, [row])[0];
}

function summarizeDetail(detail: PullRequestDetail): PullRequestSummary {
  return {
    id: detail.id,
    repoId: detail.repoId,
    repository: detail.repository,
    number: detail.number,
    title: detail.title,
    author: detail.author,
    state: detail.state,
    draft: detail.draft,
    headRef: detail.headRef,
    baseRef: detail.baseRef,
    additions: detail.additions,
    deletions: detail.deletions,
    changedFiles: detail.changedFiles,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    commentCount: detail.commentCount,
    unresolvedCommentCount: detail.unresolvedCommentCount,
    reviewCount: detail.reviewCount,
    checksRollup: detail.checksRollup,
    checkSummary: detail.checkSummary,
    reviewDecision: detail.reviewDecision,
    mergeable: detail.mergeable,
    mergeStateStatus: detail.mergeStateStatus,
    canMerge: detail.canMerge,
    mergeBlockers: detail.mergeBlockers,
  };
}

function listPullRequests(
  db: DatabaseSync,
  params: { repo?: string; state?: PullRequestStateFilter; author?: string; search?: string },
): PullRequestListResult {
  const trimmedRepo = (params.repo ?? '').trim();
  const rows = trimmedRepo
    ? (db
        .prepare('SELECT * FROM pull_requests WHERE repo_id = ? ORDER BY updated_at DESC, number DESC')
        .all(findRepository(db, trimmedRepo).id) as unknown as PullRequestRow[])
    : (db.prepare('SELECT * FROM pull_requests ORDER BY updated_at DESC, number DESC').all() as unknown as PullRequestRow[]);

  const details = buildDetails(db, rows);
  const authors = [...new Set(details.map((detail) => detail.author))].sort((a, b) => a.localeCompare(b));
  const authorFilter = (params.author ?? '').trim().toLowerCase();
  const search = (params.search ?? '').trim().toLowerCase();

  const scoped = details.filter((detail) => {
    if (authorFilter && detail.author.toLowerCase() !== authorFilter) return false;
    if (search) {
      const haystack =
        `${detail.title} #${detail.number} ${detail.author} ${detail.repository.fullName} ${detail.headRef} ${detail.baseRef}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  const counts: PullRequestListCounts = { open: 0, draft: 0, closed: 0, merged: 0, all: scoped.length };
  for (const detail of scoped) {
    counts[deriveDisplayState(detail)] += 1;
  }

  const stateFilter = normalizeStateFilter(params.state);
  const filtered = stateFilter === 'all' ? scoped : scoped.filter((detail) => deriveDisplayState(detail) === stateFilter);
  return {
    items: filtered.map(summarizeDetail),
    total: filtered.length,
    authors,
    counts,
  };
}

interface SeedCheck {
  name: string;
  state: PullRequestCheckState;
}

interface SeedReview {
  author: string;
  verdict: PullRequestReviewVerdict;
  body: string;
  ageMs: number;
}

interface SeedComment {
  author: string;
  path: string | null;
  line: number | null;
  body: string;
  resolved?: boolean;
  ageMs: number;
}

interface SeedFile {
  path: string;
  changeKind: PullRequestFileChangeKind;
  additions: number;
  deletions: number;
  summary: string;
}

interface SeedPullRequest {
  id: string;
  number: number;
  title: string;
  body: string;
  author: string;
  state: PullRequestState;
  draft: boolean;
  headRef: string;
  baseRef: string;
  createdAgeMs: number;
  updatedAgeMs: number;
  checks: SeedCheck[];
  reviews: SeedReview[];
  comments: SeedComment[];
  files: SeedFile[];
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const SEED_PULL_REQUESTS: SeedPullRequest[] = [
  {
    id: 'pr-1',
    number: 1,
    title: 'Add streaming diff viewer for pull requests',
    body: 'Adds a virtualized diff renderer that streams file patches in pages and keeps row heights stable while hunks expand.\n\n- Virtualized diff rows with measured heights\n- Streaming patch cache shared by the PR detail view\n- Diff stat helpers in the shared domain layer',
    author: 'octocat',
    state: 'open',
    draft: false,
    headRef: 'feature/streaming-diff',
    baseRef: 'main',
    createdAgeMs: 6 * DAY_MS,
    updatedAgeMs: 2 * HOUR_MS,
    checks: [
      { name: 'CI / build', state: 'success' },
      { name: 'CI / unit-tests', state: 'success' },
      { name: 'CodeQL', state: 'success' },
    ],
    reviews: [
      { author: 'hubot', verdict: 'approve', body: 'Looks good — nice work on the virtualized diff rows.', ageMs: 24 * HOUR_MS },
      { author: 'design-bot', verdict: 'comment', body: 'A couple of small spacing nits, nothing blocking.', ageMs: 22 * HOUR_MS },
    ],
    comments: [
      {
        author: 'hubot',
        path: 'frontend/src/features/diff/DiffVirtualRows.tsx',
        line: 42,
        body: 'Can we keep the row height stable while loading the next hunk?',
        ageMs: 26 * HOUR_MS,
      },
      {
        author: 'octocat',
        path: 'frontend/src/features/diff/DiffVirtualRows.tsx',
        line: 42,
        body: 'Done — heights are now measured before rows mount.',
        resolved: true,
        ageMs: 22 * HOUR_MS,
      },
      {
        author: 'octocat',
        path: null,
        line: null,
        body: 'Added a short clip of the new viewer in the description.',
        ageMs: 5 * HOUR_MS,
      },
    ],
    files: [
      {
        path: 'frontend/src/features/diff/DiffVirtualRows.tsx',
        changeKind: 'added',
        additions: 268,
        deletions: 14,
        summary: 'Virtualized diff row renderer with measured heights.',
      },
      {
        path: 'frontend/src/features/diff/diffStore.ts',
        changeKind: 'modified',
        additions: 96,
        deletions: 31,
        summary: 'Streams file patches in pages and caches parsed hunks.',
      },
      {
        path: 'shared/src/domain/files.ts',
        changeKind: 'modified',
        additions: 48,
        deletions: 42,
        summary: 'Adds diff stat helpers shared by the backend and viewer.',
      },
    ],
  },
  {
    id: 'pr-2',
    number: 2,
    title: 'Fix flaky websocket reconnect test',
    body: 'Waits for the close event before asserting reconnect timing so the test is stable on slow CI runners.',
    author: 'mona',
    state: 'open',
    draft: false,
    headRef: 'fix/flaky-reconnect-test',
    baseRef: 'main',
    createdAgeMs: 4 * DAY_MS,
    updatedAgeMs: 3 * HOUR_MS,
    checks: [
      { name: 'CI / build', state: 'success' },
      { name: 'CI / unit-tests', state: 'failure' },
    ],
    reviews: [],
    comments: [
      {
        author: 'octocat',
        path: 'backend/src/server.test.ts',
        line: 88,
        body: 'The timer assertion still races on slow CI runners.',
        ageMs: 3 * HOUR_MS,
      },
    ],
    files: [
      {
        path: 'backend/src/server.test.ts',
        changeKind: 'modified',
        additions: 52,
        deletions: 12,
        summary: 'Waits for the close event before asserting reconnect timing.',
      },
      {
        path: 'backend/src/server.ts',
        changeKind: 'modified',
        additions: 12,
        deletions: 0,
        summary: 'Exposes the reconnect delay to tests.',
      },
    ],
  },
  {
    id: 'pr-3',
    number: 3,
    title: 'Refactor session store',
    body: 'Splits session state into a typed store with explicit selectors.',
    author: 'octocat',
    state: 'open',
    draft: true,
    headRef: 'refactor/session-store',
    baseRef: 'main',
    createdAgeMs: 2 * DAY_MS,
    updatedAgeMs: 6 * HOUR_MS,
    checks: [{ name: 'CI / unit-tests', state: 'queued' }],
    reviews: [],
    comments: [],
    files: [
      {
        path: 'frontend/src/stores/sessionStore.ts',
        changeKind: 'modified',
        additions: 140,
        deletions: 96,
        summary: 'Replaces ad hoc session maps with a typed store.',
      },
      {
        path: 'shared/src/domain/sessions.ts',
        changeKind: 'modified',
        additions: 40,
        deletions: 0,
        summary: 'Adds shared session summary types.',
      },
    ],
  },
  {
    id: 'pr-4',
    number: 4,
    title: 'Tighten pull request merge checks',
    body: 'Blocks merges when required checks are failing or still running, when the pull request is a draft, or when changes were requested in review.',
    author: 'hubot',
    state: 'open',
    draft: false,
    headRef: 'feat/merge-checks',
    baseRef: 'main',
    createdAgeMs: 3 * DAY_MS,
    updatedAgeMs: 9 * HOUR_MS,
    checks: [
      { name: 'CI / build', state: 'success' },
      { name: 'CI / unit-tests', state: 'success' },
    ],
    reviews: [
      {
        author: 'mona',
        verdict: 'request_changes',
        body: 'Please add a test for the draft pull request path before we merge.',
        ageMs: 8 * HOUR_MS,
      },
    ],
    comments: [
      {
        author: 'octocat',
        path: null,
        line: null,
        body: 'Invalidation now runs after every mutation.',
        ageMs: 7 * HOUR_MS,
      },
    ],
    files: [
      {
        path: 'backend/src/commands/pullRequests.ts',
        changeKind: 'modified',
        additions: 150,
        deletions: 30,
        summary: 'Adds merge evaluation before accepting a merge.',
      },
      {
        path: 'shared/src/domain/pullRequests.ts',
        changeKind: 'modified',
        additions: 80,
        deletions: 10,
        summary: 'Adds merge evaluation helpers and blocker messages.',
      },
    ],
  },
  {
    id: 'pr-5',
    number: 5,
    title: 'Reconstruct Copilot desktop shell',
    body: 'Rebuilds the application shell, router and design tokens from the extracted bundle.',
    author: 'octocat',
    state: 'merged',
    draft: false,
    headRef: 'feat/desktop-shell',
    baseRef: 'main',
    createdAgeMs: 12 * DAY_MS,
    updatedAgeMs: 5 * DAY_MS,
    checks: [
      { name: 'CI / build', state: 'success' },
      { name: 'CI / unit-tests', state: 'success' },
      { name: 'CI / e2e', state: 'skipped' },
    ],
    reviews: [{ author: 'hubot', verdict: 'approve', body: 'Shipping it.', ageMs: 5 * DAY_MS + 2 * HOUR_MS }],
    comments: [
      {
        author: 'octocat',
        path: null,
        line: null,
        body: 'Merged after the release branch cut.',
        ageMs: 5 * DAY_MS,
      },
    ],
    files: [
      {
        path: 'frontend/src/App.tsx',
        changeKind: 'modified',
        additions: 180,
        deletions: 40,
        summary: 'Renders the sidebar shell and application routes.',
      },
      {
        path: 'frontend/src/router/routes.tsx',
        changeKind: 'modified',
        additions: 200,
        deletions: 48,
        summary: 'Registers repository, work and insight routes.',
      },
      {
        path: 'frontend/src/styles/base.css',
        changeKind: 'modified',
        additions: 140,
        deletions: 20,
        summary: 'Adds shell layout and page primitives.',
      },
    ],
  },
  {
    id: 'pr-6',
    number: 6,
    title: 'Drop legacy settings page',
    body: 'Removes the legacy settings page in favor of the new settings layout.',
    author: 'mona',
    state: 'closed',
    draft: false,
    headRef: 'chore/drop-legacy-settings',
    baseRef: 'main',
    createdAgeMs: 8 * DAY_MS,
    updatedAgeMs: 6 * DAY_MS,
    checks: [{ name: 'CI / build', state: 'success' }],
    reviews: [{ author: 'hubot', verdict: 'comment', body: 'Closing in favor of the new settings layout.', ageMs: 6 * DAY_MS }],
    comments: [],
    files: [
      {
        path: 'frontend/src/pages/LegacySettingsPage.tsx',
        changeKind: 'removed',
        additions: 0,
        deletions: 310,
        summary: 'Removes the superseded settings page.',
      },
      {
        path: 'frontend/src/router/routes.tsx',
        changeKind: 'modified',
        additions: 8,
        deletions: 0,
        summary: 'Drops the legacy settings route.',
      },
    ],
  },
];

function seedPullRequestsIfEmpty(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM pull_requests').get() as { count: number } | undefined;
  if (Number(countRow?.count ?? 0) > 0) return;

  const nowMs = Date.now();
  const createdAt = new Date(nowMs).toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO repositories (id, owner, name, description, private, default_branch, language, stars, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(DEFAULT_REPO_ID, DEFAULT_OWNER, DEFAULT_REPO_NAME, 'Reconstructed Copilot desktop workspace', 0, 'main', 'TypeScript', 0, createdAt);

  const insertPr = db.prepare(
    `INSERT INTO pull_requests (id, repo_id, number, title, body, author, state, draft, head_ref, base_ref, additions, deletions, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertCheck = db.prepare('INSERT INTO pr_checks (id, pr_id, name, status) VALUES (?, ?, ?, ?)');
  const insertReview = db.prepare('INSERT INTO pr_reviews (id, pr_id, author, verdict, body, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const insertComment = db.prepare(
    'INSERT INTO pr_comments (id, pr_id, path, line, author, body, resolved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertFile = db.prepare(
    'INSERT INTO pr_files (pr_id, path, change_kind, additions, deletions, summary) VALUES (?, ?, ?, ?, ?, ?)',
  );

  db.exec('BEGIN');
  try {
    for (const seed of SEED_PULL_REQUESTS) {
      const additions = seed.files.reduce((sum, file) => sum + file.additions, 0);
      const deletions = seed.files.reduce((sum, file) => sum + file.deletions, 0);
      const createdAtIso = new Date(nowMs - seed.createdAgeMs).toISOString();
      const updatedAtIso = new Date(nowMs - seed.updatedAgeMs).toISOString();
      insertPr.run(
        seed.id,
        DEFAULT_REPO_ID,
        seed.number,
        seed.title,
        seed.body,
        seed.author,
        seed.state,
        seed.draft ? 1 : 0,
        seed.headRef,
        seed.baseRef,
        additions,
        deletions,
        createdAtIso,
        updatedAtIso,
      );
      seed.checks.forEach((check, index) => {
        insertCheck.run(`${seed.id}-check-${index + 1}`, seed.id, check.name, check.state);
      });
      seed.reviews.forEach((review, index) => {
        insertReview.run(
          `${seed.id}-review-${index + 1}`,
          seed.id,
          review.author,
          review.verdict,
          review.body,
          new Date(nowMs - review.ageMs).toISOString(),
        );
      });
      seed.comments.forEach((comment, index) => {
        insertComment.run(
          `${seed.id}-comment-${index + 1}`,
          seed.id,
          comment.path,
          comment.line,
          comment.author,
          comment.body,
          comment.resolved ? 1 : 0,
          new Date(nowMs - comment.ageMs).toISOString(),
        );
      });
      for (const file of seed.files) {
        insertFile.run(seed.id, file.path, file.changeKind, file.additions, file.deletions, file.summary);
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
