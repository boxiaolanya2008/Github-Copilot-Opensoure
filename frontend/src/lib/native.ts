import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { getSocketStatus, wsInvoke } from '@/protocol/client';

export const DESKTOP_SIM_STORAGE_KEY = 'copilot:desktop-sim';
export const CLIPBOARD_TIMEOUT_MS = 2000;
export const FALLBACK_APP_VERSION = '0.2.0';

export type DesktopPlatform = 'macos' | 'windows' | 'linux';

interface TauriInternals {
  invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
  convertFileSrc?: (path: string, protocol?: string) => string;
  metadata?: { currentWindow?: { label?: string } };
}

interface DesktopWindowGlobal extends Window {
  __TAURI_INTERNALS__?: TauriInternals;
  __COPILOT_DESKTOP_SIM__?: boolean;
}

function desktopWindow(): DesktopWindowGlobal | null {
  return typeof window === 'undefined' ? null : (window as DesktopWindowGlobal);
}

function hasNativeTauri(): boolean {
  return Boolean(desktopWindow()?.__TAURI_INTERNALS__);
}

function isDesktopSimulationRequested(): boolean {
  const win = desktopWindow();
  if (!win) return false;
  if (win.__COPILOT_DESKTOP_SIM__ === true) return true;
  try {
    const flag = new URLSearchParams(win.location.search).get('desktop');
    if (flag === '1' || flag === 'true') return true;
    return win.localStorage.getItem(DESKTOP_SIM_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isDesktopRuntime(): boolean {
  const win = desktopWindow();
  return Boolean(win && (win.__TAURI_INTERNALS__ || isDesktopSimulationRequested()));
}

export function enableDesktopSimulation(enabled = true): void {
  const win = desktopWindow();
  if (!win) return;
  win.__COPILOT_DESKTOP_SIM__ = enabled;
  try {
    if (enabled) win.localStorage.setItem(DESKTOP_SIM_STORAGE_KEY, '1');
    else win.localStorage.removeItem(DESKTOP_SIM_STORAGE_KEY);
  } catch {
    // Storage is optional in sandboxed webviews.
  }
}

export function detectDesktopPlatform(): DesktopPlatform {
  if (typeof navigator !== 'undefined') {
    const platformHint = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform
      ?? navigator.platform
      ?? navigator.userAgent;
    const lower = platformHint.toLowerCase();
    if (lower.includes('mac') || lower.includes('iphone') || lower.includes('ipad')) return 'macos';
    if (lower.includes('win')) return 'windows';
    if (lower.includes('linux') || lower.includes('x11') || lower.includes('cros')) return 'linux';
  }
  return 'windows';
}

export function getDesktopPlatform(): DesktopPlatform {
  if (typeof document !== 'undefined') {
    const declared = document.documentElement.dataset.platform;
    if (declared === 'macos' || declared === 'windows' || declared === 'linux') return declared;
  }
  return detectDesktopPlatform();
}

export function isMacOsPlatform(): boolean {
  return getDesktopPlatform() === 'macos';
}

export function isWindowsPlatform(): boolean {
  return getDesktopPlatform() === 'windows';
}

export function isLinuxPlatform(): boolean {
  return getDesktopPlatform() === 'linux';
}

export function getFileManagerLabel(desktopEnvironment?: string): string {
  const platform = getDesktopPlatform();
  if (platform === 'macos') return 'Finder';
  if (platform === 'windows') return 'Explorer';
  const tokens = (desktopEnvironment ?? '').split(':').map((token) => token.trim().toUpperCase());
  if (tokens.includes('KDE')) return 'Dolphin';
  if (tokens.includes('XFCE')) return 'Thunar';
  return 'Files';
}

export interface OsInfo {
  name: string;
  version: string;
  platform: DesktopPlatform;
}

function browserOsInfo(): OsInfo | null {
  if (typeof navigator === 'undefined') return null;
  const platform = getDesktopPlatform();
  const ua = navigator.userAgent;
  const name = platform === 'macos' ? 'macOS' : platform === 'windows' ? 'Windows' : 'Linux';
  const match = platform === 'windows'
    ? /Windows NT [\d.]+/.exec(ua)
    : platform === 'macos'
      ? /Mac OS X [\d_.]+/.exec(ua)
      : /Linux/.exec(ua);
  const version = match?.[0]?.replace(/^Windows NT /, '').replace(/_/g, '.') ?? '';
  return { name, version, platform };
}

export async function getOsInfo(): Promise<OsInfo | null> {
  try {
    const info = await wsInvoke<Partial<OsInfo> | null>('get_os_info', {}, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    if (info && typeof info.name === 'string') {
      return { name: info.name, version: info.version ?? '', platform: info.platform ?? getDesktopPlatform() };
    }
  } catch {
    // OS info is optional; fall through to navigator sniffing.
  }
  return browserOsInfo();
}

type TauriCommandHandler = (args: Record<string, unknown>) => unknown | Promise<unknown>;

const simulatedCommands = new Map<string, TauriCommandHandler>();

export function registerSimulatedTauriCommand(command: string, handler: TauriCommandHandler): () => void {
  simulatedCommands.set(command, handler);
  return () => {
    if (simulatedCommands.get(command) === handler) simulatedCommands.delete(command);
  };
}

export class TauriEnvironmentError extends Error {
  constructor() {
    super(
      'invokeTauri() was called outside a Tauri environment. Guard this call with isTauri() or use a browser-specific implementation.',
    );
    this.name = 'TauriEnvironmentError';
  }
}

export async function invokeTauri<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  const win = desktopWindow();
  if (!win) throw new TauriEnvironmentError();
  if (win.__TAURI_INTERNALS__) return win.__TAURI_INTERNALS__.invoke(command, args) as Promise<T>;
  if (isDesktopRuntime()) {
    const handler = simulatedCommands.get(command);
    if (handler) return (await handler(args)) as T;
  }
  throw new TauriEnvironmentError();
}

function dispatchBrowserExternalOpen(url: string): void {
  if (typeof window === 'undefined') return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function registerBuiltinSimulations(): void {
  registerSimulatedTauriCommand('set_windows_custom_titlebar', (args) => {
    if (typeof args.enabled === 'boolean') applyWindowsCustomTitlebar(args.enabled);
    return null;
  });
  registerSimulatedTauriCommand('sync_native_traffic_lights', (args) => {
    const zoom = typeof args.zoom === 'number' ? args.zoom : getZoomLevel();
    applyMacOsTrafficLightZoom(zoom);
    return null;
  });
  registerSimulatedTauriCommand('sync_windows_custom_titlebar_zoom', (args) => {
    const zoom = typeof args.zoom === 'number' ? args.zoom : getZoomLevel();
    applyMacOsTrafficLightZoom(zoom);
    return null;
  });
  registerSimulatedTauriCommand('open_external_url', async (args) => {
    const url = typeof args.url === 'string' ? args.url : '';
    if (!isSafeExternalUrl(url)) throw new Error('Refusing to open an invalid external URL');
    dispatchBrowserExternalOpen(url);
    return null;
  });
  registerSimulatedTauriCommand('plugin:app|version', () => readBrowserAppVersion());
  registerSimulatedTauriCommand('check_for_store_update', () => false);
  registerSimulatedTauriCommand('reveal_current_window', () => {
    if (typeof window !== 'undefined') window.focus();
    return null;
  });
  registerSimulatedTauriCommand('get_app_close_work', () => []);
  registerSimulatedTauriCommand('plugin:dialog|open', () => null);
  registerSimulatedTauriCommand('plugin:dialog|save', () => null);
  registerSimulatedTauriCommand('read_clipboard_text', async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) return navigator.clipboard.readText();
    return null;
  });
  registerSimulatedTauriCommand('write_clipboard_text', async (args) => {
    const text = typeof args.text === 'string' ? args.text : '';
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return null;
    }
    throw new Error('Clipboard access was denied.');
  });
}

function rawUrlHostname(url: string): string {
  const prefix = /^https?:[\\/]{0,2}/i.exec(url);
  if (!prefix) return '';
  const rest = url.slice(prefix[0].length);
  const separator = rest.search(/[\\/?#]/);
  const authority = separator === -1 ? rest : rest.slice(0, separator);
  const hostPart = authority.slice(authority.lastIndexOf('@') + 1);
  if (hostPart.startsWith('[')) {
    const end = hostPart.indexOf(']');
    return end === -1 ? hostPart : hostPart.slice(0, end + 1);
  }
  const portIndex = hostPart.indexOf(':');
  return portIndex === -1 ? hostPart : hostPart.slice(0, portIndex);
}

export function isSafeExternalUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  for (const character of url) {
    const code = character.charCodeAt(0);
    if (character === '"' || character === '\u0085' || character.trim() === '' || code <= 31 || code === 127) {
      return false;
    }
  }
  try {
    const parsed = new URL(url);
    return (
      !rawUrlHostname(url).includes('%') &&
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

export function isHttpUrlWithHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function isBackendRejectedUrlError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.startsWith('Refusing to open ');
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!isSafeExternalUrl(url)) {
    console.warn('openExternalUrl: ignoring an invalid external URL');
    return;
  }
  if (isDesktopRuntime() || hasNativeTauri()) {
    try {
      await invokeTauri('open_external_url', { url });
    } catch (error) {
      if (!isBackendRejectedUrlError(error)) throw error;
      console.warn('openExternalUrl: ignoring a URL rejected by backend validation');
    }
    return;
  }
  dispatchBrowserExternalOpen(url);
}

export async function openExternalUrlStrict(url: string): Promise<void> {
  if (!isSafeExternalUrl(url)) {
    throw new Error(`Can't open an invalid or unsafe URL: ${JSON.stringify(url)}`);
  }
  if (isDesktopRuntime() || hasNativeTauri()) {
    await invokeTauri('open_external_url', { url });
    return;
  }
  if (typeof window === 'undefined') return;
  const opened = window.open('', '_blank');
  if (!opened) throw new Error('The browser blocked opening the link.');
  opened.opener = null;
  opened.location.href = url;
}

export function sanitizeUrlForDisplay(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.username = '';
    parsed.password = '';
    parsed.search = '';
    parsed.hash = '';
    return parsed.href;
  } catch {
    return '<unparseable url>';
  }
}

export function formatExternalUrlError(message: string, url: string): string {
  const display = sanitizeUrlForDisplay(url);
  const jsonEscaped = JSON.stringify(url).slice(1, -1);
  const replaced = url ? message.split(url).join(display).split(jsonEscaped).join(display) : message;
  return replaced.replace(/[a-z][a-z\d+.-]*:\/\/[^\s"'<>`]+/gi, (match) => sanitizeUrlForDisplay(match));
}

interface DesktopPathBridge {
  revealItem?: (path: string) => Promise<boolean | void> | boolean | void;
  openPath?: (path: string) => Promise<{ ok?: boolean; error?: string } | boolean | void> | { ok?: boolean; error?: string } | boolean | void;
}

type DesktopPathWindow = Window & { copilotDesktop?: DesktopPathBridge };

export async function openPathInDefaultApp(path: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const bridge = (window as DesktopPathWindow).copilotDesktop;
  if (bridge?.openPath) {
    try {
      const result = await (window as DesktopPathWindow).copilotDesktop?.openPath?.(path);
      if (result === false) return false;
      if (result && typeof result === 'object' && result.ok === false) return false;
      return true;
    } catch {
      return false;
    }
  }
  try {
    await wsInvoke('open_path', { path }, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    return true;
  } catch {
    return false;
  }
}

export async function revealItemInFileManager(path: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const bridge = (window as DesktopPathWindow).copilotDesktop;
  if (bridge?.revealItem) {
    try {
      return (await (window as DesktopPathWindow).copilotDesktop?.revealItem?.(path)) !== false;
    } catch {
      return false;
    }
  }
  return false;
}

export type FileDialogResult = string | string[] | null;

export interface FileDialogFilter {
  name: string;
  extensions: string[];
}

export interface FileDialogOptions {
  title?: string;
  defaultPath?: string;
  multiple?: boolean;
  directory?: boolean;
  accept?: string;
  filters?: FileDialogFilter[];
}

export interface SaveFileDialogOptions {
  title?: string;
  defaultPath?: string;
  accept?: string;
  filters?: FileDialogFilter[];
}

export function isDialogCancelError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    typeof message === 'string' &&
    (/operation was cancel(?:ed|led) by the user/i.test(message) || /\(os error 1223\)/i.test(message))
  );
}

export async function openFileDialog(options: FileDialogOptions = {}): Promise<FileDialogResult> {
  if (hasNativeTauri()) {
    try {
      const result = await invokeTauri<FileDialogResult>('plugin:dialog|open', { options });
      return result ?? null;
    } catch (error) {
      if (isDialogCancelError(error)) return null;
      throw error;
    }
  }
  if (typeof document === 'undefined') return null;
  return new Promise<FileDialogResult>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (options.multiple) input.multiple = true;
    if (options.accept) input.accept = options.accept;
    if (options.directory) input.setAttribute('webkitdirectory', '');
    input.style.display = 'none';
    let settled = false;
    const finish = (value: FileDialogResult) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };
    input.addEventListener('change', () => {
      const names = Array.from(input.files ?? []).map((file) => file.name);
      if (names.length === 0) {
        finish(null);
        return;
      }
      finish(options.multiple ? names : names[0] ?? null);
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.append(input);
    input.click();
  });
}

export async function saveFileDialog(options: SaveFileDialogOptions = {}): Promise<string | null> {
  if (hasNativeTauri()) {
    try {
      const result = await invokeTauri<string | null>('plugin:dialog|save', { options });
      return result ?? null;
    } catch (error) {
      if (isDialogCancelError(error)) return null;
      throw error;
    }
  }
  const picker = (window as unknown as {
    showSaveFilePicker?: (pickerOptions: Record<string, unknown>) => Promise<{ name?: string }>;
  }).showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker({
        suggestedName: options.defaultPath?.split(/[\\/]/).pop(),
        types: options.filters?.map((filter) => ({
          description: filter.name,
          accept: { 'application/octet-stream': filter.extensions.map((extension) => `.${extension.replace(/^\./, '')}`) },
        })),
      });
      return handle.name ?? options.defaultPath ?? null;
    } catch (error) {
      if (isDialogCancelError(error) || (error instanceof DOMException && error.name === 'AbortError')) return null;
      throw error;
    }
  }
  return options.defaultPath ?? null;
}

