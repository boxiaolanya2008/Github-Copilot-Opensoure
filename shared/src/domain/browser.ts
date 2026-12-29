export const BROWSER_RPC = {
  listTabs: 'browser.listTabs',
  openTab: 'browser.openTab',
  closeTab: 'browser.closeTab',
  navigate: 'browser.navigate',
  history: 'browser.history',
  saveScreenshot: 'browser.saveScreenshot',
} as const;

export type BrowserRpcMethod = (typeof BROWSER_RPC)[keyof typeof BROWSER_RPC];

export const BROWSER_EVENT_NAMES = {
  tabsChanged: 'browser.tabsChanged',
} as const;

export const DEFAULT_BROWSER_START_URL = 'https://github.com';
export const BROWSER_URL_ERROR = 'Only http and https URLs can open here.';
export const BROWSER_MIN_ZOOM = 0.5;
export const BROWSER_MAX_ZOOM = 2;
export const BROWSER_ZOOM_STEP = 0.1;
export const BROWSER_SCREENSHOT_WIDTH = 1280;
export const BROWSER_SCREENSHOT_HEIGHT = 800;

const URL_SCHEME_PATTERN = /^([a-z][a-z0-9+.-]*):/i;

// `localhost:3000` and `example.com:8080` look scheme-like but are host:port pairs.
function hasUrlScheme(value: string): boolean {
  const match = URL_SCHEME_PATTERN.exec(value);
  if (!match) return false;
  const remainder = value.slice(match[0].length);
  if (remainder.startsWith('//')) return true;
  return !/^\d+(?:[/?#]|$)/.test(remainder);
}

export function isLocalDevHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host === '[::1]' || host === '::1' || host === '0.0.0.0') return true;
  if (host.endsWith('.localhost')) return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

function candidateHost(value: string): string {
  const authority = value.split(/[/?#]/, 1)[0].toLowerCase();
  if (authority.startsWith('[')) {
    const bracket = authority.indexOf(']');
    return bracket === -1 ? authority : authority.slice(0, bracket + 1);
  }
  return authority.split(':', 1)[0];
}

export function normalizeBrowserUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (!hasUrlScheme(candidate)) {
    const scheme = isLocalDevHost(candidateHost(candidate)) ? 'http' : 'https';
    candidate = `${scheme}://${candidate}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (!parsed.hostname) return null;
  return parsed.toString();
}

export function isAllowedBrowserUrl(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.length > 0;
}

export function browserHostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '') || url;
  } catch {
    return url;
  }
}

export function browserTitleFromUrl(url: string): string {
  return browserHostLabel(url);
}

export function isSecureBrowserUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function clampBrowserZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  const clamped = Math.min(BROWSER_MAX_ZOOM, Math.max(BROWSER_MIN_ZOOM, value));
  return Math.round(clamped * 100) / 100;
}

export interface BrowserHistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: string;
}

export interface BrowserTab {
  id: string;
  url: string;
  title: string;
  faviconUrl: string | null;
  isLoading: boolean;
  history: BrowserHistoryEntry[];
  historyIndex: number;
  createdAt: string;
  updatedAt: string;
}

export type BrowserHistoryDirection = 'back' | 'forward';

let idSequence = 0;

export function createBrowserId(prefix: string): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}-${cryptoApi.randomUUID()}`;
  }
  idSequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSequence.toString(36)}`;
}

export function createBrowserHistoryEntry(
  url: string,
  title: string,
  visitedAt: string,
  id = createBrowserId('history'),
): BrowserHistoryEntry {
  return { id, url, title, visitedAt };
}

export interface BrowserTabInit {
  id?: string;
  title?: string;
  now?: string;
}

export function createBrowserTab(url: string, init: BrowserTabInit = {}): BrowserTab {
  const now = init.now ?? new Date().toISOString();
  const title = init.title?.trim() || browserTitleFromUrl(url);
  const entry = createBrowserHistoryEntry(url, title, now, createBrowserId('history'));
  return {
    id: init.id ?? createBrowserId('tab'),
    url,
    title,
    faviconUrl: null,
    isLoading: true,
    history: [entry],
    historyIndex: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function browserTabCanGoBack(tab: BrowserTab): boolean {
  return tab.historyIndex > 0;
}

export function browserTabCanGoForward(tab: BrowserTab): boolean {
  return tab.historyIndex < tab.history.length - 1;
}

export function browserTabDisplayTitle(tab: BrowserTab): string {
  return tab.title.trim() || browserTitleFromUrl(tab.url);
}

export function browserTabCurrentEntry(tab: BrowserTab): BrowserHistoryEntry | null {
  return tab.history[tab.historyIndex] ?? null;
}

function findLastHistoryIndex(history: BrowserHistoryEntry[], url: string): number {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index].url === url) return index;
  }
  return -1;
}

export interface BrowserNavigateOptions {
  title?: string;
  now?: string;
  historyIndex?: number;
}

export function navigateBrowserTab(tab: BrowserTab, url: string, options: BrowserNavigateOptions = {}): BrowserTab {
  const now = options.now ?? new Date().toISOString();
  if (typeof options.historyIndex === 'number') {
    const target = tab.history[options.historyIndex];
    if (!target) return tab;
    return {
      ...tab,
      url: target.url,
      title: target.title,
      historyIndex: options.historyIndex,
      isLoading: true,
      updatedAt: now,
    };
  }
  if (url === tab.url) {
    return { ...tab, isLoading: true, updatedAt: now };
  }
  const existingIndex = findLastHistoryIndex(tab.history, url);
  if (existingIndex >= 0) {
    const existing = tab.history[existingIndex];
    return {
      ...tab,
      url,
      title: existing.title,
      historyIndex: existingIndex,
      isLoading: true,
      updatedAt: now,
    };
  }
  const title = options.title?.trim() || browserTitleFromUrl(url);
  const entry = createBrowserHistoryEntry(url, title, now);
  const history = [...tab.history.slice(0, tab.historyIndex + 1), entry];
  return {
    ...tab,
    url,
    title,
    history,
    historyIndex: history.length - 1,
    isLoading: true,
    updatedAt: now,
  };
}

export function stepBrowserTabHistory(
  tab: BrowserTab,
  direction: BrowserHistoryDirection,
  now = new Date().toISOString(),
): BrowserTab {
  const delta = direction === 'back' ? -1 : 1;
  const nextIndex = tab.historyIndex + delta;
  const target = tab.history[nextIndex];
  if (!target) return tab;
  return {
    ...tab,
    url: target.url,
    title: target.title,
    historyIndex: nextIndex,
    isLoading: true,
    updatedAt: now,
  };
}

export interface BrowserListTabsResult {
  tabs: BrowserTab[];
}

export interface BrowserOpenTabParams {
  url: string;
  title?: string;
}

export interface BrowserOpenTabResult {
  tab: BrowserTab;
}

export interface BrowserCloseTabParams {
  id: string;
}

export interface BrowserCloseTabResult {
  id: string;
  closed: boolean;
  tabs: BrowserTab[];
}

export interface BrowserNavigateParams {
  id: string;
  url: string;
  historyIndex?: number;
}

export interface BrowserNavigateResult {
  tab: BrowserTab;
}

export interface BrowserHistoryParams {
  id?: string;
}

export interface BrowserHistoryResult {
  id: string | null;
  entries: BrowserHistoryEntry[];
  index: number;
}

export interface BrowserSaveScreenshotParams {
  id: string;
}

export interface BrowserSaveScreenshotResult {
  id: string;
  dataUrl: string;
  width: number;
  height: number;
  capturedAt: string;
}

export interface BrowserTabsChangedEvent {
  tabs: BrowserTab[];
}

export type MediaKind = 'image' | 'video' | 'audio' | 'file';

export type ThumbnailSize = 'small' | 'medium' | 'large';

export const THUMBNAIL_DIMENSIONS: Record<ThumbnailSize, number> = {
  small: 24,
  medium: 40,
  large: 64,
};

export type MediaPreviewBackground = 'auto' | 'light' | 'dark' | 'checkerboard';

export const MEDIA_PREVIEW_BACKGROUND_ORDER: MediaPreviewBackground[] = ['auto', 'light', 'dark', 'checkerboard'];

export const MEDIA_PREVIEW_BACKGROUND_LABELS: Record<MediaPreviewBackground, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
  checkerboard: 'Checkerboard',
};

export interface MediaItem {
  id: string;
  src: string;
  alt: string;
  kind?: MediaKind;
  title?: string;
  poster?: string;
}

const MEDIA_EXTENSION_KINDS: Record<string, MediaKind> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  avif: 'image',
  svg: 'image',
  bmp: 'image',
  ico: 'image',
  mp4: 'video',
  mov: 'video',
  webm: 'video',
  m4v: 'video',
  ogv: 'video',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  m4a: 'audio',
  flac: 'audio',
};

export function mediaKindFromSrc(src: string): MediaKind {
  const withoutQuery = src.split(/[?#]/, 1)[0] ?? '';
  const extension = withoutQuery.slice(withoutQuery.lastIndexOf('.') + 1).toLowerCase();
  return MEDIA_EXTENSION_KINDS[extension] ?? 'file';
}
