import type {
  Gist,
  GistCanvasSelection,
  GistFile,
  GistSortOrder,
  GistsCanvasPersistedState,
} from './types';

export const GISTS_CANVAS_STATE_KEY = 'gists-canvas-state';

const SORT_ORDERS: GistSortOrder[] = ['name-asc', 'name-desc', 'updated', 'created'];

export const DEFAULT_GISTS_CANVAS_STATE: GistsCanvasPersistedState = {
  openGist: null,
  accountId: null,
  explorerOpen: true,
  sortOrder: 'updated',
};

export const GIST_SORT_ORDER_LABELS: Record<GistSortOrder, string> = {
  'name-asc': 'Name (A–Z)',
  'name-desc': 'Name (Z–A)',
  updated: 'Recently updated',
  created: 'Recently created',
};

function isSortOrder(value: unknown): value is GistSortOrder {
  return typeof value === 'string' && SORT_ORDERS.includes(value as GistSortOrder);
}

function normalizeSelection(value: unknown): GistCanvasSelection | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const candidate = value as { id?: unknown; filename?: unknown };
  if (typeof candidate.id !== 'string') {
    return null;
  }
  if (candidate.filename !== undefined && typeof candidate.filename !== 'string') {
    return null;
  }
  return candidate.filename
    ? { id: candidate.id, filename: candidate.filename }
    : { id: candidate.id };
}

export function normalizeGistsCanvasState(value: unknown): GistsCanvasPersistedState {
  const record =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  const stateRecord =
    typeof record.state === 'object' && record.state !== null
      ? (record.state as Record<string, unknown>)
      : record;

  const openGist = normalizeSelection(stateRecord.openGist);
  return {
    openGist: openGist && openGist.id ? openGist : null,
    accountId: typeof stateRecord.accountId === 'string' ? stateRecord.accountId : null,
    explorerOpen:
      typeof stateRecord.explorerOpen !== 'boolean' ? true : stateRecord.explorerOpen,
    sortOrder: isSortOrder(stateRecord.sortOrder) ? stateRecord.sortOrder : 'updated',
  };
}

export function loadGistsCanvasState(): GistsCanvasPersistedState {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_GISTS_CANVAS_STATE };
  }
  try {
    const raw = localStorage.getItem(GISTS_CANVAS_STATE_KEY);
    if (!raw) {
      return { ...DEFAULT_GISTS_CANVAS_STATE };
    }
    return normalizeGistsCanvasState(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_GISTS_CANVAS_STATE };
  }
}

export function saveGistsCanvasState(state: GistsCanvasPersistedState): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(
      GISTS_CANVAS_STATE_KEY,
      JSON.stringify({ state, version: 0 }),
    );
  } catch {
    return;
  }
}

export function gistDisplayName(gist: Gist): string {
  const description = gist.description.trim();
  if (description) {
    return description;
  }
  if (gist.files.length === 1 && gist.files[0].filename.trim()) {
    return gist.files[0].filename;
  }
  return 'Untitled gist';
}

export function sortGists(gists: Gist[], order: GistSortOrder): Gist[] {
  const sorted = [...gists];
  sorted.sort((left, right) => {
    if (order === 'name-asc' || order === 'name-desc') {
      const direction = order === 'name-asc' ? 1 : -1;
      const comparison = gistDisplayName(left).localeCompare(gistDisplayName(right), undefined, {
        sensitivity: 'base',
      });
      if (comparison !== 0) {
        return comparison * direction;
      }
      return right.updatedAt.localeCompare(left.updatedAt);
    }
    if (order === 'created') {
      return right.createdAt.localeCompare(left.createdAt);
    }
    return right.updatedAt.localeCompare(left.updatedAt);
  });
  return sorted;
}

export function filterGists(gists: Gist[], query: string): Gist[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return gists;
  }
  return gists.filter((gist) => {
    if (gist.description.toLowerCase().includes(needle)) {
      return true;
    }
    if (gist.id.toLowerCase().includes(needle)) {
      return true;
    }
    return gist.files.some(
      (file) =>
        file.filename.toLowerCase().includes(needle) ||
        file.content.toLowerCase().includes(needle),
    );
  });
}

export function validateGistFilename(
  files: GistFile[],
  currentFilename: string | null,
  nextFilename: string,
): string | null {
  const trimmed = nextFilename.trim();
  if (!trimmed) {
    return 'Every file needs a filename.';
  }
  if (trimmed === currentFilename) {
    return null;
  }
  const duplicate = files.some((file) => file.filename === trimmed && file.filename !== currentFilename);
  if (duplicate) {
    return currentFilename
      ? `A file named "${trimmed}" already exists in this gist.`
      : `Filename "${trimmed}" is used more than once.`;
  }
  return null;
}

export function gistFileLanguage(filename: string): string | undefined {
  const extension = filename.includes('.') ? filename.split('.').pop()?.toLowerCase() : undefined;
  if (!extension) {
    return undefined;
  }
  const languages: Record<string, string> = {
    ts: 'TypeScript',
    tsx: 'TypeScript',
    js: 'JavaScript',
    jsx: 'JavaScript',
    json: 'JSON',
    md: 'Markdown',
    css: 'CSS',
    html: 'HTML',
    py: 'Python',
    rb: 'Ruby',
    go: 'Go',
    rs: 'Rust',
    sh: 'Shell',
    yml: 'YAML',
    yaml: 'YAML',
    toml: 'TOML',
    txt: 'Text',
  };
  return languages[extension];
}

export function formatGistRelativeTime(isoTimestamp: string, now = Date.now()): string {
  const timestamp = Date.parse(isoTimestamp);
  if (Number.isNaN(timestamp)) {
    return '';
  }
  const elapsedSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (elapsedSeconds < 60) {
    return 'just now';
  }
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m ago`;
  }
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) {
    return `${elapsedHours}h ago`;
  }
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 30) {
    return `${elapsedDays}d ago`;
  }
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function findGist(gists: Gist[], selection: GistCanvasSelection | null): Gist | null {
  if (!selection) {
    return null;
  }
  return gists.find((gist) => gist.id === selection.id) ?? null;
}

export function findGistFile(gist: Gist | null, selection: GistCanvasSelection | null): GistFile | null {
  if (!gist || gist.files.length === 0) {
    return null;
  }
  if (selection?.filename) {
    const matched = gist.files.find((file) => file.filename === selection.filename);
    if (matched) {
      return matched;
    }
  }
  return gist.files[0];
}
