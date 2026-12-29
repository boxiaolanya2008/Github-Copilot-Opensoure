import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  BUILTIN_WIDGET_LABELS,
  DEFAULT_SPACE_LAYOUT,
  MAX_DASHBOARD_NAME_LENGTH,
  NEW_DASHBOARD_NAME,
  SPACES_RECORD_COLLECTION,
  SPACE_COMMANDS,
  WIDGET_DATASETS_KV_PREFIX,
  WIDGET_NAME_MAX_LENGTH,
  WIDGET_SOURCES_KV_KEY,
  createDefaultWidgetContent,
  createSpaceLayout,
  findWidget,
  isBuiltinWidgetKind,
  normalizeWidgetContent,
  normalizeWidgetSize,
  widgetCatalog,
  widgetIdsOf,
  type SpaceCatalogEntry,
  type SpaceCustomWidget,
  type SpaceGetResponse,
  type SpaceListItem,
  type SpaceRecord,
  type SpaceRecordScope,
  type SpaceRecordWidget,
  type SpaceBuiltinWidget,
  type SpaceSummary,
  type SpaceWidget,
  type SpaceWidgetCatalog,
  type SpaceWidgetDatasets,
  type SpacesListResponse,
  type SpacesReorderResponse,
  type SpacesSaveResponse,
  type WidgetActivityItem,
  type WidgetDataset,
  type WidgetSourceRef,
  type WidgetSourceServer,
} from '../../../shared/src/domain/spaces';
import { SESSION_STATE_PILL_LABELS, isSessionStatus } from '../../../shared/src/domain/sessions';
import { readKv, writeKv } from '../db';
import { getActiveAccount, getGithubClient } from '../github';
import type { CommandRegistry } from '../registry';

interface SpacesDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

interface CachedDataset {
  signature: string;
  dataset: WidgetDataset;
}

type DatasetCache = Record<string, CachedDataset>;

interface GithubSearchItem {
  number?: number;
  title?: string;
  html_url?: string;
  state?: string;
  draft?: boolean;
  updated_at?: string;
  user?: { login?: string } | null;
  labels?: Array<{ name?: string } | string>;
  repository_url?: string;
  pull_request?: { merged_at?: string | null } | null;
}

interface GithubSearchResponse {
  total_count?: number;
  items?: GithubSearchItem[];
}

const LAST_SPACE_KV_KEY = 'spaces:last-space-id';
const ORDER_KV_KEY = 'spaces:order';
const WORKSPACES_COLLECTION = 'workspaces';
const SESSIONS_COLLECTION = 'sessions';
const ACTIVITY_LIMIT = 12;
const RECORD_LIMIT = 20;

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function datasetsKey(spaceId: string): string {
  return `${WIDGET_DATASETS_KV_PREFIX}${spaceId}`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readAllRows(db: DatabaseSync, collection: string): Array<Record<string, unknown>> {
  const rows = db.prepare('SELECT data FROM records WHERE collection = ?').all(collection) as Array<{ data: string }>;
  const parsed: Array<Record<string, unknown>> = [];
  for (const row of rows) {
    try {
      const value = JSON.parse(row.data) as unknown;
      if (value && typeof value === 'object' && !Array.isArray(value)) parsed.push(value as Record<string, unknown>);
    } catch {
      continue;
    }
  }
  return parsed;
}

function rowToSpace(row: { data: string }): SpaceRecord | null {
  try {
    const parsed = JSON.parse(row.data) as SpaceRecord;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.name !== 'string') return null;
    return normalizeSpaceRecord(parsed);
  } catch {
    return null;
  }
}

function sanitizeRecordWidget(value: unknown): SpaceRecordWidget | null {
  const raw = asRecord(value);
  if (raw.type !== 'widget') return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  if (!id) return null;
  const itemType = raw.itemType === 'issue' ? 'issue' : 'pr';
  const viewRaw = asRecord(raw.view);
  const scopeRaw = asRecord(viewRaw.scope);
  const scope: SpaceRecordScope = { kind: 'global', itemType: scopeRaw.itemType === 'issue' ? 'issue' : itemType };
  const repos = Array.isArray(raw.repos) ? raw.repos.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0) : [];
  return {
    type: 'widget',
    id,
    itemType,
    repos,
    view: {
      id,
      name: typeof viewRaw.name === 'string' && viewRaw.name.trim() ? viewRaw.name.trim().slice(0, WIDGET_NAME_MAX_LENGTH) : 'Widget',
      query: typeof viewRaw.query === 'string' ? viewRaw.query.slice(0, 500) : '',
      collapsed: viewRaw.collapsed === true,
      scope,
    },
  };
}

