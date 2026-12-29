import { invoke } from '@/lib/transport';
import {
  PULSE_PERIOD_DAYS,
  type PulseContributor,
  type PulseMergedPull,
  type PulsePeriod,
  type PulseSourceKind,
  type PulseStats,
  type PulseSummary,
} from './types';

export interface PulseScope {
  owner?: string;
  repo?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function collectList(payload: unknown, keys: string[]): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  if (!record) return [];
  for (const key of keys) {
    const candidate = record[key];
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

function actorName(value: unknown): string {
  const direct = asString(value);
  if (direct) return direct;
  const record = asRecord(value);
  if (!record) return 'unknown';
  return asString(record.login) ?? asString(record.name) ?? 'unknown';
}

function parseTime(value: unknown): number | null {
  const raw = asString(value);
  if (!raw) return null;
  const time = Date.parse(raw);
  return Number.isNaN(time) ? null : time;
}

interface PullRecord {
  id: string;
  number: number | null;
  title: string;
  author: string;
  state: string;
  mergedAt: number | null;
  createdAt: number | null;
}

function parsePulls(payload: unknown): PullRecord[] {
  const pulls: PullRecord[] = [];
  for (const raw of collectList(payload, ['items', 'pullRequests', 'pulls', 'results'])) {
    const record = asRecord(raw);
    if (!record) continue;
    const state = (asString(record.state) ?? 'open').toLowerCase();
    const mergedTime = parseTime(record.mergedAt);
    const merged = record.merged === true || mergedTime != null || state === 'merged';
    pulls.push({
      id: asString(record.id) ?? `pr-${asNumber(record.number) ?? pulls.length}`,
      number: asNumber(record.number),
      title: asString(record.title) ?? 'Untitled pull request',
      author: actorName(record.author ?? record.user),
      state: merged ? 'merged' : state,
      mergedAt: merged ? mergedTime ?? parseTime(record.updatedAt) ?? parseTime(record.createdAt) : null,
      createdAt: parseTime(record.createdAt),
    });
  }
  return pulls;
}

interface IssueRecord {
  state: string;
  createdAt: number | null;
  closedAt: number | null;
}

function parseIssues(payload: unknown): IssueRecord[] {
  const issues: IssueRecord[] = [];
  for (const raw of collectList(payload, ['items', 'issues', 'results'])) {
    const record = asRecord(raw);
    if (!record) continue;
    const state = (asString(record.state) ?? 'open').toLowerCase();
    const created = parseTime(record.createdAt);
    const closed = parseTime(record.closedAt) ?? (state === 'closed' ? parseTime(record.updatedAt) ?? created : null);
    issues.push({ state, createdAt: created, closedAt: state === 'closed' ? closed : null });
  }
  return issues;
}

interface CommitRecord {
  author: string;
  time: number | null;
}

function parseCommits(payload: unknown): CommitRecord[] {
  const commits: CommitRecord[] = [];
  for (const raw of collectList(payload, ['commits', 'items', 'results'])) {
    const record = asRecord(raw);
    if (!record) continue;
    commits.push({
      author: actorName(record.author ?? record.committer),
      time: parseTime(record.committedAt) ?? parseTime(record.authoredAt) ?? parseTime(record.date),
    });
  }
  return commits;
}

const CONTRIBUTOR_POOL = [
  'octocat',
  'mona',
  'hubot',
  'copilot-swe-agent',
  'sarah-gh',
  'kenji-dev',
  'a11y-marta',
  'dependabot[bot]',
];

const DEMO_MERGED_TITLES = [
  'Fix flaky login redirect test',
  'Add pagination to repository search results',
  'Expose security alert filters in sidebar',
  'Refactor scheduler to use idle callbacks',
  'Update contribution graph colors for dark theme',
  'Add keyboard shortcuts to activity ticker',
  'Tighten validation for workspace settings',
  'Reduce bundle size of dashboard widgets',
  'Show partial failures in pulse overview',
  'Cache repository tree between route transitions',
];

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state += 0x6d2b79f5;
    let result = state;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function buildDemoSummary(period: PulsePeriod, repoLabel: string, now = Date.now()): PulseSummary {
  const days = PULSE_PERIOD_DAYS[period];
  const scale = period === 'week' ? 1 : 4;
  const random = createSeededRandom(hashSeed(`${repoLabel}:${period}`));
  const between = (min: number, max: number): number => min + Math.floor(random() * (max - min + 1));

  const stats: PulseStats = {
    mergedPullRequests: between(5, 11) * scale - (scale > 1 ? between(0, 4) : 0),
    openedPullRequests: between(4, 9) * scale - (scale > 1 ? between(0, 3) : 0),
    openedIssues: between(3, 8) * scale - (scale > 1 ? between(0, 2) : 0),
    closedIssues: between(2, 7) * scale - (scale > 1 ? between(0, 2) : 0),
    commits: between(16, 36) * scale - (scale > 1 ? between(0, 10) : 0),
  };

  const contributorCount = Math.min(CONTRIBUTOR_POOL.length, period === 'week' ? between(4, 6) : between(6, 8));
  const contributors: PulseContributor[] = CONTRIBUTOR_POOL.slice(0, contributorCount)
    .map((login, index) => {
      const weight = Math.max(1, contributorCount - index);
      return { login, commits: Math.max(1, between(1, weight * 4 + 2) * (period === 'week' ? 1 : between(2, 4))) };
    })
    .sort((left, right) => right.commits - left.commits);

  const recentMergedPulls: PulseMergedPull[] = Array.from({ length: Math.min(5, stats.mergedPullRequests) }, (_, index) => ({
    id: `demo-pulse-pr-${index}`,
    number: 470 + between(1, 30),
    title: DEMO_MERGED_TITLES[(index + Math.floor(random() * DEMO_MERGED_TITLES.length)) % DEMO_MERGED_TITLES.length],
    author: CONTRIBUTOR_POOL[between(0, contributorCount - 1)],
    mergedAt: new Date(now - Math.floor((index + 1) * (days / 6)) * DAY_MS).toISOString(),
  }));

  return {
    period,
    rangeStart: new Date(now - days * DAY_MS).toISOString(),
    rangeEnd: new Date(now).toISOString(),
    stats,
    contributors,
    recentMergedPulls,
    source: 'demo',
    failedSources: [],
  };
}

async function settle<T>(loader: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await loader() };
  } catch {
    return { ok: false };
  }
}

