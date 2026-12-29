export const SPACE_COMMANDS = {
  listSpaces: 'spaces_list',
  getSpace: 'spaces_get',
  createSpace: 'spaces_create',
  updateSpace: 'spaces_update',
  saveSpace: 'spaces_save',
  deleteSpace: 'spaces_delete',
  reorderSpaces: 'spaces_reorder',
  widgetsCatalog: 'widgets_catalog',
  installWidgetSource: 'spaces_install_widget_source',
} as const;

export const NEW_DASHBOARD_NAME = 'New dashboard';
export const MAX_DASHBOARD_NAME_LENGTH = 80;
export const MAX_SPACE_COLUMNS = 5;
export const MAX_WIDGET_ROWS = 6;
export const DEFAULT_WIDGET_ROWS = 3;
export const DEFAULT_WIDGET_NAME = 'Widget';
export const WIDGET_NAME_MAX_LENGTH = 80;

export const SPACES_RECORD_COLLECTION = 'spaces';
export const WIDGET_SOURCES_KV_KEY = 'spaces:widget-sources';
export const WIDGET_DATASETS_KV_PREFIX = 'spaces:datasets:v2:';

export const BUILTIN_WIDGET_KINDS = ['notes', 'todo', 'clock', 'quick-links', 'activity'] as const;

export type BuiltinWidgetKind = (typeof BUILTIN_WIDGET_KINDS)[number];

export type LocalWidgetKind = Exclude<BuiltinWidgetKind, 'activity'>;

export const BUILTIN_WIDGET_LABELS: Record<BuiltinWidgetKind, string> = {
  notes: 'Notes',
  todo: 'To-do list',
  clock: 'Clock',
  'quick-links': 'Quick links',
  activity: 'Activity',
};

export const BUILTIN_WIDGET_DESCRIPTIONS: Record<BuiltinWidgetKind, string> = {
  notes: 'Write notes that stay with this space.',
  todo: 'Track tasks with a checklist.',
  clock: 'Show the current time for a timezone.',
  'quick-links': 'Keep links to the pages you open most.',
  activity: 'Recent workspaces and sessions from this app.',
};

export function isBuiltinWidgetKind(value: unknown): value is BuiltinWidgetKind {
  return typeof value === 'string' && (BUILTIN_WIDGET_KINDS as readonly string[]).includes(value);
}

export function isLocalWidgetKind(kind: BuiltinWidgetKind): kind is LocalWidgetKind {
  return kind !== 'activity';
}

export type SpaceItemType = 'issue' | 'pr';

export interface SpaceRecordScope {
  kind: 'global';
  itemType: SpaceItemType;
}

export interface SpaceRecordViewConfig {
  columns?: string[];
  groupBy?: string;
  sort?: string;
}

export interface SpaceRecordView {
  id: string;
  name: string;
  query: string;
  collapsed: boolean;
  scope: SpaceRecordScope;
  viewConfig?: SpaceRecordViewConfig;
}

export type SpaceListRenderMode = 'list' | 'table' | 'board';

export interface SpaceRecordWidget {
  type: 'widget';
  id: string;
  itemType: SpaceItemType;
  repos: string[];
  listRenderMode?: SpaceListRenderMode;
  view: SpaceRecordView;
}

export interface SpaceWidgetSize {
  columns: 1;
  rows: number;
}

export interface SpaceNotesContent {
  text: string;
}

export interface SpaceTodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface SpaceTodoContent {
  items: SpaceTodoItem[];
}

export interface SpaceClockContent {
  /** IANA timezone name, or empty string for the browser's local timezone. */
  timezone: string;
  format: '12h' | '24h';
}

export interface SpaceQuickLink {
  id: string;
  title: string;
  url: string;
}

export interface SpaceQuickLinksContent {
  links: SpaceQuickLink[];
}

export type SpaceWidgetContent = SpaceNotesContent | SpaceTodoContent | SpaceClockContent | SpaceQuickLinksContent;

export const MAX_NOTE_LENGTH = 20000;
export const MAX_TODO_ITEMS = 200;
export const MAX_TODO_TEXT_LENGTH = 500;
export const MAX_QUICK_LINKS = 100;
export const MAX_LINK_TITLE_LENGTH = 120;

export interface SpaceBuiltinWidget {
  type: 'builtin';
  id: string;
  kind: BuiltinWidgetKind;
  name: string;
  defaultSize?: SpaceWidgetSize;
  content?: SpaceWidgetContent;
}

