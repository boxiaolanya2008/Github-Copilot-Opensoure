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

export const DEFAULT_SPACE_ID = 'default';
export const DEFAULT_SPACE_NAME = 'My Work';
export const NEW_DASHBOARD_NAME = 'New dashboard';
export const MAX_DASHBOARD_NAME_LENGTH = 80;
export const MAX_SPACE_COLUMNS = 5;
export const MAX_WIDGET_ROWS = 6;
export const DEFAULT_WIDGET_ROWS = 3;
export const DEFAULT_WIDGET_NAME = 'Widget';
export const WIDGET_NAME_MAX_LENGTH = 80;

export const SPACES_RECORD_COLLECTION = 'spaces';
export const WIDGET_SOURCES_KV_KEY = 'spaces:widget-sources';

export const BUILTIN_WIDGET_KINDS = [
  'ci-speed',
  'issue-flow',
  'backlog-aging',
  'pr-volume',
  'automations',
  'merge-queue',
  'actions',
  'deployments',
  'visual-timeline',
  'code-scanning',
  'trending-repositories',
  'trending-developers',
  'contributions',
] as const;

export type BuiltinWidgetKind = (typeof BUILTIN_WIDGET_KINDS)[number];

export const BUILTIN_WIDGET_LABELS: Record<BuiltinWidgetKind, string> = {
  'ci-speed': 'CI speed',
  'issue-flow': 'Issue flow',
  'backlog-aging': 'Backlog aging',
  'pr-volume': 'PR volume',
  automations: 'Automations',
  'merge-queue': 'Merge queue',
  actions: 'Actions',
  deployments: 'Deployments',
  'visual-timeline': 'Changelog',
  'code-scanning': 'Code scanning',
  'trending-repositories': 'Trending repositories',
  'trending-developers': 'Trending developers',
  contributions: 'Contributions',
};

export const TRENDING_WIDGET_KINDS: ReadonlySet<BuiltinWidgetKind> = new Set<BuiltinWidgetKind>([
  'trending-repositories',
  'trending-developers',
]);

export function isBuiltinWidgetKind(value: unknown): value is BuiltinWidgetKind {
  return typeof value === 'string' && (BUILTIN_WIDGET_KINDS as readonly string[]).includes(value);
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
  unreadOnly?: boolean;
  listRenderMode?: SpaceListRenderMode;
  awaitingFilters?: boolean;
  view: SpaceRecordView;
}

export interface SpaceWidgetSize {
  columns: 1;
  rows: number;
}

export interface SpaceActivityFilters {
  scope?: 'author' | 'repository' | 'all';
  author?: string;
  repository?: string;
  interval?: 'day' | 'week';
  ciGroup?: string;
}

export interface SpaceContributionSettings {
  accountId?: string;
  range?: 'last-year' | number;
  repositories?: string[];
  generatedName?: string | null;
}

export interface SpaceCodeScanningFilters {
  severity?: string[];
  state?: string[];
  query?: string;
}

export interface SpaceBuiltinWidget {
  type: 'builtin';
  id: string;
  kind: BuiltinWidgetKind;
  name: string;
  defaultSize?: SpaceWidgetSize;
  listRenderMode?: Exclude<SpaceListRenderMode, 'board'>;
  repositories?: string[];
  aggregateRepositories?: boolean;
  securityAlertSource?: 'code-scanning' | 'secret-scanning' | 'dependabot' | 'security-alerts';
  securityAlertSeverity?: string[];
  codeScanningFilters?: SpaceCodeScanningFilters;
  contributionSettings?: SpaceContributionSettings;
  activityFilters?: SpaceActivityFilters;
  chartType?: 'line' | 'bar' | 'spark' | 'stacked';
  workflowRunFilters?: Record<string, unknown>;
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

export interface WidgetChartPoint {
  label: string;
  timestamp?: number;
  value: number;
  gapBefore?: boolean;
}

export interface WidgetChartSeries {
  name: string;
  points: WidgetChartPoint[];
}

export interface WidgetAutomationRow {
  id: string;
  name: string;
  workflow: string;
  status: 'enabled' | 'paused' | 'failed' | 'idle';
  lastRunLabel: string;
}

export interface WidgetDeploymentRow {
  id: string;
  environment: string;
  status: 'succeeded' | 'failed' | 'running' | 'queued' | 'timed_out' | 'paused';
  sha: string;
  actor: string;
  createdLabel: string;
  description?: string;
}

export interface WidgetWorkflowRunRow {
  id: number;
  workflow: string;
  number: number;
  title: string;
  status: 'queued' | 'in_progress' | 'completed' | 'waiting' | 'requested' | 'pending';
  conclusion?: 'success' | 'failure' | 'cancelled' | 'skipped' | 'action_required' | 'neutral' | 'stale' | 'startup_failure' | 'timed_out';
  event: string;
  branch: string;
  actor: string;
  createdLabel: string;
}

export interface WidgetMergeQueueEntry {
  id: string;
  number: number;
  title: string;
  author: string;
  state: 'QUEUED' | 'MERGEABLE' | 'UNMERGEABLE' | 'LOCKED';
  estimatedLabel?: string;
  repoFullName: string;
}

export interface WidgetSecurityAlert {
  id: string;
  kind: 'code-scanning' | 'secret-scanning' | 'dependabot';
  severity: 'critical' | 'high' | 'medium' | 'low' | 'note' | 'error' | 'warning';
  state: 'open' | 'dismissed' | 'fixed';
  title: string;
  repository: string;
  location?: string;
  number?: number;
}

export interface WidgetTrendingRepository {
  owner: string;
  name: string;
  description: string;
  language?: string;
  stars: string;
  forks: string;
  periodStars?: string;
  url?: string;
}

export interface WidgetTrendingDeveloper {
  username: string;
  name?: string;
  popularRepository?: string;
  popularRepositoryUrl?: string;
  url?: string;
}

export interface WidgetTimelineItem {
  key: string;
  kind: 'release' | 'commit' | 'pr';
  title: string;
  reference?: string;
  tagName?: string;
  isPrerelease?: boolean;
  author?: string;
  createdLabel?: string;
  repoFullName: string;
}

export interface WidgetContributionDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface WidgetContributionWeek {
  days: WidgetContributionDay[];
}

export interface WidgetContributionCalendar {
  totalContributions: number;
  weeks: WidgetContributionWeek[];
}

export interface WidgetContributionRepository {
  nameWithOwner: string;
  count: number;
}

export interface WidgetCustomBlockResult {
  id: string;
  kind: SpaceCustomWidgetBlockKind;
  status: 'ok' | 'error' | 'loading';
  title?: string;
  message?: string;
  items?: SpaceListItem[];
  series?: WidgetChartSeries[];
  xLabels?: string[];
  unit?: string;
  total?: number;
}

export type WidgetDataset =
  | { type: 'records'; items: SpaceListItem[]; totalCount?: number; query?: string }
  | { type: 'chart'; title?: string; series: WidgetChartSeries[]; xLabels?: string[]; unit?: string }
  | { type: 'automations'; tasks: WidgetAutomationRow[] }
  | { type: 'deployments'; deployments: WidgetDeploymentRow[] }
  | { type: 'actions'; runs: WidgetWorkflowRunRow[] }
  | { type: 'merge-queue'; entries: WidgetMergeQueueEntry[]; configured: boolean }
  | { type: 'security-alerts'; alerts: WidgetSecurityAlert[] }
  | { type: 'trending'; repositories: WidgetTrendingRepository[]; developers: WidgetTrendingDeveloper[] }
  | { type: 'visual-timeline'; items: WidgetTimelineItem[] }
  | {
      type: 'contributions';
      login: string;
      calendar: WidgetContributionCalendar;
      repositories: WidgetContributionRepository[];
      restricted?: number;
    }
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
  columns: [[], [], []],
  columnWidths: [DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH],
  sizes: {},
  weights: {},
};

