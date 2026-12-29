import { wsInvoke } from '@/protocol/client';
import {
  GLOBAL_SEARCH_COMMAND,
  groupSearchResults,
  type GlobalSearchGroup,
  type GlobalSearchResultItem,
  type GlobalSearchResultType,
  type GlobalSearchScope,
  type RecentItemEntry,
  type RecentItemKind,
  type SearchAllResponse,
} from '@shared/domain/search';

export interface SessionRow {
  kind: 'workspace' | 'chat';
  id: string;
  name: string;
  projectId: string | null;
  projectName: string;
  repositoryPageHref: string | null;
  branch: string;
  path: string | null;
  environmentLabel: string;
  workspaceType: string | null;
  isArchived: boolean;
  isPinned: boolean;
  hasUnread: boolean;
  prNumber: number | null;
  prState: string | null;
  createdAtMs: number;
  updatedAtMs: number;
  selectionKey: string;
  href: string;
}

export interface RepositoryRow {
  id: string;
  name: string;
  owner: string;
  repo: string;
  host: string;
  defaultBranch: string;
  updatedAtMs: number;
  href: string;
}

export interface PullRequestRow {
  id: string;
  number: number;
  title: string;
  repositoryName: string;
  state: string;
  href: string;
  updatedAtMs: number;
}

export interface IssueRow {
  id: string;
  number: number;
  title: string;
  repositoryName: string;
  state: string;
  href: string;
  updatedAtMs: number;
}

export interface SearchSources {
  sessions: SessionRow[];
  repositories: RepositoryRow[];
  pullRequests: PullRequestRow[];
  issues: IssueRow[];
  errors: string[];
}

type JsonRecord = Record<string, unknown>;

