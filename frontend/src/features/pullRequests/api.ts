import { wsInvoke } from '@/protocol/client';
import {
  PULL_REQUEST_COMMANDS,
  type CreatePullRequestInput,
  type PullRequestComment,
  type PullRequestDetail,
  type PullRequestListParams,
  type PullRequestListResponse,
  type PullRequestMergeMethod,
  type PullRequestReply,
  type PullRequestReviewVerdict,
} from '@shared/domain/pullRequests';

export interface PullRequestBody {
  owner: string;
  repo: string;
  number: number;
}

export async function listPullRequests(params: PullRequestListParams = {}): Promise<PullRequestListResponse> {
  return wsInvoke<PullRequestListResponse>(PULL_REQUEST_COMMANDS.list, { ...params });
}

export async function getPullRequest(ref: PullRequestBody): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.get, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
  });
}

export async function createPullRequest(input: CreatePullRequestInput): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.create, {
    owner: input.owner,
    repo: input.repo,
    title: input.title,
    body: input.body ?? '',
    head_ref: input.headRef,
    base_ref: input.baseRef,
    draft: input.draft === true,
    labels: input.labels ?? [],
    reviewers: input.reviewers ?? [],
  });
}

export async function updatePullRequest(ref: PullRequestBody, patch: { title?: string; body?: string; expected_title?: string }): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.update, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    ...patch,
  });
}

export async function updatePullRequestTitle(ref: PullRequestBody, title: string, expectedTitle?: string): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.update, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    title,
    ...(expectedTitle !== undefined ? { expected_title: expectedTitle } : {}),
  });
}

export async function updatePullRequestBody(ref: PullRequestBody, body: string): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.update, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    body,
  });
}

export async function mergePullRequest(
  ref: PullRequestBody,
  options: { method?: PullRequestMergeMethod; commitTitle?: string; commitMessage?: string; bypassRules?: boolean } = {},
): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.merge, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    method: options.method ?? 'merge',
    commit_title: options.commitTitle,
    commit_message: options.commitMessage,
    bypass_rules: options.bypassRules === true,
  });
}

export async function closePullRequest(ref: PullRequestBody): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.close, { owner: ref.owner, repo: ref.repo, number: ref.number });
}

export async function reopenPullRequest(ref: PullRequestBody): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.reopen, { owner: ref.owner, repo: ref.repo, number: ref.number });
}

export async function convertPullRequestToDraft(ref: PullRequestBody): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.convertToDraft, { owner: ref.owner, repo: ref.repo, number: ref.number });
}

export async function markPullRequestReady(ref: PullRequestBody): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.markReadyForReview, { owner: ref.owner, repo: ref.repo, number: ref.number });
}

export async function submitPullRequestReview(
  ref: PullRequestBody,
  input: { verdict: PullRequestReviewVerdict; body: string },
): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.review, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    verdict: input.verdict,
    body: input.body,
  });
}

export async function addPullRequestComment(
  ref: PullRequestBody,
  input: { body: string; path?: string; line?: number },
): Promise<PullRequestComment> {
  return wsInvoke<PullRequestComment>(PULL_REQUEST_COMMANDS.addComment, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    body: input.body,
    ...(input.path ? { path: input.path } : {}),
    ...(input.line !== undefined ? { line: input.line } : {}),
  });
}

export async function replyToPullRequestComment(
  ref: PullRequestBody,
  commentId: string,
  body: string,
): Promise<PullRequestReply> {
  return wsInvoke<PullRequestReply>(PULL_REQUEST_COMMANDS.reply, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    comment_id: commentId,
    body,
  });
}

export async function updatePullRequestComment(ref: PullRequestBody, commentId: string, body: string): Promise<PullRequestComment> {
  return wsInvoke<PullRequestComment>(PULL_REQUEST_COMMANDS.updateComment, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    comment_id: commentId,
    body,
  });
}

export async function deletePullRequestComment(ref: PullRequestBody, commentId: string): Promise<{ id: string; deleted: boolean }> {
  return wsInvoke<{ id: string; deleted: boolean }>(PULL_REQUEST_COMMANDS.deleteComment, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    comment_id: commentId,
  });
}

export async function resolvePullRequestThread(ref: PullRequestBody, commentId: string, resolved: boolean): Promise<PullRequestComment> {
  return wsInvoke<PullRequestComment>(PULL_REQUEST_COMMANDS.resolveThread, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    comment_id: commentId,
    resolved,
  });
}

export async function setPullRequestReviewers(ref: PullRequestBody, reviewers: string[]): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(PULL_REQUEST_COMMANDS.setReviewers, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    reviewers,
  });
}

export async function setPullRequestAutoMerge(ref: PullRequestBody, enabled: boolean, method?: PullRequestMergeMethod): Promise<PullRequestDetail> {
  return wsInvoke<PullRequestDetail>(enabled ? PULL_REQUEST_COMMANDS.enableAutoMerge : PULL_REQUEST_COMMANDS.disableAutoMerge, {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    ...(method ? { method } : {}),
  });
}
