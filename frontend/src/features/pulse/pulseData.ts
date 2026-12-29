import { wsInvoke } from '@/protocol/client';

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

export interface PulseData {
  issues: PulseListItem[];
  pullRequests: PulseListItem[];
  source: 'backend' | 'demo';
}

const DEMO_ISSUES: PulseListItem[] = [
  {
    id: 'demo-issue-1',
    number: 311,
    title: 'Dashboard columns overflow when five columns are added',
    state: 'open',
    repoFullName: 'octo-org/copilot-desktop',
    authorLogin: 'octocat',
    updatedAt: '2026-12-28T10:15:00.000Z',
  },
  {
    id: 'demo-issue-2',
    number: 305,
    title: 'Security alerts widget keeps stale filters after switching views',
    state: 'open',
    repoFullName: 'octo-org/copilot-core',
    authorLogin: 'mona',
    updatedAt: '2026-12-27T18:40:00.000Z',
  },
  {
    id: 'demo-issue-3',
    number: 298,
    title: 'Repository pulse tab should remember the selected view',
    state: 'closed',
    repoFullName: 'octo-org/copilot-web',
    authorLogin: 'hubot',
    updatedAt: '2026-12-24T09:05:00.000Z',
  },
];

const DEMO_PULL_REQUESTS: PulseListItem[] = [
  {
    id: 'demo-pr-482',
    number: 482,
    title: 'Add dashboard widget layout persistence',
    state: 'open',
    repoFullName: 'octo-org/copilot-desktop',
    authorLogin: 'octocat',
    updatedAt: '2026-12-29T08:20:00.000Z',
  },
  {
    id: 'demo-pr-476',
    number: 476,
    title: 'Fix WebSocket reconnect backoff',
    state: 'open',
    repoFullName: 'octo-org/copilot-core',
    authorLogin: 'mona',
    updatedAt: '2026-12-28T21:10:00.000Z',
  },
  {
    id: 'demo-pr-469',
    number: 469,
    title: 'Restore saved widget layout after the app reconnects',
    state: 'merged',
    repoFullName: 'octo-org/copilot-web',
    authorLogin: 'hubot',
    updatedAt: '2026-12-26T14:55:00.000Z',
  },
];

function parseList(raw: unknown, listKey: string): PulseListItem[] {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const list = Array.isArray(raw) ? raw : record && Array.isArray(record[listKey]) ? (record[listKey] as unknown[]) : record && Array.isArray(record.items) ? (record.items as unknown[]) : [];
  const items: PulseListItem[] = [];
  for (const [index, entry] of list.entries()) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const number = Number(item.number);
    const title = typeof item.title === 'string' ? item.title : '';
    if (!title || !Number.isFinite(number)) continue;
    const owner = typeof item.owner === 'string' ? item.owner : '';
    const repo = typeof item.repo === 'string' ? item.repo : '';
    const repoFullName =
      typeof item.repoFullName === 'string'
        ? item.repoFullName
        : owner && repo
          ? `${owner}/${repo}`
          : typeof item.repository === 'string'
            ? item.repository
            : '';
    const authorLogin =
      typeof item.authorLogin === 'string'
        ? item.authorLogin
        : typeof item.author === 'string'
          ? item.author
          : item.author && typeof item.author === 'object' && typeof (item.author as Record<string, unknown>).login === 'string'
            ? String((item.author as Record<string, unknown>).login)
            : '';
    const updated = item.updatedAt ?? item.updated_at ?? item.createdAt ?? item.created_at;
    items.push({
      id: typeof item.id === 'string' ? item.id : `${listKey}-${number}-${index}`,
      number,
      title,
      state: typeof item.state === 'string' ? item.state : 'open',
      repoFullName,
      authorLogin,
      updatedAt: typeof updated === 'string' ? updated : undefined,
    });
  }
  return items;
}

function demoPulseData(owner?: string, repo?: string): PulseData {
  const scope = owner && repo ? `${owner}/${repo}` : null;
  return {
    issues: DEMO_ISSUES.map((item) => (scope ? { ...item, repoFullName: scope } : item)),
    pullRequests: DEMO_PULL_REQUESTS.map((item) => (scope ? { ...item, repoFullName: scope } : item)),
    source: 'demo',
  };
}

export async function loadPulseData(owner?: string, repo?: string, signal?: AbortSignal): Promise<PulseData> {
  const scope = owner && repo ? { owner, repo } : {};
  const options = { signal, timeoutMs: 5000, queueIfDisconnected: false };
  const [issuesResult, pullsResult] = await Promise.allSettled([
    wsInvoke<unknown>('issues_list', { ...scope, query: 'state:open' }, options),
    wsInvoke<unknown>('list_pull_requests', { ...scope, state: 'open' }, options),
  ]);
  const fallback = demoPulseData(owner, repo);
  const issues = issuesResult.status === 'fulfilled' ? parseList(issuesResult.value, 'issues') : [];
  const pullRequests = pullsResult.status === 'fulfilled' ? parseList(pullsResult.value, 'items') : [];
  const usedBackend = (issues.length > 0 ? 1 : 0) + (pullRequests.length > 0 ? 1 : 0) > 0;
  return {
    issues: issues.length > 0 ? issues : fallback.issues,
    pullRequests: pullRequests.length > 0 ? pullRequests : fallback.pullRequests,
    source: usedBackend ? 'backend' : 'demo',
  };
}

function pulseStorageKey(owner?: string, repo?: string): string {
  return `copilot:pulse-views:${owner ?? 'octo-org'}/${repo ?? 'copilot-desktop'}`;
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