function sanitizeBuiltinWidget(value: unknown): SpaceBuiltinWidget | null {
  const raw = asRecord(value);
  if (raw.type !== 'builtin' || !isBuiltinWidgetKind(raw.kind)) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  if (!id) return null;
  const kind = raw.kind;
  const name =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim().slice(0, WIDGET_NAME_MAX_LENGTH)
      : BUILTIN_WIDGET_LABELS[kind];
  const content = normalizeWidgetContent(kind, raw.content ?? createDefaultWidgetContent(kind));
  const defaultSize = raw.defaultSize ? normalizeWidgetSize(asRecord(raw.defaultSize)) : undefined;
  return {
    type: 'builtin',
    id,
    kind,
    name,
    ...(defaultSize ? { defaultSize } : {}),
    ...(content ? { content } : {}),
  };
}

function sanitizeCustomWidget(value: unknown): SpaceCustomWidget | null {
  const raw = asRecord(value);
  if (raw.type !== 'custom') return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  if (!id) return null;
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, WIDGET_NAME_MAX_LENGTH) : 'Widget';
  return {
    type: 'custom',
    id,
    name,
    ...(raw.spec && typeof raw.spec === 'object' ? { spec: raw.spec as SpaceCustomWidget['spec'] } : {}),
    ...(typeof raw.restoreError === 'string' ? { restoreError: raw.restoreError } : {}),
  };
}

function normalizeLayout(widgets: Array<Pick<SpaceWidget, 'id'> & { type?: SpaceWidget['type']; defaultSize?: SpaceBuiltinWidget['defaultSize'] }>, rawLayout: unknown) {
  const layoutRaw = asRecord(rawLayout);
  const columns = Array.isArray(layoutRaw.columns)
    ? layoutRaw.columns.map((column) => (Array.isArray(column) ? column.filter((entry): entry is string => typeof entry === 'string') : []))
    : DEFAULT_SPACE_LAYOUT.columns;
  const columnWidths = Array.isArray(layoutRaw.columnWidths)
    ? layoutRaw.columnWidths.map((width) => (typeof width === 'number' && Number.isFinite(width) && width > 0 ? width : 1))
    : DEFAULT_SPACE_LAYOUT.columnWidths;
  const sizesRaw = asRecord(layoutRaw.sizes);
  const sizes: Record<string, ReturnType<typeof normalizeWidgetSize>> = {};
  for (const [id, size] of Object.entries(sizesRaw)) sizes[id] = normalizeWidgetSize(asRecord(size));
  const weightsRaw = asRecord(layoutRaw.weights);
  const weights: Record<string, number> = {};
  for (const [id, weight] of Object.entries(weightsRaw)) {
    if (typeof weight === 'number' && Number.isFinite(weight) && weight > 0) weights[id] = weight;
  }
  return createSpaceLayout(widgets, {
    columns: columns.length > 0 ? columns : DEFAULT_SPACE_LAYOUT.columns,
    columnWidths: columnWidths.length > 0 ? columnWidths : DEFAULT_SPACE_LAYOUT.columnWidths,
    sizes,
    weights,
  });
}

function normalizeSpaceRecord(space: SpaceRecord): SpaceRecord {
  const widgets = (Array.isArray(space.widgets) ? space.widgets : [])
    .map((widget) => sanitizeRecordWidget(widget))
    .filter((widget): widget is SpaceRecordWidget => widget !== null);
  const builtinWidgets = (Array.isArray(space.builtinWidgets) ? space.builtinWidgets : [])
    .map((widget) => sanitizeBuiltinWidget(widget))
    .filter((widget): widget is SpaceBuiltinWidget => widget !== null);
  const customWidgets = (Array.isArray(space.customWidgets) ? space.customWidgets : [])
    .map((widget) => sanitizeCustomWidget(widget))
    .filter((widget): widget is SpaceCustomWidget => widget !== null);
  const layout = normalizeLayout([...widgets, ...builtinWidgets, ...customWidgets], space.layout);
  return {
    id: space.id,
    name: space.name,
    widgets,
    builtinWidgets,
    customWidgets,
    layout,
    ...(space.updatedAt ? { updatedAt: space.updatedAt } : {}),
  };
}

