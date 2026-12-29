export type AuthProviderKind = 'github' | 'github_enterprise_server' | 'microsoft' | 'google';

export interface AuthProviderCapabilities {
  isGitHub: boolean;
  isMicrosoft: boolean;
  isGoogle: boolean;
  isEnterpriseServer: boolean;
  copilotProvider: boolean;
  issueActions: boolean;
  genericAuthRecovery: boolean;
  providerSignIn: boolean;
}

export const AUTH_PROVIDER_CAPABILITIES: Record<AuthProviderKind, AuthProviderCapabilities> = {
  github: {
    isGitHub: true,
    isMicrosoft: false,
    isGoogle: false,
    isEnterpriseServer: false,
    copilotProvider: true,
    issueActions: true,
    genericAuthRecovery: true,
    providerSignIn: false,
  },
  github_enterprise_server: {
    isGitHub: true,
    isMicrosoft: false,
    isGoogle: false,
    isEnterpriseServer: true,
    copilotProvider: false,
    issueActions: false,
    genericAuthRecovery: false,
    providerSignIn: false,
  },
  microsoft: {
    isGitHub: false,
    isMicrosoft: true,
    isGoogle: false,
    isEnterpriseServer: false,
    copilotProvider: false,
    issueActions: false,
    genericAuthRecovery: false,
    providerSignIn: true,
  },
  google: {
    isGitHub: false,
    isMicrosoft: false,
    isGoogle: true,
    isEnterpriseServer: false,
    copilotProvider: false,
    issueActions: false,
    genericAuthRecovery: false,
    providerSignIn: false,
  },
};

export const AUTH_PROVIDER_NAMES: Record<AuthProviderKind, string> = {
  github: 'GitHub',
  github_enterprise_server: 'GitHub Enterprise Server',
  microsoft: 'Microsoft',
  google: 'Google',
};

export const DOTCOM_HOST = 'github.com';

export type GithubHostEdition = 'dotcom' | 'ghec' | 'ghes';

export interface GithubHost {
  edition: GithubHostEdition;
  host: string;
}

export interface GithubAccountLike {
  kind?: string;
  host: string;
}

export function isAuthProviderKind(value: string): value is AuthProviderKind {
  return Object.prototype.hasOwnProperty.call(AUTH_PROVIDER_CAPABILITIES, value);
}

export function isGithubAccount(account: GithubAccountLike): boolean {
  const kind = (account.kind ?? 'github') as AuthProviderKind;
  return (AUTH_PROVIDER_CAPABILITIES[kind] ?? AUTH_PROVIDER_CAPABILITIES.github).isGitHub;
}

export function isDotComAccount(account: GithubAccountLike): boolean {
  return account.kind === undefined || account.kind === 'github' ? account.host === DOTCOM_HOST : false;
}

export function isGithubCloudAccount(account: GithubAccountLike): boolean {
  if (account.kind !== undefined && account.kind !== 'github') return false;
  const host = account.host.toLowerCase();
  return host === DOTCOM_HOST || host === 'ghe.com' || host.endsWith('.ghe.com');
}

export function isEnterpriseCloudAccount(account: GithubAccountLike): boolean {
  return (account.kind === undefined || account.kind === 'github') && !isDotComAccount(account);
}

export function isEnterpriseServerAccount(account: GithubAccountLike): boolean {
  return account.kind === 'github_enterprise_server';
}

export function canOwnCopilotProvider(kind: AuthProviderKind): boolean {
  return AUTH_PROVIDER_CAPABILITIES[kind].copilotProvider;
}

export function supportsIssueActions(kind: AuthProviderKind): boolean {
  return AUTH_PROVIDER_CAPABILITIES[kind].issueActions;
}

export function supportsGenericAuthRecovery(kind: AuthProviderKind): boolean {
  return AUTH_PROVIDER_CAPABILITIES[kind].genericAuthRecovery;
}

export function supportsProviderSignIn(kind: AuthProviderKind): boolean {
  return AUTH_PROVIDER_CAPABILITIES[kind].providerSignIn;
}

export function isGithubOwnedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === DOTCOM_HOST || host === 'ghe.com' || host.endsWith('.ghe.com');
}

export function normalizeGithubHost(host: string | undefined | null): string {
  const raw = (host ?? '').trim().toLowerCase();
  if (!raw) return DOTCOM_HOST;
  return raw.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

export function resolveGithubHost(input?: string | GithubHost | null): GithubHost {
  if (input && typeof input === 'object') {
    return { edition: input.edition, host: normalizeGithubHost(input.host) };
  }
  const host = normalizeGithubHost(input);
  if (host === DOTCOM_HOST || host === 'www.github.com' || host === 'api.github.com') {
    return { edition: 'dotcom', host: DOTCOM_HOST };
  }
  if (host === 'ghe.com' || host.endsWith('.ghe.com')) {
    return { edition: 'ghec', host };
  }
  return { edition: 'ghes', host };
}

export class InvalidEnterpriseUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidURLError';
  }
}

