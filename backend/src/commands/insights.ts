import type { DatabaseSync } from 'node:sqlite';
import { listRecords } from '../db';
import {
  GITHUB_SIGN_IN_REQUIRED_MESSAGE,
  GithubApiError,
  getActiveAccount,
  getActiveAccountToken,
  getGithubClient,
  parseOwnerRepo,
  type GithubClient,
} from '../github';
import { CommandError, type CommandRegistry } from '../registry';

const SESSION_COLLECTION = 'sessions';
const WORKSPACE_COLLECTION = 'workspaces';

const DEFAULT_ACTIVITY_LIMIT = 30;
const MAX_ACTIVITY_LIMIT = 100;
const DEFAULT_SECURITY_REPO_LIMIT = 10;
const MAX_SECURITY_REPO_LIMIT = 25;
const SECURITY_PER_PAGE = 100;
const SECURITY_CONCURRENCY = 4;
const COMMIT_PAGES = 3;

export type InsightActivityKind = 'commit' | 'issue' | 'pull_request' | 'session' | 'release' | 'workspace' | 'other';

export interface ActivityFeedItem {
  id: string;
  kind: InsightActivityKind;
  title: string;
  detail: string;
  timestamp: number;
  actor?: string;
  repo?: string;
  url?: string;
  source: 'github' | 'local';
}

export interface ActivityFeedResult {
  items: ActivityFeedItem[];
  signedIn: boolean;
  reason?: string;
  truncated: boolean;
  limit: number;
  repo?: string;
}

export type InsightSecuritySource = 'dependabot' | 'code-scanning' | 'secret-scanning';

export type InsightSecuritySeverity = 'critical' | 'high' | 'medium' | 'low' | 'error' | 'warning' | 'note';

export type InsightSecuritySourceStatus =
  | 'ok'
  | 'partial'
  | 'forbidden'
  | 'not_found'
  | 'rate_limited'
  | 'unauthorized'
  | 'error'
  | 'skipped';

export type InsightSecuritySeverityBand = 'critical' | 'high' | 'medium' | 'low' | 'other';

export interface InsightSecurityAlert {
  repoFullName: string;
  owner: string;
  repo: string;
  number: number;
  source: InsightSecuritySource;
  title: string;
  severity: InsightSecuritySeverity | null;
  state: string;
  toolName?: string;
  locationPath?: string;
  startLine?: number;
  packageName?: string;
  createdAt: string;
  htmlUrl?: string;
}

export interface InsightSecurityReason {
  source?: InsightSecuritySource;
  repo?: string;
  code: string;
  message: string;
}

export interface InsightSecuritySummary {
  total: number;
  open: number;
  bySource: Record<InsightSecuritySource, number>;
  bySeverity: Record<InsightSecuritySeverityBand, number>;
}

export interface SecurityAlertsResult {
  alerts: InsightSecurityAlert[];
  summary: InsightSecuritySummary;
  signedIn: boolean;
  reason?: string;
  reasons: InsightSecurityReason[];
  sources: Record<InsightSecuritySource, InsightSecuritySourceStatus>;
  repos: string[];
  truncated: boolean;
}

export interface SecurityOverviewRepository {
  fullName: string;
  owner: string;
  repo: string;
  total: number;
  open: number;
  bySource: Record<InsightSecuritySource, number>;
  bySeverity: Record<InsightSecuritySeverityBand, number>;
}

export interface SecurityOverviewResult {
  owner: string;
  signedIn: boolean;
  reason?: string;
  reasons: InsightSecurityReason[];
  sources: Record<InsightSecuritySource, InsightSecuritySourceStatus>;
  totals: InsightSecuritySummary;
  repositories: SecurityOverviewRepository[];
  repos: string[];
  truncated: boolean;
  updatedAt: string;
}

export interface RepoPulseCommitBucket {
  start: string;
  end: string;
  count: number;
}

export interface RepoPulseRepository {
  fullName: string;
  owner: string;
  repo: string;
  description: string | null;
  defaultBranch: string;
  htmlUrl: string;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  language: string | null;
  isPrivate: boolean;
  archived: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  pushedAt: string | null;
}

export interface RepoPulseContributor {
  login?: string;
  name: string;
  commits: number;
}

export interface RepoPulseIssue {
  number: number;
  title: string;
  state: 'open' | 'closed';
  author: string;
  updatedAt: string;
  createdAt: string;
  htmlUrl: string;
  repoFullName: string;
}

export interface RepoPulsePullRequest {
  number: number;
  title: string;
  state: 'open' | 'draft' | 'merged' | 'closed';
  author: string;
  updatedAt: string;
  createdAt: string;
  mergedAt?: string | null;
  htmlUrl: string;
  repoFullName: string;
}

export interface RepoPulseStats {
  commits: number;
  commitBuckets: RepoPulseCommitBucket[];
  contributors: RepoPulseContributor[];
  issuesOpened: number;
  issuesClosed: number;
  issuesOpen: number;
  pullRequestsOpened: number;
  pullRequestsMerged: number;
  pullRequestsClosed: number;
  pullRequestsOpen: number;
}

export interface RepoPulseReason {
  section: 'repository' | 'commits' | 'issues' | 'pulls';
  code: string;
  message: string;
}

export interface RepoPulseResult {
  owner: string;
  repo: string;
  period: string;
  since: string;
  until: string;
  signedIn: boolean;
  reason?: string;
  reasons: RepoPulseReason[];
  repository?: RepoPulseRepository;
  stats: RepoPulseStats;
  issues: RepoPulseIssue[];
  pullRequests: RepoPulsePullRequest[];
  partial: boolean;
  truncated: boolean;
}

export interface InsightsCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

type Params = Record<string, unknown>;
type Json = Record<string, unknown>;

const SECURITY_SOURCES: readonly InsightSecuritySource[] = ['dependabot', 'code-scanning', 'secret-scanning'];

const SECURITY_SOURCE_LABELS: Record<InsightSecuritySource, string> = {
  dependabot: 'Dependabot',
  'code-scanning': 'Code scanning',
  'secret-scanning': 'Secret scanning',
};

const SECURITY_ENDPOINTS: Record<InsightSecuritySource, string> = {
  dependabot: 'dependabot/alerts',
  'code-scanning': 'code-scanning/alerts',
  'secret-scanning': 'secret-scanning/alerts',
};

const SEVERITY_RANK: Record<InsightSecuritySeverity, number> = {
  critical: 1,
  high: 2,
  medium: 3,
  low: 4,
  error: 5,
  warning: 6,
  note: 7,
};

