export const GITHUB_CLOUD_HOST = 'github.com';
export const GITHUB_CLOUD_API_HOST = 'api.github.com';
export const GITHUB_ENTERPRISE_CLOUD_DOMAIN = 'ghe.com';
export const GITHUB_ENTERPRISE_SERVER_API_PREFIX = '/api/v3';
export const GITHUB_GRAPHQL_PATH = '/graphql';

export type GithubHostKind = 'github' | 'github_enterprise_server' | 'microsoft' | 'google';

export const GITHUB_HOST_KINDS: readonly GithubHostKind[] = [
  'github',
  'github_enterprise_server',
  'microsoft',
  'google',
];

export const GITHUB_PROVIDER_NAMES: Record<GithubHostKind, string> = {
  github: 'GitHub',
  github_enterprise_server: 'GitHub Enterprise Server',
  microsoft: 'Microsoft',
  google: 'Google',
};

export interface GithubProviderCapabilities {
  isGitHub: boolean;
  isMicrosoft: boolean;
  isGoogle: boolean;
  isEnterpriseServer: boolean;
  copilotProvider: boolean;
  issueActions: boolean;
  genericAuthRecovery: boolean;
  providerSignIn: boolean;
}

export const GITHUB_PROVIDER_CAPABILITIES: Record<GithubHostKind, GithubProviderCapabilities> = {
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

export interface GithubHost {
  kind: GithubHostKind;
  host: string;
  displayName?: string;
  isDefault?: boolean;
}

export const DEFAULT_GITHUB_HOST: GithubHost = {
  kind: 'github',
  host: GITHUB_CLOUD_HOST,
};

export function isGithubHostKind(value: unknown): value is GithubHostKind {
  return typeof value === 'string' && (GITHUB_HOST_KINDS as readonly string[]).includes(value);
}

export function getGithubProviderName(kind: GithubHostKind): string {
  return GITHUB_PROVIDER_NAMES[kind];
}

export function getGithubProviderCapabilities(kind: GithubHostKind): GithubProviderCapabilities {
  return GITHUB_PROVIDER_CAPABILITIES[kind] ?? GITHUB_PROVIDER_CAPABILITIES.github;
}

export function canOwnCopilotProvider(kind: GithubHostKind): boolean {
  return getGithubProviderCapabilities(kind).copilotProvider;
}

export function supportsIssueActions(host: GithubHost): boolean {
  return getGithubProviderCapabilities(host.kind).issueActions;
}

export function supportsGenericAuthRecovery(host: GithubHost): boolean {
  return getGithubProviderCapabilities(host.kind).genericAuthRecovery;
}

export function supportsProviderSignIn(kind: GithubHostKind): boolean {
  return getGithubProviderCapabilities(kind).providerSignIn;
}

export function isGithubAccountKind(kind: GithubHostKind): boolean {
  return getGithubProviderCapabilities(kind).isGitHub;
}

export function isMicrosoftHost(kind: GithubHostKind): boolean {
  return getGithubProviderCapabilities(kind).isMicrosoft;
}

export function isGoogleHost(kind: GithubHostKind): boolean {
  return getGithubProviderCapabilities(kind).isGoogle;
}

export function normalizeGithubHost(value?: string | null): string {
  if (!value) return GITHUB_CLOUD_HOST;
  let host = value.trim().toLowerCase();
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  host = host.split('/')[0] ?? '';
  host = host.replace(/^[^@]*@/, '');
  if (host === 'www.github.com' || host === GITHUB_CLOUD_API_HOST) return GITHUB_CLOUD_HOST;
  return host.length > 0 ? host : GITHUB_CLOUD_HOST;
}

export function extractHostFromUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return undefined;
  }
}

export function isGitHubDotComHost(host: GithubHost): boolean {
  return host.kind === 'github' && normalizeGithubHost(host.host) === GITHUB_CLOUD_HOST;
}

export function isGithubCloudHost(host: GithubHost): boolean {
  const value = normalizeGithubHost(host.host);
  return (
    host.kind === 'github' &&
    (value === GITHUB_CLOUD_HOST ||
      value === GITHUB_ENTERPRISE_CLOUD_DOMAIN ||
      value.endsWith(`.${GITHUB_ENTERPRISE_CLOUD_DOMAIN}`))
  );
}

