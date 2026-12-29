import { wsInvoke } from '@/protocol/client';
import {
  GIT_COMMANDS,
  type CommitWorkspaceResult,
  type DiffDocumentManifest,
  type DiffDocumentRowsResponse,
  type GitBranchesResult,
  type GitChangeMode,
  type GitChangesResult,
  type GitCheckoutResult,
  type GitDiffResult,
  type GitDiscardResult,
  type GitLogResult,
  type GitStageResult,
  type GitStatus,
  type InlineReviewComment,
  type WorkspaceChangesSummaryResult,
  type WorkspaceFileDiff,
} from '@shared/domain/git';

export interface ManifestOptions {
  commitSha?: string;
  ignoreWhitespace?: boolean;
}

export function getDiffDocumentManifest(workspaceId: string, mode: GitChangeMode = 'uncommitted', options: ManifestOptions = {}): Promise<DiffDocumentManifest> {
  return wsInvoke<DiffDocumentManifest>(GIT_COMMANDS.getDiffDocumentManifest, {
    workspace_id: workspaceId,
    mode,
    ...(options.commitSha ? { commit_sha: options.commitSha } : {}),
    ...(options.ignoreWhitespace ? { ignore_whitespace: true } : {}),
  });
}

export function getDiffDocumentRows(documentId: string, rowStart: number, rowEnd: number): Promise<DiffDocumentRowsResponse> {
  return wsInvoke<DiffDocumentRowsResponse>(GIT_COMMANDS.getDiffDocumentRows, {
    document_id: documentId,
    row_start: rowStart,
    row_end: rowEnd,
  });
}

export async function getInlineReviewComments(workspaceId: string, path?: string): Promise<InlineReviewComment[]> {
  const result = await wsInvoke<{ comments?: InlineReviewComment[] }>(GIT_COMMANDS.getInlineReviewComments, {
    workspace_id: workspaceId,
    ...(path ? { path } : {}),
  });
  return Array.isArray(result?.comments) ? result.comments : [];
}

export function getWorkspaceFileDiff(params: {
  workspace_id: string;
  path: string;
  status?: string;
  old_path?: string;
  include_contents?: boolean;
  mode?: GitChangeMode;
  commit_sha?: string;
  staged?: boolean;
  request_id?: string;
}): Promise<WorkspaceFileDiff> {
  return wsInvoke<WorkspaceFileDiff>(GIT_COMMANDS.getWorkspaceFileDiff, { ...params });
}

export async function saveInlineReviewComment(params: {
  workspace_id: string;
  id?: string;
  path?: string;
  line?: number;
  side?: 'old' | 'new';
  body?: string;
  author?: string;
  parent_id?: string;
  resolved?: boolean;
  outdated?: boolean;
}): Promise<InlineReviewComment | null> {
  const result = await wsInvoke<{ comment?: InlineReviewComment }>(GIT_COMMANDS.saveInlineReviewComment, { ...params });
  return result?.comment ?? null;
}

export async function deleteInlineReviewComment(workspaceId: string, id: string): Promise<boolean> {
  const result = await wsInvoke<{ success?: boolean }>(GIT_COMMANDS.deleteInlineReviewComment, { workspace_id: workspaceId, id });
  return result?.success === true;
}

export function getGitStatus(workspaceId: string): Promise<GitStatus> {
  return wsInvoke<GitStatus>(GIT_COMMANDS.getGitStatus, { workspace_id: workspaceId });
}

export function getBranches(workspaceId: string, query?: string): Promise<GitBranchesResult> {
  return wsInvoke<GitBranchesResult>(GIT_COMMANDS.getBranches, { workspace_id: workspaceId, ...(query ? { query } : {}) });
}

export function getWorkspaceChanges(workspaceId: string, mode: GitChangeMode = 'uncommitted', commitSha?: string): Promise<GitChangesResult> {
  return wsInvoke<GitChangesResult>(GIT_COMMANDS.changes, {
    workspace_id: workspaceId,
    mode,
    ...(commitSha ? { commit_sha: commitSha } : {}),
  });
}

export function getWorkspaceChangesSummary(workspaceId: string, mode: GitChangeMode = 'uncommitted'): Promise<WorkspaceChangesSummaryResult> {
  return wsInvoke<WorkspaceChangesSummaryResult>(GIT_COMMANDS.getWorkspaceChangesSummary, { workspace_id: workspaceId, mode });
}

export function diffWorkspace(params: {
  workspace_id: string;
  path?: string;
  paths?: string[];
  staged?: boolean;
  mode?: GitChangeMode;
  commit_sha?: string;
  ignore_whitespace?: boolean;
  context_lines?: number;
}): Promise<GitDiffResult> {
  return wsInvoke<GitDiffResult>(GIT_COMMANDS.diff, { ...params });
}

export function getWorkspaceCommits(workspaceId: string, limit?: number): Promise<GitLogResult> {
  return wsInvoke<GitLogResult>(GIT_COMMANDS.log, { workspace_id: workspaceId, ...(limit ? { limit } : {}) });
}

export function stageWorkspacePaths(workspaceId: string, paths: string[], staged = true): Promise<GitStageResult> {
  return wsInvoke<GitStageResult>(GIT_COMMANDS.stage, { workspace_id: workspaceId, paths, staged });
}

export function discardWorkspacePaths(workspaceId: string, paths?: string[]): Promise<GitDiscardResult> {
  return wsInvoke<GitDiscardResult>(GIT_COMMANDS.discard, {
    workspace_id: workspaceId,
    ...(paths && paths.length > 0 ? { paths } : {}),
  });
}

export function discardWorkspaceFile(workspaceId: string, path: string): Promise<GitDiscardResult> {
  return wsInvoke<GitDiscardResult>(GIT_COMMANDS.discard, { workspace_id: workspaceId, path });
}

export function checkoutWorkspaceBranch(workspaceId: string, branch: string, create = false): Promise<GitCheckoutResult> {
  return wsInvoke<GitCheckoutResult>(GIT_COMMANDS.checkout, { workspace_id: workspaceId, branch, create });
}

export function commitWorkspaceChanges(params: {
  workspace_id: string;
  message: string;
  paths?: string[];
  author_name?: string;
  author_email?: string;
}): Promise<CommitWorkspaceResult> {
  const { workspace_id, message, paths, ...rest } = params;
  return wsInvoke<CommitWorkspaceResult>(GIT_COMMANDS.commit, {
    workspace_id,
    message,
    ...(paths && paths.length > 0 ? { paths } : {}),
    ...rest,
  });
}
