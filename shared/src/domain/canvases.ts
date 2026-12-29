export const CANVAS_COMMANDS = {
  list: 'canvases_list',
  open: 'canvases_open',
  close: 'canvases_close',
  saveState: 'canvases_save_state',
  registry: 'canvases_registry',
} as const;

export const BUILTIN_CANVAS_IDS = ['browser', 'terminal', 'gists', 'editor', 'word', 'excel', 'powerpoint'] as const;

export type BuiltinCanvasId = (typeof BUILTIN_CANVAS_IDS)[number];

export const OFFICE_CANVAS_IDS = ['editor', 'word', 'excel', 'powerpoint'] as const;

export type OfficeCanvasId = (typeof OFFICE_CANVAS_IDS)[number];

const BUILTIN_CANVAS_SET: ReadonlySet<string> = new Set(BUILTIN_CANVAS_IDS);
const OFFICE_CANVAS_SET: ReadonlySet<string> = new Set(OFFICE_CANVAS_IDS);

export function isBuiltinCanvasId(value: string): value is BuiltinCanvasId {
  return BUILTIN_CANVAS_SET.has(value);
}

export function isOfficeCanvasId(value: string): value is OfficeCanvasId {
  return OFFICE_CANVAS_SET.has(value);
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

export interface CanvasCloseRequest {
  instanceId: string;
}

export interface CanvasCloseResult {
  instanceId: string;
  closed: boolean;
}

export interface CanvasSaveStateRequest {
  instanceId: string;
  state: Record<string, unknown> | null;
}

export interface CanvasSaveStateResult {
  instanceId: string;
  savedAt: string;
}

export interface CanvasStateRecord {
  instanceId: string;
  canvasId: string;
  state: Record<string, unknown> | null;
  savedAt: string;
}

export interface CanvasEventPayload {
  type: 'canvas_opened' | 'canvas_closed' | 'canvas_state_saved';
  instance?: CanvasInstance;
  instance_id?: string;
  state?: Record<string, unknown> | null;
}

export type BuiltinCanvasIconTreatment = 'full-bleed' | 'contained';

export interface BuiltinCanvasArtwork {
  icon: string;
  iconTreatment: BuiltinCanvasIconTreatment;
}

export const BUILTIN_CANVAS_ARTWORK: Record<BuiltinCanvasId, BuiltinCanvasArtwork> = {
  editor: { icon: '/canvas-icons/editor.png', iconTreatment: 'full-bleed' },
  browser: { icon: '/canvas-icons/browser.png', iconTreatment: 'full-bleed' },
  word: { icon: '/canvas-icons/word.svg', iconTreatment: 'contained' },
  excel: { icon: '/canvas-icons/excel.svg', iconTreatment: 'contained' },
  powerpoint: { icon: '/canvas-icons/powerpoint.svg', iconTreatment: 'contained' },
  terminal: { icon: '/canvas-icons/terminal.png', iconTreatment: 'full-bleed' },
  gists: { icon: '/canvas-icons/gists.png', iconTreatment: 'full-bleed' },
};

export const BUILTIN_CANVAS_LABELS: Record<BuiltinCanvasId, string> = {
  browser: 'Browser',
  terminal: 'Terminal',
  gists: 'Gists',
  editor: 'Editor',
  word: 'Word document',
  excel: 'Excel workbook',
  powerpoint: 'PowerPoint presentation',
};

export const BUILTIN_CANVAS_FILE_FILTERS: Record<OfficeCanvasId, { name: string; extensions: string[] }> = {
  editor: { name: 'Editor', extensions: [] },
  word: { name: 'Word document', extensions: ['docx'] },
  excel: { name: 'Excel workbook', extensions: ['xlsx'] },
  powerpoint: { name: 'PowerPoint presentation', extensions: ['pptx'] },
};

const PLUGIN_CANVAS_ARTWORK: Array<{ extensionId: string; canvasId: string; artwork: BuiltinCanvasId }> = [
  { extensionId: 'plugin:excel-agent:excel-canvas', canvasId: 'excel-canvas', artwork: 'excel' },
  { extensionId: 'plugin:powerpoint-agent:powerpoint-canvas', canvasId: 'powerpoint-canvas', artwork: 'powerpoint' },
  { extensionId: 'plugin:powerpoint-copilot:powerpoint-canvas', canvasId: 'powerpoint-canvas', artwork: 'powerpoint' },
  { extensionId: 'plugin:word-agent:word-canvas', canvasId: 'word-canvas', artwork: 'word' },
];

export function resolveBuiltinArtwork(identity: {
  scope?: CanvasScope;
  canvasId: string;
  extensionId?: string;
}): BuiltinCanvasArtwork | undefined {
  const mapped = PLUGIN_CANVAS_ARTWORK.find((item) => item.extensionId === identity.extensionId && item.canvasId === identity.canvasId);
  if (mapped) return BUILTIN_CANVAS_ARTWORK[mapped.artwork];
  if (identity.scope === 'builtin' && isBuiltinCanvasId(identity.canvasId)) return BUILTIN_CANVAS_ARTWORK[identity.canvasId];
  return undefined;
}

export const APP_CANVAS_ROUTE_PATTERN = '/app-canvases/:instanceId';
export const APP_BUILTIN_CANVAS_ROUTE_PATTERN = '/app-canvases/builtin/:instanceId';
export const CANVAS_WINDOW_ROUTE_PATTERN = '/canvas-window/:instanceId';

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

export const CANVAS_SESSION_HANDOFF_CHANNEL = 'canvas-session-handoff';

export interface CanvasSessionHandoffEntry {
  canvasId: string;
  extensionId: string;
  displayName?: string;
  projectId?: string;
}

export interface CanvasSessionHandoffPayload {
  entry: CanvasSessionHandoffEntry;
  options?: { input?: { artifact?: unknown } };
}

export function parseCanvasSessionHandoff(payload: unknown): CanvasSessionHandoffPayload | null {
  if (!payload || typeof payload !== 'object') return null;
  const entry = (payload as { entry?: unknown }).entry;
  if (!entry || typeof entry !== 'object') return null;
  const record = entry as Record<string, unknown>;
  if (typeof record.canvasId !== 'string' || typeof record.extensionId !== 'string') return null;
  return payload as CanvasSessionHandoffPayload;
}

export const EXTENSION_CANVAS_URL_NOT_ALLOWED_MESSAGE = 'This extension canvas URL is not allowed.';
export const EXTENSION_CANVAS_DESKTOP_REQUIRED_MESSAGE = 'Extension canvases require the desktop app.';

export const CANVAS_ERROR_MESSAGES = {
  noLongerAvailable: 'This canvas is no longer available. Try opening it again.',
  notOpen: 'This app canvas is not open. Open a canvas from Debug tools.',
  pullRequestNotOpen: 'This pull request canvas is not open. Open the pull request again.',
  offline: "Waiting for connection. We'll load this view once the app reconnects.",
  reconnect: 'Wait for the app to reconnect.',
  closing: 'This canvas is closing.',
  reloading: 'This canvas is reloading.',
  opening: 'This canvas is opening.',
  unavailable: 'This canvas is unavailable. Open it again to recover.',
  removedByPlugin: "Removed by its plugin's update",
  couldNotStartSession: 'Could not start a new session',
} as const;

export const CANVAS_MENU_LABELS = {
  backToMainWindow: 'Back to main window',
  openInNewWindow: 'Open in new window',
  startNewSession: 'Start new session',
  reloadCanvas: 'Reload canvas',
  restart: 'Restart',
  customize: 'Customize…',
  closeCanvas: 'Close canvas',
  closeWindow: 'Close window',
  tryAgain: 'Try again',
  refreshCanvasState: 'Refresh canvas state',
  openDebugTools: 'Open Debug tools',
  openCanvas: 'Open canvas',
  reload: 'Reload',
} as const;

export const BUILTIN_CANVAS_STATE_ATTENTION_MESSAGE = 'This canvas is no longer available';
