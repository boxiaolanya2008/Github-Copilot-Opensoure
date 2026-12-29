export type RecentItemKind = 'workspace' | 'chat' | 'repository' | 'pull-request' | 'issue';

export interface RecentItemEntry {
  kind: RecentItemKind;
  key: string;
  openedAt: number;
}

export const RECENT_ITEMS_STORAGE_KEY = 'recent-items';
export const RECENT_ITEMS_STORAGE_VERSION = 1;
export const RECENT_ITEMS_LIMIT = 50;

export function recentItemRecordId(kind: RecentItemKind, key: string): string {
  return `${kind}:${key}`;
}

export function recordRecentItem(
  entries: Record<string, RecentItemEntry>,
  kind: RecentItemKind,
  key: string,
  openedAt = Date.now(),
): Record<string, RecentItemEntry> {
  if (entries[recentItemRecordId(kind, key)]?.openedAt === openedAt) return entries;
  const sorted = Object.entries({ ...entries, [recentItemRecordId(kind, key)]: { kind, key, openedAt } }).sort(
    (a, b) => b[1].openedAt - a[1].openedAt,
  );
  return Object.fromEntries(sorted.slice(0, RECENT_ITEMS_LIMIT));
}

export function removeRecentItem(
  entries: Record<string, RecentItemEntry>,
  kind: RecentItemKind,
  key: string,
): Record<string, RecentItemEntry> {
  const id = recentItemRecordId(kind, key);
  if (!(id in entries)) return entries;
  const next = { ...entries };
  delete next[id];
  return next;
}

export function clearRecentItems(
  entries: Record<string, RecentItemEntry>,
  kind?: RecentItemKind,
): Record<string, RecentItemEntry> {
  if (!kind) return {};
  const next: Record<string, RecentItemEntry> = {};
  for (const [id, entry] of Object.entries(entries)) {
    if (entry.kind !== kind) next[id] = entry;
  }
  return next;
}