function applySpaceOrder(db: DatabaseSync, spaces: SpaceRecord[]): SpaceRecord[] {
  const order = readKv<string[]>(db, ORDER_KV_KEY, []);
  if (!Array.isArray(order) || order.length === 0) return spaces;
  const byId = new Map(spaces.map((space) => [space.id, space]));
  const ordered: SpaceRecord[] = [];
  for (const id of order) {
    const space = byId.get(id);
    if (!space) continue;
    ordered.push(space);
    byId.delete(id);
  }
  for (const space of spaces) {
    if (byId.has(space.id)) ordered.push(space);
  }
  return ordered;
}

function listSpaceRows(db: DatabaseSync): SpaceRecord[] {
  const rows = db
    .prepare('SELECT data FROM records WHERE collection = ? ORDER BY rowid ASC')
    .all(SPACES_RECORD_COLLECTION) as Array<{ data: string }>;
  return applySpaceOrder(
    db,
    rows.map(rowToSpace).filter((space): space is SpaceRecord => space !== null),
  );
}

function writeSpaceOrder(db: DatabaseSync, spaces: SpaceRecord[]): void {
  writeKv(db, ORDER_KV_KEY, spaces.map((space) => space.id));
}

function getSpaceRow(db: DatabaseSync, id: string): SpaceRecord | null {
  const row = db
    .prepare('SELECT data FROM records WHERE collection = ? AND id = ?')
    .get(SPACES_RECORD_COLLECTION, id) as { data: string } | undefined;
  return row ? rowToSpace(row) : null;
}

function persistSpace(db: DatabaseSync, space: SpaceRecord): SpaceRecord {
  const updatedAt = new Date().toISOString();
  const stored: SpaceRecord = { ...space, updatedAt };
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(SPACES_RECORD_COLLECTION, stored.id, JSON.stringify(stored), updatedAt);
  return stored;
}

function deleteSpaceRow(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM records WHERE collection = ? AND id = ?').run(SPACES_RECORD_COLLECTION, id);
}

function resolveLastSpaceId(db: DatabaseSync, spaces: SpaceRecord[]): string | null {
  const stored = readKv<string | null>(db, LAST_SPACE_KV_KEY, null);
  if (stored && spaces.some((space) => space.id === stored)) return stored;
  return spaces[0]?.id ?? null;
}

function readDatasetCache(db: DatabaseSync, spaceId: string): DatasetCache {
  const raw = readKv<unknown>(db, datasetsKey(spaceId), {});
  const cache: DatasetCache = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return cache;
  for (const [widgetId, entry] of Object.entries(raw as Record<string, unknown>)) {
    const record = asRecord(entry);
    if (typeof record.signature !== 'string' || !record.dataset || typeof record.dataset !== 'object') continue;
    cache[widgetId] = { signature: record.signature, dataset: record.dataset as WidgetDataset };
  }
  return cache;
}

function writeDatasetCache(db: DatabaseSync, spaceId: string, cache: DatasetCache): void {
  writeKv(db, datasetsKey(spaceId), cache);
}

function relativeTimeLabel(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return undefined;
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'Updated just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `Updated ${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Updated ${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `Updated ${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `Updated ${months}mo ago`;
  return `Updated ${Math.round(months / 12)}y ago`;
}

function repoFullNameFromUrl(value: string | undefined): string {
  if (!value) return '';
  const match = /\/repos\/([^/]+)\/([^/]+)$/.exec(value);
  return match ? `${match[1]}/${match[2]}` : '';
}

