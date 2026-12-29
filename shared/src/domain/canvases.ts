export const CANVAS_COMMANDS = {
  list: 'canvases_list',
  get: 'canvases_get',
  open: 'canvases_open',
  update: 'canvases_update',
  close: 'canvases_close',
  delete: 'canvases_delete',
  saveState: 'canvases_save_state',
  registry: 'canvases_registry',
} as const;

export const CANVAS_COLLECTION = 'canvases';

export const CANVAS_TYPE_IDS = ['document', 'editor', 'chart', 'gist', 'browser', 'terminal', 'word', 'excel', 'powerpoint'] as const;

export type CanvasTypeId = (typeof CANVAS_TYPE_IDS)[number];

export const BUILTIN_CANVAS_IDS = CANVAS_TYPE_IDS;

const BUILTIN_CANVAS_SET: ReadonlySet<string> = new Set(CANVAS_TYPE_IDS);

export function isBuiltinCanvasId(value: string): value is CanvasTypeId {
  return BUILTIN_CANVAS_SET.has(value);
}

export type CanvasScope = 'app' | 'extension' | 'builtin';

export type CanvasPresentation = 'route' | 'window' | 'embedded' | 'dialog';

export type CanvasLifetime = 'persistent' | 'transient';

export type CanvasStatus = 'opening' | 'ready' | 'reconnecting' | 'unavailable' | 'closing' | 'error';

export type CanvasLoadingVerb = 'loading' | 'restarting';

export type CanvasHostMode = 'route' | 'window' | 'embedded';

export interface CanvasInstance {
  instanceId: string;
  canvasId: string;
  extensionId: string;
  scope: CanvasScope;
  presentation: CanvasPresentation;
  lifetime: CanvasLifetime;
  title: string;
  url?: string;
  ownerId?: string;
  sessionId?: string;
  projectId?: string;
  hostId?: string;
  status: CanvasStatus;
  generation: number;
  reloadRevision?: number;
  error?: string;
  inWindow?: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  state?: Record<string, unknown>;
}

export interface CanvasRegistryEntry {
  extensionId: string;
  canvasId: string;
  displayName: string;
  description: string;
  scope: CanvasScope;
  icon?: string;
  url?: string;
  pluginId?: string;
  projectId?: string;
  hostId?: string;
  enabled?: boolean;
  builtin?: boolean;
}

export interface CanvasRegistryScope {
  extensionId: string;
  displayName: string;
  entries: CanvasRegistryEntry[];
}

export interface CanvasRegistrySnapshot {
  entries: CanvasRegistryEntry[];
  scopes: CanvasRegistryScope[];
}

export interface CanvasListRequest {
  scope?: CanvasScope;
  ownerId?: string;
  sessionId?: string;
  includeClosed?: boolean;
}

export interface CanvasListResult {
  instances: CanvasInstance[];
}

export interface CanvasGetResult {
  instance: CanvasInstance;
}

export interface CanvasOpenRequest {
  canvasId: string;
  extensionId?: string;
  title?: string;
  url?: string;
  scope?: CanvasScope;
  presentation?: CanvasPresentation;
  lifetime?: CanvasLifetime;
  ownerId?: string;
  sessionId?: string;
  projectId?: string;
  hostId?: string;
  inWindow?: boolean;
  state?: Record<string, unknown>;
}

export interface CanvasOpenResult {
  instance: CanvasInstance;
  created: boolean;
}

export interface CanvasUpdateRequest {
  instanceId: string;
  title?: string;
  state?: Record<string, unknown> | null;
}

export interface CanvasCloseRequest {
  instanceId: string;
}

export interface CanvasCloseResult {
  instanceId: string;
  closed: boolean;
}

export interface CanvasDeleteResult {
  instanceId: string;
  deleted: boolean;
}

export interface CanvasSaveStateRequest {
  instanceId: string;
  state: Record<string, unknown> | null;
}

export interface CanvasSaveStateResult {
  instanceId: string;
  savedAt: string;
}

export interface CanvasEventPayload {
  type: 'canvas_opened' | 'canvas_updated' | 'canvas_closed' | 'canvas_deleted' | 'canvas_state_saved';
  instance?: CanvasInstance;
  instance_id?: string;
  state?: Record<string, unknown> | null;
}

export type BuiltinCanvasIconTreatment = 'full-bleed' | 'contained';

export interface BuiltinCanvasArtwork {
  icon: string;
  iconTreatment: BuiltinCanvasIconTreatment;
}

export interface CanvasTypeDefinition {
  canvasId: CanvasTypeId;
  displayName: string;
  description: string;
  icon: string;
}

