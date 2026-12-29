import type { DatabaseSync } from 'node:sqlite';
import {
  normalizeGithubHost,
  parseOwnerRepo,
  type Commit,
  type GithubUser,
  type Issue,
  type PullRequest,
  type Repository,
  type RepositoryFile,
  type RepositoryRef,
  type RepositorySearchResult,
} from '../../../shared/src/domain/github';
import {
  createDemoIssues,
  createDemoPullRequests,
  createDemoRepositories,
  createDemoRepositoryCommits,
  createDemoRepositoryFiles,
  createDemoUsers,
  synthesizeDemoUser,
} from './demo-data';
import {
  coerceCommit,
  coerceIssue,
  coercePullRequest,
  coerceRepository,
  coerceUser,
  extractRepositoryCommits,
  extractRepositoryFiles,
  isRecord,
  type RawRecord,
} from './normalize';

export const RECORDS_COLLECTIONS = {
  repositories: 'repositories',
  issues: 'issues',
  pullRequests: 'pull_requests',
  commits: 'commits',
  users: 'users',
} as const;

export type GithubRecordsCollection = (typeof RECORDS_COLLECTIONS)[keyof typeof RECORDS_COLLECTIONS];

const DEFAULT_CACHE_TTL_MS = 60_000;

export type RepositoryRefInput = string | RepositoryRef;

export interface GithubClientOptions {
  db: DatabaseSync;
  cacheTtlMs?: number;
}

export interface ListReposOptions {
  owner?: string;
  limit?: number;
}

export interface ListIssuesOptions {
  state?: 'open' | 'closed' | 'all';
  assignee?: string;
  limit?: number;
}

export interface ListPullsOptions {
  state?: 'open' | 'closed' | 'merged' | 'all';
  limit?: number;
}

export interface ListCommitsOptions {
  limit?: number;
}

export interface SearchReposOptions {
  owner?: string;
  limit?: number;
}

export interface GithubClient {
  listRepos(options?: ListReposOptions): Promise<Repository[]>;
  getRepo(ref: RepositoryRefInput): Promise<Repository | null>;
  listIssues(ref: RepositoryRefInput, options?: ListIssuesOptions): Promise<Issue[]>;
  listPulls(ref: RepositoryRefInput, options?: ListPullsOptions): Promise<PullRequest[]>;
  listCommits(ref: RepositoryRefInput, options?: ListCommitsOptions): Promise<Commit[]>;
  getFile(ref: RepositoryRefInput, path: string, gitRef?: string): Promise<RepositoryFile | null>;
  searchRepos(query: string, options?: SearchReposOptions): Promise<RepositorySearchResult[]>;
  getUser(login: string): Promise<GithubUser | null>;
  clearCache(): void;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

function resolveRepositoryRef(ref: RepositoryRefInput): { owner: string; repo: string; fullName: string } | null {
  if (typeof ref === 'string') {
    const parsed = parseOwnerRepo(ref);
    return parsed ? { owner: parsed.owner, repo: parsed.repo, fullName: parsed.fullName } : null;
  }
  const owner = ref.owner?.trim();
  const repo = ref.repo?.trim().replace(/\.git$/i, '');
  if (!owner || !repo) return null;
  return { owner, repo, fullName: `${owner}/${repo}` };
}

function normalizeFilePath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '')
    .replace(/\/+/g, '/')
    .replace(/^\/+/, '')
    .trim();
}

function applyLimit<T>(items: T[], limit?: number): T[] {
  if (limit === undefined || !Number.isFinite(limit) || limit < 0) return items;
  return items.slice(0, Math.floor(limit));
}