export class UnsupportedProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidProtocolError';
  }
}

export type EnterpriseUrlMode = 'cloud' | 'server';

export function validateEnterpriseUrl(input: string, mode: EnterpriseUrlMode = 'cloud'): string {
  const productName = mode === 'server' ? 'GitHub Enterprise Server' : 'GitHub Enterprise Cloud';
  const exampleUrl = mode === 'server' ? 'https://github.example.com' : 'https://example.ghe.com';
  const trimmed = input.trim();
  if (trimmed.length === 0) throw new InvalidEnterpriseUrlError('Please enter a server address');
  let candidate = trimmed;
  if (!candidate.includes('://')) candidate = `https://${candidate}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new InvalidEnterpriseUrlError(
      mode === 'server'
        ? `The ${productName} address does not appear to be a valid URL (for example, ${exampleUrl}).`
        : `The GitHub Enterprise Cloud address doesn't appear to be a valid URL. We're expecting something like https://example.ghe.com.`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new InvalidEnterpriseUrlError(
      mode === 'server'
        ? 'The GitHub Enterprise Server address must not include a username or password.'
        : `A server address shouldn't include an "@". If you entered an email address, enter your GitHub Enterprise Cloud address instead (for example, https://example.ghe.com).`,
    );
  }
  if (parsed.protocol !== 'https:') {
    throw new UnsupportedProtocolError(
      mode === 'server'
        ? 'The GitHub Enterprise Server address must use HTTPS.'
        : 'Unsupported protocol. Only HTTPS is supported when authenticating with GitHub Enterprise Cloud.',
    );
  }
  if (!parsed.hostname.includes('.') && !parsed.hostname.includes(':')) {
    throw new InvalidEnterpriseUrlError(
      `The ${productName} address must use a fully-qualified hostname (for example, ${exampleUrl}).`,
    );
  }
  return candidate;
}

const DNS_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function validateEnterpriseCloudUrl(input: string): string {
  const candidate = validateEnterpriseUrl(input, 'cloud');
  const parsed = new URL(candidate);
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname.endsWith('.ghe.com')) {
    throw new InvalidEnterpriseUrlError('Enter a GitHub Enterprise Cloud address ending in .ghe.com.');
  }
  if (parsed.port) {
    throw new InvalidEnterpriseUrlError(
      'Enter the GitHub Enterprise Cloud address without a port (for example, https://example.ghe.com).',
    );
  }
  if (hostname.includes('_')) {
    throw new InvalidEnterpriseUrlError(
      `A GitHub Enterprise Cloud address can't include "_". If you entered your username, enter your enterprise's address instead (for example, https://example.ghe.com).`,
    );
  }
  if (hostname.length > 253 || !hostname.split('.').every((label) => DNS_LABEL_PATTERN.test(label))) {
    throw new InvalidEnterpriseUrlError(
      'Enter a valid GitHub Enterprise Cloud address (for example, https://example.ghe.com). Each part between dots must start and end with a letter or number, and can contain only letters, numbers and hyphens.',
    );
  }
  return candidate;
}

export function hostFromUrl(url: string): string {
  return new URL(url).host;
}

const GITHUB_WEB_HOSTNAMES = new Set([DOTCOM_HOST, 'www.github.com', 'api.github.com']);

export function isGithubDotComUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  let parsed: URL;
  try {
    parsed = new URL(/^[\w]+:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  return GITHUB_WEB_HOSTNAMES.has(parsed.hostname.toLowerCase());
}

export function buildWebUrl(path: string, host: string = DOTCOM_HOST): string {
  const cleanHost = normalizeGithubHost(host);
  return `https://${cleanHost}${path.startsWith('/') ? '' : '/'}${path}`;
}

export const GITHUB_API_ACCEPT = 'application/vnd.github+json';
export const GITHUB_API_VERSION = '2022-11-28';
export const GITHUB_SIGN_IN_REQUIRED_MESSAGE = 'Sign in to GitHub to continue';

export function githubApiBaseUrl(host: string = DOTCOM_HOST): string {
  const resolved = resolveGithubHost(host);
  if (resolved.edition === 'dotcom') return 'https://api.github.com';
  if (resolved.edition === 'ghec') return `https://api.${resolved.host}`;
  return `https://${resolved.host}/api/v3`;
}

export function buildApiUrl(path: string, host: string = DOTCOM_HOST): string {
  const suffix = path ? (path.startsWith('/') ? path : `/${path}`) : '';
  return `${githubApiBaseUrl(host)}${suffix}`;
}

export type GithubQueryValue = string | number | boolean | null | undefined;

export type GithubQuery = Record<string, GithubQueryValue | GithubQueryValue[]>;

export function buildGithubApiUrl(path: string, query?: GithubQuery, host: string = DOTCOM_HOST): string {
  const base = /^https?:\/\//i.test(path) ? path : buildApiUrl(path, host);
  if (!query) return base;
  const url = new URL(base);
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) url.searchParams.append(key, String(item));
      }
      continue;
    }
    if (value === undefined || value === null) continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

