import type { DatabaseSync } from 'node:sqlite';
import type { CommandContext, CommandRegistry } from '../registry';
import { listRecords } from '../db';
import { getGithubClient, type GithubClient, type GithubRequestOptions } from '../github/client';
import { GITHUB_SIGN_IN_REQUIRED_MESSAGE, GithubApiError, normalizeGithubHost } from '../../../shared/src/domain/github';
import {
  REPOSITORY_COMMANDS,
  aggregateRepositoryTokenUsage,
  normalizeRepositoryFullName,
  type RepositoryActivityWeek,
  type RepositoryAddResult,
  type RepositoryCodeBase,
  type RepositoryCodeResult,
  type RepositoryCommit,
  type RepositoryCommitDetail,
  type RepositoryCommitFile,
  type RepositoryCommitMetadataEntry,
  type RepositoryCommitMetadataResult,
  type RepositoryCoauthor,
  type RepositoryContributor,
  type RepositoryDeploymentItem,
  type RepositoryDirectoryResult,
  type RepositoryFileContentResult,
  type RepositoryFileEntry,
  type RepositoryFileLastCommit,
  type RepositoryFileResult,
  type RepositoryLanguage,
  type RepositoryLatestCommit,
  type RepositoryListResult,
  type RepositoryMetadata,
  type RepositoryRelease,
  type RepositorySearchResponse,
  type RepositoryStarResult,
  type RepositorySubscription,
  type RepositorySubscriptionResult,
  type RepositorySummary,
  type RepositoryTokenUsageResponse,
  type RepositoryTokenUsageSession,
  type RepositoryTreeEntry,
  type RepositoryTreeResult,
  type RepositoryVisibility,
} from '../../../shared/src/domain/repositories';

type Params = Record<string, unknown>;
type Handler = (params: Params, ctx: CommandContext) => unknown;
type Json = Record<string, unknown>;

const REPOSITORIES_COLLECTION = 'repositories';
const SESSIONS_COLLECTION = 'sessions';
const WORKSPACES_COLLECTION = 'workspaces';
const DAY_SECONDS = 86400;
const WEEK_SECONDS = 7 * DAY_SECONDS;
const COMMITS_PER_PAGE = 20;
const MAX_BRANCH_PAGES = 3;
const ENTRY_CONCURRENCY = 6;

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  CSS: '#663399',
  HTML: '#e34c26',
  Markdown: '#083fa1',
  JSON: '#292929',
  Shell: '#89e051',
  Python: '#3572A5',
  Go: '#00ADD8',
  Rust: '#dea584',
  Java: '#b07219',
  Ruby: '#701516',
  C: '#555555',
  'C++': '#f34b7d',
  'C#': '#178600',
  PHP: '#4F5D95',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Vue: '#41b883',
  SCSS: '#c6538c',
  MDX: '#fcb32c',
};

const IMAGE_MEDIA_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
};

function repoError(message: string, code = 'bad_request'): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function asRecord(value: unknown): Json | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    const text = asString(value)?.trim();
    if (text) return text;
  }
  return undefined;
}

function arrayOf<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function enc(segment: string): string {
  return encodeURIComponent(segment);
}

function encodePath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

