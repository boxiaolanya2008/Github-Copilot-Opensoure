import {
  buildAvatarUrl,
  buildCloneUrl,
  buildRepoWebUrl,
  buildWebUrl,
  normalizeGithubHost,
  type Commit,
  type CommitAuthor,
  type GithubActor,
  type GithubUser,
  type Issue,
  type IssueLabel,
  type PullRequest,
  type PullRequestChecksSummary,
  type Repository,
  type RepositoryFile,
  type RepositoryVisibility,
} from '../../../shared/src/domain/github';

export type RawRecord = Record<string, unknown>;

const FALLBACK_CREATED_AT = '2024-01-01T00:00:00.000Z';
const FALLBACK_UPDATED_AT = '2025-01-01T00:00:00.000Z';

export function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick(raw: RawRecord, keys: string[]): unknown {
  for (const key of keys) {
    const value = raw[key];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

function asOptionalString(value: unknown): string | null {
  const str = asString(value);
  return str === undefined ? null : str;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => asString(item)).filter((item): item is string => !!item);
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export function asActor(value: unknown, fallbackLogin = 'ghost'): GithubActor {
  if (typeof value === 'string' && value.trim()) return { login: value.trim() };
  if (!isRecord(value)) return { login: fallbackLogin };
  const login = asString(pick(value, ['login', 'username', 'name'])) ?? fallbackLogin;
  const avatarUrl = asString(pick(value, ['avatarUrl', 'avatar_url']));
  const name = asString(value.name);
  const url = asString(pick(value, ['htmlUrl', 'html_url', 'url']));
  return {
    login,
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(name ? { name } : {}),
    ...(url ? { url } : {}),
  };
}

function asActors(value: unknown): GithubActor[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asActor(item));
}

function normalizeLabels(value: unknown): IssueLabel[] {
  if (!Array.isArray(value)) return [];
  const labels: IssueLabel[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) {
      labels.push({ name: item.trim() });
    } else if (isRecord(item)) {
      const name = asString(item.name);
      if (!name) continue;
      const color = asString(item.color);
      const description = asOptionalString(item.description);
      labels.push({ name, ...(color ? { color } : {}), description });
    }
  }
  return labels;
}

function normalizeTimestamp(value: unknown, fallback: string): string {
  const raw = asString(value);
  if (!raw) return fallback;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : date.toISOString();
}

function normalizeVisibility(value: unknown, isPrivate: boolean): RepositoryVisibility {
  const raw = asString(value)?.toLowerCase();
  if (raw === 'public' || raw === 'private' || raw === 'internal') return raw;
  return isPrivate ? 'private' : 'public';
}