export function isEnterpriseCloudHost(host: GithubHost): boolean {
  return host.kind === 'github' && !isGitHubDotComHost(host);
}

export function isEnterpriseServerHost(host: GithubHost): boolean {
  return host.kind === 'github_enterprise_server';
}

export function resolveHostForAccount(accountHost?: string | null): string {
  const normalized = accountHost?.trim().toLowerCase();
  return normalized && normalized.length > 0 ? normalized : GITHUB_CLOUD_HOST;
}

export function resolveResourceHost(
  resource: { githubHost?: string | null; htmlUrl?: string | null },
  fallbackHost?: string | null,
): string | null {
  const host = resource.githubHost ?? extractHostFromUrl(resource.htmlUrl) ?? fallbackHost;
  const normalized = host?.trim().toLowerCase();
  return normalized && normalized.length > 0 ? normalized : null;
}

export function buildRepositoryIdentityKey(host: string, owner: string, repo: string): string {
  return `${normalizeGithubHost(host)}:${owner}/${repo}`.toLowerCase();
}

export function buildCloneUrl(owner: string, repo: string, host: string = GITHUB_CLOUD_HOST): string {
  return `https://${normalizeGithubHost(host)}/${owner}/${repo}.git`;
}

export function buildAvatarUrl(login: string, host: string = GITHUB_CLOUD_HOST, size = 32): string {
  return `https://${normalizeGithubHost(host)}/${login}.png?size=${size}`;
}

export function buildRawFileUrl(
  owner: string,
  repo: string,
  ref: string,
  filePath: string,
  host: string = GITHUB_CLOUD_HOST,
): string {
  const normalizedHost = normalizeGithubHost(host);
  const normalizedPath = filePath.replace(/^\/+/, '');
  const rawHost = normalizedHost === GITHUB_CLOUD_HOST ? 'raw.githubusercontent.com' : `raw.${normalizedHost}`;
  return `https://${rawHost}/${owner}/${repo}/${ref}/${normalizedPath}`;
}

export type GithubWebResource =
  | 'root'
  | 'repository'
  | 'issues'
  | 'issue'
  | 'pulls'
  | 'pull'
  | 'commits'
  | 'commit'
  | 'blob'
  | 'tree'
  | 'branches'
  | 'branch'
  | 'checks'
  | 'security'
  | 'pulse';

export type GithubQueryValue = string | number | boolean | undefined;

export interface GithubWebUrlParams {
  host?: string;
  path?: string;
  owner?: string;
  repo?: string;
  resource?: GithubWebResource;
  number?: number;
  ref?: string;
  filePath?: string;
  query?: Record<string, GithubQueryValue>;
}

function appendQuery(url: string, query?: Record<string, GithubQueryValue>): string {
  if (!query) return url;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const serialized = search.toString();
  return serialized.length > 0 ? `${url}?${serialized}` : url;
}

function requireOwnerRepo(params: { owner?: string; repo?: string }): { owner: string; repo: string } {
  if (!params.owner || !params.repo) {
    throw new RangeError('owner and repo are required to build a GitHub repository URL');
  }
  return { owner: params.owner, repo: params.repo };
}

function resolveWebPath(params: GithubWebUrlParams): string {
  if (params.path !== undefined) {
    return params.path.startsWith('/') ? params.path : `/${params.path}`;
  }
  const resource = params.resource ?? 'repository';
  if (resource === 'root') return '';
  const { owner, repo } = requireOwnerRepo(params);
  const base = [owner, repo];
  const withNumber = (segments: string[], number: number | undefined, label: string): string[] => {
    if (number === undefined) throw new RangeError(`number is required for GitHub ${label} URLs`);
    return [...segments, String(number)];
  };
  switch (resource) {
    case 'repository':
      return `/${base.join('/')}`;
    case 'issues':
      return `/${[...base, 'issues'].join('/')}`;
    case 'issue':
      return `/${withNumber([...base, 'issues'], params.number, 'issue').join('/')}`;
    case 'pulls':
      return `/${[...base, 'pulls'].join('/')}`;
    case 'pull':
      return `/${withNumber([...base, 'pull'], params.number, 'pull request').join('/')}`;
    case 'commits':
      return `/${[...base, 'commits'].join('/')}`;
    case 'commit':
      return `/${[...base, 'commit', params.ref ?? 'HEAD'].join('/')}`;
    case 'blob':
      return `/${[...base, 'blob', params.ref ?? 'main', (params.filePath ?? '').replace(/^\/+/, '')].join('/')}`;
    case 'tree': {
      const segments = [...base, 'tree', params.ref ?? 'main'];
      const filePath = (params.filePath ?? '').replace(/^\/+/, '');
      if (filePath.length > 0) segments.push(filePath);
      return `/${segments.join('/')}`;
    }
    case 'branches':
      return `/${[...base, 'branches'].join('/')}`;
    case 'branch':
      return `/${[...base, 'tree', params.ref ?? 'main'].join('/')}`;
    case 'checks':
      return `/${[...base, 'checks'].join('/')}`;
    case 'security':
      return `/${[...base, 'security'].join('/')}`;
    case 'pulse':
      return `/${[...base, 'pulse'].join('/')}`;
    default:
      return `/${base.join('/')}`;
  }
}

