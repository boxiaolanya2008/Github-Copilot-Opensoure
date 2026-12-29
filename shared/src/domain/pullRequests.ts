export type PullRequestState = 'open' | 'closed' | 'merged';

export type PullRequestStateFilter = 'open' | 'draft' | 'closed' | 'merged' | 'all';

export type PullRequestDisplayState = 'open' | 'draft' | 'closed' | 'merged';

export type PullRequestReviewVerdict = 'approve' | 'request_changes' | 'comment';

export type PullRequestReviewDecision = 'approved' | 'changes_requested' | 'review_required';

export type PullRequestCheckState =
  | 'queued'
  | 'in_progress'
  | 'success'
  | 'failure'
  | 'neutral'
  | 'skipped'
  | 'cancelled'
  | 'timed_out'
  | 'action_required';

export type PullRequestChecksRollup = 'success' | 'failure' | 'pending' | 'unavailable';

export type PullRequestMergeMethod = 'merge' | 'squash' | 'rebase';

export type PullRequestMergeable = 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';

export type PullRequestMergeStateStatus =
  | 'CLEAN'
  | 'BLOCKED'
  | 'BEHIND'
  | 'DIRTY'
  | 'DRAFT'
  | 'UNSTABLE'
  | 'UNKNOWN';

export type PullRequestFileChangeKind = 'added' | 'modified' | 'removed' | 'renamed';

export interface PullRequestRepositoryRef {
  id: string;
  owner: string;
  name: string;
  fullName: string;
}

export interface PullRequestCheck {
  id: string;
  name: string;
  state: PullRequestCheckState;
}

export interface PullRequestCheckSummary {
  total: number;
  success: number;
  failure: number;
  pending: number;
  neutral: number;
  skipped: number;
  cancelled: number;
  actionRequired: number;
}

export interface PullRequestReview {
  id: string;
  author: string;
  verdict: PullRequestReviewVerdict;
  body: string;
  submittedAt: string;
}

export interface PullRequestComment {
  id: string;
  pullRequestId: string;
  author: string;
  body: string;
  path: string | null;
  line: number | null;
  resolved: boolean;
  createdAt: string;
}

export interface PullRequestFile {
  path: string;
  changeKind: PullRequestFileChangeKind;
  additions: number;
  deletions: number;
  summary: string;
}

export interface PullRequestDiffStat {
  additions: number;
  deletions: number;
  changedFiles: number;
}

export interface PullRequestSummary {
  id: string;
  repoId: string;
  repository: PullRequestRepositoryRef;
  number: number;
  title: string;
  author: string;
  state: PullRequestState;
  draft: boolean;
  headRef: string;
  baseRef: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
  unresolvedCommentCount: number;
  reviewCount: number;
  checksRollup: PullRequestChecksRollup;
  checkSummary: PullRequestCheckSummary;
  reviewDecision: PullRequestReviewDecision;
  mergeable: PullRequestMergeable;
  mergeStateStatus: PullRequestMergeStateStatus;
  canMerge: boolean;
  mergeBlockers: string[];
}

export interface PullRequestDetail extends PullRequestSummary {
  body: string;
  checks: PullRequestCheck[];
  reviews: PullRequestReview[];
  comments: PullRequestComment[];
  files: PullRequestFile[];
  diffStat: PullRequestDiffStat;
}

export interface PullRequestListCounts {
  open: number;
  draft: number;
  closed: number;
  merged: number;
  all: number;
}

export interface PullRequestListResult {
  items: PullRequestSummary[];
  total: number;
  authors: string[];
  counts: PullRequestListCounts;
}

export interface PullRequestsListParams {
  repo?: string;
  state?: PullRequestStateFilter;
  author?: string;
  search?: string;
}

export interface PullRequestsGetParams {
  number: number;
  repo?: string;
}

export interface PullRequestsCreateParams {
  repo?: string;
  title: string;
  body?: string;
  headRef: string;
  baseRef?: string;
  draft?: boolean;
}

export interface PullRequestUpdatePatch {
  title?: string;
  body?: string;
  draft?: boolean;
  baseRef?: string;
  state?: 'open' | 'closed';
}

export interface PullRequestsUpdateParams {
  number: number;
  repo?: string;
  patch: PullRequestUpdatePatch;
}

export interface PullRequestsMergeParams {
  number: number;
  repo?: string;
  method?: PullRequestMergeMethod;
}

export interface PullRequestsCloseParams {
  number: number;
  repo?: string;
}

