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
import { announce } from '../components/feedback/announcer';
import { pushToast, type ToastTone } from '../stores/uiStore';

export const APP_NAME = 'GitHub Copilot';
export const APP_VERSION = '1.8.0';
export const DEFAULT_GITHUB_HOST = 'github.com';
export const ZOOM_STEPS: readonly number[] = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export const MIN_ZOOM = 0.75;
export const MAX_ZOOM = 2;
export const DEFAULT_ZOOM = 1;
export const ZOOM_CHANGE_EVENT = 'app-zoom-change';
export const ZOOM_STORAGE_KEY = 'copilot-rebuild.appearanceZoom';

const TRAFFIC_LIGHT_BASE_PADDING = 86;
const COPY_FEEDBACK_DURATION_MS = 1500;
const DEFAULT_RESIZE_SETTLE_MS = 170;

export type DesktopPlatform = 'macos' | 'windows' | 'linux';
export type ZoomHotkeyAction = 'zoom-in' | 'zoom-out' | 'actual-size';

export interface TauriInternals {
  invoke?: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
  convertFileSrc?: (path: string, protocol?: string) => string;
  metadata?: {
    currentWindow?: { label?: string };
    currentWebview?: { label?: string };
  };
}

export interface SaveFilePickerOptions {
  suggestedName?: string;
}

export interface SaveFileHandle {
  name: string;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
    __COPILOT_STORE_INSTALL__?: boolean;
    showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<SaveFileHandle>;
  }
}

/* -------------------------------------------------------------------------- */
/* Runtime detection and simulated desktop bridge                             */
/* -------------------------------------------------------------------------- */

export function isDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const internals = window.__TAURI_INTERNALS__;
  return typeof internals === 'object' && internals !== null;
}

export const isTauri = isDesktopRuntime;

export function getCurrentWindowLabel(): string {
  if (typeof window === 'undefined') return 'main';
  return window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? 'main';
}

interface SimulatedDesktopState {
  clipboard: { text: string; html: string | null; hasText: boolean };
  windowTitle: string;
}

const simulatedDesktopState: SimulatedDesktopState = {
  clipboard: { text: '', html: null, hasText: false },
  windowTitle: APP_NAME,
};

function applyDocumentTitle(title: string): void {
  simulatedDesktopState.windowTitle = title || APP_NAME;
  if (typeof document !== 'undefined') document.title = simulatedDesktopState.windowTitle;
}

function openBrowserWindow(url: string): Window | null {
  if (typeof window === 'undefined') return null;
  return window.open(url, '_blank', 'noopener,noreferrer');
}

async function simulateDesktopCommand<T>(command: string, args: Record<string, unknown>): Promise<T> {
  switch (command) {
    case 'read_clipboard_text':
      return (simulatedDesktopState.clipboard.hasText ? simulatedDesktopState.clipboard.text : null) as T;
    case 'write_clipboard_text': {
      const text = typeof args.text === 'string' ? args.text : '';
      rememberClipboardText(text);
      return null as T;
    }
    case 'write_clipboard_html': {
      const text = typeof args.text === 'string' ? args.text : '';
      const html = typeof args.html === 'string' ? args.html : null;
      simulatedDesktopState.clipboard.html = html;
      rememberClipboardText(text);
      return null as T;
    }
    case 'open_external_url': {
      const url = typeof args.url === 'string' ? args.url : '';
      if (!isSafeExternalUrl(url)) throw new Error(`Refusing to open unsafe URL: ${url}`);
      openBrowserWindow(url);
      return null as T;
    }
    case 'get_app_version':
    case 'plugin:app|version':
      return APP_VERSION as T;
    case 'set_window_title':
    case 'plugin:window|set_title': {
      const title = typeof args.title === 'string' ? args.title : typeof args.value === 'string' ? args.value : APP_NAME;
      applyDocumentTitle(title);
      return null as T;
    }
    case 'read_clipboard_content':
      return (
        simulatedDesktopState.clipboard.hasText
          ? { text: simulatedDesktopState.clipboard.text, html: simulatedDesktopState.clipboard.html }
          : null
      ) as T;
    case 'set_windows_custom_titlebar':
    case 'reveal_item_in_dir':
    case 'plugin:opener|reveal_item_in_dir':
    case 'write_primary_selection':
      return null as T;
    case 'read_primary_selection':
      return null as T;
    default:
      return null as T;
  }
}

export async function invokeTauri<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  if (typeof window !== 'undefined') {
    const internals = window.__TAURI_INTERNALS__;
    if (internals && typeof internals.invoke === 'function') {
      return (await internals.invoke(command, args)) as T;
    }
  }
  return simulateDesktopCommand<T>(command, args);
}

/* -------------------------------------------------------------------------- */
/* Clipboard                                                                  */
/* -------------------------------------------------------------------------- */

export interface ClipboardContent {
  text: string | null;
  html: string | null;
}

export interface CopyTextOptions {
  sensitive?: boolean;
  signal?: AbortSignal;
  isCurrent?: () => boolean;
}

function rememberClipboardText(text: string): void {
  simulatedDesktopState.clipboard.text = text;
  simulatedDesktopState.clipboard.hasText = true;
}

function isCopyCancelled(options: CopyTextOptions): boolean {
  return options.signal?.aborted === true || options.isCurrent?.() === false;
}

function legacyCopyText(text: string): boolean {
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  const selection = document.getSelection();
  const previousRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  textarea.remove();
  if (selection) {
    selection.removeAllRanges();
    if (previousRange) selection.addRange(previousRange);
  }
  if (copied) rememberClipboardText(text);
  return copied;
}

export async function copyText(text: string, options: CopyTextOptions = {}): Promise<boolean> {
  if (isCopyCancelled(options)) return false;
  if (isDesktopRuntime()) {
    try {
      await invokeTauri('write_clipboard_text', { text });
      if (isCopyCancelled(options)) return false;
      rememberClipboardText(text);
      return true;
    } catch {
      // Fall through to the web clipboard when the native bridge rejects.
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      if (isCopyCancelled(options)) return false;
      rememberClipboardText(text);
      return true;
    } catch {
      // Permission denied or insecure context: try the legacy path below.
    }
  }
  return legacyCopyText(text);
}