const EMPTY_SOURCES: SearchSources = { sessions: [], repositories: [], pullRequests: [], issues: [], errors: [] };

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function asTime(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function extractArray(data: unknown, keys: string[]): JsonRecord[] {
  if (Array.isArray(data)) return data.filter((entry): entry is JsonRecord => asRecord(entry) !== null);
  const record = asRecord(data);
  if (!record) return [];
  for (const key of [...keys, 'items']) {
    const value = record[key];
    if (Array.isArray(value)) return value.filter((entry): entry is JsonRecord => asRecord(entry) !== null);
  }
  const nested = asRecord(record.data);
  if (nested) return extractArray(nested, keys);
  return [];
}

function normalizeWorkspace(row: JsonRecord): SessionRow | null {
  const id = asString(row.id) || asString(row.workspaceId);
  if (!id) return null;
  const lifecycle = asString(row.lifecycleStatus);
  const name = asString(row.name) || asString(row.title) || 'Untitled';
  const projectId = asString(row.repositoryId) || asString(row.projectId) || null;
  const projectName = asString(row.repositoryName) || asString(row.projectName);
  const prNumber = asNumber(row.prNumber) ?? asNumber(row.pullRequestNumber);
  const prState = asString(row.prState) || asString(row.pullRequestState) || null;
  return {
    kind: 'workspace',
    id,
    name,
    projectId,
    projectName,
    repositoryPageHref: projectId ? `/repositories/${projectId}` : null,
    branch: asString(row.branch),
    path: asString(row.displayPath) || asString(row.path) || null,
    environmentLabel: asString(row.environmentLabel) || (asString(row.workspaceType) === 'cloud' ? 'Cloud' : 'Local'),
    workspaceType: asString(row.workspaceType) || null,
    isArchived: lifecycle === 'archived' || row.isArchived === true,
    isPinned: row.isPinned === true || row.pinned === true,
    hasUnread: row.hasUnread === true || row.unread === true,
    prNumber,
    prState,
    createdAtMs: asTime(row.createdAt),
    updatedAtMs: asTime(row.updatedAt),
    selectionKey: `workspace:${id}`,
    href: `/workspaces/${id}`,
  };
}

function normalizeChat(row: JsonRecord): SessionRow | null {
  const id = asString(row.id) || asString(row.sessionId);
  if (!id) return null;
  const title = asString(row.title).trim() || asString(row.name).trim() || 'Untitled chat';
  return {
    kind: 'chat',
    id,
    name: title,
    projectId: null,
    projectName: '',
    repositoryPageHref: null,
    branch: '',
    path: asString(row.cwd) || null,
    environmentLabel: asString(row.executionLocation) === 'cloud' ? 'Cloud' : 'Local',
    workspaceType: null,
    isArchived: row.archivedAt != null || row.isArchived === true,
    isPinned: row.isPinned === true || row.pinned === true,
    hasUnread: row.hasUnread === true,
    prNumber: null,
    prState: null,
    createdAtMs: asTime(row.createdAt),
    updatedAtMs: asTime(row.updatedAt),
    selectionKey: `chat:${id}`,
    href: `/chats/${id}`,
  };
}

function normalizeRepository(row: JsonRecord): RepositoryRow | null {
  const id = asString(row.id);
  const owner = asString(row.githubOwner) || asString(row.owner) || asString(row.ownerLogin);
  const repo = asString(row.githubRepo) || asString(row.repo) || asString(row.name);
  if (!id && !repo) return null;
  const name = asString(row.name) || (owner && repo ? `${owner}/${repo}` : repo);
  return {
    id: id || `${owner}/${repo}`,
    name,
    owner,
    repo,
    host: asString(row.githubHost) || asString(row.host) || 'github.com',
    defaultBranch: asString(row.defaultBranch) || asString(row.githubDefaultBranch) || 'main',
    updatedAtMs: asTime(row.updatedAt) || asTime(row.lastUsedAt) || asTime(row.createdAt),
    href: owner && repo ? `/${owner}/${repo}` : `/repositories/${id}`,
  };
}

function normalizePullRequest(row: JsonRecord): PullRequestRow | null {
  const number = asNumber(row.number) ?? asNumber(row.prNumber);
  const id = asString(row.id) || (number !== null ? String(number) : '');
  if (!id && number === null) return null;
  const repository = asRecord(row.repository);
  const repositoryName =
    asString(row.repositoryName) ||
    (repository ? asString(repository.nameWithOwner) || asString(repository.name) : '') ||
    (asString(row.repo) ? `${asString(row.repoOwner)}/${asString(row.repo)}`.replace(/^\//, '') : '');
  return {
    id: id || String(number),
    number: number ?? 0,
    title: asString(row.title) || `PR #${number ?? ''}`.trim(),
    repositoryName,
    state: asString(row.state) || 'open',
    href: number !== null ? `/pulls/${number}` : `/pulls/${id}`,
    updatedAtMs: asTime(row.updatedAt) || asTime(row.createdAt),
  };
}

function normalizeIssue(row: JsonRecord): IssueRow | null {
  const number = asNumber(row.number) ?? asNumber(row.issueNumber);
  const id = asString(row.id) || (number !== null ? String(number) : '');
  if (!id && number === null) return null;
  const repository = asRecord(row.repository);
  const repositoryName =
    asString(row.repositoryName) ||
    (repository ? asString(repository.nameWithOwner) || asString(repository.name) : '') ||
    '';
  return {
    id: id || String(number),
    number: number ?? 0,
    title: asString(row.title) || `Issue #${number ?? ''}`.trim(),
    repositoryName,
    state: asString(row.state) || 'open',
    href: number !== null ? `/issues/${number}` : `/issues/${id}`,
    updatedAtMs: asTime(row.updatedAt) || asTime(row.createdAt),
  };
}

export async function fetchSearchSources(signal?: AbortSignal): Promise<SearchSources> {
  const options = signal ? { timeoutMs: 5000, queueIfDisconnected: false, signal } : undefined;
  const run = async (command: string, params: Record<string, unknown>, keys: string[]) => {
    try {
      const data = await wsInvoke<unknown>(command, params, options);
      return { rows: extractArray(data, keys) };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return { rows: [], error: undefined };
      return { rows: [], error: error instanceof Error ? error.message : String(error) };
    }
  };
  const [workspaces, chats, repositories, pullRequests, issues] = await Promise.all([
    run('list_workspaces', {}, ['workspaces']),
    run('list_general_chat_sessions', {}, ['sessions', 'chats']),
    run('list_repositories', { prefer_hydrated: true }, ['repositories']),
    run('list_inbox_prs', {}, ['pullRequests', 'prs']),
    run('list_inbox_issues', {}, ['issues']),
  ]);
  const sessions: SessionRow[] = [];
  for (const row of workspaces.rows) {
    const normalized = normalizeWorkspace(row);
    if (normalized) sessions.push(normalized);
  }
  for (const row of chats.rows) {
    const normalized = normalizeChat(row);
    if (normalized) sessions.push(normalized);
  }
  const errors = [workspaces.error, chats.error, repositories.error, pullRequests.error, issues.error].filter(
    (entry): entry is string => typeof entry === 'string' && entry.length > 0,
  );
  return {
    sessions,
    repositories: repositories.rows.map(normalizeRepository).filter((entry): entry is RepositoryRow => entry !== null),
    pullRequests: pullRequests.rows
      .map(normalizePullRequest)
      .filter((entry): entry is PullRequestRow => entry !== null),
    issues: issues.rows.map(normalizeIssue).filter((entry): entry is IssueRow => entry !== null),
    errors,
  };
}

const RESULT_TYPES: readonly GlobalSearchResultType[] = [
  'session',
  'workspace',
  'repository',
  'pull-request',
  'issue',
  'code',
];

const RECENT_KIND_LABELS: Record<RecentItemKind, string> = {
  workspace: 'Workspace',
  chat: 'Chat',
  repository: 'Repository',
  'pull-request': 'Pull request',
  issue: 'Issue',
};

function isResultType(value: unknown): value is GlobalSearchResultType {
  return typeof value === 'string' && (RESULT_TYPES as readonly string[]).includes(value);
}

function normalizeSearchResultItem(raw: unknown): GlobalSearchResultItem | null {
  const record = asRecord(raw);
  if (!record || !isResultType(record.type)) return null;
  const id = asString(record.id);
  const title = asString(record.title);
  if (!id || !title) return null;
  const item: GlobalSearchResultItem = {
    type: record.type,
    id,
    title,
    subtitle: asString(record.subtitle),
  };
  const url = asString(record.url);
  if (url) item.url = url;
  const repo = asString(record.repo);
  if (repo) item.repo = repo;
  const route = asString(record.route);
  if (route) item.route = route;
  const updatedAt = asString(record.updatedAt);
  if (updatedAt) item.updatedAt = updatedAt;
  return item;
}

function normalizeGroups(raw: unknown, results: GlobalSearchResultItem[]): GlobalSearchGroup[] {
  if (!Array.isArray(raw)) return groupSearchResults(results);
  const groups: GlobalSearchGroup[] = [];
  for (const entry of raw) {
    const record = asRecord(entry);
    if (!record) continue;
    const type = asString(record.type);
    const items = Array.isArray(record.results)
      ? record.results.map(normalizeSearchResultItem).filter((item): item is GlobalSearchResultItem => item !== null)
      : [];
    if (!type || items.length === 0) continue;
    groups.push({ type: type as GlobalSearchGroup['type'], label: asString(record.label) || type, results: items });
  }
  return groups.length > 0 ? groups : groupSearchResults(results);
}

export function emptySearchResponse(scope: GlobalSearchScope = 'all'): SearchAllResponse {
  return { query: '', scope, githubConnected: false, results: [], groups: [], errors: [] };
}

export async function searchGlobal(
  query: string,
  scope: GlobalSearchScope = 'all',
  signal?: AbortSignal,
): Promise<SearchAllResponse> {
  const trimmed = query.trim();
  if (!trimmed) return emptySearchResponse(scope);
  const options = signal ? { queueIfDisconnected: false, signal } : { queueIfDisconnected: false };
  const data = await wsInvoke<unknown>(GLOBAL_SEARCH_COMMAND, { query: trimmed, scope }, options);
  const record = asRecord(data);
  if (!record) throw new Error('Search returned an unexpected response.');
  const results = Array.isArray(record.results)
    ? record.results.map(normalizeSearchResultItem).filter((item): item is GlobalSearchResultItem => item !== null)
    : [];
  const errors = Array.isArray(record.errors)
    ? record.errors.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
    : [];
  return {
    query: asString(record.query) || trimmed,
    scope,
    githubConnected: record.githubConnected === true,
    results,
    groups: normalizeGroups(record.groups, results),
    errors,
  };
}

export interface RecentSearchEntry {
  id: string;
  kind: RecentItemKind;
  title: string;
  subtitle: string;
  route: string | null;
  openedAt: number;
}

function recentRoute(kind: RecentItemKind, key: string): string | null {
  if (kind === 'workspace') return `/workspaces/${encodeURIComponent(key)}`;
  if (kind === 'chat') return `/chats/${encodeURIComponent(key)}`;
  if (kind === 'repository') return key.includes('/') ? `/${key}` : null;
  const [locator, number] = key.includes('#') ? key.split('#') : ['', key];
  if (kind === 'pull-request') {
    return locator && number ? `/${locator}/pulls/${encodeURIComponent(number)}` : null;
  }
  if (locator && number) return `/issues/${encodeURIComponent(number)}?repo=${encodeURIComponent(locator)}`;
  return /^\d+$/.test(key) ? `/issues/${key}` : null;
}

function recentTitle(
  kind: RecentItemKind,
  key: string,
  sessionTitles: Map<string, string>,
  workspaceNames: Map<string, string>,
): string {
  if (kind === 'chat') return sessionTitles.get(key) ?? key;
  if (kind === 'workspace') return workspaceNames.get(key) ?? key;
  return key;
}

async function resolveRecentNames(
  signal?: AbortSignal,
): Promise<{ sessionTitles: Map<string, string>; workspaceNames: Map<string, string> }> {
  const options = signal ? { timeoutMs: 5000, queueIfDisconnected: false, signal } : { timeoutMs: 5000, queueIfDisconnected: false };
  const load = async (command: string, keys: string[]): Promise<JsonRecord[]> => {
    try {
      const data = await wsInvoke<unknown>(command, {}, options);
      return extractArray(data, keys);
    } catch {
      return [];
    }
  };
  const [sessions, workspaces] = await Promise.all([
    load('list_sessions', ['sessions', 'chats']),
    load('list_workspaces', ['workspaces']),
  ]);
  const sessionTitles = new Map<string, string>();
  for (const row of sessions) {
    const id = asString(row.id) || asString(row.session_id);
    if (!id) continue;
    const title = asString(row.title).trim() || asString(row.promptDerivedTitle).trim() || asString(row.name).trim();
    if (title) sessionTitles.set(id, title);
  }
  const workspaceNames = new Map<string, string>();
  for (const row of workspaces) {
    const id = asString(row.id) || asString(row.workspace_id);
    if (!id) continue;
    const name = asString(row.name).trim() || asString(row.title).trim();
    if (name) workspaceNames.set(id, name);
  }
  return { sessionTitles, workspaceNames };
}

export async function resolveRecentEntries(
  entries: RecentItemEntry[],
  signal?: AbortSignal,
): Promise<RecentSearchEntry[]> {
  if (entries.length === 0) return [];
  const { sessionTitles, workspaceNames } = await resolveRecentNames(signal);
  return entries.map((entry) => ({
    id: `${entry.kind}:${entry.key}`,
    kind: entry.kind,
    title: recentTitle(entry.kind, entry.key, sessionTitles, workspaceNames),
    subtitle: RECENT_KIND_LABELS[entry.kind],
    route: recentRoute(entry.kind, entry.key),
    openedAt: entry.openedAt,
  }));
}

export { EMPTY_SOURCES };
