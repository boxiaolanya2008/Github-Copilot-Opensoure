import { wsInvoke } from '@/protocol/client';
import {
  REPOSITORY_COMMANDS,
  type RepositoryCodeResult,
  type RepositoryCommitDetail,
  type RepositoryCommitMetadataResult,
  type RepositoryFilePathsResult,
  type RepositoryMetadata,
  type RepositorySummary,
  type RepositoryTarget,
  type RepositoryVisibility,
} from '@shared/domain/repositories';
import { targetParams } from '@/stores/repositoryStore';

const REQUEST_TIMEOUT_MS = 30000;

export type RepositoryTargetInput = RepositoryTarget | RepositorySummary;

function resolveTarget(value: RepositoryTargetInput): RepositoryTarget {
  if ('repo' in value) return value;
  return { owner: value.owner, repo: value.name, accountId: value.githubAccountId };
}

function invoke<T>(command: string, params: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  return wsInvoke<T>(command, params, { signal, queueIfDisconnected: false, timeoutMs: REQUEST_TIMEOUT_MS });
}

export interface RepositoryCodeRequest {
  target: RepositoryTargetInput;
  path: string;
  reference?: string;
  commitSha?: string;
  includeLastCommit?: boolean;
}

export function fetchRepositoryCode(request: RepositoryCodeRequest, signal?: AbortSignal): Promise<RepositoryCodeResult> {
  return invoke<RepositoryCodeResult>(
    REPOSITORY_COMMANDS.code,
    {
      ...targetParams(resolveTarget(request.target)),
      path: request.path,
      ref_name: request.reference ?? '',
      commit_sha: request.commitSha,
      ...(request.includeLastCommit === false ? { include_last_commit: false } : {}),
    },
    signal,
  );
}

export function fetchRepositoryCommitMetadata(
  target: RepositoryTargetInput,
  commitSha: string,
  path: string,
  entryPaths: string[],
  includeLatestCommit: boolean,
  signal?: AbortSignal,
): Promise<RepositoryCommitMetadataResult> {
  return invoke<RepositoryCommitMetadataResult>(
    REPOSITORY_COMMANDS.commitMetadata,
    {
      ...targetParams(resolveTarget(target)),
      commit_sha: commitSha,
      path,
      entry_paths: entryPaths,
      include_latest_commit: includeLatestCommit,
    },
    signal,
  );
}

export interface RepositoryCommitsRequest {
  target: RepositoryTargetInput;
  reference: string;
  path?: string;
  after?: string;
}

export interface RepositoryCommitsResult {
  commits: import('@shared/domain/repositories').RepositoryCommit[];
  nextCursor: string | null;
  commitSha?: string;
  reference?: string;
}

export function fetchRepositoryCommits(request: RepositoryCommitsRequest, signal?: AbortSignal): Promise<RepositoryCommitsResult> {
  return invoke<RepositoryCommitsResult>(
    REPOSITORY_COMMANDS.commits,
    {
      ...targetParams(resolveTarget(request.target)),
      reference: request.reference,
      path: request.path ?? '',
      after: request.after,
    },
    signal,
  );
}

export function fetchRepositoryCommit(target: RepositoryTargetInput, sha: string, signal?: AbortSignal): Promise<RepositoryCommitDetail> {
  const resolved = resolveTarget(target);
  return invoke<RepositoryCommitDetail>(
    REPOSITORY_COMMANDS.commit,
    { ...targetParams(resolved), sha, workspace_id: `commit:${resolved.owner}/${resolved.repo}:${sha}` },
    signal,
  );
}

export function searchRepositoryBranches(target: RepositoryTargetInput, query: string, signal?: AbortSignal): Promise<string[]> {
  return invoke<string[]>(REPOSITORY_COMMANDS.branches, { ...targetParams(resolveTarget(target)), query }, signal).then((result) =>
    Array.isArray(result) ? result : [],
  );
}

export function fetchRepositoryMetadata(target: RepositoryTargetInput, signal?: AbortSignal): Promise<RepositoryMetadata> {
  return invoke<RepositoryMetadata>(REPOSITORY_COMMANDS.metadata, targetParams(resolveTarget(target)), signal);
}

export function fetchRepositoryVisibility(target: RepositoryTargetInput, signal?: AbortSignal): Promise<RepositoryVisibility> {
  return invoke<boolean | RepositoryVisibility>(REPOSITORY_COMMANDS.visibility, targetParams(resolveTarget(target)), signal).then((result) =>
    typeof result === 'boolean' ? { private: result, archived: false } : result,
  );
}

export function fetchRepositoryFilePaths(target: RepositoryTargetInput, reference?: string, signal?: AbortSignal): Promise<RepositoryFilePathsResult> {
  return invoke<RepositoryFilePathsResult>(
    REPOSITORY_COMMANDS.filePaths,
    { ...targetParams(resolveTarget(target)), ref_name: reference ?? '' },
    signal,
  );
}

export function fetchRepositoryAccess(workspaceId: string, signal?: AbortSignal): Promise<{ status: string; reason?: string }> {
  return invoke<{ status: string; reason?: string }>(REPOSITORY_COMMANDS.access, { workspace_id: workspaceId }, signal);
}
