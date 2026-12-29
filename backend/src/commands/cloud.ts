import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  CloudClientError,
  buildAuthUrl,
  clearCloudSession,
  exchangeTicket,
  fetchMe,
  getCloudStatus,
  openSystemBrowser,
  readCloudSession,
  resolveDbCloudBaseUrl,
  saveCloudSession,
  type CloudFetch,
  type OpenBrowserResult,
} from '../cloud';
import {
  CLOUD_COMMANDS,
  CLOUD_ERROR_CODES,
  CLOUD_EVENTS,
  type CloudAuthCompleteResult,
  type CloudAuthStartResult,
  type CloudStatus,
  type CloudUser,
} from '../../../shared/src/domain/cloud';
import type { CommandRegistry } from '../registry';

export interface CloudCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
  port?: number;
  token?: string;
  fetchImpl?: CloudFetch;
  openBrowser?: (url: string) => Promise<OpenBrowserResult>;
  now?: () => number;
}

interface PendingCloudAuth {
  state: string;
  authUrl: string;
  createdAt: number;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function errorCode(caught: unknown): string {
  if (caught instanceof CloudClientError) return caught.code;
  const code = (caught as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code.length > 0 ? code : CLOUD_ERROR_CODES.networkError;
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : String(caught);
}

export function registerCommands(registry: CommandRegistry, deps: CloudCommandDeps): void {
  const { db, broadcast } = deps;
  const now = deps.now ?? (() => Date.now());
  const fetchImpl = deps.fetchImpl;
  const openBrowser = deps.openBrowser ?? ((url: string) => openSystemBrowser(url));
  let pendingAuth: PendingCloudAuth | null = null;

  const registerIfAbsent = (type: string, handler: (params: Record<string, unknown>) => unknown | Promise<unknown>) => {
    if (registry.has(type)) return;
    registry.register(type, (params) => handler(params));
  };

  const handleAuthStart = async (): Promise<CloudAuthStartResult> => {
    const baseUrl = resolveDbCloudBaseUrl(db);
    const authUrl = buildAuthUrl({ baseUrl });
    const state = randomUUID();
    pendingAuth = { state, authUrl, createdAt: now() };
    let opened = false;
    try {
      const result = await openBrowser(authUrl);
      opened = result.opened === true;
    } catch {
      opened = false;
    }
    return { authUrl, state, opened };
  };

  const handleAuthComplete = async (params: Record<string, unknown>): Promise<CloudAuthCompleteResult> => {
    const ticket = typeof params.ticket === 'string' ? params.ticket.trim() : '';
    if (!ticket) {
      const message = 'A cloud login ticket is required.';
      broadcast({ type: CLOUD_EVENTS.authFailed, error: message, error_code: CLOUD_ERROR_CODES.ticketInvalid });
      throw commandError(message, CLOUD_ERROR_CODES.ticketInvalid);
    }
    const baseUrl = resolveDbCloudBaseUrl(db);
    try {
      const exchanged = await exchangeTicket(ticket, { baseUrl, fetchImpl });
      const user: CloudUser = await fetchMe(exchanged.token, { baseUrl: exchanged.baseUrl || baseUrl, fetchImpl });
      saveCloudSession(db, {
        token: exchanged.token,
        account: user,
        expiresAt: exchanged.expiresAt,
        baseUrl: exchanged.baseUrl || baseUrl,
        updatedAt: new Date(now()).toISOString(),
      });
      pendingAuth = null;
      broadcast({ type: CLOUD_EVENTS.authSucceeded, authenticated: true, account: user, user });
      return { authenticated: true, account: user, user };
    } catch (caught) {
      const code = errorCode(caught);
      const message = errorMessage(caught);
      broadcast({ type: CLOUD_EVENTS.authFailed, error: message, error_code: code });
      throw commandError(message, code);
    }
  };

  const handleStatus = (): CloudStatus => getCloudStatus(db, { now: now() });

  const handleMe = async (): Promise<{ authenticated: true; user: CloudUser; account: CloudUser }> => {
    const session = readCloudSession(db, { now: now() });
    if (!session) throw commandError('Not signed in to the cloud.', CLOUD_ERROR_CODES.notAuthenticated);
    const baseUrl = session.baseUrl || resolveDbCloudBaseUrl(db);
    try {
      const user = await fetchMe(session.token, { baseUrl, fetchImpl });
      saveCloudSession(db, {
        token: session.token,
        account: user,
        expiresAt: session.expiresAt,
        baseUrl: session.baseUrl || baseUrl,
        updatedAt: new Date(now()).toISOString(),
      });
      return { authenticated: true, user, account: user };
    } catch (caught) {
      const code = errorCode(caught);
      if (code === CLOUD_ERROR_CODES.unauthorized || code === CLOUD_ERROR_CODES.notAuthenticated) {
        clearCloudSession(db);
        broadcast({ type: CLOUD_EVENTS.sessionExpired, error: errorMessage(caught), error_code: code });
        broadcast({ type: CLOUD_EVENTS.statusChanged, ...getCloudStatus(db, { now: now() }) });
      }
      throw commandError(errorMessage(caught), code);
    }
  };

  const handleLogout = () => {
    pendingAuth = null;
    clearCloudSession(db);
    const status = getCloudStatus(db, { now: now() });
    broadcast({ type: CLOUD_EVENTS.statusChanged, ...status });
    return { ok: true, authenticated: false };
  };

  const handleAuthCancel = () => {
    const cancelled = pendingAuth !== null;
    pendingAuth = null;
    if (cancelled) broadcast({ type: CLOUD_EVENTS.authCancelled });
    return { ok: true, cancelled };
  };

  registerIfAbsent(CLOUD_COMMANDS.authStart, handleAuthStart);
  registerIfAbsent(CLOUD_COMMANDS.authComplete, handleAuthComplete);
  registerIfAbsent(CLOUD_COMMANDS.authCancel, handleAuthCancel);
  registerIfAbsent(CLOUD_COMMANDS.status, handleStatus);
  registerIfAbsent(CLOUD_COMMANDS.me, handleMe);
  registerIfAbsent(CLOUD_COMMANDS.logout, handleLogout);
}
