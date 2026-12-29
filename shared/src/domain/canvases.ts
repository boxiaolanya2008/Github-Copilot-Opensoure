export type CanvasSource = 'builtin' | 'extension';

export type BuiltinCanvasKind =
  | 'document'
  | 'editor'
  | 'office'
  | 'word'
  | 'excel'
  | 'powerpoint'
  | 'gist'
  | 'browser'
  | 'chart'
  | 'terminal';

export type ExtensionCanvasKind = `extension:${string}`;

export type CanvasKind = BuiltinCanvasKind | ExtensionCanvasKind | string;

export type CanvasStateValue = Record<string, unknown>;

export interface CanvasTypeDescriptor {
  kind: string;
  title: string;
  icon: string;
  description: string;
  source: CanvasSource;
  defaultTitle?: string;
  fileExtensions?: string[];
}

export interface CanvasRecord {
  id: string;
  spaceId: string | null;
  kind: string;
  title: string;
  state: CanvasStateValue;
}

export interface DocumentCanvasState extends CanvasStateValue {
  content: string;
  format?: 'markdown' | 'plain';
}

export interface EditorCanvasState extends CanvasStateValue {
  path: string;
  content: string;
  language?: string;
}

export interface OfficeCanvasState extends CanvasStateValue {
  format: 'word' | 'excel' | 'powerpoint';
  fileName?: string;
  path?: string;
  content?: string;
}

export interface GistFileEntry {
  filename: string;
  content: string;
  language?: string;
}

export interface GistCanvasState extends CanvasStateValue {
  gistId?: string;
  filename?: string;
  files?: GistFileEntry[];
}

export interface BrowserCanvasState extends CanvasStateValue {
  url: string;
  title?: string;
}

export interface ChartSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface ChartCanvasState extends CanvasStateValue {
  title?: string;
  chartType?: 'bar' | 'line' | 'pie' | 'area' | 'scatter';
  labels: string[];
  series: ChartSeries[];
}

export interface TerminalCanvasState extends CanvasStateValue {
  cwd?: string;
  lines: string[];
}

export interface ExtensionCanvasState extends CanvasStateValue {
  extensionId?: string;
  canvasId?: string;
  url?: string;
  sandbox?: boolean;
}

export const CANVAS_CHANGED_EVENT = 'canvases.changed';

export const CANVAS_RPC = {
  list: 'canvases.list',
  registry: 'canvases.registry',
  open: 'canvases.open',
  get: 'canvases.get',
  close: 'canvases.close',
  saveState: 'canvases.saveState',
} as const;

export interface CanvasChangedEvent {
  action: 'opened' | 'updated' | 'closed';
  canvasId: string;
  canvas?: CanvasRecord;
}

const BUILTIN_CANVAS_TYPES: CanvasTypeDescriptor[] = [
  {
    kind: 'document',
    title: 'Document',
    icon: 'document',
    description: 'Write and organize markdown notes.',
    source: 'builtin',
    defaultTitle: 'Untitled document',
  },
  {
    kind: 'editor',
    title: 'Code editor',
    icon: 'editor',
    description: 'Open a workspace file in a syntax-aware editor.',
    source: 'builtin',
    defaultTitle: 'Untitled file',
    fileExtensions: ['ts', 'tsx', 'js', 'json', 'md', 'css', 'py'],
  },
  {
    kind: 'office',
    title: 'Office document',
    icon: 'office',
    description: 'Preview Word, Excel and PowerPoint files.',
    source: 'builtin',
    defaultTitle: 'Office document',
    fileExtensions: ['docx', 'xlsx', 'pptx'],
  },
  {
    kind: 'word',
    title: 'Word document',
    icon: 'word',
    description: 'Edit a Word document.',
    source: 'builtin',
    defaultTitle: 'Word document',
    fileExtensions: ['docx'],
  },
  {
    kind: 'excel',
    title: 'Excel workbook',
    icon: 'excel',
    description: 'Edit an Excel workbook.',
    source: 'builtin',
    defaultTitle: 'Excel workbook',
    fileExtensions: ['xlsx'],
  },
  {
    kind: 'powerpoint',
    title: 'PowerPoint presentation',
    icon: 'powerpoint',
    description: 'Edit a PowerPoint presentation.',
    source: 'builtin',
    defaultTitle: 'PowerPoint presentation',
    fileExtensions: ['pptx'],
  },
  {
    kind: 'gist',
    title: 'Gist',
    icon: 'gist',
    description: 'Create and edit files in a GitHub Gist.',
    source: 'builtin',
    defaultTitle: 'New gist',
  },
  {
    kind: 'browser',
    title: 'Browser',
    icon: 'browser',
    description: 'Open a web page in a sandboxed preview.',
    source: 'builtin',
    defaultTitle: 'New browser tab',
  },
  {
    kind: 'chart',
    title: 'Chart',
    icon: 'chart',
    description: 'Visualize series data as a chart.',
    source: 'builtin',
    defaultTitle: 'Untitled chart',
  },
  {
    kind: 'terminal',
    title: 'Terminal',
    icon: 'terminal',
    description: 'Run commands in the workspace shell.',
    source: 'builtin',
    defaultTitle: 'Terminal',
  },
];

export const CANVAS_TYPE_CATALOG: CanvasTypeDescriptor[] = BUILTIN_CANVAS_TYPES;

