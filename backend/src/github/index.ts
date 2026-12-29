import type { DatabaseSync } from 'node:sqlite';
import {
  GITHUB_CACHE_TTL_MS,
  GITHUB_CLOUD_HOST,
  buildApiUrl,
  buildAvatarUrl,
  buildCloneUrl,
  buildRawFileUrl,
  buildWebUrl,
  encodeBase64Utf8,
  normalizeGithubHost,
  resolveHostForAccount,
  type GithubAuthor,
  type GithubBranch,
  type GithubCheckRun,
  type GithubCommit,
  type GithubFileContent,
  type GithubIssue,
  type GithubIssueFilter,
  type GithubLabel,
  type GithubPullFile,
  type GithubPullFilter,
  type GithubPullRequest,
  type GithubPullState,
  type GithubRepository,
  type GithubUser,
} from '@copilot-rebuild/shared';
import { createResourceCache } from './cache';
import {
  DEMO_REPOSITORIES,
  findDemoBranches,
  findDemoCommits,
  findDemoFiles,
  findDemoIssues,
  findDemoPullFiles,
  findDemoPulls,
  findDemoUser,
  stableSha,
} from './dataset';

export { cacheGetOrLoad, cacheClear, cacheGet, cacheSet, cacheDelete, createResourceCache } from './cache';
export type { ResourceCache, ResourceCacheOptions } from './cache';

export interface GithubClientDeps {
  db: DatabaseSync;
  host?: string;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
}

interface RepositoryRow {
  id?: unknown;
  owner?: unknown;
  name?: unknown;
  description?: unknown;
  private?: unknown;
  default_branch?: unknown;
  language?: unknown;
  stars?: unknown;
  forks?: unknown;
  topics?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}

interface IssueRow {
  id?: unknown;
  repo_id?: unknown;
  number?: unknown;
  title?: unknown;
  body?: unknown;
  author?: unknown;
  state?: unknown;
  state_reason?: unknown;
  labels?: unknown;
  assignees?: unknown;
  comment_count?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  closed_at?: unknown;
}

interface PullRow {
  id?: unknown;
  repo_id?: unknown;
  number?: unknown;
  title?: unknown;
  body?: unknown;
  author?: unknown;
  state?: unknown;
  draft?: unknown;
  merged?: unknown;
  head_ref?: unknown;
  base_ref?: unknown;
  additions?: unknown;
  deletions?: unknown;
  changed_files?: unknown;
  commit_count?: unknown;
  labels?: unknown;
  reviewers?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  closed_at?: unknown;
  merged_at?: unknown;
}

interface CheckRow {
  id?: unknown;
  pr_id?: unknown;
  name?: unknown;
  status?: unknown;
  conclusion?: unknown;
}

interface AccountRow {
  id?: unknown;
  login?: unknown;
  name?: unknown;
  host?: unknown;
  avatar_url?: unknown;
}

interface RepositoryEntry {
  rowId: string;
  repository: GithubRepository;
  demo: boolean;
}

const FALLBACK_TIMESTAMP = '2025-01-01T00:00:00.000Z';
const CHECK_CONCLUSIONS = new Set([
  'success',
  'failure',
  'neutral',
  'cancelled',
  'skipped',
  'timed_out',
  'action_required',
]);

function readRows<T>(db: DatabaseSync, sql: string, ...params: (string | number | null)[]): T[] {
  try {
    const statement = db.prepare(sql);
    return statement.all(...params) as unknown as T[];
  } catch {
    return [];
  }
}

function toText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  return fallback;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value === '1' || value.toLowerCase() === 'true';
  return false;
}

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && typeof (item as { name?: unknown }).name === 'string') {
          return (item as { name: string }).name;
        }
        return '';
      })
      .filter((item) => item.length > 0);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) return [];
    try {
      return parseStringArray(JSON.parse(trimmed));
    } catch {
      return trimmed
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    }
  }
  return [];
}

