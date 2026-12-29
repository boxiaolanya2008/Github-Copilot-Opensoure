import { wsInvoke } from '@/protocol/client';
import { formatMonthDayRange } from './formatRelativeTime';

export interface ActivityChartPoint {
  label: string;
  timestamp: number;
  value: number;
}

export type RecentActivityKind = 'commit' | 'issue' | 'pull_request' | 'session' | 'release' | 'workspace' | 'other';

export interface RecentActivityItem {
  id: string;
  title: string;
  detail: string;
  kind: RecentActivityKind;
  timestamp: number;
  actor?: string;
  repo?: string;
  url?: string;
  source?: 'github' | 'local';
}

export interface RepositorySummarySnapshot {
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
}

export interface RepositoryPulseCounts {
  issuesOpened: number;
  issuesClosed: number;
  issuesOpen: number;
  pullRequestsOpened: number;
  pullRequestsMerged: number;
  pullRequestsClosed: number;
  pullRequestsOpen: number;
}

export interface RepositoryActivityResult {
  points: ActivityChartPoint[];
  total: number;
  period: string;
  signedIn: boolean;
  error?: string;
  reason?: string;
  partial?: boolean;
  repository?: RepositorySummarySnapshot;
  counts?: RepositoryPulseCounts;
}

export interface ActivityFeedResult {
  items: RecentActivityItem[];
  signedIn: boolean;
  error?: string;
  reason?: string;
  truncated: boolean;
}

const ACTIVITY_KINDS: readonly RecentActivityKind[] = [
  'commit',
  'issue',
  'pull_request',
  'session',
  'release',
  'workspace',
  'other',
];

function isRecord(value: unknown): value is Record<string, unknown> {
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

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return typeof error === 'string' && error.trim().length > 0 ? error : 'Request failed.';
}

function normalizeKind(value: unknown): RecentActivityKind {
  if (typeof value !== 'string') return 'other';
  const lower = value.toLowerCase();
  if (lower === 'pr') return 'pull_request';
  return (ACTIVITY_KINDS as readonly string[]).includes(lower) ? (lower as RecentActivityKind) : 'other';
}

function normalizeTimestamp(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function formatBucketLabel(startMs: number, endMs: number): string {
  const end = Number.isFinite(endMs) && endMs > startMs ? endMs - 1 : startMs;
  return formatMonthDayRange(startMs, Math.max(startMs, end));
}

export function chartPointsFromBuckets(raw: unknown): ActivityChartPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: ActivityChartPoint[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const startRaw = asString(entry.start);
    const startMs = startRaw ? Date.parse(startRaw) : NaN;
    if (!Number.isFinite(startMs)) continue;
    const endRaw = asString(entry.end);
    const endMs = endRaw ? Date.parse(endRaw) : startMs;
    const count = Math.max(0, Math.floor(asNumber(entry.count) ?? 0));
    points.push({
      label: formatBucketLabel(startMs, Number.isFinite(endMs) ? endMs : startMs),
      timestamp: startMs,
      value: count,
    });
  }
  return points.sort((left, right) => left.timestamp - right.timestamp);
}

export function parseRepositorySnapshot(raw: unknown): RepositorySummarySnapshot | undefined {
  if (!isRecord(raw)) return undefined;
  const fullName = asString(raw.fullName) ?? asString(raw.full_name);
  if (!fullName) return undefined;
  const [owner, repo] = fullName.split('/');
  const description = typeof raw.description === 'string' ? raw.description : null;
  const language = typeof raw.language === 'string' ? raw.language : null;
  return {
    fullName,
    owner: asString(raw.owner) ?? owner ?? '',
    repo: asString(raw.repo) ?? repo ?? '',
    description,
    defaultBranch: asString(raw.defaultBranch) ?? asString(raw.default_branch) ?? 'main',
    htmlUrl: asString(raw.htmlUrl) ?? asString(raw.html_url) ?? `https://github.com/${fullName}`,
    stars: asNumber(raw.stars) ?? 0,
    forks: asNumber(raw.forks) ?? 0,
    watchers: asNumber(raw.watchers) ?? 0,
    openIssues: asNumber(raw.openIssues) ?? asNumber(raw.open_issues) ?? 0,
    language,
  };
}