export const CANVAS_TYPE_DEFINITIONS: readonly CanvasTypeDefinition[] = [
  { canvasId: 'document', displayName: 'Document', description: 'Write and edit a document that persists in the app.', icon: '/canvas-icons/editor.png' },
  { canvasId: 'editor', displayName: 'Code editor', description: 'Create a code file and save its contents.', icon: '/canvas-icons/editor.png' },
  { canvasId: 'chart', displayName: 'Chart', description: 'Build a bar or line chart from your own data rows.', icon: '/canvas-icons/editor.png' },
  { canvasId: 'gist', displayName: 'Gist draft', description: 'Draft a snippet with a filename and content.', icon: '/canvas-icons/gists.png' },
  { canvasId: 'browser', displayName: 'Browser', description: 'Open a web page side by side.', icon: '/canvas-icons/browser.png' },
  { canvasId: 'terminal', displayName: 'Terminal', description: 'Run commands in a workspace directory.', icon: '/canvas-icons/terminal.png' },
  { canvasId: 'word', displayName: 'Word document', description: 'Draft a document with a title and body text.', icon: '/canvas-icons/word.svg' },
  { canvasId: 'excel', displayName: 'Spreadsheet', description: 'Edit a grid of cells.', icon: '/canvas-icons/excel.svg' },
  { canvasId: 'powerpoint', displayName: 'Presentation', description: 'Edit slides with a title and body.', icon: '/canvas-icons/powerpoint.svg' },
];

export const BUILTIN_CANVAS_ARTWORK: Record<CanvasTypeId, BuiltinCanvasArtwork> = {
  document: { icon: '/canvas-icons/editor.png', iconTreatment: 'full-bleed' },
  editor: { icon: '/canvas-icons/editor.png', iconTreatment: 'full-bleed' },
  chart: { icon: '/canvas-icons/editor.png', iconTreatment: 'full-bleed' },
  gist: { icon: '/canvas-icons/gists.png', iconTreatment: 'full-bleed' },
  browser: { icon: '/canvas-icons/browser.png', iconTreatment: 'full-bleed' },
  terminal: { icon: '/canvas-icons/terminal.png', iconTreatment: 'full-bleed' },
  word: { icon: '/canvas-icons/word.svg', iconTreatment: 'contained' },
  excel: { icon: '/canvas-icons/excel.svg', iconTreatment: 'contained' },
  powerpoint: { icon: '/canvas-icons/powerpoint.svg', iconTreatment: 'contained' },
};

export const BUILTIN_CANVAS_LABELS: Record<CanvasTypeId, string> = {
  document: 'Document',
  editor: 'Code editor',
  chart: 'Chart',
  gist: 'Gist draft',
  browser: 'Browser',
  terminal: 'Terminal',
  word: 'Word document',
  excel: 'Spreadsheet',
  powerpoint: 'Presentation',
};

export function resolveBuiltinArtwork(identity: {
  scope?: CanvasScope;
  canvasId: string;
  extensionId?: string;
}): BuiltinCanvasArtwork | undefined {
  if (identity.scope === 'builtin' && isBuiltinCanvasId(identity.canvasId)) return BUILTIN_CANVAS_ARTWORK[identity.canvasId];
  return undefined;
}

export function canvasTypeDefinition(canvasId: string): CanvasTypeDefinition | undefined {
  return CANVAS_TYPE_DEFINITIONS.find((entry) => entry.canvasId === canvasId);
}

export function createCanvasRegistrySnapshot(): CanvasRegistrySnapshot {
  const entries: CanvasRegistryEntry[] = CANVAS_TYPE_DEFINITIONS.map((definition) => ({
    extensionId: 'builtin',
    canvasId: definition.canvasId,
    displayName: definition.displayName,
    description: definition.description,
    scope: 'builtin',
    icon: definition.icon,
    enabled: true,
    builtin: true,
  }));
  return {
    entries,
    scopes: [{ extensionId: 'builtin', displayName: 'Builtin', entries }],
  };
}

export interface DocumentCanvasState {
  title: string;
  content: string;
}

export interface EditorCanvasState {
  language: string;
  content: string;
}

export interface ChartCanvasRow {
  label: string;
  value: number;
}

export interface ChartCanvasState {
  title: string;
  chartType: 'bar' | 'line';
  rows: ChartCanvasRow[];
}

export interface GistCanvasState {
  filename: string;
  description: string;
  content: string;
}

export interface BrowserCanvasState {
  url: string;
}

export interface TerminalCanvasState {
  workspaceId: string;
  cwd: string;
}

export interface WordCanvasState {
  title: string;
  content: string;
}

export interface ExcelCanvasState {
  sheetName: string;
  rows: string[][];
}

