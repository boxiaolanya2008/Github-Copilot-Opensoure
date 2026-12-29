import { invoke } from '@/lib/transport';
import type { ActivityDayGroup, ActivityEntry, ActivityFeedResult, ActivityKind, ActivityTone } from './types';

interface ActivityScope {
  owner?: string;
  repo?: string;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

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

function validTimestamp(value: unknown): string | null {
  const raw = asString(value);
  if (!raw) return null;
  const time = Date.parse(raw);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

function mapPullEntries(payload: unknown, repoFallback: string | null): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  for (const raw of collectList(payload, ['items', 'pullRequests', 'pulls', 'results'])) {
    const record = asRecord(raw);
    if (!record) continue;
    const title = asString(record.title) ?? 'Untitled pull request';
    const number = asNumber(record.number);
    const state = (asString(record.state) ?? 'open').toLowerCase();
    const merged = record.merged === true || record.mergedAt != null || state === 'merged';
    const timestamp = validTimestamp(record.mergedAt) ?? validTimestamp(record.updatedAt) ?? validTimestamp(record.createdAt);
    if (!timestamp) continue;
    const repo = asString(record.repo) ?? asString(record.repoId) ?? repoFallback;
    const tone: ActivityTone = merged ? 'purple' : state === 'closed' ? 'danger' : 'success';
    entries.push({
      id: `pr-${asString(record.id) ?? number ?? timestamp}-${number ?? entries.length}`,
      kind: 'pull_request',
      title,
      detail: merged ? 'Merged pull request' : state === 'closed' ? 'Closed pull request' : 'Opened pull request',
      actor: actorName(record.author ?? record.user),
      repo,
      reference: number != null ? `#${number}` : null,
      timestamp,
      tone,
    });
  }
  return entries;
}

function mapIssueEntries(payload: unknown, repoFallback: string | null): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  for (const raw of collectList(payload, ['items', 'issues', 'results'])) {
    const record = asRecord(raw);
    if (!record) continue;
    const title = asString(record.title) ?? 'Untitled issue';
    const number = asNumber(record.number);
    const state = (asString(record.state) ?? 'open').toLowerCase();
    const closedAt = validTimestamp(record.closedAt);
    const timestamp = state === 'closed' ? closedAt ?? validTimestamp(record.updatedAt) : validTimestamp(record.createdAt) ?? validTimestamp(record.updatedAt);
    if (!timestamp) continue;
    const repo = asString(record.repo) ?? asString(record.repoId) ?? repoFallback;
    entries.push({
      id: `issue-${asString(record.id) ?? number ?? timestamp}`,
      kind: 'issue',
      title,
      detail: state === 'closed' ? 'Closed issue' : 'Opened issue',
      actor: actorName(record.author ?? record.user),
      repo,
      reference: number != null ? `#${number}` : null,
      timestamp,
      tone: state === 'closed' ? 'danger' : 'success',
    });
  }
  return entries;
}

function mapCommitEntries(payload: unknown, repoFallback: string | null): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  for (const raw of collectList(payload, ['commits', 'items', 'results'])) {
    const record = asRecord(raw);
    if (!record) continue;
    const message = asString(record.message) ?? 'Commit';
    const sha = asString(record.sha) ?? asString(record.id) ?? '';
    const timestamp = validTimestamp(record.committedAt) ?? validTimestamp(record.authoredAt) ?? validTimestamp(record.date);
    if (!timestamp) continue;
    const repoOwner = asString(record.owner);
    const repoName = asString(record.name);
    const repo = repoFallback ?? (repoOwner && repoName ? `${repoOwner}/${repoName}` : null);
    entries.push({
      id: `commit-${sha || timestamp}-${entries.length}`,
      kind: 'commit',
      title: message.split('\n')[0],
      detail: 'Committed to repository',
      actor: actorName(record.author ?? record.committer),
      repo,
      reference: sha ? shortSha(sha) : null,
      timestamp,
      tone: 'neutral',
    });
  }
  return entries;
}

