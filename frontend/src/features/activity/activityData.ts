import { wsInvoke } from '@/protocol/client';
import { formatMonthDayRange } from './formatRelativeTime';

export interface ActivityWeek {
  week: number;
  days: number[];
  total: number;
}

export interface ActivityChartPoint {
  label: string;
  timestamp: number;
  value: number;
}

const DAY_SECONDS = 86400;
const WEEKS_SHOWN = 26;

export function buildActivityChartPoints(weeks: ActivityWeek[], nowSeconds: number): ActivityChartPoint[] {
  return weeks
    .slice(-WEEKS_SHOWN)
    .filter((week) => week.week < nowSeconds)
    .map((week) => {
      const endDay = Math.min(week.week + (week.days.length - 1) * DAY_SECONDS, nowSeconds - DAY_SECONDS);
      const label = formatMonthDayRange(week.week * 1000, endDay * 1000);
      const value =
        week.week + week.days.length * DAY_SECONDS <= nowSeconds
          ? week.total
          : week.days.reduce((sum, count, index) => (week.week + index * DAY_SECONDS < nowSeconds ? sum + count : sum), 0);
      return { label, timestamp: week.week * 1000, value };
    });
}

export type RepositoryActivityState =
  | { status: 'processing' }
  | { status: 'error'; error: string }
  | { status: 'ready'; weeks: ActivityWeek[] };

export type RecentActivityKind = 'commit' | 'issue' | 'pull_request' | 'session' | 'release';

export interface RecentActivityItem {
  id: string;
  title: string;
  detail: string;
  kind: RecentActivityKind;
  timestamp: number;
}

export interface RepositoryActivityResult {
  activity: RepositoryActivityState;
  source: 'backend' | 'demo';
}

export interface RecentActivityResult {
  items: RecentActivityItem[];
  source: 'backend' | 'demo';
}

const WEEK_SECONDS = 7 * 86400;
const DAYS_PER_WEEK = 7;

function weekStartSeconds(nowMs: number): number {
  const daySeconds = Math.floor(nowMs / 1000 / 86400) * 86400;
  return daySeconds - ((new Date(daySeconds * 1000).getUTCDay() + 6) % 7) * 86400;
}

function demoWeekCount(weekIndex: number): number[] {
  const seed = (weekIndex * 9301 + 49297) % 233280;
  const active = (seed % 9) !== 0;
  if (!active) return new Array<number>(DAYS_PER_WEEK).fill(0);
  return Array.from({ length: DAYS_PER_WEEK }, (_value, dayIndex) => {
    const mixed = (seed * (dayIndex + 3) + weekIndex * 17 + dayIndex * 41) % 100;
    if (mixed < 35) return 0;
    if (mixed < 68) return 1 + (mixed % 3);
    if (mixed < 90) return 3 + (mixed % 5);
    return 8 + (mixed % 9);
  });
}

export function demoActivityWeeks(nowMs: number = Date.now()): ActivityWeek[] {
  const currentWeek = weekStartSeconds(nowMs);
  return Array.from({ length: WEEKS_SHOWN }, (_value, index) => {
    const week = currentWeek - (WEEKS_SHOWN - 1 - index) * WEEK_SECONDS;
    const days = demoWeekCount(index);
    return { week, days, total: days.reduce((sum, count) => sum + count, 0) };
  });
}

function normalizeWeeks(raw: unknown): ActivityWeek[] {
  if (!Array.isArray(raw)) return [];
  const weeks: ActivityWeek[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const week = Number(record.week);
    if (!Number.isFinite(week) || week <= 0) continue;
    const days = Array.isArray(record.days) ? record.days.map((value) => Math.max(0, Number(value) || 0)) : [];
    const total = Number.isFinite(Number(record.total)) ? Number(record.total) : days.reduce((sum, count) => sum + count, 0);
    weeks.push({ week, days, total });
  }
  return weeks.sort((a, b) => a.week - b.week);
}