const CANVAS_KIND_ALIASES: Record<string, string> = {
  gists: 'gist',
  code: 'editor',
  markdown: 'document',
  notes: 'document',
  pptx: 'powerpoint',
  docx: 'word',
  xlsx: 'excel',
};

const BUILTIN_KIND_LOOKUP = new Map<string, CanvasTypeDescriptor>(
  BUILTIN_CANVAS_TYPES.map((descriptor) => [descriptor.kind, descriptor]),
);

const EXTENSION_KIND_PREFIX = 'extension:';

export function isExtensionCanvasKind(kind: string): boolean {
  return typeof kind === 'string' && kind.startsWith(EXTENSION_KIND_PREFIX) && kind.length > EXTENSION_KIND_PREFIX.length;
}

export function normalizeCanvasKind(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return trimmed;
  if (isExtensionCanvasKind(trimmed)) return trimmed;
  const lowered = trimmed.toLowerCase();
  return CANVAS_KIND_ALIASES[lowered] ?? lowered;
}

export function extensionCanvasKind(extensionId: string, canvasId: string): ExtensionCanvasKind {
  return `${EXTENSION_KIND_PREFIX}${encodeURIComponent(extensionId)}:${encodeURIComponent(canvasId)}`;
}

export function parseExtensionCanvasKind(kind: string): { extensionId: string; canvasId: string } | null {
  if (!isExtensionCanvasKind(kind)) return null;
  const body = kind.slice(EXTENSION_KIND_PREFIX.length);
  const separator = body.indexOf(':');
  if (separator <= 0 || separator === body.length - 1) return null;
  try {
    const extensionId = decodeURIComponent(body.slice(0, separator));
    const canvasId = decodeURIComponent(body.slice(separator + 1));
    if (!extensionId || !canvasId) return null;
    return { extensionId, canvasId };
  } catch {
    return null;
  }
}

export function isBuiltinCanvasKind(kind: string): boolean {
  return BUILTIN_KIND_LOOKUP.has(kind);
}

export function isKnownCanvasKind(kind: string): boolean {
  return isBuiltinCanvasKind(kind) || isExtensionCanvasKind(kind) || BUILTIN_KIND_LOOKUP.has(normalizeCanvasKind(kind));
}

export function findCanvasType(kind: string): CanvasTypeDescriptor | undefined {
  return BUILTIN_KIND_LOOKUP.get(kind) ?? BUILTIN_KIND_LOOKUP.get(normalizeCanvasKind(kind));
}

export function describeExtensionCanvasKind(kind: string, title?: string): CanvasTypeDescriptor {
  const parsed = parseExtensionCanvasKind(kind);
  const displayTitle = title ?? parsed?.canvasId ?? 'Extension canvas';
  return {
    kind,
    title: displayTitle,
    icon: 'extension',
    description: `Canvas provided by the ${parsed?.extensionId ?? 'extension'} extension.`,
    source: 'extension',
    defaultTitle: displayTitle,
  };
}

export function describeCanvasKind(kind: string, title?: string): CanvasTypeDescriptor {
  const builtin = findCanvasType(kind);
  if (builtin) {
    return {
      ...builtin,
      title: title ?? builtin.title,
      defaultTitle: title ?? builtin.defaultTitle ?? builtin.title,
    };
  }
  if (isExtensionCanvasKind(kind)) return describeExtensionCanvasKind(kind, title);
  return {
    kind,
    title: title ?? kind,
    icon: 'extension',
    description: 'This canvas type is not registered.',
    source: 'extension',
    defaultTitle: title ?? kind,
  };
}

export function createDefaultCanvasState(rawKind: string): CanvasStateValue {
  const kind = normalizeCanvasKind(rawKind);
  switch (kind) {
    case 'document':
      return { content: '', format: 'markdown' };
    case 'editor':
      return { path: '', content: '', language: 'plaintext' };
    case 'office':
      return { format: 'word', fileName: '', content: '' };
    case 'word':
      return { format: 'word', fileName: '', content: '' };
    case 'excel':
      return { format: 'excel', fileName: '', content: '' };
    case 'powerpoint':
      return { format: 'powerpoint', fileName: '', content: '' };
    case 'gist':
      return { gistId: '', files: [] };
    case 'browser':
      return { url: '' };
    case 'chart':
      return {
        chartType: 'bar',
        labels: ['A', 'B', 'C'],
        series: [{ name: 'Series 1', values: [4, 7, 3] }],
      };
    case 'terminal':
      return { cwd: '~', lines: [] };
    default:
      return isExtensionCanvasKind(rawKind) ? { url: '' } : {};
  }
}

export function normalizeCanvasState(raw: unknown): CanvasStateValue {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as CanvasStateValue;
}

export interface ListCanvasesParams {
  spaceId?: string;
}

export interface OpenCanvasParams {
  spaceId?: string;
  kind: string;
  title?: string;
  state?: CanvasStateValue;
}

export interface GetCanvasParams {
  id: string;
}

export interface CloseCanvasParams {
  id: string;
}

export interface SaveCanvasStateParams {
  id: string;
  state: CanvasStateValue;
}

export interface CloseCanvasResult {
  id: string;
  closed: boolean;
}

export type ListCanvasesResult = CanvasRecord[];
export type OpenCanvasResult = CanvasRecord;
export type GetCanvasResult = CanvasRecord;
export type SaveCanvasStateResult = CanvasRecord;
export type CanvasRegistryResult = CanvasTypeDescriptor[];