export interface PullRequestsReviewParams {
  number: number;
  repo?: string;
  verdict: PullRequestReviewVerdict;
  body?: string;
}

export interface PullRequestsAddCommentParams {
  number: number;
  repo?: string;
  path?: string | null;
  line?: number | null;
  body: string;
}

export interface PullRequestCommentPatch {
  body?: string;
  resolved?: boolean;
}

export interface PullRequestsUpdateCommentParams {
  number: number;
  repo?: string;
  commentId: string;
  patch: PullRequestCommentPatch;
}

export type PullRequestUpdateAction =
  | 'created'
  | 'updated'
  | 'merged'
  | 'closed'
  | 'reopened'
  | 'reviewed'
  | 'commented'
  | 'comment_updated';

export interface PullRequestsUpdatedEvent {
  repoId: string;
  number: number;
  action: PullRequestUpdateAction;
}

export const PULL_REQUEST_EVENTS = {
  updated: 'pulls.updated',
} as const;

export interface PullRequestMergeEvaluationInput {
  state: PullRequestState;
  draft: boolean;
  checks: PullRequestCheck[];
  reviews: PullRequestReview[];
}

export interface PullRequestMergeEvaluation {
  checkSummary: PullRequestCheckSummary;
  checksRollup: PullRequestChecksRollup;
  reviewDecision: PullRequestReviewDecision;
  mergeable: PullRequestMergeable;
  mergeStateStatus: PullRequestMergeStateStatus;
  canMerge: boolean;
  mergeBlockers: string[];
}

const FAILING_CHECK_STATES: ReadonlySet<PullRequestCheckState> = new Set([
  'failure',
  'cancelled',
  'timed_out',
  'action_required',
]);

const PENDING_CHECK_STATES: ReadonlySet<PullRequestCheckState> = new Set(['queued', 'in_progress']);

export function emptyCheckSummary(): PullRequestCheckSummary {
  return {
    total: 0,
    success: 0,
    failure: 0,
    pending: 0,
    neutral: 0,
    skipped: 0,
    cancelled: 0,
    actionRequired: 0,
  };
}

export function summarizePullRequestChecks(checks: PullRequestCheck[]): PullRequestCheckSummary {
  const summary = emptyCheckSummary();
  for (const check of checks) {
    summary.total += 1;
    switch (check.state) {
      case 'success':
        summary.success += 1;
        break;
      case 'failure':
      case 'timed_out':
        summary.failure += 1;
        break;
      case 'queued':
      case 'in_progress':
        summary.pending += 1;
        break;
      case 'neutral':
        summary.neutral += 1;
        break;
      case 'skipped':
        summary.skipped += 1;
        break;
      case 'cancelled':
        summary.cancelled += 1;
        break;
      case 'action_required':
        summary.actionRequired += 1;
        break;
    }
  }
  return summary;
}

export function rollupPullRequestChecks(summary: PullRequestCheckSummary): PullRequestChecksRollup {
  if (summary.total === 0) return 'unavailable';
  if (summary.failure > 0 || summary.cancelled > 0 || summary.actionRequired > 0) return 'failure';
  if (summary.pending > 0) return 'pending';
  return 'success';
}

export function deriveReviewDecision(reviews: PullRequestReview[]): PullRequestReviewDecision {
  const ordered = [...reviews].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const latestByAuthor = new Map<string, PullRequestReviewVerdict>();
  for (const review of ordered) {
    latestByAuthor.set(review.author, review.verdict);
  }
  const verdicts = [...latestByAuthor.values()];
  if (verdicts.includes('request_changes')) return 'changes_requested';
  if (verdicts.includes('approve')) return 'approved';
  return 'review_required';
}