function parseLabels(raw: unknown): GithubLabel[] {
  let source: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) return [];
    try {
      source = JSON.parse(trimmed);
    } catch {
      source = trimmed.split(',').map((item) => item.trim()).filter(Boolean);
    }
  }
  if (!Array.isArray(source)) return [];
  const labels: GithubLabel[] = [];
  for (const item of source) {
    if (typeof item === 'string' && item.length > 0) {
      labels.push({ name: item });
    } else if (item && typeof item === 'object') {
      const record = item as { name?: unknown; color?: unknown; description?: unknown };
      if (typeof record.name === 'string' && record.name.length > 0) {
        labels.push({
          name: record.name,
          color: typeof record.color === 'string' ? record.color : undefined,
          description: typeof record.description === 'string' ? record.description : undefined,
        });
      }
    }
  }
  return labels;
}

function compareIsoDesc(left: string, right: string): number {
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  if (!Number.isNaN(leftTime) && !Number.isNaN(rightTime) && leftTime !== rightTime) return rightTime - leftTime;
  return right.localeCompare(left);
}

function stableFilterKey(filter: unknown): string {
  if (!filter) return '{}';
  const record = filter as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const normalized: Record<string, unknown> = {};
  for (const key of keys) {
    const value = record[key];
    if (value === undefined) continue;
    normalized[key] = Array.isArray(value) ? value.map((item) => String(item).toLowerCase()).sort() : value;
  }
  return JSON.stringify(normalized);
}

function buildAuthor(login: string, host: string, accountNames: Map<string, string>): GithubAuthor {
  const normalizedLogin = login.length > 0 ? login : 'ghost';
  const demo = findDemoUser(normalizedLogin);
  const name = accountNames.get(normalizedLogin.toLowerCase()) ?? demo?.name ?? null;
  return {
    login: normalizedLogin,
    name,
    avatarUrl: demo?.avatarUrl ?? buildAvatarUrl(normalizedLogin, host, 80),
    htmlUrl: buildWebUrl({ host, path: `/${normalizedLogin}` }),
    type: demo?.type ?? 'User',
  };
}

function mapCheckRow(row: CheckRow, index: number): GithubCheckRun {
  const rawStatus = toText(row.status, 'queued').toLowerCase();
  const rawConclusion = toText(row.conclusion, '').toLowerCase();
  if (CHECK_CONCLUSIONS.has(rawStatus)) {
    return {
      id: toText(row.id, `check-${index}`),
      name: toText(row.name, `check-${index + 1}`),
      status: 'completed',
      conclusion: rawStatus as GithubCheckRun['conclusion'],
      htmlUrl: null,
      startedAt: null,
      completedAt: null,
    };
  }
  if (rawStatus === 'pending' || rawStatus === 'queued') {
    return {
      id: toText(row.id, `check-${index}`),
      name: toText(row.name, `check-${index + 1}`),
      status: 'queued',
      conclusion: null,
      htmlUrl: null,
      startedAt: null,
      completedAt: null,
    };
  }
  const completed = rawStatus === 'completed' || rawStatus === 'done';
  const conclusion = CHECK_CONCLUSIONS.has(rawConclusion)
    ? (rawConclusion as GithubCheckRun['conclusion'])
    : completed
      ? 'success'
      : null;
  return {
    id: toText(row.id, `check-${index}`),
    name: toText(row.name, `check-${index + 1}`),
    status: completed ? 'completed' : 'in_progress',
    conclusion,
    htmlUrl: null,
    startedAt: null,
    completedAt: null,
  };
}