function readBrowserAppVersion(): string {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="app-version"]');
    if (meta?.content) return meta.content;
  }
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  return env?.VITE_APP_VERSION ?? FALLBACK_APP_VERSION;
}

export async function getAppVersion(): Promise<string | null> {
  if (isDesktopRuntime()) {
    try {
      if (hasNativeTauri()) {
        const version = await invokeTauri<string | null>('plugin:app|version');
        if (typeof version === 'string') return version;
      } else {
        return readBrowserAppVersion();
      }
    } catch {
      return null;
    }
  }
  return readBrowserAppVersion();
}

export async function getHomeDirectory(): Promise<string | null> {
  if (!hasNativeTauri()) return null;
  try {
    const home = await invokeTauri<string | null>('plugin:path|home_dir');
    return typeof home === 'string' ? home : null;
  } catch {
    return null;
  }
}

export function convertFileSrc(path: string, protocol = 'asset'): string {
  const win = desktopWindow();
  const convert = win?.__TAURI_INTERNALS__?.convertFileSrc;
  return convert ? convert(path, protocol) : path;
}

export async function setWindowTitle(title: string): Promise<void> {
  if (hasNativeTauri()) {
    await invokeTauri('plugin:window|set_title', { label: currentWindowLabel(), value: title });
    return;
  }
  if (typeof document !== 'undefined') document.title = title;
  if (isDesktopRuntime()) simulatedWindowState.title = title;
}