export async function loadPulseSummary(scope: PulseScope, period: PulsePeriod): Promise<PulseSummary> {
  const owner = scope.owner ?? null;
  const repo = scope.repo ?? null;
  const repoSlug = owner && repo ? `${owner}/${repo}` : null;
  const now = Date.now();
  const windowMs = PULSE_PERIOD_DAYS[period] * DAY_MS;
  const cutoff = now - windowMs;
  const failedSources: PulseSourceKind[] = [];

  const [pullsResult, issuesResult, commitsResult] = await Promise.all([
    settle(() => invoke<unknown>('pulls.list', repoSlug ? { repo: repoSlug } : {})),
    settle(() => invoke<unknown>('issues.list', repoSlug ? { repo: repoSlug } : {})),
    settle(() => invoke<unknown>('repos.commits', owner && repo ? { owner, name: repo, limit: 100 } : { limit: 100 })),
  ]);

  const inWindow = (time: number | null): time is number => time != null && time >= cutoff && time <= now;

  let mergedPulls: PullRecord[] = [];
  let openedPullRequests = 0;
  if (pullsResult.ok) {
    const pulls = parsePulls(pullsResult.value);
    mergedPulls = pulls.filter((pull) => inWindow(pull.mergedAt));
    openedPullRequests = pulls.filter((pull) => inWindow(pull.createdAt)).length;
  } else {
    failedSources.push('pull_request');
  }

  let openedIssues = 0;
  let closedIssues = 0;
  if (issuesResult.ok) {
    const issues = parseIssues(issuesResult.value);
    openedIssues = issues.filter((issue) => inWindow(issue.createdAt)).length;
    closedIssues = issues.filter((issue) => issue.state === 'closed' && inWindow(issue.closedAt)).length;
  } else {
    failedSources.push('issue');
  }

  let commitCount = 0;
  const contributorCounts = new Map<string, number>();
  if (commitsResult.ok) {
    const commits = parseCommits(commitsResult.value);
    for (const commit of commits) {
      if (!inWindow(commit.time)) continue;
      commitCount += 1;
      contributorCounts.set(commit.author, (contributorCounts.get(commit.author) ?? 0) + 1);
    }
  } else {
    failedSources.push('commit');
  }

  const stats: PulseStats = {
    mergedPullRequests: mergedPulls.length,
    openedPullRequests,
    openedIssues,
    closedIssues,
    commits: commitCount,
  };
  const totalActivity =
    stats.mergedPullRequests + stats.openedPullRequests + stats.openedIssues + stats.closedIssues + stats.commits;

  if (totalActivity === 0) {
    const fallback = buildDemoSummary(period, repoSlug ?? 'workspace', now);
    return { ...fallback, failedSources };
  }

  const contributors: PulseContributor[] = [...contributorCounts.entries()]
    .map(([login, commits]) => ({ login, commits }))
    .sort((left, right) => right.commits - left.commits)
    .slice(0, 8);

  const recentMergedPulls: PulseMergedPull[] = [...mergedPulls]
    .sort((left, right) => (right.mergedAt ?? 0) - (left.mergedAt ?? 0))
    .slice(0, 5)
    .map((pull) => ({
      id: pull.id,
      number: pull.number,
      title: pull.title,
      author: pull.author,
      mergedAt: new Date(pull.mergedAt ?? now).toISOString(),
    }));

  return {
    period,
    rangeStart: new Date(cutoff).toISOString(),
    rangeEnd: new Date(now).toISOString(),
    stats,
    contributors,
    recentMergedPulls,
    source: 'live',
    failedSources,
  };
}

export function createDemoPulseSummary(period: PulsePeriod, repoLabel = 'octocat/hello-world'): PulseSummary {
  return buildDemoSummary(period, repoLabel);
}