function mapRepositoryRow(row: RepositoryRow): GithubRepository | null {
  const owner = toText(row.owner).trim();
  const name = toText(row.name).trim();
  if (!owner || !name) return null;
  const host = GITHUB_CLOUD_HOST;
  const isPrivate = toBoolean(row.private);
  const updatedAt = toText(row.updated_at, FALLBACK_TIMESTAMP) || FALLBACK_TIMESTAMP;
  return {
    id: toText(row.id, `${owner}/${name}`),
    owner,
    name,
    fullName: `${owner}/${name}`,
    description: toText(row.description) || null,
    private: isPrivate,
    visibility: isPrivate ? 'private' : 'public',
    fork: false,
    archived: false,
    defaultBranch: toText(row.default_branch, 'main') || 'main',
    language: toText(row.language) || null,
    stars: toNumber(row.stars, 0),
    forks: toNumber(row.forks, 0),
    openIssuesCount: 0,
    topics: parseStringArray(row.topics),
    host,
    htmlUrl: buildWebUrl({ host, owner, repo: name }),
    apiUrl: buildApiUrl({ host, owner, repo: name }),
    cloneUrl: buildCloneUrl(owner, name, host),
    viewerHasStarred: false,
    createdAt: toText(row.created_at, updatedAt) || updatedAt,
    updatedAt,
  };
}

function mapIssueRow(row: IssueRow, repository: GithubRepository, accountNames: Map<string, string>): GithubIssue {
  const host = repository.host;
  const number = toNumber(row.number, 0);
  const state = toText(row.state, 'open').toLowerCase() === 'closed' ? 'closed' : 'open';
  const createdAt = toText(row.created_at, FALLBACK_TIMESTAMP) || FALLBACK_TIMESTAMP;
  const updatedAt = toText(row.updated_at, createdAt) || createdAt;
  const authorLogin = toText(row.author, 'ghost') || 'ghost';
  return {
    id: toText(row.id, `issue-${repository.fullName}-${number}`),
    number,
    repository: repository.fullName,
    host,
    title: toText(row.title, `Issue #${number}`),
    body: toText(row.body) || null,
    state,
    stateReason: state === 'closed' ? toText(row.state_reason) || 'completed' : null,
    author: buildAuthor(authorLogin, host, accountNames),
    labels: parseLabels(row.labels),
    assignees: parseStringArray(row.assignees).map((login) => buildAuthor(login, host, accountNames)),
    commentCount: toNumber(row.comment_count, 0),
    htmlUrl: buildWebUrl({ host, owner: repository.owner, repo: repository.name, resource: 'issue', number }),
    apiUrl: buildApiUrl({ host, owner: repository.owner, repo: repository.name, resource: 'issue', number }),
    createdAt,
    updatedAt,
    closedAt: toText(row.closed_at) || null,
  };
}

function mapPullState(raw: string, mergedFlag: boolean): GithubPullState {
  const normalized = raw.toLowerCase();
  if (normalized === 'merged' || mergedFlag) return 'merged';
  if (normalized === 'closed') return 'closed';
  return 'open';
}

function mapPullRow(
  row: PullRow,
  repository: GithubRepository,
  checks: GithubCheckRun[],
  accountNames: Map<string, string>,
): GithubPullRequest {
  const host = repository.host;
  const number = toNumber(row.number, 0);
  const rawState = toText(row.state, 'open');
  const mergedFlag = toBoolean(row.merged);
  const state = mapPullState(rawState, mergedFlag);
  const merged = state === 'merged';
  const createdAt = toText(row.created_at, FALLBACK_TIMESTAMP) || FALLBACK_TIMESTAMP;
  const updatedAt = toText(row.updated_at, createdAt) || createdAt;
  const authorLogin = toText(row.author, 'ghost') || 'ghost';
  return {
    id: toText(row.id, `pull-${repository.fullName}-${number}`),
    number,
    repository: repository.fullName,
    host,
    title: toText(row.title, `Pull request #${number}`),
    body: toText(row.body) || null,
    state,
    draft: toBoolean(row.draft),
    merged,
    mergeable: state === 'open' ? true : null,
    author: buildAuthor(authorLogin, host, accountNames),
    headRef: toText(row.head_ref, 'feature') || 'feature',
    baseRef: toText(row.base_ref, repository.defaultBranch) || repository.defaultBranch,
    additions: toNumber(row.additions, 0),
    deletions: toNumber(row.deletions, 0),
    changedFiles: toNumber(row.changed_files, 0),
    commitCount: toNumber(row.commit_count, 1),
    labels: parseLabels(row.labels),
    reviewers: parseStringArray(row.reviewers),
    checks,
    htmlUrl: buildWebUrl({ host, owner: repository.owner, repo: repository.name, resource: 'pull', number }),
    apiUrl: buildApiUrl({ host, owner: repository.owner, repo: repository.name, resource: 'pull', number }),
    createdAt,
    updatedAt,
    closedAt: toText(row.closed_at) || (merged ? toText(row.merged_at) || updatedAt : null),
    mergedAt: toText(row.merged_at) || (merged ? updatedAt : null),
  };
}