export function buildWebUrl(params: GithubWebUrlParams): string {
  const host = normalizeGithubHost(params.host);
  return appendQuery(`https://${host}${resolveWebPath(params)}`, params.query);
}

export type GithubApiResource =
  | 'root'
  | 'repository'
  | 'issues'
  | 'issue'
  | 'pulls'
  | 'pull'
  | 'pullFiles'
  | 'pullCommits'
  | 'commits'
  | 'commit'
  | 'contents'
  | 'branches'
  | 'checkRuns'
  | 'searchRepositories'
  | 'searchIssues'
  | 'user'
  | 'orgRepos'
  | 'gists';

export interface GithubApiUrlParams {
  host?: string;
  kind?: GithubHostKind;
  path?: string;
  owner?: string;
  repo?: string;
  resource?: GithubApiResource;
  number?: number;
  ref?: string;
  filePath?: string;
  login?: string;
  query?: Record<string, GithubQueryValue>;
}

export function resolveGithubApiBase(host?: string | null, kind: GithubHostKind = 'github'): string {
  if (kind !== 'github' && kind !== 'github_enterprise_server') {
    return `https://${GITHUB_CLOUD_API_HOST}`;
  }
  const normalized = normalizeGithubHost(host);
  if (kind === 'github_enterprise_server') {
    return `https://${normalized}${GITHUB_ENTERPRISE_SERVER_API_PREFIX}`;
  }
  if (normalized === GITHUB_CLOUD_HOST) return `https://${GITHUB_CLOUD_API_HOST}`;
  if (normalized === GITHUB_ENTERPRISE_CLOUD_DOMAIN || normalized.endsWith(`.${GITHUB_ENTERPRISE_CLOUD_DOMAIN}`)) {
    return `https://api.${normalized}`;
  }
  return `https://${normalized}${GITHUB_ENTERPRISE_SERVER_API_PREFIX}`;
}

export function resolveGithubApiBaseForHost(host: GithubHost): string {
  const normalized = normalizeGithubHost(host.host);
  if (host.kind === 'github' && normalized === GITHUB_CLOUD_HOST) {
    return `https://${GITHUB_CLOUD_API_HOST}`;
  }
  if (
    host.kind === 'github' &&
    (normalized === GITHUB_ENTERPRISE_CLOUD_DOMAIN || normalized.endsWith(`.${GITHUB_ENTERPRISE_CLOUD_DOMAIN}`))
  ) {
    return `https://api.${normalized}`;
  }
  if (host.kind === 'github_enterprise_server') {
    return `https://${normalized}${GITHUB_ENTERPRISE_SERVER_API_PREFIX}`;
  }
  return `https://${GITHUB_CLOUD_API_HOST}`;
}

export function resolveGithubGraphqlUrl(host?: string | null, kind: GithubHostKind = 'github'): string {
  const normalized = normalizeGithubHost(host);
  if (kind === 'github_enterprise_server') {
    return `https://${normalized}/api${GITHUB_GRAPHQL_PATH}`;
  }
  if (
    normalized !== GITHUB_CLOUD_HOST &&
    (normalized === GITHUB_ENTERPRISE_CLOUD_DOMAIN || normalized.endsWith(`.${GITHUB_ENTERPRISE_CLOUD_DOMAIN}`))
  ) {
    return `https://api.${normalized}${GITHUB_GRAPHQL_PATH}`;
  }
  return `https://${GITHUB_CLOUD_API_HOST}${GITHUB_GRAPHQL_PATH}`;
}