function announcePolite(message: string): void {
  if (typeof document === 'undefined') return;
  const target = document.getElementById('js-global-screen-reader-notice');
  if (!target) return;
  target.textContent = '';
  const schedule = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb: () => void) => setTimeout(cb, 0);
  schedule(() => {
    target.textContent = message;
  });
}

export interface ClipboardContent {
  text: string | null;
  html: string | null;
}

function serverClipboardAvailable(): boolean {
  return typeof window !== 'undefined' && getSocketStatus() === 'open';
}

export async function writeClipboardText(text: string): Promise<boolean> {
  const server = serverClipboardAvailable();
  if (server) {
    try {
      await wsInvoke('write_clipboard_text', { text }, { timeoutMs: CLIPBOARD_TIMEOUT_MS, queueIfDisconnected: false });
      return true;
    } catch {
      // Fall back to the async clipboard API.
    }
  }
  if (!server && isDesktopRuntime()) {
    try {
      await wsInvoke('write_clipboard_text', { text }, { timeoutMs: CLIPBOARD_TIMEOUT_MS, queueIfDisconnected: true });
      return true;
    } catch {
      // Fall through to the browser clipboard API.
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied; try the backend queue when it was not attempted yet.
    }
  }
  if (!server && !isDesktopRuntime()) {
    try {
      await wsInvoke('write_clipboard_text', { text }, { timeoutMs: CLIPBOARD_TIMEOUT_MS, queueIfDisconnected: true });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function writeClipboardHtml(html: string, text: string): Promise<boolean> {
  try {
    await wsInvoke('write_clipboard_html', { html, text }, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    return true;
  } catch {
    // Fall back to the async clipboard API.
  }
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return writeClipboardText(text);
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

async function encodeImageOnCanvas(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context unavailable');
  context.drawImage(source, 0, 0);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode image as PNG'));
    }, 'image/png');
  });
}

async function normalizeClipboardImage(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/svg+xml') {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Failed to decode SVG image'));
        image.src = url;
      });
      if (image.naturalWidth === 0 || image.naturalHeight === 0) {
        throw new Error('SVG image has no intrinsic dimensions');
      }
      return await encodeImageOnCanvas(image, image.naturalWidth, image.naturalHeight);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (blob.type === 'image/png') return blob;
  const bitmap = await createImageBitmap(blob);
  try {
    return await encodeImageOnCanvas(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

export async function writeClipboardImage(source: Blob | string): Promise<boolean> {
  let blob: Blob;
  if (typeof source === 'string') {
    try {
      const response = await fetch(source);
      blob = await response.blob();
      const contentType = (response.headers?.get('Content-Type') ?? '').split(';', 1)[0].trim().toLowerCase();
      if (contentType) blob = new Blob([await blob.arrayBuffer()], { type: contentType });
    } catch {
      return false;
    }
  } else {
    blob = source;
  }
  if (blob.type === 'image/svg+xml') {
    try {
      blob = await normalizeClipboardImage(blob);
    } catch {
      return false;
    }
  }
  try {
    const dataBase64 = await blobToBase64(blob);
    await wsInvoke('write_clipboard_image', { data_base64: dataBase64 }, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    return true;
  } catch {
    // Fall through to the browser clipboard API.
  }
  try {
    const png = blob.type === 'image/png' ? blob : await normalizeClipboardImage(blob);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

export async function readClipboardText(): Promise<string | null> {
  try {
    const value = await wsInvoke<string | null>('read_clipboard_text', {}, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    if (typeof value === 'string') return value;
  } catch {
    if (isDesktopRuntime()) return null;
  }
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

export async function readClipboardContent(): Promise<ClipboardContent | null> {
  try {
    const content = await wsInvoke<ClipboardContent | null>('read_clipboard_content', {}, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    if (content && typeof content === 'object') return content;
  } catch {
    if (isDesktopRuntime()) return null;
  }
  try {
    const clipboard = navigator.clipboard;
    if (clipboard.read) {
      let text: string | null = null;
      let html: string | null = null;
      for (const item of await clipboard.read()) {
        if (text === null && item.types.includes('text/plain')) {
          text = await (await item.getType('text/plain')).text();
        }
        if (html === null && item.types.includes('text/html')) {
          html = await (await item.getType('text/html')).text();
        }
      }
      return { text, html };
    }
    return { text: await clipboard.readText(), html: null };
  } catch {
    return null;
  }
}

export async function readPrimarySelection(): Promise<string | null> {
  try {
    const value = await wsInvoke<string | null>('read_primary_selection', {}, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    return typeof value === 'string' ? value : null;
  } catch (error) {
    console.debug('readPrimarySelection failed:', error);
    return null;
  }
}

export async function writePrimarySelection(text: string): Promise<boolean> {
  try {
    await wsInvoke('write_primary_selection', { text }, { timeoutMs: CLIPBOARD_TIMEOUT_MS });
    return true;
  } catch (error) {
    console.debug('writePrimarySelection failed:', error);
    return false;
  }
}

export const copyText = writeClipboardText;
export const readText = readClipboardText;

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function clamp(value: number, min = -(2 ** 53 - 1), max = 2 ** 53 - 1): number {
  return Math.max(min, Math.min(value, max));
}

export const ZOOM_LEVELS = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;
export const MIN_APP_ZOOM = 0.75;
export const MAX_APP_ZOOM = 2;
export const APP_ZOOM_STORAGE_KEY = 'appearance.zoom';
export const APP_ZOOM_CHANGE_EVENT = 'app-zoom-change';
export const MACOS_TRAFFIC_LIGHT_PADDING = 86;

export type ZoomShortcutAction = 'actual-size' | 'zoom-in' | 'zoom-out';

export function snapZoomLevel(value: number): number {
  return ZOOM_LEVELS.reduce((closest, level) => (
    Math.abs(level - value) < Math.abs(closest - value) ? level : closest
  ));
}

export function normalizeZoomLevel(value: number): number {
  return snapZoomLevel(clamp(value, MIN_APP_ZOOM, MAX_APP_ZOOM));
}

export function nextZoomLevel(level: number): number {
  return ZOOM_LEVELS.find((candidate) => candidate > level) ?? MAX_APP_ZOOM;
}

export function previousZoomLevel(level: number): number {
  return [...ZOOM_LEVELS].reverse().find((candidate) => candidate < level) ?? MIN_APP_ZOOM;
}

export function readStoredZoomLevel(): number {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(APP_ZOOM_STORAGE_KEY);
    if (raw === null) return 1;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? normalizeZoomLevel(parsed) : 1;
  } catch {
    return 1;
  }
}

let appliedZoomLevel: number | null = null;

export function getZoomLevel(): number {
  if (appliedZoomLevel === null) appliedZoomLevel = normalizeZoomLevel(readStoredZoomLevel());
  return appliedZoomLevel;
}

function writeStoredZoomLevel(level: number): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(APP_ZOOM_STORAGE_KEY, String(level));
  } catch {
    // Persistence is best effort when storage is unavailable.
  }
}

export function applyMacOsTrafficLightZoom(level: number): void {
  if (typeof document === 'undefined') return;
  if (!isDesktopRuntime() || !isMacOsPlatform()) return;
  const style = document.documentElement.style;
  style.setProperty('--zoom-level', String(level));
  style.setProperty('--traffic-light-padding', `${Math.round(MACOS_TRAFFIC_LIGHT_PADDING / level)}px`);
}

function dispatchZoomChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(APP_ZOOM_CHANGE_EVENT));
}

async function syncNativeZoom(level: number): Promise<void> {
  if (!isDesktopRuntime()) return;
  if (!hasNativeTauri()) return;
  try {
    const command = isMacOsPlatform()
      ? 'sync_native_traffic_lights'
      : isWindowsPlatform()
        ? 'sync_windows_custom_titlebar_zoom'
        : null;
    if (command) await invokeTauri(command, { zoom: level });
  } catch (error) {
    console.error('[zoom] Failed to apply native zoom level', error);
  }
}

export function applyZoomLevel(level: number, options: { forceSync?: boolean } = {}): number {
  const normalized = Math.round(normalizeZoomLevel(level) * 100) / 100;
  const previous = getZoomLevel();
  if (normalized === previous && !options.forceSync) return normalized;
  appliedZoomLevel = normalized;
  applyMacOsTrafficLightZoom(normalized);
  if (normalized !== previous) dispatchZoomChange();
  if (isDesktopRuntime()) void syncNativeZoom(normalized);
  return normalized;
}

export function setZoomLevel(level: number): number {
  const normalized = Math.round(normalizeZoomLevel(level) * 100) / 100;
  applyZoomLevel(normalized);
  if (readStoredZoomLevel() !== normalized) writeStoredZoomLevel(normalized);
  return normalized;
}

export function zoomIn(): number {
  return setZoomLevel(nextZoomLevel(getZoomLevel()));
}

export function zoomOut(): number {
  return setZoomLevel(previousZoomLevel(getZoomLevel()));
}

export function resetZoom(): number {
  return setZoomLevel(1);
}

export async function initializeAppZoom(): Promise<void> {
  applyZoomLevel(readStoredZoomLevel(), { forceSync: true });
}

export function resolveZoomShortcut(event: KeyboardEvent): ZoomShortcutAction | null {
  const mac = isMacOsPlatform();
  const primary = mac ? event.metaKey : event.ctrlKey;
  const secondary = mac ? event.ctrlKey : event.metaKey;
  if (!primary || secondary || event.altKey) return null;
  if (event.key === '0' || event.code === 'Digit0') return 'actual-size';
  if (
    event.key === '+' ||
    event.code === 'NumpadAdd' ||
    (event.code === 'Equal' && (event.key === '=' || event.key === '+'))
  ) {
    return 'zoom-in';
  }
  if (
    event.key === '-' ||
    event.code === 'NumpadSubtract' ||
    (event.code === 'Minus' && (event.key === '-' || event.key === '_'))
  ) {
    return 'zoom-out';
  }
  return null;
}

export function installZoomShortcuts(): () => void {
  if (typeof document === 'undefined') return () => {};
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    const action = resolveZoomShortcut(event);
    if (!action) return;
    event.preventDefault();
    if (action === 'actual-size') setZoomLevel(1);
    else if (action === 'zoom-in') zoomIn();
    else zoomOut();
  };
  document.addEventListener('keydown', onKeyDown, true);
  return () => document.removeEventListener('keydown', onKeyDown, true);
}

export function subscribeZoomChange(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key !== APP_ZOOM_STORAGE_KEY) return;
    const parsed = event.newValue === null ? 1 : Number(event.newValue);
    applyZoomLevel(Number.isFinite(parsed) ? parsed : 1);
  };
  window.addEventListener(APP_ZOOM_CHANGE_EVENT, handler);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(APP_ZOOM_CHANGE_EVENT, handler);
    window.removeEventListener('storage', onStorage);
  };
}