export async function readText(): Promise<string | null> {
  if (isDesktopRuntime()) {
    try {
      const value = await invokeTauri<string | null>('read_clipboard_text');
      if (typeof value === 'string') return value;
    } catch {
      // Fall through to the web clipboard.
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
    try {
      const value = await navigator.clipboard.readText();
      rememberClipboardText(value);
      return value;
    } catch {
      // Clipboard read permission was denied.
    }
  }
  return simulatedDesktopState.clipboard.hasText ? simulatedDesktopState.clipboard.text : null;
}

export async function readClipboardContent(): Promise<ClipboardContent | null> {
  if (isDesktopRuntime()) {
    try {
      const content = await invokeTauri<ClipboardContent | null>('read_clipboard_content');
      if (content && typeof content === 'object') {
        return {
          text: typeof content.text === 'string' ? content.text : null,
          html: typeof content.html === 'string' ? content.html : null,
        };
      }
    } catch {
      // Fall through to the web clipboard.
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.read === 'function') {
    try {
      const items = await navigator.clipboard.read();
      let text: string | null = null;
      let html: string | null = null;
      for (const item of items) {
        if (text === null && item.types.includes('text/plain')) {
          text = await (await item.getType('text/plain')).text();
        }
        if (html === null && item.types.includes('text/html')) {
          html = await (await item.getType('text/html')).text();
        }
      }
      return { text, html };
    } catch {
      // Permission denied or ClipboardItem unsupported.
    }
  }
  const fallbackText = await readText();
  return fallbackText === null ? null : { text: fallbackText, html: null };
}

export async function writeClipboardHtml(html: string, text: string): Promise<boolean> {
  if (isDesktopRuntime()) {
    try {
      await invokeTauri('write_clipboard_html', { html, text });
      simulatedDesktopState.clipboard.html = html;
      rememberClipboardText(text);
      return true;
    } catch {
      // Fall through to the web clipboard.
    }
  }
  if (
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function'
  ) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
      simulatedDesktopState.clipboard.html = html;
      rememberClipboardText(text);
      return true;
    } catch {
      // Fall through to plain text copy.
    }
  }
  return copyText(text);
}

export interface CopyTextWithToastOptions extends CopyTextOptions {
  allowEmpty?: boolean;
  successTitle?: string;
  successDescription?: string;
  failureDescription?: string;
  announce?: boolean;
  intent?: string;
}

function notifyToast(tone: ToastTone, message: string, detail?: string): void {
  const trimmedDetail = detail?.trim();
  pushToast(trimmedDetail ? { tone, message, detail: trimmedDetail } : { tone, message });
}

export async function copyTextWithToast(text: string, options: CopyTextWithToastOptions = {}): Promise<boolean> {
  if (!text && !options.allowEmpty) {
    notifyToast('error', 'Copy failed', options.failureDescription ?? "Couldn't copy to clipboard.");
    return false;
  }
  const copied = await copyText(text, options);
  if (isCopyCancelled(options)) return false;
  if (!copied) {
    notifyToast('error', 'Copy failed', options.failureDescription ?? "Couldn't copy to clipboard.");
    return false;
  }
  const title = options.successTitle ?? 'Copied';
  notifyToast('success', title, options.successDescription);
  if (options.announce) announce(options.successDescription?.trim() || title);
  return true;
}

export async function copyLinkWithToast(url: string, label: string): Promise<boolean> {
  const copied = await copyText(url);
  if (copied) notifyToast('success', `${label} link copied`, url);
  else notifyToast('error', `Failed to copy ${label.toLowerCase()} link`, 'Clipboard access was denied.');
  return copied;
}

export interface UseCopyToClipboardOptions {
  resetDelayMs?: number;
  onCopy?: (text: string) => void;
  announce?: boolean;
}

export interface CopyToClipboardResult {
  copied: boolean;
  copyToClipboard: (text: string, options?: CopyTextOptions) => Promise<boolean>;
}

export function useCopyToClipboard(options: UseCopyToClipboardOptions = {}): CopyToClipboardResult {
  const { resetDelayMs = COPY_FEEDBACK_DURATION_MS, onCopy, announce: shouldAnnounce = true } = options;
  const [copied, setCopied] = useState(false);
  const resetTimerRef = useRef<number | null>(null);
  const onCopyRef = useRef(onCopy);
  useLayoutEffect(() => {
    onCopyRef.current = onCopy;
  });

  useEffect(
    () => () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    },
    [],
  );

  const copyToClipboard = useCallback(
    async (text: string, copyOptions: CopyTextOptions = {}): Promise<boolean> => {
      const succeeded = await copyText(text, copyOptions);
      if (succeeded) {
        if (shouldAnnounce) announce('Copied to clipboard');
        onCopyRef.current?.(text);
        setCopied(true);
        if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = window.setTimeout(() => {
          resetTimerRef.current = null;
          setCopied(false);
        }, resetDelayMs);
      } else {
        setCopied(false);
        if (resetTimerRef.current !== null) {
          window.clearTimeout(resetTimerRef.current);
          resetTimerRef.current = null;
        }
      }
      return succeeded;
    },
    [resetDelayMs, shouldAnnounce],
  );

  return useMemo(() => ({ copied, copyToClipboard }), [copied, copyToClipboard]);
}

/* -------------------------------------------------------------------------- */
/* External URLs                                                              */
/* -------------------------------------------------------------------------- */

