import type { DatabaseSync } from 'node:sqlite';
import type { CommandContext, CommandHandler, CommandRegistry } from '../registry';
import { getGithubClient, type GithubClient } from '../github/client';
import {
  DOTCOM_HOST,
  GithubApiError,
  buildGraphqlUrl,
  type GithubQuery,
} from '../../../shared/src/domain/github';
import {
  summarizePullRequestChecks,
  type PullRequestAuthor,
  type PullRequestCheck,
  type PullRequestCheckState,
  type PullRequestComment,
  type PullRequestCommit,
  type PullRequestDetail,
  type PullRequestFile,
  type PullRequestFileStatus,
  type PullRequestLabel,
  type PullRequestMergeMethod,
  type PullRequestReview,
  type PullRequestReviewState,
  type PullRequestReviewVerdict,
  type PullRequestState,
  type PullRequestSummary,
} from '../../../shared/src/domain/pullRequests';

type RawRecord = Record<string, unknown>;

const UNKNOWN_AUTHOR: PullRequestAuthor = { login: 'ghost', avatarUrl: '' };
const MAX_PER_PAGE = 100;
const DEFAULT_PER_PAGE = 50;
const REVIEW_STATES: ReadonlySet<string> = new Set(['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED', 'PENDING']);
const CHECK_CONCLUSIONS: Record<string, PullRequestCheckState> = {
  success: 'SUCCESS',
  failure: 'FAILURE',
  neutral: 'NEUTRAL',
  cancelled: 'CANCELLED',
  skipped: 'SKIPPED',
  timed_out: 'ERROR',
  action_required: 'ACTION_REQUIRED',
  startup_failure: 'FAILURE',
  stale: 'SKIPPED',
};
const STATUS_CONTEXT_STATES: Record<string, PullRequestCheckState> = {
  success: 'SUCCESS',
  failure: 'FAILURE',
  error: 'ERROR',
  pending: 'PENDING',
  expected: 'EXPECTED',
};

function commandError(message: string, code: string): Error & { code: string; data: null } {
  const error = new Error(message) as Error & { code: string; data: null };
  error.code = code;
  error.data = null;
  return error;
}

function asRecord(value: unknown): RawRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as RawRecord) : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function rawStr(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function num(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}

function idString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function repoPath(owner: string, repo: string): string {
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

async function optional<T>(loader: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await loader();
  } catch (error) {
    if (error instanceof GithubApiError && error.code === 'github_unauthorized') throw error;
    return fallback;
  }
}

function parseScopedRepo(params: RawRecord): { owner: string; repo: string } | null {
  const full = str(params.repo_full_name) ?? str(params.repoFullName) ?? str(params.repository);
  if (full?.includes('/')) {
    const [owner, repo] = full.split('/');
    if (owner && repo) return { owner, repo };
  }
  let owner = str(params.owner);
  let repo = str(params.repo);
  if (!owner && repo?.includes('/')) {
    const [splitOwner, splitRepo] = repo.split('/');
    if (splitOwner && splitRepo) {
      owner = splitOwner;
      repo = splitRepo;
    }
  }
  if (owner && repo) return { owner, repo };
  if (!owner && !repo) return null;
  throw commandError('Repository owner and name are required.', 'bad_request');
}

function parseRef(params: RawRecord): { owner: string; repo: string; number: number } {
  const id = str(params.id);
  if (id && id.includes('#') && id.includes('/')) {
    const [repoPart, numberPart] = id.split('#');
    const [owner, repo] = repoPart.split('/');
    const parsedNumber = Number(numberPart);
    if (owner && repo && Number.isInteger(parsedNumber) && parsedNumber > 0) {
      return { owner, repo, number: parsedNumber };
    }
  }
  const scoped = parseScopedRepo(params);
  if (!scoped) throw commandError('Repository owner and name are required.', 'bad_request');
  const number = Number(params.number ?? params.pull_number ?? params.pr_number ?? params.issue_number);
  if (!Number.isInteger(number) || number <= 0) throw commandError('A pull request number is required.', 'bad_request');
  return { ...scoped, number };
}

function listLimit(params: RawRecord): number {
  const raw = num(params.limit);
  if (raw === undefined || raw <= 0) return DEFAULT_PER_PAGE;
  return Math.min(Math.floor(raw), MAX_PER_PAGE);
}

function normalizeListState(value: unknown): 'open' | 'closed' | 'merged' | 'all' | 'draft' {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'closed' || raw === 'merged' || raw === 'all' || raw === 'draft') return raw;
  return 'open';
}

function normalizeVerdict(value: unknown): PullRequestReviewVerdict {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'approve' || raw === 'approved') return 'APPROVE';
  if (raw === 'request_changes' || raw === 'changes_requested' || raw === 'request-changes') return 'REQUEST_CHANGES';
  return 'COMMENT';
}

function mapUser(value: unknown): PullRequestAuthor | null {
  const record = asRecord(value);
  if (!record) return null;
  const login = str(record.login);
  if (!login) return null;
  const author: PullRequestAuthor = { login, avatarUrl: rawStr(record.avatar_url) };
  const name = str(record.name);
  if (name) author.name = name;
  if (record.type === 'Bot') author.isBot = true;
  return author;
}

function mapPeople(value: unknown): PullRequestAuthor[] {
  return asArray(value)
    .map(mapUser)
    .filter((person): person is PullRequestAuthor => person !== null);
}

