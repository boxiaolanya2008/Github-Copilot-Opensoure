export const SPACE_RPC = {
  list: 'spaces.list',
  get: 'spaces.get',
  create: 'spaces.create',
  update: 'spaces.update',
  delete: 'spaces.delete',
  save: 'spaces.save',
  widgetCatalog: 'widgets.catalog',
} as const;

export const SPACE_EVENT_NAMES = {
  updated: 'spaces.updated',
  deleted: 'spaces.deleted',
} as const;

export const MIN_SPACE_COLUMNS = 1;
export const MAX_SPACE_COLUMNS = 5;
export const DEFAULT_SPACE_COLUMNS = 2;
export const MAX_SPACE_NAME_LENGTH = 60;
export const MAX_SPACE_DESCRIPTION_LENGTH = 240;
export const MAX_SPACE_WIDGETS = 60;
export const MAX_SPACE_NOTE_LENGTH = 20000;

export const SPACE_WIDGET_KINDS = [
  'notes',
  'todo',
  'clock',
  'chart',
  'activity',
  'shortcuts',
  'contributions',
  'deployments',
  'ci-speed',
  'code-scanning',
] as const;

export type SpaceWidgetKind = (typeof SPACE_WIDGET_KINDS)[number];

export type SpaceWidgetSize = 'small' | 'medium' | 'wide';

export interface SpaceWidgetCatalogEntry {
  kind: SpaceWidgetKind;
  title: string;
  description: string;
  icon: string;
  size: SpaceWidgetSize;
}

export const SPACE_WIDGET_CATALOG: readonly SpaceWidgetCatalogEntry[] = [
  {
    kind: 'notes',
    title: 'Notes',
    description: 'Quick scratchpad for links, snippets and reminders attached to this space.',
    icon: '✎',
    size: 'medium',
  },
  {
    kind: 'todo',
    title: 'Todo',
    description: 'Track tasks for this space and check them off as work lands.',
    icon: '☑',
    size: 'medium',
  },
  {
    kind: 'clock',
    title: 'Clock',
    description: 'Local time across a chosen timezone.',
    icon: '◷',
    size: 'small',
  },
  {
    kind: 'chart',
    title: 'Chart',
    description: 'Visualize a metric trend for the selected period.',
    icon: '▤',
    size: 'wide',
  },
  {
    kind: 'activity',
    title: 'Recent activity',
    description: 'A feed of the latest updates in this space.',
    icon: '∿',
    size: 'wide',
  },
  {
    kind: 'shortcuts',
    title: 'Shortcuts',
    description: 'Pinned links and actions for one-click access.',
    icon: '⌘',
    size: 'small',
  },
  {
    kind: 'contributions',
    title: 'Contributions',
    description: 'Contribution calendar across repositories.',
    icon: '▦',
    size: 'medium',
  },
  {
    kind: 'deployments',
    title: 'Deployments',
    description: 'Recent deployments and their environments.',
    icon: '⇧',
    size: 'medium',
  },
  {
    kind: 'ci-speed',
    title: 'CI speed',
    description: 'Pipeline duration trend for the selected repositories.',
    icon: '⏱',
    size: 'medium',
  },
  {
    kind: 'code-scanning',
    title: 'Code scanning',
    description: 'Open code scanning alerts across repositories.',
    icon: '⛨',
    size: 'medium',
  },
];

export interface SpaceTodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface SpaceShortcut {
  id: string;
  label: string;
  url: string;
}

export interface SpaceActivityEntry {
  id: string;
  title: string;
  detail: string;
  at: string;
}

export interface SpaceNotesConfig {
  text: string;
}

export interface SpaceTodoConfig {
  items: SpaceTodoItem[];
}

export interface SpaceClockConfig {
  timezone: string;
  showSeconds: boolean;
}

export interface SpaceChartConfig {
  metric: string;
  points: number[];
}

export interface SpaceActivityConfig {
  items: SpaceActivityEntry[];
}

export interface SpaceShortcutsConfig {
  links: SpaceShortcut[];
}

export interface SpaceNetworkWidgetConfig {
  source: string;
}

export type SpaceWidgetConfig = Record<string, unknown>;

export interface SpaceWidget {
  id: string;
  kind: SpaceWidgetKind;
  title: string;
  column: number;
  order: number;
  config: SpaceWidgetConfig;
}

export interface SpaceLayout {
  columns: number;
}

export interface Space {
  id: string;
  name: string;
  description: string;
  layout: SpaceLayout;
  widgets: SpaceWidget[];
  createdAt: string;
  updatedAt: string;
}