export interface SpaceCustomWidgetSource {
  server: string;
  tool: string;
  arguments: Record<string, unknown>;
}

export type SpaceCustomWidgetBlockKind = 'list' | 'chart' | 'stat' | 'table';

export interface SpaceCustomWidgetBlockPlan {
  kind: SpaceCustomWidgetBlockKind;
  limit?: number;
  fields?: string[];
  groupBy?: string;
  timeSeries?: {
    interval: 'day' | 'week' | 'month';
    timezone?: string;
    buckets?: number;
    includeCurrent?: boolean;
    missingBuckets?: string;
    irregular?: boolean;
  };
}

export interface SpaceCustomWidgetBlock {
  id: string;
  kind: SpaceCustomWidgetBlockKind;
  title?: string;
  plan?: SpaceCustomWidgetBlockPlan;
}

export interface SpaceCustomWidgetSpec {
  version: 2;
  title?: string;
  curatedRecipe?: string;
  sources: SpaceCustomWidgetSource[];
  blocks: SpaceCustomWidgetBlock[];
}

export interface SpaceCustomWidget {
  type: 'custom';
  id: string;
  name: string;
  spec?: SpaceCustomWidgetSpec;
  restoreError?: string;
  filterValues?: Record<string, unknown>;
  chartType?: 'line' | 'bar' | 'spark' | 'stacked';
  groupBy?: string;
}

export type SpaceWidget = SpaceRecordWidget | SpaceBuiltinWidget | SpaceCustomWidget;

export interface SpaceLayout {
  columns: string[][];
  columnWidths: number[];
  sizes: Record<string, SpaceWidgetSize>;
  weights: Record<string, number>;
}

export interface SpaceSummary {
  id: string;
  name: string;
}

export interface SpaceRecord extends SpaceSummary {
  widgets: SpaceRecordWidget[];
  builtinWidgets: SpaceBuiltinWidget[];
  customWidgets: SpaceCustomWidget[];
  layout: SpaceLayout;
  updatedAt?: string;
}

export type SpacedItemState = 'open' | 'closed' | 'merged' | 'draft' | 'queued';

export interface SpaceListItem {
  id: string;
  kind: SpaceItemType;
  number: number;
  title: string;
  repoFullName: string;
  author: string;
  state: SpacedItemState;
  labels?: string[];
  updatedLabel?: string;
  description?: string;
  url?: string;
  metadata?: string;
}

export interface WidgetActivityItem {
  id: string;
  kind: 'workspace' | 'session';
  title: string;
  subtitle?: string;
  status?: string;
  updatedAt: string;
  updatedLabel?: string;
  url: string;
}

export interface WidgetCustomBlockResult {
  id: string;
  kind: SpaceCustomWidgetBlockKind;
  status: 'ok' | 'error' | 'loading';
  title?: string;
  message?: string;
  items?: SpaceListItem[];
}

export type WidgetDataset =
  | { type: 'records'; items: SpaceListItem[]; totalCount?: number; query?: string; signedIn?: boolean; error?: string }
  | { type: 'activity'; items: WidgetActivityItem[] }
  | { type: 'custom'; blocks: WidgetCustomBlockResult[] };

export type SpaceWidgetDatasets = Record<string, WidgetDataset>;

export interface WidgetSourceServer {
  name: string;
  label: string;
  config: Record<string, unknown>;
}

export interface WidgetSourceRef {
  server: WidgetSourceServer;
}

export type WidgetCatalogFamily = 'record' | 'builtin' | 'custom';

export interface SpaceCatalogEntry {
  id: string;
  family: WidgetCatalogFamily;
  title: string;
  description?: string;
  itemType?: SpaceItemType;
  widgetKind?: BuiltinWidgetKind;
  defaultView?: {
    name: string;
    query: string;
    collapsed: boolean;
    scope: SpaceRecordScope;
  };
  defaultSize?: SpaceWidgetSize;
  sourceLabel?: string;
}

export interface SpaceWidgetCatalog {
  entries: SpaceCatalogEntry[];
  sources: WidgetSourceRef[];
}

export interface SpacesListResponse {
  spaces: SpaceSummary[];
  lastSpaceId: string | null;
}

export interface SpaceGetResponse {
  space: SpaceRecord;
  datasets: SpaceWidgetDatasets;
}

export interface SpacesReorderResponse {
  spaces: SpaceSummary[];
}

export interface SpacesSaveResponse {
  space: SpaceRecord;
  datasets: SpaceWidgetDatasets;
}

