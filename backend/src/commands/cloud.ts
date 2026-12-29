import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  CloudClientError,
  buildAuthUrl,
  clearCloudSession,
  createSingleInstanceDeepLinkHandler,
  exchangeTicket,
  fetchMe,
  getCloudStatus,
  openSystemBrowser,
  readCloudSession,
  resolveDbCloudBaseUrl,
  saveCloudSession,
  type CloudDeepLinkRejectReason,
  type CloudFetch,
  type OpenBrowserResult,
  type SingleInstanceDeepLinkHandler,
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
  argv?: readonly string[];
  onDeepLinkHandler?: (handler: SingleInstanceDeepLinkHandler) => void;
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
    const state = randomUUID();
    const authUrl = buildAuthUrl(baseUrl, state);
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
    const rawState = typeof params.state === 'string' ? params.state.trim() : '';
    if (pendingAuth) {
      if (rawState !== pendingAuth.state) {
        const message = 'The cloud sign-in state did not match the pending request. Start sign-in again.';
        broadcast({ type: CLOUD_EVENTS.authFailed, error: message, error_code: CLOUD_ERROR_CODES.stateMismatch });
        throw commandError(message, CLOUD_ERROR_CODES.stateMismatch);
      }
      pendingAuth = null;
    }
    const baseUrl = resolveDbCloudBaseUrl(db);
    try {
      const exchanged = await exchangeTicket(ticket, { baseUrl, fetchImpl });
      let user: CloudUser | null = exchanged.user ?? null;
      try {
        user = await fetchMe(exchanged.token, { baseUrl: exchanged.baseUrl || baseUrl, fetchImpl });
      } catch (caught) {
        if (!user) throw caught;
      }
      if (!user) throw new CloudClientError('Cloud sign-in did not return a user.', CLOUD_ERROR_CODES.invalidResponse);
      saveCloudSession(db, {
        token: exchanged.token,
        account: user,
        expiresAt: exchanged.expiresAt,
        baseUrl: exchanged.baseUrl || baseUrl,
        updatedAt: new Date(now()).toISOString(),
      });
      broadcast({ type: CLOUD_EVENTS.authSucceeded, authenticated: true, account: user, user });
      return { authenticated: true, account: user, user };
    } catch (caught) {
      const code = errorCode(caught);
      const message = errorMessage(caught);
      broadcast({ type: CLOUD_EVENTS.authFailed, error: message, error_code: code });
      throw commandError(message, code);
    }
  };

  const rejectDeepLink = (reason: CloudDeepLinkRejectReason, _raw: string) => {
    if (reason === 'invalid_url') return;
    const error =
      reason === 'state_mismatch'
        ? 'The cloud sign-in link state did not match the pending request.'
        : 'The cloud sign-in link did not include a ticket.';
    const code = reason === 'state_mismatch' ? CLOUD_ERROR_CODES.stateMismatch : CLOUD_ERROR_CODES.ticketInvalid;
    broadcast({ type: CLOUD_EVENTS.authFailed, error, error_code: code });
  };

  const deepLinkHandler = createSingleInstanceDeepLinkHandler({
    argv: [...(deps.argv ?? process.argv)],
    getPendingState: () => pendingAuth?.state ?? null,
    callback: async (payload) => {
      await handleAuthComplete({ ticket: payload.ticket, state: payload.state ?? undefined });
    },
    onRejected: rejectDeepLink,
  });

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

  deps.onDeepLinkHandler?.(deepLinkHandler);
  deepLinkHandler.handleInitialArgv();
}