export function coerceRepository(raw: RawRecord): Repository | null {
  const ownerValue = raw.owner;
  let owner = '';
  if (typeof ownerValue === 'string') owner = ownerValue;
  else if (isRecord(ownerValue)) owner = asString(pick(ownerValue, ['login', 'name'])) ?? '';
  if (!owner) owner = asString(pick(raw, ['ownerLogin', 'owner_login'])) ?? '';

  const fullNameRaw = asString(pick(raw, ['fullName', 'full_name', 'full_name_with_owner']));
  if (fullNameRaw && fullNameRaw.includes('/')) {
    const [fullOwner, fullRepo] = fullNameRaw.split('/');
    if (!owner) owner = fullOwner;
  }

  const name =
    asString(pick(raw, ['name', 'repo', 'repoName', 'repo_name'])) ??
    (fullNameRaw?.includes('/') ? fullNameRaw.split('/')[1] : undefined);
  if (!owner || !name) return null;

  const host = normalizeGithubHost(asString(raw.host));
  const fullName = `${owner}/${name}`;
  const isPrivate = asBoolean(raw.private, asBoolean(raw.isPrivate));
  const visibility = normalizeVisibility(raw.visibility, isPrivate);
  const licenseRaw = raw.license;
  const license = isRecord(licenseRaw)
    ? { name: asString(licenseRaw.name) ?? '', spdxId: asOptionalString(pick(licenseRaw, ['spdxId', 'spdx_id'])) }
    : null;

  return {
    id: asString(raw.id) ?? `${host}:${fullName.toLowerCase()}`,
    host,
    owner,
    name,
    fullName,
    description: asOptionalString(raw.description),
    visibility,
    private: visibility === 'private' || isPrivate,
    defaultBranch: asString(pick(raw, ['defaultBranch', 'default_branch'])) ?? 'main',
    htmlUrl: asString(pick(raw, ['htmlUrl', 'html_url'])) ?? buildRepoWebUrl(owner, name, host),
    cloneUrl: asString(pick(raw, ['cloneUrl', 'clone_url'])) ?? buildCloneUrl(owner, name, host),
    language: asOptionalString(pick(raw, ['language', 'primaryLanguage', 'primary_language'])),
    topics: asStringArray(raw.topics),
    stars: asNumber(pick(raw, ['stars', 'stargazersCount', 'stargazers_count', 'stargazerCount'])),
    forks: asNumber(pick(raw, ['forks', 'forksCount', 'forks_count', 'forkCount'])),
    watching: asNumber(pick(raw, ['watching', 'watchersCount', 'watchers_count']), 0) || undefined,
    openIssuesCount: asNumber(pick(raw, ['openIssuesCount', 'open_issues_count', 'openIssues', 'open_issues'])),
    createdAt: normalizeTimestamp(pick(raw, ['createdAt', 'created_at']), FALLBACK_CREATED_AT),
    updatedAt: normalizeTimestamp(pick(raw, ['updatedAt', 'updated_at', 'pushedAt', 'pushed_at']), FALLBACK_UPDATED_AT),
    ...(raw.pushedAt || raw.pushed_at
      ? { pushedAt: normalizeTimestamp(pick(raw, ['pushedAt', 'pushed_at']), FALLBACK_UPDATED_AT) }
      : {}),
    archived: asBoolean(raw.archived, false),
    fork: asBoolean(raw.fork ?? raw.isFork, false),
    license,
  };
}

export function coerceIssue(raw: RawRecord, index = 0): Issue | null {
  const title = asString(raw.title);
  const repoFullName = asString(pick(raw, ['repoFullName', 'repo_full_name', 'repository', 'repo', 'repoName']));
  if (!title || !repoFullName) return null;
  const number = asNumber(pick(raw, ['number', 'issueNumber', 'issue_number']), index + 1);
  const stateRaw = asString(raw.state)?.toLowerCase();
  const state = stateRaw === 'closed' ? 'closed' : 'open';
  const commentsValue = raw.comments;
  const comments = Array.isArray(commentsValue) ? commentsValue.length : asNumber(commentsValue, 0);
  const stateReasonRaw = asString(pick(raw, ['stateReason', 'state_reason']));
  const stateReason =
    stateReasonRaw === 'completed' || stateReasonRaw === 'not_planned' || stateReasonRaw === 'reopened'
      ? stateReasonRaw
      : null;

  return {
    id: asString(raw.id) ?? `${repoFullName}#${number}`,
    number,
    host: asString(raw.host),
    repoFullName,
    title,
    body: asString(raw.body ?? raw.description) ?? '',
    state,
    stateReason: state === 'closed' ? stateReason : null,
    author: asActor(pick(raw, ['author', 'user', 'creator'])),
    assignees: asActors(raw.assignees),
    labels: normalizeLabels(raw.labels),
    comments,
    htmlUrl: asString(pick(raw, ['htmlUrl', 'html_url', 'url'])) ?? buildWebUrl(`/${repoFullName}/issues/${number}`),
    createdAt: normalizeTimestamp(pick(raw, ['createdAt', 'created_at']), FALLBACK_CREATED_AT),
    updatedAt: normalizeTimestamp(pick(raw, ['updatedAt', 'updated_at']), FALLBACK_UPDATED_AT),
    closedAt: pick(raw, ['closedAt', 'closed_at'])
      ? normalizeTimestamp(pick(raw, ['closedAt', 'closed_at']), FALLBACK_UPDATED_AT)
      : null,
    locked: asBoolean(raw.locked, false),
    isPullRequest: raw.pull_request !== undefined ? true : undefined,
  };
}