function buildSearchQuery(widget: SpaceRecordWidget, login: string): string {
  const parts: string[] = [widget.itemType === 'pr' ? 'is:pr' : 'is:issue'];
  const qualifierKeys = new Set(['state', 'author', 'assignee', 'mentions', 'review-requested', 'reviewed-by', 'involves', 'label', 'repo', 'org', 'user', 'is']);
  const tokens = widget.view.query.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const separator = token.indexOf(':');
    if (separator > 0) {
      const key = token.slice(0, separator).toLowerCase();
      const rawValue = token.slice(separator + 1);
      if (!rawValue) continue;
      const value = rawValue === '@me' ? login : rawValue;
      if (key === 'state') {
        parts.push(value === 'closed' ? 'is:closed' : value === 'merged' ? 'is:merged' : 'is:open');
      } else if (qualifierKeys.has(key) && key !== 'state' && key !== 'is') {
        parts.push(`${key}:${value}`);
      }
    } else if (!token.startsWith('-')) {
      parts.push(token);
    }
  }
  for (const repo of widget.repos) {
    const qualifier = `repo:${repo}`;
    if (!parts.includes(qualifier)) parts.push(qualifier);
  }
  return Array.from(new Set(parts)).join(' ');
}

function mapSearchItem(item: GithubSearchItem, fallbackKind: SpaceRecordWidget['itemType']): SpaceListItem | null {
  const number = typeof item.number === 'number' ? item.number : 0;
  if (!number) return null;
  const repoFullName = repoFullNameFromUrl(item.repository_url);
  const isPr = Boolean(item.pull_request) || fallbackKind === 'pr';
  let state: SpaceListItem['state'] = 'open';
  if (item.pull_request?.merged_at) state = 'merged';
  else if (item.state === 'closed') state = 'closed';
  else if (item.draft === true) state = 'draft';
  const labels = Array.isArray(item.labels)
    ? item.labels
        .map((label) => (typeof label === 'string' ? label : label?.name))
        .filter((name): name is string => typeof name === 'string' && name.length > 0)
    : [];
  return {
    id: `${repoFullName || 'github'}#${number}`,
    kind: isPr ? 'pr' : 'issue',
    number,
    title: typeof item.title === 'string' ? item.title : `#${number}`,
    repoFullName,
    author: item.user?.login ?? '',
    state,
    ...(labels.length > 0 ? { labels } : {}),
    ...(relativeTimeLabel(item.updated_at) ? { updatedLabel: relativeTimeLabel(item.updated_at) } : {}),
    ...(item.html_url ? { url: item.html_url } : {}),
  };
}