export const WINDOWS_CAPTION_METRICS = {
  captionHeight: 40,
  captionButtonWidth: 46,
  captionButtonCount: 3,
  captionGap: 4,
} as const;

export interface WindowsCaptionState {
  active: boolean;
  height: number;
  width: number;
}

let windowsCaptionState: WindowsCaptionState = {
  active: false,
  height: WINDOWS_CAPTION_METRICS.captionHeight,
  width: WINDOWS_CAPTION_METRICS.captionButtonWidth * WINDOWS_CAPTION_METRICS.captionButtonCount,
};

export function getWindowsCaptionState(): WindowsCaptionState {
  return windowsCaptionState;
}

export function applyWindowsCustomTitlebar(
  enabled: boolean,
  pixelRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
): WindowsCaptionState {
  if (enabled && typeof document !== 'undefined') {
    const ratio = pixelRatio > 0 ? pixelRatio : 1;
    const height = Math.ceil(WINDOWS_CAPTION_METRICS.captionHeight * ratio) / ratio;
    const width = Math.ceil(
      WINDOWS_CAPTION_METRICS.captionButtonWidth * WINDOWS_CAPTION_METRICS.captionButtonCount * ratio,
    ) / ratio;
    const root = document.documentElement;
    root.style.setProperty('--windows-titlebar-height', `${height}px`);
    root.style.setProperty('--windows-caption-controls-width', `${width}px`);
    root.style.setProperty('--windows-caption-gap', `${WINDOWS_CAPTION_METRICS.captionGap}px`);
    windowsCaptionState = { active: true, height, width };
  } else {
    windowsCaptionState = { ...windowsCaptionState, active: false };
  }
  if (typeof document !== 'undefined') {
    document.documentElement.toggleAttribute('data-windows-custom-titlebar', enabled);
  }
  return windowsCaptionState;
}

function readCssColor(variableName: string): [number, number, number, number] {
  if (typeof document === 'undefined') return [0, 0, 0, 1];
  const raw = getComputedStyle(document.documentElement).getPropertyValue(variableName).trim();
  if (!raw) return [0, 0, 0, 1];
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return [0, 0, 0, 1];
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = '#000000';
    context.fillStyle = raw;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    return [red / 255, green / 255, blue / 255, alpha / 255];
  } catch {
    return [0, 0, 0, 1];
  }
}

export interface WindowsTitlebarColors {
  backgroundColor: [number, number, number, number];
  foregroundColor: [number, number, number, number];
  borderColor: [number, number, number, number];
  overlayActive: boolean;
  overlayColor: [number, number, number, number];
}

export function resolveWindowsTitlebarColors(backdropCount: number): WindowsTitlebarColors {
  const [bgR, bgG, bgB] = readCssColor('--background-color-default');
  const [fgR, fgG, fgB] = readCssColor('--text-color-muted');
  const [bdR, bdG, bdB, bdA] = readCssColor('--border-color-muted');
  const [ovR, ovG, ovB, ovA] = readCssColor('--background-color-overlay-backdrop');
  const backdrop = Math.max(1, backdropCount);
  return {
    backgroundColor: [255, Math.round(bgR * 255), Math.round(bgG * 255), Math.round(bgB * 255)],
    foregroundColor: [255, Math.round(fgR * 255), Math.round(fgG * 255), Math.round(fgB * 255)],
    borderColor: [Math.round(bdA * 255), Math.round(bdR * 255), Math.round(bdG * 255), Math.round(bdB * 255)],
    overlayActive: backdropCount > 0,
    overlayColor: [
      Math.round((1 - (1 - ovA) ** backdrop) * 255),
      Math.round(ovR * 255),
      Math.round(ovG * 255),
      Math.round(ovB * 255),
    ],
  };
}

let lastTitlebarSyncSignature: string | null = null;
let pendingTitlebarSync: Promise<void> | null = null;

