import { CLOUD_AUTH_DEEP_LINK_ORIGIN, CLOUD_AUTH_SCHEME } from '../../../shared/src/domain/cloud';

export type CloudDeepLinkRejectReason = 'invalid_url' | 'missing_ticket' | 'state_mismatch';

export interface CloudDeepLinkPayload {
  ticket: string | null;
  state: string | null;
  raw: string;
}

export interface CloudDeepLinkAcceptedPayload {
  ticket: string;
  state: string | null;
  raw: string;
}

export interface SingleInstanceDeepLinkOptions {
  argv?: string[];
  platform?: NodeJS.Platform;
  pendingState?: string | null;
  getPendingState?: () => string | null | undefined;
  callback: (payload: CloudDeepLinkAcceptedPayload) => void | Promise<void>;
  onRejected?: (reason: CloudDeepLinkRejectReason, raw: string) => void;
}

export interface SingleInstanceDeepLinkHandler {
  handleUrl(url: string): boolean;
  handleArgv(argv: string[]): boolean;
  handleInitialArgv(): boolean;
  onSecondInstance(argv: string[]): boolean;
  onOpenUrl(url: string): boolean;
}

function expectedCallbackPath(): string {
  const origin = CLOUD_AUTH_DEEP_LINK_ORIGIN || `${CLOUD_AUTH_SCHEME}://auth/callback`;
  return origin
    .replace(/^[a-z][a-z0-9+.-]*:\/\/+/, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export function parseCloudDeepLink(rawUrl: string): CloudDeepLinkPayload | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim().replace(/^["']|["']$/g, '');
  const scheme = (CLOUD_AUTH_SCHEME || 'myapp').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^${scheme}:\\/\\/+([^?#]*)(\\?[^#]*)?`, 'i').exec(trimmed);
  if (!match) return null;
  const path = match[1].replace(/\/+$/, '').toLowerCase();
  if (path !== expectedCallbackPath()) return null;
  const params = new URLSearchParams(match[2] ? match[2].slice(1) : '');
  const ticket = params.get('ticket')?.trim() || null;
  const state = params.get('state')?.trim() || null;
  return { ticket, state, raw: trimmed };
}

export function extractDeepLinkFromArgv(argv: readonly string[]): string | null {
  if (!Array.isArray(argv)) return null;
  const scheme = `${CLOUD_AUTH_SCHEME || 'myapp'}://`;
  for (const entry of argv) {
    if (typeof entry !== 'string') continue;
    const candidate = entry.trim().replace(/^["']|["']$/g, '');
    if (candidate.toLowerCase().startsWith(`${scheme.toLowerCase()}`) && parseCloudDeepLink(candidate)) return candidate;
  }
  return null;
}

export function createSingleInstanceDeepLinkHandler(options: SingleInstanceDeepLinkOptions): SingleInstanceDeepLinkHandler {
  const reject = (reason: CloudDeepLinkRejectReason, raw: string): false => {
    options.onRejected?.(reason, raw);
    return false;
  };

  const handleUrl = (url: string): boolean => {
    const payload = parseCloudDeepLink(url);
    if (!payload) return reject('invalid_url', typeof url === 'string' ? url : String(url));
    if (!payload.ticket) return reject('missing_ticket', payload.raw);
    const pendingState = options.getPendingState ? options.getPendingState() : options.pendingState;
    if (!pendingState || payload.state !== pendingState) return reject('state_mismatch', payload.raw);
    const result = options.callback({ ticket: payload.ticket, state: payload.state, raw: payload.raw });
    if (result && typeof (result as Promise<void>).catch === 'function') {
      (result as Promise<void>).catch(() => undefined);
    }
    return true;
  };

  const handleArgv = (argv: string[]): boolean => {
    const deepLink = extractDeepLinkFromArgv(argv);
    if (!deepLink) return false;
    return handleUrl(deepLink);
  };

  return {
    handleUrl,
    handleArgv,
    handleInitialArgv: () => handleArgv(options.argv ?? []),
    onSecondInstance: handleArgv,
    onOpenUrl: handleUrl,
  };
}