export type GithubErrorCode =
  | 'github_unauthorized'
  | 'github_forbidden'
  | 'github_not_found'
  | 'github_rate_limited'
  | 'github_validation_failed'
  | 'github_error';

export interface GithubApiErrorInit {
  status?: number;
  data?: unknown;
  headers?: Record<string, string>;
  retryAfterSeconds?: number;
  resetAt?: string;
}

export class GithubApiError extends Error {
  readonly code: GithubErrorCode;
  readonly status: number;
  readonly data: unknown;
  readonly headers: Record<string, string>;
  readonly retryAfterSeconds?: number;
  readonly resetAt?: string;

  constructor(code: GithubErrorCode, message: string, init: GithubApiErrorInit = {}) {
    super(message);
    this.name = 'GithubApiError';
    this.code = code;
    this.status = init.status ?? 0;
    this.data = init.data ?? null;
    this.headers = init.headers ?? {};
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.resetAt = init.resetAt;
  }
}

export function buildGraphqlUrl(host: string = DOTCOM_HOST): string {
  const resolved = resolveGithubHost(host);
  if (resolved.edition === 'dotcom') return 'https://api.github.com/graphql';
  if (resolved.edition === 'ghec') return `https://api.${resolved.host}/graphql`;
  return `https://${resolved.host}/api/graphql`;
}

export function buildCloneUrl(owner: string, repo: string, host: string = DOTCOM_HOST): string {
  return `https://${normalizeGithubHost(host)}/${owner}/${repo}.git`;
}

export function buildAvatarUrl(login: string, host: string = DOTCOM_HOST, size = 32): string {
  return `https://${normalizeGithubHost(host)}/${login}.png?size=${size}`;
}

export function buildRepoWebUrl(
  owner: string,
  repo: string,
  host: string = DOTCOM_HOST,
  suffix = '',
): string {
  const base = buildWebUrl(`/${owner}/${repo}`, host);
  if (!suffix) return base;
  return `${base}${suffix.startsWith('/') ? suffix : `/${suffix}`}`;
}

export interface ParsedOwnerRepo {
  owner: string;
  repo: string;
  fullName: string;
  host?: string;
}

const OWNER_REPO_SEGMENT = /^[A-Za-z0-9._-]+$/;

export function parseOwnerRepo(input: string | null | undefined): ParsedOwnerRepo | null {
  if (!input) return null;
  let raw = input.trim();
  if (!raw) return null;
  const sshMatch = raw.match(/^[\w.-]+@([\w.-]+):(.+)$/);
  if (sshMatch) {
    const segments = sshMatch[2].split('/').filter(Boolean);
    if (segments.length < 2) return null;
    return finalizeParsedOwnerRepo(segments[0], segments[1], sshMatch[1].toLowerCase());
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return null;
    }
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;
    return finalizeParsedOwnerRepo(segments[0], segments[1], url.hostname.toLowerCase());
  }
  raw = raw.replace(/^\/+/, '').replace(/\/+$/, '');
  const segments = raw.split('/').filter(Boolean);
  if (segments.length < 2) return null;
  return finalizeParsedOwnerRepo(segments[0], segments[1]);
}

function finalizeParsedOwnerRepo(owner: string, repo: string, host?: string): ParsedOwnerRepo | null {
  const cleanOwner = owner.trim();
  const cleanRepo = repo.trim().replace(/\.git$/i, '');
  if (!cleanOwner || !cleanRepo) return null;
  if (!OWNER_REPO_SEGMENT.test(cleanOwner) || !OWNER_REPO_SEGMENT.test(cleanRepo)) return null;
  const result: ParsedOwnerRepo = { owner: cleanOwner, repo: cleanRepo, fullName: `${cleanOwner}/${cleanRepo}` };
  if (host) result.host = host;
  return result;
}