export interface SpacePatch {
  name?: string;
  description?: string;
  layout?: Partial<SpaceLayout>;
}

export interface SpacesListParams {
  query?: string;
}

export interface SpacesListResult {
  spaces: Space[];
}

export interface SpacesGetParams {
  id: string;
}

export interface SpacesGetResult {
  space: Space;
}

export interface SpacesCreateParams {
  name: string;
  description?: string;
}

export interface SpacesCreateResult {
  space: Space;
}

export interface SpacesUpdateParams {
  id: string;
  patch: SpacePatch;
}

export interface SpacesUpdateResult {
  space: Space;
}

export interface SpacesDeleteParams {
  id: string;
}

export interface SpacesDeleteResult {
  id: string;
  deleted: boolean;
}

export interface SpacesSaveParams {
  id: string;
  layout?: Partial<SpaceLayout>;
  widgets?: SpaceWidget[];
}

export interface SpacesSaveResult {
  space: Space;
}

export interface SpacesUpdatedEvent {
  space: Space;
}

export interface SpacesDeletedEvent {
  id: string;
}

export const CHART_METRIC_OPTIONS: readonly { value: string; label: string; unit: string }[] = [
  { value: 'pull-requests', label: 'Pull requests merged', unit: 'PRs' },
  { value: 'issues-closed', label: 'Issues closed', unit: 'issues' },
  { value: 'reviews', label: 'Reviews submitted', unit: 'reviews' },
  { value: 'commits', label: 'Commits pushed', unit: 'commits' },
  { value: 'sessions', label: 'Agent sessions', unit: 'sessions' },
];

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, Math.round(numeric)));
}

function trimmedString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function rawString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : '';
}

let widgetSequence = 0;

export function newSpaceWidgetId(kind: SpaceWidgetKind): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : `${Date.now().toString(36)}${widgetSequence++}`;
  return `wid-${kind}-${uuid}`;
}

export function isKnownSpaceWidgetKind(value: unknown): value is SpaceWidgetKind {
  return typeof value === 'string' && (SPACE_WIDGET_KINDS as readonly string[]).includes(value);
}

export function spaceWidgetCatalogEntry(kind: SpaceWidgetKind): SpaceWidgetCatalogEntry {
  return SPACE_WIDGET_CATALOG.find((entry) => entry.kind === kind) ?? SPACE_WIDGET_CATALOG[0];
}

export function normalizeSpaceName(raw: unknown): string {
  const name = trimmedString(raw, MAX_SPACE_NAME_LENGTH);
  return name.length > 0 ? name : 'Untitled space';
}

export function normalizeSpaceDescription(raw: unknown): string {
  return trimmedString(raw, MAX_SPACE_DESCRIPTION_LENGTH);
}

export function normalizeSpaceColumns(raw: unknown): number {
  return clampInteger(raw, MIN_SPACE_COLUMNS, MAX_SPACE_COLUMNS, DEFAULT_SPACE_COLUMNS);
}

export function normalizeSpaceLayout(raw: unknown): SpaceLayout {
  const record = asRecord(raw);
  return { columns: normalizeSpaceColumns(record.columns) };
}

export function defaultSpaceWidgetConfig(kind: SpaceWidgetKind): SpaceWidgetConfig {
  switch (kind) {
    case 'notes':
      return { text: '' };
    case 'todo':
      return { items: [] };
    case 'clock':
      return { timezone: 'local', showSeconds: true };
    case 'chart':
      return { metric: 'pull-requests', points: [3, 5, 2, 6, 4, 7, 5] };
    case 'activity':
      return { items: [] };
    case 'shortcuts':
      return { links: [] };
    case 'contributions':
    case 'deployments':
    case 'ci-speed':
    case 'code-scanning':
      return { source: 'github' };
    default:
      return {};
  }
}

function normalizeTodoItems(raw: unknown): SpaceTodoItem[] {
  if (!Array.isArray(raw)) return [];
  const items: SpaceTodoItem[] = [];
  raw.slice(0, 100).forEach((entry, index) => {
    const record = asRecord(entry);
    const text = rawString(record.text, 500);
    if (!text.trim()) return;
    items.push({
      id: trimmedString(record.id, 80) || `todo-${index}-${Date.now().toString(36)}`,
      text,
      done: record.done === true,
    });
  });
  return items;
}

