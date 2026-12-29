export type PullRequestState = 'open' | 'draft' | 'queued' | 'merged' | 'closed';

export type PullRequestCheckState =
  | 'SUCCESS'
  | 'FAILURE'
  | 'ERROR'
  | 'PENDING'
  | 'EXPECTED'
  | 'ACTION_REQUIRED'
  | 'NEUTRAL'
  | 'SKIPPED'
  | 'CANCELLED'
  | 'UNAVAILABLE';

export type PullRequestReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';

export type PullRequestMergeMethod = 'merge' | 'squash' | 'rebase';

export type PullRequestReviewVerdict = 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES';

export type PullRequestFileStatus = 'added' | 'modified' | 'removed' | 'renamed';

export interface PullRequestAuthor {
  login: string;
  name?: string;
  avatarUrl?: string;
  isBot?: boolean;
}

export interface PullRequestLabel {
  name: string;
  color: string;
}

export interface PullRequestMilestone {
  number: number;
  title: string;
  dueOn?: string | null;
  state?: 'open' | 'closed';
}

export interface PullRequestAssignee {
  login: string;
  name?: string;
  avatarUrl?: string;
}

export interface PullRequestCheck {
  id: string;
  name: string;
  state: PullRequestCheckState;
  description?: string;
  conclusion?: string | null;
  url?: string | null;
  startedAt?: string;
  completedAt?: string;
}

export interface PullRequestReply {
  id: string;
  author: PullRequestAuthor;
  body: string;
  createdAt: string;
}

export interface PullRequestComment {
  id: string;
  commentType: 'issue_comment' | 'review_comment';
  author: PullRequestAuthor;
  body: string;
  createdAt: string;
  updatedAt?: string;
  path?: string;
  line?: number;
  diffHunk?: string;
  reviewState?: PullRequestReviewState;
  resolved?: boolean;
  outdated?: boolean;
  reactions?: Record<string, number>;
  replies?: PullRequestReply[];
}

export interface PullRequestReview {
  id: string;
  author: PullRequestAuthor;
  state: PullRequestReviewState;
  body: string;
  submittedAt: string;
}

export interface PullRequestFile {
  path: string;
  status: PullRequestFileStatus;
  additions: number;
  deletions: number;
  patch?: string;
}

export interface PullRequestCommit {
  sha: string;
  shortSha: string;
  title: string;
  author: PullRequestAuthor;
  authoredAt: string;
  additions?: number;
  deletions?: number;
}

export interface PullRequestLinkedIssue {
  number: number;
  title: string;
  state: 'open' | 'closed';
}

export interface PullRequestTourSection {
  id: string;
  title: string;
  summary: string;
  filePaths: string[];
}

export interface PullRequestTour {
  status: 'ready' | 'outdated' | 'missing';
  sections: PullRequestTourSection[];
  generatedAt?: string;
}

export interface PullRequestAutoMergeRequest {
  enabledBy: PullRequestAuthor;
  mergeMethod: PullRequestMergeMethod;
  enabledAt: string;
}

export interface PullRequestMergeability {
  canMerge: boolean;
  blockers: string[];
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  mergeStateStatus: 'CLEAN' | 'BLOCKED' | 'BEHIND' | 'DIRTY' | 'UNSTABLE' | 'UNKNOWN';
}

export interface PullRequestSummary {
  number: number;
  title: string;
  state: PullRequestState;
  draft: boolean;
  merged: boolean;
  htmlUrl: string;
  owner: string;
  repo: string;
  repoFullName: string;
  authorLogin: string;
  authorAvatarUrl?: string;
  headRef: string;
  baseRef: string;
  createdAt: string;
  updatedAt: string;
  commentsCount: number;
  changedFiles: number;
  additions: number;
  deletions: number;
  checks: PullRequestCheck[];
  reviewDecision?: PullRequestReviewState | 'REVIEW_REQUIRED' | null;
  labels: PullRequestLabel[];
  assignees: PullRequestAssignee[];
  reviewRequested?: boolean;
}