function mapLabels(value: unknown): PullRequestLabel[] {
  const labels: PullRequestLabel[] = [];
  for (const item of asArray(value)) {
    const record = asRecord(item);
    const name = str(record?.name);
    if (!name) continue;
    const color = rawStr(record?.color).replace(/^#/, '') || '0969da';
    labels.push({ name, color });
  }
  return labels;
}

function deriveOwnerRepo(pull: RawRecord): { owner: string; repo: string } {
  for (const side of [asRecord(asRecord(pull.base)?.repo), asRecord(asRecord(pull.head)?.repo)]) {
    const fullName = str(side?.full_name);
    if (fullName?.includes('/')) {
      const [owner, repo] = fullName.split('/');
      if (owner && repo) return { owner, repo };
    }
  }
  const repositoryUrl = str(pull.repository_url);
  if (repositoryUrl) {
    const parts = repositoryUrl.replace(/\/+$/, '').split('/');
    const owner = parts[parts.length - 2];
    const repo = parts[parts.length - 1];
    if (owner && repo) return { owner, repo };
  }
  const htmlUrl = str(pull.html_url) ?? '';
  const match = /^https?:\/\/[^/]+\/([^/]+)\/([^/]+)\/(?:pull|issues)\/\d+/.exec(htmlUrl);
  if (match) return { owner: match[1], repo: match[2] };
  return { owner: 'unknown', repo: 'unknown' };
}

function mapState(pull: RawRecord): { state: PullRequestState; draft: boolean; merged: boolean } {
  const pullRequestBlock = asRecord(pull.pull_request);
  const mergedAt = str(pull.merged_at) ?? str(pullRequestBlock?.merged_at);
  const merged = Boolean(mergedAt) || pull.merged === true;
  const draft = pull.draft === true;
  const rawState = (str(pull.state) ?? 'open').toLowerCase();
  if (merged) return { state: 'merged', draft: false, merged: true };
  if (rawState === 'closed') return { state: 'closed', draft, merged: false };
  if (draft) return { state: 'draft', draft: true, merged: false };
  return { state: 'open', draft: false, merged: false };
}

function mapSummary(raw: unknown): PullRequestSummary | null {
  const pull = asRecord(raw);
  if (!pull) return null;
  const number = num(pull.number);
  const title = str(pull.title);
  if (!number || !Number.isInteger(number) || number <= 0 || !title) return null;
  const { owner, repo } = deriveOwnerRepo(pull);
  const { state, draft, merged } = mapState(pull);
  const author = mapUser(pull.user);
  const head = asRecord(pull.head);
  const base = asRecord(pull.base);
  const requestedReviewers = mapPeople(pull.requested_reviewers);
  return {
    number,
    title,
    state,
    draft,
    merged,
    htmlUrl: str(pull.html_url) ?? `https://github.com/${owner}/${repo}/pull/${number}`,
    owner,
    repo,
    repoFullName: `${owner}/${repo}`,
    authorLogin: author?.login ?? 'unknown',
    authorAvatarUrl: author?.avatarUrl ?? '',
    headRef: str(head?.ref) ?? '',
    baseRef: str(base?.ref) ?? '',
    createdAt: str(pull.created_at) ?? '',
    updatedAt: str(pull.updated_at) ?? str(pull.created_at) ?? '',
    commentsCount: num(pull.comments) ?? num(pull.comments_count) ?? 0,
    changedFiles: num(pull.changed_files) ?? 0,
    additions: num(pull.additions) ?? 0,
    deletions: num(pull.deletions) ?? 0,
    checks: [],
    reviewDecision: null,
    labels: mapLabels(pull.labels),
    assignees: mapPeople(pull.assignees),
    reviewRequested: requestedReviewers.length > 0,
  };
}

function isSummary(item: PullRequestSummary | null): item is PullRequestSummary {
  return item !== null;
}

function filterByState(items: PullRequestSummary[], state: 'open' | 'closed' | 'merged' | 'all' | 'draft'): PullRequestSummary[] {
  switch (state) {
    case 'open':
      return items.filter((item) => item.state === 'open' || item.state === 'draft' || item.state === 'queued');
    case 'draft':
      return items.filter((item) => item.draft || item.state === 'draft');
    case 'closed':
      return items.filter((item) => item.state === 'closed');
    case 'merged':
      return items.filter((item) => item.state === 'merged');
    default:
      return items;
  }
}

function mapFile(raw: unknown): PullRequestFile | null {
  const record = asRecord(raw);
  if (!record) return null;
  const path = str(record.filename) ?? str(record.path);
  if (!path) return null;
  const rawStatus = (str(record.status) ?? 'modified').toLowerCase();
  const status: PullRequestFileStatus = rawStatus === 'added' ? 'added' : rawStatus === 'removed' ? 'removed' : rawStatus === 'renamed' ? 'renamed' : 'modified';
  const file: PullRequestFile = {
    path,
    status,
    additions: num(record.additions) ?? 0,
    deletions: num(record.deletions) ?? 0,
  };
  if (typeof record.patch === 'string') file.patch = record.patch;
  return file;
}

function mapReview(raw: unknown): PullRequestReview | null {
  const record = asRecord(raw);
  if (!record) return null;
  const id = idString(record.id);
  if (!id) return null;
  const rawState = (str(record.state) ?? '').toUpperCase();
  return {
    id,
    author: mapUser(record.user) ?? UNKNOWN_AUTHOR,
    state: (REVIEW_STATES.has(rawState) ? rawState : 'COMMENTED') as PullRequestReviewState,
    body: rawStr(record.body),
    submittedAt: str(record.submitted_at) ?? str(record.created_at) ?? '',
  };
}

function mapReactions(value: unknown): Record<string, number> | undefined {
  const record = asRecord(value);
  if (!record) return undefined;
  const reactions: Record<string, number> = {};
  for (const [key, amount] of Object.entries(record)) {
    if (key === 'url' || key === 'total_count') continue;
    const count = num(amount);
    if (count !== undefined && count > 0) reactions[key] = count;
  }
  return Object.keys(reactions).length > 0 ? reactions : undefined;
}

function mapIssueComment(raw: unknown): PullRequestComment | null {
  const record = asRecord(raw);
  if (!record) return null;
  const id = idString(record.id);
  if (!id) return null;
  const createdAt = str(record.created_at) ?? '';
  const updatedAt = str(record.updated_at);
  const reactions = mapReactions(record.reactions);
  return {
    id,
    commentType: 'issue_comment',
    author: mapUser(record.user) ?? UNKNOWN_AUTHOR,
    body: rawStr(record.body),
    createdAt,
    ...(updatedAt && updatedAt !== createdAt ? { updatedAt } : {}),
    ...(reactions ? { reactions } : {}),
  };
}

function mapReviewComments(rawComments: unknown[]): PullRequestComment[] {
  const records = rawComments.map(asRecord).filter((record): record is RawRecord => record !== null);
  const byId = new Map<string, PullRequestComment>();
  const comments: PullRequestComment[] = [];
  for (const record of records) {
    if (num(record.in_reply_to_id) !== undefined) continue;
    const id = idString(record.id);
    if (!id) continue;
    const line = num(record.line) ?? num(record.original_line);
    const outdated = record.position == null && record.line == null && record.original_line != null;
    const path = str(record.path);
    const diffHunk = str(record.diff_hunk);
    const comment: PullRequestComment = {
      id,
      commentType: 'review_comment',
      author: mapUser(record.user) ?? UNKNOWN_AUTHOR,
      body: rawStr(record.body),
      createdAt: str(record.created_at) ?? '',
      ...(path ? { path } : {}),
      ...(line !== undefined ? { line } : {}),
      ...(diffHunk ? { diffHunk: rawStr(record.diff_hunk) } : {}),
      resolved: false,
      outdated,
      replies: [],
    };
    byId.set(id, comment);
    comments.push(comment);
  }
  for (const record of records) {
    const parentId = num(record.in_reply_to_id);
    if (parentId === undefined) continue;
    const parent = byId.get(String(parentId));
    const id = idString(record.id);
    if (!parent || !id) continue;
    const reply = {
      id,
      author: mapUser(record.user) ?? UNKNOWN_AUTHOR,
      body: rawStr(record.body),
      createdAt: str(record.created_at) ?? '',
    };
    parent.replies = [...(parent.replies ?? []), reply];
  }
  return comments;
}

function mapCheckRun(raw: unknown): PullRequestCheck | null {
  const record = asRecord(raw);
  if (!record) return null;
  const rawId = idString(record.id) ?? str(record.name);
  const name = str(record.name) ?? 'check';
  if (!rawId) return null;
  const status = (str(record.status) ?? '').toLowerCase();
  const conclusion = str(record.conclusion)?.toLowerCase();
  const state: PullRequestCheckState = status === 'completed' ? (CHECK_CONCLUSIONS[conclusion ?? ''] ?? 'NEUTRAL') : 'PENDING';
  const output = asRecord(record.output);
  const summary = str(output?.summary);
  const description = str(output?.title) ?? (summary ? summary.split('\n')[0].slice(0, 200) : undefined);
  const url = str(record.details_url) ?? str(record.html_url) ?? null;
  const startedAt = str(record.started_at);
  const completedAt = str(record.completed_at);
  return {
    id: `run-${rawId}`,
    name,
    state,
    conclusion: str(record.conclusion) ?? null,
    url,
    ...(description ? { description } : {}),
    ...(startedAt ? { startedAt } : {}),
    ...(completedAt ? { completedAt } : {}),
  };
}

function mapStatusContext(raw: unknown): PullRequestCheck | null {
  const record = asRecord(raw);
  if (!record) return null;
  const name = str(record.context) ?? 'status';
  const rawId = idString(record.id) ?? name;
  const rawState = (str(record.state) ?? '').toLowerCase();
  const description = str(record.description);
  return {
    id: `status-${rawId}`,
    name,
    state: STATUS_CONTEXT_STATES[rawState] ?? 'PENDING',
    conclusion: str(record.state) ?? null,
    url: str(record.target_url) ?? null,
    ...(description ? { description } : {}),
  };
}

function mapCommit(raw: unknown): PullRequestCommit | null {
  const record = asRecord(raw);
  if (!record) return null;
  const sha = str(record.sha);
  if (!sha) return null;
  const commit = asRecord(record.commit);
  const message = rawStr(commit?.message);
  const title = message.split('\n')[0]?.trim() || sha.slice(0, 7);
  const commitAuthor = asRecord(commit?.author);
  const author = mapUser(record.author) ?? {
    login: str(commitAuthor?.name) ?? 'unknown',
    name: str(commitAuthor?.name),
    avatarUrl: '',
  };
  return {
    sha,
    shortSha: sha.slice(0, 7),
    title,
    author,
    authoredAt: str(commitAuthor?.date) ?? str(asRecord(commit?.committer)?.date) ?? '',
  };
}

function deriveReviewDecision(
  reviews: PullRequestReview[],
  requestedReviewers: PullRequestAuthor[],
): PullRequestDetail['reviewDecision'] {
  const latestByAuthor = new Map<string, PullRequestReviewState>();
  for (const review of reviews) {
    if (review.state === 'APPROVED' || review.state === 'CHANGES_REQUESTED' || review.state === 'DISMISSED') {
      latestByAuthor.set(review.author.login, review.state);
    }
  }
  const states = [...latestByAuthor.values()];
  if (states.includes('CHANGES_REQUESTED')) return 'CHANGES_REQUESTED';
  if (states.includes('APPROVED')) return 'APPROVED';
  if (requestedReviewers.length > 0) return 'REVIEW_REQUIRED';
  return null;
}

function mapMergeable(value: unknown): PullRequestDetail['mergeability']['mergeable'] {
  if (value === true) return 'MERGEABLE';
  if (value === false) return 'CONFLICTING';
  return 'UNKNOWN';
}

function mapMergeStateStatus(value: unknown): PullRequestDetail['mergeability']['mergeStateStatus'] {
  switch ((str(value) ?? '').toLowerCase()) {
    case 'clean':
      return 'CLEAN';
    case 'dirty':
      return 'DIRTY';
    case 'blocked':
    case 'draft':
      return 'BLOCKED';
    case 'behind':
      return 'BEHIND';
    case 'unstable':
      return 'UNSTABLE';
    default:
      return 'UNKNOWN';
  }
}

function recomputeMergeability(pr: PullRequestDetail): void {
  const blockers = new Set<string>();
  if (pr.mergeability.mergeable === 'CONFLICTING') blockers.add('merge_conflicts');
  const checks = summarizePullRequestChecks(pr.checks);
  if (checks.status === 'failed') blockers.add('required_checks_failed');
  if (checks.status === 'pending' && pr.checks.length > 0) blockers.add('required_checks_pending');
  const decision = (pr.reviewDecision ?? '').toUpperCase();
  if (decision === 'CHANGES_REQUESTED') blockers.add('changes_requested');
  if (decision === 'REVIEW_REQUIRED') blockers.add('missing_approvals');
  if (pr.draft || pr.state === 'draft') blockers.add('draft');
  const mergeStateStatus = pr.mergeability.mergeStateStatus;
  pr.mergeability = {
    canMerge: pr.state === 'open' && blockers.size === 0,
    blockers: [...blockers],
    mergeable: pr.mergeability.mergeable,
    mergeStateStatus: blockers.size > 0 && mergeStateStatus === 'CLEAN' ? 'BLOCKED' : mergeStateStatus,
  };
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

async function fetchDetail(client: GithubClient, ref: { owner: string; repo: string; number: number }): Promise<PullRequestDetail> {
  const { owner, repo, number } = ref;
  const base = repoPath(owner, repo);
  const pullRes = await client.request({ path: `${base}/pulls/${number}`, cache: false });
  const pull = asRecord(pullRes.data);
  if (!pull) throw commandError('Pull request not found.', 'github_not_found');
  const summary = mapSummary(pull);
  if (!summary) throw commandError('Pull request not found.', 'github_not_found');
  const headSha = str(asRecord(pull.head)?.sha) ?? '';
  const listRequest = (path: string, extract?: (data: unknown) => unknown) =>
    client.request({ path, query: { per_page: 100 }, cache: false }).then((res) => asArray(extract ? extract(res.data) : res.data));

  const [filesRaw, reviewsRaw, issueCommentsRaw, reviewCommentsRaw, commitsRaw, checkRunsRaw, statusesRaw] = await Promise.all([
    optional(() => listRequest(`${base}/pulls/${number}/files`), [] as unknown[]),
    optional(() => listRequest(`${base}/pulls/${number}/reviews`), [] as unknown[]),
    optional(() => listRequest(`${base}/issues/${number}/comments`), [] as unknown[]),
    optional(() => listRequest(`${base}/pulls/${number}/comments`), [] as unknown[]),
    optional(() => listRequest(`${base}/pulls/${number}/commits`), [] as unknown[]),
    headSha
      ? optional(() => listRequest(`${base}/commits/${headSha}/check-runs`, (data) => asRecord(data)?.check_runs), [] as unknown[])
      : Promise.resolve([] as unknown[]),
    headSha
      ? optional(() => listRequest(`${base}/commits/${headSha}/status`, (data) => asRecord(data)?.statuses), [] as unknown[])
      : Promise.resolve([] as unknown[]),
  ]);

  const files = filesRaw.map(mapFile).filter((item): item is PullRequestFile => item !== null);
  const reviews = reviewsRaw.map(mapReview).filter((item): item is PullRequestReview => item !== null);
  const issueComments = issueCommentsRaw.map(mapIssueComment).filter((item): item is PullRequestComment => item !== null);
  const reviewComments = mapReviewComments(reviewCommentsRaw);
  const commits = commitsRaw.map(mapCommit).filter((item): item is PullRequestCommit => item !== null);
  const checks = [
    ...checkRunsRaw.map(mapCheckRun).filter((item): item is PullRequestCheck => item !== null),
    ...statusesRaw.map(mapStatusContext).filter((item): item is PullRequestCheck => item !== null),
  ];
  const requestedReviewers = mapPeople(pull.requested_reviewers);
  const author = mapUser(pull.user);
  const viewer = client.getActiveAccount();
  const milestoneRaw = asRecord(pull.milestone);
  const milestoneNumber = num(milestoneRaw?.number);
  const milestoneTitle = str(milestoneRaw?.title);
  const milestone =
    milestoneRaw && milestoneNumber !== undefined && milestoneTitle
      ? {
          number: milestoneNumber,
          title: milestoneTitle,
          dueOn: str(milestoneRaw.due_on) ?? null,
          state: str(milestoneRaw.state) === 'closed' ? ('closed' as const) : ('open' as const),
        }
      : null;
  const additions = num(pull.additions) ?? files.reduce((total, file) => total + file.additions, 0);
  const deletions = num(pull.deletions) ?? files.reduce((total, file) => total + file.deletions, 0);

  const detail: PullRequestDetail = {
    ...summary,
    body: rawStr(pull.body),
    commentsCount: issueComments.length + reviewComments.length,
    changedFiles: num(pull.changed_files) ?? files.length,
    additions,
    deletions,
    checks,
    reviewDecision: deriveReviewDecision(reviews, requestedReviewers),
    requestedReviewers,
    reviewRequested: requestedReviewers.length > 0,
    comments: [...issueComments, ...reviewComments].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    reviews,
    files,
    commits,
    milestone,
    linkedIssues: [],
    autoMergeRequest: null,
    mergeability: {
      canMerge: false,
      blockers: [],
      mergeable: mapMergeable(pull.mergeable),
      mergeStateStatus: mapMergeStateStatus(pull.mergeable_state),
    },
    headSha,
    baseSha: str(asRecord(pull.base)?.sha) ?? '',
    tour: null,
    viewerCanUpdate: Boolean(viewer?.login && author?.login && viewer.login.toLowerCase() === author.login.toLowerCase()),
    viewerLogin: viewer?.login,
    mergedAt: str(pull.merged_at) ?? null,
    closedAt: str(pull.closed_at) ?? null,
    mergedBy: mapUser(pull.merged_by) ?? null,
  };
  recomputeMergeability(detail);
  return detail;
}

async function fetchRawPull(client: GithubClient, ref: { owner: string; repo: string; number: number }): Promise<RawRecord> {
  const res = await client.request({ path: `${repoPath(ref.owner, ref.repo)}/pulls/${ref.number}`, cache: false });
  const pull = asRecord(res.data);
  if (!pull) throw commandError('Pull request not found.', 'github_not_found');
  return pull;
}

async function graphqlRequest<T>(client: GithubClient, query: string, variables: RawRecord): Promise<T> {
  const host = client.getActiveAccount()?.host ?? DOTCOM_HOST;
  const res = await client.request<{ data?: unknown; errors?: Array<{ message?: string }> }>({
    method: 'POST',
    path: buildGraphqlUrl(host),
    body: { query, variables },
    cache: false,
  });
  const payload = res.data;
  if (payload?.errors && payload.errors.length > 0) {
    const message =
      payload.errors
        .map((entry) => entry.message)
        .filter((entry): entry is string => Boolean(entry))
        .join('; ') || 'GitHub GraphQL request failed.';
    throw new GithubApiError('github_error', message, { status: res.status, data: payload });
  }
  return (payload?.data ?? {}) as T;
}

async function listFromGithub(client: GithubClient, params: RawRecord): Promise<{ items: PullRequestSummary[]; total: number }> {
  const limit = listLimit(params);
  const query = str(params.query) ?? str(params.q) ?? '';
  const scoped = parseScopedRepo(params);
  const stateParam = normalizeListState(params.state);

  if (query) {
    const lower = query.toLowerCase();
    const qualifiers: string[] = [];
    if (!/\bis:pr\b/.test(lower) && !/\btype:pr\b/.test(lower)) qualifiers.push('is:pr');
    if (scoped && !/\brepo:/.test(lower)) qualifiers.push(`repo:${scoped.owner}/${scoped.repo}`);
    const hasStateQualifier = /\b(?:is|state):(?:open|closed|merged|draft)\b/.test(lower);
    if (!hasStateQualifier && stateParam !== 'all') qualifiers.push(stateParam === 'merged' ? 'is:merged' : stateParam === 'closed' ? 'is:closed' : 'is:open');
    const q = [query, ...qualifiers].join(' ');
    const res = await client.request({
      path: '/search/issues',
      query: { q, per_page: limit, sort: 'updated', order: 'desc' },
      cache: false,
    });
    const data = asRecord(res.data);
    let items = asArray(data?.items)
      .filter((item) => asRecord(asRecord(item)?.pull_request) !== null)
      .map(mapSummary)
      .filter(isSummary);
    if (stateParam === 'draft' && !hasStateQualifier) items = filterByState(items, 'draft');
    else if (stateParam === 'merged' && !hasStateQualifier) items = filterByState(items, 'merged');
    return { items, total: items.length };
  }

  if (scoped) {
    const ghState = stateParam === 'closed' || stateParam === 'merged' ? 'closed' : stateParam === 'all' ? 'all' : 'open';
    const res = await client.request({
      path: `${repoPath(scoped.owner, scoped.repo)}/pulls`,
      query: { state: ghState, sort: 'updated', direction: 'desc', per_page: limit },
      cache: false,
    });
    const items = filterByState(
      asArray(res.data)
        .map(mapSummary)
        .filter(isSummary),
      stateParam,
    );
    return { items, total: items.length };
  }

  const ghState = stateParam === 'all' ? 'all' : stateParam === 'closed' || stateParam === 'merged' ? 'closed' : 'open';
  const filter = str(params.filter);
  const queryParams: GithubQuery = {
    filter: filter ?? 'all',
    state: ghState,
    sort: 'updated',
    direction: 'desc',
    per_page: limit,
  };
  const res = await client.request({ path: '/issues', query: queryParams, cache: false });
  const items = filterByState(
    asArray(res.data)
      .filter((item) => asRecord(asRecord(item)?.pull_request) !== null)
      .map(mapSummary)
      .filter(isSummary),
    stateParam,
  );
  return { items, total: items.length };
}

function emit(ctx: CommandContext, type: string, pr: PullRequestDetail): void {
  ctx.broadcast({ type, pullRequest: summarize(pr), repoFullName: pr.repoFullName, number: pr.number });
}

function toCommentResponse(raw: unknown, commentType: PullRequestComment['commentType'], fallback: { path?: string; line?: number } = {}): PullRequestComment {
  const record = asRecord(raw) ?? {};
  const id = idString(record.id) ?? '';
  const createdAt = str(record.created_at) ?? str(record.createdAt) ?? new Date().toISOString();
  const updatedAt = str(record.updated_at) ?? str(record.updatedAt);
  const path = str(record.path) ?? fallback.path;
  const line = num(record.line) ?? fallback.line;
  return {
    id,
    commentType,
    author: mapUser(record.user) ?? mapAuthorFromAuthor(record.author) ?? UNKNOWN_AUTHOR,
    body: typeof record.body === 'string' ? record.body : '',
    createdAt,
    ...(updatedAt && updatedAt !== createdAt ? { updatedAt } : {}),
    ...(commentType === 'review_comment'
      ? {
          ...(path ? { path } : {}),
          ...(line !== undefined ? { line } : {}),
          resolved: false,
          replies: [],
        }
      : {}),
  };
}

function mapAuthorFromAuthor(value: unknown): PullRequestAuthor | null {
  const record = asRecord(value);
  if (!record) return null;
  const login = str(record.login);
  if (!login) return null;
  return { login, name: str(record.name), avatarUrl: str(record.avatarUrl) ?? str(record.avatar_url) ?? '' };
}

function requestedReviewerLogins(value: unknown): string[] {
  const logins: string[] = [];
  for (const item of asArray(value)) {
    if (typeof item === 'string' && item.trim()) logins.push(item.trim());
    else {
      const record = asRecord(item);
      const login = str(record?.login);
      if (login) logins.push(login);
    }
  }
  return logins;
}

type Handler = CommandHandler;

export function registerCommands(registry: CommandRegistry, deps: { db: DatabaseSync; broadcast: (payload: unknown) => void }): void {
  const { db } = deps;
  const client = getGithubClient({ db });

  const list: Handler = (params, ctx) => {
    ctx?.send({ type: 'pulls_list_loading' });
    return listFromGithub(client, params);
  };

  const get: Handler = async (params) => fetchDetail(client, parseRef(params));

  const create: Handler = async (params, ctx) => {
    const scoped = parseScopedRepo(params);
    if (!scoped) throw commandError('Repository owner and name are required.', 'bad_request');
    const title = str(params.title);
    if (!title) throw commandError('Pull request title is required.', 'bad_request');
    const head = str(params.head_ref) ?? str(params.headRef);
    if (!head) throw commandError('Head branch is required.', 'bad_request');
    const base = str(params.base_ref) ?? str(params.baseRef) ?? 'main';
    const body = typeof params.body === 'string' ? params.body : '';
    const draft = params.draft === true;
    const res = await client.request({
      method: 'POST',
      path: `${repoPath(scoped.owner, scoped.repo)}/pulls`,
      body: { title, head, base, body, draft },
    });
    const created = asRecord(res.data);
    const number = num(created?.number);
    if (!number) throw commandError('GitHub did not return the created pull request.', 'github_error');
    const ref = { owner: scoped.owner, repo: scoped.repo, number };
    const labelNames = asArray(params.labels)
      .map((item) => (typeof item === 'string' ? item : str(asRecord(item)?.name)))
      .filter((name): name is string => Boolean(name));
    if (labelNames.length > 0) {
      await optional(
        () =>
          client.request({
            method: 'POST',
            path: `${repoPath(scoped.owner, scoped.repo)}/issues/${number}/labels`,
            body: { labels: labelNames },
          }),
        null,
      );
    }
    const reviewers = requestedReviewerLogins(params.reviewers);
    if (reviewers.length > 0) {
      await optional(
        () =>
          client.request({
            method: 'POST',
            path: `${repoPath(scoped.owner, scoped.repo)}/pulls/${number}/requested_reviewers`,
            body: { reviewers },
          }),
        null,
      );
    }
    const detail = await fetchDetail(client, ref);
    emit(ctx, 'pull_request_created', detail);
    emit(ctx, 'pr_created', detail);
    return detail;
  };

  const update: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const expectedTitle = params.expected_title ?? params.expectedTitle;
    const hasTitle = typeof params.title === 'string';
    const hasBody = typeof params.body === 'string';
    const hasLabels = Array.isArray(params.labels);
    const hasState = params.state !== undefined;
    const hasDraft = typeof params.draft === 'boolean';
    if (!hasTitle && !hasBody && !hasLabels && !hasState && !hasDraft) {
      return fetchDetail(client, ref);
    }
    const current = await fetchRawPull(client, ref);
    if (typeof expectedTitle === 'string' && expectedTitle !== rawStr(current.title)) {
      throw commandError('Pull request change needs confirmation', 'conflict');
    }
    const patch: RawRecord = {};
    if (hasTitle) {
      const nextTitle = str(params.title);
      if (!nextTitle) throw commandError('Pull request title is required.', 'bad_request');
      patch.title = nextTitle;
    }
    if (hasBody) patch.body = String(params.body ?? '');
    if (hasState) {
      const stateRaw = String(params.state ?? '').toLowerCase();
      if (stateRaw !== 'open' && stateRaw !== 'closed') throw commandError('Pull request state must be open or closed.', 'bad_request');
      patch.state = stateRaw;
    }
    const base = repoPath(ref.owner, ref.repo);
    if (Object.keys(patch).length > 0) {
      await client.request({ method: 'PATCH', path: `${base}/pulls/${ref.number}`, body: patch });
    }
    if (hasLabels) {
      const labelNames = asArray(params.labels)
        .map((item) => (typeof item === 'string' ? item : str(asRecord(item)?.name)))
        .filter((name): name is string => Boolean(name));
      await optional(
        () =>
          client.request({
            method: 'PUT',
            path: `${base}/issues/${ref.number}/labels`,
            body: { labels: labelNames },
          }),
        null,
      );
    }
    if (hasDraft) {
      const nodeId = str(current.node_id);
      if (!nodeId) throw commandError('GitHub pull request node id is unavailable.', 'github_error');
      const mutation = params.draft === true
        ? 'mutation ($id: ID!) { convertPullRequestToDraft(input: { pullRequestId: $id }) { pullRequest { id } } }'
        : 'mutation ($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { pullRequest { id } } }';
      await graphqlRequest(client, mutation, { id: nodeId });
    }
    const detail = await fetchDetail(client, ref);
    if (hasTitle) emit(ctx, 'pull_request_title_updated', detail);
    if (hasBody) emit(ctx, 'pull_request_body_updated', detail);
    if (hasDraft) emit(ctx, params.draft === true ? 'pr_converted_to_draft' : 'pr_marked_ready', detail);
    return detail;
  };

  const updateTitle: Handler = (params, ctx) => update({ ...params, title: params.title }, ctx);
  const updateBody: Handler = (params, ctx) => update({ ...params, body: params.body }, ctx);

  const setState = (state: 'open' | 'closed', eventType: string): Handler => async (params, ctx) => {
    const ref = parseRef(params);
    await client.request({
      method: 'PATCH',
      path: `${repoPath(ref.owner, ref.repo)}/pulls/${ref.number}`,
      body: { state },
    });
    const detail = await fetchDetail(client, ref);
    emit(ctx, eventType, detail);
    return detail;
  };

  const close = setState('closed', 'pull_request_closed');
  const reopen = setState('open', 'pull_request_reopened');

  const merge: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const methodRaw = String(params.method ?? 'merge').toLowerCase();
    const method: PullRequestMergeMethod = methodRaw === 'squash' || methodRaw === 'rebase' ? methodRaw : 'merge';
    const commitTitle = str(params.commit_title) ?? str(params.commitTitle);
    const commitMessage = str(params.commit_message) ?? str(params.commitMessage);
    const sha = str(params.sha) ?? str(params.head_sha);
    const body: RawRecord = { merge_method: method };
    if (commitTitle) body.commit_title = commitTitle;
    if (commitMessage) body.commit_message = commitMessage;
    if (sha) body.sha = sha;
    try {
      await client.request({
        method: 'PUT',
        path: `${repoPath(ref.owner, ref.repo)}/pulls/${ref.number}/merge`,
        body,
      });
    } catch (error) {
      if (error instanceof GithubApiError && (error.status === 405 || error.status === 409)) {
        throw commandError(error.message, 'merge_blocked');
      }
      throw error;
    }
    const detail = await fetchDetail(client, ref);
    emit(ctx, 'pull_request_merged', detail);
    emit(ctx, 'pr_merged', detail);
    return detail;
  };

  const setDraftState = (draft: boolean): Handler => async (params, ctx) => {
    const ref = parseRef(params);
    const current = await fetchRawPull(client, ref);
    const { state } = mapState(current);
    if (state === 'merged' || state === 'closed') throw commandError('Pull request is not open.', 'conflict');
    const nodeId = str(current.node_id);
    if (!nodeId) throw commandError('GitHub pull request node id is unavailable.', 'github_error');
    const mutation = draft
      ? 'mutation ($id: ID!) { convertPullRequestToDraft(input: { pullRequestId: $id }) { pullRequest { id } } }'
      : 'mutation ($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { pullRequest { id } } }';
    await graphqlRequest(client, mutation, { id: nodeId });
    const detail = await fetchDetail(client, ref);
    emit(ctx, draft ? 'pr_converted_to_draft' : 'pr_marked_ready', detail);
    return detail;
  };

  const submitReview: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const verdict = normalizeVerdict(params.verdict ?? params.event);
    const body = str(params.body) ?? '';
    if (verdict === 'COMMENT' && !body) throw commandError('Review body is required.', 'bad_request');
    await client.request({
      method: 'POST',
      path: `${repoPath(ref.owner, ref.repo)}/pulls/${ref.number}/reviews`,
      body: { body, event: verdict },
    });
    const detail = await fetchDetail(client, ref);
    emit(ctx, 'pull_request_review_updated', detail);
    emit(ctx, 'pr_review_submitted', detail);
    return detail;
  };

  const createReviewComment = async (ref: { owner: string; repo: string; number: number }, body: string, path: string, line: number): Promise<PullRequestComment> => {
    const pull = await fetchRawPull(client, ref);
    const commitId = str(asRecord(pull.head)?.sha);
    if (!commitId) throw commandError('Pull request head commit is unavailable.', 'github_error');
    const res = await client.request({
      method: 'POST',
      path: `${repoPath(ref.owner, ref.repo)}/pulls/${ref.number}/comments`,
      body: { body, commit_id: commitId, path, line, side: 'RIGHT' },
    });
    return toCommentResponse(res.data, 'review_comment', { path, line });
  };

  const createIssueComment = async (ref: { owner: string; repo: string; number: number }, body: string): Promise<PullRequestComment> => {
    const res = await client.request({
      method: 'POST',
      path: `${repoPath(ref.owner, ref.repo)}/issues/${ref.number}/comments`,
      body: { body },
    });
    return toCommentResponse(res.data, 'issue_comment');
  };

  const addComment: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const body = str(params.body) ?? str(params.comment);
    if (!body) throw commandError('Comment body is required.', 'bad_request');
    const path = str(params.path) ?? str(params.file_path);
    const line = num(params.line);
    const comment =
      path && line !== undefined
        ? await createReviewComment(ref, body, path, line)
        : await createIssueComment(ref, body);
    ctx.broadcast({ type: 'pr_comment_added', repoFullName: `${ref.owner}/${ref.repo}`, number: ref.number });
    ctx.broadcast({ type: 'pull_request_review_comment_updated', repoFullName: `${ref.owner}/${ref.repo}`, number: ref.number });
    return comment;
  };

  const addReviewComment: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const body = str(params.body) ?? str(params.comment);
    if (!body) throw commandError('Comment body is required.', 'bad_request');
    const path = str(params.path) ?? str(params.file_path);
    if (!path) throw commandError('File path is required for review comments.', 'bad_request');
    const line = num(params.line);
    if (line === undefined) throw commandError('Line number is required for review comments.', 'bad_request');
    const comment = await createReviewComment(ref, body, path, line);
    ctx.broadcast({ type: 'pull_request_review_comment_updated', repoFullName: `${ref.owner}/${ref.repo}`, number: ref.number });
    return comment;
  };

  const replyToComment: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const parentId = idString(params.comment_id ?? params.parent_id ?? params.id);
    const body = str(params.body);
    if (!parentId) throw commandError('A comment id is required.', 'bad_request');
    if (!body) throw commandError('Reply body is required.', 'bad_request');
    const base = repoPath(ref.owner, ref.repo);
    let raw: unknown;
    try {
      const res = await client.request({
        method: 'POST',
        path: `${base}/pulls/comments/${encodeURIComponent(parentId)}/replies`,
        body: { body },
      });
      raw = res.data;
    } catch (error) {
      if (!(error instanceof GithubApiError) || error.code !== 'github_not_found') throw error;
      const res = await client.request({
        method: 'POST',
        path: `${base}/issues/${ref.number}/comments`,
        body: { body },
      });
      raw = res.data;
    }
    ctx.broadcast({ type: 'pull_request_review_reply_created', repoFullName: `${ref.owner}/${ref.repo}`, number: ref.number });
    return toCommentResponse(raw, 'issue_comment');
  };

  const editOrDeleteComment = async (commentType: 'issue_comment' | 'review_comment', run: (path: string) => Promise<unknown>): Promise<{ raw: unknown; commentType: 'issue_comment' | 'review_comment' }> => {
    const issuePath = 'issues';
    const reviewPath = 'pulls';
    const order: Array<{ kind: 'issue_comment' | 'review_comment'; segment: string }> =
      commentType === 'review_comment'
        ? [{ kind: 'review_comment', segment: reviewPath }, { kind: 'issue_comment', segment: issuePath }]
        : [{ kind: 'issue_comment', segment: issuePath }, { kind: 'review_comment', segment: reviewPath }];
    let lastError: unknown;
    for (const candidate of order) {
      try {
        const raw = await run(candidate.segment);
        return { raw, commentType: candidate.kind };
      } catch (error) {
        lastError = error;
        if (!(error instanceof GithubApiError) || error.code !== 'github_not_found') throw error;
      }
    }
    throw lastError instanceof Error ? lastError : commandError('Comment not found.', 'github_not_found');
  };

  const updateComment: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const commentId = idString(params.comment_id ?? params.id);
    const body = str(params.body);
    if (!commentId) throw commandError('A comment id is required.', 'bad_request');
    if (!body) throw commandError('Comment body is required.', 'bad_request');
    const base = repoPath(ref.owner, ref.repo);
    const preferred = params.comment_type === 'review_comment' ? 'review_comment' : 'issue_comment';
    const { raw, commentType } = await editOrDeleteComment(preferred, (segment) =>
      client.request({ method: 'PATCH', path: `${base}/${segment}/comments/${encodeURIComponent(commentId)}`, body: { body } }).then((res) => res.data),
    );
    ctx.broadcast({ type: 'pull_request_review_comment_updated', repoFullName: `${ref.owner}/${ref.repo}`, number: ref.number });
    return toCommentResponse(raw, commentType);
  };

  const deleteComment: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const commentId = idString(params.comment_id ?? params.id);
    if (!commentId) throw commandError('A comment id is required.', 'bad_request');
    const base = repoPath(ref.owner, ref.repo);
    const preferred = params.comment_type === 'review_comment' ? 'review_comment' : 'issue_comment';
    await editOrDeleteComment(preferred, (segment) =>
      client.request({ method: 'DELETE', path: `${base}/${segment}/comments/${encodeURIComponent(commentId)}` }).then((res) => res.data),
    );
    ctx.broadcast({ type: 'pull_request_review_comment_deleted', repoFullName: `${ref.owner}/${ref.repo}`, number: ref.number });
    return { id: commentId, deleted: true };
  };

  const resolveThread: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const commentId = idString(params.comment_id ?? params.id);
    if (!commentId) throw commandError('A comment id is required.', 'bad_request');
    const resolved = params.resolved === undefined ? true : params.resolved === true;
    const threads = await graphqlRequest<{
      repository?: {
        pullRequest?: {
          reviewThreads?: { nodes?: Array<{ id?: string; comments?: { nodes?: Array<{ databaseId?: number }> } }> };
        };
      };
    }>(
      client,
      'query ($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { reviewThreads(first: 100) { nodes { id comments(first: 1) { nodes { databaseId } } } } } } }',
      { owner: ref.owner, name: ref.repo, number: ref.number },
    );
    const nodes = threads.repository?.pullRequest?.reviewThreads?.nodes ?? [];
    const target = nodes.find((node) => String(node.comments?.nodes?.[0]?.databaseId ?? '') === commentId);
    if (!target?.id) throw commandError('Review thread not found.', 'github_not_found');
    const mutation = resolved
      ? 'mutation ($threadId: ID!) { resolveReviewThread(input: { threadId: $threadId }) { thread { id isResolved } } }'
      : 'mutation ($threadId: ID!) { unresolveReviewThread(input: { threadId: $threadId }) { thread { id isResolved } } }';
    await graphqlRequest(client, mutation, { threadId: target.id });
    const detail = await fetchDetail(client, ref);
    const comment = detail.comments.find((item) => item.id === commentId);
    if (!comment) throw commandError('Review comment not found.', 'not_found');
    comment.resolved = resolved;
    emit(ctx, 'review_thread_state_updated', detail);
    return comment;
  };

  const setReviewers: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const desired = [...new Set(requestedReviewerLogins(params.reviewers))];
    const base = repoPath(ref.owner, ref.repo);
    const current = mapPeople((await fetchRawPull(client, ref)).requested_reviewers).map((person) => person.login);
    const toRemove = current.filter((login) => !desired.includes(login));
    const toAdd = desired.filter((login) => !current.includes(login));
    if (toRemove.length > 0) {
      await optional(
        () =>
          client.request({
            method: 'DELETE',
            path: `${base}/pulls/${ref.number}/requested_reviewers`,
            body: { reviewers: toRemove },
          }),
        null,
      );
    }
    if (toAdd.length > 0) {
      await client.request({
        method: 'POST',
        path: `${base}/pulls/${ref.number}/requested_reviewers`,
        body: { reviewers: toAdd },
      });
    }
    const detail = await fetchDetail(client, ref);
    emit(ctx, 'pull_request_reviewers_updated', detail);
    return detail;
  };

  const rerequestReview: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const login = str(params.reviewer) ?? str(params.login);
    if (!login) throw commandError('A reviewer login is required.', 'bad_request');
    await client.request({
      method: 'POST',
      path: `${repoPath(ref.owner, ref.repo)}/pulls/${ref.number}/requested_reviewers`,
      body: { reviewers: [login] },
    });
    const detail = await fetchDetail(client, ref);
    emit(ctx, 'pull_request_reviewers_updated', detail);
    return detail;
  };

  const dismissReview: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const reviewId = idString(params.review_id ?? params.id);
    if (!reviewId) throw commandError('A review id is required.', 'bad_request');
    const message = str(params.message) ?? 'Review dismissed.';
    await client.request({
      method: 'PUT',
      path: `${repoPath(ref.owner, ref.repo)}/pulls/${ref.number}/reviews/${encodeURIComponent(reviewId)}/dismissals`,
      body: { message },
    });
    const detail = await fetchDetail(client, ref);
    emit(ctx, 'pull_request_review_dismissed', detail);
    return detail;
  };

  const setAutoMerge: Handler = async (params, ctx) => {
    const ref = parseRef(params);
    const enabled = params.enabled === undefined ? true : params.enabled === true;
    const current = await fetchRawPull(client, ref);
    const { state } = mapState(current);
    if (state === 'merged' || state === 'closed') throw commandError('Pull request is not open.', 'conflict');
    const nodeId = str(current.node_id);
    if (!nodeId) throw commandError('GitHub pull request node id is unavailable.', 'github_error');
    if (enabled) {
      const methodRaw = String(params.method ?? 'merge').toLowerCase();
      const mergeMethod = methodRaw === 'squash' ? 'SQUASH' : methodRaw === 'rebase' ? 'REBASE' : 'MERGE';
      await graphqlRequest(
        client,
        'mutation ($id: ID!, $method: PullRequestMergeMethod!) { enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: $method }) { pullRequest { id } } }',
        { id: nodeId, method: mergeMethod },
      );
    } else {
      await graphqlRequest(
        client,
        'mutation ($id: ID!) { disablePullRequestAutoMerge(input: { pullRequestId: $id }) { pullRequest { id } } }',
        { id: nodeId },
      );
    }
    const detail = await fetchDetail(client, ref);
    emit(ctx, enabled ? 'auto_merge_enabled' : 'auto_merge_disabled', detail);
    return detail;
  };

  const files: Handler = async (params) => (await fetchDetail(client, parseRef(params))).files;
  const commits: Handler = async (params) => (await fetchDetail(client, parseRef(params))).commits;
  const inlineComments: Handler = async (params) =>
    (await fetchDetail(client, parseRef(params))).comments.filter((comment) => comment.commentType === 'review_comment');

  const register = (type: string, handler: Handler): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  register('pulls_list', list);
  register('list_pull_requests', list);
  register('list_inbox_prs', async (params, ctx) => {
    const response = (await list(
      { ...params, state: params.state ?? 'open', query: str(params.query) ?? 'is:open review-requested:@me' },
      ctx,
    )) as { items: PullRequestSummary[]; total: number };
    return { ...response, pullRequests: response.items };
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
  register('add_pr_review_comment', addReviewComment);
  register('create_issue_comment', addComment);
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
  register('rerequest_pull_request_review', rerequestReview);
  register('dismiss_pull_request_review', dismissReview);
}

export default registerCommands;
