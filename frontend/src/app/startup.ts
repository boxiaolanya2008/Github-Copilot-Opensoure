import { installContextMenuBlocker, installTranscriptSelectionBoundary } from './domGuards';
import { preloadRouterAssets } from './prefetch';
import { syncSystemTheme } from './shellState';
import { subscribeSystemTheme } from './theme';

const RELOAD_DOCUMENT_KEY = '__COPILOT_RELOAD_DOCUMENT__';
const INSTANCE_LABEL_MAX_LENGTH = 40;

type ReloadAwareWindow = Window & { [RELOAD_DOCUMENT_KEY]?: string };

export function getDocumentInstanceId(): string {
  const target = window as ReloadAwareWindow;
  if (target[RELOAD_DOCUMENT_KEY]) return target[RELOAD_DOCUMENT_KEY];
  const id = crypto.randomUUID();
  Object.defineProperty(window, RELOAD_DOCUMENT_KEY, { value: id, writable: false, configurable: false });
  return id;
}

export function describeStartupError(error: unknown): string {
  if (error instanceof Error) {
    const summary = `${error.name}: ${error.message}`;
    if (!error.stack) return summary;
    return error.stack.includes(summary) ? error.stack : `${summary}\n${error.stack}`;
  }
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}

export function reportStartupFailure(error: unknown): void {
  console.error('[startup] Failed to initialize the application', error);
  window.dispatchEvent(
    new CustomEvent('copilot:startup-error', { detail: describeStartupError(error) }),
  );
}

export function markFrontendReady(): void {
  window.dispatchEvent(
    new CustomEvent('copilot:frontend-ready', { detail: { documentId: getDocumentInstanceId() } }),
  );
}

export function normalizeInstanceLabel(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = Array.from(raw, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return code < 32 || code === 127 ? ' ' : char;
  })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? cleaned.slice(0, INSTANCE_LABEL_MAX_LENGTH) : null;
}

export function getDevInstanceBadgeLabel(raw?: string | null): string {
  return normalizeInstanceLabel(raw) ?? 'dev';
}

export function getDevInstanceWindowTitle(raw?: string | null): string {
  return normalizeInstanceLabel(raw) ?? 'GitHub Copilot';
}

function labelHue(label: string): number {
  let hash = 0;
  for (let index = 0; index < label.length; index += 1) {
    hash = (hash * 31 + label.charCodeAt(index)) | 0;
  }
  return ((hash % 360) + 360) % 360;
}

export function getDevInstanceBadgeColors(label: string): { background: string; color: string } {
  if (label === 'dev') return { background: 'rgb(0 0 0 / 0.82)', color: '#ffffff' };
  const hue = labelHue(label);
  return {
    background: `hsl(${hue} 60% 50% / 0.18)`,
    color: `hsl(${hue} 55% 38%)`,
  };
}

export function installAppShellGuards(): () => void {
  const stopContextMenu = installContextMenuBlocker();
  const stopSelectionBoundary = installTranscriptSelectionBoundary();
  const stopSystemTheme = subscribeSystemTheme(() => syncSystemTheme());
  preloadRouterAssets();
  return () => {
    stopContextMenu();
    stopSelectionBoundary();
    stopSystemTheme();
  };
}