function extractRawHostname(url: string): string {
  const schemeMatch = /^https?:[\\/]{0,2}/i.exec(url);
  if (!schemeMatch) return '';
  const remainder = url.slice(schemeMatch[0].length);
  const boundary = remainder.search(/[\\/?#]/);
  const authority = boundary === -1 ? remainder : remainder.slice(0, boundary);
  const hostPort = authority.slice(authority.lastIndexOf('@') + 1);
  if (hostPort.startsWith('[')) {
    const closing = hostPort.indexOf(']');
    return closing === -1 ? hostPort : hostPort.slice(0, closing + 1);
  }
  const portIndex = hostPort.indexOf(':');
  return portIndex === -1 ? hostPort : hostPort.slice(0, portIndex);
}

export function isSafeExternalUrl(url: string): boolean {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
  for (const character of url) {
    const code = character.charCodeAt(0);
    if (character === '"' || code <= 31 || code === 127 || character.trim() === '') return false;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.hostname.length === 0) return false;
    return !extractRawHostname(url).includes('%');
  } catch {
    return false;
  }
}

function isBackendUrlRejection(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.startsWith('Refusing to open ');
}

export async function openExternalUrl(url: string): Promise<boolean> {
  if (!isSafeExternalUrl(url)) {
    console.warn('openExternalUrl: ignoring an invalid external URL');
    return false;
  }
  if (isDesktopRuntime()) {
    try {
      await invokeTauri('open_external_url', { url });
      return true;
    } catch (error) {
      if (isBackendUrlRejection(error)) {
        console.warn('openExternalUrl: ignoring a URL rejected by backend validation');
        return false;
      }
      throw error;
    }
  }
  try {
    openBrowserWindow(url);
    return true;
  } catch {
    return false;
  }
}

export async function openExternalUrlStrict(url: string): Promise<void> {
  if (!isSafeExternalUrl(url)) {
    throw new Error(`Can't open an invalid or unsafe URL: ${JSON.stringify(url)}`);
  }
  if (isDesktopRuntime()) {
    await invokeTauri('open_external_url', { url });
    return;
  }
  const opened = window.open('', '_blank');
  if (!opened) throw new Error('The browser blocked opening the link.');
  opened.opener = null;
  opened.location.href = url;
}

/* -------------------------------------------------------------------------- */
/* File dialogs and file manager                                              */
/* -------------------------------------------------------------------------- */

export interface NativeDialogFile {
  path: string;
  name: string;
  size: number;
  type: string;
  lastModified: number;
  file?: File;
}

export interface OpenFileDialogOptions {
  title?: string;
  accept?: string | string[];
  multiple?: boolean;
}

export interface SaveFileDialogOptions {
  title?: string;
  suggestedName?: string;
  defaultPath?: string;
  accept?: string | string[];
}

interface FileWithPath extends File {
  path?: string;
}

function dialogFileFromPath(path: string): NativeDialogFile {
  const segments = path.split(/[\\/]/);
  const name = segments[segments.length - 1] || path;
  return { path, name, size: 0, type: '', lastModified: Date.now() };
}

function dialogFileFromBrowserFile(file: File): NativeDialogFile {
  const nativePath = (file as FileWithPath).path;
  return {
    path: nativePath || file.webkitRelativePath || file.name,
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
    file,
  };
}

function createHiddenFileInput(accept?: string | string[], multiple = false): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'file';
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  input.style.opacity = '0';
  if (accept) input.accept = Array.isArray(accept) ? accept.join(',') : accept;
  if (multiple) input.multiple = true;
  document.body.append(input);
  return input;
}

export function openFileDialog(options?: OpenFileDialogOptions & { multiple?: false }): Promise<NativeDialogFile | null>;
export function openFileDialog(options: OpenFileDialogOptions & { multiple: true }): Promise<NativeDialogFile[] | null>;
export function openFileDialog(options: OpenFileDialogOptions): Promise<NativeDialogFile | NativeDialogFile[] | null>;
export function openFileDialog(options: OpenFileDialogOptions = {}): Promise<NativeDialogFile | NativeDialogFile[] | null> {
  if (isDesktopRuntime()) {
    return openDialogThroughBridge(options);
  }
  return pickFilesThroughInput(options);
}

async function openDialogThroughBridge(
  options: OpenFileDialogOptions,
): Promise<NativeDialogFile | NativeDialogFile[] | null> {
  try {
    const selection = await invokeTauri<string | string[] | null>('plugin:dialog|open', {
      options: {
        multiple: options.multiple === true,
        directory: false,
        title: options.title,
      },
    });
    if (selection === null || selection === undefined) return null;
    if (Array.isArray(selection)) {
      const files = selection.filter((value): value is string => typeof value === 'string').map(dialogFileFromPath);
      return options.multiple ? files : files[0] ?? null;
    }
    if (typeof selection !== 'string') return null;
    return options.multiple ? [dialogFileFromPath(selection)] : dialogFileFromPath(selection);
  } catch (error) {
    console.warn('[native] Native open dialog failed', error);
    return null;
  }
}

function pickFilesThroughInput(options: OpenFileDialogOptions): Promise<NativeDialogFile | NativeDialogFile[] | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = createHiddenFileInput(options.accept, options.multiple === true);
    let settled = false;
    const finish = (value: NativeDialogFile | NativeDialogFile[] | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      if (typeof window !== 'undefined') window.removeEventListener('focus', handleWindowFocus);
      resolve(value);
    };
    const handleWindowFocus = () => {
      window.setTimeout(() => {
        const files = input.files;
        if (!files || files.length === 0) finish(null);
      }, 350);
    };
    input.addEventListener(
      'change',
      () => {
        const files = input.files ? Array.from(input.files, dialogFileFromBrowserFile) : [];
        if (options.multiple) finish(files.length > 0 ? files : null);
        else finish(files[0] ?? null);
      },
      { once: true },
    );
    input.addEventListener('cancel', () => finish(null), { once: true });
    if (typeof window !== 'undefined') window.addEventListener('focus', handleWindowFocus);
    input.click();
  });
}