function applyIssueFilter(issues: GithubIssue[], filter?: GithubIssueFilter): GithubIssue[] {
  let result = issues;
  if (filter?.state && filter.state !== 'all') {
    result = result.filter((issue) => issue.state === filter.state);
  }
  if (filter?.labels && filter.labels.length > 0) {
    const required = filter.labels.map((item) => item.toLowerCase());
    result = result.filter((issue) => {
      const names = new Set(issue.labels.map((label) => label.name.toLowerCase()));
      return required.every((label) => names.has(label));
    });
  }
  if (filter?.author) {
    const author = filter.author.toLowerCase();
    result = result.filter((issue) => issue.author.login.toLowerCase() === author);
  }
  if (filter?.assignee) {
    const assignee = filter.assignee.toLowerCase();
    result = result.filter((issue) => issue.assignees.some((item) => item.login.toLowerCase() === assignee));
  }
  if (filter?.search) {
    const term = filter.search.trim().toLowerCase();
    if (term.length > 0) {
      result = result.filter(
        (issue) =>
          issue.title.toLowerCase().includes(term) ||
          (issue.body ?? '').toLowerCase().includes(term) ||
          issue.labels.some((label) => label.name.toLowerCase().includes(term)),
      );
    }
  }
  return [...result].sort(
    (left, right) => compareIsoDesc(left.updatedAt, right.updatedAt) || right.number - left.number,
  );
}

function applyPullFilter(pulls: GithubPullRequest[], filter?: GithubPullFilter): GithubPullRequest[] {
  let result = pulls;
  if (filter?.state && filter.state !== 'all') {
    const state = filter.state;
    if (state === 'closed') {
      result = result.filter((pull) => pull.state === 'closed');
    } else if (state === 'merged') {
      result = result.filter((pull) => pull.state === 'merged' || pull.merged);
    } else {
      result = result.filter((pull) => pull.state === state);
    }
  }
  if (filter?.author) {
    const author = filter.author.toLowerCase();
    result = result.filter((pull) => pull.author.login.toLowerCase() === author);
  }
  if (filter?.head) {
    const head = filter.head.toLowerCase();
    result = result.filter((pull) => pull.headRef.toLowerCase() === head);
  }
  if (filter?.base) {
    const base = filter.base.toLowerCase();
    result = result.filter((pull) => pull.baseRef.toLowerCase() === base);
  }
  if (filter?.search) {
    const term = filter.search.trim().toLowerCase();
    if (term.length > 0) {
      result = result.filter(
        (pull) => pull.title.toLowerCase().includes(term) || (pull.body ?? '').toLowerCase().includes(term),
      );
    }
  }
  return [...result].sort(
    (left, right) => compareIsoDesc(left.updatedAt, right.updatedAt) || right.number - left.number,
  );
}

function generateFallbackCommits(repository: GithubRepository): GithubCommit[] {
  const messages = [
    `chore: sync repository metadata for ${repository.name}`,
    'docs: document local development workflow',
    'feat: add initial project structure',
  ];
  const host = repository.host;
  const baseTime = Date.parse(repository.updatedAt);
  const resolvedBase = Number.isNaN(baseTime) ? 0 : baseTime;
  return messages.map((message, index) => {
    const sha = stableSha(`${repository.fullName}:fallback:${index}`);
    const date = new Date(resolvedBase - index * 3 * 86_400_000).toISOString();
    const nextSha = index + 1 < messages.length ? stableSha(`${repository.fullName}:fallback:${index + 1}`) : null;
    return {
      sha,
      message,
      author: {
        name: repository.owner,
        login: repository.owner,
        avatarUrl: buildAvatarUrl(repository.owner, host, 80),
        date,
      },
      committer: {
        name: repository.owner,
        login: repository.owner,
        avatarUrl: buildAvatarUrl(repository.owner, host, 80),
        date,
      },
      repository: repository.fullName,
      host,
      parents: nextSha ? [nextSha] : [],
      verified: true,
      htmlUrl: buildWebUrl({ host, owner: repository.owner, repo: repository.name, resource: 'commit', ref: sha }),
      apiUrl: buildApiUrl({ host, owner: repository.owner, repo: repository.name, resource: 'commit', ref: sha }),
    } satisfies GithubCommit;
  });
}