export const DEFAULT_COLUMN_WIDTH = 1;
export const DEFAULT_SPACE_LAYOUT: SpaceLayout = {
  columns: [[]],
  columnWidths: [DEFAULT_COLUMN_WIDTH],
  sizes: {},
  weights: {},
};

export const RECORD_WIDGET_TEMPLATES: readonly SpaceCatalogEntry[] = [
  {
    id: 'section-pulls-authored',
    family: 'record',
    title: 'Pulls created',
    description: 'Open pull requests you authored.',
    itemType: 'pr',
    defaultView: { name: 'Pulls created', query: 'state:open author:@me', collapsed: false, scope: { kind: 'global', itemType: 'pr' } },
  },
  {
    id: 'pulls-mentioning',
    family: 'record',
    title: 'Pulls mentioned',
    description: 'Pull requests that mention you.',
    itemType: 'pr',
    defaultView: { name: 'Pulls mentioned', query: 'state:open mentions:@me', collapsed: false, scope: { kind: 'global', itemType: 'pr' } },
  },
  {
    id: 'section-issues-assigned',
    family: 'record',
    title: 'Issues assigned',
    description: 'Open issues assigned to you.',
    itemType: 'issue',
    defaultView: { name: 'Issues assigned', query: 'state:open assignee:@me', collapsed: false, scope: { kind: 'global', itemType: 'issue' } },
  },
  {
    id: 'section-issues-mentioning',
    family: 'record',
    title: 'Issues mentioned',
    description: 'Issues that mention you.',
    itemType: 'issue',
    defaultView: { name: 'Issues mentioned', query: 'state:open mentions:@me', collapsed: false, scope: { kind: 'global', itemType: 'issue' } },
  },
  {
    id: 'section-pulls-review-requests',
    family: 'record',
    title: 'Requested reviews',
    description: 'Pull requests waiting for your review.',
    itemType: 'pr',
    defaultView: { name: 'Requested reviews', query: 'state:open review-requested:@me', collapsed: false, scope: { kind: 'global', itemType: 'pr' } },
  },
];

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createDefaultWidgetContent(kind: BuiltinWidgetKind): SpaceWidgetContent | undefined {
  switch (kind) {
    case 'notes':
      return { text: '' };
    case 'todo':
      return { items: [] };
    case 'clock':
      return { timezone: '', format: '24h' };
    case 'quick-links':
      return { links: [] };
    default:
      return undefined;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function normalizeWidgetContent(kind: BuiltinWidgetKind, raw: unknown): SpaceWidgetContent | undefined {
  if (!isLocalWidgetKind(kind)) return undefined;
  const record = asRecord(raw);
  if (kind === 'notes') {
    const text = typeof record.text === 'string' ? record.text.slice(0, MAX_NOTE_LENGTH) : '';
    return { text };
  }
  if (kind === 'todo') {
    const rawItems = Array.isArray(record.items) ? record.items : [];
    const items: SpaceTodoItem[] = [];
    rawItems.slice(0, MAX_TODO_ITEMS).forEach((entry, index) => {
      const item = asRecord(entry);
      const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 80) : `todo-${index + 1}`;
      const text = typeof item.text === 'string' ? item.text.slice(0, MAX_TODO_TEXT_LENGTH) : '';
      items.push({ id, text, done: item.done === true });
    });
    return { items };
  }
  if (kind === 'clock') {
    const timezone = typeof record.timezone === 'string' ? record.timezone.trim().slice(0, 64) : '';
    const format = record.format === '12h' ? '12h' : '24h';
    return { timezone, format };
  }
  const rawLinks = Array.isArray(record.links) ? record.links : [];
  const links: SpaceQuickLink[] = [];
  rawLinks.slice(0, MAX_QUICK_LINKS).forEach((entry, index) => {
    const link = asRecord(entry);
    const url = typeof link.url === 'string' ? link.url.trim() : '';
    if (!isValidHttpUrl(url)) return;
    const id = typeof link.id === 'string' && link.id.trim() ? link.id.trim().slice(0, 80) : `link-${index + 1}`;
    const titleRaw = typeof link.title === 'string' ? link.title.trim().slice(0, MAX_LINK_TITLE_LENGTH) : '';
    links.push({ id, title: titleRaw || url, url });
  });
  return { links };
}

export function normalizeWidgetSize(size?: Partial<SpaceWidgetSize>): SpaceWidgetSize {
  const rows = Number.isFinite(size?.rows) ? Math.trunc(size!.rows!) : DEFAULT_WIDGET_ROWS;
  return { columns: 1, rows: Math.min(MAX_WIDGET_ROWS, Math.max(1, rows)) };
}

export function createRecordWidget(entry: SpaceCatalogEntry, id = entry.id): SpaceRecordWidget | null {
  if (entry.family !== 'record' || !entry.defaultView || !entry.itemType) return null;
  const itemType = entry.itemType;
  return {
    type: 'widget',
    id,
    itemType,
    repos: [],
    view: { ...entry.defaultView, id, scope: { kind: 'global', itemType } },
  };
}

export function createBuiltinWidget(entry: SpaceCatalogEntry, id: string): SpaceBuiltinWidget | null {
  if (entry.family !== 'builtin' || !entry.widgetKind) return null;
  const content = normalizeWidgetContent(entry.widgetKind, createDefaultWidgetContent(entry.widgetKind) ?? {});
  return {
    type: 'builtin',
    id,
    kind: entry.widgetKind,
    name: entry.title,
    defaultSize: entry.defaultSize,
    ...(content ? { content } : {}),
  };
}

export function createCustomWidget(entry: SpaceCatalogEntry, id: string): SpaceCustomWidget | null {
  if (entry.family !== 'custom') return null;
  return { type: 'custom', id, name: entry.title };
}

export function widgetIdsOf(space: Pick<SpaceRecord, 'widgets' | 'builtinWidgets' | 'customWidgets'>): string[] {
  return [...space.widgets, ...space.builtinWidgets, ...space.customWidgets].map((widget) => widget.id);
}

export function findWidget(space: SpaceRecord, widgetId: string): SpaceWidget | undefined {
  return (
    space.widgets.find((widget) => widget.id === widgetId) ??
    space.builtinWidgets.find((widget) => widget.id === widgetId) ??
    space.customWidgets.find((widget) => widget.id === widgetId)
  );
}

export function widgetDisplayName(widget: SpaceWidget): string {
  return widget.type === 'widget' ? widget.view.name : widget.name;
}

export function trimWidgetName(name: string): string {
  return Array.from(name.trim()).slice(0, WIDGET_NAME_MAX_LENGTH).join('').trimEnd();
}

export function createSpaceLayout(
  widgets: Array<Pick<SpaceWidget, 'id'> & { type?: SpaceWidget['type']; defaultSize?: SpaceWidgetSize; itemType?: SpaceItemType }>,
  base: SpaceLayout = DEFAULT_SPACE_LAYOUT,
): SpaceLayout {
  const knownIds = new Set(widgets.map((widget) => widget.id));
  const seen = new Set<string>();
  const columns = (base.columns.length ? base.columns : [[]]).map((column) =>
    column.filter((id) => {
      if (!knownIds.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    }),
  );
  const sizes: Record<string, SpaceWidgetSize> = {};
  for (const widget of widgets) {
    sizes[widget.id] =
      base.sizes[widget.id] ??
      (widget.type === 'builtin' && widget.defaultSize ? normalizeWidgetSize(widget.defaultSize) : normalizeWidgetSize());
  }
  const weights: Record<string, number> = {};
  for (const widget of widgets) weights[widget.id] = base.weights[widget.id] ?? sizes[widget.id].rows;
  const columnHeights = columns.map((column) => column.reduce((total, id) => total + sizes[id].rows, 0));
  for (const widget of widgets) {
    if (seen.has(widget.id)) continue;
    let target = 0;
    for (let index = 1; index < columnHeights.length; index += 1) {
      if (columnHeights[index] < columnHeights[target]) target = index;
    }
    columns[target].push(widget.id);
    columnHeights[target] += sizes[widget.id].rows;
  }
  return compactLayout({ ...base, columns, sizes, weights });
}

export function compactLayout(layout: SpaceLayout): SpaceLayout {
  const kept = layout.columns.map((column, index) => (column.length ? index : -1)).filter((index) => index >= 0);
  if (!kept.length) return { ...layout, columns: [[]], columnWidths: [DEFAULT_COLUMN_WIDTH] };
  return {
    ...layout,
    columns: kept.map((index) => layout.columns[index]),
    columnWidths: kept.map((index) => layout.columnWidths[index] ?? DEFAULT_COLUMN_WIDTH),
  };
}

export function replaceSpaceWidget(space: SpaceRecord, updated: SpaceWidget): SpaceRecord {
  return {
    ...space,
    widgets: space.widgets.map((widget) => (widget.id === updated.id && updated.type === 'widget' ? updated : widget)),
    builtinWidgets: space.builtinWidgets.map((widget) => (widget.id === updated.id && updated.type === 'builtin' ? updated : widget)),
    customWidgets: space.customWidgets.map((widget) => (widget.id === updated.id && updated.type === 'custom' ? updated : widget)),
  };
}

export function renameSpaceWidget(space: SpaceRecord, widgetId: string, name: string): SpaceRecord {
  const widget = findWidget(space, widgetId);
  if (!widget) return space;
  if (widget.type === 'widget') {
    return replaceSpaceWidget(space, { ...widget, view: { ...widget.view, name } });
  }
  return replaceSpaceWidget(space, { ...widget, name });
}

export function removeSpaceWidget(space: SpaceRecord, widgetId: string): SpaceRecord {
  const widgets = space.widgets.filter((widget) => widget.id !== widgetId);
  const builtinWidgets = space.builtinWidgets.filter((widget) => widget.id !== widgetId);
  const customWidgets = space.customWidgets.filter((widget) => widget.id !== widgetId);
  const layout = createSpaceLayout([...widgets, ...builtinWidgets, ...customWidgets], space.layout);
  return { ...space, widgets, builtinWidgets, customWidgets, layout };
}

export function addSpaceWidget(space: SpaceRecord, widget: SpaceWidget): SpaceRecord {
  const widgets = widget.type === 'widget' ? [...space.widgets, widget] : space.widgets;
  const builtinWidgets = widget.type === 'builtin' ? [...space.builtinWidgets, widget] : space.builtinWidgets;
  const customWidgets = widget.type === 'custom' ? [...space.customWidgets, widget] : space.customWidgets;
  const layout = createSpaceLayout([...widgets, ...builtinWidgets, ...customWidgets], space.layout);
  return { ...space, widgets, builtinWidgets, customWidgets, layout };
}

export function cloneWidgetWithId(widget: SpaceWidget, id: string): SpaceWidget {
  if (widget.type === 'widget') return { ...widget, id, view: { ...widget.view, id } };
  return { ...widget, id };
}

export function duplicateSpaceRecord(source: SpaceRecord, id: string, name: string): SpaceRecord {
  const suffix = id.slice(0, 6);
  const sourceWidgets: SpaceWidget[] = [...source.widgets, ...source.builtinWidgets, ...source.customWidgets];
  const idMap = new Map(sourceWidgets.map((widget) => [widget.id, `${widget.id}-${suffix}`]));
  const remap = (widget: SpaceWidget): SpaceWidget => cloneWidgetWithId(widget, idMap.get(widget.id) ?? `${widget.id}-${suffix}`);
  const widgets = source.widgets.map((widget) => remap(widget)) as SpaceRecord['widgets'];
  const builtinWidgets = source.builtinWidgets.map((widget) => remap(widget)) as SpaceRecord['builtinWidgets'];
  const customWidgets = source.customWidgets.map((widget) => remap(widget)) as SpaceRecord['customWidgets'];
  const columns = source.layout.columns.map((column) => column.map((entry) => idMap.get(entry) ?? entry));
  const sizes = Object.fromEntries(Object.entries(source.layout.sizes).map(([key, value]) => [idMap.get(key) ?? key, value]));
  const weights = Object.fromEntries(Object.entries(source.layout.weights).map(([key, value]) => [idMap.get(key) ?? key, value]));
  return {
    id,
    name,
    widgets,
    builtinWidgets,
    customWidgets,
    layout: createSpaceLayout([...widgets, ...builtinWidgets, ...customWidgets], {
      columns,
      columnWidths: [...source.layout.columnWidths],
      sizes,
      weights,
    }),
  };
}

export function widgetCatalog(): SpaceWidgetCatalog {
  const builtinEntries: SpaceCatalogEntry[] = BUILTIN_WIDGET_KINDS.map((kind) => ({
    id: `builtin-${kind}`,
    family: 'builtin',
    title: BUILTIN_WIDGET_LABELS[kind],
    description: BUILTIN_WIDGET_DESCRIPTIONS[kind],
    widgetKind: kind,
    defaultSize: { columns: 1, rows: kind === 'notes' || kind === 'todo' ? 4 : 3 },
  }));
  return {
    entries: [...RECORD_WIDGET_TEMPLATES, ...builtinEntries],
    sources: [],
  };
}
