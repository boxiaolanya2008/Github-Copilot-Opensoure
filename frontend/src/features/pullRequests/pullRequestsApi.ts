import { invoke, subscribe } from '@/lib/transport';
import {
  PULL_REQUEST_EVENTS,
  type PullRequestCommentPatch,
  type PullRequestDetail,
  type PullRequestListResult,
  type PullRequestMergeMethod,
  type PullRequestReviewVerdict,
  type PullRequestsCreateParams,
  type PullRequestsListParams,
  type PullRequestsUpdatedEvent,
  type PullRequestUpdatePatch,
} from '@shared/domain/pullRequests';

export function listPullRequests(params: PullRequestsListParams = {}): Promise<PullRequestListResult> {
  return invoke<PullRequestListResult>('pulls.list', params);
}

export function getPullRequest(number: number, repo?: string): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.get', { number, repo });
}

export function createPullRequest(params: PullRequestsCreateParams): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.create', params);
}

export function updatePullRequest(number: number, patch: PullRequestUpdatePatch, repo?: string): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.update', { number, repo, patch });
}

export function mergePullRequest(number: number, method: PullRequestMergeMethod, repo?: string): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.merge', { number, repo, method });
}

export function closePullRequest(number: number, repo?: string): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.close', { number, repo });
}

export function submitPullRequestReview(
  number: number,
  verdict: PullRequestReviewVerdict,
  body: string,
  repo?: string,
): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.review', { number, repo, verdict, body });
}

export function addPullRequestComment(
  number: number,
  body: string,
  options: { repo?: string; path?: string | null; line?: number | null } = {},
): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.addComment', {
    number,
    repo: options.repo,
    path: options.path ?? null,
    line: options.line ?? null,
    body,
  });
}

export function updatePullRequestComment(
  number: number,
  commentId: string,
  patch: PullRequestCommentPatch,
  repo?: string,
): Promise<PullRequestDetail> {
  return invoke<PullRequestDetail>('pulls.updateComment', { number, repo, commentId, patch });
}

export function subscribePullRequestUpdates(handler: (event: PullRequestsUpdatedEvent) => void): () => void {
  return subscribe(PULL_REQUEST_EVENTS.updated, (payload) => {
    if (typeof payload !== 'object' || payload === null) return;
    const event = payload as Partial<PullRequestsUpdatedEvent>;
    if (typeof event.number !== 'number' || typeof event.repoId !== 'string' || typeof event.action !== 'string') return;
    handler(event as PullRequestsUpdatedEvent);
  });
}

export function resolvePullRequestsBasePath(pathname: string): string {
  const match = pathname.match(/^(.*\/pulls)(?:\/|$)/);
  return match ? match[1] : '/pulls';
}

export function pullRequestDetailPath(basePath: string, number: number): string {
  return `${basePath}/${number}`;
}