async function fetchRecordDataset(db: DatabaseSync, widget: SpaceRecordWidget): Promise<WidgetDataset> {
  const query = widget.view.query;
  const account = getActiveAccount(db);
  if (!account?.token) {
    return { type: 'records', items: [], totalCount: 0, query, signedIn: false };
  }
  const searchQuery = buildSearchQuery(widget, account.login);
  try {
    const response = await getGithubClient({ db }).request<GithubSearchResponse>({
      path: '/search/issues',
      query: { q: searchQuery, per_page: RECORD_LIMIT, sort: 'updated', order: 'desc' },
      host: account.host,
    });
    const payload = response.data ?? {};
    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    const items = rawItems
      .map((item) => mapSearchItem(item, widget.itemType))
      .filter((item): item is SpaceListItem => item !== null);
    const totalCount = typeof payload.total_count === 'number' ? payload.total_count : items.length;
    return { type: 'records', items, totalCount, query, signedIn: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load data from GitHub.';
    return { type: 'records', items: [], totalCount: 0, query, signedIn: true, error: message };
  }
}

function buildActivityDataset(db: DatabaseSync): WidgetDataset {
  const items: WidgetActivityItem[] = [];
  for (const workspace of readAllRows(db, WORKSPACES_COLLECTION)) {
    const id = typeof workspace.id === 'string' ? workspace.id : '';
    if (!id) continue;
    const updatedAt =
      typeof workspace.updatedAt === 'string'
        ? workspace.updatedAt
        : typeof workspace.lastOpenedAt === 'string'
          ? workspace.lastOpenedAt
          : typeof workspace.createdAt === 'string'
            ? workspace.createdAt
            : '';
    const subtitle =
      typeof workspace.path === 'string' && workspace.path
        ? workspace.path
        : typeof workspace.branch === 'string' && workspace.branch
          ? workspace.branch
          : typeof workspace.displayPath === 'string'
            ? workspace.displayPath
            : undefined;
    items.push({
      id: `workspace:${id}`,
      kind: 'workspace',
      title: typeof workspace.name === 'string' && workspace.name ? workspace.name : 'Workspace',
      ...(subtitle ? { subtitle } : {}),
      updatedAt,
      ...(relativeTimeLabel(updatedAt) ? { updatedLabel: relativeTimeLabel(updatedAt) } : {}),
      url: `/workspaces/${encodeURIComponent(id)}`,
    });
  }
  for (const session of readAllRows(db, SESSIONS_COLLECTION)) {
    const id = typeof session.id === 'string' ? session.id : '';
    if (!id || session.archivedAt) continue;
    const updatedAt =
      typeof session.updatedAt === 'string'
        ? session.updatedAt
        : typeof session.createdAt === 'string'
          ? session.createdAt
          : '';
    const title =
      (typeof session.title === 'string' && session.title.trim()) ||
      (typeof session.promptDerivedTitle === 'string' && session.promptDerivedTitle.trim()) ||
      'Untitled session';
    const statusValue = session.status;
    const status = isSessionStatus(statusValue) ? SESSION_STATE_PILL_LABELS[statusValue] : typeof statusValue === 'string' ? statusValue : undefined;
    items.push({
      id: `session:${id}`,
      kind: 'session',
      title,
      ...(typeof session.cwd === 'string' && session.cwd ? { subtitle: session.cwd } : {}),
      ...(status ? { status } : {}),
      updatedAt,
      ...(relativeTimeLabel(updatedAt) ? { updatedLabel: relativeTimeLabel(updatedAt) } : {}),
      url: `/chats/${encodeURIComponent(id)}`,
    });
  }
  items.sort((left, right) => (right.updatedAt || '').localeCompare(left.updatedAt || ''));
  return { type: 'activity', items: items.slice(0, ACTIVITY_LIMIT) };
}

async function buildDatasets(db: DatabaseSync, space: SpaceRecord, forceRefresh = false): Promise<SpaceWidgetDatasets> {
  const cached = readDatasetCache(db, space.id);
  const nextCache: DatasetCache = {};
  const datasets: SpaceWidgetDatasets = {};
  for (const id of widgetIdsOf(space)) {
    const widget = findWidget(space, id);
    if (!widget) continue;
    if (widget.type === 'widget') {
      const signature = JSON.stringify({ itemType: widget.itemType, query: widget.view.query, repos: widget.repos });
      const previous = cached[id];
      if (!forceRefresh && previous && previous.signature === signature) {
        datasets[id] = previous.dataset;
        nextCache[id] = previous;
      } else {
        const dataset = await fetchRecordDataset(db, widget);
        datasets[id] = dataset;
        nextCache[id] = { signature, dataset };
      }
    } else if (widget.type === 'builtin' && widget.kind === 'activity') {
      datasets[id] = buildActivityDataset(db);
    } else if (widget.type === 'custom') {
      datasets[id] = { type: 'custom', blocks: [] };
    }
  }
  writeDatasetCache(db, space.id, nextCache);
  return datasets;
}

function toSummary(space: SpaceRecord): SpaceSummary {
  return { id: space.id, name: space.name };
}

function requireSpace(db: DatabaseSync, id: string): SpaceRecord {
  const space = getSpaceRow(db, id);
  if (!space) throw commandError('This dashboard no longer exists.', 'not_found');
  return space;
}

function requireSpaceId(params: Record<string, unknown>): string {
  const id = typeof params.spaceId === 'string' ? params.spaceId : typeof params.id === 'string' ? params.id : '';
  if (!id) throw commandError('A dashboard id is required.', 'bad_request');
  return id;
}

function parseSpacePayload(params: Record<string, unknown>, spaceId: string, fallbackName: string): SpaceRecord {
  const raw = asRecord(params.space ?? params) as Partial<SpaceRecord>;
  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  const name = (rawName || fallbackName || NEW_DASHBOARD_NAME).slice(0, MAX_DASHBOARD_NAME_LENGTH);
  const widgets = Array.isArray(raw.widgets)
    ? raw.widgets.map((widget) => sanitizeRecordWidget(widget)).filter((widget): widget is SpaceRecordWidget => widget !== null)
    : [];
  const builtinWidgets = Array.isArray(raw.builtinWidgets)
    ? raw.builtinWidgets.map((widget) => sanitizeBuiltinWidget(widget)).filter((widget): widget is SpaceBuiltinWidget => widget !== null)
    : [];
  const customWidgets = Array.isArray(raw.customWidgets)
    ? raw.customWidgets.map((widget) => sanitizeCustomWidget(widget)).filter((widget): widget is SpaceCustomWidget => widget !== null)
    : [];
  return normalizeSpaceRecord({
    id: spaceId,
    name,
    widgets,
    builtinWidgets,
    customWidgets,
    layout: (raw.layout ?? DEFAULT_SPACE_LAYOUT) as SpaceRecord['layout'],
  });
}

function readSources(db: DatabaseSync): WidgetSourceServer[] {
  const raw = readKv<unknown>(db, WIDGET_SOURCES_KV_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((entry): entry is WidgetSourceServer => {
    if (!entry || typeof entry !== 'object') return false;
    const server = entry as Partial<WidgetSourceServer>;
    return typeof server.name === 'string' && typeof server.label === 'string';
  });
}

function catalogWithSources(db: DatabaseSync): SpaceWidgetCatalog {
  const catalog = widgetCatalog();
  const sources: WidgetSourceRef[] = readSources(db).map((server) => ({ server }));
  const sourceEntries: SpaceCatalogEntry[] = sources.map(({ server }) => ({
    id: `source-${server.name}`,
    family: 'custom',
    title: server.label,
    sourceLabel: server.label,
    description: 'Widget data from a configured source.',
  }));
  return { entries: [...catalog.entries, ...sourceEntries], sources };
}

function validateServer(value: unknown): WidgetSourceServer {
  const server = asRecord(value) as Partial<WidgetSourceServer>;
  if (typeof server.name !== 'string' || !server.name.trim()) throw commandError('A widget source name is required.', 'bad_request');
  if (typeof server.label !== 'string' || !server.label.trim()) throw commandError('A widget source label is required.', 'bad_request');
  return {
    name: server.name.trim(),
    label: server.label.trim(),
    config: server.config && typeof server.config === 'object' ? server.config : {},
  };
}

export function registerCommands(registry: CommandRegistry, deps: SpacesDeps): void {
  registry.register(SPACE_COMMANDS.listSpaces, (): SpacesListResponse => {
    const spaces = listSpaceRows(deps.db);
    return { spaces: spaces.map(toSummary), lastSpaceId: resolveLastSpaceId(deps.db, spaces) };
  });

  registry.register(SPACE_COMMANDS.getSpace, async (params): Promise<SpaceGetResponse> => {
    const requested = typeof params.spaceId === 'string' ? params.spaceId : typeof params.id === 'string' ? params.id : '';
    const spaces = listSpaceRows(deps.db);
    const fallback = resolveLastSpaceId(deps.db, spaces);
    const targetId = requested || fallback;
    if (!targetId) throw commandError('This dashboard no longer exists.', 'not_found');
    const space = getSpaceRow(deps.db, targetId);
    if (!space) throw commandError('This dashboard no longer exists.', 'not_found');
    const datasets = await buildDatasets(deps.db, space, params.refresh === true);
    writeKv(deps.db, LAST_SPACE_KV_KEY, space.id);
    return { space, datasets };
  });

  registry.register(SPACE_COMMANDS.createSpace, (params): SpacesSaveResponse => {
    const rawName = typeof params.name === 'string' ? params.name.trim() : '';
    const name = (rawName || NEW_DASHBOARD_NAME).slice(0, MAX_DASHBOARD_NAME_LENGTH);
    const space = normalizeSpaceRecord({
      id: randomUUID(),
      name,
      widgets: [],
      builtinWidgets: [],
      customWidgets: [],
      layout: DEFAULT_SPACE_LAYOUT,
    });
    const stored = persistSpace(deps.db, space);
    writeSpaceOrder(deps.db, listSpaceRows(deps.db));
    writeKv(deps.db, datasetsKey(stored.id), {});
    deps.broadcast({ type: 'space_created', space: toSummary(stored) });
    return { space: stored, datasets: {} };
  });

  registry.register(SPACE_COMMANDS.updateSpace, async (params): Promise<SpacesSaveResponse> => {
    const id = requireSpaceId(params);
    const space = requireSpace(deps.db, id);
    let name = space.name;
    if (params.name !== undefined) {
      if (typeof params.name !== 'string' || !params.name.trim()) {
        throw commandError('A dashboard name cannot be empty.', 'bad_request');
      }
      const trimmed = params.name.trim();
      if (Array.from(trimmed).length > MAX_DASHBOARD_NAME_LENGTH) {
        throw commandError('A dashboard name must contain between 1 and 80 characters.', 'bad_request');
      }
      name = trimmed;
    }
    const stored = persistSpace(deps.db, normalizeSpaceRecord({ ...space, name }));
    const datasets = await buildDatasets(deps.db, stored);
    writeKv(deps.db, LAST_SPACE_KV_KEY, stored.id);
    deps.broadcast({ type: 'space_updated', space: stored });
    return { space: stored, datasets };
  });

  registry.register(SPACE_COMMANDS.saveSpace, async (params): Promise<SpacesSaveResponse> => {
    const requested = typeof params.spaceId === 'string' ? params.spaceId : typeof params.id === 'string' ? params.id : '';
    const raw = asRecord(params.space ?? params) as Partial<SpaceRecord>;
    const spaceId = requested || (typeof raw.id === 'string' && raw.id) || '';
    if (!spaceId) throw commandError('A dashboard id is required.', 'bad_request');
    const existing = getSpaceRow(deps.db, spaceId);
    if (!existing) throw commandError('This dashboard no longer exists.', 'not_found');
    const next = parseSpacePayload(params, spaceId, existing.name);
    if (Array.from(next.name).length > MAX_DASHBOARD_NAME_LENGTH) {
      throw commandError('A dashboard name must contain between 1 and 80 characters.', 'bad_request');
    }
    const stored = persistSpace(deps.db, next);
    const datasets = await buildDatasets(deps.db, stored);
    writeKv(deps.db, LAST_SPACE_KV_KEY, spaceId);
    deps.broadcast({ type: 'space_updated', space: stored });
    return { space: stored, datasets };
  });

  registry.register(SPACE_COMMANDS.deleteSpace, (params) => {
    const id = requireSpaceId(params);
    requireSpace(deps.db, id);
    deleteSpaceRow(deps.db, id);
    writeKv(deps.db, datasetsKey(id), {});
    const spaces = listSpaceRows(deps.db);
    writeSpaceOrder(deps.db, spaces);
    const lastSpaceId = resolveLastSpaceId(deps.db, spaces);
    if (lastSpaceId) writeKv(deps.db, LAST_SPACE_KV_KEY, lastSpaceId);
    deps.broadcast({ type: 'space_deleted', spaceId: id });
    return { deleted: true, lastSpaceId, spaces: spaces.map(toSummary) };
  });

  registry.register(SPACE_COMMANDS.reorderSpaces, (params): SpacesReorderResponse => {
    const spaces = listSpaceRows(deps.db);
    const rawIds = params.ids ?? params.spaceIds;
    if (!Array.isArray(rawIds) || rawIds.some((id) => typeof id !== 'string')) {
      throw commandError('Cannot reorder dashboards at invalid positions.', 'bad_request');
    }
    const ids = rawIds as string[];
    const knownIds = new Set(spaces.map((space) => space.id));
    if (ids.length !== knownIds.size || new Set(ids).size !== ids.length || ids.some((id) => !knownIds.has(id))) {
      throw commandError('Cannot reorder dashboards at invalid positions.', 'bad_request');
    }
    writeSpaceOrder(deps.db, ids.map((id) => spaces.find((space) => space.id === id)!));
    const reordered = listSpaceRows(deps.db);
    deps.broadcast({ type: 'spaces_reordered', spaces: reordered.map(toSummary) });
    return { spaces: reordered.map(toSummary) };
  });

  registry.register(SPACE_COMMANDS.widgetsCatalog, (): SpaceWidgetCatalog => catalogWithSources(deps.db));

  registry.register(SPACE_COMMANDS.installWidgetSource, (params) => {
    const server = validateServer(params.server);
    const sources = readSources(deps.db);
    const next = [...sources.filter((entry) => entry.name !== server.name), server];
    writeKv(deps.db, WIDGET_SOURCES_KV_KEY, next);
    deps.broadcast({ type: 'widget_sources_changed', sources: next.map((entry) => ({ server: entry })) });
    return { sources: next.map((entry) => ({ server: entry })), catalog: catalogWithSources(deps.db) };
  });
}
