export const BROWSER_PREVIEW_LABEL_PREFIX = 'browser-preview-';

export const BROWSER_COMMANDS = {
  listTabs: 'browser_list_tabs',
  openTab: 'browser_open_tab',
  closeTab: 'browser_close_tab',
  navigate: 'browser_navigate',
  history: 'browser_history',
} as const;

export type BrowserCommandName = (typeof BROWSER_COMMANDS)[keyof typeof BROWSER_COMMANDS];

export type BrowserUrlErrorCode = 'invalid-url' | 'unsupported-scheme' | 'unsupported-host' | 'credentials';

export type BrowserColorScheme = 'light' | 'dark' | 'system';

export type BrowserHistoryAction = 'back' | 'forward' | 'reload';

export interface BrowserHistoryEntry {
  url: string;
  title: string;
  visitedAt: string;
}

export interface BrowserTab {
  id: string;
  label: string;
  title: string;
  url: string;
  faviconUrl: string | null;
  faviconPng: string | null;
  faviconVersion: number;
  loading: boolean;
  isSharedWithAgent: boolean;
  colorScheme: BrowserColorScheme;
  zoom: number;
  history: BrowserHistoryEntry[];
  historyIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface BrowserListTabsResult {
  tabs: BrowserTab[];
}

export interface BrowserTabResult {
  tab: BrowserTab;
  tabs: BrowserTab[];
}

export interface BrowserCloseTabResult {
  closed: boolean;
  tabs: BrowserTab[];
}

export interface BrowserHistoryResult {
  tab: BrowserTab;
  tabs: BrowserTab[];
  history: BrowserHistoryEntry[];
  historyIndex: number;
  canGoBack: boolean;
  canGoForward: boolean;
}

export interface BrowserOpenTabParams {
  url?: string;
  title?: string;
  faviconUrl?: string;
}

export interface BrowserNavigateParams {
  id: string;
  url: string;
}

export interface BrowserHistoryParams {
  id: string;
  action?: BrowserHistoryAction;
}

export interface BrowserUrlCheck {
  ok: boolean;
  url?: string;
  message?: string;
}

export const BROWSER_URL_ERROR_MESSAGES: Record<BrowserUrlErrorCode, string> = {
  'invalid-url': "This isn't a valid URL.",
  'unsupported-scheme': 'Only http, https, and file URLs can open here.',
  'unsupported-host': 'Host names can only use letters, numbers, dots, and hyphens.',
  credentials: "URLs with a username or password can't open here.",
};

export const DEFAULT_BROWSER_ZOOM = 1;
export const BROWSER_ZOOM_MIN = 0.75;
export const BROWSER_ZOOM_MAX = 2;
export const BROWSER_LOCAL_HOST_SUFFIX = '.localhost';

const HOST_LABEL_PROBE_ATTEMPTS = 4;
const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6_LOOPBACK_WITH_PORT = /^::1(?::\d+)?$/;

export function toBrowserPreviewLabel(browserId: string): string {
  return `${BROWSER_PREVIEW_LABEL_PREFIX}${browserId}`;
}

export function getBrowserIdFromPreviewLabel(label: string): string | null {
  if (!label.startsWith(BROWSER_PREVIEW_LABEL_PREFIX)) return null;
  const id = label.slice(BROWSER_PREVIEW_LABEL_PREFIX.length);
  return id.length > 0 ? id : null;
}

function trimTrailingDots(host: string): string {
  let end = host.length;
  while (end > 0 && host.charCodeAt(end - 1) === 46) end -= 1;
  return host.slice(0, end);
}

function probeHostname(host: string): string | null {
  if (!host || /[\s/\\?#@]/.test(host)) return null;
  try {
    const parsed = new URL(`http://${host}`);
    return parsed.port || parsed.username ? null : parsed.hostname;
  } catch {
    return null;
  }
}

function isLocalHostCandidate(host: string): boolean {
  const lowered = host.toLowerCase();
  return lowered === 'localhost' || lowered.endsWith(BROWSER_LOCAL_HOST_SUFFIX);
}

function isLoopbackIpv4(host: string): boolean {
  if (!IPV4_PATTERN.test(host)) return false;
  const octets = (IPV4_PATTERN.exec(host)?.slice(1) ?? []).map(Number);
  return octets[0] === 127;
}

export function isLocalHostnameCandidate(hostname: string): boolean {
  let current = hostname;
  for (let attempt = 0; attempt < HOST_LABEL_PROBE_ATTEMPTS; attempt += 1) {
    const trimmed = trimTrailingDots(current);
    const probed = probeHostname(trimmed);
    if (probed === null) return isLocalHostCandidate(trimmed);
    if (IPV4_PATTERN.test(probed)) return isLoopbackIpv4(probed);
    if (probed === trimmed) return isLocalHostCandidate(probed);
    current = probed;
  }
  return isLocalHostCandidate(trimTrailingDots(current));
}

export function isLocalHostname(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname) return false;
    return isLocalHostnameCandidate(parsed.hostname);
  } catch {
    return false;
  }
}

export function normalizeBrowserInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || /^file:/i.test(trimmed) || /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const authority = trimmed.split(/[/\\?#]/, 1)[0];
  if (IPV6_LOOPBACK_WITH_PORT.test(authority)) {
    return `http://${trimmed.replace(/^::1/, '[::1]')}`;
  }
  return isLocalHostnameCandidate(authority) ? `http://${trimmed}` : `https://${trimmed}`;
}

function hostErrorCode(hostname: string): BrowserUrlErrorCode {
  return hostname.includes('%') ? 'invalid-url' : 'unsupported-host';
}

export function validateBrowserUrl(url: string): BrowserUrlErrorCode | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'invalid-url';
  }
  const validLabel = /^[a-z0-9.-]+$/i.test(parsed.hostname);
  if (parsed.protocol === 'file:') {
    if (parsed.hostname.length === 0 || validLabel) return null;
    return hostErrorCode(parsed.hostname);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'unsupported-scheme';
  const invalidHost = validLabel || parsed.hostname.startsWith('[') ? null : hostErrorCode(parsed.hostname);
  if (invalidHost === 'invalid-url') return invalidHost;
  if (parsed.username !== '' || parsed.password !== '') return 'credentials';
  return invalidHost;
}

export function isValidBrowserUrl(url: string): boolean {
  return validateBrowserUrl(url) === null;
}

export function browserUrlErrorMessage(code: BrowserUrlErrorCode | null): string | undefined {
  if (code === null) return undefined;
  return BROWSER_URL_ERROR_MESSAGES[code];
}

export function checkBrowserInput(input: string): BrowserUrlCheck {
  const normalized = normalizeBrowserInput(input);
  if (!normalized) return { ok: false, message: BROWSER_URL_ERROR_MESSAGES['invalid-url'] };
  const errorCode = validateBrowserUrl(normalized);
  if (errorCode !== null) return { ok: false, message: BROWSER_URL_ERROR_MESSAGES[errorCode] };
  return { ok: true, url: normalized };
}

export function sanitizeBrowserUrlForPreview(url: string): string {
  if (!isValidBrowserUrl(url)) return 'about:blank';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      if (parsed.hostname === '[::1]') parsed.hostname = 'localhost';
      return parsed.href;
    }
    if (parsed.protocol === 'file:') return parsed.href;
  } catch {
    return 'about:blank';
  }
  return 'about:blank';
}