export async function syncWindowsCustomTitlebarColors(
  enabled: boolean,
  backdropCount = 0,
  isFullscreen = false,
): Promise<void> {
  const active = enabled && !isFullscreen;
  const colors = resolveWindowsTitlebarColors(backdropCount);
  const zoom = getZoomLevel();
  const payload = {
    enabled: active,
    zoom,
    backgroundColor: colors.backgroundColor,
    foregroundColor: colors.foregroundColor,
    borderColor: colors.borderColor,
    overlayActive: active && colors.overlayActive,
    overlayColor: colors.overlayColor,
  };
  const signature = JSON.stringify(payload);
  if (lastTitlebarSyncSignature === signature) return;
  const run = async () => {
    try {
      await invokeTauri('set_windows_custom_titlebar', payload);
      lastTitlebarSyncSignature = signature;
    } catch (error) {
      lastTitlebarSyncSignature = null;
      console.error('[window] Failed to update the custom Windows title bar:', error);
    }
  };
  const next = pendingTitlebarSync ? pendingTitlebarSync.then(run, run) : run();
  pendingTitlebarSync = next;
  try {
    await next;
  } finally {
    if (pendingTitlebarSync === next) pendingTitlebarSync = null;
  }
}

export async function bootstrapWindowsCustomTitlebar(
  options: { backdropCount?: number; isFullscreen?: boolean } = {},
): Promise<void> {
  if (!isDesktopRuntime() || !isWindowsPlatform()) return;
  if (options.isFullscreen) return;
  await syncWindowsCustomTitlebarColors(true, options.backdropCount ?? 0, false);
}

export function subscribeWindowFocusAndVisibility(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('focus', handler);
  document.addEventListener('visibilitychange', handler);
  return () => {
    window.removeEventListener('focus', handler);
    document.removeEventListener('visibilitychange', handler);
  };
}

export function subscribeWindowBlurOrHidden(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onVisibilityChange = () => {
    if (document.visibilityState !== 'visible') handler();
  };
  window.addEventListener('blur', handler);
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    window.removeEventListener('blur', handler);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

export function isPageActive(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.visibilityState !== 'visible') return false;
  return document.hasFocus();
}

function subscribePageActivity(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const notify = () => handler();
  window.addEventListener('focus', notify);
  window.addEventListener('blur', notify);
  document.addEventListener('visibilitychange', notify);
  return () => {
    window.removeEventListener('focus', notify);
    window.removeEventListener('blur', notify);
    document.removeEventListener('visibilitychange', notify);
  };
}

export function hasDocumentResizeFlag(): boolean {
  return typeof document !== 'undefined' && 'windowResizing' in document.documentElement.dataset;
}

let activeResizeCount = 0;

export function beginWindowResize(): () => void {
  activeResizeCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeResizeCount = Math.max(0, activeResizeCount - 1);
  };
}

export function isWindowResizing(): boolean {
  return hasDocumentResizeFlag() || activeResizeCount > 0;
}

export interface ResizeSchedulerOptions {
  deferWindowResize?: boolean;
  settleMs?: number;
}

export interface ResizeScheduler {
  schedule: () => void;
  cancel: () => void;
}

export function createResizeScheduler(
  callback: () => void,
  options: ResizeSchedulerOptions = {},
): ResizeScheduler {
  const { deferWindowResize = true, settleMs = 170 } = options;
  let pendingSettle: number | null = null;
  let pendingFrame: number | null = null;
  let scheduled = false;
  let generation = 0;

  const isDeferred = () => deferWindowResize && hasDocumentResizeFlag();

  const clearPendingSettle = () => {
    if (pendingSettle !== null) {
      window.clearTimeout(pendingSettle);
      pendingSettle = null;
    }
  };

  const cancelPendingFrame = () => {
    if (pendingFrame !== null) {
      window.cancelAnimationFrame(pendingFrame);
      pendingFrame = null;
    }
  };

  const runInAnimationFrame = () => {
    cancelPendingFrame();
    pendingFrame = window.requestAnimationFrame(() => {
      pendingFrame = null;
      callback();
    });
  };

  const waitForResizeSettle = () => {
    const delay = deferWindowResize && hasDocumentResizeFlag() ? settleMs : 40;
    pendingSettle = window.setTimeout(() => {
      pendingSettle = null;
      if (isDeferred()) {
        waitForResizeSettle();
        return;
      }
      runInAnimationFrame();
    }, delay);
  };

  const flushMicrotask = () => {
    if (scheduled) return;
    scheduled = true;
    const current = generation;
    queueMicrotask(() => {
      scheduled = false;
      if (current === generation) callback();
    });
  };

  return {
    schedule() {
      if (typeof window === 'undefined') {
        callback();
        return;
      }
      clearPendingSettle();
      if (isDeferred()) {
        cancelPendingFrame();
        generation += 1;
        scheduled = false;
        waitForResizeSettle();
        return;
      }
      cancelPendingFrame();
      flushMicrotask();
    },
    cancel() {
      generation += 1;
      scheduled = false;
      clearPendingSettle();
      cancelPendingFrame();
    },
  };
}

export interface LogicalSizeLike {
  width: number;
  height: number;
}

export class LogicalSize {
  readonly type = 'Logical' as const;
  width: number;
  height: number;

  constructor(sizeOrWidth: number | LogicalSizeLike | { Logical: LogicalSizeLike }, height?: number) {
    if (typeof sizeOrWidth === 'number') {
      this.width = sizeOrWidth;
      this.height = height ?? 0;
    } else if ('Logical' in sizeOrWidth) {
      this.width = sizeOrWidth.Logical.width;
      this.height = sizeOrWidth.Logical.height;
    } else {
      this.width = sizeOrWidth.width;
      this.height = sizeOrWidth.height;
    }
  }

  toPhysical(scaleFactor: number): PhysicalSize {
    return new PhysicalSize(this.width * scaleFactor, this.height * scaleFactor);
  }

  toJSON(): LogicalSizeLike {
    return { width: this.width, height: this.height };
  }
}

export class PhysicalSize {
  readonly type = 'Physical' as const;
  width: number;
  height: number;

  constructor(sizeOrWidth: number | LogicalSizeLike | { Physical: LogicalSizeLike }, height?: number) {
    if (typeof sizeOrWidth === 'number') {
      this.width = sizeOrWidth;
      this.height = height ?? 0;
    } else if ('Physical' in sizeOrWidth) {
      this.width = sizeOrWidth.Physical.width;
      this.height = sizeOrWidth.Physical.height;
    } else {
      this.width = sizeOrWidth.width;
      this.height = sizeOrWidth.height;
    }
  }

  toLogical(scaleFactor: number): LogicalSize {
    return new LogicalSize(this.width / scaleFactor, this.height / scaleFactor);
  }

  toJSON(): LogicalSizeLike {
    return { width: this.width, height: this.height };
  }
}

export interface LogicalPositionLike {
  x: number;
  y: number;
}

export class LogicalPosition {
  readonly type = 'Logical' as const;
  x: number;
  y: number;

  constructor(positionOrX: number | LogicalPositionLike | { Logical: LogicalPositionLike }, y?: number) {
    if (typeof positionOrX === 'number') {
      this.x = positionOrX;
      this.y = y ?? 0;
    } else if ('Logical' in positionOrX) {
      this.x = positionOrX.Logical.x;
      this.y = positionOrX.Logical.y;
    } else {
      this.x = positionOrX.x;
      this.y = positionOrX.y;
    }
  }

  toPhysical(scaleFactor: number): PhysicalPosition {
    return new PhysicalPosition(this.x * scaleFactor, this.y * scaleFactor);
  }

  toJSON(): LogicalPositionLike {
    return { x: this.x, y: this.y };
  }
}

export class PhysicalPosition {
  readonly type = 'Physical' as const;
  x: number;
  y: number;

  constructor(positionOrX: number | LogicalPositionLike | { Physical: LogicalPositionLike }, y?: number) {
    if (typeof positionOrX === 'number') {
      this.x = positionOrX;
      this.y = y ?? 0;
    } else if ('Physical' in positionOrX) {
      this.x = positionOrX.Physical.x;
      this.y = positionOrX.Physical.y;
    } else {
      this.x = positionOrX.x;
      this.y = positionOrX.y;
    }
  }

  toLogical(scaleFactor: number): LogicalPosition {
    return new LogicalPosition(this.x / scaleFactor, this.y / scaleFactor);
  }