export function resolveGithubApiPath(params: GithubApiUrlParams): string {
  if (params.path !== undefined) {
    return params.path.startsWith('/') ? params.path : `/${params.path}`;
  }
  const resource = params.resource ?? 'repository';
  if (resource === 'root') return '';
  if (resource === 'searchRepositories') return '/search/repositories';
  if (resource === 'searchIssues') return '/search/issues';
  if (resource === 'gists') return '/gists';
  if (resource === 'user') {
    if (!params.login) throw new RangeError('login is required for GitHub user API URLs');
    return `/users/${params.login}`;
  }
  if (resource === 'orgRepos') {
    if (!params.login) throw new RangeError('login is required for GitHub organization API URLs');
    return `/orgs/${params.login}/repos`;
  }
  const { owner, repo } = requireOwnerRepo(params);
  const base = `/repos/${owner}/${repo}`;
  switch (resource) {
    case 'repository':
      return base;
    case 'issues':
      return `${base}/issues`;
    case 'issue':
      if (params.number === undefined) throw new RangeError('number is required for GitHub issue API URLs');
      return `${base}/issues/${params.number}`;
    case 'pulls':
      return `${base}/pulls`;
    case 'pull':
      if (params.number === undefined) throw new RangeError('number is required for GitHub pull request API URLs');
      return `${base}/pulls/${params.number}`;
    case 'pullFiles':
      if (params.number === undefined) throw new RangeError('number is required for GitHub pull file API URLs');
      return `${base}/pulls/${params.number}/files`;
    case 'pullCommits':
      if (params.number === undefined) throw new RangeError('number is required for GitHub pull commit API URLs');
      return `${base}/pulls/${params.number}/commits`;
    case 'commits':
      return `${base}/commits`;
    case 'commit':
      return `${base}/commits/${params.ref ?? 'HEAD'}`;
    case 'contents':
      return `${base}/contents${params.filePath ? `/${params.filePath.replace(/^\/+/, '')}` : ''}`;
    case 'branches':
      return `${base}/branches`;
    case 'checkRuns':
      return `${base}/commits/${params.ref ?? 'HEAD'}/check-runs`;
    default:
      return base;
  }
}

export function buildApiUrl(params: GithubApiUrlParams): string {
  const base = resolveGithubApiBase(params.host, params.kind);
  const path = resolveGithubApiPath(params);
  return appendQuery(`${base}${path}`, params.query);
}

export function buildGraphqlUrl(params: { host?: string; kind?: GithubHostKind } = {}): string {
  return resolveGithubGraphqlUrl(params.host, params.kind ?? 'github');
}

export function repoApiPath(owner: string, repo: string): string {
  return `/repos/${owner}/${repo}`;
}

export function issueApiPath(owner: string, repo: string, number?: number): string {
  return `${repoApiPath(owner, repo)}/issues${number === undefined ? '' : `/${number}`}`;
}

export function pullApiPath(owner: string, repo: string, number?: number): string {
  return `${repoApiPath(owner, repo)}/pulls${number === undefined ? '' : `/${number}`}`;
}

export function repositoryWebPath(owner: string, repo: string): string {
  return `/${owner}/${repo}`;
}

export function issueWebPath(owner: string, repo: string, number: number): string {
  return `/${owner}/${repo}/issues/${number}`;
}

export function pullWebPath(owner: string, repo: string, number: number): string {
  return `/${owner}/${repo}/pull/${number}`;
}

export const GITHUB_COM_ADDRESSES: ReadonlySet<string> = new Set([
  'github.com',
  'www.github.com',
  'api.github.com',
]);

export class InvalidGithubUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGitHubUrlError';
  }
}

export class InvalidGithubProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGitHubProtocolError';
  }
}

export type EnterpriseHostMode = 'cloud' | 'server';