export async function saveFileDialog(options: SaveFileDialogOptions = {}): Promise<NativeDialogFile | null> {
  if (isDesktopRuntime()) {
    try {
      const path = await invokeTauri<string | null>('plugin:dialog|save', {
        options: { title: options.title, defaultPath: options.defaultPath ?? options.suggestedName },
      });
      return typeof path === 'string' && path.length > 0 ? dialogFileFromPath(path) : null;
    } catch (error) {
      console.warn('[native] Native save dialog failed', error);
      return null;
    }
  }
  const suggestedName = options.suggestedName ?? options.defaultPath?.split(/[\\/]/).pop() ?? 'untitled.txt';
  if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName });
      return dialogFileFromPath(handle.name);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
    }
  }
  if (typeof window === 'undefined' || typeof window.prompt !== 'function') return null;
  const chosenName = window.prompt(options.title ?? 'Save file as', suggestedName);
  if (!chosenName || !chosenName.trim()) return null;
  return dialogFileFromPath(chosenName.trim());
}

export function getFileManagerLabel(): string {
  const platform = detectDesktopPlatform();
  if (platform === 'macos') return 'Finder';
  if (platform === 'windows') return 'Explorer';
  return 'Files';
}

export async function revealInFileManager(path: string): Promise<boolean> {
  if (!path) return false;
  if (isDesktopRuntime()) {
    try {
      await invokeTauri('plugin:opener|reveal_item_in_dir', { paths: [path] });
      return true;
    } catch (error) {
      console.warn('[native] Failed to reveal item in file manager', error);
      return false;
    }
  }
  notifyToast('info', 'Reveal in file manager is unavailable in the browser preview', path);
  return false;
}

export function convertFileSrc(path: string, protocol = 'asset'): string {
  if (typeof window === 'undefined') return path;
  const internals = window.__TAURI_INTERNALS__;
  if (internals && typeof internals.convertFileSrc === 'function') {
    return internals.convertFileSrc(path, protocol);
  }
  return path;
}

/* -------------------------------------------------------------------------- */
/* App version and window title                                               */
/* -------------------------------------------------------------------------- */

export async function getAppVersion(): Promise<string> {
  try {
    const version = await invokeTauri<unknown>('plugin:app|version');
    if (typeof version === 'string' && version.length > 0) return version;
  } catch {
    // Keep the bundled version when the native bridge is unavailable.
  }
  return APP_VERSION;
}

export function getWindowTitle(): string {
  return simulatedDesktopState.windowTitle;
}

export async function setWindowTitle(title: string): Promise<void> {
  const nextTitle = title.trim() || APP_NAME;
  applyDocumentTitle(nextTitle);
  try {
    if (isDesktopRuntime()) {
      await invokeTauri('plugin:window|set_title', { label: getCurrentWindowLabel(), value: nextTitle });
    } else {
      await invokeTauri('set_window_title', { title: nextTitle });
    }
  } catch (error) {
    console.warn('[native] Failed to update the native window title', error);
  }
}

/* -------------------------------------------------------------------------- */
/* Platform, zoom, and traffic lights                                         */
/* -------------------------------------------------------------------------- */

