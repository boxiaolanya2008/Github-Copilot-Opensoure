import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CommandContext, CommandRegistry } from '../registry';
import {
  pullRequestMergeBlockers,
  summarizePullRequestChecks,
  type PullRequestAuthor,
  type PullRequestCheck,
  type PullRequestComment,
  type PullRequestCommit,
  type PullRequestDetail,
  type PullRequestFile,
  type PullRequestLabel,
  type PullRequestListParams,
  type PullRequestListResponse,
  type PullRequestMergeMethod,
  type PullRequestReview,
  type PullRequestReviewState,
  type PullRequestReviewVerdict,
  type PullRequestState,
  type PullRequestSummary,
} from '../../../shared/src/domain/pullRequests';

const COLLECTION = 'pull_requests';
const VIEWER: PullRequestAuthor = { login: 'you', name: 'You', avatarUrl: '' };
const DEFAULT_BODY = 'Implemented by Copilot on desktop.';

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function recordId(owner: string, repo: string, number: number): string {
  return `${owner}/${repo}#${number}`;
}

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as RawRecord) : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asNumber(value: unknown, fallback = 0): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function loadRepoLookup(db: DatabaseSync): Map<string, string> {
  const lookup = new Map<string, string>();
  const rows = db.prepare(`SELECT id, data FROM records WHERE collection = ?`).all('repositories') as Array<{ id: string; data: string }>;
  for (const row of rows) {
    try {
      const data = asRecord(JSON.parse(row.data));
      if (!data) continue;
      const fullName =
        asString(data.fullName) ??
        asString(data.full_name) ??
        (asString(data.owner) && asString(data.name) ? `${asString(data.owner)}/${asString(data.name)}` : undefined);
      if (!fullName) continue;
      lookup.set(row.id, fullName);
      const id = asString(data.id);
      if (id) lookup.set(id, fullName);
    } catch {
      // ignore malformed repository rows
    }
  }
  return lookup;
}

function normalizeCheck(raw: unknown, index: number): PullRequestCheck | null {
  const record = asRecord(raw);
  if (!record) {
    const name = asString(raw);
    return name ? { id: `check-${index}-${name}`, name, state: 'SUCCESS' } : null;
  }
  const name = asString(record.name) ?? asString(record.context) ?? `check-${index + 1}`;
  const source = (asString(record.state) ?? asString(record.conclusion) ?? asString(record.status) ?? '').toLowerCase();
  const map: Record<string, PullRequestCheck['state']> = {
    success: 'SUCCESS',
    passed: 'SUCCESS',
    completed: 'SUCCESS',
    failure: 'FAILURE',
    failed: 'FAILURE',
    error: 'ERROR',
    timed_out: 'ERROR',
    pending: 'PENDING',
    in_progress: 'PENDING',
    queued: 'PENDING',
    expected: 'EXPECTED',
    action_required: 'ACTION_REQUIRED',
    neutral: 'NEUTRAL',
    skipped: 'SKIPPED',
    cancelled: 'SKIPPED',
    canceled: 'SKIPPED',
  };
  const description = asString(record.description) ?? asString(record.summary);
  return {
    id: asString(record.id) ?? `check-${index}-${name}`,
    name,
    state: map[source] ?? (record.status === 'completed' ? 'SUCCESS' : 'PENDING'),
    ...(description ? { description } : {}),
    conclusion: asString(record.conclusion) ?? null,
    url: asString(record.url) ?? null,
  };
}