export interface PullRequestDetail extends PullRequestSummary {
  body: string;
  mergedAt?: string | null;
  closedAt?: string | null;
  mergedBy?: PullRequestAuthor | null;
  comments: PullRequestComment[];
  reviews: PullRequestReview[];
  files: PullRequestFile[];
  commits: PullRequestCommit[];
  requestedReviewers: PullRequestAuthor[];
  milestone?: PullRequestMilestone | null;
  linkedIssues: PullRequestLinkedIssue[];
  autoMergeRequest?: PullRequestAutoMergeRequest | null;
  mergeability: PullRequestMergeability;
  headSha: string;
  baseSha: string;
  tour?: PullRequestTour | null;
  viewerCanUpdate: boolean;
  viewerLogin?: string;
}

export interface PullRequestListResponse {
  items: PullRequestSummary[];
  total: number;
}

export interface PullRequestListParams {
  owner?: string;
  repo?: string;
  state?: 'open' | 'closed' | 'merged' | 'all' | 'draft';
  query?: string;
  filter?: string;
}

export interface CreatePullRequestInput {
  owner: string;
  repo: string;
  title: string;
  body?: string;
  headRef: string;
  baseRef: string;
  draft?: boolean;
  labels?: PullRequestLabel[];
  reviewers?: string[];
}

export interface PullRequestChecksSummary {
  status: 'passed' | 'failed' | 'pending' | 'unavailable';
  total: number;
  passed: number;
  failed: number;
  pending: number;
}

export const PULL_REQUEST_COMMANDS = {
  list: 'pulls_list',
  get: 'pulls_get',
  create: 'pulls_create',
  update: 'pulls_update',
  merge: 'pulls_merge',
  close: 'pulls_close',
  reopen: 'pulls_reopen',
  review: 'pulls_review',
  addComment: 'pulls_add_comment',
  reply: 'pulls_reply_comment',
  updateComment: 'pulls_update_comment',
  deleteComment: 'pulls_delete_comment',
  resolveThread: 'pulls_resolve_thread',
  setReviewers: 'set_pull_request_reviewers',
  convertToDraft: 'convert_pr_to_draft',
  markReadyForReview: 'mark_pr_ready_for_review',
  enableAutoMerge: 'enable_auto_merge',
  disableAutoMerge: 'disable_auto_merge',
  originalDetail: 'pull_request_full',
  originalTitle: 'update_pull_request_title',
  originalBody: 'update_pull_request_body',
  originalMerge: 'merge_pull_request_by_ref',
  originalReview: 'submit_pr_review',
  originalComment: 'add_pr_review_comment',
  createIssueComment: 'create_issue_comment',
  originalClose: 'close_pull_request',
  originalReopen: 'reopen_pull_request',
} as const;

export const PULL_REQUEST_FILTER_PRESETS: Array<{ name: string; query: string }> = [
  { name: 'Open pull requests', query: 'state:open' },
  { name: 'Review requested', query: 'state:open review-requested:@me' },
  { name: 'Merged pull requests', query: 'is:merged sort:updated-desc' },
];

export const PULL_REQUEST_REVIEW_LABELS: Record<string, string> = {
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  COMMENTED: 'Commented',
  DISMISSED: 'Dismissed',
  PENDING: 'Pending review',
};

export function reviewStateLabel(state: string | null | undefined): string {
  return PULL_REQUEST_REVIEW_LABELS[(state ?? '').toUpperCase()] ?? 'Awaiting ready for review';
}

export function pullRequestStateLabel(state: PullRequestState): string {
  switch (state) {
    case 'draft':
      return 'Draft';
    case 'queued':
      return 'Queued';
    case 'merged':
      return 'Merged';
    case 'closed':
      return 'Closed';
    default:
      return 'Open';
  }
}