function searchScore(repository: GithubRepository, tokens: string[]): number {
  if (tokens.length === 0) return 1;
  const haystack = [
    repository.fullName,
    repository.description ?? '',
    repository.language ?? '',
    repository.topics.join(' '),
  ]
    .join(' ')
    .toLowerCase();
  for (const token of tokens) {
    if (!haystack.includes(token)) return 0;
  }
  let score = 1;
  if (repository.name.toLowerCase().includes(tokens[0])) score += 2;
  if (repository.fullName.toLowerCase() === tokens.join('/')) score += 4;
  return score;
}

export function createGithubClient(deps: GithubClientDeps) {
  const { db } = deps;
  const host = normalizeGithubHost(deps.host ?? GITHUB_CLOUD_HOST);
  const cache = createResourceCache({
    ttlMs: deps.cacheTtlMs ?? GITHUB_CACHE_TTL_MS,
    maxEntries: deps.maxCacheEntries,
  });

  function cacheKey(...parts: string[]): string {
    return `github:${host}:${parts.join(':')}`;
  }

  function loadAccountNames(): Map<string, string> {
    const names = new Map<string, string>();
    for (const row of readRows<AccountRow>(db, 'SELECT id, login, name, host, avatar_url FROM accounts')) {
      const login = toText(row.login).toLowerCase();
      const name = toText(row.name);
      if (login && name) names.set(login, name);
    }
    return names;
  }

  function loadRepositoryEntries(): RepositoryEntry[] {
    const rows = readRows<RepositoryRow>(db, 'SELECT * FROM repositories');
    const entries: RepositoryEntry[] = [];
    for (const row of rows) {
      const repository = mapRepositoryRow(row);
      if (!repository) continue;
      entries.push({
        rowId: toText(row.id, repository.fullName),
        repository,
        demo: false,
      });
    }
    if (entries.length > 0) return entries;
    return DEMO_REPOSITORIES.map((repository) => ({
      rowId: repository.id,
      repository: { ...repository, topics: [...repository.topics] },
      demo: true,
    }));
  }

  function findRepositoryEntry(owner: string, name: string): RepositoryEntry | null {
    const fullName = `${owner}/${name}`.toLowerCase();
    const entries = loadRepositoryEntries();
    return entries.find((entry) => entry.repository.fullName.toLowerCase() === fullName) ?? null;
  }

  function loadIssuesForEntry(entry: RepositoryEntry): GithubIssue[] {
    if (entry.demo) {
      return findDemoIssues(entry.repository.fullName);
    }
    const accountNames = loadAccountNames();
    let rows = readRows<IssueRow>(db, 'SELECT * FROM issues WHERE repo_id = ?', entry.rowId);
    if (rows.length === 0) {
      rows = readRows<IssueRow>(db, 'SELECT * FROM issues WHERE repo_id = ?', entry.repository.fullName);
    }
    return rows.map((row) => mapIssueRow(row, entry.repository, accountNames));
  }

  function loadPullsForEntry(entry: RepositoryEntry): GithubPullRequest[] {
    if (entry.demo) {
      return findDemoPulls(entry.repository.fullName);
    }
    const accountNames = loadAccountNames();
    let rows = readRows<PullRow>(db, 'SELECT * FROM pull_requests WHERE repo_id = ?', entry.rowId);
    if (rows.length === 0) {
      rows = readRows<PullRow>(db, 'SELECT * FROM pull_requests WHERE repo_id = ?', entry.repository.fullName);
    }
    return rows.map((row) => {
      const pullId = toText(row.id);
      const checkRows = pullId
        ? readRows<CheckRow>(db, 'SELECT * FROM pr_checks WHERE pr_id = ?', pullId)
        : [];
      const checks = checkRows.map(mapCheckRow);
      return mapPullRow(row, entry.repository, checks, accountNames);
    });
  }

  async function listRepos(owner?: string): Promise<GithubRepository[]> {
    const ownerFilter = owner?.trim().toLowerCase() ?? '';
    return cache.getOrLoad(cacheKey('repos', ownerFilter || '*'), () => {
      const entries = loadRepositoryEntries();
      const repositories = entries
        .map((entry) => entry.repository)
        .filter((repository) => ownerFilter.length === 0 || repository.owner.toLowerCase() === ownerFilter)
        .map((repository) => ({ ...repository, topics: [...repository.topics] }));
      return repositories.sort(
        (left, right) => compareIsoDesc(left.updatedAt, right.updatedAt) || left.fullName.localeCompare(right.fullName),
      );
    });
  }

  async function getRepo(owner: string, name: string): Promise<GithubRepository | null> {
    const key = cacheKey('repo', `${owner}/${name}`.toLowerCase());
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, name);
      return entry ? { ...entry.repository, topics: [...entry.repository.topics] } : null;
    });
  }

  async function listIssues(owner: string, repo: string, filter?: GithubIssueFilter): Promise<GithubIssue[]> {
    const key = cacheKey('issues', `${owner}/${repo}`.toLowerCase(), stableFilterKey(filter));
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return [];
      return applyIssueFilter(loadIssuesForEntry(entry), filter);
    });
  }

  async function listPulls(owner: string, repo: string, filter?: GithubPullFilter): Promise<GithubPullRequest[]> {
    const key = cacheKey('pulls', `${owner}/${repo}`.toLowerCase(), stableFilterKey(filter));
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return [];
      return applyPullFilter(loadPullsForEntry(entry), filter);
    });
  }

  async function getPull(owner: string, repo: string, number: number): Promise<GithubPullRequest | null> {
    const key = cacheKey('pull', `${owner}/${repo}`.toLowerCase(), String(number));
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return null;
      const pull = loadPullsForEntry(entry).find((item) => item.number === number);
      return pull ?? null;
    });
  }

  async function getIssue(owner: string, repo: string, number: number): Promise<GithubIssue | null> {
    const key = cacheKey('issue', `${owner}/${repo}`.toLowerCase(), String(number));
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return null;
      return loadIssuesForEntry(entry).find((item) => item.number === number) ?? null;
    });
  }

  async function listCommits(owner: string, repo: string, limit = 30): Promise<GithubCommit[]> {
    const boundedLimit = Math.max(0, Math.floor(limit));
    const key = cacheKey('commits', `${owner}/${repo}`.toLowerCase(), String(boundedLimit));
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return [];
      const demoCommits = findDemoCommits(entry.repository.fullName);
      const commits = demoCommits.length > 0 ? demoCommits : generateFallbackCommits(entry.repository);
      return commits.slice(0, boundedLimit);
    });
  }

  async function listBranches(owner: string, repo: string): Promise<GithubBranch[]> {
    const key = cacheKey('branches', `${owner}/${repo}`.toLowerCase());
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return [];
      const demoBranches = findDemoBranches(entry.repository.fullName);
      if (demoBranches.length > 0) return demoBranches;
      const branchName = entry.repository.defaultBranch;
      return [
        {
          name: branchName,
          commitSha: stableSha(`${entry.repository.fullName}:${branchName}`),
          protected: true,
          htmlUrl: buildWebUrl({
            host: entry.repository.host,
            owner: entry.repository.owner,
            repo: entry.repository.name,
            resource: 'tree',
            ref: branchName,
          }),
        },
      ];
    });
  }

  async function getFile(owner: string, repo: string, filePath: string, ref?: string): Promise<GithubFileContent | null> {
    const normalizedPath = filePath.replace(/^\/+/, '').replace(/\\/g, '/');
    const key = cacheKey('file', `${owner}/${repo}`.toLowerCase(), normalizedPath, ref ?? 'default');
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return null;
      const files = findDemoFiles(entry.repository.fullName);
      if (!files) return null;
      const text = files[normalizedPath];
      if (text === undefined) return null;
      const reference = ref ?? entry.repository.defaultBranch;
      const repository = entry.repository;
      const sha = stableSha(`${repository.fullName}:${normalizedPath}:${reference}`);
      return {
        name: normalizedPath.split('/').pop() ?? normalizedPath,
        path: normalizedPath,
        sha,
        size: new TextEncoder().encode(text).length,
        type: 'file',
        content: encodeBase64Utf8(text),
        encoding: 'base64',
        htmlUrl: buildWebUrl({
          host: repository.host,
          owner: repository.owner,
          repo: repository.name,
          resource: 'blob',
          ref: reference,
          filePath: normalizedPath,
        }),
        downloadUrl: buildRawFileUrl(repository.owner, repository.name, reference, normalizedPath, repository.host),
      } satisfies GithubFileContent;
    });
  }

  async function listPullFiles(owner: string, repo: string, number: number): Promise<GithubPullFile[]> {
    const key = cacheKey('pullFiles', `${owner}/${repo}`.toLowerCase(), String(number));
    return cache.getOrLoad(key, () => {
      const entry = findRepositoryEntry(owner, repo);
      if (!entry) return [];
      return findDemoPullFiles(entry.repository.fullName, number);
    });
  }

  async function searchRepos(query: string, limit = 30): Promise<GithubRepository[]> {
    const trimmed = query.trim();
    const tokens = trimmed.toLowerCase().split(/\s+/).filter((token) => token.length > 0);
    const key = cacheKey('searchRepos', trimmed.toLowerCase(), String(limit));
    return cache.getOrLoad(key, () => {
      const entries = loadRepositoryEntries();
      return entries
        .map((entry) => ({ entry, score: searchScore(entry.repository, tokens) }))
        .filter((item) => item.score > 0)
        .sort(
          (left, right) =>
            right.score - left.score ||
            right.entry.repository.stars - left.entry.repository.stars ||
            left.entry.repository.fullName.localeCompare(right.entry.repository.fullName),
        )
        .slice(0, Math.max(0, Math.floor(limit)))
        .map((item) => ({ ...item.entry.repository, topics: [...item.entry.repository.topics] }));
    });
  }

  async function getUser(login: string): Promise<GithubUser | null> {
    const normalized = login.trim().toLowerCase();
    const key = cacheKey('user', normalized);
    return cache.getOrLoad(key, () => {
      const rows = readRows<AccountRow>(db, 'SELECT id, login, name, host, avatar_url FROM accounts');
      const row = rows.find((candidate) => toText(candidate.login).toLowerCase() === normalized);
      if (row) {
        const accountLogin = toText(row.login);
        if (accountLogin.length > 0) {
          const accountHost = resolveHostForAccount(toText(row.host));
          return {
            id: toText(row.id, `account-${accountLogin}`),
            login: accountLogin,
            name: toText(row.name) || null,
            avatarUrl: toText(row.avatar_url) || buildAvatarUrl(accountLogin, accountHost, 80),
            htmlUrl: buildWebUrl({ host: accountHost, path: `/${accountLogin}` }),
            type: 'User',
            host: accountHost,
          } satisfies GithubUser;
        }
      }
      return findDemoUser(normalized);
    });
  }

  function clearCache(): void {
    cache.clear();
  }

  return {
    host,
    listRepos,
    getRepo,
    listIssues,
    getIssue,
    listPulls,
    getPull,
    listPullFiles,
    listCommits,
    listBranches,
    getFile,
    searchRepos,
    getUser,
    clearCache,
  };
}

export type GithubClient = ReturnType<typeof createGithubClient>;
