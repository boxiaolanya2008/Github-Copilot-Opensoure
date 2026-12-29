import type { SearchResult } from '@shared/domain/search';
import { recentItemId } from '@shared/domain/search';
import { invoke } from '@/lib/transport';

type UnknownRecord = Record<string, unknown>;

export interface SessionSummary {
  id: string;
  title: string;
  model: string;
  status: string;
  workspaceId: string | null;
  repoId: string | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  branch: string;
  path: string;
  status: string;
  repoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RepositorySummary {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  description: string;
  isPrivate: boolean;
  language: string;
  stars: number;
  defaultBranch: string;
  updatedAt: string;
}

export interface PullRequestSummary {
  id: string;
  number: number;
  title: string;
  state: string;
  author: string;
  repoName: string;
  draft: boolean;
  headRef: string;
  baseRef: string;
  createdAt: string;
  updatedAt: string;
}

export interface IssueSummary {
  id: string;
  number: number;
  title: string;
  state: string;
  author: string;
  repoName: string;
  labels: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AccountSummary {
  login: string;
  name: string;
  host: string;
}

export interface BootstrapSummary {
  account: AccountSummary | null;
  accounts: AccountSummary[];
  recentItems: unknown[];
  onboardingCompleted: boolean;
}

export interface SourceErrors {
  sessions: string | null;
  workspaces: string | null;
  repositories: string | null;
  pullRequests: string | null;
  issues: string | null;
  bootstrap: string | null;
}

export interface HomeFeed {
  sessions: SessionSummary[];
  workspaces: WorkspaceSummary[];
  repositories: RepositorySummary[];
  bootstrap: BootstrapSummary | null;
  errors: SourceErrors;
}

export interface RecentFeed {
  sessions: SessionSummary[];
  workspaces: WorkspaceSummary[];
  repositories: RepositorySummary[];
  errors: SourceErrors;
}

export interface SearchFeed {
  sessions: SessionSummary[];
  workspaces: WorkspaceSummary[];
  repositories: RepositorySummary[];
  pullRequests: PullRequestSummary[];
  issues: IssueSummary[];
  errors: SourceErrors;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickString(record: UnknownRecord, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function pickNullableString(record: UnknownRecord, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

function pickNumber(record: UnknownRecord, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
}

function pickBoolean(record: UnknownRecord, keys: string[]): boolean {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      if (value === 'true' || value === '1') return true;
      if (value === 'false' || value === '0') return false;
    }
  }
  return false;
}

function pickActor(record: UnknownRecord, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (isRecord(value)) {
      const login = pickString(value, ['login', 'name', 'username']);
      if (login) return login;
    }
  }
  return '';
}

function pickLabels(record: UnknownRecord, keys: string[]): string[] {
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value
        .map((entry) => {
          if (typeof entry === 'string') return entry.trim();
          if (isRecord(entry)) return pickString(entry, ['name', 'label']);
          return '';
        })
        .filter((label) => label.length > 0);
    }
    if (typeof value === 'string' && value.trim()) {
      return value
        .split(',')
        .map((label) => label.trim())
        .filter((label) => label.length > 0);
    }
  }
  return [];
}

function pickRepositoryLabel(record: UnknownRecord, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (isRecord(value)) {
      const label = pickString(value, ['fullName', 'full_name', 'name', 'slug', 'repo']);
      if (label) return label;
    }
  }
  return '';
}