export async function loadRepositoryActivity(
  owner: string | undefined,
  repo: string | undefined,
  signal?: AbortSignal,
): Promise<RepositoryActivityResult> {
  if (owner && repo) {
    try {
      const metadata = await wsInvoke<{
        activity?: { status?: string; weeks?: unknown; error?: string };
      }>('get_repository_metadata', { owner, repo }, { signal, timeoutMs: 5000, queueIfDisconnected: false });
      if (metadata?.activity?.status === 'processing') {
        return { activity: { status: 'processing' }, source: 'backend' };
      }
      if (metadata?.activity?.status === 'error') {
        return { activity: { status: 'error', error: metadata.activity.error ?? 'Repository activity is unavailable.' }, source: 'backend' };
      }
      const weeks = normalizeWeeks(metadata?.activity?.weeks);
      if (weeks.length > 0 && weeks.some((week) => week.total > 0)) {
        return { activity: { status: 'ready', weeks }, source: 'backend' };
      }
    } catch {
      return { activity: { status: 'ready', weeks: demoActivityWeeks() }, source: 'demo' };
    }
  }
  return { activity: { status: 'ready', weeks: demoActivityWeeks() }, source: 'demo' };
}

const DEMO_ACTIVITY_TEMPLATES: Array<{ title: string; detail: string; kind: RecentActivityKind; minutesAgo: number }> = [
  { title: 'Add dashboard widget layout persistence', detail: 'octo-org/copilot-desktop', kind: 'commit', minutesAgo: 38 },
  { title: 'Fix WebSocket reconnect backoff', detail: 'octo-org/copilot-core · #476', kind: 'pull_request', minutesAgo: 95 },
  { title: 'Dashboard columns overflow when five columns are added', detail: 'octo-org/copilot-web · #311', kind: 'issue', minutesAgo: 240 },
  { title: 'Restore saved widget layout after the app reconnects', detail: 'Session · 12 tool calls', kind: 'session', minutesAgo: 420 },
  { title: 'v2.4.0', detail: 'octo-org/copilot-desktop', kind: 'release', minutesAgo: 1500 },
  { title: 'Handle empty security alert filters', detail: 'octo-org/copilot-desktop', kind: 'commit', minutesAgo: 2880 },
];

export function demoRecentActivity(owner?: string, repo?: string): RecentActivityItem[] {
  const now = Date.now();
  const scope = owner && repo ? `${owner}/${repo}` : undefined;
  return DEMO_ACTIVITY_TEMPLATES.map((template, index) => ({
    id: `demo-activity-${index}`,
    title: template.title,
    detail: template.kind === 'commit' && scope ? scope : template.detail,
    kind: template.kind,
    timestamp: now - template.minutesAgo * 60 * 1000,
  }));
}

function parseActivityItems(raw: unknown): RecentActivityItem[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>).items ?? (raw as Record<string, unknown>).activity ?? (raw as Record<string, unknown>).entries
      : null;
  if (!Array.isArray(list)) return [];
  const items: RecentActivityItem[] = [];
  for (const [index, entry] of list.entries()) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const title = typeof record.title === 'string' ? record.title : typeof record.name === 'string' ? record.name : '';
    if (!title) continue;
    const rawKind = String(record.kind ?? record.type ?? 'commit');
    const kind: RecentActivityKind =
      rawKind === 'issue' ? 'issue' : rawKind === 'pr' || rawKind === 'pull_request' ? 'pull_request' : rawKind === 'session' ? 'session' : rawKind === 'release' ? 'release' : 'commit';
    const rawTime = record.timestamp ?? record.createdAt ?? record.created_at ?? record.updatedAt;
    const parsedTime = typeof rawTime === 'number' ? rawTime : typeof rawTime === 'string' ? Date.parse(rawTime) : NaN;
    const detail = typeof record.detail === 'string' ? record.detail : typeof record.description === 'string' ? record.description : typeof record.repoFullName === 'string' ? record.repoFullName : '';
    items.push({
      id: typeof record.id === 'string' ? record.id : `activity-${index}`,
      title,
      detail,
      kind,
      timestamp: Number.isFinite(parsedTime) ? parsedTime : Date.now() - index * 60 * 1000,
    });
  }
  return items;
}

export async function loadRecentActivity(owner?: string, repo?: string, signal?: AbortSignal): Promise<RecentActivityResult> {
  try {
    const response = await wsInvoke<unknown>(
      'list_activity',
      owner && repo ? { owner, repo } : {},
      { signal, timeoutMs: 4000, queueIfDisconnected: false },
    );
    const items = parseActivityItems(response);
    if (items.length > 0) return { items, source: 'backend' };
  } catch {
    return { items: demoRecentActivity(owner, repo), source: 'demo' };
  }
  return { items: demoRecentActivity(owner, repo), source: 'demo' };
}