function normalizeLabel(raw: unknown): PullRequestLabel | null {
  const record = asRecord(raw);
  if (!record) {
    const name = asString(raw);
    return name ? { name, color: '0969da' } : null;
  }
  const name = asString(record.name);
  if (!name) return null;
  const color = (asString(record.color) ?? '0969da').replace(/^#/, '');
  return { name, color };
}

function normalizePerson(raw: unknown): PullRequestAuthor | null {
  const record = asRecord(raw);
  if (!record) {
    const login = asString(raw);
    return login ? { login, name: login, avatarUrl: '' } : null;
  }
  const login = asString(record.login) ?? asString(record.username) ?? asString(record.name);
  if (!login) return null;
  return {
    login,
    name: asString(record.name),
    avatarUrl: asString(record.avatarUrl) ?? asString(record.avatar_url) ?? '',
    isBot: record.isBot === true || record.is_bot === true ? true : undefined,
  };
}

function normalizeStoredDetail(raw: RawRecord, repoLookup: Map<string, string>): PullRequestDetail | null {
  const number = asNumber(raw.number, NaN);
  const title = asString(raw.title);
  if (!Number.isInteger(number) || number <= 0 || !title) return null;

  let repoFullName = asString(raw.repoFullName) ?? asString(raw.repo_full_name);
  if (!repoFullName) {
    const repoId = asString(raw.repositoryId) ?? asString(raw.repository_id);
    if (repoId) repoFullName = repoLookup.get(repoId);
  }
  if (!repoFullName) {
    const rawRepo = asString(raw.repository) ?? asString(raw.repo);
    if (rawRepo?.includes('/')) repoFullName = rawRepo;
  }
  if (!repoFullName) {
    const ownerValue = asString(raw.owner) ?? asString(raw.repoOwner);
    const repoValue = asString(raw.repo) ?? asString(raw.repoName);
    if (ownerValue && repoValue) repoFullName = `${ownerValue}/${repoValue}`;
  }
  if (!repoFullName) repoFullName = 'unknown/repository';
  const [owner, repo] = repoFullName.split('/');

  const stateRaw = (asString(raw.state) ?? 'open').toLowerCase();
  const merged = raw.merged === true || stateRaw === 'merged' || Boolean(asString(raw.mergedAt) ?? asString(raw.merged_at));
  const draft = raw.draft === true || raw.isDraft === true || stateRaw === 'draft';
  const state: PullRequestState = merged ? 'merged' : stateRaw === 'closed' ? 'closed' : draft ? 'draft' : stateRaw === 'queued' ? 'queued' : 'open';

  const rawAuthor = raw.author;
  const authorRecord = asRecord(rawAuthor);
  const authorLogin =
    asString(raw.authorLogin) ??
    asString(raw.author_login) ??
    (authorRecord ? asString(authorRecord.login) ?? asString(authorRecord.username) : asString(rawAuthor)) ??
    'unknown';
  const authorAvatarUrl =
    asString(raw.authorAvatarUrl) ??
    asString(raw.author_avatar_url) ??
    (authorRecord ? asString(authorRecord.avatarUrl) ?? asString(authorRecord.avatar_url) : undefined) ??
    '';

  const headRecord = asRecord(raw.head);
  const baseRecord = asRecord(raw.base);
  const headRef =
    asString(raw.headRef) ??
    asString(raw.head_ref) ??
    asString(raw.headBranch) ??
    asString(raw.head_branch) ??
    (headRecord ? asString(headRecord.ref) ?? asString(headRecord.name) : undefined) ??
    'feature';
  const baseRef =
    asString(raw.baseRef) ??
    asString(raw.base_ref) ??
    asString(raw.baseBranch) ??
    asString(raw.base_branch) ??
    (baseRecord ? asString(baseRecord.ref) ?? asString(baseRecord.name) : undefined) ??
    'main';

  const checks = Array.isArray(raw.checks)
    ? raw.checks.map((item, index) => normalizeCheck(item, index)).filter((item): item is PullRequestCheck => item !== null)
    : [];
  const labels = Array.isArray(raw.labels)
    ? raw.labels.map(normalizeLabel).filter((item): item is PullRequestLabel => item !== null)
    : [];
  const assignees = Array.isArray(raw.assignees)
    ? raw.assignees.map(normalizePerson).filter((item): item is PullRequestAuthor => item !== null).map((person) => ({ login: person.login, name: person.name, avatarUrl: person.avatarUrl }))
    : [];
  const rawReviewers = raw.requestedReviewers ?? raw.requested_reviewers ?? raw.reviewers;
  const requestedReviewers = Array.isArray(rawReviewers)
    ? rawReviewers.map(normalizePerson).filter((item): item is PullRequestAuthor => item !== null)
    : [];
  const comments = Array.isArray(raw.comments)
    ? (raw.comments as PullRequestComment[]).filter((item) => item && typeof item === 'object' && typeof item.body === 'string')
    : [];
  const reviews = Array.isArray(raw.reviews) ? (raw.reviews as PullRequestReview[]).filter((item) => item && typeof item === 'object') : [];
  const files = Array.isArray(raw.files) ? (raw.files as PullRequestFile[]).filter((item) => item && typeof item === 'object') : [];
  const commits = Array.isArray(raw.commits) ? (raw.commits as PullRequestCommit[]).filter((item) => item && typeof item === 'object') : [];
  const linkedIssues = Array.isArray(raw.linkedIssues) ? (raw.linkedIssues as PullRequestDetail['linkedIssues']) : [];
  const reviewDecisionRaw = (asString(raw.reviewDecision) ?? asString(raw.review_decision) ?? '').toUpperCase();
  const reviewDecision =
    reviewDecisionRaw === 'APPROVED' || reviewDecisionRaw === 'CHANGES_REQUESTED' || reviewDecisionRaw === 'REVIEW_REQUIRED' || reviewDecisionRaw === 'COMMENTED' || reviewDecisionRaw === 'DISMISSED'
      ? (reviewDecisionRaw as PullRequestDetail['reviewDecision'])
      : null;
  const createdAt = asString(raw.createdAt) ?? asString(raw.created_at) ?? '2026-01-01T00:00:00.000Z';
  const updatedAt = asString(raw.updatedAt) ?? asString(raw.updated_at) ?? createdAt;

  const pr: PullRequestDetail = {
    number,
    title,
    state,
    draft,
    merged,
    htmlUrl: asString(raw.htmlUrl) ?? asString(raw.html_url) ?? `https://github.com/${owner}/${repo}/pull/${number}`,
    owner,
    repo,
    repoFullName: `${owner}/${repo}`,
    authorLogin,
    authorAvatarUrl,
    headRef,
    baseRef,
    createdAt,
    updatedAt,
    body: typeof raw.body === 'string' ? raw.body : typeof raw.description === 'string' ? raw.description : '',
    commentsCount: comments.length,
    changedFiles: asNumber(raw.changedFiles ?? raw.changed_files, files.length),
    additions: asNumber(raw.additions, 0),
    deletions: asNumber(raw.deletions, 0),
    checks,
    reviewDecision,
    labels,
    assignees,
    reviewRequested: requestedReviewers.length > 0,
    comments,
    reviews,
    files,
    commits,
    requestedReviewers,
    milestone: raw.milestone && typeof raw.milestone === 'object' ? (raw.milestone as PullRequestDetail['milestone']) : null,
    linkedIssues,
    autoMergeRequest: raw.autoMergeRequest && typeof raw.autoMergeRequest === 'object' ? (raw.autoMergeRequest as PullRequestDetail['autoMergeRequest']) : null,
    mergeability: { canMerge: false, blockers: [], mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN' },
    headSha: asString(raw.headSha) ?? '',
    baseSha: asString(raw.baseSha) ?? '',
    tour: raw.tour && typeof raw.tour === 'object' ? (raw.tour as PullRequestDetail['tour']) : null,
    viewerCanUpdate: raw.viewerCanUpdate !== false,
    mergedAt: asString(raw.mergedAt) ?? asString(raw.merged_at) ?? null,
    closedAt: asString(raw.closedAt) ?? asString(raw.closed_at) ?? null,
    mergedBy: raw.mergedBy && typeof raw.mergedBy === 'object' ? (raw.mergedBy as PullRequestDetail['mergedBy']) : null,
  };
  recomputeMergeability(pr);
  return pr;
}

function normalizeRawRecord(raw: RawRecord, repoLookup: Map<string, string>): PullRequestDetail | null {
  return normalizeStoredDetail(raw, repoLookup);
}

function readAll(db: DatabaseSync): PullRequestDetail[] {
  const rows = db.prepare(`SELECT data FROM records WHERE collection = ?`).all(COLLECTION) as Array<{ data: string }>;
  const repoLookup = loadRepoLookup(db);
  const result: PullRequestDetail[] = [];
  for (const row of rows) {
    try {
      const normalized = normalizeRawRecord(JSON.parse(row.data) as RawRecord, repoLookup);
      if (normalized) result.push(normalized);
    } catch {
      // ignore malformed rows
    }
  }
  return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function findStoredRecordId(db: DatabaseSync, pr: PullRequestDetail): string {
  const preferred = recordId(pr.owner, pr.repo, pr.number);
  const repoLookup = loadRepoLookup(db);
  const rows = db.prepare(`SELECT id, data FROM records WHERE collection = ?`).all(COLLECTION) as Array<{ id: string; data: string }>;
  for (const row of rows) {
    if (row.id === preferred) return preferred;
    try {
      const normalized = normalizeRawRecord(JSON.parse(row.data) as RawRecord, repoLookup);
      if (
        normalized &&
        normalized.number === pr.number &&
        normalized.owner.toLowerCase() === pr.owner.toLowerCase() &&
        normalized.repo.toLowerCase() === pr.repo.toLowerCase()
      ) {
        return row.id;
      }
    } catch {
      // ignore malformed rows
    }
  }
  return preferred;
}

function writeRecord(db: DatabaseSync, pr: PullRequestDetail): void {
  const id = findStoredRecordId(db, pr);
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(COLLECTION, id, JSON.stringify(pr), pr.updatedAt);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function summarize(pr: PullRequestDetail): PullRequestSummary {
  return {
    number: pr.number,
    title: pr.title,
    state: pr.state,
    draft: pr.draft,
    merged: pr.merged,
    htmlUrl: pr.htmlUrl,
    owner: pr.owner,
    repo: pr.repo,
    repoFullName: pr.repoFullName,
    authorLogin: pr.authorLogin,
    authorAvatarUrl: pr.authorAvatarUrl,
    headRef: pr.headRef,
    baseRef: pr.baseRef,
    createdAt: pr.createdAt,
    updatedAt: pr.updatedAt,
    commentsCount: pr.comments.length,
    changedFiles: pr.files.length,
    additions: pr.additions,
    deletions: pr.deletions,
    checks: pr.checks,
    reviewDecision: pr.reviewDecision,
    labels: pr.labels,
    assignees: pr.assignees,
    reviewRequested: pr.requestedReviewers.length > 0,
  };
}

function recomputeMergeability(pr: PullRequestDetail): void {
  const blockers = new Set<string>();
  const mergeable = pr.mergeability?.mergeable ?? 'MERGEABLE';
  if (mergeable === 'CONFLICTING') blockers.add('merge_conflicts');
  const checks = summarizePullRequestChecks(pr.checks);
  if (checks.status === 'failed') blockers.add('required_checks_failed');
  if (checks.status === 'pending' && pr.checks.length > 0) blockers.add('required_checks_pending');
  if ((pr.reviewDecision ?? '').toUpperCase() === 'CHANGES_REQUESTED') blockers.add('changes_requested');
  if ((pr.reviewDecision ?? '').toUpperCase() === 'REVIEW_REQUIRED') blockers.add('missing_approvals');
  if (pr.state === 'draft') blockers.add('draft');
  const mergeStateStatus = pr.mergeability?.mergeStateStatus ?? 'CLEAN';
  pr.mergeability = {
    canMerge: blockers.size === 0 && pr.state === 'open',
    blockers: [...blockers],
    mergeable,
    mergeStateStatus: blockers.size > 0 && mergeStateStatus === 'CLEAN' ? 'BLOCKED' : mergeStateStatus,
  };
}

function findPullRequest(db: DatabaseSync, params: Record<string, unknown>): PullRequestDetail {
  const number = Number(params.number ?? params.pull_number ?? params.pr_number);
  if (!Number.isInteger(number) || number <= 0) throw commandError('A pull request number is required.', 'bad_request');
  const owner = typeof params.owner === 'string' ? params.owner : '';
  const repo = typeof params.repo === 'string' ? params.repo : '';
  const id = typeof params.id === 'string' ? params.id : '';
  const all = readAll(db);
  const found = all.find((pr) => {
    if (id && recordId(pr.owner, pr.repo, pr.number) === id) return true;
    if (typeof params.repo_full_name === 'string' && pr.repoFullName.toLowerCase() === params.repo_full_name.toLowerCase()) {
      return pr.number === number;
    }
    if (owner && repo) return pr.number === number && pr.owner.toLowerCase() === owner.toLowerCase() && pr.repo.toLowerCase() === repo.toLowerCase();
    return pr.number === number;
  });
  if (!found) throw commandError('Pull request not found.', 'not_found');
  return found;
}

function normalizeState(value: unknown): PullRequestState {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'draft') return 'draft';
  if (raw === 'merged') return 'merged';
  if (raw === 'closed') return 'closed';
  if (raw === 'queued') return 'queued';
  return 'open';
}

function normalizeVerdict(value: unknown): PullRequestReviewVerdict {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'approve' || raw === 'approved') return 'APPROVE';
  if (raw === 'request_changes' || raw === 'changes_requested' || raw === 'request-changes') return 'REQUEST_CHANGES';
  return 'COMMENT';
}

function verdictToReviewState(verdict: PullRequestReviewVerdict): PullRequestReviewState {
  if (verdict === 'APPROVE') return 'APPROVED';
  if (verdict === 'REQUEST_CHANGES') return 'CHANGES_REQUESTED';
  return 'COMMENTED';
}

function listPullRequests(db: DatabaseSync, params: Record<string, unknown>): PullRequestListResponse {
  const options: PullRequestListParams = {
    owner: typeof params.owner === 'string' ? params.owner : undefined,
    repo: typeof params.repo === 'string' ? params.repo : undefined,
    state: typeof params.state === 'string' ? (params.state as PullRequestListParams['state']) : undefined,
    query: typeof params.query === 'string' ? params.query : undefined,
  };
  const queryParts: string[] = [];
  if (options.query) queryParts.push(options.query);
  for (const token of queryParts.join(' ').toLowerCase().split(/\s+/).filter(Boolean)) {
    const [key, value] = token.split(':');
    if (!value) continue;
    if (key === 'state' || key === 'is') {
      if (value === 'open') options.state = 'open';
      else if (value === 'closed') options.state = 'closed';
      else if (value === 'merged') options.state = 'merged';
      else if (value === 'draft') options.state = 'draft';
    } else if (key === 'author' && value && value !== '@me') options.query = `${options.query ?? ''} author:${value}`;
  }
  if (options.state === 'draft') options.query = `${options.query ?? ''} state:draft`;

  let items = readAll(db).map(summarize);
  if (options.owner && options.repo) {
    items = items.filter((pr) => pr.owner.toLowerCase() === options.owner!.toLowerCase() && pr.repo.toLowerCase() === options.repo!.toLowerCase());
  }
  if (options.state === 'open') {
    items = items.filter((pr) => pr.state === 'open' || pr.state === 'draft' || pr.state === 'queued');
  } else if (options.state === 'closed') {
    items = items.filter((pr) => pr.state === 'closed' || pr.state === 'merged');
  } else if (options.state === 'merged') {
    items = items.filter((pr) => pr.state === 'merged');
  } else if (options.state === 'draft') {
    items = items.filter((pr) => pr.state === 'draft');
  }
  if (options.query?.trim()) {
    const tokens = options.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      if (!token.includes(':') || token.startsWith('author:')) continue;
      if (token === 'review-requested:@me') items = items.filter((pr) => pr.reviewRequested === true);
      else if (token.startsWith('repo:')) {
        const repo = token.slice('repo:'.length);
        items = items.filter((pr) => pr.repoFullName.toLowerCase().includes(repo));
      } else if (token.startsWith('label:')) {
        const label = token.slice('label:'.length);
        items = items.filter((pr) => pr.labels.some((item) => item.name.toLowerCase() === label));
      }
    }
    const text = tokens.filter((token) => !token.includes(':'));
    if (text.length > 0) {
      items = items.filter((pr) => {
        const haystack = `${pr.title} #${pr.number} ${pr.authorLogin} ${pr.repoFullName}`.toLowerCase();
        return text.every((token) => haystack.includes(token));
      });
    }
  }
  const sort = String(options.query ?? '').toLowerCase();
  if (sort.includes('sort:updated-desc')) items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { items, total: items.length };
}

function parseLabels(value: unknown): PullRequestLabel[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') return { name: item, color: '0969da' };
      if (item && typeof item === 'object') {
        const label = item as { name?: unknown; color?: unknown };
        if (typeof label.name === 'string') return { name: label.name, color: typeof label.color === 'string' ? label.color : '0969da' };
      }
      return null;
    })
    .filter((item): item is PullRequestLabel => item !== null);
}