export function normalizeEnterpriseHostUrl(input: string, mode: EnterpriseHostMode = 'cloud'): string {
  const label = mode === 'server' ? 'GitHub Enterprise Server' : 'GitHub Enterprise Cloud';
  const example = mode === 'server' ? 'https://github.example.com' : 'https://example.ghe.com';
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    throw new InvalidGithubUrlError('Please enter a server address');
  }
  const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new InvalidGithubUrlError(
      mode === 'server'
        ? `The ${label} address does not appear to be a valid URL (for example, ${example}).`
        : `The GitHub Enterprise Cloud address doesn't appear to be a valid URL. We're expecting something like https://example.ghe.com.`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new InvalidGithubUrlError(
      mode === 'server'
        ? 'The GitHub Enterprise Server address must not include a username or password.'
        : 'A server address shouldn\'t include an "@". If you entered an email address, enter your GitHub Enterprise Cloud address instead (for example, https://example.ghe.com).',
    );
  }
  if (parsed.protocol !== 'https:') {
    throw new InvalidGithubProtocolError(
      mode === 'server'
        ? 'The GitHub Enterprise Server address must use HTTPS.'
        : 'Unsupported protocol. Only HTTPS is supported when authenticating with GitHub Enterprise Cloud.',
    );
  }
  if (!parsed.hostname.includes('.') && !parsed.hostname.includes(':')) {
    throw new InvalidGithubUrlError(
      `The ${label} address must use a fully-qualified hostname (for example, ${example}).`,
    );
  }
  return candidate;
}

const ENTERPRISE_HOST_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function validateEnterpriseCloudUrl(input: string): string {
  const normalized = normalizeEnterpriseHostUrl(input, 'cloud');
  const parsed = new URL(normalized);
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname.endsWith(`.${GITHUB_ENTERPRISE_CLOUD_DOMAIN}`)) {
    throw new InvalidGithubUrlError('Enter a GitHub Enterprise Cloud address ending in .ghe.com.');
  }
  if (parsed.port) {
    throw new InvalidGithubUrlError(
      'Enter the GitHub Enterprise Cloud address without a port (for example, https://example.ghe.com).',
    );
  }
  if (hostname.includes('_')) {
    throw new InvalidGithubUrlError(
      'A GitHub Enterprise Cloud address can\'t include "_". If you entered your username, enter your enterprise\'s address instead (for example, https://example.ghe.com).',
    );
  }
  if (hostname.length > 253 || !hostname.split('.').every((part) => ENTERPRISE_HOST_LABEL_PATTERN.test(part))) {
    throw new InvalidGithubUrlError(
      'Enter a valid GitHub Enterprise Cloud address (for example, https://example.ghe.com). Each part between dots must start and end with a letter or number, and can contain only letters, numbers and hyphens.',
    );
  }
  return normalized;
}

export function validateEnterpriseServerUrl(input: string): string {
  return normalizeEnterpriseHostUrl(input, 'server');
}