export function parseRecentItemsState(raw: unknown): Record<string, RecentItemEntry> {
  const candidate = raw && typeof raw === 'object' && 'state' in raw ? (raw as { state?: unknown }).state : raw;
  const entries =
    candidate && typeof candidate === 'object' && 'entries' in candidate
      ? (candidate as { entries?: unknown }).entries
      : undefined;
  if (!entries || typeof entries !== 'object') return {};
  const result: Record<string, RecentItemEntry> = {};
  for (const value of Object.values(entries as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const entry = value as Partial<RecentItemEntry>;
    if (
      typeof entry.key === 'string' &&
      typeof entry.openedAt === 'number' &&
      (entry.kind === 'workspace' ||
        entry.kind === 'chat' ||
        entry.kind === 'repository' ||
        entry.kind === 'pull-request' ||
        entry.kind === 'issue')
    ) {
      result[recentItemRecordId(entry.kind, entry.key)] = {
        kind: entry.kind,
        key: entry.key,
        openedAt: entry.openedAt,
      };
    }
  }
  return result;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

function findMatchRange(text: string, matchStart: number, matchLength: number): [number, number] {
  const matchEnd = matchStart + matchLength;
  let start = 0;
  let end = 0;
  let cursor = 0;
  let originalCursor = 0;
  for (const chunk of text) {
    const next = cursor + chunk.toLowerCase().length;
    if (matchStart >= cursor && matchStart < next) start = originalCursor;
    if (matchEnd > cursor && matchEnd <= next) {
      end = originalCursor + chunk.length;
      break;
    }
    cursor = next;
    originalCursor += chunk.length;
  }
  return [start, end];
}

export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const segments: HighlightSegment[] = [];
  let from = 0;
  for (;;) {
    const index = lower.indexOf(needle, from);
    if (index === -1) break;
    const [start, end] = findMatchRange(text, index, needle.length);
    if (end <= start) break;
    if (start > from) segments.push({ text: text.slice(from, start), match: false });
    segments.push({ text: text.slice(start, end), match: true });
    from = end;
  }
  if (from < text.length) segments.push({ text: text.slice(from), match: false });
  return segments.length > 0 ? segments : [{ text, match: false }];
}

export const GLOBAL_SEARCH_COMMAND = 'search_all';

export const GLOBAL_SEARCH_SCOPES = [
  'all',
  'sessions',
  'workspaces',
  'repositories',
  'pull-requests',
  'issues',
  'code',
] as const;

export type GlobalSearchScope = (typeof GLOBAL_SEARCH_SCOPES)[number];

export const GLOBAL_SEARCH_GROUP_TYPES = [
  'sessions',
  'workspaces',
  'repositories',
  'pull-requests',
  'issues',
  'code',
] as const;

export type GlobalSearchGroupType = (typeof GLOBAL_SEARCH_GROUP_TYPES)[number];

export type GlobalSearchResultType =
  | 'session'
  | 'workspace'
  | 'repository'
  | 'pull-request'
  | 'issue'
  | 'code';

export const GLOBAL_SEARCH_GROUP_LABELS: Record<GlobalSearchGroupType, string> = {
  sessions: 'Sessions',
  workspaces: 'Workspaces',
  repositories: 'Repositories',
  'pull-requests': 'Pull requests',
  issues: 'Issues',
  code: 'Code',
};

export type SearchGroupId = 'recent' | GlobalSearchGroupType;

export const SEARCH_GROUP_LABELS: Record<SearchGroupId, string> = {
  recent: 'Recent',
  ...GLOBAL_SEARCH_GROUP_LABELS,
};

const RESULT_GROUP: Record<GlobalSearchResultType, GlobalSearchGroupType> = {
  session: 'sessions',
  workspace: 'workspaces',
  repository: 'repositories',
  'pull-request': 'pull-requests',
  issue: 'issues',
  code: 'code',
};

export interface GlobalSearchResultItem {
  type: GlobalSearchResultType;
  id: string;
  title: string;
  subtitle: string;
  url?: string;
  repo?: string;
  route?: string;
  updatedAt?: string;
}

export interface GlobalSearchGroup {
  type: GlobalSearchGroupType;
  label: string;
  results: GlobalSearchResultItem[];
}

export interface SearchAllParams {
  query: string;
  scope?: GlobalSearchScope;
}

export interface SearchAllResponse {
  query: string;
  scope: GlobalSearchScope;
  githubConnected: boolean;
  results: GlobalSearchResultItem[];
  groups: GlobalSearchGroup[];
  errors: string[];
}

export function isGlobalSearchScope(value: unknown): value is GlobalSearchScope {
  return typeof value === 'string' && (GLOBAL_SEARCH_SCOPES as readonly string[]).includes(value);
}

export function groupSearchResults(
  results: GlobalSearchResultItem[],
  order: readonly GlobalSearchGroupType[] = GLOBAL_SEARCH_GROUP_TYPES,
): GlobalSearchGroup[] {
  const buckets = new Map<GlobalSearchGroupType, GlobalSearchResultItem[]>();
  for (const item of results) {
    const group = RESULT_GROUP[item.type];
    const bucket = buckets.get(group);
    if (bucket) bucket.push(item);
    else buckets.set(group, [item]);
  }
  const groups: GlobalSearchGroup[] = [];
  for (const type of order) {
    const bucket = buckets.get(type);
    if (bucket && bucket.length > 0) groups.push({ type, label: GLOBAL_SEARCH_GROUP_LABELS[type], results: bucket });
  }
  return groups;
}

export interface HomeChecklistItemDefinition {
  id: string;
  title: string;
  description: string;
}

export const HOME_CHECKLIST_ITEMS: HomeChecklistItemDefinition[] = [
  { id: 'add-project', title: 'Add a project', description: 'Connect a GitHub repository or folder' },
  { id: 'start-session', title: 'Start a session', description: 'Ask Copilot to build, fix, or explain something' },
  { id: 'open-canvas', title: 'Open a terminal or browser', description: 'Run commands or preview your app' },
  { id: 'create-pr', title: 'Create a pull request', description: "Ship a session's changes for review" },
  { id: 'agent-merge', title: 'Turn on agent merge', description: 'Let Copilot get a pull request ready to merge' },
  { id: 'create-canvas', title: 'Create your own canvas', description: 'Build a custom canvas with /create-canvas' },
  { id: 'customize', title: 'Customize the app', description: 'Connect your tools and add skills' },
];