function summarizeChecks(value: unknown): PullRequestChecksSummary | undefined {
  if (!isRecord(value)) return undefined;
  const total = asNumber(value.total, 0);
  const passing = asNumber(pick(value, ['passing', 'passed', 'success']), 0);
  const failing = asNumber(pick(value, ['failing', 'failed', 'failure']), 0);
  const pending = asNumber(pick(value, ['pending', 'queued', 'in_progress']), 0);
  if (total === 0 && passing === 0 && failing === 0 && pending === 0) return undefined;
  return { total: total || passing + failing + pending, passing, failing, pending };
}

function refName(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value) return value;
  if (isRecord(value)) return asString(pick(value, ['ref', 'name'])) ?? fallback;
  return fallback;
}

function normalizeReviewDecision(value: unknown): PullRequest['reviewDecision'] {
  const raw = asString(value)?.toUpperCase();
  if (raw === 'APPROVED' || raw === 'CHANGES_REQUESTED' || raw === 'REVIEW_REQUIRED') return raw;
  return null;
}

export function coercePullRequest(raw: RawRecord, index = 0): PullRequest | null {
  const title = asString(raw.title);
  const repoFullName = asString(pick(raw, ['repoFullName', 'repo_full_name', 'repository', 'repo', 'repoName']));
  if (!title || !repoFullName) return null;
  const number = asNumber(pick(raw, ['number', 'pullNumber', 'pull_number']), index + 1);
  const stateRaw = asString(raw.state)?.toLowerCase();
  const merged = asBoolean(raw.merged, stateRaw === 'merged') || !!raw.mergedAt || !!raw.merged_at;
  const state: PullRequest['state'] = merged ? 'merged' : stateRaw === 'closed' ? 'closed' : 'open';

  return {
    id: asString(raw.id) ?? `${repoFullName}#${number}`,
    number,
    host: asString(raw.host),
    repoFullName,
    title,
    body: asString(raw.body) ?? '',
    state,
    draft: asBoolean(raw.draft ?? raw.isDraft, false),
    merged,
    mergedAt: pick(raw, ['mergedAt', 'merged_at'])
      ? normalizeTimestamp(pick(raw, ['mergedAt', 'merged_at']), FALLBACK_UPDATED_AT)
      : null,
    closedAt: pick(raw, ['closedAt', 'closed_at'])
      ? normalizeTimestamp(pick(raw, ['closedAt', 'closed_at']), FALLBACK_UPDATED_AT)
      : null,
    author: asActor(pick(raw, ['author', 'user', 'creator'])),
    reviewers: asActors(raw.reviewers),
    labels: normalizeLabels(raw.labels),
    headRef: refName(pick(raw, ['headRef', 'head_ref', 'head']), 'feature'),
    headSha: asString(pick(raw, ['headSha', 'head_sha', 'headRefOid'])),
    baseRef: refName(pick(raw, ['baseRef', 'base_ref', 'base']), 'main'),
    baseSha: asString(pick(raw, ['baseSha', 'base_sha', 'baseRefOid'])),
    mergeable: typeof raw.mergeable === 'boolean' ? raw.mergeable : null,
    reviewDecision: normalizeReviewDecision(pick(raw, ['reviewDecision', 'review_decision'])),
    additions: asNumber(raw.additions, 0),
    deletions: asNumber(raw.deletions, 0),
    changedFiles: asNumber(pick(raw, ['changedFiles', 'changed_files']), 0),
    commits: asNumber(raw.commits, 0),
    comments: Array.isArray(raw.comments) ? raw.comments.length : asNumber(raw.comments, 0),
    checks: summarizeChecks(raw.checks),
    htmlUrl: asString(pick(raw, ['htmlUrl', 'html_url'])) ?? buildWebUrl(`/${repoFullName}/pull/${number}`),
    createdAt: normalizeTimestamp(pick(raw, ['createdAt', 'created_at']), FALLBACK_CREATED_AT),
    updatedAt: normalizeTimestamp(pick(raw, ['updatedAt', 'updated_at']), FALLBACK_UPDATED_AT),
  };
}