export function isGithubComAddress(input: string): boolean {
  const trimmed = input.trim();
  if (trimmed.length === 0) return false;
  let parsed: URL;
  try {
    parsed = new URL(/^[\w]+:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  return GITHUB_COM_ADDRESSES.has(parsed.hostname.toLowerCase());
}

export interface ParsedOwnerRepo {
  owner: string;
  repo: string;
  host?: string;
}

const OWNER_SEGMENT_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/;

function finalizeOwnerRepo(owner: string, repo: string, host?: string): ParsedOwnerRepo | null {
  const cleanOwner = owner.trim();
  let cleanRepo = repo.trim();
  if (cleanRepo.toLowerCase().endsWith('.git')) cleanRepo = cleanRepo.slice(0, -4);
  if (!OWNER_SEGMENT_PATTERN.test(cleanOwner) || !REPO_SEGMENT_PATTERN.test(cleanRepo)) return null;
  return host ? { owner: cleanOwner, repo: cleanRepo, host } : { owner: cleanOwner, repo: cleanRepo };
}

export function parseOwnerRepo(input: string): ParsedOwnerRepo | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  const sshMatch = /^(?:ssh:\/\/)?git@([^:/\s]+)[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(trimmed);
  if (sshMatch) {
    return finalizeOwnerRepo(sshMatch[2], sshMatch[3], sshMatch[1]);
  }

  let candidate = trimmed;
  let host: string | undefined;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      host = parsed.host.toLowerCase();
      candidate = parsed.pathname;
    } catch {
      return null;
    }
  }
  candidate = candidate.split(/[?#]/)[0] ?? '';
  const segments = candidate
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter((segment) => segment.length > 0);

  if (segments.length === 0) return null;
  if (segments.length === 1) {
    return finalizeOwnerRepo(segments[0], '', host);
  }

  const first = segments[0].toLowerCase();
  if (!host && (first === 'github.com' || first === 'www.github.com' || first.endsWith('.ghe.com') || first.includes('.'))) {
    host = segments[0].toLowerCase();
    const rest = segments.slice(1);
    if (rest.length < 2) return null;
    return finalizeOwnerRepo(rest[0], rest[1], host);
  }

  return finalizeOwnerRepo(segments[0], segments[1], host);
}

export function formatRepositoryFullName(owner: string, repo: string): string {
  return `${owner}/${repo}`;
}

export interface ParsedGithubResourceUrl {
  host: string;
  owner: string;
  repo: string;
  kind: 'issue' | 'pull';
  number: number;
}

export function parseGithubResourceUrl(url: string): ParsedGithubResourceUrl | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;
  const segments = parsed.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  if (segments.length !== 4) return null;
  const [owner, repo, resourceSegment, numberSegment] = segments;
  const kind = resourceSegment === 'issues' ? 'issue' : resourceSegment === 'pull' ? 'pull' : null;
  if (!kind) return null;
  if (!OWNER_SEGMENT_PATTERN.test(owner) || !REPO_SEGMENT_PATTERN.test(repo)) return null;
  if (!/^[1-9][0-9]*$/.test(numberSegment)) return null;
  return {
    host: parsed.host.toLowerCase(),
    owner,
    repo,
    kind,
    number: Number(numberSegment),
  };
}

export const GITHUB_CACHE_TTL_MS = 60_000;
export const GITHUB_CODE_CACHE_MAX_ENTRIES = 32;
export const GITHUB_CODE_CACHE_MAX_BYTES = 2 * 1024 * 1024;
export const GITHUB_REPOSITORY_CACHE_MAX_ENTRIES = 200;
export const GITHUB_REPOSITORY_CACHE_MAX_BYTES = 16 * 1024 * 1024;

export function buildMetadataCacheKey(host: string, owner: string, repo: string): string {
  return buildRepositoryIdentityKey(host, owner, repo);
}

export function buildCodeCacheKey(
  host: string,
  owner: string,
  repo: string,
  filePath: string,
  ref: string,
  commitSha?: string | null,
): string {
  return JSON.stringify([3, buildRepositoryIdentityKey(host, owner, repo), filePath, ref, commitSha ?? null]);
}

export function buildDirectoryCacheKey(
  host: string,
  owner: string,
  repo: string,
  directoryPath: string,
  ref: string,
  commitSha?: string | null,
): string {
  return JSON.stringify([1, buildRepositoryIdentityKey(host, owner, repo), directoryPath, ref, commitSha ?? null]);
}

export function buildBranchesCacheKey(host: string, owner: string, repo: string): string {
  return JSON.stringify(['branches', buildRepositoryIdentityKey(host, owner, repo)]);
}

export type GithubResourceKind = 'issue' | 'pull';

export interface GithubResourceSubscriptionKeyParts {
  kind: GithubResourceKind;
  host: string;
  owner: string;
  repo: string;
  number: number;
}

export function buildResourceSubscriptionKey(parts: GithubResourceSubscriptionKeyParts): string {
  return `${normalizeGithubHost(parts.host)}:${parts.owner}/${parts.repo}#${parts.kind}:${parts.number}`.toLowerCase();
}

export function buildRepositorySubscriptionKey(host: string, owner: string, repo: string): string {
  return `repository:${buildRepositoryIdentityKey(host, owner, repo)}`;
}

export interface GithubResourceSubscription {
  kind: GithubResourceKind;
  host: string;
  repository: string;
  number: number;
  updatedAt: string;
}

export type GithubResourceSubscriptionStatus = 'subscribed' | 'unsubscribed' | 'ignored';

export const GITHUB_RESOURCE_KINDS: readonly GithubResourceKind[] = ['issue', 'pull'];

export function isGithubResourceKind(value: unknown): value is GithubResourceKind {
  return value === 'issue' || value === 'pull';
}

export const GITHUB_USER_ATTACHMENTS_HOST = 'private-user-images.githubusercontent.com';
export const GITHUB_USER_ATTACHMENTS_PUBLIC_HOST = 'github.com';
export const GITHUB_USER_ATTACHMENTS_PUBLIC_PREFIX = '/user-attachments/assets/';
export const GITHUB_IMAGE_PROXY_APP_IMAGE = 'app-image';
export const GITHUB_AVATAR_PATH_PATTERN = /^(?:\/api\/v3\/enterprise)?\/avatars\/u\/\d+\/?$/;
export const GITHUB_RAW_AVATAR_PATH_PATTERN = /^\/u\/\d+\/?$/;
export const GITHUB_USER_FILES_PATH_PATTERN =
  /^\/user\/\d+\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const GITHUB_USER_ATTACHMENT_ASSET_PATTERN =
  /(?:^|-)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=\.[^/]*$|$)/i;