export interface PowerPointSlideState {
  id: string;
  title: string;
  body: string;
}

export interface PowerPointCanvasState {
  slides: PowerPointSlideState[];
}

export const CANVAS_EDITOR_LANGUAGES = ['typescript', 'javascript', 'json', 'markdown', 'python', 'shell', 'plaintext'] as const;

const MAX_CANVAS_TEXT_LENGTH = 200000;
const MAX_CHART_ROWS = 200;
const EXCEL_DEFAULT_ROWS = 8;
const EXCEL_DEFAULT_COLUMNS = 4;
const MAX_EXCEL_ROWS = 200;
const MAX_EXCEL_COLUMNS = 26;
const MAX_SLIDES = 100;

function defaultExcelRows(): string[][] {
  return Array.from({ length: EXCEL_DEFAULT_ROWS }, () => Array.from({ length: EXCEL_DEFAULT_COLUMNS }, () => ''));
}

export function createDefaultCanvasState(canvasId: string): Record<string, unknown> {
  switch (canvasId) {
    case 'document':
      return { title: 'Untitled document', content: '' } satisfies DocumentCanvasState;
    case 'editor':
      return { language: 'typescript', content: '' } satisfies EditorCanvasState;
    case 'chart':
      return { title: 'New chart', chartType: 'bar', rows: [] } satisfies ChartCanvasState;
    case 'gist':
      return { filename: 'snippet.txt', description: '', content: '' } satisfies GistCanvasState;
    case 'browser':
      return { url: '' } satisfies BrowserCanvasState;
    case 'terminal':
      return { workspaceId: '', cwd: '' } satisfies TerminalCanvasState;
    case 'word':
      return { title: 'Untitled document', content: '' } satisfies WordCanvasState;
    case 'excel':
      return { sheetName: 'Sheet1', rows: defaultExcelRows() } satisfies ExcelCanvasState;
    case 'powerpoint':
      return { slides: [{ id: 'slide-1', title: '', body: '' }] } satisfies PowerPointCanvasState;
    default:
      return {};
  }
}

function text(value: unknown, fallback: string, maxLength = MAX_CANVAS_TEXT_LENGTH): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function normalizeCanvasState(canvasId: string, raw: unknown): Record<string, unknown> {
  const record = asRecord(raw);
  switch (canvasId) {
    case 'document':
      return { title: text(record.title, 'Untitled document', 200), content: text(record.content, '') };
    case 'editor': {
      const language = typeof record.language === 'string' && record.language.trim() ? record.language.trim().slice(0, 40) : 'plaintext';
      return { language, content: text(record.content, '') };
    }
    case 'chart': {
      const rawRows = Array.isArray(record.rows) ? record.rows : [];
      const rows: ChartCanvasRow[] = [];
      for (const entry of rawRows.slice(0, MAX_CHART_ROWS)) {
        const row = asRecord(entry);
        const value = typeof row.value === 'number' && Number.isFinite(row.value) ? row.value : Number(row.value);
        rows.push({ label: text(row.label, '', 80), value: Number.isFinite(value) ? value : 0 });
      }
      return {
        title: text(record.title, 'New chart', 200),
        chartType: record.chartType === 'line' ? 'line' : 'bar',
        rows,
      };
    }
    case 'gist':
      return {
        filename: text(record.filename, 'snippet.txt', 200),
        description: text(record.description, '', 500),
        content: text(record.content, ''),
      };
    case 'browser':
      return { url: text(record.url, '', 2048) };
    case 'terminal':
      return { workspaceId: text(record.workspaceId, '', 200), cwd: text(record.cwd, '', 1024) };
    case 'word':
      return { title: text(record.title, 'Untitled document', 200), content: text(record.content, '') };
    case 'excel': {
      const rawRows = Array.isArray(record.rows) ? record.rows : [];
      const rows = rawRows.slice(0, MAX_EXCEL_ROWS).map((row) => {
        const cells = Array.isArray(row) ? row : [];
        const width = Math.min(MAX_EXCEL_COLUMNS, Math.max(EXCEL_DEFAULT_COLUMNS, cells.length));
        return Array.from({ length: width }, (_, index) => (typeof cells[index] === 'string' ? (cells[index] as string).slice(0, 1000) : ''));
      });
      return {
        sheetName: text(record.sheetName, 'Sheet1', 80),
        rows: rows.length > 0 ? rows : defaultExcelRows(),
      };
    }
    case 'powerpoint': {
      const rawSlides = Array.isArray(record.slides) ? record.slides : [];
      const slides: PowerPointSlideState[] = [];
      rawSlides.slice(0, MAX_SLIDES).forEach((entry, index) => {
        const slide = asRecord(entry);
        slides.push({
          id: typeof slide.id === 'string' && slide.id.trim() ? slide.id.trim().slice(0, 80) : `slide-${index + 1}`,
          title: text(slide.title, '', 200),
          body: text(slide.body, ''),
        });
      });
      return { slides: slides.length > 0 ? slides : [{ id: 'slide-1', title: '', body: '' }] };
    }
    default:
      return {};
  }
}

