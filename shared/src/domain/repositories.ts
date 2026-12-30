export type RepositorySubscription = 'subscribed' | 'unsubscribed' | 'ignored';

export type RepositoryFileKind = 'file' | 'directory' | 'symlink' | 'submodule';

export type RepositoryFilePreview =
  | { kind: 'text'; text: string }
  | { kind: 'image'; base64: string; mediaType: string }
  | { kind: 'unavailable'; reason: string };

export interface RepositorySummary {
  id: string;
  name: string;
  owner: string;
  fullName: string;
  description: string | null;
  defaultBranch: string;
  isPrivate: boolean;
  isArchived: boolean;
  archivedAt: string | null;
  htmlUrl: string;
  githubAccountId?: string;
  githubHost?: string;
  language: string | null;
  stars: number;
  forks: number;
  watching: number;
  viewerHasStarred: boolean;
  viewerSubscription: RepositorySubscription;
  createdAt: string;
  updatedAt: string;
}

export interface RepositoryCreateInput {
  name: string;
  description?: string;
  isPrivate?: boolean;
  autoInit?: boolean;
  owner?: string;
  githubAccountId?: string;
}

export interface RepositoryTarget {
  owner: string;
  repo: string;
  accountId?: string;
  projectId?: string;
}

export interface RepositoryFileLastCommit {
  message: string;
  committedAt: string;
  pullRequestNumber?: number | null;
}

export interface RepositoryFileEntry {
  name: string;
  path: string;
  kind: RepositoryFileKind;
  size: number | null;
  lastCommit?: RepositoryFileLastCommit | null;
  lastCommitUnavailable?: boolean;
}

export interface RepositoryCoauthor {
  name: string;
  avatarUrl?: string | null;
  user?: { login: string } | null;
}

export interface RepositoryLatestCommit {
  sha: string;
  message: string;
  committedAt: string;
  authorName: string | null;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  coauthors?: RepositoryCoauthor[];
  pullRequestNumber?: number | null;
  commitCount: number;
}

export interface RepositoryCodeBase {
  defaultBranch: string;
  reference: string;
  commitSha: string | null;
  repositoryUrl: string;
}

export interface RepositoryDirectoryResult extends RepositoryCodeBase {
  kind: 'directory';
  truncated: boolean;
  entries: RepositoryFileEntry[];
  latestCommit?: RepositoryLatestCommit | null;
  latestCommitUnavailable?: boolean;
}

export interface RepositoryFileResult extends RepositoryCodeBase {
  kind: 'file';
  size: number | null;
  preview: RepositoryFilePreview;
}

export interface RepositoryEmptyResult {
  kind: 'empty';
  defaultBranch: string;
  reference: string;
  repositoryUrl: string;
}

export type RepositoryCodeResult = RepositoryDirectoryResult | RepositoryFileResult | RepositoryEmptyResult;

export interface RepositoryCommit {
  sha: string;
  message: string;
  committedAt: string;
  author: {
    name: string | null;
    avatarUrl?: string | null;
    user: { login: string } | null;
  };
  coauthors?: RepositoryCoauthor[];
  pullRequestNumber?: number | null;
  signature?: { state: string } | null;
}

export interface RepositoryCommitFile {
  path: string;
  oldPath?: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'copied';
  additions: number;
  deletions: number;
  patch: string;
}

export interface RepositoryCommitStats {
  insertions: number;
  deletions: number;
}

export interface RepositoryCommitDetail {
  sha: string;
  message: string;
  committedAt: string;
  authorName: string | null;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  coauthors: RepositoryCoauthor[];
  parentCount: number;
  parentShas: string[];
  pullRequestNumber: number | null;
  pullRequestBaseRef: string | null;
  signature?: { state: string } | null;
  files: RepositoryCommitFile[];
  stats: RepositoryCommitStats;
}

export interface RepositoryCommitMetadataEntry {
  path: string;
  lastCommit: RepositoryFileLastCommit | null;
}

export interface RepositoryCommitMetadataResult {
  latestCommit?: RepositoryLatestCommit | null;
  entries: RepositoryCommitMetadataEntry[];
}

export type RepositoryDeploymentsState =
  | { status: 'ready'; totalCount: number; items: RepositoryDeploymentItem[] }
  | { status: 'error'; error: string };

export interface RepositoryDeploymentItem {
  environment: string;
  state: string | null;
  environmentUrl: string | null;
  updatedAt: string;
  creator: { login: string; avatarUrl: string; type?: string } | null;
}

export type RepositoryActivityState =
  | { status: 'ready'; weeks: RepositoryActivityWeek[] }
  | { status: 'error'; error: string };

export interface RepositoryActivityWeek {
  week: number;
  total: number;
  days: number[];
}

export type RepositoryContributorsState =
  | { status: 'ready'; hasMore: boolean; totalCount: number; items: RepositoryContributor[] }
  | { status: 'error'; error: string }
  | { status: 'unavailable'; reason: string };

export interface RepositoryContributor {
  login: string;
  avatarUrl: string;
  url: string;
}

export interface RepositoryLanguage {
  name: string;
  color: string | null;
  size: number;
}

export interface RepositoryRelease {
  name: string | null;
  tagName: string;
  url: string;
  publishedAt: string | null;
  isPrerelease: boolean;
  isDraft: boolean;
}