export const RECORD_WIDGET_TEMPLATES: readonly SpaceCatalogEntry[] = [
  {
    id: 'section-pulls-authored',
    family: 'record',
    title: 'Pulls created',
    itemType: 'pr',
    defaultView: { name: 'Pulls created', query: 'state:open author:@me', collapsed: false, scope: { kind: 'global', itemType: 'pr' } },
  },
  {
    id: 'pulls-mentioning',
    family: 'record',
    title: 'Pulls mentioned',
    itemType: 'pr',
    defaultView: { name: 'Pulls mentioned', query: 'state:open mentions:@me', collapsed: false, scope: { kind: 'global', itemType: 'pr' } },
  },
  {
    id: 'section-issues-assigned',
    family: 'record',
    title: 'Issues assigned',
    itemType: 'issue',
    defaultView: { name: 'Issues assigned', query: 'state:open assignee:@me', collapsed: false, scope: { kind: 'global', itemType: 'issue' } },
  },
  {
    id: 'section-issues-mentioning',
    family: 'record',
    title: 'Issues mentioned',
    itemType: 'issue',
    defaultView: { name: 'Issues mentioned', query: 'state:open mentions:@me', collapsed: false, scope: { kind: 'global', itemType: 'issue' } },
  },
  {
    id: 'section-pulls-review-requests',
    family: 'record',
    title: 'Requested reviews',
    itemType: 'pr',
    defaultView: { name: 'Requested reviews', query: 'state:open review-requested:@me', collapsed: false, scope: { kind: 'global', itemType: 'pr' } },
  },
];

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
  return {
    type: 'builtin',
    id,
    kind: entry.widgetKind,
    name: entry.title,
    defaultSize: entry.defaultSize,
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

export function defaultSpaceRecord(id = DEFAULT_SPACE_ID, name = DEFAULT_SPACE_NAME): SpaceRecord {
  const widgets = RECORD_WIDGET_TEMPLATES.map((entry) => createRecordWidget(entry)).filter(
    (widget): widget is SpaceRecordWidget => widget !== null,
  );
  const layout = createSpaceLayout(widgets, {
    columns: [
      ['section-pulls-authored', 'section-pulls-mentioning'],
      ['section-issues-assigned', 'section-issues-mentioning'],
      ['section-pulls-review-requests'],
    ],
    columnWidths: [DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH],
    sizes: { 'section-pulls-authored': { columns: 1, rows: 3 }, 'section-issues-assigned': { columns: 1, rows: 2 } },
    weights: { 'section-pulls-authored': 3, 'section-issues-assigned': 2 },
  });
  return {
    id,
    name,
    widgets,
    builtinWidgets: [],
    customWidgets: [],
    layout,
  };
}

export function widgetCatalog(): SpaceWidgetCatalog {
  const builtinEntries: SpaceCatalogEntry[] = BUILTIN_WIDGET_KINDS.map((kind) => ({
    id: `builtin-${kind}`,
    family: 'builtin',
    title: BUILTIN_WIDGET_LABELS[kind],
    widgetKind: kind,
    defaultSize: { columns: 1, rows: kind === 'contributions' || kind === 'visual-timeline' ? 4 : 3 },
  }));
  return {
    entries: [...RECORD_WIDGET_TEMPLATES, ...builtinEntries],
    sources: [],
  };
}