const GITHUB_IMAGE_PROXY_CLOUD_BUCKETS: ReadonlySet<string> = new Set(['github-cloud.s3.amazonaws.com']);

function toHostSet(trustedHosts: ReadonlySet<string> | readonly string[]): ReadonlySet<string> {
  return trustedHosts instanceof Set ? trustedHosts : new Set(trustedHosts as readonly string[]);
}

export function isGithubAvatarPath(hostname: string, pathname: string): boolean {
  const normalizedHost = hostname.toLowerCase();
  const hasAvatarPrefix = normalizedHost.startsWith('avatars.');
  const candidate = normalizedHost.replace(/^avatars\./, '');
  if (candidate === GITHUB_CLOUD_HOST || candidate.endsWith(`.${GITHUB_ENTERPRISE_CLOUD_DOMAIN}`)) return false;
  const pattern = hasAvatarPrefix ? GITHUB_RAW_AVATAR_PATH_PATTERN : GITHUB_AVATAR_PATH_PATTERN;
  return pattern.test(pathname);
}

export function isGithubUserFilesPath(pathname: string): boolean {
  return GITHUB_USER_FILES_PATH_PATTERN.test(pathname);
}

export function isGithubAttachmentStorageHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized.startsWith('media.') || normalized.startsWith('storage.');
}

export function normalizeGithubImageUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return url;
    if (parsed.hostname.toLowerCase() !== GITHUB_USER_ATTACHMENTS_HOST) return url;
    const fileName = parsed.pathname.split('/').pop() ?? '';
    const match = GITHUB_USER_ATTACHMENT_ASSET_PATTERN.exec(fileName);
    if (!match) return url;
    return `https://${GITHUB_USER_ATTACHMENTS_PUBLIC_HOST}${GITHUB_USER_ATTACHMENTS_PUBLIC_PREFIX}${match[1].toLowerCase()}`;
  } catch {
    return url;
  }
}

export function isProxyableGithubImageUrl(url: string, trustedHosts: ReadonlySet<string> | readonly string[]): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const hostname = parsed.hostname.toLowerCase();
  const hosts = toHostSet(trustedHosts);
  if (hostname.endsWith('.githubusercontent.com') || GITHUB_IMAGE_PROXY_CLOUD_BUCKETS.has(hostname)) return true;
  const host = parsed.host.toLowerCase();
  if (isGithubAttachmentStorageHost(hostname)) {
    const assetPath = parsed.pathname.startsWith('/storage/')
      ? parsed.pathname.slice('/storage/'.length)
      : parsed.pathname;
    const matchingHost = [...hosts].find((candidate) => host === candidate || host.endsWith(`.${candidate}`));
    if (matchingHost && GITHUB_USER_FILES_PATH_PATTERN.test(assetPath)) return true;
  }
  if (hosts.has(host) && parsed.pathname.startsWith('/user-attachments/')) return true;
  const avatarAccountHost = host.replace(/^avatars\./, '');
  return hosts.has(avatarAccountHost) && isGithubAvatarPath(hostname, parsed.pathname);
}

export interface ConnectedRepositoryInput {
  id: string;
  githubOwner?: string | null;
  githubRepo?: string | null;
  githubAccountId?: string | null;
  githubHost?: string | null;
  source?: string;
  projectPath?: string;
  repoConfigTrustAllFutureChanges?: boolean;
  repoConfigTrustByHost?: string[];
}

export interface ConnectedRepositoryIndex {
  repos: string[];
  repoSet: Set<string>;
  repoToProjectId: Map<string, string>;
}

