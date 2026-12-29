import type { GistSortOrder, GistsCanvasState } from './types';

export const GISTS_CANVAS_STORAGE_KEY = 'gists-canvas-state';

export const DEFAULT_GISTS_CANVAS_STATE: GistsCanvasState = {
  openGist: null,
  accountId: null,
  explorerOpen: true,
  sortOrder: 'updated',
};

const SORT_ORDERS: GistSortOrder[] = ['name-asc', 'name-desc', 'updated', 'created'];

function isSortOrder(value: unknown): value is GistSortOrder {
  return typeof value === 'string' && (SORT_ORDERS as string[]).includes(value);
}

export function normalizeGistsCanvasState(raw: unknown): GistsCanvasState {
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const nested = typeof record.state === 'object' && record.state !== null ? (record.state as Record<string, unknown>) : record;
  const rawOpen = nested.openGist;
  let openGist: GistsCanvasState['openGist'] = null;
  if (typeof rawOpen === 'object' && rawOpen !== null) {
    const candidate = rawOpen as Record<string, unknown>;
    if (typeof candidate.id === 'string' && (candidate.filename === undefined || typeof candidate.filename === 'string')) {
      openGist = { id: candidate.id, ...(candidate.filename ? { filename: candidate.filename } : {}) };
    }
  }
  return {
    openGist,
    accountId: typeof nested.accountId === 'string' ? nested.accountId : null,
    explorerOpen: typeof nested.explorerOpen === 'boolean' ? nested.explorerOpen : true,
    sortOrder: isSortOrder(nested.sortOrder) ? nested.sortOrder : 'updated',
  };
}

export function loadGistsCanvasState(): GistsCanvasState {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(GISTS_CANVAS_STORAGE_KEY);
    if (!raw) return DEFAULT_GISTS_CANVAS_STATE;
    return normalizeGistsCanvasState(JSON.parse(raw));
  } catch {
    return DEFAULT_GISTS_CANVAS_STATE;
  }
}

export function saveGistsCanvasState(state: GistsCanvasState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(GISTS_CANVAS_STORAGE_KEY, JSON.stringify({ state, version: 0 }));
  } catch {
  }
}