function ensureOwnerRepo(params: Record<string, unknown>): { owner: string; repo: string } {
  const full = typeof params.repo_full_name === 'string' ? params.repo_full_name : typeof params.repository === 'string' ? params.repository : '';
  const owner = typeof params.owner === 'string' ? params.owner : full.includes('/') ? full.split('/')[0] : '';
  const repo = typeof params.repo === 'string' ? params.repo : full.includes('/') ? full.split('/')[1] : '';
  if (!owner || !repo) throw commandError('Repository owner and name are required.', 'bad_request');
  return { owner, repo };
}

function emit(ctx: CommandContext, type: string, pr: PullRequestDetail): void {
  ctx.broadcast({ type, pullRequest: summarize(pr), repoFullName: pr.repoFullName, number: pr.number });
}

function buildSeed(db: DatabaseSync): void {
  const now = Date.now();
  const iso = (daysAgo: number, hoursAgo = 0): string => new Date(now - daysAgo * 86400000 - hoursAgo * 3600000).toISOString();
  const people = {
    you: { login: 'you', name: 'You', avatarUrl: '' },
    maya: { login: 'maya-chen', name: 'Maya Chen', avatarUrl: '' },
    devon: { login: 'devon-ops', name: 'Devon Ops', avatarUrl: '' },
    copilot: { login: 'copilot-swe-agent', name: 'Copilot', avatarUrl: '', isBot: true },
    reviewer: { login: 'sam-reviewer', name: 'Sam Reviewer', avatarUrl: '' },
  } satisfies Record<string, PullRequestAuthor>;

  const seed: PullRequestDetail[] = [
    {
      number: 482,
      title: 'Add streaming tool call preview in chat panel',
      state: 'open',
      draft: false,
      merged: false,
      htmlUrl: 'https://github.com/github/copilot/pull/482',
      owner: 'github',
      repo: 'copilot',
      repoFullName: 'github/copilot',
      authorLogin: 'you',
      authorAvatarUrl: '',
      headRef: 'feat/stream-tool-preview',
      baseRef: 'main',
      createdAt: iso(3, 4),
      updatedAt: iso(0, 2),
      body: 'Streams partial tool call arguments into the conversation timeline so long-running commands render progressively.\n\n## Summary\n- incremental argument parser\n- collapsed preview row\n- keeps final tool call output unchanged',
      commentsCount: 0,
      changedFiles: 3,
      additions: 184,
      deletions: 22,
      checks: [
        { id: 'c-482-1', name: 'build', state: 'SUCCESS', description: 'build succeeded' },
        { id: 'c-482-2', name: 'typecheck', state: 'SUCCESS', description: 'no type errors' },
        { id: 'c-482-3', name: 'test', state: 'SUCCESS', description: '1321 tests passed' },
      ],
      reviewDecision: 'APPROVED',
      labels: [{ name: 'enhancement', color: 'a2eeef' }],
      assignees: [{ login: 'you', name: 'You', avatarUrl: '' }],
      reviewRequested: false,
      comments: [
        {
          id: 'cm-101',
          commentType: 'issue_comment',
          author: people.maya,
          body: 'Nice improvement. Can we keep the collapsed header height stable while arguments stream in?',
          createdAt: iso(2, 1),
          reactions: { '+1': 2 },
        },
        {
          id: 'rc-102',
          commentType: 'review_comment',
          author: people.reviewer,
          body: 'Consider memoizing the parsed preview so repeated renders do not re-parse the full buffer.',
          createdAt: iso(1, 5),
          path: 'src/features/conversation/ToolCallPreview.tsx',
          line: 64,
          resolved: false,
          replies: [
            {
              id: 'rp-103',
              author: people.you,
              body: 'Added a memo keyed by tool call id and message offset.',
              createdAt: iso(1, 2),
            },
          ],
        },
      ],
      reviews: [
        { id: 'rv-201', author: people.reviewer, state: 'APPROVED', body: 'Looks good to me.', submittedAt: iso(1, 3) },
        { id: 'rv-202', author: people.maya, state: 'COMMENTED', body: 'Left one nit inline.', submittedAt: iso(1, 5) },
      ],
      files: [
        {
          path: 'src/features/conversation/ToolCallPreview.tsx',
          status: 'added',
          additions: 142,
          deletions: 0,
          patch: '@@ -0,0 +1,12 @@\n+export function ToolCallPreview() {\n+  return null;\n+}',
        },
        {
          path: 'src/features/conversation/Timeline.tsx',
          status: 'modified',
          additions: 36,
          deletions: 18,
          patch: '@@ -40,6 +40,9 @@\n-  renderToolCall(entry)\n+  renderToolCall(entry, streamState)',
        },
        { path: 'src/features/conversation/toolCallParser.ts', status: 'modified', additions: 6, deletions: 4 },
      ],
      commits: [
        {
          sha: '4f2a9c1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
          shortSha: '4f2a9c1',
          title: 'Add streaming tool call preview in chat panel',
          author: people.you,
          authoredAt: iso(3, 4),
          additions: 160,
          deletions: 22,
        },
        {
          sha: '8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c',
          shortSha: '8b7c6d5',
          title: 'Memoize parsed preview by tool call id',
          author: people.you,
          authoredAt: iso(1, 2),
          additions: 24,
          deletions: 0,
        },
      ],
      requestedReviewers: [],
      milestone: { number: 3, title: 'Desktop Q4', dueOn: null, state: 'open' },
      linkedIssues: [{ number: 470, title: 'Tool call rows flicker while streaming', state: 'open' }],
      autoMergeRequest: null,
      mergeability: { canMerge: true, blockers: [], mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN' },
      headSha: '8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c',
      baseSha: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
      tour: {
        status: 'ready',
        generatedAt: iso(1, 1),
        sections: [
          {
            id: 'chapter-1',
            title: 'Streaming parser',
            summary: 'Introduces incremental parsing of tool arguments.',
            filePaths: ['src/features/conversation/toolCallParser.ts'],
          },
          {
            id: 'chapter-2',
            title: 'Collapsed preview row',
            summary: 'Renders live argument previews with stable height.',
            filePaths: ['src/features/conversation/ToolCallPreview.tsx'],
          },
        ],
      },
      viewerCanUpdate: true,
    },
    {
      number: 479,
      title: 'Persist pull request review drafts across restarts',
      state: 'open',
      draft: false,
      merged: false,
      htmlUrl: 'https://github.com/github/copilot/pull/479',
      owner: 'github',
      repo: 'copilot',
      repoFullName: 'github/copilot',
      authorLogin: 'maya-chen',
      authorAvatarUrl: '',
      headRef: 'fix/persist-review-drafts',
      baseRef: 'main',
      createdAt: iso(5, 2),
      updatedAt: iso(1),
      body: 'Stores in-progress review bodies in local storage and restores them after relaunching the app.',
      commentsCount: 0,
      changedFiles: 3,
      additions: 97,
      deletions: 15,
      checks: [
        { id: 'c-479-1', name: 'build', state: 'SUCCESS', description: 'build succeeded' },
        { id: 'c-479-2', name: 'typecheck', state: 'FAILURE', description: 'Type error in reviewDraftStore.ts' },
        { id: 'c-479-3', name: 'test', state: 'PENDING', description: 'Waiting to start' },
      ],
      reviewDecision: 'CHANGES_REQUESTED',
      labels: [{ name: 'bug', color: 'd73a4a' }],
      assignees: [{ login: 'maya-chen', name: 'Maya Chen', avatarUrl: '' }],
      reviewRequested: true,
      comments: [
        {
          id: 'rc-110',
          commentType: 'review_comment',
          author: people.reviewer,
          body: 'Restoring the draft should not overwrite newer text typed since the snapshot was saved.',
          createdAt: iso(1, 4),
          path: 'src/stores/reviewDraftStore.ts',
          line: 38,
          resolved: false,
          replies: [],
        },
      ],
      reviews: [
        {
          id: 'rv-210',
          author: people.reviewer,
          state: 'CHANGES_REQUESTED',
          body: 'Please guard against stale snapshots before merging.',
          submittedAt: iso(1, 4),
        },
      ],
      files: [
        { path: 'src/stores/reviewDraftStore.ts', status: 'added', additions: 68, deletions: 0 },
        { path: 'src/features/pullRequests/ReviewComposer.tsx', status: 'modified', additions: 21, deletions: 9 },
        { path: 'src/lib/storage.ts', status: 'modified', additions: 8, deletions: 6 },
      ],
      commits: [
        {
          sha: '9c8b7a6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b',
          shortSha: '9c8b7a6',
          title: 'Persist review drafts across restarts',
          author: people.maya,
          authoredAt: iso(5, 2),
          additions: 97,
          deletions: 15,
        },
      ],
      requestedReviewers: [people.reviewer],
      milestone: null,
      linkedIssues: [{ number: 441, title: 'Review draft disappears after app restart', state: 'open' }],
      autoMergeRequest: null,
      mergeability: { canMerge: false, blockers: ['required_checks_failed', 'changes_requested'], mergeable: 'MERGEABLE', mergeStateStatus: 'BLOCKED' },
      headSha: '9c8b7a6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b',
      baseSha: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
      tour: null,
      viewerCanUpdate: true,
    },
    {
      number: 472,
      title: 'Draft: Rework merge queue status badges',
      state: 'draft',
      draft: true,
      merged: false,
      htmlUrl: 'https://github.com/github/copilot/pull/472',
      owner: 'github',
      repo: 'copilot',
      repoFullName: 'github/copilot',
      authorLogin: 'devon-ops',
      authorAvatarUrl: '',
      headRef: 'draft/merge-queue-badges',
      baseRef: 'main',
      createdAt: iso(6),
      updatedAt: iso(2, 3),
      body: 'Draft exploration for compact merge queue status badges.',
      commentsCount: 0,
      changedFiles: 1,
      additions: 44,
      deletions: 1,
      checks: [
        { id: 'c-472-1', name: 'build', state: 'SUCCESS', description: 'build succeeded' },
        { id: 'c-472-2', name: 'lint', state: 'SKIPPED', description: 'Skipped for draft' },
      ],
      reviewDecision: null,
      labels: [],
      assignees: [],
      reviewRequested: false,
      comments: [],
      reviews: [],
      files: [{ path: 'src/features/pullRequests/MergeQueueBadge.tsx', status: 'added', additions: 44, deletions: 1 }],
      commits: [
        {
          sha: '7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b',
          shortSha: '7a6b5c4',
          title: 'Rework merge queue status badges',
          author: people.devon,
          authoredAt: iso(6),
        },
      ],
      requestedReviewers: [],
      milestone: null,
      linkedIssues: [],
      autoMergeRequest: null,
      mergeability: { canMerge: false, blockers: ['draft'], mergeable: 'MERGEABLE', mergeStateStatus: 'BLOCKED' },
      headSha: '7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b',
      baseSha: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
      tour: null,
      viewerCanUpdate: true,
    },
    {
      number: 468,
      title: 'Fix diff hunk header alignment',
      state: 'merged',
      draft: false,
      merged: true,
      htmlUrl: 'https://github.com/github/copilot/pull/468',
      owner: 'github',
      repo: 'copilot',
      repoFullName: 'github/copilot',
      authorLogin: 'you',
      authorAvatarUrl: '',
      headRef: 'fix/diff-hunk-header',
      baseRef: 'main',
      createdAt: iso(9),
      updatedAt: iso(4),
      body: 'Aligns hunk headers with the split diff grid columns.',
      commentsCount: 0,
      changedFiles: 2,
      additions: 12,
      deletions: 12,
      checks: [
        { id: 'c-468-1', name: 'build', state: 'SUCCESS' },
        { id: 'c-468-2', name: 'test', state: 'SUCCESS' },
      ],
      reviewDecision: 'APPROVED',
      labels: [{ name: 'ui', color: '5319e7' }],
      assignees: [],
      reviewRequested: false,
      comments: [
        {
          id: 'cm-120',
          commentType: 'issue_comment',
          author: people.reviewer,
          body: 'Merged. Thanks!',
          createdAt: iso(4),
        },
      ],
      reviews: [{ id: 'rv-220', author: people.reviewer, state: 'APPROVED', body: '', submittedAt: iso(4, 1) }],
      files: [
        { path: 'src/features/diff/HunkHeader.tsx', status: 'modified', additions: 8, deletions: 8 },
        { path: 'src/styles/diff.css', status: 'modified', additions: 4, deletions: 4 },
      ],
      commits: [
        {
          sha: '2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c',
          shortSha: '2b3c4d5',
          title: 'Align diff hunk headers',
          author: people.you,
          authoredAt: iso(9),
        },
      ],
      requestedReviewers: [],
      milestone: null,
      linkedIssues: [],
      autoMergeRequest: null,
      mergeability: { canMerge: false, blockers: [], mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN' },
      mergedAt: iso(4),
      closedAt: iso(4),
      mergedBy: people.reviewer,
      headSha: '2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c',
      baseSha: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
      tour: null,
      viewerCanUpdate: false,
    },
    {
      number: 455,
      title: 'Improve checks pill accessibility labels',
      state: 'closed',
      draft: false,
      merged: false,
      htmlUrl: 'https://github.com/github/copilot/pull/455',
      owner: 'github',
      repo: 'copilot',
      repoFullName: 'github/copilot',
      authorLogin: 'devon-ops',
      authorAvatarUrl: '',
      headRef: 'chore/checks-pill-a11y',
      baseRef: 'main',
      createdAt: iso(12),
      updatedAt: iso(8),
      body: 'Adds explicit aria labels to the checks pill states.',
      commentsCount: 0,
      changedFiles: 1,
      additions: 18,
      deletions: 6,
      checks: [
        { id: 'c-455-1', name: 'build', state: 'SUCCESS' },
        { id: 'c-455-2', name: 'a11y', state: 'FAILURE', description: 'Contrast ratio check' },
      ],
      reviewDecision: 'CHANGES_REQUESTED',
      labels: [{ name: 'accessibility', color: '0e8a16' }],
      assignees: [],
      reviewRequested: false,
      comments: [
        {
          id: 'cm-130',
          commentType: 'issue_comment',
          author: people.reviewer,
          body: 'Closing in favor of #482 which folds this into the status icon work.',
          createdAt: iso(8),
        },
      ],
      reviews: [{ id: 'rv-230', author: people.reviewer, state: 'CHANGES_REQUESTED', body: 'Contrast still fails.', submittedAt: iso(9) }],
      files: [{ path: 'src/features/pullRequests/ChecksPill.tsx', status: 'modified', additions: 18, deletions: 6 }],
      commits: [
        {
          sha: '3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d',
          shortSha: '3c4d5e6',
          title: 'Improve checks pill accessibility labels',
          author: people.devon,
          authoredAt: iso(12),
        },
      ],
      requestedReviewers: [],
      milestone: null,
      linkedIssues: [],
      autoMergeRequest: null,
      mergeability: { canMerge: false, blockers: [], mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' },
      mergedAt: null,
      closedAt: iso(8),
      mergedBy: null,
      headSha: '3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d',
      baseSha: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
      tour: null,
      viewerCanUpdate: false,
    },
    {
      number: 201,
      title: 'Show inline review threads in conversation timeline',
      state: 'open',
      draft: false,
      merged: false,
      htmlUrl: 'https://github.com/microsoft/vscode/pull/201',
      owner: 'microsoft',
      repo: 'vscode',
      repoFullName: 'microsoft/vscode',
      authorLogin: 'sam-reviewer',
      authorAvatarUrl: '',
      headRef: 'feat/inline-review-threads',
      baseRef: 'main',
      createdAt: iso(2),
      updatedAt: iso(0, 6),
      body: 'Surfaces unresolved review threads directly in the timeline with resolve and reply actions.',
      commentsCount: 0,
      changedFiles: 2,
      additions: 210,
      deletions: 31,
      checks: [
        { id: 'c-201-1', name: 'build', state: 'SUCCESS' },
        { id: 'c-201-2', name: 'test', state: 'PENDING', description: 'Running unit tests' },
        { id: 'c-201-3', name: 'lint', state: 'ACTION_REQUIRED', description: 'Workflow approval required' },
      ],
      reviewDecision: 'REVIEW_REQUIRED',
      labels: [{ name: 'review', color: 'fbca04' }],
      assignees: [{ login: 'sam-reviewer', name: 'Sam Reviewer', avatarUrl: '' }],
      reviewRequested: true,
      comments: [
        {
          id: 'rc-140',
          commentType: 'review_comment',
          author: people.maya,
          body: 'Resolved threads should collapse under an "Expand resolved thread" control.',
          createdAt: iso(0, 7),
          path: 'src/features/pullRequests/ReviewThread.tsx',
          line: 91,
          resolved: true,
          replies: [],
        },
        {
          id: 'rc-141',
          commentType: 'review_comment',
          author: people.devon,
          body: 'What happens when the diff is outdated?',
          createdAt: iso(0, 5),
          path: 'src/features/pullRequests/ReviewThread.tsx',
          line: 110,
          resolved: false,
          outdated: true,
          replies: [],
        },
      ],
      reviews: [],
      files: [
        { path: 'src/features/pullRequests/ReviewThread.tsx', status: 'added', additions: 170, deletions: 0 },
        { path: 'src/features/pullRequests/PullDetailPage.tsx', status: 'modified', additions: 40, deletions: 31 },
      ],
      commits: [
        {
          sha: '5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f',
          shortSha: '5e6f7a8',
          title: 'Show inline review threads in conversation timeline',
          author: people.reviewer,
          authoredAt: iso(2),
        },
      ],
      requestedReviewers: [people.you],
      milestone: null,
      linkedIssues: [{ number: 188, title: 'Review threads are hard to find in long PRs', state: 'open' }],
      autoMergeRequest: null,
      mergeability: { canMerge: false, blockers: ['required_checks_pending', 'missing_approvals'], mergeable: 'MERGEABLE', mergeStateStatus: 'BLOCKED' },
      headSha: '5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f',
      baseSha: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b',
      tour: null,
      viewerCanUpdate: false,
    },
  ];

  for (const pr of seed) {
    recomputeMergeability(pr);
    writeRecord(db, pr);
  }
}

type Handler = (params: Record<string, unknown>, ctx: CommandContext) => unknown;

export function registerCommands(registry: CommandRegistry, deps: { db: DatabaseSync; broadcast: (payload: unknown) => void }): void {
  const { db } = deps;
  const existing = db.prepare(`SELECT COUNT(*) AS count FROM records WHERE collection = ?`).get(COLLECTION) as { count: number };
  if (Number(existing?.count ?? 0) === 0) buildSeed(db);

  const list: Handler = (params, ctx) => {
    ctx.send({ type: 'pulls_list_loading' });
    return listPullRequests(db, params);
  };

  const get: Handler = (params) => findPullRequest(db, params);

  const create: Handler = (params, ctx) => {
    const { owner, repo } = ensureOwnerRepo(params);
    const title = String(params.title ?? '').trim();
    if (!title) throw commandError('Pull request title is required.', 'bad_request');
    const headRef = String(params.head_ref ?? params.headRef ?? '').trim() || 'feature';
    const baseRef = String(params.base_ref ?? params.baseRef ?? '').trim() || 'main';
    const all = readAll(db);
    const number = all.reduce((max, pr) => Math.max(max, pr.number), 0) + 1;
    const draft = params.draft === true;
    const now = new Date().toISOString();
    const reviewers: PullRequestAuthor[] = Array.isArray(params.reviewers)
      ? params.reviewers.map((login) => ({ login: String(login), name: String(login), avatarUrl: '' }))
      : [];
    const labels = parseLabels(params.labels);
    const pr: PullRequestDetail = {
      number,
      title,
      state: draft ? 'draft' : 'open',
      draft,
      merged: false,
      htmlUrl: `https://github.com/${owner}/${repo}/pull/${number}`,
      owner,
      repo,
      repoFullName: `${owner}/${repo}`,
      authorLogin: VIEWER.login,
      authorAvatarUrl: VIEWER.avatarUrl,
      headRef,
      baseRef,
      createdAt: now,
      updatedAt: now,
      body: String(params.body ?? ''),
      commentsCount: 0,
      changedFiles: 0,
      additions: 0,
      deletions: 0,
      checks: [],
      reviewDecision: reviewers.length > 0 ? 'REVIEW_REQUIRED' : null,
      labels,
      assignees: [],
      reviewRequested: reviewers.length > 0,
      comments: [],
      reviews: [],
      files: [],
      commits: [],
      requestedReviewers: reviewers,
      milestone: null,
      linkedIssues: [],
      autoMergeRequest: null,
      mergeability: { canMerge: !draft, blockers: draft ? ['draft'] : [], mergeable: 'MERGEABLE', mergeStateStatus: draft ? 'BLOCKED' : 'CLEAN' },
      headSha: randomUUID().replace(/-/g, '').padEnd(40, '0').slice(0, 40),
      baseSha: randomUUID().replace(/-/g, '').padEnd(40, '0').slice(0, 40),
      tour: null,
      viewerCanUpdate: true,
    };
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, 'pull_request_created', pr);
    emit(ctx, 'pr_created', pr);
    return pr;
  };

  const update: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const title = params.title;
    const body = params.body;
    const expectedTitle = params.expected_title ?? params.expectedTitle;
    if (typeof title === 'string') {
      if (typeof expectedTitle === 'string' && expectedTitle !== pr.title) {
        throw commandError('Pull request change needs confirmation', 'conflict');
      }
      pr.title = title.trim() || pr.title;
    }
    if (typeof body === 'string') pr.body = body;
    if (Array.isArray(params.labels)) pr.labels = parseLabels(params.labels);
    if (typeof params.draft === 'boolean') {
      pr.draft = params.draft;
      pr.state = params.draft ? 'draft' : pr.state === 'draft' ? 'open' : pr.state;
    }
    if (params.state !== undefined) pr.state = normalizeState(params.state);
    pr.updatedAt = new Date().toISOString();
    recomputeMergeability(pr);
    writeRecord(db, pr);
    if (typeof title === 'string') emit(ctx, 'pull_request_title_updated', pr);
    if (typeof body === 'string') emit(ctx, 'pull_request_body_updated', pr);
    return pr;
  };

  const updateTitle: Handler = (params, ctx) => update({ ...params, title: params.title }, ctx);
  const updateBody: Handler = (params, ctx) => update({ ...params, body: params.body }, ctx);

  const close: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    if (pr.state === 'merged') throw commandError('Pull request is already merged.', 'conflict');
    pr.state = 'closed';
    pr.closedAt = new Date().toISOString();
    pr.updatedAt = pr.closedAt;
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, 'pull_request_closed', pr);
    return pr;
  };

  const reopen: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    if (pr.merged) throw commandError('Merged pull requests cannot be reopened.', 'conflict');
    pr.state = 'open';
    pr.closedAt = null;
    pr.updatedAt = new Date().toISOString();
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, 'pull_request_reopened', pr);
    return pr;
  };

  const merge: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    if (pr.state === 'merged') throw commandError('Pull request is already merged.', 'conflict');
    if (pr.state === 'closed') throw commandError('Pull request is closed. Reopen it before merging.', 'conflict');
    const blockers = params.bypass_rules === true ? [] : pullRequestMergeBlockers(pr);
    if (blockers.length > 0) throw commandError(`Merge blocked: ${blockers.join(', ')}`, 'merge_blocked');
    const methodRaw = String(params.method ?? 'merge').toLowerCase();
    const method: PullRequestMergeMethod = methodRaw === 'squash' || methodRaw === 'rebase' ? methodRaw : 'merge';
    const now = new Date().toISOString();
    const commitTitle = typeof params.commit_title === 'string' && params.commit_title.trim() ? params.commit_title.trim() : `${pr.title} (#${pr.number})`;
    const commitMessage = typeof params.commit_message === 'string' ? params.commit_message : '';
    pr.state = 'merged';
    pr.merged = true;
    pr.mergedAt = now;
    pr.closedAt = now;
    pr.mergedBy = VIEWER;
    pr.updatedAt = now;
    pr.comments = [
      ...pr.comments,
      {
        id: `cm-${randomUUID().slice(0, 8)}`,
        commentType: 'issue_comment',
        author: VIEWER,
        body: `Merged using the ${method} method.\n\n${commitTitle}${commitMessage ? `\n\n${commitMessage}` : ''}`,
        createdAt: now,
      },
    ];
    pr.commits = [
      ...pr.commits,
      {
        sha: randomUUID().replace(/-/g, '').padEnd(40, '0').slice(0, 40),
        shortSha: randomUUID().slice(0, 8),
        title: commitTitle,
        author: VIEWER,
        authoredAt: now,
        additions: pr.additions,
        deletions: pr.deletions,
      },
    ];
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, 'pull_request_merged', pr);
    emit(ctx, 'pr_merged', pr);
    return pr;
  };

  const setDraftState = (draft: boolean): Handler => (params, ctx) => {
    const pr = findPullRequest(db, params);
    if (pr.state === 'merged' || pr.state === 'closed') throw commandError('Pull request is not open.', 'conflict');
    pr.draft = draft;
    pr.state = draft ? 'draft' : 'open';
    pr.updatedAt = new Date().toISOString();
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, draft ? 'pr_converted_to_draft' : 'pr_marked_ready', pr);
    return pr;
  };

  const submitReview: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    if (pr.state === 'merged' || pr.state === 'closed') throw commandError('Pull request is not open for review.', 'conflict');
    const verdict = normalizeVerdict(params.verdict ?? params.event);
    const state = verdictToReviewState(verdict);
    const body = String(params.body ?? '').trim();
    const now = new Date().toISOString();
    const review: PullRequestReview = {
      id: `rv-${randomUUID().slice(0, 8)}`,
      author: VIEWER,
      state,
      body,
      submittedAt: now,
    };
    pr.reviews = [...pr.reviews, review];
    if (body) {
      pr.comments = [
        ...pr.comments,
        {
          id: `cm-${randomUUID().slice(0, 8)}`,
          commentType: 'issue_comment',
          author: VIEWER,
          body,
          createdAt: now,
          reviewState: state,
        },
      ];
    }
    if (state === 'APPROVED') {
      pr.reviewDecision = pr.reviewDecision === 'CHANGES_REQUESTED' ? 'CHANGES_REQUESTED' : 'APPROVED';
      pr.requestedReviewers = pr.requestedReviewers.filter((reviewer) => reviewer.login !== VIEWER.login);
    } else if (state === 'CHANGES_REQUESTED') {
      pr.reviewDecision = 'CHANGES_REQUESTED';
    } else if (!pr.reviewDecision) {
      pr.reviewDecision = 'REVIEW_REQUIRED';
    }
    pr.updatedAt = now;
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, 'pull_request_review_updated', pr);
    emit(ctx, 'pr_review_submitted', pr);
    return pr;
  };

  const addComment: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const body = String(params.body ?? params.comment ?? '').trim();
    if (!body) throw commandError('Comment body is required.', 'bad_request');
    const now = new Date().toISOString();
    const path = typeof params.path === 'string' ? params.path : typeof params.file_path === 'string' ? params.file_path : undefined;
    const line = params.line !== undefined ? Number(params.line) : undefined;
    const isReviewComment = typeof path === 'string' && path.length > 0;
    const comment: PullRequestComment = {
      id: `${isReviewComment ? 'rc' : 'cm'}-${randomUUID().slice(0, 8)}`,
      commentType: isReviewComment ? 'review_comment' : 'issue_comment',
      author: VIEWER,
      body,
      createdAt: now,
      ...(isReviewComment ? { path, line, resolved: false, replies: [] } : {}),
    };
    pr.comments = [...pr.comments, comment];
    pr.updatedAt = now;
    writeRecord(db, pr);
    emit(ctx, 'pr_comment_added', pr);
    emit(ctx, 'pull_request_review_comment_updated', pr);
    return comment;
  };

  const replyToComment: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const parentId = String(params.comment_id ?? params.parent_id ?? params.id ?? '');
    const body = String(params.body ?? '').trim();
    if (!body) throw commandError('Reply body is required.', 'bad_request');
    const parent = pr.comments.find((comment) => comment.id === parentId);
    if (!parent) throw commandError('Review comment not found.', 'not_found');
    const now = new Date().toISOString();
    const reply = { id: `rp-${randomUUID().slice(0, 8)}`, author: VIEWER, body, createdAt: now };
    parent.replies = [...(parent.replies ?? []), reply];
    pr.updatedAt = now;
    writeRecord(db, pr);
    emit(ctx, 'pull_request_review_reply_created', pr);
    return reply;
  };

  const updateComment: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const commentId = String(params.comment_id ?? params.id ?? '');
    const body = String(params.body ?? '').trim();
    if (!body) throw commandError('Comment body is required.', 'bad_request');
    const comment = pr.comments.find((item) => item.id === commentId);
    if (!comment) throw commandError('Comment not found.', 'not_found');
    if (comment.author.login !== VIEWER.login) throw commandError('You can only edit your own comments.', 'forbidden');
    comment.body = body;
    comment.updatedAt = new Date().toISOString();
    pr.updatedAt = comment.updatedAt;
    writeRecord(db, pr);
    emit(ctx, 'pull_request_review_comment_updated', pr);
    return comment;
  };

  const deleteComment: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const commentId = String(params.comment_id ?? params.id ?? '');
    const comment = pr.comments.find((item) => item.id === commentId);
    if (!comment) throw commandError('Comment not found.', 'not_found');
    if (comment.author.login !== VIEWER.login) throw commandError('You can only delete your own comments.', 'forbidden');
    pr.comments = pr.comments.filter((item) => item.id !== commentId);
    pr.updatedAt = new Date().toISOString();
    writeRecord(db, pr);
    emit(ctx, 'pull_request_review_comment_deleted', pr);
    return { id: commentId, deleted: true };
  };

  const resolveThread: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const commentId = String(params.comment_id ?? params.id ?? '');
    const comment = pr.comments.find((item) => item.id === commentId);
    if (!comment) throw commandError('Review comment not found.', 'not_found');
    comment.resolved = params.resolved === undefined ? true : params.resolved === true;
    pr.updatedAt = new Date().toISOString();
    writeRecord(db, pr);
    emit(ctx, 'review_thread_state_updated', pr);
    return comment;
  };

  const setReviewers: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const raw = Array.isArray(params.reviewers) ? params.reviewers : [];
    pr.requestedReviewers = raw.map((item) => {
      if (typeof item === 'string') return { login: item, name: item, avatarUrl: '' };
      const person = item as { login?: unknown; name?: unknown; avatarUrl?: unknown };
      return {
        login: String(person.login ?? ''),
        name: typeof person.name === 'string' ? person.name : undefined,
        avatarUrl: typeof person.avatarUrl === 'string' ? person.avatarUrl : undefined,
      };
    }).filter((person) => person.login.length > 0);
    pr.reviewRequested = pr.requestedReviewers.length > 0;
    if (pr.reviewRequested && pr.reviewDecision === null) pr.reviewDecision = 'REVIEW_REQUIRED';
    pr.updatedAt = new Date().toISOString();
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, 'pull_request_reviewers_updated', pr);
    return pr;
  };

  const setAutoMerge: Handler = (params, ctx) => {
    const pr = findPullRequest(db, params);
    const enabled = params.enabled === undefined ? true : params.enabled === true;
    if (pr.state === 'merged' || pr.state === 'closed') throw commandError('Pull request is not open.', 'conflict');
    const methodRaw = String(params.method ?? 'merge').toLowerCase();
    pr.autoMergeRequest = enabled
      ? {
          enabledBy: VIEWER,
          mergeMethod: methodRaw === 'squash' || methodRaw === 'rebase' ? methodRaw : 'merge',
          enabledAt: new Date().toISOString(),
        }
      : null;
    pr.updatedAt = new Date().toISOString();
    writeRecord(db, pr);
    emit(ctx, enabled ? 'auto_merge_enabled' : 'auto_merge_disabled', pr);
    return pr;
  };

  const files: Handler = (params) => findPullRequest(db, params).files;
  const commits: Handler = (params) => findPullRequest(db, params).commits;
  const inlineComments: Handler = (params) => findPullRequest(db, params).comments.filter((comment) => comment.commentType === 'review_comment');

  const register = (type: string, handler: Handler): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  register('pulls_list', list);
  register('list_pull_requests', list);
  register('list_inbox_prs', (params, ctx) => {
    const response = listPullRequests(db, { ...params, state: params.state ?? 'open' });
    return { items: response.items, total: response.total };
  });
  register('pulls_get', get);
  register('pull_request_full', get);
  register('get_pull_request', get);
  register('pulls_create', create);
  register('create_pull_request', create);
  register('pulls_update', update);
  register('update_pull_request_title', updateTitle);
  register('update_pull_request_body', updateBody);
  register('pulls_close', close);
  register('close_pull_request', close);
  register('pulls_reopen', reopen);
  register('reopen_pull_request', reopen);
  register('pulls_merge', merge);
  register('merge_pull_request', merge);
  register('merge_pull_request_by_ref', merge);
  register('pulls_review', submitReview);
  register('submit_pr_review', submitReview);
  register('submit_direct_pr_review', submitReview);
  register('pulls_add_comment', addComment);
  register('add_pr_review_comment', addComment);
  register('pulls_reply_comment', replyToComment);
  register('create_pull_request_review_reply', replyToComment);
  register('pulls_update_comment', updateComment);
  register('update_pull_request_review_comment', updateComment);
  register('edit_pr_review_comment', updateComment);
  register('pulls_delete_comment', deleteComment);
  register('delete_pull_request_review_comment', deleteComment);
  register('pulls_resolve_thread', resolveThread);
  register('resolve_review_thread', resolveThread);
  register('set_pull_request_reviewers', setReviewers);
  register('convert_pr_to_draft', setDraftState(true));
  register('mark_pr_ready_for_review', setDraftState(false));
  register('set_auto_merge', setAutoMerge);
  register('enable_auto_merge', (params, ctx) => setAutoMerge({ ...params, enabled: true }, ctx));
  register('disable_auto_merge', (params, ctx) => setAutoMerge({ ...params, enabled: false }, ctx));
  register('get_pull_request_files', files);
  register('get_pull_request_commits', commits);
  register('get_inline_review_comments', inlineComments);
  register('rerequest_pull_request_review', (params, ctx) => {
    const pr = findPullRequest(db, params);
    const login = String(params.reviewer ?? params.login ?? '');
    if (login) pr.requestedReviewers = pr.requestedReviewers.some((person) => person.login === login) ? pr.requestedReviewers : [...pr.requestedReviewers, { login, name: login, avatarUrl: '' }];
    pr.reviewRequested = pr.requestedReviewers.length > 0;
    pr.updatedAt = new Date().toISOString();
    writeRecord(db, pr);
    emit(ctx, 'pull_request_reviewers_updated', pr);
    return pr;
  });
  register('dismiss_pull_request_review', (params, ctx) => {
    const pr = findPullRequest(db, params);
    const reviewId = String(params.review_id ?? params.id ?? '');
    const review = pr.reviews.find((item) => item.id === reviewId);
    if (review) {
      review.state = 'DISMISSED';
      if (pr.reviewDecision === 'CHANGES_REQUESTED') pr.reviewDecision = pr.requestedReviewers.length > 0 ? 'REVIEW_REQUIRED' : null;
    }
    pr.updatedAt = new Date().toISOString();
    recomputeMergeability(pr);
    writeRecord(db, pr);
    emit(ctx, 'pull_request_review_dismissed', pr);
    return pr;
  });
}

export default registerCommands;