export function parsePulseCounts(raw: unknown): RepositoryPulseCounts | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    issuesOpened: asNumber(raw.issuesOpened) ?? asNumber(raw.issues_opened) ?? 0,
    issuesClosed: asNumber(raw.issuesClosed) ?? asNumber(raw.issues_closed) ?? 0,
    issuesOpen: asNumber(raw.issuesOpen) ?? asNumber(raw.issues_open) ?? 0,
    pullRequestsOpened: asNumber(raw.pullRequestsOpened) ?? asNumber(raw.pull_requests_opened) ?? 0,
    pullRequestsMerged: asNumber(raw.pullRequestsMerged) ?? asNumber(raw.pull_requests_merged) ?? 0,
    pullRequestsClosed: asNumber(raw.pullRequestsClosed) ?? asNumber(raw.pull_requests_closed) ?? 0,
    pullRequestsOpen: asNumber(raw.pullRequestsOpen) ?? asNumber(raw.pull_requests_open) ?? 0,
  };
}

export function parseActivityFeedResponse(raw: unknown): ActivityFeedResult {
  if (!isRecord(raw)) return { items: [], signedIn: true, truncated: false };
  const list = Array.isArray(raw.items) ? raw.items : [];
  const now = Date.now();
  const items: RecentActivityItem[] = [];
  for (const [index, entry] of list.entries()) {
    if (!isRecord(entry)) continue;
    const title = asString(entry.title);
    if (!title) continue;
    const timestamp = normalizeTimestamp(entry.timestamp ?? entry.createdAt ?? entry.created_at, now - index);
    const sourceRaw = asString(entry.source);
    const item: RecentActivityItem = {
      id: asString(entry.id) ?? `activity-${index}-${timestamp}`,
      title,
      detail: asString(entry.detail) ?? '',
      kind: normalizeKind(entry.kind),
      timestamp,
    };
    const actor = asString(entry.actor);
    const repo = asString(entry.repo);
    const url = asString(entry.url);
    if (actor) item.actor = actor;
    if (repo) item.repo = repo;
    if (url) item.url = url;
    if (sourceRaw === 'github' || sourceRaw === 'local') item.source = sourceRaw;
    items.push(item);
  }
  const reason = asString(raw.reason);
  return {
    items,
    signedIn: raw.signedIn !== false,
    ...(reason ? { reason } : {}),
    truncated: raw.truncated === true,
  };
}

export function parseRepositoryActivityResponse(raw: unknown, fallbackPeriod: string): RepositoryActivityResult {
  if (!isRecord(raw)) {
    return { points: [], total: 0, period: fallbackPeriod, signedIn: true, error: 'Unexpected response from the backend.' };
  }
  const stats = isRecord(raw.stats) ? raw.stats : {};
  const points = chartPointsFromBuckets(stats.commitBuckets ?? stats.commit_buckets);
  const total = Math.max(0, Math.floor(asNumber(stats.commits) ?? points.reduce((sum, point) => sum + point.value, 0)));
  const reason = asString(raw.reason);
  const repository = parseRepositorySnapshot(raw.repository);
  const counts = parsePulseCounts(stats);
  return {
    points,
    total,
    period: asString(raw.period) ?? fallbackPeriod,
    signedIn: raw.signedIn !== false,
    ...(reason ? { reason } : {}),
    ...(raw.partial === true ? { partial: true } : {}),
    ...(repository ? { repository } : {}),
    ...(counts ? { counts } : {}),
  };
}

export async function loadRepositoryActivity(
  owner: string | undefined,
  repo: string | undefined,
  signal?: AbortSignal,
  period = '6m',
): Promise<RepositoryActivityResult> {
  if (!owner || !repo) {
    return { points: [], total: 0, period, signedIn: true };
  }
  try {
    const response = await wsInvoke<unknown>(
      'repo_pulse',
      { owner, repo, period },
      { signal, timeoutMs: 15000, queueIfDisconnected: false },
    );
    return parseRepositoryActivityResponse(response, period);
  } catch (error) {
    return { points: [], total: 0, period, signedIn: true, error: errorMessage(error) };
  }
}

export async function loadActivityFeed(
  repo: string | undefined,
  limit: number | undefined,
  signal?: AbortSignal,
): Promise<ActivityFeedResult> {
  const params: Record<string, unknown> = {};
  if (repo) params.repo = repo;
  if (limit !== undefined) params.limit = limit;
  try {
    const response = await wsInvoke<unknown>('activity_feed', params, {
      signal,
      timeoutMs: 15000,
      queueIfDisconnected: false,
    });
    return parseActivityFeedResponse(response);
  } catch (error) {
    return { items: [], signedIn: true, error: errorMessage(error), truncated: false };
  }
}