export interface RepositoryRef {
  owner: string;
  repo: string;
}

export function parseRepositoryRef(value: string): RepositoryRef {
  const parsed = parseOwnerRepo(value);
  if (!parsed) throw new Error(`Invalid repository reference: ${value}`);
  return { owner: parsed.owner, repo: parsed.repo };
}

export function canonicalRepositoryKey(host: string | undefined, fullName: string): string {
  return `${normalizeGithubHost(host || DOTCOM_HOST)}:${fullName.toLowerCase()}`;
}

const PRIVATE_USER_IMAGE_HOST = 'private-user-images.githubusercontent.com';
const ATTACHMENT_UUID_PATTERN =
  /(?:^|-)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=\.[^/]*$|$)/i;

export function normalizeUserAttachmentUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== PRIVATE_USER_IMAGE_HOST) return url;
    const fileName = parsed.pathname.split('/').pop() ?? '';
    const match = fileName.match(ATTACHMENT_UUID_PATTERN);
    return match ? `https://github.com/user-attachments/assets/${match[1].toLowerCase()}` : url;
  } catch {
    return url;
  }
}

export interface GithubActor {
  login: string;
  avatarUrl?: string;
  name?: string;
  url?: string;
}

export interface RepositoryOwner {
  login: string;
  type: 'User' | 'Organization' | string;
  avatarUrl?: string;
  url?: string;
}

export type RepositoryVisibility = 'public' | 'private' | 'internal';

export interface Repository {
  id: string;
  host: string;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  visibility: RepositoryVisibility;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  cloneUrl: string;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  watching?: number;
  openIssuesCount: number;
  createdAt: string;
  updatedAt: string;
  pushedAt?: string;
  archived?: boolean;
  fork?: boolean;
  license?: { name: string; spdxId?: string | null } | null;
}

export interface GithubUser {
  id: string;
  host: string;
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
  type: 'User' | 'Bot' | 'Organization' | string;
  email?: string | null;
  company?: string | null;
  location?: string | null;
  bio?: string | null;
  followers?: number;
  following?: number;
  publicRepos?: number;
}

export interface IssueLabel {
  name: string;
  color?: string;
  description?: string | null;
}

export interface Issue {
  id: string;
  number: number;
  host?: string;
  repoFullName: string;
  title: string;
  body: string;
  state: 'open' | 'closed';
  stateReason?: 'completed' | 'not_planned' | 'reopened' | null;
  author: GithubActor;
  assignees: GithubActor[];
  labels: IssueLabel[];
  comments: number;
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  locked?: boolean;
  isPullRequest?: boolean;
}

export interface PullRequestChecksSummary {
  total: number;
  passing: number;
  failing: number;
  pending: number;
}

export interface PullRequest {
  id: string;
  number: number;
  host?: string;
  repoFullName: string;
  title: string;
  body: string;
  state: 'open' | 'closed' | 'merged';
  draft: boolean;
  merged: boolean;
  mergedAt?: string | null;
  closedAt?: string | null;
  author: GithubActor;
  reviewers?: GithubActor[];
  labels?: IssueLabel[];
  headRef: string;
  headSha?: string;
  baseRef: string;
  baseSha?: string;
  mergeable?: boolean | null;
  reviewDecision?: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  commits: number;
  comments: number;
  checks?: PullRequestChecksSummary;
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommitAuthor {
  name: string;
  email?: string;
  login?: string;
  avatarUrl?: string;
}

export interface Commit {
  sha: string;
  host?: string;
  repoFullName: string;
  message: string;
  author: CommitAuthor;
  committer?: CommitAuthor;
  committedAt: string;
  authoredAt?: string;
  htmlUrl: string;
  parents: string[];
  additions?: number;
  deletions?: number;
  filesChanged?: number;
}

export interface RepositoryFile {
  path: string;
  name: string;
  kind: 'file' | 'directory';
  size: number;
  sha?: string;
  content: string;
  encoding: 'utf-8' | 'base64';
  mediaType?: string;
  truncated?: boolean;
  language?: string;
}

export interface RepositorySearchResult {
  repository: Repository;
  score: number;
  matchedFields: Array<'name' | 'owner' | 'description' | 'topic' | 'language'>;
}

export function repositoryDisplayName(summaries: ReadonlyMap<string, string>, repositoryId: string, fallback = ''): string {
  return summaries.get(repositoryId) ?? fallback ?? '';
}

export function repositoryFullNameFromRecord(record: { id?: string; fullName?: string; full_name?: string }): string {
  return record.fullName ?? record.full_name ?? record.id ?? '';
}