export function detectDesktopPlatform(): DesktopPlatform {
  if (typeof document !== 'undefined') {
    const declared = document.documentElement.dataset.platform;
    if (declared === 'macos' || declared === 'windows' || declared === 'linux') return declared;
  }
  if (typeof navigator !== 'undefined') {
    const hint = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`.toLowerCase();
    if (hint.includes('mac')) return 'macos';
    if (hint.includes('win')) return 'windows';
  }
  return 'linux';
}

export function isMacPlatform(): boolean {
  return detectDesktopPlatform() === 'macos';
}

export function clampZoom(level: number): number {
  if (!Number.isFinite(level)) return DEFAULT_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, level));
}

export function snapZoomLevel(level: number): number {
  const target = clampZoom(level);
  return ZOOM_STEPS.reduce((closest, step) => (Math.abs(step - target) < Math.abs(closest - target) ? step : closest), ZOOM_STEPS[0]);
}

export function getNextZoomLevel(level: number): number {
  return ZOOM_STEPS.find((step) => step > level + 0.0001) ?? MAX_ZOOM;
}

export function getPreviousZoomLevel(level: number): number {
  return [...ZOOM_STEPS].reverse().find((step) => step < level - 0.0001) ?? MIN_ZOOM;
}

export function getTrafficLightPadding(zoomLevel: number): number {
  return Math.round(TRAFFIC_LIGHT_BASE_PADDING / snapZoomLevel(zoomLevel));
}

let currentZoom = DEFAULT_ZOOM;
const zoomListeners = new Set<() => void>();

function applyZoomToDocument(level: number): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--zoom-level', String(level));
  root.style.setProperty('zoom', String(level));
  if (isMacPlatform()) root.style.setProperty('--traffic-light-padding', `${getTrafficLightPadding(level)}px`);
}

function readStoredZoom(): number {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(ZOOM_STORAGE_KEY) : null;
    if (raw === null) return DEFAULT_ZOOM;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? snapZoomLevel(parsed) : DEFAULT_ZOOM;
  } catch {
    return DEFAULT_ZOOM;
  }
}

function writeStoredZoom(level: number): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(ZOOM_STORAGE_KEY, String(level));
  } catch {
    // Storage can be unavailable in private or quota-exhausted contexts.
  }
}

export function getZoom(): number {
  return currentZoom;
}

export function subscribeZoom(listener: () => void): () => void {
  zoomListeners.add(listener);
  return () => {
    zoomListeners.delete(listener);
  };
}

export interface SetZoomOptions {
  persist?: boolean;
  force?: boolean;
}

export function setZoom(level: number, options: SetZoomOptions = {}): number {
  const next = Math.round(snapZoomLevel(level) * 100) / 100;
  if (next === currentZoom && !options.force) return currentZoom;
  currentZoom = next;
  applyZoomToDocument(next);
  if (options.persist !== false) writeStoredZoom(next);
  for (const listener of zoomListeners) listener();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ZOOM_CHANGE_EVENT, { detail: { zoom: next } }));
  }
  return next;
}

export function zoomIn(): number {
  return setZoom(getNextZoomLevel(currentZoom));
}

export function zoomOut(): number {
  return setZoom(getPreviousZoomLevel(currentZoom));
}

export function resetZoom(): number {
  return setZoom(DEFAULT_ZOOM);
}

export function initializeAppZoom(): number {
  return setZoom(readStoredZoom(), { persist: false, force: true });
}

export function matchZoomHotkey(event: KeyboardEvent): ZoomHotkeyAction | null {
  const mac = isMacPlatform();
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

export function installZoomHotkeys(target: Document = document): () => void {
  const handleKeyDown = (event: KeyboardEvent) => {
    const action = matchZoomHotkey(event);
    if (!action) return;
    event.preventDefault();
    if (action === 'actual-size') resetZoom();
    else if (action === 'zoom-in') zoomIn();
    else zoomOut();
  };
  target.addEventListener('keydown', handleKeyDown, true);
  return () => target.removeEventListener('keydown', handleKeyDown, true);
}

export interface ZoomState {
  zoom: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setZoom: (level: number) => void;
}

export function useZoom(): ZoomState {
  const zoom = useSyncExternalStore(subscribeZoom, getZoom, () => DEFAULT_ZOOM);
  return useMemo(
    () => ({
      zoom,
      canZoomIn: zoom < MAX_ZOOM,
      canZoomOut: zoom > MIN_ZOOM,
      zoomIn: () => {
        zoomIn();
      },
      zoomOut: () => {
        zoomOut();
      },
      resetZoom: () => {
        resetZoom();
      },
      setZoom: (level: number) => {
        setZoom(level);
      },
    }),
    [zoom],
  );
}

export function useAppZoomHotkeys(enabled = true): void {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    return installZoomHotkeys();
  }, [enabled]);
}

/* -------------------------------------------------------------------------- */
/* Window focus, visibility, and resize scheduling                            */
/* -------------------------------------------------------------------------- */

export function isDocumentVisible(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState !== 'hidden';
}

export function isWindowFocused(): boolean {
  if (typeof document === 'undefined') return true;
  return typeof document.hasFocus === 'function' ? document.hasFocus() : true;
}

export function subscribeWindowFocusAndVisibility(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  window.addEventListener('focus', listener);
  window.addEventListener('blur', listener);
  document.addEventListener('visibilitychange', listener);
  return () => {
    window.removeEventListener('focus', listener);
    window.removeEventListener('blur', listener);
    document.removeEventListener('visibilitychange', listener);
  };
}

export function useWindowFocus(): boolean {
  const [focused, setFocused] = useState(() => isWindowFocused());
  useEffect(() => {
    const update = () => setFocused(isWindowFocused());
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
    };
  }, []);
  return focused;
}

export function useWindowVisibility(): boolean {
  const [visible, setVisible] = useState(() => isDocumentVisible());
  useEffect(() => {
    const update = () => setVisible(isDocumentVisible());
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

export interface ResizeScheduler {
  schedule: () => void;
  cancel: () => void;
}

export function createResizeScheduler(callback: () => void, options: { settleMs?: number } = {}): ResizeScheduler {
  const settleMs = options.settleMs ?? DEFAULT_RESIZE_SETTLE_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let frame: number | null = null;
  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (frame !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(frame);
      frame = null;
    }
  };
  return {
    schedule() {
      if (typeof window === 'undefined') {
        callback();
        return;
      }
      clear();
      timer = setTimeout(() => {
        timer = null;
        frame = window.requestAnimationFrame(() => {
          frame = null;
          callback();
        });
      }, settleMs);
    },
    cancel: clear,
  };
}

/* -------------------------------------------------------------------------- */
/* Page activity and focus management hooks                                   */
/* -------------------------------------------------------------------------- */

export interface PageActiveOptions {
  enabled?: boolean;
  requireFocus?: boolean;
}

export function usePageActive(callback: () => void, intervalMs?: number, options: PageActiveOptions = {}): boolean {
  const { enabled = true, requireFocus = true } = options;
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });
  const focused = useWindowFocus();
  const visible = useWindowVisibility();
  const active = enabled && visible && (!requireFocus || focused);
  const wasActiveRef = useRef(active);

  useEffect(() => {
    const becameActive = active && !wasActiveRef.current;
    wasActiveRef.current = active;
    if (!active) return;
    if (becameActive) callbackRef.current();
    if (intervalMs === undefined || intervalMs <= 0) return;
    const timer = window.setInterval(() => callbackRef.current(), intervalMs);
    return () => window.clearInterval(timer);
  }, [active, intervalMs]);

  return active;
}

export function isElementVisible(element: Element | null | undefined): boolean {
  if (!element || !element.isConnected) return false;
  if (typeof element.checkVisibility === 'function') {
    return element.checkVisibility({ checkVisibilityCSS: true });
  }
  const view = element.ownerDocument.defaultView;
  if (view && view.getComputedStyle(element).visibility === 'hidden') return false;
  return element.getClientRects().length > 0;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusableElements(container: Element): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.tabIndex !== -1 &&
      !element.closest('[inert], [aria-hidden="true"], [hidden]') &&
      isElementVisible(element),
  );
}

export function isFocusableTarget(element: unknown): element is HTMLElement {
  if (!(element instanceof HTMLElement) || !element.isConnected) return false;
  if (element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true') return false;
  return element.closest('[inert], [aria-hidden="true"], [hidden]') === null;
}

export interface FocusedElementRecord {
  element: HTMLElement;
  visible: boolean;
}

export function useFocusedElementRecord<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  selector?: string,
): RefObject<FocusedElementRecord | null> {
  const recordRef = useRef<FocusedElementRecord | null>(null);
  const scopeKey = selector ?? '';

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const scope = selector ? root.closest(selector) : root;
    const container = scope instanceof HTMLElement ? scope : null;
    if (!container) return;

    const active = document.activeElement;
    if (active instanceof HTMLElement && container.contains(active)) {
      recordRef.current = { element: active, visible: active.matches(':focus-visible') };
    }

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        recordRef.current = { element: target, visible: target.matches(':focus-visible') };
      }
    };
    const handleFocusOut = (event: FocusEvent) => {
      const related = event.relatedTarget;
      if (related instanceof Node) {
        if (!container.contains(related)) recordRef.current = null;
        return;
      }
      const snapshot = recordRef.current;
      queueMicrotask(() => {
        if (
          snapshot &&
          recordRef.current === snapshot &&
          snapshot.element.isConnected &&
          document.activeElement !== snapshot.element
        ) {
          recordRef.current = null;
        }
      });
    };

    container.addEventListener('focusin', handleFocusIn);
    container.addEventListener('focusout', handleFocusOut);
    return () => {
      container.removeEventListener('focusin', handleFocusIn);
      container.removeEventListener('focusout', handleFocusOut);
    };
  }, [containerRef, scopeKey]);

  return recordRef;
}

export interface FocusTrapOptions {
  initialFocusRef?: RefObject<HTMLElement | null>;
  restoreFocus?: boolean;
  onEscape?: () => void;
}

export function useFocusTrap<T extends HTMLElement>(
  ref: RefObject<T | null>,
  active: boolean,
  options: FocusTrapOptions = {},
): void {
  const { initialFocusRef, restoreFocus = true, onEscape } = options;
  const onEscapeRef = useRef(onEscape);
  useLayoutEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const container = ref.current;
    if (!container) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusInitial = () => {
      const preferred = initialFocusRef?.current;
      if (preferred && preferred.isConnected) {
        preferred.focus();
        return;
      }
      const focusable = getFocusableElements(container);
      if (focusable.length > 0) {
        focusable[0].focus();
        return;
      }
      if (!container.hasAttribute('tabindex')) container.tabIndex = -1;
      container.focus();
    };

    let frame = 0;
    if (typeof requestAnimationFrame === 'function') {
      frame = requestAnimationFrame(focusInitial);
    } else {
      focusInitial();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (onEscapeRef.current) {
          event.stopPropagation();
          onEscapeRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusableElements(container);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeElement = document.activeElement;
      if (event.shiftKey) {
        if (activeElement === first || !container.contains(activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (activeElement === last || !container.contains(activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (restoreFocus && previouslyFocused && previouslyFocused.isConnected) previouslyFocused.focus();
    };
  }, [active, ref, initialFocusRef, restoreFocus]);
}

/* -------------------------------------------------------------------------- */
/* Element visibility and outside-click hooks                                 */
/* -------------------------------------------------------------------------- */

export interface ElementVisibilityOptions {
  root?: Element | Document | null;
  rootMargin?: string;
  threshold?: number | number[];
  once?: boolean;
  enabled?: boolean;
}

function resolveElement<T extends Element>(target: RefObject<T | null> | T | null): T | null {
  if (!target) return null;
  if ('current' in target) return (target as RefObject<T | null>).current;
  return target;
}

export function useElementVisibility<T extends Element>(
  target: RefObject<T | null> | T | null,
  options: ElementVisibilityOptions = {},
): boolean {
  const { root = null, rootMargin = '0px', threshold = 0, once = false, enabled = true } = options;
  const [visible, setVisible] = useState(false);
  const element = resolveElement(target);
  const thresholdKey = Array.isArray(threshold) ? threshold.join(',') : String(threshold);

  useEffect(() => {
    if (!enabled || !element) {
      setVisible(false);
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(isElementVisible(element));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        if (entry.isIntersecting) {
          setVisible(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setVisible(false);
        }
      },
      { root, rootMargin, threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, root, rootMargin, thresholdKey, once, enabled]);

  return visible;
}

export function useOnClickOutside<T extends Element>(
  ref: RefObject<T | null>,
  handler: (event: PointerEvent) => void,
  enabled = true,
): void {
  const handlerRef = useRef(handler);
  useLayoutEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const listener = (event: PointerEvent) => {
      const element = ref.current;
      if (!element) return;
      const target = event.target;
      if (target instanceof Node && element.contains(target)) return;
      handlerRef.current(event);
    };
    document.addEventListener('pointerdown', listener, true);
    return () => document.removeEventListener('pointerdown', listener, true);
  }, [ref, enabled]);
}

/* -------------------------------------------------------------------------- */
/* Hotkeys                                                                    */
/* -------------------------------------------------------------------------- */

export interface HotkeyOptions {
  enabled?: boolean;
  preventDefault?: boolean;
  stopPropagation?: boolean;
  target?: Document | HTMLElement | Window | null;
  allowInEditable?: boolean;
}

interface ParsedHotkey {
  key: string;
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
  alt: boolean;
  mod: boolean;
}

const HOTKEY_KEY_ALIASES: Record<string, string> = {
  esc: 'escape',
  return: 'enter',
  spacebar: ' ',
  space: ' ',
  del: 'delete',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
  plus: '+',
  minus: '-',
};

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(target.type.toLowerCase());
  return target.isContentEditable;
}

function parseHotkey(combo: string): ParsedHotkey | null {
  const segments = combo.trim().toLowerCase().split('+');
  const tokens: string[] = [];
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index].trim();
    if (segment) tokens.push(segment);
    else if (index === segments.length - 1 && index > 0) tokens.push('+');
  }
  if (tokens.length === 0) return null;
  const parsed: ParsedHotkey = { key: '', ctrl: false, meta: false, shift: false, alt: false, mod: false };
  for (const token of tokens) {
    if (token === 'mod' || token === 'cmdorctrl') parsed.mod = true;
    else if (token === 'ctrl' || token === 'control') parsed.ctrl = true;
    else if (token === 'meta' || token === 'cmd' || token === 'command') parsed.meta = true;
    else if (token === 'shift') parsed.shift = true;
    else if (token === 'alt' || token === 'option') parsed.alt = true;
    else parsed.key = HOTKEY_KEY_ALIASES[token] ?? token;
  }
  if (!parsed.key) return null;
  return parsed;
}

function matchesHotkeyModifiers(event: KeyboardEvent, parsed: ParsedHotkey): boolean {
  const mac = isMacPlatform();
  const expectCtrl = parsed.ctrl || (parsed.mod && !mac);
  const expectMeta = parsed.meta || (parsed.mod && mac);
  return (
    event.ctrlKey === expectCtrl &&
    event.metaKey === expectMeta &&
    event.shiftKey === parsed.shift &&
    event.altKey === parsed.alt
  );
}

function matchesHotkeyKey(event: KeyboardEvent, key: string): boolean {
  const eventKey = event.key.toLowerCase();
  const eventCode = event.code.toLowerCase();
  if (key === '+') return eventKey === '+' || eventCode === 'equal' || eventCode === 'numpadadd';
  if (key === '-') return eventKey === '-' || eventKey === '_' || eventCode === 'minus' || eventCode === 'numpadsubtract';
  if (eventKey === key || eventCode === key) return true;
  if (key.length === 1 && /[a-z0-9]/.test(key)) {
    const expectedCode = `${/[0-9]/.test(key) ? 'digit' : 'key'}${key}`;
    return eventCode === expectedCode;
  }
  return false;
}

export function useHotkey(
  combo: string | readonly string[],
  handler: (event: KeyboardEvent) => void,
  options: HotkeyOptions = {},
): void {
  const { enabled = true, preventDefault = false, stopPropagation = false, target = null, allowInEditable = false } = options;
  const handlerRef = useRef(handler);
  useLayoutEffect(() => {
    handlerRef.current = handler;
  });
  const comboSignature = Array.isArray(combo) ? combo.join('|') : (combo as string);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const combos = comboSignature
      .split('|')
      .map(parseHotkey)
      .filter((parsed): parsed is ParsedHotkey => parsed !== null);
    if (combos.length === 0) return;
    const eventTarget: EventTarget = target ?? document;
    const listener = (rawEvent: Event) => {
      const event = rawEvent as KeyboardEvent;
      const matched = combos.some((parsed) => matchesHotkeyModifiers(event, parsed) && matchesHotkeyKey(event, parsed.key));
      if (!matched) return;
      if (!allowInEditable && isTypingTarget(event.target)) return;
      if (preventDefault) event.preventDefault();
      if (stopPropagation) event.stopPropagation();
      handlerRef.current(event);
    };
    eventTarget.addEventListener('keydown', listener);
    return () => eventTarget.removeEventListener('keydown', listener);
  }, [enabled, comboSignature, target, preventDefault, stopPropagation, allowInEditable]);
}

/* -------------------------------------------------------------------------- */
/* Debounce and stable-value hooks                                            */
/* -------------------------------------------------------------------------- */

export interface DebouncedFunction<Args extends unknown[]> {
  (...args: Args): void;
  cancel: () => void;
  flush: () => void;
}

export interface DebounceOptions {
  leading?: boolean;
  trailing?: boolean;
  maxWaitMs?: number;
}

export function debounce<Args extends unknown[]>(
  callback: (...args: Args) => void,
  waitMs = 200,
  options: DebounceOptions = {},
): DebouncedFunction<Args> {
  const leading = options.leading === true;
  const trailing = options.trailing !== false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingArgs: Args | null = null;

  const clearTimers = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (maxTimer !== null) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
  };

  const invoke = () => {
    if (pendingArgs === null) return;
    const args = pendingArgs;
    pendingArgs = null;
    callback(...args);
  };

  const debounced = ((...args: Args) => {
    const isIdle = timer === null && maxTimer === null;
    pendingArgs = args;
    if (leading && isIdle) invoke();
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (trailing) invoke();
      else pendingArgs = null;
      if (maxTimer !== null) {
        clearTimeout(maxTimer);
        maxTimer = null;
      }
    }, waitMs);
    if (options.maxWaitMs !== undefined && maxTimer === null) {
      maxTimer = setTimeout(() => {
        maxTimer = null;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (trailing) invoke();
        else pendingArgs = null;
      }, options.maxWaitMs);
    }
  }) as DebouncedFunction<Args>;

  debounced.cancel = () => {
    clearTimers();
    pendingArgs = null;
  };
  debounced.flush = () => {
    clearTimers();
    invoke();
  };
  return debounced;
}

export interface UseDebounceOptions extends DebounceOptions {
  onChangeBehavior?: 'flush' | 'cancel';
}

export function useDebounce<Args extends unknown[]>(
  callback: (...args: Args) => void,
  waitMs: number,
  options: UseDebounceOptions = {},
): DebouncedFunction<Args> {
  const { leading = false, trailing = true, maxWaitMs, onChangeBehavior = 'flush' } = options;
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });

  const stateRef = useRef<{
    timer: ReturnType<typeof setTimeout> | null;
    maxTimer: ReturnType<typeof setTimeout> | null;
    pendingArgs: Args | null;
  }>({ timer: null, maxTimer: null, pendingArgs: null });

  const debounced = useMemo<DebouncedFunction<Args>>(() => {
    const clearTimers = () => {
      const state = stateRef.current;
      if (state.timer !== null) {
        clearTimeout(state.timer);
        state.timer = null;
      }
      if (state.maxTimer !== null) {
        clearTimeout(state.maxTimer);
        state.maxTimer = null;
      }
    };
    const invoke = () => {
      const state = stateRef.current;
      if (state.pendingArgs === null) return;
      const args = state.pendingArgs;
      state.pendingArgs = null;
      callbackRef.current(...args);
    };
    const fn = ((...args: Args) => {
      const state = stateRef.current;
      const isIdle = state.timer === null && state.maxTimer === null;
      state.pendingArgs = args;
      if (leading && isIdle) invoke();
      if (state.timer !== null) clearTimeout(state.timer);
      state.timer = setTimeout(() => {
        state.timer = null;
        if (trailing) invoke();
        else state.pendingArgs = null;
        if (state.maxTimer !== null) {
          clearTimeout(state.maxTimer);
          state.maxTimer = null;
        }
      }, waitMs);
      if (maxWaitMs !== undefined && state.maxTimer === null) {
        state.maxTimer = setTimeout(() => {
          state.maxTimer = null;
          if (state.timer !== null) {
            clearTimeout(state.timer);
            state.timer = null;
          }
          if (trailing) invoke();
          else state.pendingArgs = null;
        }, maxWaitMs);
      }
    }) as DebouncedFunction<Args>;
    fn.cancel = () => {
      clearTimers();
      stateRef.current.pendingArgs = null;
    };
    fn.flush = () => {
      clearTimers();
      invoke();
    };
    return fn;
  }, [waitMs, leading, trailing, maxWaitMs]);

  useEffect(
    () => () => {
      if (onChangeBehavior === 'flush') debounced.flush();
      else debounced.cancel();
    },
    [debounced, onChangeBehavior],
  );

  return debounced;
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), Math.max(0, delayMs));
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export const useDebounceValue = useDebouncedValue;

export function useStableValueBySignature<T>(value: T, signature: string): T {
  const ref = useRef<{ signature: string; value: T } | null>(null);
  const previous = ref.current;
  if (previous?.signature === signature) return previous.value;
  ref.current = { signature, value };
  return value;
}

function defaultValueSignature(value: unknown): string {
  if (typeof value === 'string') return `s:${value}`;
  if (typeof value === 'number' || typeof value === 'boolean' || value === null || value === undefined) {
    return `p:${String(value)}`;
  }
  try {
    return `j:${JSON.stringify(value)}`;
  } catch {
    return `o:${String(value)}`;
  }
}

export function useStableValue<T>(value: T, signature?: string): T {
  return useStableValueBySignature(value, signature ?? defaultValueSignature(value));
}

export interface DelayedVisibilityOptions {
  delay?: number;
  minDuration?: number;
}

export function useDelayedVisibility(visible: boolean, options: DelayedVisibilityOptions = {}): boolean {
  const { delay = 0, minDuration = 0 } = options;
  const [shown, setShown] = useState(false);
  const shownAtRef = useRef<number | null>(null);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearHideTimer = () => {
      if (hideTimerRef.current !== null) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
    const clearShowTimer = () => {
      if (showTimerRef.current !== null) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };
    if (visible) {
      clearHideTimer();
      if (shown || showTimerRef.current !== null) return;
      showTimerRef.current = setTimeout(() => {
        showTimerRef.current = null;
        shownAtRef.current = Date.now();
        setShown(true);
      }, Math.max(0, delay));
      return;
    }
    clearShowTimer();
    if (!shown) return;
    const elapsed = Date.now() - (shownAtRef.current ?? Date.now());
    const remaining = Math.max(0, minDuration - elapsed);
    if (remaining === 0) {
      shownAtRef.current = null;
      setShown(false);
      return;
    }
    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      shownAtRef.current = null;
      setShown(false);
    }, remaining);
  }, [visible, shown, delay, minDuration]);

  useEffect(
    () => () => {
      if (showTimerRef.current !== null) clearTimeout(showTimerRef.current);
      if (hideTimerRef.current !== null) clearTimeout(hideTimerRef.current);
    },
    [],
  );

  return shown;
}

/* -------------------------------------------------------------------------- */
/* Misc desktop helpers                                                       */
/* -------------------------------------------------------------------------- */

export function clamp(value: number, min = -Number.MAX_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER): number {
  return Math.max(min, Math.min(value, max));
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return;
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

export function getCaretRangeFromPoint(x: number, y: number): Range | null {
  if (typeof document === 'undefined') return null;
  if (typeof document.caretRangeFromPoint === 'function') return document.caretRangeFromPoint(x, y);
  if (typeof document.caretPositionFromPoint === 'function') {
    const position = document.caretPositionFromPoint(x, y);
    if (!position) return null;
    const range = document.createRange();
    range.setStart(position.offsetNode, position.offset);
    range.collapse(true);
    return range;
  }
  return null;
}

export interface PointerPosition {
  x: number;
  y: number;
  toLogical?: (scale: number) => { x: number; y: number };
}

function normalizeScale(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
}

function getDevicePixelRatio(): number {
  return typeof window === 'undefined' ? 1 : normalizeScale(window.devicePixelRatio);
}

export function toLogicalPointerPosition(
  position: PointerPosition,
  pixelRatio: number = getDevicePixelRatio(),
  zoomLevel: number = getZoom(),
): { x: number; y: number } {
  const ratio = normalizeScale(pixelRatio);
  if (isDesktopRuntime()) {
    return typeof position.toLogical === 'function' ? position.toLogical(ratio) : { x: position.x / ratio, y: position.y / ratio };
  }
  const scale = normalizeScale(zoomLevel);
  return { x: position.x / scale, y: position.y / scale };
}

const releasedListeners = new WeakSet<object>();

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'then' in value &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

export function releaseListener(unlisten: unknown): void {
  if (typeof unlisten !== 'function') return;
  if (releasedListeners.has(unlisten)) return;
  releasedListeners.add(unlisten);
  try {
    const result = unlisten();
    if (isPromiseLike(result)) Promise.resolve(result).catch(() => {});
  } catch {
    // Listener teardown must never throw during unmount.
  }
}

export function expandRangeWithIndex(range: readonly number[], index: number | null | undefined): number[] {
  if (index === null || index === undefined || index < 0) return [...range];
  if (range.length === 0) return [index];
  const first = range[0];
  const last = range[range.length - 1];
  if (index < first) return [index, ...range];
  if (index > last) return [...range, index];
  return [...range];
}

export function combineRangeExpanders(
  expanders: Array<(range: readonly number[]) => number[]>,
): (range: readonly number[]) => number[] {
  return (range) => [...new Set(expanders.flatMap((expand) => expand(range)))].sort((a, b) => a - b);
}

export function useAppVersion(): string {
  const [version, setVersion] = useState(APP_VERSION);
  useEffect(() => {
    let cancelled = false;
    void getAppVersion().then((resolved) => {
      if (!cancelled) setVersion(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return version;
}

export function useWindowTitle(title: string): void {
  useEffect(() => {
    void setWindowTitle(title);
  }, [title]);
}

if (typeof document !== 'undefined') initializeAppZoom();