export function summarizePullRequestChecks(checks: PullRequestCheck[] | undefined): PullRequestChecksSummary {
  if (!checks || checks.length === 0) {
    return { status: 'unavailable', total: 0, passed: 0, failed: 0, pending: 0 };
  }
  let passed = 0;
  let failed = 0;
  let pending = 0;
  for (const check of checks) {
    const state = check.state.toUpperCase();
    if (state === 'PENDING' || state === 'EXPECTED' || state === 'ACTION_REQUIRED') pending += 1;
    else if (state === 'FAILURE' || state === 'ERROR') failed += 1;
    else if (state === 'SUCCESS' || state === 'NEUTRAL' || state === 'SKIPPED' || state === 'CANCELLED') passed += 1;
    else pending += 1;
  }
  const status = failed > 0 ? 'failed' : pending > 0 ? 'pending' : 'passed';
  return { status, total: checks.length, passed, failed, pending };
}

export function checksPillView(
  summary: PullRequestChecksSummary | null | undefined,
  loading = false,
): { label: string; ariaLabel: string; tone: 'attention' | 'danger' | 'success' | 'muted' } {
  if (loading) return { label: 'Running', ariaLabel: 'Checks: Running', tone: 'attention' };
  if (!summary || summary.status === 'unavailable') {
    return { label: '', ariaLabel: 'Checks unavailable', tone: 'muted' };
  }
  if (summary.status === 'failed') return { label: 'Failed', ariaLabel: 'Checks: Failed', tone: 'danger' };
  if (summary.status === 'pending') return { label: 'Running', ariaLabel: 'Checks: Running', tone: 'attention' };
  return { label: 'Passed', ariaLabel: 'Checks: Passed', tone: 'success' };
}

export function pullRequestMergeBlockers(pr: {
  state: PullRequestState;
  mergeability?: PullRequestMergeability;
  checks?: PullRequestCheck[];
  reviewDecision?: string | null;
}): string[] {
  if (pr.state === 'merged' || pr.state === 'closed') return ['already_resolved'];
  if (pr.state === 'draft') return ['draft'];
  if (pr.state === 'queued') return ['queued'];
  const blockers = new Set<string>(pr.mergeability?.blockers ?? []);
  if (pr.mergeability?.mergeable === 'CONFLICTING' || pr.mergeability?.mergeStateStatus === 'DIRTY') {
    blockers.add('merge_conflicts');
  }
  const checks = summarizePullRequestChecks(pr.checks);
  if (checks.status === 'failed') blockers.add('required_checks_failed');
  if (checks.status === 'pending' && (pr.checks?.length ?? 0) > 0) blockers.add('required_checks_pending');
  if ((pr.reviewDecision ?? '').toUpperCase() === 'CHANGES_REQUESTED') blockers.add('changes_requested');
  return [...blockers];
}

export function formatPullRequestRef(owner: string, repo: string, number: number): string {
  return `${owner}/${repo}#${number}`;
}

export function matchesPullRequestQuery(summary: PullRequestSummary, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  for (const token of tokens) {
    if (token === 'state:open' || token === 'is:open') {
      if (summary.state !== 'open' && summary.state !== 'draft' && summary.state !== 'queued') return false;
    } else if (token === 'state:closed' || token === 'is:closed') {
      if (summary.state !== 'closed' && summary.state !== 'merged') return false;
    } else if (token === 'is:merged' || token === 'state:merged') {
      if (summary.state !== 'merged') return false;
    } else if (token === 'is:draft' || token === 'state:draft') {
      if (summary.state !== 'draft') return false;
    } else if (token.startsWith('author:')) {
      const who = token.slice('author:'.length);
      if (who !== '@me' && summary.authorLogin.toLowerCase() !== who) return false;
      if (who === '@me' && summary.authorLogin.toLowerCase() !== 'you') return false;
    } else if (token === 'review-requested:@me') {
      if (!summary.reviewRequested) return false;
    } else if (token.startsWith('repo:')) {
      const repo = token.slice('repo:'.length);
      if (!summary.repoFullName.toLowerCase().endsWith(repo)) return false;
    } else if (token.startsWith('label:')) {
      const label = token.slice('label:'.length);
      if (!summary.labels.some((item) => item.name.toLowerCase() === label)) return false;
    } else if (!token.includes(':')) {
      const haystack = `${summary.title} #${summary.number} ${summary.authorLogin} ${summary.repoFullName}`.toLowerCase();
      if (!haystack.includes(token)) return false;
    }
  }
  return true;
}