export function readDocumentState(state: Record<string, unknown> | undefined): DocumentCanvasState {
  return normalizeCanvasState('document', state) as unknown as DocumentCanvasState;
}

export function readEditorState(state: Record<string, unknown> | undefined): EditorCanvasState {
  return normalizeCanvasState('editor', state) as unknown as EditorCanvasState;
}

export function readChartState(state: Record<string, unknown> | undefined): ChartCanvasState {
  return normalizeCanvasState('chart', state) as unknown as ChartCanvasState;
}

export function readGistState(state: Record<string, unknown> | undefined): GistCanvasState {
  return normalizeCanvasState('gist', state) as unknown as GistCanvasState;
}

export function readBrowserState(state: Record<string, unknown> | undefined): BrowserCanvasState {
  return normalizeCanvasState('browser', state) as unknown as BrowserCanvasState;
}

export function readTerminalState(state: Record<string, unknown> | undefined): TerminalCanvasState {
  return normalizeCanvasState('terminal', state) as unknown as TerminalCanvasState;
}

export function readWordState(state: Record<string, unknown> | undefined): WordCanvasState {
  return normalizeCanvasState('word', state) as unknown as WordCanvasState;
}

export function readExcelState(state: Record<string, unknown> | undefined): ExcelCanvasState {
  return normalizeCanvasState('excel', state) as unknown as ExcelCanvasState;
}

export function readPowerPointState(state: Record<string, unknown> | undefined): PowerPointCanvasState {
  return normalizeCanvasState('powerpoint', state) as unknown as PowerPointCanvasState;
}

export const APP_CANVAS_ROUTE_PATTERN = '/app-canvases/:instanceId';
export const APP_BUILTIN_CANVAS_ROUTE_PATTERN = '/app-canvases/builtin/:instanceId';
export const CANVAS_WINDOW_ROUTE_PATTERN = '/canvas-window/:instanceId';
export const CANVAS_GALLERY_ROUTE_PATH = '/canvases';

export function appCanvasPath(instanceId: string): string {
  return `/app-canvases/${encodeURIComponent(instanceId)}`;
}

export function builtinCanvasPath(instanceId: string): string {
  return `/app-canvases/builtin/${encodeURIComponent(instanceId)}`;
}

export function canvasWindowPath(instanceId: string): string {
  return `/canvas-window/${encodeURIComponent(instanceId)}`;
}

export function isCanvasWindowPath(pathname: string): boolean {
  return /^\/canvas-window\/[^/]+\/?$/.test(pathname);
}

export function appCanvasHeadingId(instanceId: string): string {
  return `app-canvas-heading-${instanceId}`;
}

export const CANVAS_LOADING_GENERIC_LABELS: ReadonlySet<string> = new Set(['app canvas', 'canvas']);

export function canvasLoadingLabel(title?: string | null, verb: CanvasLoadingVerb = 'loading'): string {
  const trimmed = title?.trim();
  const subject = trimmed && !CANVAS_LOADING_GENERIC_LABELS.has(trimmed.toLowerCase()) ? trimmed : 'canvas';
  return verb === 'restarting' ? `Restarting ${subject}…` : `Loading ${subject}…`;
}

export const EXTENSION_CANVAS_URL_NOT_ALLOWED_MESSAGE = 'This extension canvas URL is not allowed.';

export const CANVAS_ERROR_MESSAGES = {
  noLongerAvailable: 'This canvas is no longer available. Try opening it again.',
  notOpen: 'This app canvas is not open. Open a canvas from Debug tools.',
  pullRequestNotOpen: 'This pull request canvas is not open. Open the pull request again.',
  offline: 'Waiting for the app to confirm canvas availability.',
  closing: 'This canvas is closing.',
  unavailable: 'This canvas is unavailable. Open it again to recover.',
} as const;

export const CANVAS_MENU_LABELS = {
  backToMainWindow: 'Back to main window',
  openInNewWindow: 'Open in new window',
  openCanvas: 'Open canvas',
  startNewSession: 'Start new session',
  reloadCanvas: 'Reload canvas',
  restart: 'Restart',
  customize: 'Customize…',
  closeCanvas: 'Close canvas',
  closeWindow: 'Close window',
  tryAgain: 'Try again',
} as const;
