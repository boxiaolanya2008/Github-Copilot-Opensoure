export const SEARCH_ENTITY_KINDS = ['session', 'workspace', 'repository', 'pull-request', 'issue'] as const;

export type SearchEntityKind = (typeof SEARCH_ENTITY_KINDS)[number];

export type RecentItemKind = SearchEntityKind | 'search';

export interface SearchResult {
  id: string;
  key: string;
  kind: SearchEntityKind;
  title: string;
  subtitle: string;
  description: string;
  href: string;
  updatedAt: string;
  keywords: string[];
  status?: string;
}

export interface SearchGroup {
  kind: SearchEntityKind;
  label: string;
  glyph: string;
  items: SearchResult[];
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export interface RecentItemRecord {
  kind: RecentItemKind;
  key: string;
  openedAt: number;
}

export const SEARCH_KIND_LABELS: Record<SearchEntityKind, string> = {
  session: 'Session',
  workspace: 'Project',
  repository: 'Repository',
  'pull-request': 'Pull request',
  issue: 'Issue',
};

export const SEARCH_KIND_GLYPHS: Record<SearchEntityKind, string> = {
  session: '✦',
  workspace: '▤',
  repository: '◈',
  'pull-request': '⇄',
  issue: '◎',
};

export const SEARCH_KIND_ORDER: SearchEntityKind[] = ['session', 'pull-request', 'issue', 'repository', 'workspace'];

export const RECENT_ITEM_KIND_LABELS: Record<RecentItemKind, string> = {
  ...SEARCH_KIND_LABELS,
  search: 'Search',
};

export const RECENT_ITEMS_STORAGE_KEY = 'copilot-rebuild.recent-items';

export const RECENT_ITEMS_LIMIT = 50;

export function isSearchEntityKind(value: unknown): value is SearchEntityKind {
  return typeof value === 'string' && (SEARCH_ENTITY_KINDS as readonly string[]).includes(value);
}

export function recentItemId(kind: RecentItemKind, key: string): string {
  return `${kind}:${key}`;
}

export function normalizeSearchQuery(raw: string | null | undefined): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function tokenizeSearchQuery(query: string | null | undefined): string[] {
  const normalized = normalizeSearchQuery(query);
  if (!normalized) return [];
  return Array.from(new Set(normalized.split(' ')));
}

export function matchesSearchQuery(query: string | null | undefined, fields: Array<string | null | undefined>): boolean {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;
  const haystack = fields.filter((field): field is string => typeof field === 'string' && field.length > 0).join(' ').toLowerCase();
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}

function tokenScoreInField(token: string, field: string, weight: number): number {
  if (!field) return 0;
  const lower = field.toLowerCase();
  const index = lower.indexOf(token);
  if (index === -1) return 0;
  const prefixBonus = index === 0 || /[\s/\-_.:]/.test(lower[index - 1]) ? weight : 0;
  return weight + prefixBonus;
}

export function scoreSearchResult(result: SearchResult, query: string | null | undefined): number {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return 0;
  let score = 0;
  for (const token of tokens) {
    const tokenWeight =
      tokenScoreInField(token, result.title, 6) +
      tokenScoreInField(token, result.subtitle, 3) +
      tokenScoreInField(token, result.keywords.join(' '), 2) +
      tokenScoreInField(token, result.description, 1) +
      tokenScoreInField(token, result.status ?? '', 1);
    if (tokenWeight === 0) return 0;
    score += tokenWeight;
  }
  return score;
}

function timestampOf(value: string | number | Date | undefined): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string' && value) {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function filterAndRankSearchResults(results: SearchResult[], query: string | null | undefined): SearchResult[] {
  if (tokenizeSearchQuery(query).length === 0) return [];
  const scored: Array<{ result: SearchResult; score: number }> = [];
  for (const result of results) {
    const score = scoreSearchResult(result, query);
    if (score > 0) scored.push({ result, score });
  }
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return timestampOf(b.result.updatedAt) - timestampOf(a.result.updatedAt);
  });
  return scored.map((entry) => entry.result);
}

export function groupSearchResults(results: SearchResult[]): SearchGroup[] {
  const groups: SearchGroup[] = [];
  for (const kind of SEARCH_KIND_ORDER) {
    const items = results.filter((result) => result.kind === kind);
    if (items.length === 0) continue;
    groups.push({
      kind,
      label: SEARCH_KIND_LABELS[kind],
      glyph: SEARCH_KIND_GLYPHS[kind],
      items,
    });
  }
  return groups;
}

export function highlightSegments(text: string, query: string | null | undefined): HighlightSegment[] {
  if (!text) return [];
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return [{ text, matched: false }];
  const lower = text.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    let cursor = 0;
    while (cursor <= lower.length - token.length) {
      const index = lower.indexOf(token, cursor);
      if (index === -1) break;
      ranges.push([index, index + token.length]);
      cursor = index + Math.max(token.length, 1);
    }
  }
  if (ranges.length === 0) return [{ text, matched: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start), matched: false });
    segments.push({ text: text.slice(start, end), matched: true });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), matched: false });
  return segments;
}

export function formatSearchResultCount(count: number, query: string | null | undefined): string {
  const normalized = normalizeSearchQuery(query);
  if (!normalized) return 'Showing recent items';
  const noun = count === 1 ? 'result' : 'results';
  return `${count} ${noun} for “${normalized}”`;
}

export function formatResultCountBadge(count: number): string {
  if (count > 999) return '999+';
  return String(count);
}

export function recentItemRank(result: Pick<SearchResult, 'updatedAt'>, openedAt?: number): number {
  const opened = typeof openedAt === 'number' && Number.isFinite(openedAt) && openedAt > 0 ? openedAt : 0;
  return Math.max(timestampOf(result.updatedAt), opened);
}

export function sortRecentItemRecords(records: RecentItemRecord[], limit = 8): RecentItemRecord[] {
  return [...records].sort((a, b) => b.openedAt - a.openedAt).slice(0, Math.max(0, limit));
}

export function mergeRecentItemRecords(current: RecentItemRecord[], incoming: RecentItemRecord, limit = RECENT_ITEMS_LIMIT): RecentItemRecord[] {
  const next = current.filter((record) => recentItemId(record.kind, record.key) !== recentItemId(incoming.kind, incoming.key));
  next.push(incoming);
  next.sort((a, b) => b.openedAt - a.openedAt);
  return next.slice(0, limit);
}

export function parseRecentItemRecords(raw: unknown): RecentItemRecord[] {
  if (!Array.isArray(raw)) return [];
  const records: RecentItemRecord[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const candidate = entry as Record<string, unknown>;
    const kind = candidate.kind;
    if (typeof kind !== 'string') continue;
    if (kind !== 'search' && !isSearchEntityKind(kind)) continue;
    if (typeof candidate.key !== 'string' || candidate.key.length === 0) continue;
    const openedAt = typeof candidate.openedAt === 'number' && Number.isFinite(candidate.openedAt) ? candidate.openedAt : 0;
    records.push({ kind, key: candidate.key, openedAt });
  }
  return records;
}