export function indexConnectedRepositories(repositories: Iterable<ConnectedRepositoryInput>): ConnectedRepositoryIndex {
  const repos: string[] = [];
  const repoSet = new Set<string>();
  const repoToProjectId = new Map<string, string>();
  for (const repository of repositories) {
    if (!repository.githubOwner || !repository.githubRepo) continue;
    const fullName = `${repository.githubOwner}/${repository.githubRepo}`;
    repos.push(fullName);
    repoSet.add(fullName);
    repoToProjectId.set(fullName, repository.id);
  }
  return { repos, repoSet, repoToProjectId };
}

export type GithubUserType = 'User' | 'Organization' | 'Bot';

export interface GithubUser {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
  type: GithubUserType;
  host: string;
  bio?: string | null;
  company?: string | null;
  location?: string | null;
  followers?: number;
  publicRepos?: number;
}

export interface GithubAuthor {
  login: string;
  name?: string | null;
  avatarUrl: string;
  htmlUrl: string;
  type?: GithubUserType;
}

export type GithubVisibility = 'public' | 'private' | 'internal';

export interface GithubRepository {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  private: boolean;
  visibility: GithubVisibility;
  fork: boolean;
  archived: boolean;
  defaultBranch: string;
  language: string | null;
  stars: number;
  forks: number;
  openIssuesCount: number;
  topics: string[];
  host: string;
  htmlUrl: string;
  apiUrl: string;
  cloneUrl: string;
  viewerHasStarred?: boolean;
  createdAt?: string;
  updatedAt: string;
}

export interface GithubLabel {
  name: string;
  color?: string;
  description?: string;
}

export type GithubIssueState = 'open' | 'closed';

export interface GithubIssue {
  id: string;
  number: number;
  repository: string;
  host: string;
  title: string;
  body: string | null;
  state: GithubIssueState;
  stateReason: string | null;
  author: GithubAuthor;
  labels: GithubLabel[];
  assignees: GithubAuthor[];
  commentCount: number;
  htmlUrl: string;
  apiUrl: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface GithubIssueComment {
  id: string;
  body: string;
  author: GithubAuthor;
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
}

export type GithubPullState = 'open' | 'closed' | 'merged';

export interface GithubCheckRun {
  id: string;
  name: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: 'success' | 'failure' | 'neutral' | 'cancelled' | 'skipped' | 'timed_out' | 'action_required' | null;
  htmlUrl?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface GithubPullRequest {
  id: string;
  number: number;
  repository: string;
  host: string;
  title: string;
  body: string | null;
  state: GithubPullState;
  draft: boolean;
  merged: boolean;
  mergeable: boolean | null;
  author: GithubAuthor;
  headRef: string;
  baseRef: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  commitCount: number;
  labels: GithubLabel[];
  reviewers: string[];
  checks: GithubCheckRun[];
  htmlUrl: string;
  apiUrl: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  mergedAt: string | null;
}

export interface GithubPullFile {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed';
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
}

export interface GithubBranch {
  name: string;
  commitSha: string;
  protected: boolean;
  htmlUrl: string;
}

export interface GithubCommitAuthor {
  name: string;
  login?: string | null;
  avatarUrl?: string | null;
  date: string;
}

export interface GithubCommit {
  sha: string;
  message: string;
  author: GithubCommitAuthor;
  committer?: GithubCommitAuthor;
  repository: string;
  host: string;
  parents: string[];
  verified: boolean;
  htmlUrl: string;
  apiUrl: string;
}

export interface GithubFileContent {
  name: string;
  path: string;
  sha: string;
  size: number;
  type: 'file' | 'dir';
  content: string;
  encoding: 'base64';
  htmlUrl: string;
  downloadUrl: string | null;
}

export interface GithubSearchResult<T> {
  totalCount: number;
  incompleteResults: boolean;
  items: T[];
}

export interface GithubIssueFilter {
  state?: GithubIssueState | 'all';
  labels?: string[];
  author?: string;
  assignee?: string;
  search?: string;
}

export interface GithubPullFilter {
  state?: GithubPullState | 'all';
  author?: string;
  head?: string;
  base?: string;
  search?: string;
}

export const GITHUB_ISSUE_STATE_LABELS: Record<GithubIssueState, string> = {
  open: 'Open',
  closed: 'Closed',
};

export const GITHUB_PULL_STATE_LABELS: Record<GithubPullState, string> = {
  open: 'Open',
  closed: 'Closed',
  merged: 'Merged',
};

export function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function decodeBase64Utf8(encoded: string): string {
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