export function evaluatePullRequestMerge(input: PullRequestMergeEvaluationInput): PullRequestMergeEvaluation {
  const checkSummary = summarizePullRequestChecks(input.checks);
  const checksRollup = rollupPullRequestChecks(checkSummary);
  const reviewDecision = deriveReviewDecision(input.reviews);
  const blockers: string[] = [];

  if (input.state === 'merged') {
    blockers.push('This pull request has already been merged.');
  } else if (input.state === 'closed') {
    blockers.push('This pull request is closed. Reopen it to merge.');
  }
  if (input.state === 'open' && input.draft) {
    blockers.push('Draft must be marked ready for review');
  }
  if (input.state === 'open') {
    if (checksRollup === 'failure') blockers.push('Some required checks are failing.');
    if (checksRollup === 'pending') blockers.push('Some required checks are still running.');
    if (reviewDecision === 'changes_requested') blockers.push('Changes were requested in review.');
  }

  let mergeStateStatus: PullRequestMergeStateStatus;
  if (input.state !== 'open') mergeStateStatus = 'UNKNOWN';
  else if (input.draft) mergeStateStatus = 'DRAFT';
  else if (checksRollup === 'failure') mergeStateStatus = 'UNSTABLE';
  else if (checksRollup === 'pending' || reviewDecision === 'changes_requested') mergeStateStatus = 'BLOCKED';
  else mergeStateStatus = 'CLEAN';

  return {
    checkSummary,
    checksRollup,
    reviewDecision,
    mergeable: input.state === 'open' ? 'MERGEABLE' : 'UNKNOWN',
    mergeStateStatus,
    canMerge: blockers.length === 0,
    mergeBlockers: blockers,
  };
}

export function isFailingCheckState(state: PullRequestCheckState): boolean {
  return FAILING_CHECK_STATES.has(state);
}

export function isPendingCheckState(state: PullRequestCheckState): boolean {
  return PENDING_CHECK_STATES.has(state);
}

export function deriveDisplayState(pr: Pick<PullRequestSummary, 'state' | 'draft'>): PullRequestDisplayState {
  if (pr.state === 'open' && pr.draft) return 'draft';
  return pr.state;
}

export function pullRequestStateLabel(state: PullRequestState, draft = false): string {
  if (state === 'open') return draft ? 'Draft' : 'Open';
  if (state === 'closed') return 'Closed';
  return 'Merged';
}

export function checkStateLabel(state: PullRequestCheckState): string {
  switch (state) {
    case 'queued':
      return 'Check queued';
    case 'in_progress':
      return 'Check in progress';
    case 'success':
      return 'Check passed';
    case 'failure':
      return 'Check failed';
    case 'neutral':
      return 'Neutral result';
    case 'skipped':
      return 'Check skipped';
    case 'cancelled':
      return 'Check cancelled';
    case 'timed_out':
      return 'Check timed out';
    case 'action_required':
      return 'Action required';
  }
}

export function checkStateShortLabel(state: PullRequestCheckState): string {
  switch (state) {
    case 'queued':
      return 'Queued';
    case 'in_progress':
      return 'Running';
    case 'success':
      return 'Passed';
    case 'failure':
      return 'Failed';
    case 'neutral':
      return 'Neutral';
    case 'skipped':
      return 'Skipped';
    case 'cancelled':
      return 'Cancelled';
    case 'timed_out':
      return 'Timed out';
    case 'action_required':
      return 'Action required';
  }
}

export function checksRollupLabel(rollup: PullRequestChecksRollup): string {
  switch (rollup) {
    case 'success':
      return 'Passed';
    case 'failure':
      return 'Failed';
    case 'pending':
      return 'Running';
    case 'unavailable':
      return 'Checks unavailable';
  }
}

export function reviewDecisionLabel(decision: PullRequestReviewDecision): string {
  switch (decision) {
    case 'approved':
      return 'Approved';
    case 'changes_requested':
      return 'Changes requested';
    case 'review_required':
      return 'Review required';
  }
}

export function reviewVerdictLabel(verdict: PullRequestReviewVerdict): string {
  switch (verdict) {
    case 'approve':
      return 'Approved';
    case 'request_changes':
      return 'Changes requested';
    case 'comment':
      return 'Commented';
  }
}

export function mergeMethodLabel(method: PullRequestMergeMethod): string {
  switch (method) {
    case 'merge':
      return 'Create a merge commit';
    case 'squash':
      return 'Squash and merge';
    case 'rebase':
      return 'Rebase and merge';
  }
}

export function mergeStateLabel(status: PullRequestMergeStateStatus): string {
  switch (status) {
    case 'CLEAN':
      return 'Ready to merge';
    case 'BLOCKED':
      return 'Merge blocked';
    case 'BEHIND':
      return 'Behind base branch';
    case 'DIRTY':
      return 'Merge conflicts';
    case 'DRAFT':
      return 'Draft pull request';
    case 'UNSTABLE':
      return 'Some checks were not successful';
    case 'UNKNOWN':
      return 'Status unavailable';
  }
}

export function fileChangeKindLabel(kind: PullRequestFileChangeKind): string {
  switch (kind) {
    case 'added':
      return 'Added';
    case 'modified':
      return 'Modified';
    case 'removed':
      return 'Removed';
    case 'renamed':
      return 'Renamed';
  }
}