export function isPreviewableHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.hostname.includes('%');
  } catch {
    return false;
  }
}

export function browserIdFromUrlOrLabel(value: string): string {
  return getBrowserIdFromPreviewLabel(value) ?? value;
}

export function sanitizeFilePathToFileUrl(filePath: string): string {
  const windowsDrive = /^[a-zA-Z]:[\\/]/.test(filePath);
  const normalized = filePath.replace(/\\/g, '/');
  if (windowsDrive) {
    const [drive, ...rest] = normalized.split('/');
    return `file:///${drive}/${rest.map(encodeURIComponent).join('/')}`;
  }
  return `file://${normalized.split('/').map(encodeURIComponent).join('/')}`;
}

export function fileUrlToLocalPath(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'file:' || parsed.hostname || parsed.pathname.startsWith('//')) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
  if (decoded.startsWith('//') || decoded.startsWith('\\\\')) return null;
  if (/^\/[a-zA-Z]:\//.test(decoded)) decoded = decoded.slice(1);
  return decoded;
}

function browserDateNow(): string {
  return new Date().toISOString();
}

let browserIdCounter = 0;

export function createBrowserId(): string {
  browserIdCounter += 1;
  return `browser-${Date.now().toString(36)}-${browserIdCounter.toString(36)}`;
}

export function deriveTitleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'file:') return decodeURIComponent(parsed.pathname.split('/').pop() || url);
    return parsed.hostname === 'localhost' ? parsed.host || 'localhost' : parsed.hostname;
  } catch {
    return url;
  }
}

export function createBrowserTab(params: BrowserOpenTabParams = {}): BrowserTab {
  const now = browserDateNow();
  const url = params.url ? normalizeBrowserInput(params.url) : '';
  const id = createBrowserId();
  const title = params.title?.trim() || (url ? deriveTitleFromUrl(url) : 'New tab');
  const history: BrowserHistoryEntry[] = url ? [{ url, title, visitedAt: now }] : [];
  return {
    id,
    label: toBrowserPreviewLabel(id),
    title,
    url,
    faviconUrl: params.faviconUrl ?? null,
    faviconPng: null,
    faviconVersion: 0,
    loading: false,
    isSharedWithAgent: false,
    colorScheme: 'system',
    zoom: DEFAULT_BROWSER_ZOOM,
    history,
    historyIndex: history.length > 0 ? 0 : -1,
    createdAt: now,
    updatedAt: now,
  };
}

export function canGoBack(tab: BrowserTab): boolean {
  return tab.historyIndex > 0;
}

export function canGoForward(tab: BrowserTab): boolean {
  return tab.historyIndex >= 0 && tab.historyIndex < tab.history.length - 1;
}

export function navigateBrowserTab(tab: BrowserTab, rawUrl: string, title?: string): BrowserTab {
  const now = browserDateNow();
  const url = normalizeBrowserInput(rawUrl);
  const nextTitle = title?.trim() || deriveTitleFromUrl(url);
  const kept = tab.history.slice(0, tab.historyIndex + 1);
  const entry: BrowserHistoryEntry = { url, title: nextTitle, visitedAt: now };
  const history = [...kept, entry];
  return {
    ...tab,
    url,
    title: nextTitle,
    loading: false,
    history,
    historyIndex: history.length - 1,
    updatedAt: now,
  };
}

export function applyBrowserHistoryAction(tab: BrowserTab, action: BrowserHistoryAction): BrowserTab {
  const now = browserDateNow();
  if (action === 'reload') {
    return { ...tab, loading: false, updatedAt: now };
  }
  if (action === 'back') {
    if (!canGoBack(tab)) return tab;
    const index = tab.historyIndex - 1;
    const entry = tab.history[index];
    return { ...tab, url: entry.url, title: entry.title, historyIndex: index, loading: false, updatedAt: now };
  }
  if (!canGoForward(tab)) return tab;
  const index = tab.historyIndex + 1;
  const entry = tab.history[index];
  return { ...tab, url: entry.url, title: entry.title, historyIndex: index, loading: false, updatedAt: now };
}