export function createGithubClient(options: GithubClientOptions): GithubClient {
  const { db } = options;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const cache = new Map<string, CacheEntry>();

  function cached<T>(key: string, loader: () => T): Promise<T> {
    return Promise.resolve().then(() => {
      const now = Date.now();
      const entry = cache.get(key);
      if (entry && entry.expiresAt > now) return entry.value as T;
      const value = loader();
      if (cacheTtlMs > 0) cache.set(key, { value, expiresAt: now + cacheTtlMs });
      return value;
    });
  }

  function readCollection(collection: string): RawRecord[] {
    try {
      const rows = db.prepare('SELECT id, data FROM records WHERE collection = ? ORDER BY id').all(collection) as Array<{
        id: string;
        data: string | null;
      }>;
      const records: RawRecord[] = [];
      for (const row of rows) {
        let parsed: unknown = null;
        if (typeof row.data === 'string') {
          try {
            parsed = JSON.parse(row.data);
          } catch {
            parsed = null;
          }
        }
        if (isRecord(parsed)) {
          records.push(row.id && parsed.id === undefined ? { id: row.id, ...parsed } : parsed);
        }
      }
      return records;
    } catch {
      return [];
    }
  }

  function loadRawRepositories(): Array<{ raw: RawRecord; repository: Repository }> {
    const rows = readCollection(RECORDS_COLLECTIONS.repositories);
    const fromDb: Array<{ raw: RawRecord; repository: Repository }> = [];
    for (const raw of rows) {
      const repository = coerceRepository(raw);
      if (repository) fromDb.push({ raw, repository });
    }
    if (fromDb.length > 0) return fromDb;
    return createDemoRepositories().map((repository) => ({
      raw: {
        files: createDemoRepositoryFiles(repository.fullName).map((entry) => entry.file),
        commits: createDemoRepositoryCommits(repository.fullName),
      },
      repository,
    }));
  }

  function loadRepositories(): Repository[] {
    return loadRawRepositories().map((entry) => entry.repository);
  }

  function findStoredRepository(ref: { fullName: string }): { raw: RawRecord; repository: Repository } | undefined {
    const target = ref.fullName.toLowerCase();
    return loadRawRepositories().find((entry) => entry.repository.fullName.toLowerCase() === target);
  }

  function loadIssues(): Issue[] {
    const rows = readCollection(RECORDS_COLLECTIONS.issues);
    const fromDb = rows
      .map((raw, index) => coerceIssue(raw, index))
      .filter((issue): issue is Issue => issue !== null);
    return fromDb.length > 0 ? fromDb : createDemoIssues();
  }

  function loadPullRequests(): PullRequest[] {
    const rows = readCollection(RECORDS_COLLECTIONS.pullRequests);
    const fromDb = rows
      .map((raw, index) => coercePullRequest(raw, index))
      .filter((pull): pull is PullRequest => pull !== null);
    return fromDb.length > 0 ? fromDb : createDemoPullRequests();
  }

  function loadUsers(): GithubUser[] {
    const rows = readCollection(RECORDS_COLLECTIONS.users);
    const fromDb = rows.map((raw) => coerceUser(raw)).filter((user): user is GithubUser => user !== null);
    return fromDb.length > 0 ? fromDb : createDemoUsers();
  }

  function loadFilesFor(fullName: string): Array<{ path: string; file: RepositoryFile }> {
    const stored = findStoredRepository({ fullName });
    if (stored) {
      const files = extractRepositoryFiles(stored.raw, stored.repository.fullName);
      if (files.length > 0) return files;
    }
    return createDemoRepositoryFiles(fullName);
  }

  function loadCommitsFor(fullName: string): Commit[] {
    const stored = findStoredRepository({ fullName });
    if (stored) {
      const nested = extractRepositoryCommits(stored.raw, stored.repository.fullName);
      if (nested.length > 0) return nested;
    }
    const rows = readCollection(RECORDS_COLLECTIONS.commits);
    const target = fullName.toLowerCase();
    const fromCollection: Commit[] = [];
    for (const raw of rows) {
      const repoName = (raw.repoFullName ?? raw.repo_full_name ?? raw.repository ?? raw.repo) as string | undefined;
      if (typeof repoName !== 'string' || repoName.toLowerCase() !== target) continue;
      const commit = coerceCommit(raw);
      if (commit) fromCollection.push(commit);
    }
    if (fromCollection.length > 0) return fromCollection;
    return createDemoRepositoryCommits(fullName);
  }

  async function listRepos(listOptions: ListReposOptions = {}): Promise<Repository[]> {
    const owner = listOptions.owner?.toLowerCase();
    const repositories = await cached('repositories', loadRepositories);
    const filtered = owner
      ? repositories.filter((repository) => repository.owner.toLowerCase() === owner)
      : repositories;
    return applyLimit(filtered, listOptions.limit);
  }

  async function getRepo(ref: RepositoryRefInput): Promise<Repository | null> {
    const target = resolveRepositoryRef(ref);
    if (!target) return null;
    const repositories = await cached('repositories', loadRepositories);
    const lower = target.fullName.toLowerCase();
    return repositories.find((repository) => repository.fullName.toLowerCase() === lower) ?? null;
  }

  async function listIssues(ref: RepositoryRefInput, listOptions: ListIssuesOptions = {}): Promise<Issue[]> {
    const target = resolveRepositoryRef(ref);
    if (!target) return [];
    const issues = await cached('issues', loadIssues);
    const lower = target.fullName.toLowerCase();
    const state = listOptions.state ?? 'all';
    const assignee = listOptions.assignee?.toLowerCase();
    const filtered = issues.filter((issue) => {
      if (issue.repoFullName.toLowerCase() !== lower) return false;
      if (state !== 'all' && issue.state !== state) return false;
      if (assignee && !issue.assignees.some((actor) => actor.login.toLowerCase() === assignee)) return false;
      return true;
    });
    return applyLimit(filtered.sort((a, b) => b.number - a.number), listOptions.limit);
  }

  async function listPulls(ref: RepositoryRefInput, listOptions: ListPullsOptions = {}): Promise<PullRequest[]> {
    const target = resolveRepositoryRef(ref);
    if (!target) return [];
    const pulls = await cached('pulls', loadPullRequests);
    const lower = target.fullName.toLowerCase();
    const state = listOptions.state ?? 'all';
    const filtered = pulls.filter((pull) => {
      if (pull.repoFullName.toLowerCase() !== lower) return false;
      if (state !== 'all' && pull.state !== state) return false;
      return true;
    });
    return applyLimit(filtered.sort((a, b) => b.number - a.number), listOptions.limit);
  }

  async function listCommits(ref: RepositoryRefInput, listOptions: ListCommitsOptions = {}): Promise<Commit[]> {
    const target = resolveRepositoryRef(ref);
    if (!target) return [];
    const commits = await cached(`commits:${target.fullName.toLowerCase()}`, () =>
      loadCommitsFor(target.fullName),
    );
    const sorted = [...commits].sort((a, b) => b.committedAt.localeCompare(a.committedAt));
    return applyLimit(sorted, listOptions.limit);
  }

  async function getFile(ref: RepositoryRefInput, path: string, _gitRef?: string): Promise<RepositoryFile | null> {
    const target = resolveRepositoryRef(ref);
    if (!target) return null;
    const cleanPath = normalizeFilePath(path);
    if (!cleanPath) return null;
    const files = await cached(`files:${target.fullName.toLowerCase()}`, () => loadFilesFor(target.fullName));
    const exact = files.find((entry) => entry.path === cleanPath);
    if (exact) return exact.file;
    const insensitive = files.find((entry) => entry.path.toLowerCase() === cleanPath.toLowerCase());
    return insensitive ? insensitive.file : null;
  }

  async function searchRepos(query: string, searchOptions: SearchReposOptions = {}): Promise<RepositorySearchResult[]> {
    const repositories = await listRepos({ owner: searchOptions.owner });
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      return applyLimit(
        repositories.map((repository) => ({ repository, score: 0, matchedFields: [] })),
        searchOptions.limit,
      );
    }
    const results: RepositorySearchResult[] = [];
    for (const repository of repositories) {
      const name = repository.name.toLowerCase();
      const owner = repository.owner.toLowerCase();
      const fullName = repository.fullName.toLowerCase();
      const description = (repository.description ?? '').toLowerCase();
      const language = (repository.language ?? '').toLowerCase();
      const topics = repository.topics.map((topic) => topic.toLowerCase());
      let score = 0;
      const matched = new Set<RepositorySearchResult['matchedFields'][number]>();
      let matchedAll = true;
      for (const token of tokens) {
        let tokenScore = 0;
        if (name === token) tokenScore += 10;
        else if (name.includes(token)) tokenScore += 6;
        if (owner.includes(token)) {
          tokenScore += 3;
          matched.add('owner');
        }
        if (description.includes(token)) {
          tokenScore += 3;
          matched.add('description');
        }
        if (topics.some((topic) => topic.includes(token))) {
          tokenScore += 2;
          matched.add('topic');
        }
        if (language.includes(token)) {
          tokenScore += 2;
          matched.add('language');
        }
        if (tokenScore === 0) {
          matchedAll = false;
          break;
        }
        if (name.includes(token)) matched.add('name');
        score += tokenScore;
      }
      if (!matchedAll) continue;
      if (fullName.includes(query.trim().toLowerCase())) score += 8;
      results.push({ repository, score, matchedFields: [...matched] });
    }
    results.sort((a, b) => b.score - a.score || a.repository.fullName.localeCompare(b.repository.fullName));
    return applyLimit(results, searchOptions.limit);
  }

  async function getUser(login: string): Promise<GithubUser | null> {
    const trimmed = login.trim();
    if (!trimmed) return null;
    const users = await cached('users', loadUsers);
    const lower = trimmed.toLowerCase();
    const found = users.find((user) => user.login.toLowerCase() === lower);
    if (found) return found;
    return synthesizeDemoUser(trimmed, normalizeGithubHost(undefined));
  }

  return {
    listRepos,
    getRepo,
    listIssues,
    listPulls,
    listCommits,
    getFile,
    searchRepos,
    getUser,
    clearCache: () => cache.clear(),
  };
}