function coerceCommitAuthor(value: unknown): CommitAuthor {
  if (typeof value === 'string' && value.trim()) return { name: value.trim() };
  if (!isRecord(value)) return { name: 'Unknown' };
  const name = asString(value.name) ?? asString(value.login) ?? 'Unknown';
  const email = asString(value.email);
  const login = asString(value.login);
  const avatarUrl = asString(pick(value, ['avatarUrl', 'avatar_url']));
  return {
    name,
    ...(email ? { email } : {}),
    ...(login ? { login } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
  };
}

export function coerceCommit(raw: RawRecord): Commit | null {
  const sha = asString(raw.sha ?? raw.hash ?? raw.id);
  const repoFullName = asString(pick(raw, ['repoFullName', 'repo_full_name', 'repository', 'repo', 'repoName']));
  if (!sha || !repoFullName) return null;
  const commitInner = isRecord(raw.commit) ? raw.commit : raw;
  const messageRaw = pick(commitInner, ['message', 'title']);
  const message = asString(messageRaw) ?? '';
  const authorRaw = pick(commitInner, ['author']) ?? raw.author;
  const committerRaw = pick(commitInner, ['committer']) ?? raw.committer;
  const dateRaw = pick(commitInner, ['committedAt', 'committed_at', 'committed', 'date']);
  const authoredRaw = pick(commitInner, ['authoredAt', 'authored_at', 'authored']);
  const parents = Array.isArray(raw.parents)
    ? raw.parents.map((parent) => (isRecord(parent) ? asString(parent.sha) ?? '' : asString(parent) ?? '')).filter(Boolean)
    : [];

  return {
    sha,
    host: asString(raw.host),
    repoFullName,
    message,
    author: coerceCommitAuthor(authorRaw),
    committer: committerRaw ? coerceCommitAuthor(committerRaw) : undefined,
    committedAt: normalizeTimestamp(dateRaw, FALLBACK_UPDATED_AT),
    ...(authoredRaw ? { authoredAt: normalizeTimestamp(authoredRaw, FALLBACK_UPDATED_AT) } : {}),
    htmlUrl: asString(pick(raw, ['htmlUrl', 'html_url'])) ?? buildWebUrl(`/${repoFullName}/commit/${sha}`),
    parents,
    ...(raw.additions !== undefined ? { additions: asNumber(raw.additions, 0) } : {}),
    ...(raw.deletions !== undefined ? { deletions: asNumber(raw.deletions, 0) } : {}),
    ...(raw.filesChanged !== undefined || raw.files_changed !== undefined
      ? { filesChanged: asNumber(pick(raw, ['filesChanged', 'files_changed']), 0) }
      : {}),
  };
}

export function coerceUser(raw: RawRecord): GithubUser | null {
  const login = asString(pick(raw, ['login', 'username', 'name']));
  if (!login) return null;
  const host = normalizeGithubHost(asString(raw.host));
  return {
    id: asString(raw.id) ?? login.toLowerCase(),
    host,
    login,
    name: asOptionalString(raw.name),
    avatarUrl: asString(pick(raw, ['avatarUrl', 'avatar_url'])) ?? buildAvatarUrl(login, host),
    htmlUrl: asString(pick(raw, ['htmlUrl', 'html_url'])) ?? buildWebUrl(`/${login}`, host),
    type: asString(raw.type) ?? 'User',
    email: asOptionalString(raw.email),
    company: asOptionalString(raw.company),
    location: asOptionalString(raw.location),
    bio: asOptionalString(raw.bio),
    ...(raw.followers !== undefined ? { followers: asNumber(raw.followers, 0) } : {}),
    ...(raw.following !== undefined ? { following: asNumber(raw.following, 0) } : {}),
    ...(raw.publicRepos !== undefined || raw.public_repos !== undefined
      ? { publicRepos: asNumber(pick(raw, ['publicRepos', 'public_repos']), 0) }
      : {}),
  };
}

function detectLanguage(path: string): string {
  const extension = path.includes('.') ? path.slice(path.lastIndexOf('.') + 1).toLowerCase() : '';
  const map: Record<string, string> = {
    ts: 'TypeScript',
    tsx: 'TypeScript',
    js: 'JavaScript',
    jsx: 'JavaScript',
    json: 'JSON',
    md: 'Markdown',
    css: 'CSS',
    html: 'HTML',
    yml: 'YAML',
    yaml: 'YAML',
    py: 'Python',
    go: 'Go',
    rs: 'Rust',
    sh: 'Shell',
    txt: 'Text',
  };
  return map[extension] ?? 'Text';
}

export function coerceRepositoryFile(path: string, raw: unknown): RepositoryFile | null {
  const cleanPath = path.replace(/^\.?\//, '');
  if (!cleanPath) return null;
  if (typeof raw === 'string') {
    return {
      path: cleanPath,
      name: cleanPath.split('/').pop() ?? cleanPath,
      kind: 'file',
      size: raw.length,
      content: raw,
      encoding: 'utf-8',
      mediaType: 'text/plain',
      truncated: false,
      language: detectLanguage(cleanPath),
    };
  }
  if (!isRecord(raw)) return null;
  const encoding = raw.encoding === 'base64' ? 'base64' : 'utf-8';
  const content = asString(raw.content) ?? '';
  const kindRaw = asString(raw.kind ?? raw.type)?.toLowerCase();
  return {
    path: asString(raw.path) ?? cleanPath,
    name: asString(raw.name) ?? cleanPath.split('/').pop() ?? cleanPath,
    kind: kindRaw === 'directory' || kindRaw === 'dir' || kindRaw === 'tree' ? 'directory' : 'file',
    size: asNumber(raw.size, content.length),
    sha: asString(raw.sha),
    content,
    encoding,
    mediaType: asString(pick(raw, ['mediaType', 'media_type'])) ?? 'text/plain',
    truncated: asBoolean(raw.truncated, false),
    language: asString(raw.language) ?? detectLanguage(cleanPath),
  };
}

export function extractRepositoryFiles(
  repositoryRaw: RawRecord,
  fullName: string,
): Array<{ path: string; file: RepositoryFile }> {
  const filesValue = repositoryRaw.files ?? repositoryRaw.fileContents ?? repositoryRaw.file_contents;
  const collected: Array<{ path: string; file: RepositoryFile }> = [];
  if (Array.isArray(filesValue)) {
    for (const entry of filesValue) {
      if (isRecord(entry)) {
        const path = asString(entry.path);
        if (!path) continue;
        const file = coerceRepositoryFile(path, entry);
        if (file) collected.push({ path: file.path, file });
      } else if (typeof entry === 'string') {
        const file = coerceRepositoryFile(entry, entry);
        if (file) collected.push({ path: file.path, file });
      }
    }
  } else if (isRecord(filesValue)) {
    for (const [path, value] of Object.entries(filesValue)) {
      const file = coerceRepositoryFile(path, value);
      if (file) collected.push({ path: file.path, file });
    }
  }
  const prefix = `repos/${fullName}/`;
  for (const key of Object.keys(repositoryRaw)) {
    if (!key.startsWith(prefix)) continue;
    const path = key.slice(prefix.length);
    const file = coerceRepositoryFile(path, repositoryRaw[key]);
    if (file) collected.push({ path: file.path, file });
  }
  return collected;
}

export function extractRepositoryCommits(repositoryRaw: RawRecord, fullName: string): Commit[] {
  const commitsValue = repositoryRaw.commits ?? repositoryRaw.commitHistory ?? repositoryRaw.commit_history;
  if (!Array.isArray(commitsValue)) return [];
  const commits: Commit[] = [];
  for (const entry of commitsValue) {
    if (!isRecord(entry)) continue;
    const commit = coerceCommit({ repoFullName: fullName, ...entry });
    if (commit) commits.push(commit);
  }
  return commits;
}
