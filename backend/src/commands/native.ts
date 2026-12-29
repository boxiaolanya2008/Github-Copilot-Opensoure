import { RpcError } from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';

export const NATIVE_APP_NAME = 'GitHub Copilot';
export const NATIVE_APP_VERSION = '1.8.0';

const MAX_WINDOW_TITLE_LENGTH = 200;
const MAX_CLIPBOARD_TEXT_LENGTH = 2_000_000;
const UPDATE_CHANNELS = ['stable', 'beta', 'nightly'] as const;

type UpdateChannel = (typeof UPDATE_CHANNELS)[number];

export interface WindowTitleRecord {
  title: string;
  clientId: string;
  updatedAt: string;
}

export interface AppVersionInfo {
  name: string;
  version: string;
  platform: NodeJS.Platform;
  arch: string;
  runtime: 'node';
  currentVersion: string;
  latestVersion: string;
}

export interface MockUpdateCheckResult {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  channel: UpdateChannel;
  checkedAt: string;
}

export interface PersistedClipboardResult {
  saved: boolean;
  length: number;
  hasHtml: boolean;
  savedAt: string;
}

function sanitizeWindowTitle(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, MAX_WINDOW_TITLE_LENGTH);
}

function isUpdateChannel(value: unknown): value is UpdateChannel {
  return typeof value === 'string' && (UPDATE_CHANNELS as readonly string[]).includes(value);
}

function registerAppVersionCommand(registry: CommandRegistry): void {
  registry.register<Record<string, never>, AppVersionInfo>('app.getVersion', () => ({
    name: NATIVE_APP_NAME,
    version: NATIVE_APP_VERSION,
    platform: process.platform,
    arch: process.arch,
    runtime: 'node',
    currentVersion: NATIVE_APP_VERSION,
    latestVersion: NATIVE_APP_VERSION,
  }));
}

function registerWindowTitleCommand(
  registry: CommandRegistry,
  titlesByClient: Map<string, WindowTitleRecord>,
): void {
  registry.register<{ title?: unknown }, WindowTitleRecord>('window.setTitle', (params, ctx) => {
    const rawTitle = typeof params?.title === 'string' ? params.title : '';
    const title = sanitizeWindowTitle(rawTitle);
    if (!title) throw new RpcError('BAD_REQUEST', 'window.setTitle requires a non-empty title');
    const record: WindowTitleRecord = {
      title,
      clientId: ctx.clientId,
      updatedAt: new Date().toISOString(),
    };
    titlesByClient.set(ctx.clientId, record);
    ctx.broadcast('window.titleChanged', { title: record.title, clientId: record.clientId });
    return record;
  });
}

function registerUpdateCheckCommand(registry: CommandRegistry): void {
  registry.register<{ channel?: unknown } | undefined, MockUpdateCheckResult>('updates.checkMock', (params) => {
    const channel: UpdateChannel = isUpdateChannel(params?.channel) ? params.channel : 'stable';
    return {
      available: false,
      currentVersion: NATIVE_APP_VERSION,
      latestVersion: NATIVE_APP_VERSION,
      channel,
      checkedAt: new Date().toISOString(),
    };
  });
}

function registerClipboardCommand(registry: CommandRegistry): void {
  registry.register<{ text?: unknown; html?: unknown }, PersistedClipboardResult>('clipboard.persist', (params) => {
    if (typeof params?.text !== 'string') {
      throw new RpcError('BAD_REQUEST', 'clipboard.persist requires a text string');
    }
    if (params.text.length > MAX_CLIPBOARD_TEXT_LENGTH) {
      throw new RpcError('BAD_REQUEST', `clipboard.persist text exceeds ${MAX_CLIPBOARD_TEXT_LENGTH} characters`);
    }
    if (params.html !== undefined && params.html !== null && typeof params.html !== 'string') {
      throw new RpcError('BAD_REQUEST', 'clipboard.persist html must be a string when provided');
    }
    const html = typeof params.html === 'string' ? params.html : null;
    return {
      saved: true,
      length: params.text.length,
      hasHtml: html !== null,
      savedAt: new Date().toISOString(),
    };
  });
}

export function registerCommands(registry: CommandRegistry, _deps: unknown): void {
  const windowTitles = new Map<string, WindowTitleRecord>();

  registerAppVersionCommand(registry);
  registerWindowTitleCommand(registry, windowTitles);
  registerUpdateCheckCommand(registry);
  registerClipboardCommand(registry);
}