  toJSON(): LogicalPositionLike {
    return { x: this.x, y: this.y };
  }
}

interface SimulatedWindowState {
  maximized: boolean;
  minimized: boolean;
  fullscreen: boolean;
  focused: boolean;
  title: string;
}

const simulatedWindowState: SimulatedWindowState = {
  maximized: false,
  minimized: false,
  fullscreen: false,
  focused: typeof document !== 'undefined' ? document.hasFocus() : true,
  title: '',
};

const resizeHandlers = new Set<() => void>();
const focusHandlers = new Set<(focused: boolean) => void>();
const closeRequestedHandlers = new Set<(event: CloseRequestedEvent) => void | Promise<void>>();
let windowSimulationInstalled = false;

function installWindowSimulation(): void {
  if (windowSimulationInstalled || typeof window === 'undefined') return;
  windowSimulationInstalled = true;
  window.addEventListener('resize', () => {
    for (const handler of resizeHandlers) handler();
  });
  window.addEventListener('focus', () => {
    simulatedWindowState.focused = true;
    for (const handler of focusHandlers) handler(true);
  });
  window.addEventListener('blur', () => {
    simulatedWindowState.focused = false;
    for (const handler of focusHandlers) handler(false);
  });
  document.addEventListener('fullscreenchange', () => {
    simulatedWindowState.fullscreen = Boolean(document.fullscreenElement);
    for (const handler of resizeHandlers) handler();
  });
}

function currentWindowLabel(): string {
  return desktopWindow()?.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? 'main';
}

export class CloseRequestedEvent {
  readonly event: string;
  readonly id: number;
  private prevented = false;

  constructor(event: { event: string; id: number }) {
    this.event = event.event;
    this.id = event.id;
  }

  preventDefault(): void {
    this.prevented = true;
  }

  isPreventDefault(): boolean {
    return this.prevented;
  }
}

export type ResizeDirection =
  | 'East'
  | 'North'
  | 'NorthEast'
  | 'NorthWest'
  | 'South'
  | 'SouthEast'
  | 'SouthWest'
  | 'West';

export interface DesktopWindowHandle {
  readonly label: string;
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  unmaximize: () => Promise<void>;
  toggleMaximize: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  setFullscreen: (value: boolean) => Promise<void>;
  isFullscreen: () => Promise<boolean>;
  setTitle: (title: string) => Promise<void>;
  title: () => Promise<string>;
  close: () => Promise<void>;
  destroy: () => Promise<void>;
  setFocus: () => Promise<void>;
  startDragging: () => Promise<void>;
  startResizeDragging: (direction: ResizeDirection) => Promise<void>;
  onResized: (handler: () => void) => Promise<() => void>;
  onFocusChanged: (handler: (event: { payload: boolean }) => void) => Promise<() => void>;
  onCloseRequested: (handler: (event: CloseRequestedEvent) => void | Promise<void>) => Promise<() => void>;
}

function tauriWindowCommand(command: string, value?: Record<string, unknown>): Promise<unknown> {
  return invokeTauri(`plugin:window|${command}`, { label: currentWindowLabel(), ...(value ?? {}) });
}

function notifyResizeHandlers(): void {
  for (const handler of resizeHandlers) handler();
}

function createDesktopWindowHandle(): DesktopWindowHandle {
  installWindowSimulation();
  const label = currentWindowLabel();
  const useNative = () => hasNativeTauri();

  const handle: DesktopWindowHandle = {
    label,
    async minimize() {
      if (useNative()) {
        await tauriWindowCommand('minimize');
        return;
      }
      simulatedWindowState.minimized = true;
    },
    async maximize() {
      if (useNative()) {
        await tauriWindowCommand('maximize');
        return;
      }
      simulatedWindowState.maximized = true;
      notifyResizeHandlers();
    },
    async unmaximize() {
      if (useNative()) {
        await tauriWindowCommand('unmaximize');
        return;
      }
      simulatedWindowState.maximized = false;
      notifyResizeHandlers();
    },
    async toggleMaximize() {
      if (useNative()) {
        await tauriWindowCommand('toggle_maximize');
        return;
      }
      simulatedWindowState.maximized = !simulatedWindowState.maximized;
      notifyResizeHandlers();
    },
    async isMaximized() {
      if (useNative()) return Boolean(await tauriWindowCommand('is_maximized'));
      return simulatedWindowState.maximized;
    },
    async setFullscreen(value: boolean) {
      if (useNative()) {
        await tauriWindowCommand('set_fullscreen', { value });
        return;
      }
      simulatedWindowState.fullscreen = value;
      if (typeof document !== 'undefined') {
        try {
          if (value && !document.fullscreenElement) await document.documentElement.requestFullscreen();
          else if (!value && document.fullscreenElement) await document.exitFullscreen();
        } catch {
          // Fullscreen can be denied outside a user gesture; the simulated flag still tracks intent.
        }
      }
      notifyResizeHandlers();
    },
    async isFullscreen() {
      if (useNative()) return Boolean(await tauriWindowCommand('is_fullscreen'));
      if (typeof document !== 'undefined' && document.fullscreenElement) return true;
      return simulatedWindowState.fullscreen;
    },
    async setTitle(title: string) {
      await setWindowTitle(title);
    },
    async title() {
      if (useNative()) return String(await tauriWindowCommand('title'));
      return typeof document !== 'undefined' ? document.title : simulatedWindowState.title;
    },
    async close() {
      if (useNative()) {
        await tauriWindowCommand('close');
        return;
      }
      if (typeof window !== 'undefined') window.close();
    },
    async destroy() {
      await handle.close();
    },
    async setFocus() {
      if (useNative()) {
        await tauriWindowCommand('set_focus');
        return;
      }
      if (typeof window !== 'undefined') window.focus();
    },
    async startDragging() {
      if (useNative()) await tauriWindowCommand('start_dragging');
    },
    async startResizeDragging(direction: ResizeDirection) {
      if (useNative()) await tauriWindowCommand('start_resize_dragging', { value: direction });
    },
    async onResized(handler: () => void) {
      resizeHandlers.add(handler);
      return () => {
        resizeHandlers.delete(handler);
      };
    },
    async onFocusChanged(handler: (event: { payload: boolean }) => void) {
      const wrapped = (focused: boolean) => handler({ payload: focused });
      focusHandlers.add(wrapped);
      return () => {
        focusHandlers.delete(wrapped);
      };
    },
    async onCloseRequested(handler: (event: CloseRequestedEvent) => void | Promise<void>) {
      closeRequestedHandlers.add(handler);
      return () => {
        closeRequestedHandlers.delete(handler);
      };
    },
  };
  return handle;
}

let currentWindowHandle: DesktopWindowHandle | null = null;

export function getCurrentWindow(): DesktopWindowHandle {
  if (!currentWindowHandle) currentWindowHandle = createDesktopWindowHandle();
  return currentWindowHandle;
}

export function getAllWindows(): DesktopWindowHandle[] {
  return [getCurrentWindow()];
}

export interface PhysicalDragPosition {
  x: number;
  y: number;
  toLogical?: (scaleFactor: number) => { x: number; y: number };
}