function normalizePath(value: unknown): string {
  return String(value ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

function normalizeSha(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

function isSha(value: string): boolean {
  return /^[0-9a-f]{7,40}$/.test(value);
}

function contentsPath(owner: string, repo: string, path: string): string {
  const encoded = encodePath(path);
  return `/repos/${enc(owner)}/${enc(repo)}/contents${encoded ? `/${encoded}` : ''}`;
}

function mediaTypeForPath(path: string): string | null {
  const base = path.toLowerCase().split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot < 0) return null;
  return IMAGE_MEDIA_TYPES[base.slice(dot + 1)] ?? null;
}

function isBinaryBuffer(buffer: Buffer): boolean {
  const limit = Math.min(buffer.length, 8000);
  for (let index = 0; index < limit; index += 1) {
    if (buffer[index] === 0) return true;
  }
  return false;
}

async function mapLimit<T, R>(items: T[], limit: number, loader: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await loader(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function parseLinks(headers: Record<string, string>): Map<string, string> {
  const links = new Map<string, string>();
  const header = headers.link;
  if (!header) return links;
  for (const part of header.split(',')) {
    const match = /<([^>]+)>\s*;\s*rel="([^"]+)"/.exec(part);
    if (match) links.set(match[2], match[1]);
  }
  return links;
}

function linkLastPage(headers: Record<string, string>): number | null {
  const last = parseLinks(headers).get('last');
  if (!last) return null;
  try {
    const page = Number(new URL(last).searchParams.get('page'));
    return Number.isFinite(page) && page > 0 ? page : null;
  } catch {
    return null;
  }
}

function hasNextLink(headers: Record<string, string>): boolean {
  return parseLinks(headers).has('next');
}

function parseTarget(params: Params): { owner: string; repo: string } {
  const owner = firstString(params.github_owner, params.owner, params.owner_login);
  const repo = firstString(params.github_repo, params.repo, params.repo_name);
  if (owner && repo) return { owner, repo: repo.replace(/\.git$/i, '') };
  const combined = firstString(params.repository_id, params.full_name, params.fullName, params.repository, params.repo_full_name);
  if (combined && combined.includes('/')) {
    const [combinedOwner, combinedRepo] = combined.split('/');
    if (combinedOwner && combinedRepo) return { owner: combinedOwner, repo: combinedRepo.replace(/\.git$/i, '') };
  }
  throw repoError('Repository owner and name are required.', 'bad_request');
}

function accountHost(db: DatabaseSync): string {
  const account = getGithubClient({ db }).getActiveAccount();
  return normalizeGithubHost(account?.host ?? 'github.com');
}

function mapRepository(raw: Json, host: string): RepositorySummary {
  const ownerRecord = asRecord(raw.owner);
  const fullName = firstString(raw.full_name, raw.fullName) ?? '';
  const [fullOwner, fullRepo] = fullName.split('/');
  const owner = firstString(ownerRecord?.login, raw.owner, fullOwner) ?? '';
  const name = firstString(raw.name, fullRepo) ?? '';
  const resolvedFullName = fullName || `${owner}/${name}`;
  const updatedAt = firstString(raw.updated_at, raw.pushed_at) ?? new Date().toISOString();
  return {
    id: resolvedFullName,
    name,
    owner,
    fullName: resolvedFullName,
    description: asString(raw.description) ?? null,
    defaultBranch: firstString(raw.default_branch) ?? 'main',
    isPrivate: raw.private === true,
    isArchived: raw.archived === true,
    archivedAt: null,
    htmlUrl: firstString(raw.html_url) ?? `https://${host}/${resolvedFullName}`,
    githubHost: host,
    language: asString(raw.language) ?? null,
    stars: asNumber(raw.stargazers_count),
    forks: asNumber(raw.forks_count),
    watching: asNumber(raw.subscribers_count, asNumber(raw.watchers_count)),
    viewerHasStarred: false,
    viewerSubscription: 'unsubscribed',
    createdAt: firstString(raw.created_at) ?? updatedAt,
    updatedAt,
  };
}

function stripPullRequestSuffix(message: string): string {
  return message.replace(/\s*\(#\d+\)\s*$/, '').trimEnd();
}

function pullRequestNumberFromMessage(message: string): number | null {
  const match = /\(#(\d+)\)\s*$/m.exec(message.split('\n')[0] ?? message);
  return match ? Number(match[1]) : null;
}

function parseCoauthors(message: string): RepositoryCoauthor[] {
  const coauthors: RepositoryCoauthor[] = [];
  for (const match of message.matchAll(/^Co-authored-by:\s*(.+?)\s*<[^>\n]*>\s*$/gim)) {
    const name = match[1]?.trim();
    if (name) coauthors.push({ name, avatarUrl: null, user: null });
  }
  return coauthors;
}

function commitMessageOf(raw: Json): string {
  const commit = asRecord(raw.commit) ?? {};
  return asString(commit.message) ?? '';
}

function commitDateOf(raw: Json): string {
  const commit = asRecord(raw.commit) ?? {};
  const committer = asRecord(commit.committer);
  const author = asRecord(commit.author);
  return firstString(committer?.date, author?.date) ?? new Date().toISOString();
}

function commitAuthorNameOf(raw: Json): string | null {
  const commit = asRecord(raw.commit) ?? {};
  const author = asRecord(commit.author);
  return firstString(author?.name) ?? null;
}

function commitAuthorLoginOf(raw: Json): string | null {
  const author = asRecord(raw.author);
  return firstString(author?.login) ?? null;
}

function commitAuthorAvatarOf(raw: Json): string | null {
  const author = asRecord(raw.author);
  return firstString(author?.avatar_url) ?? null;
}

function commitSignatureOf(raw: Json): { state: string } | null {
  const commit = asRecord(raw.commit) ?? {};
  const verification = asRecord(commit.verification);
  if (!verification) return null;
  if (verification.verified === true) return { state: 'VALID' };
  const reason = firstString(verification.reason);
  return reason ? { state: reason.toUpperCase() } : null;
}

function toRepositoryCommit(raw: Json): RepositoryCommit {
  const message = commitMessageOf(raw);
  return {
    sha: asString(raw.sha) ?? '',
    message,
    committedAt: commitDateOf(raw),
    author: {
      name: commitAuthorNameOf(raw),
      avatarUrl: commitAuthorAvatarOf(raw),
      user: commitAuthorLoginOf(raw) ? { login: commitAuthorLoginOf(raw) as string } : null,
    },
    coauthors: parseCoauthors(message),
    pullRequestNumber: pullRequestNumberFromMessage(message),
    signature: commitSignatureOf(raw),
  };
}

function toLastCommit(raw: Json): RepositoryFileLastCommit {
  const message = commitMessageOf(raw);
  const title = stripPullRequestSuffix(message.split('\n')[0] ?? message);
  return {
    message: title,
    committedAt: commitDateOf(raw),
    pullRequestNumber: pullRequestNumberFromMessage(message),
  };
}

function toLatestCommit(raw: Json, commitCount: number): RepositoryLatestCommit {
  const message = commitMessageOf(raw);
  return {
    sha: asString(raw.sha) ?? '',
    message: stripPullRequestSuffix(message.split('\n')[0] ?? message),
    committedAt: commitDateOf(raw),
    authorName: commitAuthorNameOf(raw),
    authorLogin: commitAuthorLoginOf(raw),
    authorAvatarUrl: commitAuthorAvatarOf(raw),
    coauthors: parseCoauthors(message),
    pullRequestNumber: pullRequestNumberFromMessage(message),
    commitCount,
  };
}

function normalizeCommitFileStatus(value: unknown): RepositoryCommitFile['status'] {
  switch (value) {
    case 'added':
      return 'added';
    case 'removed':
    case 'deleted':
      return 'deleted';
    case 'renamed':
      return 'renamed';
    case 'copied':
      return 'copied';
    default:
      return 'modified';
  }
}

function toCommitDetail(raw: Json): RepositoryCommitDetail {
  const message = commitMessageOf(raw);
  const files: RepositoryCommitFile[] = arrayOf<Json>(raw.files).map((file) => ({
    path: asString(file.filename) ?? asString(file.previous_filename) ?? '',
    oldPath: asString(file.previous_filename),
    status: normalizeCommitFileStatus(file.status),
    additions: asNumber(file.additions),
    deletions: asNumber(file.deletions),
    patch: typeof file.patch === 'string' ? file.patch : '',
  }));
  const stats = asRecord(raw.stats) ?? {};
  const parents = arrayOf<Json>(raw.parents)
    .map((parent) => asString(parent.sha))
    .filter((sha): sha is string => Boolean(sha));
  return {
    sha: asString(raw.sha) ?? '',
    message,
    committedAt: commitDateOf(raw),
    authorName: commitAuthorNameOf(raw),
    authorLogin: commitAuthorLoginOf(raw),
    authorAvatarUrl: commitAuthorAvatarOf(raw),
    coauthors: parseCoauthors(message),
    parentCount: parents.length,
    parentShas: parents,
    pullRequestNumber: pullRequestNumberFromMessage(message),
    pullRequestBaseRef: null,
    signature: commitSignatureOf(raw),
    files,
    stats: {
      insertions: asNumber(stats.insertions, files.reduce((sum, file) => sum + file.additions, 0)),
      deletions: asNumber(stats.deletions, files.reduce((sum, file) => sum + file.deletions, 0)),
    },
  };
}

interface RevisionResolution {
  defaultBranch: string;
  reference: string;
  commitSha: string | null;
  repositoryUrl: string;
  meta: Json;
  empty: boolean;
}

async function fetchRepoMeta(api: GithubClient, owner: string, repo: string): Promise<Json> {
  const response = await api.request<Json>({ path: `/repos/${enc(owner)}/${enc(repo)}` });
  return asRecord(response.data) ?? {};
}

function isRepoEmptyError(error: unknown): boolean {
  if (!(error instanceof GithubApiError)) return false;
  if (error.status === 409) return true;
  return /repository is empty|git repository is empty/i.test(error.message);
}

async function resolveRevision(api: GithubClient, owner: string, repo: string, params: Params): Promise<RevisionResolution> {
  const meta = await fetchRepoMeta(api, owner, repo);
  const defaultBranch = firstString(meta.default_branch) ?? 'main';
  const repositoryUrl = firstString(meta.html_url) ?? `https://github.com/${owner}/${repo}`;
  const requestedSha = normalizeSha(params.commit_sha);
  const requestedRef = firstString(params.ref_name, params.reference, params.ref, params.branch);
  let reference = defaultBranch;
  let commitSha: string | null = null;

  if (requestedSha && isSha(requestedSha)) {
    reference = requestedSha;
    commitSha = requestedSha;
  } else if (requestedRef && requestedRef !== 'HEAD') {
    reference = requestedRef;
  }

  if (commitSha) {
    return { defaultBranch, reference, commitSha, repositoryUrl, meta, empty: false };
  }

  try {
    const commit = await api.request<Json>({
      path: `/repos/${enc(owner)}/${enc(repo)}/commits/${encodeURIComponent(reference)}`,
      query: { per_page: 1 },
    });
    const sha = asString(asRecord(commit.data)?.sha) ?? null;
    if (!sha) return { defaultBranch, reference, commitSha: null, repositoryUrl, meta, empty: true };
    return { defaultBranch, reference, commitSha: sha, repositoryUrl, meta, empty: false };
  } catch (error) {
    if (isRepoEmptyError(error)) {
      return { defaultBranch, reference, commitSha: null, repositoryUrl, meta, empty: true };
    }
    if (error instanceof GithubApiError && (error.status === 404 || error.status === 422)) {
      if (!requestedRef && meta.size === 0) {
        return { defaultBranch, reference, commitSha: null, repositoryUrl, meta, empty: true };
      }
      if (requestedSha) throw repoError('This commit does not exist in the repository.', 'not_found');
      throw repoError('This branch does not exist in the repository.', 'not_found');
    }
    throw error;
  }
}

async function fetchCommitsPage(
  api: GithubClient,
  owner: string,
  repo: string,
  options: { sha?: string; path?: string; page?: number; perPage?: number },
): Promise<{ response: Awaited<ReturnType<GithubClient['request']>>; data: Json[] }> {
  const query: GithubRequestOptions['query'] = {
    sha: options.sha,
    path: options.path,
    per_page: options.perPage ?? 1,
    page: options.page,
  };
  const response = await api.request<Json[]>({
    path: `/repos/${enc(owner)}/${enc(repo)}/commits`,
    query,
  });
  return { response, data: arrayOf<Json>(response.data) };
}

async function fetchFirstCommit(api: GithubClient, owner: string, repo: string, sha: string, path: string): Promise<Json | null> {
  const { data } = await fetchCommitsPage(api, owner, repo, { sha, path: path || undefined, perPage: 1 });
  return data[0] ?? null;
}

async function fetchLatestCommit(
  api: GithubClient,
  owner: string,
  repo: string,
  sha: string,
  path: string,
): Promise<RepositoryLatestCommit | null> {
  const { response, data } = await fetchCommitsPage(api, owner, repo, { sha, path: path || undefined, perPage: 1 });
  const head = data[0];
  if (!head) return null;
  const count = linkLastPage(response.headers) ?? (hasNextLink(response.headers) ? 2 : 1);
  return toLatestCommit(head, count);
}

function mapContentEntry(item: Json): RepositoryFileEntry {
  const type = asString(item.type);
  const kind: RepositoryFileEntry['kind'] =
    type === 'dir' ? 'directory' : type === 'submodule' ? 'submodule' : type === 'symlink' ? 'symlink' : 'file';
  const path = asString(item.path) ?? asString(item.name) ?? '';
  return {
    name: asString(item.name) ?? path.split('/').pop() ?? path,
    path,
    kind,
    size: kind === 'file' ? asNumber(item.size, 0) : null,
    lastCommit: null,
    lastCommitUnavailable: false,
  };
}

function sortEntries(entries: RepositoryFileEntry[]): RepositoryFileEntry[] {
  return entries.sort((a, b) => {
    if (a.kind === 'directory' && b.kind !== 'directory') return -1;
    if (a.kind !== 'directory' && b.kind === 'directory') return 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

async function buildDirectoryResult(
  api: GithubClient,
  base: RepositoryCodeBase,
  items: Json[],
  dirPath: string,
  owner: string,
  repo: string,
  refSha: string,
  includeLastCommit: boolean,
): Promise<RepositoryDirectoryResult> {
  const entries = sortEntries(items.map(mapContentEntry));
  let latestCommit: RepositoryLatestCommit | null = null;
  let latestCommitUnavailable: boolean | undefined;
  if (includeLastCommit) {
    try {
      latestCommit = await fetchLatestCommit(api, owner, repo, refSha, dirPath);
      latestCommitUnavailable = latestCommit === null;
    } catch {
      latestCommit = null;
      latestCommitUnavailable = true;
    }
    await mapLimit(entries, ENTRY_CONCURRENCY, async (entry) => {
      try {
        const commit = await fetchFirstCommit(api, owner, repo, refSha, entry.path);
        entry.lastCommit = commit ? toLastCommit(commit) : null;
        entry.lastCommitUnavailable = false;
      } catch {
        entry.lastCommit = null;
        entry.lastCommitUnavailable = true;
      }
    });
  }
  return {
    ...base,
    kind: 'directory',
    truncated: false,
    entries,
    latestCommit,
    latestCommitUnavailable,
  };
}

function fileResultFromContent(base: RepositoryCodeBase, content: Json): RepositoryFileResult {
  const size = asNumber(content.size, 0);
  const encoding = asString(content.encoding);
  const rawBase64 = typeof content.content === 'string' ? content.content.replace(/\s+/g, '') : '';
  const path = asString(content.path) ?? '';
  const mediaType = mediaTypeForPath(path);
  if (encoding !== 'base64' || !rawBase64) {
    return {
      ...base,
      kind: 'file',
      size,
      preview: {
        kind: 'unavailable',
        reason: size > 1024 * 1024 ? 'This file is too large to preview here.' : 'This file cannot be previewed.',
      },
    };
  }
  if (mediaType) {
    return { ...base, kind: 'file', size: size || Math.floor(rawBase64.length * 0.75), preview: { kind: 'image', base64: rawBase64, mediaType } };
  }
  const buffer = Buffer.from(rawBase64, 'base64');
  if (isBinaryBuffer(buffer)) {
    return { ...base, kind: 'file', size: size || buffer.length, preview: { kind: 'unavailable', reason: 'This file cannot be previewed.' } };
  }
  return { ...base, kind: 'file', size: size || buffer.length, preview: { kind: 'text', text: buffer.toString('utf8') } };
}

function isTooLargeContentError(error: unknown): boolean {
  return error instanceof GithubApiError && /blobs up to|1 MB|too large/i.test(error.message);
}

function mapLanguages(raw: unknown): RepositoryLanguage[] {
  const record = asRecord(raw) ?? {};
  return Object.entries(record)
    .map(([name, size]) => ({ name, size: asNumber(size), color: LANGUAGE_COLORS[name] ?? null }))
    .filter((language) => language.size > 0)
    .sort((a, b) => b.size - a.size);
}

function mapRelease(raw: Json): RepositoryRelease {
  return {
    name: firstString(raw.name) ?? null,
    tagName: firstString(raw.tag_name) ?? firstString(raw.name) ?? '',
    url: firstString(raw.html_url) ?? '',
    publishedAt: firstString(raw.published_at, raw.created_at) ?? null,
    isPrerelease: raw.prerelease === true,
    isDraft: raw.draft === true,
  };
}

function mapDeployments(raw: unknown): RepositoryDeploymentItem[] {
  return arrayOf<Json>(raw).slice(0, 10).map((item) => {
    const creator = asRecord(item.creator);
    return {
      environment: firstString(item.environment) ?? 'default',
      state: asString(item.state) ?? null,
      environmentUrl: asString(item.environment_url) ?? null,
      updatedAt: firstString(item.updated_at, item.created_at) ?? new Date().toISOString(),
      creator: creator
        ? {
            login: firstString(creator.login) ?? 'unknown',
            avatarUrl: firstString(creator.avatar_url) ?? '',
            type: asString(creator.type),
          }
        : null,
    };
  });
}

function mapActivity(raw: unknown): RepositoryActivityWeek[] {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const currentWeek = Math.floor(nowSeconds / WEEK_SECONDS) * WEEK_SECONDS;
  const buckets = new Map<number, number[]>();
  for (let index = 25; index >= 0; index -= 1) {
    buckets.set(currentWeek - index * WEEK_SECONDS, Array.from({ length: 7 }, () => 0));
  }
  for (const contributor of arrayOf<Json>(raw)) {
    for (const week of arrayOf<Json>(contributor.weeks)) {
      const start = Math.floor(asNumber(week.w) / WEEK_SECONDS) * WEEK_SECONDS;
      const days = buckets.get(start);
      if (!days) continue;
      const weekDays = arrayOf<number>(week.days);
      for (let index = 0; index < 7; index += 1) days[index] += asNumber(weekDays[index]);
    }
  }
  return [...buckets.entries()].map(([week, days]) => ({ week, total: days.reduce((sum, value) => sum + value, 0), days }));
}

function probeRepoEmpty(meta: Json): boolean {
  return asNumber(meta.size, 1) === 0 && !asString(meta.pushed_at);
}

export function registerCommands(registry: CommandRegistry, deps: { db: DatabaseSync; broadcast: (payload: unknown) => void }): void {
  const { db, broadcast } = deps;
  const api = getGithubClient({ db });

  const registerIfAbsent = (type: string, handler: Handler): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  const host = () => accountHost(db);

  const requireAccount = (): void => {
    if (!api.getActiveAccount()?.token) {
      throw new GithubApiError('github_unauthorized', GITHUB_SIGN_IN_REQUIRED_MESSAGE, { status: 401 });
    }
  };

  const list: Handler = async (params): Promise<RepositoryListResult> => {
    const perPage = Math.min(100, Math.max(1, Number(params.per_page) || 100));
    const page = Math.max(1, Number(params.page) || 1);
    const response = await api.request<Json[]>({
      path: '/user/repos',
      query: { sort: 'updated', affiliation: 'owner,collaborator,organization_member', per_page: perPage, page },
    });
    const repositories = arrayOf<Json>(response.data).map((raw) => mapRepository(raw, host()));
    return { repositories };
  };

  const get: Handler = async (params): Promise<RepositorySummary> => {
    const { owner, repo } = parseTarget(params);
    const raw = await fetchRepoMeta(api, owner, repo);
    return mapRepository(raw, host());
  };

  const code: Handler = async (params): Promise<RepositoryCodeResult> => {
    const { owner, repo } = parseTarget(params);
    const revision = await resolveRevision(api, owner, repo, params);
    const base: RepositoryCodeBase = {
      defaultBranch: revision.defaultBranch,
      reference: revision.reference,
      commitSha: revision.commitSha,
      repositoryUrl: revision.repositoryUrl,
    };
    if (revision.empty) {
      return { kind: 'empty', defaultBranch: revision.defaultBranch, reference: revision.reference, repositoryUrl: revision.repositoryUrl };
    }
    const path = normalizePath(params.path);
    const includeLastCommit = params.include_last_commit !== false;
    const refForContent = revision.commitSha ?? revision.reference;

    if (path) {
      let content: Json | Json[];
      try {
        const response = await api.request<Json | Json[]>({
          path: contentsPath(owner, repo, path),
          query: { ref: refForContent },
        });
        content = response.data as Json | Json[];
      } catch (error) {
        if (isTooLargeContentError(error)) {
          return { ...base, kind: 'file', size: null, preview: { kind: 'unavailable', reason: 'This file is too large to preview here.' } };
        }
        if (error instanceof GithubApiError && (error.status === 404 || error.status === 422)) {
          throw repoError('This path does not exist on the selected branch.', 'not_found');
        }
        throw error;
      }
      if (!Array.isArray(content)) {
        const record = asRecord(content);
        if (record && asString(record.type) === 'dir') {
          return { ...base, kind: 'directory', truncated: false, entries: [], latestCommit: null, latestCommitUnavailable: false };
        }
        return fileResultFromContent(base, record ?? {});
      }
      return buildDirectoryResult(api, base, content as Json[], path, owner, repo, refForContent, includeLastCommit);
    }

    let root: Json | Json[];
    try {
      const response = await api.request<Json | Json[]>({ path: contentsPath(owner, repo, ''), query: { ref: refForContent } });
      root = response.data as Json | Json[];
    } catch (error) {
      if (isRepoEmptyError(error) || (error instanceof GithubApiError && error.status === 404 && probeRepoEmpty(revision.meta))) {
        return { kind: 'empty', defaultBranch: revision.defaultBranch, reference: revision.reference, repositoryUrl: revision.repositoryUrl };
      }
      if (error instanceof GithubApiError && (error.status === 404 || error.status === 422)) {
        throw repoError('This path does not exist on the selected branch.', 'not_found');
      }
      throw error;
    }
    if (!Array.isArray(root)) {
      if (asRecord(root) && asString((root as Json).type) === 'file') {
        return fileResultFromContent(base, root as Json);
      }
      return { ...base, kind: 'directory', truncated: false, entries: [], latestCommit: null, latestCommitUnavailable: false };
    }
    return buildDirectoryResult(api, base, root as Json[], '', owner, repo, refForContent, includeLastCommit);
  };

  const tree: Handler = async (params): Promise<RepositoryTreeResult> => {
    const { owner, repo } = parseTarget(params);
    const revision = await resolveRevision(api, owner, repo, params);
    if (revision.empty || !revision.commitSha) {
      return { owner, repo, reference: revision.reference, commitSha: null, truncated: false, entries: [] };
    }
    let response = await api.request<Json>({
      path: `/repos/${enc(owner)}/${enc(repo)}/git/trees/${enc(revision.commitSha)}`,
      query: { recursive: 1 },
    });
    const data = asRecord(response.data) ?? {};
    const entries: RepositoryTreeEntry[] = arrayOf<Json>(data.tree).map((item) => {
      const rawType = asString(item.type);
      const type: RepositoryTreeEntry['type'] = rawType === 'tree' ? 'tree' : rawType === 'commit' ? 'commit' : 'blob';
      return {
        path: asString(item.path) ?? '',
        mode: asString(item.mode) ?? '',
        type,
        sha: asString(item.sha) ?? '',
        size: typeof item.size === 'number' ? item.size : null,
      };
    });
    return {
      owner,
      repo,
      reference: revision.reference,
      commitSha: asString(data.sha) ?? revision.commitSha,
      truncated: data.truncated === true,
      entries,
    };
  };

  const file: Handler = async (params): Promise<RepositoryFileContentResult> => {
    const { owner, repo } = parseTarget(params);
    const path = normalizePath(params.path);
    if (!path) throw repoError('Path is required.', 'bad_request');
    const revision = await resolveRevision(api, owner, repo, params);
    if (revision.empty) throw repoError('This path does not exist on the selected branch.', 'not_found');
    const refForContent = revision.commitSha ?? revision.reference;
    let record: Json;
    try {
      const response = await api.request<Json | Json[]>({ path: contentsPath(owner, repo, path), query: { ref: refForContent } });
      if (Array.isArray(response.data)) throw repoError('This path is a directory.', 'bad_request');
      record = asRecord(response.data) ?? {};
    } catch (error) {
      if (error instanceof Error && (error as Error & { code?: string }).code === 'bad_request') throw error;
      if (isTooLargeContentError(error)) {
        return {
          owner,
          repo,
          path,
          reference: revision.reference,
          sha: '',
          size: 0,
          contentType: null,
          encoding: 'base64',
          content: null,
          base64: null,
          isBinary: true,
        };
      }
      if (error instanceof GithubApiError && (error.status === 404 || error.status === 422)) {
        throw repoError('This path does not exist on the selected branch.', 'not_found');
      }
      throw error;
    }
    const rawBase64 = typeof record.content === 'string' ? record.content.replace(/\s+/g, '') : '';
    const size = asNumber(record.size, 0) || Math.floor(rawBase64.length * 0.75);
    const buffer = rawBase64 ? Buffer.from(rawBase64, 'base64') : Buffer.alloc(0);
    const binary = mediaTypeForPath(path) !== null || isBinaryBuffer(buffer);
    return {
      owner,
      repo,
      path: asString(record.path) ?? path,
      reference: revision.reference,
      sha: asString(record.sha) ?? '',
      size,
      contentType: mediaTypeForPath(path),
      encoding: 'base64',
      content: binary || !rawBase64 ? (rawBase64 ? null : '') : buffer.toString('utf8'),
      base64: rawBase64 || null,
      isBinary: binary,
    };
  };

  const commits: Handler = async (params) => {
    const { owner, repo } = parseTarget(params);
    const meta = await fetchRepoMeta(api, owner, repo);
    const defaultBranch = firstString(meta.default_branch) ?? 'main';
    const requestedRef = firstString(params.reference, params.ref_name, params.ref, params.branch);
    const reference = requestedRef && requestedRef !== 'HEAD' ? requestedRef : defaultBranch;
    const path = normalizePath(params.path);
    const afterRaw = typeof params.after === 'string' || typeof params.after === 'number' ? String(params.after) : '';
    const page = Math.max(1, Number.parseInt(afterRaw || '1', 10) || 1);
    let data: Json[] = [];
    let nextCursor: string | null = null;
    try {
      const result = await fetchCommitsPage(api, owner, repo, {
        sha: reference,
        path: path || undefined,
        perPage: COMMITS_PER_PAGE,
        page,
      });
      data = result.data;
      const next = hasNextLink(result.response.headers) || (!parseLinks(result.response.headers).size && data.length === COMMITS_PER_PAGE);
      nextCursor = next ? String(page + 1) : null;
    } catch (error) {
      if (isRepoEmptyError(error)) {
        return { commits: [], nextCursor: null, commitSha: null, reference };
      }
      if (error instanceof GithubApiError && (error.status === 404 || error.status === 422)) {
        throw repoError('This branch does not exist in the repository.', 'not_found');
      }
      throw error;
    }
    return {
      commits: data.map(toRepositoryCommit),
      nextCursor,
      commitSha: data[0] ? asString(data[0].sha) ?? null : null,
      reference,
    };
  };

  const commit: Handler = async (params): Promise<RepositoryCommitDetail> => {
    const { owner, repo } = parseTarget(params);
    const sha = normalizeSha(params.sha ?? params.commit_sha);
    if (!isSha(sha)) throw repoError('Commit not found', 'not_found');
    try {
      const response = await api.request<Json>({ path: `/repos/${enc(owner)}/${enc(repo)}/commits/${enc(sha)}` });
      return toCommitDetail(asRecord(response.data) ?? {});
    } catch (error) {
      if (error instanceof GithubApiError && (error.status === 404 || error.status === 422)) {
        throw repoError('Commit not found', 'not_found');
      }
      throw error;
    }
  };

  const commitMetadata: Handler = async (params): Promise<RepositoryCommitMetadataResult> => {
    requireAccount();
    const { owner, repo } = parseTarget(params);
    const commitSha = normalizeSha(params.commit_sha);
    if (!commitSha) throw repoError('The repository revision is unavailable. Refresh to try again.', 'bad_request');
    if (params.include_latest_commit !== false) {
      const path = normalizePath(params.path);
      let latestCommit: RepositoryLatestCommit | null = null;
      try {
        latestCommit = await fetchLatestCommit(api, owner, repo, commitSha, path);
      } catch {
        latestCommit = null;
      }
      return { latestCommit, entries: [] };
    }
    const entryPaths = Array.isArray(params.entry_paths) ? params.entry_paths.map((entry) => normalizePath(entry)) : [];
    const entries: RepositoryCommitMetadataEntry[] = await mapLimit(entryPaths, ENTRY_CONCURRENCY, async (entryPath) => {
      try {
        const raw = await fetchFirstCommit(api, owner, repo, commitSha, entryPath);
        return { path: entryPath, lastCommit: raw ? toLastCommit(raw) : null };
      } catch {
        return { path: entryPath, lastCommit: null };
      }
    });
    return { entries };
  };

  const filePaths: Handler = async (params) => {
    const { owner, repo } = parseTarget(params);
    const revision = await resolveRevision(api, owner, repo, params);
    if (revision.empty || !revision.commitSha) return { paths: [], truncated: false };
    const response = await api.request<Json>({
      path: `/repos/${enc(owner)}/${enc(repo)}/git/trees/${enc(revision.commitSha)}`,
      query: { recursive: 1 },
    });
    const data = asRecord(response.data) ?? {};
    const paths = arrayOf<Json>(data.tree)
      .filter((item) => asString(item.type) === 'blob')
      .map((item) => asString(item.path) ?? '')
      .filter(Boolean);
    return { paths, truncated: data.truncated === true };
  };

  const branches: Handler = async (params): Promise<string[]> => {
    const { owner, repo } = parseTarget(params);
    const query = String(params.query ?? '')
      .trim()
      .toLowerCase();
    const names: string[] = [];
    let defaultBranch = '';
    try {
      const meta = await fetchRepoMeta(api, owner, repo);
      defaultBranch = firstString(meta.default_branch) ?? '';
      let page = 1;
      while (page <= MAX_BRANCH_PAGES) {
        const response = await api.request<Json[]>({
          path: `/repos/${enc(owner)}/${enc(repo)}/branches`,
          query: { per_page: 100, page },
        });
        const data = arrayOf<Json>(response.data);
        for (const item of data) {
          const name = asString(item.name);
          if (name) names.push(name);
        }
        if (!hasNextLink(response.headers) || data.length === 0) break;
        page += 1;
      }
    } catch (error) {
      if (isRepoEmptyError(error)) return [];
      throw error;
    }
    const ordered = [...new Set(names)].sort((a, b) => {
      if (a === defaultBranch) return -1;
      if (b === defaultBranch) return 1;
      return a.localeCompare(b);
    });
    if (!query) return ordered;
    return ordered.filter((name) => name.toLowerCase().includes(query));
  };

  const metadata: Handler = async (params): Promise<RepositoryMetadata> => {
    const { owner, repo } = parseTarget(params);
    const meta = await fetchRepoMeta(api, owner, repo);
    const base = `/repos/${enc(owner)}/${enc(repo)}`;
    const [languagesRes, releasesRes, contributorsRes, statsRes, deploymentsRes, starRes] = await Promise.allSettled([
      api.request<Record<string, number>>({ path: `${base}/languages` }),
      api.request<Json[]>({ path: `${base}/releases`, query: { per_page: 1 } }),
      api.request<Json[]>({ path: `${base}/contributors`, query: { per_page: 100 } }),
      api.request<Json[]>({ path: `${base}/stats/contributors` }),
      api.request<Json[]>({ path: `${base}/deployments`, query: { per_page: 10 } }),
      api.request<Json>({ path: `/user/starred/${enc(owner)}/${enc(repo)}`, etag: false }),
    ]);

    const languages = languagesRes.status === 'fulfilled' ? mapLanguages(languagesRes.value.data) : [];
    const languageBytes = languages.reduce((sum, language) => sum + language.size, 0);

    let release: RepositoryRelease | null = null;
    let releaseCount = 0;
    if (releasesRes.status === 'fulfilled') {
      const items = arrayOf<Json>(releasesRes.value.data);
      release = items[0] ? mapRelease(items[0]) : null;
      releaseCount = linkLastPage(releasesRes.value.headers) ?? items.length;
    }

    let deployments: RepositoryMetadata['deployments'];
    if (deploymentsRes.status === 'fulfilled') {
      const items = mapDeployments(deploymentsRes.value.data);
      deployments = { status: 'ready', totalCount: items.length, items };
    } else {
      const error = deploymentsRes.reason;
      deployments = {
        status: 'error',
        error: error instanceof Error ? error.message : 'Deployments could not be loaded.',
      };
    }

    let activity: RepositoryMetadata['activity'];
    if (statsRes.status === 'fulfilled') {
      activity = { status: 'ready', weeks: mapActivity(statsRes.value.data) };
    } else {
      activity = {
        status: 'error',
        error: statsRes.reason instanceof Error ? statsRes.reason.message : 'Activity could not be loaded.',
      };
    }

    let contributors: RepositoryMetadata['contributors'];
    if (contributorsRes.status === 'fulfilled') {
      const items: RepositoryContributor[] = arrayOf<Json>(contributorsRes.value.data).map((item) => ({
        login: firstString(item.login) ?? 'unknown',
        avatarUrl: firstString(item.avatar_url) ?? '',
        url: firstString(item.html_url) ?? `https://${host()}/${firstString(item.login) ?? 'unknown'}`,
      }));
      contributors = {
        status: 'ready',
        hasMore: hasNextLink(contributorsRes.value.headers),
        totalCount: items.length,
        items,
      };
    } else if (contributorsRes.reason instanceof GithubApiError && contributorsRes.reason.status === 403) {
      contributors = { status: 'unavailable', reason: 'Contributors are not available for this repository.' };
    } else {
      contributors = {
        status: 'error',
        error: contributorsRes.reason instanceof Error ? contributorsRes.reason.message : 'Contributors could not be loaded.',
      };
    }

    const viewerHasStarred = starRes.status === 'fulfilled';
    const licenseRecord = asRecord(meta.license);

    return {
      url: firstString(meta.html_url) ?? `https://${host()}/${owner}/${repo}`,
      description: asString(meta.description) ?? null,
      homepageUrl: asString(meta.homepage) ?? null,
      hasIssuesEnabled: meta.has_issues !== false,
      topics: arrayOf<string>(meta.topics).filter((topic): topic is string => typeof topic === 'string'),
      stars: asNumber(meta.stargazers_count),
      watching: asNumber(meta.subscribers_count, asNumber(meta.watchers_count)),
      forks: asNumber(meta.forks_count),
      viewerHasStarred,
      viewerSubscription: 'unsubscribed',
      license: licenseRecord
        ? { name: firstString(licenseRecord.name) ?? '', spdxId: firstString(licenseRecord.spdx_id) ?? null }
        : null,
      release,
      releaseCount,
      deployments,
      activity,
      languages,
      languageBytes,
      contributors,
    };
  };

  const visibility: Handler = async (params): Promise<RepositoryVisibility> => {
    const { owner, repo } = parseTarget(params);
    const meta = await fetchRepoMeta(api, owner, repo);
    return { private: meta.private === true, archived: meta.archived === true, archivedAt: null };
  };

  const setStarred: Handler = async (params, ctx): Promise<RepositoryStarResult> => {
    const { owner, repo } = parseTarget(params);
    const starred = params.starred === true;
    const path = `/user/starred/${enc(owner)}/${enc(repo)}`;
    if (starred) await api.request({ method: 'PUT', path });
    else await api.request({ method: 'DELETE', path });
    const meta = await fetchRepoMeta(api, owner, repo);
    const summary = { ...mapRepository(meta, host()), viewerHasStarred: starred };
    broadcast({ type: 'repository_updated', repository: summary });
    ctx.send({ type: 'repository_updated', repository: summary });
    return { starred, stars: asNumber(meta.stargazers_count) };
  };

  const setSubscription: Handler = async (params, ctx): Promise<RepositorySubscriptionResult> => {
    const { owner, repo } = parseTarget(params);
    const subscription: RepositorySubscription =
      params.subscription === 'subscribed' || params.subscription === 'ignored' ? params.subscription : 'unsubscribed';
    const path = `/repos/${enc(owner)}/${enc(repo)}/subscription`;
    if (subscription === 'unsubscribed') {
      await api.request({ method: 'DELETE', path });
    } else {
      await api.request({
        method: 'PUT',
        path,
        body: { subscribed: subscription === 'subscribed', ignored: subscription === 'ignored' },
      });
    }
    const meta = await fetchRepoMeta(api, owner, repo);
    const summary = { ...mapRepository(meta, host()), viewerSubscription: subscription };
    broadcast({ type: 'repository_updated', repository: summary });
    ctx.send({ type: 'repository_updated', repository: summary });
    return { subscription, watching: asNumber(meta.subscribers_count, asNumber(meta.watchers_count)) };
  };

  const create: Handler = async (params, ctx): Promise<RepositorySummary> => {
    requireAccount();
    const name = String(params.name ?? '').trim();
    if (!name) throw repoError('Repository name is required.', 'bad_request');
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
      throw repoError('Name can only contain alphanumeric characters, hyphens, underscores, and periods.', 'bad_request');
    }
    const requestedOwner = firstString(params.owner, params.org, params.organization);
    const description = firstString(params.description) ?? null;
    const isPrivate = params.private === true || params.isPrivate === true || params.is_private === true;
    const autoInit = params.auto_init !== false && params.autoInit !== false;
    let path = '/user/repos';
    if (requestedOwner) {
      const viewer = await api.request<Json>({ path: '/user' });
      const viewerLogin = firstString(asRecord(viewer.data)?.login);
      if (!viewerLogin || viewerLogin.toLowerCase() !== requestedOwner.toLowerCase()) {
        path = `/orgs/${enc(requestedOwner)}/repos`;
      }
    }
    const body: Record<string, unknown> = { name, private: isPrivate, auto_init: autoInit };
    if (description) body.description = description;
    const response = await api.request<Json>({ method: 'POST', path, body });
    const summary = mapRepository(asRecord(response.data) ?? {}, host());
    broadcast({ type: 'repository_created', repository: summary });
    ctx.send({ type: 'repository_created', repository: summary });
    return summary;
  };

  const add: Handler = async (params): Promise<RepositoryAddResult> => {
    const { owner, repo } = parseTarget(params);
    const meta = await fetchRepoMeta(api, owner, repo);
    const summary = mapRepository(meta, host());
    db.prepare(
      `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    ).run(REPOSITORIES_COLLECTION, summary.id, JSON.stringify(summary), new Date().toISOString());
    return { repository: summary, added: true };
  };

  const remove: Handler = async (params) => {
    const { owner, repo } = parseTarget(params);
    const id = `${owner}/${repo}`;
    await api.request({ method: 'DELETE', path: `/repos/${enc(owner)}/${enc(repo)}` });
    db.prepare(`DELETE FROM records WHERE collection = ? AND id = ?`).run(REPOSITORIES_COLLECTION, id);
    broadcast({ type: 'repository_deleted', repository_id: id });
    return { deleted: true };
  };

  const search: Handler = async (params): Promise<RepositorySearchResponse> => {
    requireAccount();
    const q = firstString(params.query, params.q, params.text) ?? '';
    if (!q) return { totalCount: 0, incompleteResults: false, repositories: [] };
    const perPage = Math.min(100, Math.max(1, Number(params.per_page) || 30));
    const response = await api.request<Json>({
      path: '/search/repositories',
      query: { q, per_page: perPage, sort: firstString(params.sort), order: firstString(params.order) },
    });
    const data = asRecord(response.data) ?? {};
    const repositories = arrayOf<Json>(data.items).map((raw) => mapRepository(raw, host()));
    return {
      totalCount: asNumber(data.total_count, repositories.length),
      incompleteResults: data.incomplete_results === true,
      repositories,
    };
  };

  const access: Handler = async (params) => {
    const { owner, repo } = parseTarget(params);
    await fetchRepoMeta(api, owner, repo);
    return { status: 'accessible' };
  };

  const tokenUsage: Handler = (params): RepositoryTokenUsageResponse => {
    const workspaceId = firstString(params.workspace_id, params.workspaceId);
    const explicitRepo = firstString(
      params.repository_full_name,
      params.repositoryFullName,
      params.full_name,
      params.fullName,
      params.repository_id,
      params.repo_full_name,
    );
    const owner = firstString(params.github_owner, params.owner, params.owner_login);
    const repo = firstString(params.github_repo, params.repo, params.repo_name);
    const combinedRepo = explicitRepo ?? (owner && repo ? `${owner}/${repo}` : undefined);
    const repositoryFullName = combinedRepo ? normalizeRepositoryFullName(combinedRepo) : null;
    if (combinedRepo && !repositoryFullName) {
      throw repoError('Repository owner and name are required.', 'invalid_params');
    }
    if (!workspaceId && !repositoryFullName) {
      throw repoError('Provide workspace_id or repository owner and name.', 'invalid_params');
    }
    const workspaceRepositories: Record<string, string | null> = {};
    for (const workspace of listRecords<Json>(db, WORKSPACES_COLLECTION)) {
      if (typeof workspace.id !== 'string') continue;
      const name = normalizeRepositoryFullName(workspace.repositoryFullName ?? workspace.repository_full_name);
      workspaceRepositories[workspace.id] = name;
    }
    const sessions = listRecords<RepositoryTokenUsageSession>(db, SESSIONS_COLLECTION);
    return aggregateRepositoryTokenUsage(sessions, { workspaceId, repositoryFullName, workspaceRepositories });
  };

  registerIfAbsent(REPOSITORY_COMMANDS.list, list);
  registerIfAbsent(REPOSITORY_COMMANDS.get, get);
  registerIfAbsent(REPOSITORY_COMMANDS.tree, tree);
  registerIfAbsent(REPOSITORY_COMMANDS.file, file);
  registerIfAbsent(REPOSITORY_COMMANDS.listBranches, branches);
  registerIfAbsent(REPOSITORY_COMMANDS.listCommits, commits);
  registerIfAbsent(REPOSITORY_COMMANDS.getCommit, commit);
  registerIfAbsent(REPOSITORY_COMMANDS.search, search);
  registerIfAbsent(REPOSITORY_COMMANDS.createRepository, create);
  registerIfAbsent(REPOSITORY_COMMANDS.add, add);

  registerIfAbsent(REPOSITORY_COMMANDS.code, code);
  registerIfAbsent(REPOSITORY_COMMANDS.commitMetadata, commitMetadata);
  registerIfAbsent(REPOSITORY_COMMANDS.filePaths, filePaths);
  registerIfAbsent(REPOSITORY_COMMANDS.commits, commits);
  registerIfAbsent(REPOSITORY_COMMANDS.commit, commit);
  registerIfAbsent(REPOSITORY_COMMANDS.branches, branches);
  registerIfAbsent(REPOSITORY_COMMANDS.metadata, metadata);
  registerIfAbsent(REPOSITORY_COMMANDS.visibility, visibility);
  registerIfAbsent(REPOSITORY_COMMANDS.setStarred, setStarred);
  registerIfAbsent(REPOSITORY_COMMANDS.setSubscription, setSubscription);
  registerIfAbsent(REPOSITORY_COMMANDS.create, create);
  registerIfAbsent('create_repository_from_folder', create);
  registerIfAbsent('create_repository_from_clone', create);
  registerIfAbsent(REPOSITORY_COMMANDS.delete, remove);
  registerIfAbsent(REPOSITORY_COMMANDS.access, access);
  registerIfAbsent(REPOSITORY_COMMANDS.tokenUsage, tokenUsage);

  registerIfAbsent('repos_list', list);
  registerIfAbsent('repos_get', get);
  registerIfAbsent('repos_tree', tree);
  registerIfAbsent('repos_file', file);
  registerIfAbsent('repos_commits', commits);
  registerIfAbsent('repos_commit', commit);
  registerIfAbsent('repos_branches', branches);
  registerIfAbsent('repos_search', search);
  registerIfAbsent('repos_create', create);
}
