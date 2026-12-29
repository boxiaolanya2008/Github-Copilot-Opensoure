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

export type SearchGroupId = 'recent' | 'sessions' | 'repositories' | 'pull-requests' | 'issues';

export const SEARCH_GROUP_LABELS: Record<SearchGroupId, string> = {
  recent: 'Recent',
  sessions: 'Sessions',
  repositories: 'Repositories',
  'pull-requests': 'Pull requests',
  issues: 'Issues',
};

export interface SearchableItem {
  id: string;
  kind: RecentItemKind;
  group: Exclude<SearchGroupId, 'recent'>;
  title: string;
  subtitle?: string;
  description?: string;
  href: string;
  updatedAtMs: number;
  keywords: string[];
}

export interface SearchResultItem extends SearchableItem {
  score: number;
}

export interface SearchGroup {
  id: SearchGroupId;
  label: string;
  items: SearchResultItem[];
}

function tokenize(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export function searchQueryTokens(query: string): string[] {
  return tokenize(query);
}

function scoreField(field: string, token: string): number {
  const value = field.toLowerCase();
  if (!value) return 0;
  const index = value.indexOf(token);
  if (index === -1) return 0;
  let score = index === 0 ? 12 : 8;
  const boundary = index > 0 && /[\s/_-]/.test(value[index - 1]);
  if (boundary) score += 3;
  if (value === token) score += 6;
  return score;
}

export function scoreSearchItem(item: SearchableItem, tokens: string[]): number {
  let total = 0;
  for (const token of tokens) {
    let tokenScore = 0;
    tokenScore = Math.max(tokenScore, scoreField(item.title, token) * 3);
    if (item.subtitle) tokenScore = Math.max(tokenScore, scoreField(item.subtitle, token) * 2);
    if (item.description) tokenScore = Math.max(tokenScore, scoreField(item.description, token));
    for (const keyword of item.keywords) {
      tokenScore = Math.max(tokenScore, scoreField(keyword, token));
    }
    if (tokenScore === 0) return 0;
    total += tokenScore;
  }
  return total;
}

const GROUP_ORDER: Array<Exclude<SearchGroupId, 'recent'>> = ['sessions', 'repositories', 'pull-requests', 'issues'];

export function buildSearchGroups(query: string, items: SearchableItem[]): SearchGroup[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const grouped = new Map<Exclude<SearchGroupId, 'recent'>, SearchResultItem[]>();
  for (const item of items) {
    const score = scoreSearchItem(item, tokens);
    if (score <= 0) continue;
    const bucket = grouped.get(item.group);
    const result: SearchResultItem = { ...item, score };
    if (bucket) bucket.push(result);
    else grouped.set(item.group, [result]);
  }
  const groups: SearchGroup[] = [];
  for (const id of GROUP_ORDER) {
    const bucket = grouped.get(id);
    if (!bucket || bucket.length === 0) continue;
    bucket.sort((a, b) => b.score - a.score || b.updatedAtMs - a.updatedAtMs);
    groups.push({ id, label: SEARCH_GROUP_LABELS[id], items: bucket });
  }
  return groups;
}

export function countSearchResults(groups: SearchGroup[]): number {
  return groups.reduce((sum, group) => sum + group.items.length, 0);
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