export function normalizeDevicePixelRatio(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export function currentDevicePixelRatio(): number {
  return typeof window === 'undefined' ? 1 : normalizeDevicePixelRatio(window.devicePixelRatio);
}

export function toLogicalDragPosition(
  position: PhysicalDragPosition,
  devicePixelRatio = currentDevicePixelRatio(),
  zoom = getZoomLevel(),
): { x: number; y: number } {
  if (isMacOsPlatform()) {
    const ratio = normalizeDevicePixelRatio(devicePixelRatio);
    if (typeof position.toLogical === 'function') return position.toLogical(ratio);
    return { x: position.x / ratio, y: position.y / ratio };
  }
  const normalizedZoom = normalizeZoomLevel(zoom);
  return { x: position.x / normalizedZoom, y: position.y / normalizedZoom };
}

export type UpdateReleaseChannel = 'stable' | 'nightly' | 'prerelease';

export const UPDATE_STORAGE_KEYS = {
  autoUpdate: 'updates.autoUpdate',
  channel: 'updates.channel',
  switchedFrom: 'app-update-switched-from',
} as const;

export const UPDATE_ERROR_MESSAGES = {
  updateInProgress: 'An app update is still in progress. Wait for it to finish, then try restarting again.',
  nightlyAccessUnverified: 'Nightly update access could not be verified. Check your connection and try again.',
  stagedRevalidation: 'The staged update needs revalidation before installation. Check your connection and try restarting again.',
  storeManaged: 'App updates are managed by Microsoft Store.',
} as const;

export function classifyReleaseChannel(version: string): UpdateReleaseChannel {
  const stripped = version.replace(/^v/, '').split('+')[0] ?? '';
  const hyphenIndex = stripped.indexOf('-');
  if (hyphenIndex < 0) return 'stable';
  return stripped.slice(hyphenIndex + 1).split('.').includes('nightly') ? 'nightly' : 'prerelease';
}

export function formatReleaseChannelLabel(version: string): string {
  return classifyReleaseChannel(version) === 'stable' ? 'Stable release' : 'Prerelease';
}

export function isNightlyAccessError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message === 'Nightly updates require staff access' ||
    message === 'Nightly updates require access to github/github-app' ||
    message === 'Nightly update access is no longer available.'
  );
}

export function isUpdateSignatureVerificationError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('signature verification failed') ||
    lower.includes('different key than the one provided') ||
    (lower.includes('signature') && lower.includes('could not be decoded'))
  );
}

export function extractDeferredUpdateReason(error: unknown): string | undefined {
  const message = error instanceof Error ? error.message : String(error);
  const prefix = 'Update deferred: ';
  return message.startsWith(prefix) ? message.slice(prefix.length) : undefined;
}

export function describeUpdateFailure(error: unknown, action: string): string {
  const message = error instanceof Error ? error.message : String(error);
  if (action === 'downloading update' && isUpdateSignatureVerificationError(message)) {
    return "Error downloading update: We couldn't verify the update signature. Download and reinstall the latest version from the latest release page.";
  }
  return `Error ${action}: ${message}`;
}

export async function checkForStoreUpdate(): Promise<boolean> {
  if (!isDesktopRuntime()) throw new Error('Microsoft Store updates require the desktop app.');
  return Boolean(await invokeTauri<boolean>('check_for_store_update'));
}

export type HotkeyDefinition =
  | string
  | {
      key?: string;
      code?: string;
      mod?: boolean;
      metaKey?: boolean;
      ctrlKey?: boolean;
      altKey?: boolean;
      shiftKey?: boolean;
    };

export interface HotkeyOptions {
  enabled?: boolean;
  preventDefault?: boolean;
  stopPropagation?: boolean;
  ignoreRepeat?: boolean;
  target?: Window | Document | HTMLElement | null;
}

interface ParsedHotkey {
  key?: string;
  code?: string;
  mod?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

function parseHotkey(definition: HotkeyDefinition): ParsedHotkey {
  if (typeof definition !== 'string') return definition;
  const parsed: ParsedHotkey = {};
  const tokens = definition.split('+').map((token) => token.trim().toLowerCase()).filter(Boolean);
  const last = tokens[tokens.length - 1];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (index === tokens.length - 1 && !['mod', 'ctrl', 'control', 'meta', 'cmd', 'command', 'alt', 'option', 'shift'].includes(token)) {
      if (token.startsWith('key') || token.startsWith('digit') || token.startsWith('numpad')) parsed.code = token;
      else parsed.key = token;
      continue;
    }
    if (token === 'mod') parsed.mod = true;
    else if (token === 'ctrl' || token === 'control') parsed.ctrlKey = true;
    else if (token === 'meta' || token === 'cmd' || token === 'command') parsed.metaKey = true;
    else if (token === 'alt' || token === 'option') parsed.altKey = true;
    else if (token === 'shift') parsed.shiftKey = true;
    else if (index === tokens.length - 1) parsed.key = last;
  }
  return parsed;
}

function matchesHotkey(event: KeyboardEvent, hotkey: ParsedHotkey): boolean {
  if (hotkey.key !== undefined && event.key.toLowerCase() !== hotkey.key.toLowerCase()) return false;
  if (hotkey.code !== undefined && event.code.toLowerCase() !== hotkey.code.toLowerCase()) return false;

  if (hotkey.mod) {
    const mac = isMacOsPlatform();
    if (mac) {
      if (!event.metaKey || event.ctrlKey) return false;
    } else if (!event.ctrlKey || event.metaKey) {
      return false;
    }
  }
  if (hotkey.metaKey !== undefined && event.metaKey !== hotkey.metaKey) return false;
  if (hotkey.ctrlKey !== undefined && event.ctrlKey !== hotkey.ctrlKey) return false;
  if (hotkey.altKey !== undefined && event.altKey !== hotkey.altKey) return false;
  if (hotkey.shiftKey !== undefined && event.shiftKey !== hotkey.shiftKey) return false;

  const hasModifierField = hotkey.mod || hotkey.metaKey !== undefined || hotkey.ctrlKey !== undefined;
  if (!hasModifierField && (event.metaKey || event.ctrlKey)) return false;
  if (hotkey.altKey === undefined && event.altKey) return false;
  if (hotkey.shiftKey === undefined && event.shiftKey) return false;
  return true;
}

export function useHotkey(
  hotkey: HotkeyDefinition,
  handler: (event: KeyboardEvent) => void,
  options: HotkeyOptions = {},
): void {
  const { enabled = true, preventDefault = true, stopPropagation = false, ignoreRepeat = false, target = null } = options;
  const handlerRef = useRef(handler);
  useLayoutEffect(() => {
    handlerRef.current = handler;
  });
  const parsed = useMemo(() => parseHotkey(hotkey), [hotkey]);
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const listenTarget: Window | Document | HTMLElement = target ?? window;
    const onKeyDown = (event: Event) => {
      const keyboardEvent = event as KeyboardEvent;
      if (keyboardEvent.isComposing || keyboardEvent.defaultPrevented) return;
      if (ignoreRepeat && keyboardEvent.repeat) return;
      if (!matchesHotkey(keyboardEvent, parsed)) return;
      if (preventDefault) keyboardEvent.preventDefault();
      if (stopPropagation) keyboardEvent.stopPropagation();
      handlerRef.current(keyboardEvent);
    };
    listenTarget.addEventListener('keydown', onKeyDown);
    return () => listenTarget.removeEventListener('keydown', onKeyDown);
  }, [enabled, parsed, preventDefault, stopPropagation, ignoreRepeat, target]);
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);
  return debounced;
}

export interface DebouncedCallbackOptions {
  leading?: boolean;
  maxWait?: number;
  trailing?: boolean;
  onChangeBehavior?: 'flush' | 'cancel';
}

export interface DebouncedCallback<Args extends unknown[]> {
  (...args: Args): unknown;
  cancel: () => void;
  flush: () => unknown;
}

