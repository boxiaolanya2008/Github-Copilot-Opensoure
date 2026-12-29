import { wsInvoke } from '@/protocol/client';
import {
  chartPointsFromBuckets,
  parsePulseCounts,
  parseRepositorySnapshot,
  type ActivityChartPoint,
  type RepositoryPulseCounts,
  type RepositorySummarySnapshot,
} from '@/features/activity/activityData';

export type PulseWidgetKind = 'issues' | 'pull-requests' | 'code-scanning' | 'repository-activity';

export interface PulseWidget {
  id: string;
  kind: PulseWidgetKind;
}

export interface PulseView {
  id: string;
  name: string;
  widgets: PulseWidget[];
}

export interface PulseWidgetCatalogEntry {
  kind: PulseWidgetKind;
  label: string;
}

export const PULSE_WIDGET_CATALOG: readonly PulseWidgetCatalogEntry[] = [
  { kind: 'issues', label: 'Issues' },
  { kind: 'pull-requests', label: 'Pull requests' },
  { kind: 'code-scanning', label: 'Code scanning' },
  { kind: 'repository-activity', label: 'Repository activity' },
];

export interface PulseListItem {
  id: string;
  number: number;
  title: string;
  state: string;
  repoFullName: string;
  authorLogin: string;
  updatedAt?: string;
}

export interface PulseReason {
  section: string;
  code: string;
  message: string;
}

export interface PulseData {
  signedIn: boolean;
  error?: string;
  reason?: string;
  partial: boolean;
  truncated: boolean;
  repository?: RepositorySummarySnapshot;
  counts?: RepositoryPulseCounts;
  points: ActivityChartPoint[];
  activityTotal: number;
  issues: PulseListItem[];
  pullRequests: PulseListItem[];
  reasons: PulseReason[];
}

export const PULSE_PERIOD = '30d';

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

function emptyPulseData(overrides: Partial<PulseData> = {}): PulseData {
  return {
    signedIn: true,
    partial: false,
    truncated: false,
    points: [],
    activityTotal: 0,
    issues: [],
    pullRequests: [],
    reasons: [],
    ...overrides,
  };
}

function parsePulseList(raw: unknown, repoFullName: string): PulseListItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PulseListItem[] = [];
  for (const [index, entry] of raw.entries()) {
    if (!isRecord(entry)) continue;
    const number = asNumber(entry.number);
    const title = asString(entry.title);
    if (number === undefined || !title) continue;
    const itemRepo = asString(entry.repoFullName) ?? asString(entry.repo_full_name) ?? repoFullName;
    const updated = asString(entry.updatedAt) ?? asString(entry.updated_at);
    items.push({
      id: `${itemRepo}#${number}`,
      number,
      title,
      state: asString(entry.state) ?? 'open',
      repoFullName: itemRepo,
      authorLogin: asString(entry.author) ?? '',
      ...(updated ? { updatedAt: updated } : {}),
    });
  }
  return items;
}

function parseReasons(raw: unknown): PulseReason[] {
  if (!Array.isArray(raw)) return [];
  const reasons: PulseReason[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const message = asString(entry.message);
    if (!message) continue;
    reasons.push({
      section: asString(entry.section) ?? 'repository',
      code: asString(entry.code) ?? 'error',
      message,
    });
  }
  return reasons;
}

export function parsePulseResponse(raw: unknown, fallbackRepoFullName: string): PulseData {
  if (!isRecord(raw)) {
    return emptyPulseData({ error: 'Unexpected response from the backend.' });
  }
  const stats = isRecord(raw.stats) ? raw.stats : {};
  const points = chartPointsFromBuckets(stats.commitBuckets ?? stats.commit_buckets);
  const fallbackTotal = points.reduce((sum, point) => sum + point.value, 0);
  const activityTotal = Math.max(0, Math.floor(asNumber(stats.commits) ?? fallbackTotal));
  const repository = parseRepositorySnapshot(raw.repository);
  const counts = parsePulseCounts(stats);
  const repoFullName = repository?.fullName ?? fallbackRepoFullName;
  const reason = asString(raw.reason);
  return emptyPulseData({
    signedIn: raw.signedIn !== false,
    ...(reason ? { reason } : {}),
    partial: raw.partial === true,
    truncated: raw.truncated === true,
    ...(repository ? { repository } : {}),
    ...(counts ? { counts } : {}),
    points,
    activityTotal,
    issues: parsePulseList(raw.issues, repoFullName),
    pullRequests: parsePulseList(raw.pullRequests ?? raw.pull_requests, repoFullName),
    reasons: parseReasons(raw.reasons),
  });
}

export async function loadPulseData(owner?: string, repo?: string, signal?: AbortSignal): Promise<PulseData> {
  if (!owner || !repo) return emptyPulseData();
  try {
    const response = await wsInvoke<unknown>(
      'repo_pulse',
      { owner, repo, period: PULSE_PERIOD },
      { signal, timeoutMs: 20000, queueIfDisconnected: false },
    );
    return parsePulseResponse(response, `${owner}/${repo}`);
  } catch (error) {
    return emptyPulseData({ error: errorMessage(error) });
  }
}

function pulseStorageKey(owner?: string, repo?: string): string {
  return `copilot:pulse-views:${owner ?? 'all'}/${repo ?? 'all'}`;
}

function newId(prefix: string): string {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${suffix}`;
}

export function createDefaultPulseView(): PulseView {
  return {
    id: newId('pulse-view'),
    name: 'Pulse',
    widgets: PULSE_WIDGET_CATALOG.map((entry) => ({ id: newId(`widget-${entry.kind}`), kind: entry.kind })),
  };
}

export function uniquePulseViewName(base: string, existing: string[]): string {
  const taken = new Set(existing);
  const trimmed = Array.from(base.trim()).slice(0, 80).join('').trimEnd() || 'New view';
  let candidate = trimmed;
  for (let suffix = 2; taken.has(candidate); suffix += 1) candidate = `${trimmed} ${suffix}`;
  return candidate;
}

export function createPulseView(name: string, widgets: PulseWidget[] = []): PulseView {
  return { id: newId('pulse-view'), name, widgets };
}

export function createPulseWidget(kind: PulseWidgetKind): PulseWidget {
  return { id: newId(`widget-${kind}`), kind };
}

function isPulseWidget(value: unknown): value is PulseWidget {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && (PULSE_WIDGET_CATALOG as readonly PulseWidgetCatalogEntry[]).some((entry) => entry.kind === record.kind);
}

function isPulseView(value: unknown): value is PulseView {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string' && typeof record.name === 'string' && Array.isArray(record.widgets);
}

export function readStoredPulseViews(owner?: string, repo?: string): PulseView[] | null {
  try {
    const raw = window.localStorage.getItem(pulseStorageKey(owner, repo));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const views = parsed.filter(isPulseView).map((view) => ({
      id: view.id,
      name: view.name,
      widgets: view.widgets.filter(isPulseWidget),
    }));
    return views.length > 0 ? views : null;
  } catch {
    return null;
  }
}

export function writeStoredPulseViews(owner: string | undefined, repo: string | undefined, views: PulseView[]): void {
  try {
    window.localStorage.setItem(pulseStorageKey(owner, repo), JSON.stringify(views));
  } catch {
    return;
  }
}