function mapSessionEntries(payload: unknown): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  const sessions = collectList(payload, ['sessions', 'items', 'results']);
  for (const raw of sessions) {
    const record = asRecord(raw);
    if (!record) continue;
    const timestamp = validTimestamp(record.updatedAt) ?? validTimestamp(record.createdAt);
    if (!timestamp) continue;
    const status = asString(record.status) ?? 'idle';
    const model = asString(record.model);
    entries.push({
      id: `session-${asString(record.id) ?? entries.length}`,
      kind: 'session',
      title: asString(record.title) ?? 'Untitled session',
      detail: model ? `Session · ${status} · ${model}` : `Session · ${status}`,
      actor: 'You',
      repo: asString(record.repoId),
      reference: null,
      timestamp,
      tone: 'accent',
    });
  }
  return entries;
}

function buildDemoEntries(now = Date.now()): ActivityEntry[] {
  const iso = (offsetMs: number): string => new Date(now - offsetMs).toISOString();
  return [
    {
      id: 'demo-session-1',
      kind: 'session',
      title: 'Add pagination to repository search results',
      detail: 'Session · working · claude-sonnet-4.5',
      actor: 'You',
      repo: 'octocat/hello-world',
      reference: null,
      timestamp: iso(12 * MINUTE),
      tone: 'accent',
    },
    {
      id: 'demo-pr-482',
      kind: 'pull_request',
      title: 'Fix flaky login redirect test',
      detail: 'Merged pull request',
      actor: 'mona',
      repo: 'octocat/hello-world',
      reference: '#482',
      timestamp: iso(48 * MINUTE),
      tone: 'purple',
    },
    {
      id: 'demo-commit-1',
      kind: 'commit',
      title: 'Refactor scheduler to use idle callbacks',
      detail: 'Committed to repository',
      actor: 'octocat',
      repo: 'octocat/hello-world',
      reference: '9f3c2ab',
      timestamp: iso(2 * HOUR),
      tone: 'neutral',
    },
    {
      id: 'demo-issue-128',
      kind: 'issue',
      title: 'Keyboard focus lost after closing diff review',
      detail: 'Opened issue',
      actor: 'sarah-gh',
      repo: 'octocat/hello-world',
      reference: '#128',
      timestamp: iso(5 * HOUR),
      tone: 'success',
    },
    {
      id: 'demo-pr-481',
      kind: 'pull_request',
      title: 'Expose security alert filters in sidebar',
      detail: 'Opened pull request',
      actor: 'hubot',
      repo: 'octocat/hello-world',
      reference: '#481',
      timestamp: iso(8 * HOUR),
      tone: 'success',
    },
    {
      id: 'demo-session-2',
      kind: 'session',
      title: 'Investigate cache invalidation on reconnect',
      detail: 'Session · done · gpt-5',
      actor: 'You',
      repo: null,
      reference: null,
      timestamp: iso(26 * HOUR),
      tone: 'accent',
    },
    {
      id: 'demo-pr-479',
      kind: 'pull_request',
      title: 'Regenerate lockfile for Node 24',
      detail: 'Merged pull request',
      actor: 'dependabot[bot]',
      repo: 'octocat/Spoon-Knife',
      reference: '#479',
      timestamp: iso(30 * HOUR),
      tone: 'purple',
    },
    {
      id: 'demo-issue-127',
      kind: 'issue',
      title: 'Pulse page ignores monthly range',
      detail: 'Closed issue',
      actor: 'kenji-dev',
      repo: 'octocat/hello-world',
      reference: '#127',
      timestamp: iso(34 * HOUR),
      tone: 'danger',
    },
    {
      id: 'demo-commit-2',
      kind: 'commit',
      title: 'Update contribution graph colors for dark theme',
      detail: 'Committed to repository',
      actor: 'mona',
      repo: 'octocat/Spoon-Knife',
      reference: '3b1e7d0',
      timestamp: iso(40 * HOUR),
      tone: 'neutral',
    },
    {
      id: 'demo-session-3',
      kind: 'session',
      title: 'Draft release notes for desktop 0.4',
      detail: 'Session · idle · o4-mini',
      actor: 'You',
      repo: null,
      reference: null,
      timestamp: iso(72 * HOUR),
      tone: 'accent',
    },
    {
      id: 'demo-security-1',
      kind: 'issue',
      title: 'Bump braces to 3.0.3 in dashboard package',
      detail: 'Closed issue',
      actor: 'dependabot[bot]',
      repo: 'octocat/hello-world',
      reference: '#124',
      timestamp: iso(76 * HOUR),
      tone: 'danger',
    },
    {
      id: 'demo-pr-474',
      kind: 'pull_request',
      title: 'Add keyboard shortcuts to activity ticker',
      detail: 'Merged pull request',
      actor: 'a11y-marta',
      repo: 'octocat/hello-world',
      reference: '#474',
      timestamp: iso(80 * HOUR),
      tone: 'purple',
    },
    {
      id: 'demo-commit-3',
      kind: 'commit',
      title: 'Seed demo fixtures for security alerts',
      detail: 'Committed to repository',
      actor: 'octocat',
      repo: 'octocat/hello-world',
      reference: 'c4d92e1',
      timestamp: iso(6 * 24 * HOUR),
      tone: 'neutral',
    },
    {
      id: 'demo-issue-120',
      kind: 'issue',
      title: 'Support repository-scoped pulse views',
      detail: 'Opened issue',
      actor: 'mona',
      repo: 'octocat/hello-world',
      reference: '#120',
      timestamp: iso(7 * 24 * HOUR),
      tone: 'success',
    },
  ];
}