function unwrapList(raw: unknown, keys: string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (!isRecord(raw)) return [];
  for (const key of keys) {
    const value = raw[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

function normalizeSession(raw: unknown): SessionSummary | null {
  if (!isRecord(raw)) return null;
  const id = pickString(raw, ['id', 'sessionId', 'session_id']);
  if (!id) return null;
  const createdAt = pickString(raw, ['createdAt', 'created_at']);
  const updatedAt = pickString(raw, ['updatedAt', 'updated_at']) || createdAt;
  return {
    id,
    title: pickString(raw, ['title', 'name']) || 'Untitled session',
    model: pickString(raw, ['model', 'modelId', 'model_id']) || 'Copilot',
    status: pickString(raw, ['status']) || 'idle',
    workspaceId: pickNullableString(raw, ['workspaceId', 'workspace_id']),
    repoId: pickNullableString(raw, ['repoId', 'repo_id']),
    messageCount: pickNumber(raw, ['messageCount', 'message_count']) ?? 0,
    createdAt: createdAt || updatedAt,
    updatedAt,
  };
}

function normalizeWorkspace(raw: unknown): WorkspaceSummary | null {
  if (!isRecord(raw)) return null;
  const id = pickString(raw, ['id', 'workspaceId', 'workspace_id']);
  if (!id) return null;
  const branch = pickString(raw, ['branch', 'gitBranch', 'git_branch']);
  const createdAt = pickString(raw, ['createdAt', 'created_at']);
  const updatedAt = pickString(raw, ['updatedAt', 'updated_at']) || createdAt;
  return {
    id,
    name: pickString(raw, ['name', 'title', 'repoName']) || (branch ? `Workspace · ${branch}` : 'Workspace'),
    branch,
    path: pickString(raw, ['path', 'directory', 'cwd', 'rootPath']),
    status: pickString(raw, ['status', 'state']) || 'idle',
    repoId: pickNullableString(raw, ['repoId', 'repo_id']),
    createdAt,
    updatedAt,
  };
}

function normalizeRepository(raw: unknown): RepositorySummary | null {
  if (!isRecord(raw)) return null;
  const fullNameRaw = pickString(raw, ['fullName', 'full_name', 'nameWithOwner', 'name_with_owner', 'slug']);
  let owner = pickString(raw, ['owner', 'githubOwner', 'github_owner', 'ownerLogin', 'owner_login']);
  let name = pickString(raw, ['name', 'githubRepo', 'github_repo', 'repoName', 'repo_name']);
  if (fullNameRaw.includes('/')) {
    const [rawOwner, ...rest] = fullNameRaw.split('/');
    if (!owner) owner = rawOwner;
    if (!name) name = rest.join('/');
  }
  const id = pickString(raw, ['id', 'repoId', 'repo_id']) || fullNameRaw;
  if (!id && !owner && !name) return null;
  const fullName = owner && name ? `${owner}/${name}` : fullNameRaw || name || id;
  return {
    id: id || fullName,
    owner: owner || 'unknown',
    name: name || id || fullName,
    fullName,
    description: pickString(raw, ['description', 'summary']),
    isPrivate: pickBoolean(raw, ['private', 'isPrivate', 'is_private']),
    language: pickString(raw, ['language', 'primaryLanguage', 'primary_language']),
    stars: pickNumber(raw, ['stars', 'stargazersCount', 'stargazers_count']) ?? 0,
    defaultBranch: pickString(raw, ['defaultBranch', 'default_branch']) || 'main',
    updatedAt: pickString(raw, ['updatedAt', 'updated_at', 'pushedAt', 'pushed_at']),
  };
}

function normalizePullRequest(raw: unknown): PullRequestSummary | null {
  if (!isRecord(raw)) return null;
  const number = pickNumber(raw, ['number', 'prNumber', 'pr_number']) ?? 0;
  const id = pickString(raw, ['id', 'prId', 'pr_id']) || (number ? `pr-${number}` : '');
  if (!id) return null;
  const draft = pickBoolean(raw, ['draft', 'isDraft', 'is_draft']);
  const createdAt = pickString(raw, ['createdAt', 'created_at']);
  const updatedAt = pickString(raw, ['updatedAt', 'updated_at']) || createdAt;
  return {
    id,
    number,
    title: pickString(raw, ['title', 'name']) || (number ? `Pull request #${number}` : 'Pull request'),
    state: pickString(raw, ['state', 'status']) || (draft ? 'draft' : 'open'),
    author: pickActor(raw, ['author', 'user', 'createdBy']),
    repoName: pickRepositoryLabel(raw, ['repo', 'repository', 'repoName', 'repo_name', 'repoFullName', 'repo_full_name']) || pickString(raw, ['repoId', 'repo_id']),
    draft,
    headRef: pickString(raw, ['headRef', 'head_ref', 'sourceBranch', 'source_branch']),
    baseRef: pickString(raw, ['baseRef', 'base_ref', 'targetBranch', 'target_branch']),
    createdAt,
    updatedAt,
  };
}

function normalizeIssue(raw: unknown): IssueSummary | null {
  if (!isRecord(raw)) return null;
  const number = pickNumber(raw, ['number', 'issueNumber', 'issue_number']) ?? 0;
  const id = pickString(raw, ['id', 'issueId', 'issue_id']) || (number ? `issue-${number}` : '');
  if (!id) return null;
  const createdAt = pickString(raw, ['createdAt', 'created_at']);
  const updatedAt = pickString(raw, ['updatedAt', 'updated_at']) || createdAt;
  return {
    id,
    number,
    title: pickString(raw, ['title', 'name']) || (number ? `Issue #${number}` : 'Issue'),
    state: pickString(raw, ['state', 'status']) || 'open',
    author: pickActor(raw, ['author', 'user', 'createdBy']),
    repoName: pickRepositoryLabel(raw, ['repo', 'repository', 'repoName', 'repo_name', 'repoFullName', 'repo_full_name']) || pickString(raw, ['repoId', 'repo_id']),
    labels: pickLabels(raw, ['labels', 'tags']),
    createdAt,
    updatedAt,
  };
}

function normalizeAccount(raw: unknown): AccountSummary | null {
  if (!isRecord(raw)) return null;
  const login = pickString(raw, ['login', 'username', 'name']);
  if (!login) return null;
  return {
    login,
    name: pickString(raw, ['name', 'displayName', 'login']) || login,
    host: pickString(raw, ['host', 'hostname']) || 'github.com',
  };
}

export function normalizeBootstrap(raw: unknown): BootstrapSummary {
  if (!isRecord(raw)) {
    return { account: null, accounts: [], recentItems: [], onboardingCompleted: false };
  }
  const accounts = Array.isArray(raw.accounts)
    ? raw.accounts.map(normalizeAccount).filter((account): account is AccountSummary => account !== null)
    : [];
  const onboarding = isRecord(raw.onboarding) ? raw.onboarding : null;
  return {
    account: normalizeAccount(raw.account) ?? accounts[0] ?? null,
    accounts,
    recentItems: Array.isArray(raw.recentItems) ? raw.recentItems : [],
    onboardingCompleted: onboarding !== null && onboarding.completed === true,
  };
}

export async function fetchSessionSummaries(): Promise<SessionSummary[]> {
  const raw = await invoke<unknown>('sessions.list');
  return unwrapList(raw, ['sessions', 'items', 'data'])
    .map(normalizeSession)
    .filter((session): session is SessionSummary => session !== null);
}

export async function fetchWorkspaceSummaries(): Promise<WorkspaceSummary[]> {
  const raw = await invoke<unknown>('workspaces.list');
  return unwrapList(raw, ['workspaces', 'items', 'data'])
    .map(normalizeWorkspace)
    .filter((workspace): workspace is WorkspaceSummary => workspace !== null);
}

export async function fetchRepositorySummaries(): Promise<RepositorySummary[]> {
  const raw = await invoke<unknown>('repos.list');
  return unwrapList(raw, ['repositories', 'repos', 'items', 'data'])
    .map(normalizeRepository)
    .filter((repository): repository is RepositorySummary => repository !== null);
}

export async function fetchPullRequestSummaries(): Promise<PullRequestSummary[]> {
  const raw = await invoke<unknown>('pulls.list');
  return unwrapList(raw, ['pulls', 'pullRequests', 'pull_requests', 'items', 'data'])
    .map(normalizePullRequest)
    .filter((pull): pull is PullRequestSummary => pull !== null);
}

export async function fetchIssueSummaries(): Promise<IssueSummary[]> {
  const raw = await invoke<unknown>('issues.list');
  return unwrapList(raw, ['issues', 'items', 'data'])
    .map(normalizeIssue)
    .filter((issue): issue is IssueSummary => issue !== null);
}

export async function fetchBootstrapSummary(): Promise<BootstrapSummary> {
  const raw = await invoke<unknown>('app.bootstrap');
  return normalizeBootstrap(raw);
}

export function emptySourceErrors(): SourceErrors {
  return {
    sessions: null,
    workspaces: null,
    repositories: null,
    pullRequests: null,
    issues: null,
    bootstrap: null,
  };
}

export function errorMessage(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  if (typeof reason === 'string') return reason;
  return 'Request failed';
}

function settleList<T>(result: PromiseSettledResult<T[]>): { items: T[]; error: string | null } {
  if (result.status === 'fulfilled') return { items: result.value, error: null };
  return { items: [], error: errorMessage(result.reason) };
}

export async function loadHomeFeed(): Promise<HomeFeed> {
  const [sessionsResult, workspacesResult, repositoriesResult, bootstrapResult] = await Promise.allSettled([
    fetchSessionSummaries(),
    fetchWorkspaceSummaries(),
    fetchRepositorySummaries(),
    fetchBootstrapSummary(),
  ]);
  const errors = emptySourceErrors();
  const sessions = settleList(sessionsResult);
  const workspaces = settleList(workspacesResult);
  const repositories = settleList(repositoriesResult);
  errors.sessions = sessions.error;
  errors.workspaces = workspaces.error;
  errors.repositories = repositories.error;
  let bootstrap: BootstrapSummary | null = null;
  if (bootstrapResult.status === 'fulfilled') {
    bootstrap = bootstrapResult.value;
  } else {
    errors.bootstrap = errorMessage(bootstrapResult.reason);
  }
  return {
    sessions: sessions.items,
    workspaces: workspaces.items,
    repositories: repositories.items,
    bootstrap,
    errors,
  };
}

export async function loadRecentFeed(): Promise<RecentFeed> {
  const [sessionsResult, workspacesResult, repositoriesResult] = await Promise.allSettled([
    fetchSessionSummaries(),
    fetchWorkspaceSummaries(),
    fetchRepositorySummaries(),
  ]);
  const errors = emptySourceErrors();
  const sessions = settleList(sessionsResult);
  const workspaces = settleList(workspacesResult);
  const repositories = settleList(repositoriesResult);
  errors.sessions = sessions.error;
  errors.workspaces = workspaces.error;
  errors.repositories = repositories.error;
  return {
    sessions: sessions.items,
    workspaces: workspaces.items,
    repositories: repositories.items,
    errors,
  };
}

export async function loadSearchFeed(): Promise<SearchFeed> {
  const [sessionsResult, workspacesResult, repositoriesResult, pullsResult, issuesResult] = await Promise.allSettled([
    fetchSessionSummaries(),
    fetchWorkspaceSummaries(),
    fetchRepositorySummaries(),
    fetchPullRequestSummaries(),
    fetchIssueSummaries(),
  ]);
  const errors = emptySourceErrors();
  const sessions = settleList(sessionsResult);
  const workspaces = settleList(workspacesResult);
  const repositories = settleList(repositoriesResult);
  const pulls = settleList(pullsResult);
  const issues = settleList(issuesResult);
  errors.sessions = sessions.error;
  errors.workspaces = workspaces.error;
  errors.repositories = repositories.error;
  errors.pullRequests = pulls.error;
  errors.issues = issues.error;
  return {
    sessions: sessions.items,
    workspaces: workspaces.items,
    repositories: repositories.items,
    pullRequests: pulls.items,
    issues: issues.items,
    errors,
  };
}

export function repositoryHref(repository: Pick<RepositorySummary, 'owner' | 'name'>): string {
  return `/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`;
}

export function workspaceHref(workspace: Pick<WorkspaceSummary, 'id'>): string {
  return `/workspaces/${encodeURIComponent(workspace.id)}`;
}

export function sessionHref(session: Pick<SessionSummary, 'id'>): string {
  return `/chats/${encodeURIComponent(session.id)}`;
}

function joinNonEmpty(parts: Array<string | null | undefined>, separator = ' · '): string {
  return parts.filter((part): part is string => typeof part === 'string' && part.length > 0).join(separator);
}

export function sessionToSearchResult(session: SessionSummary): SearchResult {
  return {
    id: recentItemId('session', session.id),
    key: session.id,
    kind: 'session',
    title: session.title,
    subtitle: joinNonEmpty([
      session.model,
      session.messageCount > 0 ? `${session.messageCount} ${session.messageCount === 1 ? 'message' : 'messages'}` : '',
    ]),
    description: '',
    href: sessionHref(session),
    updatedAt: session.updatedAt,
    keywords: [session.id, session.model, session.status, session.workspaceId ?? '', session.repoId ?? ''].filter(Boolean),
    status: session.status,
  };
}

export function workspaceToSearchResult(workspace: WorkspaceSummary): SearchResult {
  return {
    id: recentItemId('workspace', workspace.id),
    key: workspace.id,
    kind: 'workspace',
    title: workspace.name,
    subtitle: joinNonEmpty([workspace.branch, workspace.path]) || 'Workspace',
    description: '',
    href: workspaceHref(workspace),
    updatedAt: workspace.updatedAt,
    keywords: [workspace.id, workspace.name, workspace.branch, workspace.path, workspace.status, workspace.repoId ?? ''].filter(Boolean),
    status: workspace.status,
  };
}

export function repositoryToSearchResult(repository: RepositorySummary): SearchResult {
  const visibility = repository.isPrivate ? 'private' : 'public';
  return {
    id: recentItemId('repository', repository.id),
    key: repository.id,
    kind: 'repository',
    title: repository.fullName,
    subtitle: joinNonEmpty([repository.description, repository.language]) || 'Repository',
    description: repository.description,
    href: repositoryHref(repository),
    updatedAt: repository.updatedAt,
    keywords: [
      repository.id,
      repository.owner,
      repository.name,
      repository.fullName,
      repository.language,
      repository.defaultBranch,
      visibility,
    ].filter(Boolean),
    status: visibility,
  };
}

export function pullRequestToSearchResult(pull: PullRequestSummary): SearchResult {
  const status = pull.draft ? 'draft' : pull.state;
  const reference = joinNonEmpty([pull.repoName, pull.number ? `#${pull.number}` : ''], ' ');
  return {
    id: recentItemId('pull-request', pull.id),
    key: pull.id,
    kind: 'pull-request',
    title: pull.title,
    subtitle: joinNonEmpty([reference, pull.author ? `by ${pull.author}` : '', pull.headRef && pull.baseRef ? `${pull.headRef} → ${pull.baseRef}` : '']),
    description: '',
    href: pull.number ? `/pulls/${pull.number}` : '/pulls',
    updatedAt: pull.updatedAt,
    keywords: [pull.id, String(pull.number), pull.repoName, pull.author, pull.state, status, pull.headRef, pull.baseRef].filter(Boolean),
    status,
  };
}

export function issueToSearchResult(issue: IssueSummary): SearchResult {
  const reference = joinNonEmpty([issue.repoName, issue.number ? `#${issue.number}` : ''], ' ');
  return {
    id: recentItemId('issue', issue.id),
    key: issue.id,
    kind: 'issue',
    title: issue.title,
    subtitle: joinNonEmpty([reference, issue.author ? `by ${issue.author}` : '', issue.labels.join(', ')]),
    description: '',
    href: issue.number ? `/issues/${issue.number}` : '/issues',
    updatedAt: issue.updatedAt,
    keywords: [issue.id, String(issue.number), issue.repoName, issue.author, issue.state, issue.labels.join(' ')].filter(Boolean),
    status: issue.state,
  };
}

export function buildSearchResults(feed: Pick<SearchFeed, 'sessions' | 'workspaces' | 'repositories' | 'pullRequests' | 'issues'>): SearchResult[] {
  return [
    ...feed.sessions.map(sessionToSearchResult),
    ...feed.pullRequests.map(pullRequestToSearchResult),
    ...feed.issues.map(issueToSearchResult),
    ...feed.repositories.map(repositoryToSearchResult),
    ...feed.workspaces.map(workspaceToSearchResult),
  ];
}

export function sessionsToSearchResults(sessions: SessionSummary[]): SearchResult[] {
  return sessions.map(sessionToSearchResult);
}

export function workspacesToSearchResults(workspaces: WorkspaceSummary[]): SearchResult[] {
  return workspaces.map(workspaceToSearchResult);
}

export function repositoriesToSearchResults(repositories: RepositorySummary[]): SearchResult[] {
  return repositories.map(repositoryToSearchResult);
}