function normalizeShortcutLinks(raw: unknown): SpaceShortcut[] {
  if (!Array.isArray(raw)) return [];
  const links: SpaceShortcut[] = [];
  raw.slice(0, 40).forEach((entry, index) => {
    const record = asRecord(entry);
    const label = trimmedString(record.label, 80);
    const url = trimmedString(record.url, 2048);
    if (!label && !url) return;
    links.push({
      id: trimmedString(record.id, 80) || `link-${index}-${Date.now().toString(36)}`,
      label: label || url,
      url,
    });
  });
  return links;
}

function normalizeActivityEntries(raw: unknown): SpaceActivityEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: SpaceActivityEntry[] = [];
  raw.slice(0, 50).forEach((entry, index) => {
    const record = asRecord(entry);
    const title = trimmedString(record.title, 160);
    if (!title) return;
    entries.push({
      id: trimmedString(record.id, 80) || `activity-${index}-${Date.now().toString(36)}`,
      title,
      detail: trimmedString(record.detail, 240),
      at: trimmedString(record.at, 40) || new Date().toISOString(),
    });
  });
  return entries;
}

export function normalizeSpaceWidgetConfig(kind: SpaceWidgetKind, raw: unknown): SpaceWidgetConfig {
  const record = asRecord(raw);
  switch (kind) {
    case 'notes':
      return { text: rawString(record.text, MAX_SPACE_NOTE_LENGTH) } satisfies SpaceNotesConfig;
    case 'todo':
      return { items: normalizeTodoItems(record.items) } satisfies SpaceTodoConfig;
    case 'clock':
      return {
        timezone: trimmedString(record.timezone, 80) || 'local',
        showSeconds: record.showSeconds !== false,
      } satisfies SpaceClockConfig;
    case 'chart': {
      const metric = trimmedString(record.metric, 60) || 'pull-requests';
      const points = Array.isArray(record.points)
        ? record.points
            .slice(0, 24)
            .map((point) => (Number.isFinite(Number(point)) ? Math.max(0, Math.round(Number(point))) : 0))
        : [3, 5, 2, 6, 4, 7, 5];
      return { metric, points } satisfies SpaceChartConfig;
    }
    case 'activity':
      return { items: normalizeActivityEntries(record.items) } satisfies SpaceActivityConfig;
    case 'shortcuts':
      return { links: normalizeShortcutLinks(record.links) } satisfies SpaceShortcutsConfig;
    default:
      return { source: trimmedString(record.source, 80) || 'github' } satisfies SpaceNetworkWidgetConfig;
  }
}

export function createSpaceWidget(kind: SpaceWidgetKind, column: number, order: number, id?: string): SpaceWidget {
  const entry = spaceWidgetCatalogEntry(kind);
  return {
    id: id && id.trim() ? id.trim() : newSpaceWidgetId(kind),
    kind,
    title: entry.title,
    column: Math.max(0, Math.floor(column)),
    order: Math.max(0, Math.floor(order)),
    config: defaultSpaceWidgetConfig(kind),
  };
}

export function normalizeSpaceWidgets(raw: unknown, columnCount: number): SpaceWidget[] {
  if (!Array.isArray(raw)) return [];
  const columns = normalizeSpaceColumns(columnCount);
  const seenIds = new Set<string>();
  const candidates: SpaceWidget[] = [];
  raw.slice(0, MAX_SPACE_WIDGETS).forEach((entry) => {
    const record = asRecord(entry);
    if (!isKnownSpaceWidgetKind(record.kind)) return;
    const kind = record.kind;
    const entryMeta = spaceWidgetCatalogEntry(kind);
    let id = trimmedString(record.id, 120) || newSpaceWidgetId(kind);
    while (seenIds.has(id)) id = newSpaceWidgetId(kind);
    seenIds.add(id);
    candidates.push({
      id,
      kind,
      title: trimmedString(record.title, 80) || entryMeta.title,
      column: clampInteger(record.column, 0, columns - 1, 0),
      order: Number.isFinite(Number(record.order)) ? Math.max(0, Math.round(Number(record.order))) : 0,
      config: normalizeSpaceWidgetConfig(kind, record.config),
    });
  });

  const perColumn = new Map<number, SpaceWidget[]>();
  for (const widget of candidates) {
    const bucket = perColumn.get(widget.column) ?? [];
    bucket.push(widget);
    perColumn.set(widget.column, bucket);
  }

  const normalized: SpaceWidget[] = [];
  for (let column = 0; column < columns; column += 1) {
    const bucket = perColumn.get(column) ?? [];
    bucket.sort((left, right) => left.order - right.order);
    bucket.forEach((widget, index) => {
      normalized.push({ ...widget, column, order: index });
    });
  }
  return normalized;
}