function sortEntries(entries: ActivityEntry[]): ActivityEntry[] {
  return [...entries].sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp));
}

async function settleEntries<T>(loader: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await loader() };
  } catch {
    return { ok: false };
  }
}

export async function loadActivityFeed(scope: ActivityScope = {}): Promise<ActivityFeedResult> {
  const owner = scope.owner ?? null;
  const repo = scope.repo ?? null;
  const repoSlug = owner && repo ? `${owner}/${repo}` : null;
  const failedSources: ActivityKind[] = [];

  const [sessionsResult, pullsResult, issuesResult, commitsResult] = await Promise.all([
    settleEntries(() => invoke<unknown>('sessions.list')),
    settleEntries(() => invoke<unknown>('pulls.list', repoSlug ? { repo: repoSlug } : {})),
    settleEntries(() => invoke<unknown>('issues.list', repoSlug ? { repo: repoSlug } : {})),
    settleEntries(() =>
      invoke<unknown>('repos.commits', owner && repo ? { owner, name: repo, limit: 30 } : { limit: 30 }),
    ),
  ]);

  const entries: ActivityEntry[] = [];
  if (sessionsResult.ok) entries.push(...mapSessionEntries(sessionsResult.value));
  else failedSources.push('session');
  if (pullsResult.ok) entries.push(...mapPullEntries(pullsResult.value, repoSlug));
  else failedSources.push('pull_request');
  if (issuesResult.ok) entries.push(...mapIssueEntries(issuesResult.value, repoSlug));
  else failedSources.push('issue');
  if (commitsResult.ok) entries.push(...mapCommitEntries(commitsResult.value, repoSlug));
  else failedSources.push('commit');

  if (entries.length === 0) {
    return { entries: sortEntries(buildDemoEntries()), source: 'demo', failedSources };
  }
  return { entries: sortEntries(entries), source: 'live', failedSources };
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function dayLabel(dayStart: number, now: Date): string {
  const todayStart = startOfDay(now);
  const deltaDays = Math.round((todayStart - dayStart) / 86_400_000);
  if (deltaDays === 0) return 'Today';
  if (deltaDays === 1) return 'Yesterday';
  return new Date(dayStart).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function groupActivityByDay(entries: ActivityEntry[], now = new Date()): ActivityDayGroup[] {
  const groups = new Map<number, ActivityEntry[]>();
  for (const entry of sortEntries(entries)) {
    const time = Date.parse(entry.timestamp);
    const day = Number.isNaN(time) ? startOfDay(now) : startOfDay(new Date(time));
    const bucket = groups.get(day);
    if (bucket) bucket.push(entry);
    else groups.set(day, [entry]);
  }
  return [...groups.entries()]
    .sort((left, right) => right[0] - left[0])
    .map(([day, dayEntries]) => {
      const date = new Date(day);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      return { key, label: dayLabel(day, now), entries: dayEntries };
    });
}

export function demoActivityEntries(): ActivityEntry[] {
  return sortEntries(buildDemoEntries());
}