export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => unknown,
  delayMs: number,
  options: DebouncedCallbackOptions = {},
): DebouncedCallback<Args> {
  const { leading = false, maxWait, trailing = true, onChangeBehavior = 'flush' } = options;
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });
  const timerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const pendingArgsRef = useRef<Args | null>(null);
  const resultRef = useRef<unknown>(undefined);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  }, []);

  const invoke = useCallback(() => {
    const args = pendingArgsRef.current;
    if (!args) return resultRef.current;
    pendingArgsRef.current = null;
    resultRef.current = callbackRef.current(...args);
    return resultRef.current;
  }, []);

  const cancel = useCallback(() => {
    clearTimers();
    pendingArgsRef.current = null;
  }, [clearTimers]);

  const flush = useCallback(() => {
    clearTimers();
    return invoke();
  }, [clearTimers, invoke]);

  const debounced = useMemo<DebouncedCallback<Args>>(() => {
    const run = (...args: Args) => {
      pendingArgsRef.current = args;
      const isIdle = timerRef.current === null && maxTimerRef.current === null;
      if (leading && isIdle) invoke();
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (trailing) invoke();
        else pendingArgsRef.current = null;
        if (maxTimerRef.current !== null) {
          window.clearTimeout(maxTimerRef.current);
          maxTimerRef.current = null;
        }
      }, delayMs);
      if (maxWait !== undefined && maxTimerRef.current === null) {
        maxTimerRef.current = window.setTimeout(() => {
          maxTimerRef.current = null;
          if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          if (trailing) invoke();
          else pendingArgsRef.current = null;
        }, maxWait);
      }
      return resultRef.current;
    };
    const debouncedFn = Object.assign(run, { cancel, flush }) as DebouncedCallback<Args>;
    return debouncedFn;
  }, [delayMs, leading, trailing, maxWait, cancel, flush, invoke]);

  useEffect(() => () => {
    debounced[onChangeBehavior]();
  }, [debounced, onChangeBehavior]);
  return debounced;
}

type OutsideRef = RefObject<Element> | RefObject<Element | null>;

export function useOnClickOutside(
  targets: OutsideRef | OutsideRef[],
  handler: (event: PointerEvent | MouseEvent | TouchEvent) => void,
  enabled = true,
): void {
  const handlerRef = useRef(handler);
  useLayoutEffect(() => {
    handlerRef.current = handler;
  });
  const targetList = useMemo(() => (Array.isArray(targets) ? targets : [targets]), [targets]);
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const onPointerDown = (event: Event) => {
      const pointerEvent = event as PointerEvent;
      const path = typeof pointerEvent.composedPath === 'function' ? pointerEvent.composedPath() : [];
      for (const ref of targetList) {
        const element = ref.current;
        if (!element) continue;
        if (path.includes(element) || (event.target instanceof Node && element.contains(event.target))) return;
      }
      handlerRef.current(pointerEvent);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [enabled, targetList]);
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
  '[data-f6-nav]:not([tabindex="-1"])',
].join(', ');

function isElementFocusable(element: HTMLElement): boolean {
  if (!element.isConnected) return false;
  if (element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true') return false;
  if (element.closest('[inert], [aria-hidden="true"], [hidden]')) return false;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    let current: HTMLElement | null = element;
    while (current) {
      const style = window.getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      current = current.parentElement;
    }
  }
  return true;
}

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isElementFocusable);
}

export interface FocusTrapOptions {
  initialFocusRef?: RefObject<HTMLElement>;
  restoreFocus?: boolean;
  onEscape?: () => void;
}

export function useFocusTrap<T extends HTMLElement = HTMLDivElement>(
  active: boolean,
  options: FocusTrapOptions = {},
): RefObject<T> {
  const containerRef = useRef<T>(null);
  const optionsRef = useRef(options);
  useLayoutEffect(() => {
    optionsRef.current = options;
  });
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    previouslyFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const container = containerRef.current;

    const focusInitial = () => {
      if (!container) return;
      const preferred = optionsRef.current.initialFocusRef?.current;
      if (preferred && isElementFocusable(preferred)) {
        preferred.focus();
        return;
      }
      const focusable = getFocusableElements(container);
      const target = focusable[0] ?? container;
      if (!target.hasAttribute('tabindex') && target === container) target.tabIndex = -1;
      target.focus();
    };

    const frame = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(focusInitial)
      : (setTimeout(focusInitial, 0) as unknown as number);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && optionsRef.current.onEscape) {
        optionsRef.current.onEscape();
        return;
      }
      if (event.key !== 'Tab' || !container) return;
      const focusable = getFocusableElements(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey) {
        if (current === first || !(current instanceof Node) || !container.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !(current instanceof Node) || !container.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      else clearTimeout(frame);
      document.removeEventListener('keydown', onKeyDown, true);
      if (optionsRef.current.restoreFocus !== false) {
        const previous = previouslyFocusedRef.current;
        if (previous?.isConnected) previous.focus({ preventScroll: true });
      }
    };
  }, [active]);

  return containerRef;
}

export function usePageActive(
  callback: () => void,
  intervalMs: number,
  enabled = true,
  active = true,
): void {
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });
  const pageActive = useSyncExternalStore(subscribePageActivity, isPageActive, () => true);
  const isActive = pageActive && active;
  const wasActiveRef = useRef(isActive);
  useEffect(() => {
    const becameActive = isActive && !wasActiveRef.current;
    wasActiveRef.current = isActive;
    if (!enabled || !isActive) return;
    if (becameActive) callbackRef.current();
    const timer = window.setInterval(() => callbackRef.current(), intervalMs);
    return () => window.clearInterval(timer);
  }, [enabled, intervalMs, isActive]);
}

export interface CopyToClipboardOptions {
  announce?: string | false;
  announcementElement?: HTMLElement | null;
}

export interface CopyToClipboardResult {
  copied: boolean;
  copyToClipboard: (text: string, options?: CopyToClipboardOptions) => Promise<boolean>;
}

const COPY_FEEDBACK_MS = 1500;

export function useCopyToClipboard(copy = writeClipboardText): CopyToClipboardResult {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
  }, []);

  const copyToClipboard = useCallback(async (text: string, options: CopyToClipboardOptions = {}) => {
    const ok = await copy(text);
    if (ok) {
      const message = options.announce ?? 'Copied to clipboard';
      if (message !== false) {
        if (options.announcementElement) {
          if (options.announcementElement.isConnected) {
            options.announcementElement.textContent = '';
            const schedule = typeof requestAnimationFrame === 'function'
              ? requestAnimationFrame
              : (cb: () => void) => setTimeout(cb, 0);
            schedule(() => {
              options.announcementElement!.textContent = message;
            });
          }
        } else {
          announcePolite(message);
        }
      }
      setCopied(true);
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        setCopied(false);
        timeoutRef.current = null;
      }, COPY_FEEDBACK_MS);
    } else {
      setCopied(false);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    }
    return ok;
  }, [copy]);

  return useMemo(() => ({ copied, copyToClipboard }), [copied, copyToClipboard]);
}

export function useZoomLevel(): number {
  return useSyncExternalStore(subscribeZoomChange, getZoomLevel, () => 1);
}

export function useZoomShortcuts(enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    return installZoomShortcuts();
  }, [enabled]);
}

export interface UseResizeSettleOptions extends ResizeSchedulerOptions {
  enabled?: boolean;
}

export function useResizeSettle(callback: () => void, options: UseResizeSettleOptions = {}): void {
  const { enabled = true, deferWindowResize, settleMs } = options;
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });
  useEffect(() => {
    if (!enabled) return;
    const scheduler = createResizeScheduler(() => callbackRef.current(), { deferWindowResize, settleMs });
    scheduler.schedule();
    return () => scheduler.cancel();
  }, [enabled, deferWindowResize, settleMs]);
}

export function useTrafficLightPointerState(): {
  altPressed: boolean;
  onPointerMove: (event: ReactPointerEvent) => void;
  onPointerDown: (event: ReactMouseEvent) => void;
} {
  const [altPressed, setAltPressed] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => setAltPressed(event.altKey);
    const onBlur = () => setAltPressed(false);
    const onVisibilityChange = () => {
      if (document.hidden) setAltPressed(false);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur, true);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);
  const syncAlt = (event: { altKey: boolean }) => setAltPressed(event.altKey);
  return { altPressed, onPointerMove: syncAlt, onPointerDown: syncAlt };
}

registerBuiltinSimulations();
