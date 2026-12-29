import { wsInvoke } from '@/protocol/client';
import {
  GIT_COMMANDS,
  type DiffDocumentManifest,
  type DiffDocumentRowsResponse,
  type GitBranch,
  type GitChangeMode,
  type GitStatus,
  type InlineReviewComment,
  type WorkspaceFileDiff,
} from '@shared/domain/git';

export interface ManifestOptions {
  commitSha?: string;
  ignoreWhitespace?: boolean;
}

export function getDiffDocumentManifest(workspaceId: string, mode: GitChangeMode = 'branch', options: ManifestOptions = {}): Promise<DiffDocumentManifest> {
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
  request_id?: string;
}): Promise<WorkspaceFileDiff> {
  return wsInvoke<WorkspaceFileDiff>(GIT_COMMANDS.getWorkspaceFileDiff, { ...params });
}

export async function saveInlineReviewComment(params: {
  workspace_id: string;
  path?: string;
  line?: number;
  side?: 'old' | 'new';
  body: string;
  author?: string;
  parent_id?: string;
  resolved?: boolean;
}): Promise<InlineReviewComment | null> {
  const result = await wsInvoke<{ comment?: InlineReviewComment }>(GIT_COMMANDS.saveInlineReviewComment, { ...params });
  return result?.comment ?? null;
}

export function getGitStatus(workspaceId: string): Promise<GitStatus> {
  return wsInvoke<GitStatus>(GIT_COMMANDS.getGitStatus, { workspace_id: workspaceId });
}

export function getBranches(workspaceId: string): Promise<{ workspace_id: string; branches: GitBranch[]; default_branch: string; current_branch: string }> {
  return wsInvoke(GIT_COMMANDS.getBranches, { workspace_id: workspaceId });
}