interface PeriodConfig {
  label: string;
  ms: number;
  bucketMs: number;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

const PERIOD_CONFIGS: Record<string, PeriodConfig> = {
  '24h': { label: '24h', ms: DAY_MS, bucketMs: HOUR_MS },
  '7d': { label: '7d', ms: 7 * DAY_MS, bucketMs: DAY_MS },
  '30d': { label: '30d', ms: 30 * DAY_MS, bucketMs: DAY_MS },
  '90d': { label: '90d', ms: 90 * DAY_MS, bucketMs: WEEK_MS },
  '6m': { label: '6m', ms: 182 * DAY_MS, bucketMs: WEEK_MS },
  '1y': { label: '1y', ms: 365 * DAY_MS, bucketMs: WEEK_MS },
};

const PERIOD_ALIASES: Record<string, string> = {
  '24h': '24h',
  day: '24h',
  '7d': '7d',
  week: '7d',
  '30d': '30d',
  month: '30d',
  '90d': '90d',
  quarter: '90d',
  '6m': '6m',
  halfyear: '6m',
  '1y': '1y',
  year: '1y',
};

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function asIso(value: unknown): string | undefined {
  const raw = asString(value);
  if (!raw) return undefined;
  const time = Date.parse(raw);
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}

function invalid(message: string): CommandError {
  return new CommandError(message, { code: 'invalid_params' });
}

function failureOf(error: unknown): { code: string; message: string; status: number } {
  if (error instanceof GithubApiError) {
    return { code: error.code, message: error.message, status: error.status };
  }
  if (error instanceof Error) {
    return { code: 'github_error', message: error.message, status: 0 };
  }
  return { code: 'github_error', message: String(error), status: 0 };
}

function isUnauthorizedFailure(failure: { code: string; status: number }): boolean {
  return failure.code === 'github_unauthorized' || failure.status === 401;
}

function resolveRepoScope(params: Params): { owner?: string; repo?: string; fullName?: string } {
  const ownerRaw = asString(params.owner) ?? asString(params.github_owner) ?? asString(params.owner_login);
  const repoRaw =
    asString(params.repo) ??
    asString(params.github_repo) ??
    asString(params.repo_name) ??
    asString(params.repository) ??
    asString(params.full_name) ??
    asString(params.fullName) ??
    asString(params.repo_full_name);
  if (repoRaw && repoRaw.includes('/')) {
    const parsed = parseOwnerRepo(repoRaw);
    if (parsed) {
      const owner = ownerRaw ?? parsed.owner;
      return { owner, repo: parsed.repo, fullName: `${owner}/${parsed.repo}` };
    }
  }
  if (ownerRaw && repoRaw) return { owner: ownerRaw, repo: repoRaw, fullName: `${ownerRaw}/${repoRaw}` };
  if (ownerRaw) return { owner: ownerRaw };
  if (repoRaw) throw invalid('owner is required when repo is specified.');
  return {};
}

function emptySeverityCounts(): Record<InsightSecuritySeverityBand, number> {
  return { critical: 0, high: 0, medium: 0, low: 0, other: 0 };
}

function emptySourceCounts(): Record<InsightSecuritySource, number> {
  return { dependabot: 0, 'code-scanning': 0, 'secret-scanning': 0 };
}

function emptySummary(): InsightSecuritySummary {
  return { total: 0, open: 0, bySource: emptySourceCounts(), bySeverity: emptySeverityCounts() };
}

function emptySourceStatuses(): Record<InsightSecuritySource, InsightSecuritySourceStatus> {
  return { dependabot: 'skipped', 'code-scanning': 'skipped', 'secret-scanning': 'skipped' };
}

function emptyStats(period: PeriodConfig, sinceMs: number, untilMs: number): RepoPulseStats {
  const bucketCount = Math.max(1, Math.ceil(period.ms / period.bucketMs));
  const commitBuckets: RepoPulseCommitBucket[] = [];
  for (let index = 0; index < bucketCount; index += 1) {
    const start = Math.min(sinceMs + index * period.bucketMs, untilMs);
    const end = Math.min(start + period.bucketMs, untilMs);
    commitBuckets.push({ start: new Date(start).toISOString(), end: new Date(end).toISOString(), count: 0 });
  }
  return {
    commits: 0,
    commitBuckets,
    contributors: [],
    issuesOpened: 0,
    issuesClosed: 0,
    issuesOpen: 0,
    pullRequestsOpened: 0,
    pullRequestsMerged: 0,
    pullRequestsClosed: 0,
    pullRequestsOpen: 0,
  };
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

function parseLimit(params: Params, fallback: number, max: number): number {
  const raw = asNumber(params.limit);
  if (raw === undefined) return fallback;
  return Math.min(max, Math.max(1, Math.floor(raw)));
}

function formatEventAction(value: unknown): string {
  const raw = asString(value) ?? 'updated';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function trimBranch(ref: unknown): string {
  const raw = asString(ref) ?? '';
  return raw.replace(/^refs\/(heads|tags)\//, '') || raw || 'HEAD';
}

function firstLine(text: string): string {
  const line = text.split('\n')[0] ?? text;
  return line.trim().length > 0 ? line.trim() : text.trim();
}

function eventTimestamp(event: Json): number {
  const raw = asString(event.created_at);
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function githubEventToItem(event: Json): ActivityFeedItem | null {
  const type = asString(event.type) ?? '';
  const id = asString(event.id) ?? `${type}:${eventTimestamp(event)}`;
  const actorRecord = isRecord(event.actor) ? event.actor : null;
  const actor = actorRecord ? asString(actorRecord.login) : undefined;
  const repoRecord = isRecord(event.repo) ? event.repo : null;
  const repoName = repoRecord ? asString(repoRecord.name) : undefined;
  const payload = isRecord(event.payload) ? event.payload : {};
  const timestamp = eventTimestamp(event);
  const base = { id: `github:${id}`, timestamp, actor, repo: repoName, source: 'github' as const };

  switch (type) {
    case 'PushEvent': {
      const commits = Array.isArray(payload.commits) ? payload.commits.filter(isRecord) : [];
      const head = commits.length > 0 ? commits[commits.length - 1] : undefined;
      const headMessage = head ? asString(head.message) : undefined;
      const branch = trimBranch(payload.ref);
      const size = asNumber(payload.size) ?? commits.length;
      const title = headMessage ? firstLine(headMessage) : `Pushed ${size} ${size === 1 ? 'commit' : 'commits'} to ${branch}`;
      const detail = repoName ? `${repoName} · ${branch}` : branch;
      const sha = asString(payload.head) ?? (head ? asString(head.sha) : undefined);
      const url = repoName && sha ? `https://github.com/${repoName}/commit/${sha}` : undefined;
      return { ...base, kind: 'commit', title, detail, url };
    }
    case 'PullRequestEvent': {
      const pull = isRecord(payload.pull_request) ? payload.pull_request : {};
      const number = asNumber(pull.number) ?? asNumber(payload.number);
      const title = asString(pull.title);
      const action = formatEventAction(payload.action);
      const text = number !== undefined ? `${action} pull request #${number}${title ? `: ${title}` : ''}` : `${action} pull request`;
      return { ...base, kind: 'pull_request', title: text, detail: repoName ?? '', url: asString(pull.html_url) };
    }
    case 'PullRequestReviewEvent':
    case 'PullRequestReviewCommentEvent': {
      const pull = isRecord(payload.pull_request) ? payload.pull_request : {};
      const number = asNumber(pull.number);
      const title = asString(pull.title);
      const text = number !== undefined ? `Reviewed pull request #${number}${title ? `: ${title}` : ''}` : 'Reviewed a pull request';
      return { ...base, kind: 'pull_request', title: text, detail: repoName ?? '', url: asString(pull.html_url) };
    }
    case 'IssuesEvent': {
      const issue = isRecord(payload.issue) ? payload.issue : {};
      const number = asNumber(issue.number) ?? asNumber(payload.number);
      const title = asString(issue.title);
      const action = formatEventAction(payload.action);
      const text = number !== undefined ? `${action} issue #${number}${title ? `: ${title}` : ''}` : `${action} issue`;
      return { ...base, kind: 'issue', title: text, detail: repoName ?? '', url: asString(issue.html_url) };
    }
    case 'IssueCommentEvent': {
      const issue = isRecord(payload.issue) ? payload.issue : {};
      const number = asNumber(issue.number);
      const title = asString(issue.title);
      const text = number !== undefined ? `Commented on issue #${number}${title ? `: ${title}` : ''}` : 'Commented on an issue';
      return { ...base, kind: 'issue', title: text, detail: repoName ?? '', url: asString(issue.html_url) };
    }
    case 'ReleaseEvent': {
      const release = isRecord(payload.release) ? payload.release : {};
      const tag = asString(release.tag_name);
      const title = asString(release.name) ?? tag ?? 'Released a version';
      const detail = [repoName, tag ? `release ${tag}` : undefined].filter(Boolean).join(' · ');
      return { ...base, kind: 'release', title, detail, url: asString(release.html_url) };
    }
    case 'CreateEvent': {
      const refType = asString(payload.ref_type) ?? 'ref';
      const ref = asString(payload.ref);
      const title = ref ? `Created ${refType} ${ref}` : `Created ${refType}`;
      return { ...base, kind: 'other', title, detail: repoName ?? '', url: repoName ? `https://github.com/${repoName}` : undefined };
    }
    case 'DeleteEvent': {
      const refType = asString(payload.ref_type) ?? 'ref';
      const ref = asString(payload.ref);
      const title = ref ? `Deleted ${refType} ${ref}` : `Deleted ${refType}`;
      return { ...base, kind: 'other', title, detail: repoName ?? '' };
    }
    case 'WatchEvent': {
      return { ...base, kind: 'other', title: `Starred ${repoName ?? 'a repository'}`, detail: repoName ?? '', url: repoName ? `https://github.com/${repoName}` : undefined };
    }
    case 'ForkEvent': {
      const forked = isRecord(payload.forkee) ? payload.forkee : null;
      return { ...base, kind: 'other', title: `Forked ${repoName ?? 'a repository'}`, detail: repoName ?? '', url: forked ? asString(forked.html_url) : undefined };
    }
    default: {
      const label = type.replace(/Event$/, '').replace(/([a-z])([A-Z])/g, '$1 $2') || 'GitHub activity';
      return { ...base, kind: 'other', title: `${label} in ${repoName ?? 'GitHub'}`, detail: repoName ?? '' };
    }
  }
}

interface LocalActivityFilter {
  repoFullName?: string;
}

function recordMatchesScope(record: Json, scope: LocalActivityFilter): boolean {
  if (!scope.repoFullName) return true;
  const target = scope.repoFullName.toLowerCase();
  const candidates = [
    record.repositoryFullName,
    record.repoFullName,
    record.repositoryId,
    record.repository_id,
    record.full_name,
    record.name,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.toLowerCase().includes(target)) return true;
  }
  return false;
}

function localActivityItems(db: DatabaseSync, scope: LocalActivityFilter): ActivityFeedItem[] {
  const items: ActivityFeedItem[] = [];
  for (const record of listRecords<unknown>(db, SESSION_COLLECTION)) {
    if (!isRecord(record)) continue;
    if (!recordMatchesScope(record, scope)) continue;
    const id = asString(record.id);
    if (!id) continue;
    const title = asString(record.title) ?? asString(record.promptDerivedTitle) ?? 'Untitled session';
    const updated = asIso(record.updatedAt) ?? asIso(record.createdAt);
    const timestamp = updated ? Date.parse(updated) : 0;
    if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
    const status = asString(record.status);
    items.push({
      id: `local:session:${id}`,
      kind: 'session',
      title,
      detail: status ? `Session · ${status}` : 'Session',
      timestamp,
      url: `/chats/${encodeURIComponent(id)}`,
      source: 'local',
    });
  }
  for (const record of listRecords<unknown>(db, WORKSPACE_COLLECTION)) {
    if (!isRecord(record)) continue;
    if (!recordMatchesScope(record, scope)) continue;
    const id = asString(record.id);
    if (!id) continue;
    const title = asString(record.name) ?? asString(record.displayPath) ?? 'Workspace';
    const updated = asIso(record.updatedAt) ?? asIso(record.lastOpenedAt) ?? asIso(record.createdAt);
    const timestamp = updated ? Date.parse(updated) : 0;
    if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
    const branch = asString(record.branch);
    const repoFullName = asString(record.repositoryFullName);
    items.push({
      id: `local:workspace:${id}`,
      kind: 'workspace',
      title,
      detail: ['Workspace', repoFullName, branch].filter(Boolean).join(' · '),
      timestamp,
      repo: repoFullName,
      url: `/workspaces/${encodeURIComponent(id)}`,
      source: 'local',
    });
  }
  return items;
}

async function fetchGithubEvents(client: GithubClient, scope: { owner?: string; repo?: string; login?: string }, limit: number): Promise<ActivityFeedItem[]> {
  const perPage = Math.min(MAX_ACTIVITY_LIMIT, Math.max(1, limit));
  const response = scope.owner && scope.repo
    ? await client.request<unknown>({
        path: `/repos/${encodeURIComponent(scope.owner)}/${encodeURIComponent(scope.repo)}/events`,
        query: { per_page: perPage },
      })
    : await client.request<unknown>({
        path: `/users/${encodeURIComponent(scope.login ?? '')}/events`,
        query: { per_page: perPage },
      });
  const raw = Array.isArray(response.data) ? response.data : [];
  const items: ActivityFeedItem[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const item = githubEventToItem(entry);
    if (item) items.push(item);
  }
  return items;
}

async function activityFeed(db: DatabaseSync, params: Params): Promise<ActivityFeedResult> {
  const limit = parseLimit(params, DEFAULT_ACTIVITY_LIMIT, MAX_ACTIVITY_LIMIT);
  const scope = resolveRepoScope({ owner: params.owner, repo: params.repo ?? params.repository });
  const fullName = scope.fullName;
  const localScope: LocalActivityFilter = fullName ? { repoFullName: fullName } : {};
  const localItems = localActivityItems(db, localScope);

  const account = getActiveAccount(db);
  const token = getActiveAccountToken(db);
  if (!token || !account) {
    return { items: localItems.slice(0, limit), signedIn: false, reason: GITHUB_SIGN_IN_REQUIRED_MESSAGE, truncated: false, limit, repo: fullName };
  }

  const client = getGithubClient({ db });
  let githubItems: ActivityFeedItem[] = [];
  let signedIn = true;
  let reason: string | undefined;
  let githubTruncated = false;
  try {
    githubItems = await fetchGithubEvents(client, { owner: scope.owner, repo: scope.repo, login: account.login }, limit);
    githubTruncated = githubItems.length >= limit;
  } catch (error) {
    const failure = failureOf(error);
    if (isUnauthorizedFailure(failure)) {
      signedIn = false;
      reason = GITHUB_SIGN_IN_REQUIRED_MESSAGE;
    } else {
      reason = failure.message;
    }
  }

  const items = [...githubItems, ...localItems]
    .sort((left, right) => right.timestamp - left.timestamp || left.id.localeCompare(right.id))
    .slice(0, limit);

  return {
    items,
    signedIn,
    ...(reason ? { reason } : {}),
    truncated: githubTruncated || items.length >= limit,
    limit,
    repo: fullName,
  };
}

function normalizeSecuritySeverity(value: unknown): InsightSecuritySeverity | null {
  const raw = asString(value)?.toLowerCase();
  if (!raw) return null;
  if (raw === 'moderate') return 'medium';
  if (raw === 'critical' || raw === 'high' || raw === 'medium' || raw === 'low' || raw === 'error' || raw === 'warning' || raw === 'note') {
    return raw;
  }
  return null;
}

function severityBand(severity: InsightSecuritySeverity | null): InsightSecuritySeverityBand {
  if (severity === 'critical') return 'critical';
  if (severity === 'high' || severity === 'error') return 'high';
  if (severity === 'medium' || severity === 'warning') return 'medium';
  if (severity === 'low' || severity === 'note') return 'low';
  return 'other';
}

function splitRepoFullName(fullName: string, fallbackOwner: string): { owner: string; repo: string } {
  const parts = fullName.split('/');
  if (parts.length >= 2 && parts[0] && parts[1]) return { owner: parts[0], repo: parts[1] };
  return { owner: fallbackOwner, repo: fullName };
}

function normalizeDependabotAlert(raw: unknown, owner: string, repo: string): InsightSecurityAlert | null {
  if (!isRecord(raw)) return null;
  const number = asNumber(raw.number);
  if (number === undefined) return null;
  const advisory = isRecord(raw.security_advisory) ? raw.security_advisory : {};
  const dependency = isRecord(raw.dependency) ? raw.dependency : {};
  const pkg = isRecord(dependency.package) ? dependency.package : {};
  const vulnerability = isRecord(raw.security_vulnerability) ? raw.security_vulnerability : {};
  const title = asString(advisory.summary) ?? asString(advisory.ghsa_id) ?? `Dependabot alert #${number}`;
  const severity = normalizeSecuritySeverity(advisory.severity) ?? normalizeSecuritySeverity(vulnerability.severity);
  const packageName = asString(pkg.name);
  const manifest = asString(dependency.manifest_path);
  return {
    repoFullName: `${owner}/${repo}`,
    owner,
    repo,
    number,
    source: 'dependabot',
    title,
    severity,
    state: asString(raw.state) ?? 'open',
    ...(packageName ? { packageName } : {}),
    ...(manifest ? { locationPath: manifest } : {}),
    createdAt: asIso(raw.created_at) ?? new Date().toISOString(),
    ...(asString(raw.html_url) ? { htmlUrl: asString(raw.html_url) } : {}),
  };
}

function normalizeCodeScanningAlert(raw: unknown, owner: string, repo: string): InsightSecurityAlert | null {
  if (!isRecord(raw)) return null;
  const number = asNumber(raw.number);
  if (number === undefined) return null;
  const rule = isRecord(raw.rule) ? raw.rule : {};
  const tool = isRecord(raw.tool) ? raw.tool : {};
  const instance = isRecord(raw.most_recent_instance) ? raw.most_recent_instance : {};
  const location = isRecord(instance.location) ? instance.location : {};
  const message = isRecord(instance.message) ? instance.message : {};
  const title = asString(rule.description) ?? asString(message.text) ?? asString(rule.id) ?? `Code scanning alert #${number}`;
  const severity = normalizeSecuritySeverity(rule.security_severity_level) ?? normalizeSecuritySeverity(rule.severity);
  const path = asString(location.path);
  const startLine = asNumber(location.start_line);
  const toolName = asString(tool.name);
  return {
    repoFullName: `${owner}/${repo}`,
    owner,
    repo,
    number,
    source: 'code-scanning',
    title,
    severity,
    state: asString(raw.state) ?? 'open',
    ...(toolName ? { toolName } : {}),
    ...(path ? { locationPath: path } : {}),
    ...(startLine !== undefined && startLine > 0 ? { startLine: Math.floor(startLine) } : {}),
    createdAt: asIso(raw.created_at) ?? new Date().toISOString(),
    ...(asString(raw.html_url) ? { htmlUrl: asString(raw.html_url) } : {}),
  };
}

function normalizeSecretScanningAlert(raw: unknown, owner: string, repo: string): InsightSecurityAlert | null {
  if (!isRecord(raw)) return null;
  const number = asNumber(raw.number);
  if (number === undefined) return null;
  const location = isRecord(raw.first_location_detected) ? raw.first_location_detected : {};
  const title = asString(raw.secret_type_display_name) ?? asString(raw.secret_type) ?? `Secret scanning alert #${number}`;
  const path = asString(location.path);
  const startLine = asNumber(location.start_line);
  return {
    repoFullName: `${owner}/${repo}`,
    owner,
    repo,
    number,
    source: 'secret-scanning',
    title,
    severity: null,
    state: asString(raw.state) ?? 'open',
    ...(path ? { locationPath: path } : {}),
    ...(startLine !== undefined && startLine > 0 ? { startLine: Math.floor(startLine) } : {}),
    createdAt: asIso(raw.created_at) ?? new Date().toISOString(),
    ...(asString(raw.html_url) ? { htmlUrl: asString(raw.html_url) } : {}),
  };
}

function normalizeSecurityAlert(source: InsightSecuritySource, raw: unknown, owner: string, repo: string): InsightSecurityAlert | null {
  if (source === 'dependabot') return normalizeDependabotAlert(raw, owner, repo);
  if (source === 'code-scanning') return normalizeCodeScanningAlert(raw, owner, repo);
  return normalizeSecretScanningAlert(raw, owner, repo);
}

function securityFailure(error: unknown, source: InsightSecuritySource, repoFullName: string): { status: InsightSecuritySourceStatus; reason: InsightSecurityReason } {
  const failure = failureOf(error);
  if (isUnauthorizedFailure(failure)) {
    return {
      status: 'unauthorized',
      reason: { source, repo: repoFullName, code: 'unauthorized', message: GITHUB_SIGN_IN_REQUIRED_MESSAGE },
    };
  }
  const label = SECURITY_SOURCE_LABELS[source];
  if (failure.code === 'github_forbidden') {
    return {
      status: 'forbidden',
      reason: { source, repo: repoFullName, code: 'forbidden', message: `${label} alerts for ${repoFullName}: ${failure.message}` },
    };
  }
  if (failure.code === 'github_not_found') {
    return {
      status: 'not_found',
      reason: { source, repo: repoFullName, code: 'not_found', message: `${label} alerts are not available for ${repoFullName}.` },
    };
  }
  if (failure.code === 'github_rate_limited') {
    return {
      status: 'rate_limited',
      reason: { source, repo: repoFullName, code: 'rate_limited', message: failure.message },
    };
  }
  return {
    status: 'error',
    reason: { source, repo: repoFullName, code: failure.code, message: `${label} alerts for ${repoFullName}: ${failure.message}` },
  };
}

interface RepoAlertsFetch {
  alerts: InsightSecurityAlert[];
  status: InsightSecuritySourceStatus;
  reason?: InsightSecurityReason;
  truncated: boolean;
}

async function fetchRepoSourceAlerts(
  client: GithubClient,
  source: InsightSecuritySource,
  owner: string,
  repo: string,
): Promise<RepoAlertsFetch> {
  const repoFullName = `${owner}/${repo}`;
  try {
    const response = await client.request<unknown>({
      path: `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${SECURITY_ENDPOINTS[source]}`,
      query: { state: 'open', per_page: SECURITY_PER_PAGE },
    });
    const raw = Array.isArray(response.data) ? response.data : [];
    const alerts: InsightSecurityAlert[] = [];
    for (const entry of raw) {
      const alert = normalizeSecurityAlert(source, entry, owner, repo);
      if (alert) alerts.push(alert);
    }
    return { alerts, status: 'ok', truncated: raw.length >= SECURITY_PER_PAGE };
  } catch (error) {
    const failure = securityFailure(error, source, repoFullName);
    return { alerts: [], status: failure.status, reason: failure.reason, truncated: false };
  }
}

interface RepoListing {
  repos: string[];
  truncated: boolean;
  reason?: InsightSecurityReason;
}

function extractRepoFullNames(data: unknown, owner: string, filterOwner: boolean): { repos: string[]; total: number } {
  const raw = Array.isArray(data) ? data : [];
  const repos: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const fullName = asString(entry.full_name) ?? asString(entry.fullName) ?? (asString(entry.name) ? `${owner}/${asString(entry.name)}` : undefined);
    if (!fullName || !fullName.includes('/')) continue;
    if (filterOwner && !fullName.toLowerCase().startsWith(`${owner.toLowerCase()}/`)) continue;
    const key = fullName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    repos.push(fullName);
  }
  return { repos, total: repos.length };
}

async function listOwnerRepositories(client: GithubClient, owner: string, login: string, limit: number): Promise<RepoListing> {
  const perPage = Math.min(100, limit + 1);
  const sameOwner = login.length > 0 && owner.toLowerCase() === login.toLowerCase();
  try {
    if (sameOwner) {
      const response = await client.request<unknown>({
        path: '/user/repos',
        query: { sort: 'updated', affiliation: 'owner,collaborator,organization_member', per_page: perPage },
      });
      const { repos } = extractRepoFullNames(response.data, owner, true);
      return { repos: repos.slice(0, limit), truncated: repos.length > limit };
    }
    let response;
    try {
      response = await client.request<unknown>({
        path: `/orgs/${encodeURIComponent(owner)}/repos`,
        query: { sort: 'updated', per_page: perPage },
      });
    } catch (error) {
      const failure = failureOf(error);
      if (failure.status === 404 || failure.code === 'github_not_found') {
        response = await client.request<unknown>({
          path: `/users/${encodeURIComponent(owner)}/repos`,
          query: { sort: 'updated', per_page: perPage },
        });
      } else {
        throw error;
      }
    }
    const { repos } = extractRepoFullNames(response.data, owner, true);
    return { repos: repos.slice(0, limit), truncated: repos.length > limit };
  } catch (error) {
    const failure = failureOf(error);
    if (isUnauthorizedFailure(failure)) {
      return {
        repos: [],
        truncated: false,
        reason: { repo: owner, code: 'unauthorized', message: GITHUB_SIGN_IN_REQUIRED_MESSAGE },
      };
    }
    return {
      repos: [],
      truncated: false,
      reason: { repo: owner, code: failure.code, message: `Could not list repositories for ${owner}: ${failure.message}` },
    };
  }
}

function combineSourceStatuses(outcomes: InsightSecuritySourceStatus[]): InsightSecuritySourceStatus {
  if (outcomes.length === 0) return 'skipped';
  if (outcomes.every((status) => status === 'ok')) return 'ok';
  if (outcomes.some((status) => status === 'ok')) return 'partial';
  const priority: InsightSecuritySourceStatus[] = ['unauthorized', 'rate_limited', 'forbidden', 'error', 'not_found', 'skipped'];
  for (const status of priority) {
    if (outcomes.includes(status)) return status;
  }
  return outcomes[0] ?? 'error';
}

function summarizeAlerts(alerts: InsightSecurityAlert[]): InsightSecuritySummary {
  const summary = emptySummary();
  for (const alert of alerts) {
    summary.total += 1;
    if (alert.state !== 'closed') summary.open += 1;
    summary.bySource[alert.source] += 1;
    summary.bySeverity[severityBand(alert.severity)] += 1;
  }
  return summary;
}

function sortAlerts(alerts: InsightSecurityAlert[]): InsightSecurityAlert[] {
  return [...alerts].sort((left, right) => {
    const leftRank = left.source === 'secret-scanning' ? 0 : left.severity ? SEVERITY_RANK[left.severity] : 8;
    const rightRank = right.source === 'secret-scanning' ? 0 : right.severity ? SEVERITY_RANK[right.severity] : 8;
    if (leftRank !== rightRank) return leftRank - rightRank;
    const created = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    if (Number.isFinite(created) && created !== 0) return created;
    return left.repoFullName.localeCompare(right.repoFullName) || left.number - right.number;
  });
}

function parseSecuritySourceParam(params: Params): InsightSecuritySource | 'all' {
  const raw = asString(params.source);
  if (!raw || raw === 'all') return 'all';
  if ((SECURITY_SOURCES as readonly string[]).includes(raw)) return raw as InsightSecuritySource;
  throw invalid(`Unknown security alert source: ${raw}`);
}

function primarySecurityReason(
  alertsCount: number,
  reasons: InsightSecurityReason[],
  signedIn: boolean,
  owner: string,
  scope: { owner?: string; repo?: string; fullName?: string },
): string | undefined {
  if (!signedIn) return GITHUB_SIGN_IN_REQUIRED_MESSAGE;
  if (alertsCount > 0 || reasons.length === 0) return undefined;
  const significant = reasons.find((reason) => reason.code !== 'not_found');
  if (significant) return significant.message;
  if (scope.fullName) {
    return `Security alerts are unavailable for ${scope.fullName}. The repository may not exist, or you may not have access to its security alerts.`;
  }
  return `No security alerts are available for ${owner}'s repositories, or you do not have permission to view them.`;
}

async function aggregateSecurity(
  client: GithubClient,
  account: { login: string } | null,
  scope: { owner?: string; repo?: string; fullName?: string },
  sourceFilter: InsightSecuritySource | 'all',
  reposLimit: number,
): Promise<SecurityAlertsResult> {
  const login = account?.login ?? '';
  const owner = scope.owner ?? login;
  const baseEmpty: SecurityAlertsResult = {
    alerts: [],
    summary: emptySummary(),
    signedIn: true,
    reasons: [],
    sources: emptySourceStatuses(),
    repos: [],
    truncated: false,
  };
  if (!owner) {
    return {
      ...baseEmpty,
      signedIn: false,
      reason: GITHUB_SIGN_IN_REQUIRED_MESSAGE,
      reasons: [{ code: 'unauthorized', message: GITHUB_SIGN_IN_REQUIRED_MESSAGE }],
    };
  }

  const reasons: InsightSecurityReason[] = [];
  let repos: string[] = [];
  let truncated = false;
  if (scope.repo) {
    repos = [`${owner}/${scope.repo}`];
  } else {
    const listing = await listOwnerRepositories(client, owner, login, reposLimit);
    if (listing.reason) reasons.push(listing.reason);
    repos = listing.repos;
    truncated = listing.truncated;
    if (repos.length === 0) {
      const signedIn = listing.reason?.code !== 'unauthorized';
      return {
        ...baseEmpty,
        signedIn,
        ...(signedIn ? {} : { reason: GITHUB_SIGN_IN_REQUIRED_MESSAGE }),
        reasons,
        truncated,
      };
    }
  }

  const sources = sourceFilter === 'all' ? SECURITY_SOURCES : [sourceFilter];
  const tasks: Array<{ repoFullName: string; owner: string; repo: string; source: InsightSecuritySource }> = [];
  for (const repoFullName of repos) {
    const parts = splitRepoFullName(repoFullName, owner);
    for (const source of sources) tasks.push({ repoFullName, owner: parts.owner, repo: parts.repo, source });
  }

  const results = await mapWithConcurrency(tasks, SECURITY_CONCURRENCY, async (task) => {
    const result = await fetchRepoSourceAlerts(client, task.source, task.owner, task.repo);
    return { task, result };
  });

  const alerts: InsightSecurityAlert[] = [];
  const outcomes: Record<InsightSecuritySource, InsightSecuritySourceStatus[]> = {
    dependabot: [],
    'code-scanning': [],
    'secret-scanning': [],
  };
  let unauthorized = false;
  for (const { task, result } of results) {
    outcomes[task.source].push(result.status);
    if (result.status === 'unauthorized') unauthorized = true;
    if (result.reason) reasons.push(result.reason);
    if (result.truncated) truncated = true;
    for (const alert of result.alerts) alerts.push(alert);
  }

  const signedIn = !unauthorized;
  const combinedSources = emptySourceStatuses();
  for (const source of SECURITY_SOURCES) {
    combinedSources[source] = combineSourceStatuses(outcomes[source]);
  }
  const sorted = sortAlerts(alerts);
  const summary = summarizeAlerts(sorted);
  const distinctReasons = dedupeReasons(reasons);

  return {
    alerts: sorted,
    summary,
    signedIn,
    ...(primarySecurityReason(sorted.length, distinctReasons, signedIn, owner, scope) ? { reason: primarySecurityReason(sorted.length, distinctReasons, signedIn, owner, scope) } : {}),
    reasons: distinctReasons,
    sources: combinedSources,
    repos,
    truncated,
  };
}

function dedupeReasons(reasons: InsightSecurityReason[]): InsightSecurityReason[] {
  const seen = new Set<string>();
  const unique: InsightSecurityReason[] = [];
  for (const reason of reasons) {
    const key = `${reason.source ?? ''}:${reason.repo ?? ''}:${reason.code}:${reason.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(reason);
    if (unique.length >= 50) break;
  }
  return unique;
}

async function securityAlerts(db: DatabaseSync, params: Params): Promise<SecurityAlertsResult> {
  const sourceFilter = parseSecuritySourceParam(params);
  const reposLimit = parseLimit(params, DEFAULT_SECURITY_REPO_LIMIT, MAX_SECURITY_REPO_LIMIT);
  const scope = resolveRepoScope(params);
  const account = getActiveAccount(db);
  const token = getActiveAccountToken(db);
  if (!token || !account) {
    return {
      alerts: [],
      summary: emptySummary(),
      signedIn: false,
      reason: GITHUB_SIGN_IN_REQUIRED_MESSAGE,
      reasons: [{ code: 'unauthorized', message: GITHUB_SIGN_IN_REQUIRED_MESSAGE }],
      sources: emptySourceStatuses(),
      repos: [],
      truncated: false,
    };
  }
  const client = getGithubClient({ db });
  return aggregateSecurity(client, { login: account.login }, scope, sourceFilter, reposLimit);
}

async function securityOverview(db: DatabaseSync, params: Params): Promise<SecurityOverviewResult> {
  const reposLimit = parseLimit(params, DEFAULT_SECURITY_REPO_LIMIT, MAX_SECURITY_REPO_LIMIT);
  const scope = resolveRepoScope(params);
  const account = getActiveAccount(db);
  const token = getActiveAccountToken(db);
  const owner = scope.owner ?? account?.login ?? '';
  const empty: SecurityOverviewResult = {
    owner,
    signedIn: false,
    reason: GITHUB_SIGN_IN_REQUIRED_MESSAGE,
    reasons: [{ code: 'unauthorized', message: GITHUB_SIGN_IN_REQUIRED_MESSAGE }],
    sources: emptySourceStatuses(),
    totals: emptySummary(),
    repositories: [],
    repos: [],
    truncated: false,
    updatedAt: new Date().toISOString(),
  };
  if (!token || !account) return empty;

  const client = getGithubClient({ db });
  const result = await aggregateSecurity(client, { login: account.login }, scope, 'all', reposLimit);
  const repositories: SecurityOverviewRepository[] = result.repos.map((fullName) => {
    const parts = splitRepoFullName(fullName, owner);
    const repoAlerts = result.alerts.filter((alert) => alert.repoFullName.toLowerCase() === fullName.toLowerCase());
    const summary = summarizeAlerts(repoAlerts);
    return {
      fullName,
      owner: parts.owner,
      repo: parts.repo,
      total: summary.total,
      open: summary.open,
      bySource: summary.bySource,
      bySeverity: summary.bySeverity,
    };
  });
  return {
    owner: scope.owner ?? account.login,
    signedIn: result.signedIn,
    ...(result.reason ? { reason: result.reason } : {}),
    reasons: result.reasons,
    sources: result.sources,
    totals: result.summary,
    repositories,
    repos: result.repos,
    truncated: result.truncated,
    updatedAt: new Date().toISOString(),
  };
}

function parsePulsePeriod(params: Params): PeriodConfig {
  const raw = asString(params.period)?.toLowerCase() ?? '30d';
  const canonical = PERIOD_ALIASES[raw] ?? raw;
  const config = PERIOD_CONFIGS[canonical];
  if (!config) throw invalid(`Unknown pulse period: ${raw}`);
  return config;
}

function buildPulseBuckets(period: PeriodConfig, commits: Json[], sinceMs: number, untilMs: number): { buckets: RepoPulseCommitBucket[]; inRange: number } {
  const bucketCount = Math.max(1, Math.ceil(period.ms / period.bucketMs));
  const buckets: RepoPulseCommitBucket[] = [];
  for (let index = 0; index < bucketCount; index += 1) {
    const start = Math.min(sinceMs + index * period.bucketMs, untilMs);
    const end = Math.min(start + period.bucketMs, untilMs);
    buckets.push({ start: new Date(start).toISOString(), end: new Date(end).toISOString(), count: 0 });
  }
  let inRange = 0;
  for (const commit of commits) {
    const time = commitTimestamp(commit);
    if (time < sinceMs || time > untilMs) continue;
    inRange += 1;
    const index = Math.min(buckets.length - 1, Math.max(0, Math.floor((time - sinceMs) / period.bucketMs)));
    const bucket = buckets[index];
    if (bucket) bucket.count += 1;
  }
  return { buckets, inRange };
}

function commitRecord(commit: Json): Json {
  return isRecord(commit.commit) ? commit.commit : {};
}

function commitTimestamp(commit: Json): number {
  const payload = commitRecord(commit);
  const author = isRecord(payload.author) ? payload.author : {};
  const committer = isRecord(payload.committer) ? payload.committer : {};
  const raw = asString(author.date) ?? asString(committer.date);
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapPulseRepository(raw: Json, owner: string, repo: string): RepoPulseRepository {
  const fullName = asString(raw.full_name) ?? `${owner}/${repo}`;
  const parts = splitRepoFullName(fullName, owner);
  return {
    fullName,
    owner: parts.owner,
    repo: parts.repo,
    description: asString(raw.description) ?? null,
    defaultBranch: asString(raw.default_branch) ?? 'main',
    htmlUrl: asString(raw.html_url) ?? `https://github.com/${fullName}`,
    stars: asNumber(raw.stargazers_count) ?? 0,
    forks: asNumber(raw.forks_count) ?? 0,
    watchers: asNumber(raw.subscribers_count) ?? asNumber(raw.watchers_count) ?? 0,
    openIssues: asNumber(raw.open_issues_count) ?? 0,
    language: asString(raw.language) ?? null,
    isPrivate: raw.private === true,
    archived: raw.archived === true,
    createdAt: asIso(raw.created_at) ?? null,
    updatedAt: asIso(raw.updated_at) ?? null,
    pushedAt: asIso(raw.pushed_at) ?? null,
  };
}

function authorLogin(raw: unknown): string {
  if (!isRecord(raw)) return '';
  return asString(raw.login) ?? '';
}

function normalizePulseIssue(raw: unknown, repoFullName: string): RepoPulseIssue | null {
  if (!isRecord(raw)) return null;
  if (raw.pull_request !== undefined) return null;
  const number = asNumber(raw.number);
  const title = asString(raw.title);
  if (number === undefined || !title) return null;
  return {
    number,
    title,
    state: raw.state === 'closed' ? 'closed' : 'open',
    author: authorLogin(raw.user),
    updatedAt: asIso(raw.updated_at) ?? asIso(raw.created_at) ?? new Date().toISOString(),
    createdAt: asIso(raw.created_at) ?? new Date().toISOString(),
    htmlUrl: asString(raw.html_url) ?? `https://github.com/${repoFullName}/issues/${number}`,
    repoFullName,
  };
}

function normalizePulsePullRequest(raw: unknown, repoFullName: string): RepoPulsePullRequest | null {
  if (!isRecord(raw)) return null;
  const number = asNumber(raw.number);
  const title = asString(raw.title);
  if (number === undefined || !title) return null;
  const mergedAt = asIso(raw.merged_at);
  const stateRaw = asString(raw.state)?.toLowerCase();
  const state: RepoPulsePullRequest['state'] = mergedAt
    ? 'merged'
    : stateRaw === 'closed'
      ? 'closed'
      : raw.draft === true
        ? 'draft'
        : 'open';
  return {
    number,
    title,
    state,
    author: authorLogin(raw.user),
    updatedAt: asIso(raw.updated_at) ?? asIso(raw.created_at) ?? new Date().toISOString(),
    createdAt: asIso(raw.created_at) ?? new Date().toISOString(),
    mergedAt: mergedAt ?? null,
    htmlUrl: asString(raw.html_url) ?? `https://github.com/${repoFullName}/pull/${number}`,
    repoFullName,
  };
}

function collectContributors(commits: Json[]): RepoPulseContributor[] {
  const tally = new Map<string, RepoPulseContributor>();
  for (const commit of commits) {
    const payload = commitRecord(commit);
    const authorRecord = isRecord(payload.author) ? payload.author : {};
    const login = authorLogin(commit.author);
    const name = asString(authorRecord.name) ?? login ?? 'Unknown';
    const key = login || name;
    const existing = tally.get(key);
    if (existing) existing.commits += 1;
    else tally.set(key, { ...(login ? { login } : {}), name, commits: 1 });
  }
  return [...tally.values()].sort((left, right) => right.commits - left.commits || left.name.localeCompare(right.name)).slice(0, 10);
}

async function fetchPulseCommits(
  client: GithubClient,
  owner: string,
  repo: string,
  since: string,
  until: string,
): Promise<{ commits: Json[]; truncated: boolean }> {
  const commits: Json[] = [];
  for (let page = 1; page <= COMMIT_PAGES; page += 1) {
    const response = await client.request<unknown>({
      path: `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits`,
      query: { since, until, per_page: 100, page },
    });
    const list = Array.isArray(response.data) ? response.data : [];
    for (const entry of list) {
      if (isRecord(entry)) commits.push(entry);
    }
    if (list.length < 100) return { commits, truncated: false };
  }
  return { commits, truncated: true };
}

async function repoPulse(db: DatabaseSync, params: Params): Promise<RepoPulseResult> {
  const scope = resolveRepoScope(params);
  if (!scope.owner || !scope.repo) throw invalid('owner and repo are required.');
  const owner = scope.owner;
  const repo = scope.repo;
  const period = parsePulsePeriod(params);
  const untilMs = Date.now();
  const sinceMs = untilMs - period.ms;
  const since = new Date(sinceMs).toISOString();
  const until = new Date(untilMs).toISOString();
  const repoFullName = `${owner}/${repo}`;
  const stats = emptyStats(period, sinceMs, untilMs);
  const base: RepoPulseResult = {
    owner,
    repo,
    period: period.label,
    since,
    until,
    signedIn: true,
    reasons: [],
    stats,
    issues: [],
    pullRequests: [],
    partial: false,
    truncated: false,
  };

  const account = getActiveAccount(db);
  const token = getActiveAccountToken(db);
  if (!token || !account) {
    return { ...base, signedIn: false, reason: GITHUB_SIGN_IN_REQUIRED_MESSAGE, partial: true };
  }

  const client = getGithubClient({ db });
  const reasons: RepoPulseReason[] = [];
  let unauthorized = false;
  const recordFailure = (section: RepoPulseReason['section'], error: unknown): void => {
    const failure = failureOf(error);
    if (isUnauthorizedFailure(failure)) unauthorized = true;
    reasons.push({
      section,
      code: isUnauthorizedFailure(failure) ? 'unauthorized' : failure.code,
      message: isUnauthorizedFailure(failure) ? GITHUB_SIGN_IN_REQUIRED_MESSAGE : failure.message,
    });
  };

  const [repositoryResult, commitsResult, issuesResult, pullsResult] = await Promise.allSettled([
    client.request<unknown>({ path: `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}` }),
    fetchPulseCommits(client, owner, repo, since, until),
    client.request<unknown>({
      path: `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
      query: { state: 'all', since, sort: 'updated', direction: 'desc', per_page: 100 },
    }),
    client.request<unknown>({
      path: `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
      query: { state: 'all', sort: 'updated', direction: 'desc', per_page: 100 },
    }),
  ]);

  let repository: RepoPulseRepository | undefined;
  if (repositoryResult.status === 'fulfilled') {
    if (isRecord(repositoryResult.value.data)) repository = mapPulseRepository(repositoryResult.value.data, owner, repo);
  } else {
    recordFailure('repository', repositoryResult.reason);
  }

  let commits: Json[] = [];
  let commitsTruncated = false;
  if (commitsResult.status === 'fulfilled') {
    commits = commitsResult.value.commits;
    commitsTruncated = commitsResult.value.truncated;
  } else {
    recordFailure('commits', commitsResult.reason);
  }
  const { buckets, inRange } = buildPulseBuckets(period, commits, sinceMs, untilMs);
  stats.commitBuckets = buckets;
  stats.commits = inRange;
  stats.contributors = collectContributors(commits);

  let issues: RepoPulseIssue[] = [];
  let issuesTruncated = false;
  if (issuesResult.status === 'fulfilled') {
    const rawList = Array.isArray(issuesResult.value.data) ? issuesResult.value.data : [];
    issuesTruncated = rawList.length >= 100;
    for (const raw of rawList) {
      const issue = normalizePulseIssue(raw, repoFullName);
      if (!issue) continue;
      const created = Date.parse(issue.createdAt);
      const closedAt = isRecord(raw) ? asIso(raw.closed_at) : undefined;
      const closed = closedAt ? Date.parse(closedAt) : NaN;
      if (Number.isFinite(created) && created >= sinceMs && created <= untilMs) stats.issuesOpened += 1;
      if (Number.isFinite(closed) && closed >= sinceMs && closed <= untilMs) stats.issuesClosed += 1;
      issues.push(issue);
    }
    stats.issuesOpen = issues.filter((issue) => issue.state === 'open').length;
  } else {
    recordFailure('issues', issuesResult.reason);
  }

  let pullRequests: RepoPulsePullRequest[] = [];
  let pullsTruncated = false;
  if (pullsResult.status === 'fulfilled') {
    const rawList = Array.isArray(pullsResult.value.data) ? pullsResult.value.data : [];
    pullsTruncated = rawList.length >= 100;
    for (const raw of rawList) {
      const pull = normalizePulsePullRequest(raw, repoFullName);
      if (!pull) continue;
      const created = Date.parse(pull.createdAt);
      const merged = pull.mergedAt ? Date.parse(pull.mergedAt) : NaN;
      const rawClosed = isRecord(raw) ? asIso(raw.closed_at) : undefined;
      const closed = rawClosed ? Date.parse(rawClosed) : NaN;
      const updated = Date.parse(pull.updatedAt);
      const touchedInPeriod =
        (Number.isFinite(created) && created >= sinceMs) ||
        (Number.isFinite(updated) && updated >= sinceMs) ||
        (Number.isFinite(merged) && merged >= sinceMs) ||
        (Number.isFinite(closed) && closed >= sinceMs);
      if (!touchedInPeriod) continue;
      if (Number.isFinite(created) && created >= sinceMs && created <= untilMs) stats.pullRequestsOpened += 1;
      if (Number.isFinite(merged) && merged >= sinceMs && merged <= untilMs) stats.pullRequestsMerged += 1;
      if (pull.state === 'closed' && Number.isFinite(closed) && closed >= sinceMs && closed <= untilMs) stats.pullRequestsClosed += 1;
      if (pull.state === 'open' || pull.state === 'draft') stats.pullRequestsOpen += 1;
      pullRequests.push(pull);
    }
  } else {
    recordFailure('pulls', pullsResult.reason);
  }

  const signedIn = !unauthorized;
  const truncated = commitsTruncated || issuesTruncated || pullsTruncated;
  const partial = !signedIn || reasons.length > 0 || truncated;
  const primaryReason = !signedIn
    ? GITHUB_SIGN_IN_REQUIRED_MESSAGE
    : reasons.length > 0
      ? reasons[0]?.message
      : undefined;

  return {
    ...base,
    signedIn,
    ...(primaryReason ? { reason: primaryReason } : {}),
    reasons,
    ...(repository ? { repository } : {}),
    stats,
    issues: issues
      .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
      .slice(0, 20),
    pullRequests: pullRequests
      .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
      .slice(0, 20),
    partial,
    truncated,
  };
}

export function registerCommands(registry: CommandRegistry, deps: InsightsCommandDeps): void {
  const { db } = deps;
  const registerIfAbsent = (type: string, handler: (params: Params) => unknown): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  registerIfAbsent('activity_feed', (params) => activityFeed(db, params));
  registerIfAbsent('security_alerts', (params) => securityAlerts(db, params));
  registerIfAbsent('security_overview', (params) => securityOverview(db, params));
  registerIfAbsent('repo_pulse', (params) => repoPulse(db, params));
}