export interface RepositoryMetadata {
  url: string;
  description: string | null;
  homepageUrl: string | null;
  hasIssuesEnabled: boolean;
  topics: string[];
  stars: number;
  watching: number;
  forks: number;
  viewerHasStarred: boolean;
  viewerSubscription: RepositorySubscription | null;
  license: { name: string; spdxId: string | null } | null;
  release: RepositoryRelease | null;
  releaseCount: number;
  deployments: RepositoryDeploymentsState;
  activity: RepositoryActivityState;
  languages: RepositoryLanguage[];
  languageBytes: number;
  contributors: RepositoryContributorsState;
}

export interface RepositoryVisibility {
  private: boolean;
  archived: boolean;
  archivedAt?: string | null;
}

export interface RepositoryFilePathsResult {
  paths: string[];
  truncated: boolean;
}

export interface RepositoryListResult {
  repositories: RepositorySummary[];
}

export interface RepositoryTreeEntry {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size: number | null;
}

export interface RepositoryTreeResult {
  owner: string;
  repo: string;
  reference: string;
  commitSha: string | null;
  truncated: boolean;
  entries: RepositoryTreeEntry[];
}

export interface RepositoryFileContentResult {
  owner: string;
  repo: string;
  path: string;
  reference: string;
  sha: string;
  size: number;
  contentType: string | null;
  encoding: 'base64' | 'utf-8';
  content: string | null;
  base64: string | null;
  isBinary: boolean;
}

export interface RepositorySearchResponse extends RepositoryListResult {
  totalCount: number;
  incompleteResults: boolean;
}

export interface RepositoryAddResult {
  repository: RepositorySummary;
  added: true;
}

export interface RepositoryStarResult {
  starred: boolean;
  stars: number;
}

export interface RepositorySubscriptionResult {
  subscription: RepositorySubscription;
  watching: number;
}

export const REPOSITORY_CAPABILITIES = {
  code: true,
  issues: true,
  pullRequests: true,
} as const;

export interface RepositoryTokenUsage {
  repository: string;
  uploadedTokens: number;
  downloadedTokens: number;
  sessionCount: number;
}

export interface RepositoryTokenUsageSession {
  id?: string;
  repositoryId?: string;
  workspaceId?: string;
  tokenUsage?: unknown;
}

export interface RepositoryTokenUsageWorkspace {
  id?: string;
  repositoryFullName?: string | null;
  repositoryId?: string | null;
}

function readTokenTotal(value: unknown, keys: readonly string[]): number {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 0;
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    const raw = record[key];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.floor(raw);
    if (typeof raw === 'string' && raw.trim().length > 0) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
    }
  }
  return 0;
}

export function aggregateRepositoryTokenUsage(
  sessions: readonly RepositoryTokenUsageSession[],
  workspaces: readonly RepositoryTokenUsageWorkspace[],
  repositoryFullName: string,
): RepositoryTokenUsage {
  const target = repositoryFullName.trim().toLowerCase();
  const workspaceIds = new Set<string>();
  if (target.length > 0) {
    for (const workspace of workspaces) {
      if (typeof workspace.id !== 'string' || workspace.id.length === 0) continue;
      const fullName = typeof workspace.repositoryFullName === 'string' ? workspace.repositoryFullName.trim().toLowerCase() : '';
      const repositoryId = typeof workspace.repositoryId === 'string' ? workspace.repositoryId.trim().toLowerCase() : '';
      if (fullName === target || repositoryId === target) workspaceIds.add(workspace.id);
    }
  }
  let uploadedTokens = 0;
  let downloadedTokens = 0;
  let sessionCount = 0;
  if (target.length > 0) {
    for (const session of sessions) {
      const sessionRepository = typeof session.repositoryId === 'string' ? session.repositoryId.trim().toLowerCase() : '';
      const matchesWorkspace = typeof session.workspaceId === 'string' && workspaceIds.has(session.workspaceId);
      if (sessionRepository !== target && !matchesWorkspace) continue;
      sessionCount += 1;
      uploadedTokens += readTokenTotal(session.tokenUsage, ['totalInputTokens', 'total_input_tokens', 'inputTokens', 'input_tokens']);
      downloadedTokens += readTokenTotal(session.tokenUsage, ['totalOutputTokens', 'total_output_tokens', 'outputTokens', 'output_tokens']);
    }
  }
  return { repository: repositoryFullName.trim(), uploadedTokens, downloadedTokens, sessionCount };
}

export const REPOSITORY_COMMANDS = {
  list: 'list_repositories',
  get: 'get_repository',
  tree: 'get_repository_tree',
  file: 'get_repository_file',
  listBranches: 'list_branches',
  listCommits: 'list_commits',
  getCommit: 'get_commit',
  search: 'search_repositories',
  createRepository: 'create_repository',
  add: 'repos_add',
  code: 'get_repository_code',
  commitMetadata: 'get_repository_commit_metadata',
  filePaths: 'get_repository_file_paths',
  commits: 'get_repository_commits',
  commit: 'get_repository_commit',
  branches: 'search_repository_branches',
  metadata: 'get_repository_metadata',
  visibility: 'get_repository_visibility',
  setStarred: 'set_repository_starred',
  setSubscription: 'set_repository_subscription',
  create: 'create_repository_from_path',
  delete: 'delete_repository',
  access: 'check_repository_access',
  tokenUsage: 'get_repository_token_usage',
} as const;

export const REPOSITORY_COLORS = ['neutral', 'green', 'blue', 'violet', 'pink', 'red', 'orange', 'yellow'] as const;
export type RepositoryColor = (typeof REPOSITORY_COLORS)[number];

export const REPOSITORY_COLOR_LABELS: Record<RepositoryColor, string> = {
  neutral: 'Neutral',
  green: 'Green',
  blue: 'Blue',
  violet: 'Violet',
  pink: 'Pink',
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
};
