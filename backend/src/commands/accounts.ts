import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { DatabaseSync } from 'node:sqlite';
import { readKv, writeKv } from '../db';
import type { CommandRegistry } from '../registry';
import {
  GithubAuthError,
  clearStoredAccounts,
  findStoredAccount,
  getActiveStoredAccount,
  githubApiRequest,
  loadStoredAccounts,
  normalizeGithubHost,
  pollDeviceAccessToken,
  publicAccounts,
  removeStoredAccount,
  setDefaultStoredAccount,
  startDeviceAuthorization,
  toPublicAccount,
  updateStoredAccountProfile,
  upsertAccountFromIdentity,
  verifyGithubToken,
  type StoredAccount,
} from '../github/auth';
import {
  ACCOUNT_COMMANDS,
  ACCOUNT_EVENTS,
  STORAGE_LOCATION_DEFAULT_PATH,
  type Account,
  type AccountsListPayload,
  type AzureCliAccount,
  type DeviceLoginStatus,
  type PollLoginPayload,
  type RefreshAccountAuthPayload,
  type SignInPayload,
  type StartLoginPayload,
  type StorageLocationPayload,
} from '../../../shared/src/domain/accounts';

const STORAGE_LOCATION_KEY = 'storage_location';
const FLOW_RETENTION_MS = 10 * 60 * 1000;
const execFileAsync = promisify(execFile);

interface AccountDependencies {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

interface PendingDeviceFlow {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  host: string;
  createdAt: number;
  expiresAt: number;
  intervalMs: number;
  status: DeviceLoginStatus;
  message?: string;
  account?: Account;
  lastPollAt: number;
  polling: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function storageLocation(db: DatabaseSync): StorageLocationPayload {
  const stored = readKv<StorageLocationPayload | null>(db, STORAGE_LOCATION_KEY, null);
  if (stored && typeof stored.path === 'string') return stored;
  return { path: STORAGE_LOCATION_DEFAULT_PATH, worktree_path_template: null };
}

export function registerCommands(registry: CommandRegistry, deps: AccountDependencies): void {
  const { db, broadcast } = deps;
  const deviceFlows = new Map<string, PendingDeviceFlow>();

  const registerIfAbsent = (type: string, handler: (params: Record<string, unknown>) => unknown | Promise<unknown>) => {
    if (registry.has(type)) return;
    registry.register(type, (params) => handler(params));
  };

  const listPayload = (): AccountsListPayload => ({ accounts: publicAccounts(db), gist_sharing_unavailable_reason: null });

  const broadcastAccounts = (): AccountsListPayload => {
    const payload = listPayload();
    broadcast({ type: ACCOUNT_EVENTS.accountsChanged, ...payload });
    return payload;
  };

  const broadcastLoginFailed = (message: string) => {
    broadcast({ type: ACCOUNT_EVENTS.loginFailed, kind: 'github', message });
  };

  const stopFlowTimer = (flow: PendingDeviceFlow) => {
    if (flow.timer) {
      clearTimeout(flow.timer);
      flow.timer = null;
    }
  };

  const pruneFlows = () => {
    const cutoff = Date.now() - FLOW_RETENTION_MS;
    for (const [deviceCode, flow] of deviceFlows) {
      if (flow.createdAt < cutoff) {
        stopFlowTimer(flow);
        deviceFlows.delete(deviceCode);
      }
    }
  };

  const expireFlow = (flow: PendingDeviceFlow, message?: string) => {
    stopFlowTimer(flow);
    if (flow.status !== 'pending') return;
    flow.status = 'expired';
    flow.message = message ?? 'The device code expired. Start sign-in again to get a new code.';
    broadcastLoginFailed(flow.message);
  };

  const failFlow = (flow: PendingDeviceFlow, message: string) => {
    stopFlowTimer(flow);
    if (flow.status !== 'pending') return;
    flow.status = 'error';
    flow.message = message;
    broadcastLoginFailed(message);
  };

  const scheduleFlow = (flow: PendingDeviceFlow, delayMs: number) => {
    stopFlowTimer(flow);
    flow.timer = setTimeout(() => {
      flow.timer = null;
      void runTimerPoll(flow);
    }, Math.max(200, delayMs));
    flow.timer.unref?.();
  };

  const pollFlow = async (flow: PendingDeviceFlow, force: boolean): Promise<void> => {
    if (flow.status !== 'pending' || flow.polling) return;
    const now = Date.now();
    if (now >= flow.expiresAt) {
      expireFlow(flow);
      return;
    }
    if (!force && now - flow.lastPollAt < flow.intervalMs * 0.8) return;
    flow.polling = true;
    flow.lastPollAt = now;
    try {
      const result = await pollDeviceAccessToken(db, flow.host, flow.deviceCode);
      if (flow.status !== 'pending') return;
      if (result.status === 'pending') {
        if (result.interval) flow.intervalMs = result.interval * 1000;
        return;
      }
      if (result.status === 'expired') {
        expireFlow(flow, result.message);
        return;
      }
      if (result.status === 'error') {
        failFlow(flow, result.message);
        return;
      }
      const identity = await verifyGithubToken(flow.host, result.token);
      const record = upsertAccountFromIdentity(db, flow.host, result.token, identity);
      const account = toPublicAccount(record);
      stopFlowTimer(flow);
      flow.status = 'authorized';
      flow.account = account;
      flow.message = undefined;
      broadcast({ type: ACCOUNT_EVENTS.loginSucceeded, account_id: account.id, kind: 'github', account });
      broadcastAccounts();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      if (!(caught instanceof GithubAuthError && caught.code === 'github_network_error')) {
        failFlow(flow, message);
      }
    } finally {
      flow.polling = false;
    }
  };

  async function runTimerPoll(flow: PendingDeviceFlow): Promise<void> {
    if (flow.status !== 'pending') return;
    await pollFlow(flow, true);
    if (flow.status === 'pending' && !flow.timer) scheduleFlow(flow, flow.intervalMs);
  }

  const cancelFlows = (filter?: (flow: PendingDeviceFlow) => boolean): boolean => {
    let cancelled = false;
    for (const [deviceCode, flow] of deviceFlows) {
      if (filter && !filter(flow)) continue;
      stopFlowTimer(flow);
      deviceFlows.delete(deviceCode);
      cancelled = true;
    }
    return cancelled;
  };

  const handleListAccounts = (): AccountsListPayload => listPayload();

  const handleSignIn = async (rawHost: unknown, rawToken: unknown): Promise<SignInPayload> => {
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!token) throw commandError('A GitHub personal access token is required.', 'invalid_token');
    const host = normalizeGithubHost(rawHost);
    let record: StoredAccount;
    try {
      const identity = await verifyGithubToken(host, token);
      record = upsertAccountFromIdentity(db, host, token, identity);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      broadcastLoginFailed(message);
      throw caught instanceof Error ? caught : new Error(message);
    }
    const account = toPublicAccount(record);
    broadcast({ type: ACCOUNT_EVENTS.loginSucceeded, account_id: account.id, kind: 'github', account });
    const payload = broadcastAccounts();
    return { account, ...payload };
  };

  const handleStartLogin = async (params: Record<string, unknown>): Promise<StartLoginPayload> => {
    pruneFlows();
    const rawHost = params.host;
    const kind = typeof params.kind === 'string' ? params.kind : 'github';
    if (kind === 'github_enterprise_server' && (typeof rawHost !== 'string' || rawHost.trim().length === 0)) {
      throw commandError('A GitHub Enterprise Server address is required.', 'invalid_host');
    }
    const host = normalizeGithubHost(rawHost);
    cancelFlows((flow) => flow.host === host && flow.status === 'pending');
    const grant = await startDeviceAuthorization(db, host);
    const now = Date.now();
    const flow: PendingDeviceFlow = {
      deviceCode: grant.deviceCode,
      userCode: grant.userCode,
      verificationUri: grant.verificationUri,
      host,
      createdAt: now,
      expiresAt: now + grant.expiresIn * 1000,
      intervalMs: grant.interval * 1000,
      status: 'pending',
      lastPollAt: 0,
      polling: false,
      timer: null,
    };
    deviceFlows.set(flow.deviceCode, flow);
    broadcast({
      type: ACCOUNT_EVENTS.loginProgress,
      kind: 'github',
      user_code: grant.userCode,
      verification_uri: grant.verificationUri,
      device_code: grant.deviceCode,
      expires_in: grant.expiresIn,
      interval: grant.interval,
    });
    scheduleFlow(flow, flow.intervalMs);
    return {
      started: true,
      deviceCode: grant.deviceCode,
      userCode: grant.userCode,
      verificationUri: grant.verificationUri,
      expiresIn: grant.expiresIn,
      interval: grant.interval,
      host,
    };
  };

  const handlePollLogin = async (params: Record<string, unknown>): Promise<PollLoginPayload> => {
    const deviceCode = typeof params.device_code === 'string' ? params.device_code : typeof params.deviceCode === 'string' ? params.deviceCode : '';
    const rawHost = params.host;
    const host = typeof rawHost === 'string' && rawHost.trim().length > 0 ? normalizeGithubHost(rawHost) : undefined;
    let flow: PendingDeviceFlow | undefined;
    if (deviceCode) {
      flow = deviceFlows.get(deviceCode);
    } else {
      const candidates = [...deviceFlows.values()].filter((entry) => (host ? entry.host === host : true)).sort((a, b) => b.createdAt - a.createdAt);
      flow = candidates.find((entry) => entry.status === 'pending') ?? candidates[0];
    }
    if (!flow) {
      return { status: 'error', message: 'No GitHub sign-in is in progress. Start sign-in again.' };
    }
    if (flow.status === 'pending') {
      await pollFlow(flow, flow.timer === null);
    }
    return { status: flow.status, account: flow.account, message: flow.message };
  };

  const handleRefreshAuth = async (params: Record<string, unknown>): Promise<RefreshAccountAuthPayload> => {
    const accountId = typeof params.account_id === 'string' ? params.account_id : typeof params.accountId === 'string' ? params.accountId : '';
    const requestId = typeof params.request_id === 'string' ? params.request_id : undefined;
    const account = findStoredAccount(db, accountId);
    if (!account) {
      const message = 'Account not found.';
      broadcastLoginFailed(message);
      return { started: false, message };
    }
    try {
      const identity = await verifyGithubToken(account.host, account.token);
      const updated = updateStoredAccountProfile(db, account, identity);
      const publicAccount = toPublicAccount(updated);
      broadcast({ type: ACCOUNT_EVENTS.authRefreshed, account_id: account.id, request_id: requestId });
      broadcast({ type: ACCOUNT_EVENTS.loginSucceeded, account_id: account.id, kind: 'github', account: publicAccount });
      broadcastAccounts();
      return { started: true, account: publicAccount };
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      broadcastLoginFailed(message);
      return { started: false, message };
    }
  };

  const handleRemoveAccount = (accountId: string) => {
    const result = removeStoredAccount(db, accountId);
    if (!result.found) {
      broadcast({ type: ACCOUNT_EVENTS.removalFailed, account_id: accountId, message: 'Account not found.' });
      throw commandError(`Account not found: ${accountId}`, 'not_found');
    }
    const payload = broadcastAccounts();
    return { removed: true, ...payload };
  };

  const handleSetDefault = (accountId: string): AccountsListPayload => {
    setDefaultStoredAccount(db, accountId);
    return broadcastAccounts();
  };

  const handleLogout = () => {
    cancelFlows();
    clearStoredAccounts(db);
    broadcast({ type: ACCOUNT_EVENTS.logoutSuccess });
    broadcast({ type: ACCOUNT_EVENTS.accountsChanged, accounts: [], gist_sharing_unavailable_reason: null });
    return { ok: true };
  };

  registerIfAbsent(ACCOUNT_COMMANDS.listAccounts, handleListAccounts);
  registerIfAbsent(ACCOUNT_COMMANDS.listAccountsAlias, handleListAccounts);

  registerIfAbsent(ACCOUNT_COMMANDS.signIn, (params) => handleSignIn(params.host, params.token));

  registerIfAbsent(ACCOUNT_COMMANDS.startLogin, (params) => handleStartLogin(params));
  registerIfAbsent(ACCOUNT_COMMANDS.addAccountAlias, (params) =>
    typeof params.token === 'string' && params.token.trim().length > 0 ? handleSignIn(params.host, params.token) : handleStartLogin(params),
  );
  registerIfAbsent(ACCOUNT_COMMANDS.signInAlias, (params) =>
    typeof params.token === 'string' && params.token.trim().length > 0 ? handleSignIn(params.host, params.token) : handleStartLogin(params),
  );

  registerIfAbsent(ACCOUNT_COMMANDS.pollLogin, (params) => handlePollLogin(params));

  registerIfAbsent(ACCOUNT_COMMANDS.refreshAccountAuth, (params) => handleRefreshAuth(params));

  registerIfAbsent(ACCOUNT_COMMANDS.cancelGithubAuth, (params) => {
    const requestId = typeof params.request_id === 'string' ? params.request_id : typeof params.device_code === 'string' ? params.device_code : undefined;
    const cancelled = cancelFlows(requestId ? (flow) => flow.deviceCode === requestId : undefined);
    return { cancelled };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.removeAccount, (params) => handleRemoveAccount(String(params.account_id ?? params.accountId ?? '')));
  registerIfAbsent(ACCOUNT_COMMANDS.removeAccountAlias, (params) => handleRemoveAccount(String(params.account_id ?? params.id ?? params.accountId ?? '')));

  registerIfAbsent(ACCOUNT_COMMANDS.setDefaultGithubAccount, (params) => handleSetDefault(String(params.account_id ?? params.accountId ?? '')));
  registerIfAbsent(ACCOUNT_COMMANDS.switchAccountAlias, (params) => handleSetDefault(String(params.account_id ?? params.id ?? params.accountId ?? '')));

  registerIfAbsent(ACCOUNT_COMMANDS.logoutGithub, handleLogout);

  registerIfAbsent(ACCOUNT_COMMANDS.getAccountAuthStatuses, () => ({
    statuses: loadStoredAccounts(db).map((account) => ({
      accountId: account.id,
      status: account.token.trim().length > 0 ? ('ok' as const) : ('missing_token' as const),
      message: undefined,
    })),
  }));

  registerIfAbsent(ACCOUNT_COMMANDS.getAccountQuota, (params) => {
    const accountId = typeof params.account_id === 'string' ? params.account_id : getActiveStoredAccount(db)?.id ?? null;
    return {
      account_id: accountId,
      has_quota: null,
      can_upgrade_plan: null,
      overage_count: null,
      overage_entitlement: null,
      reset_date: null,
      usage: null,
    };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.listAccountOrgs, async (params) => {
    const accountId = typeof params.account_id === 'string' ? params.account_id : undefined;
    const account = accountId ? findStoredAccount(db, accountId) : getActiveStoredAccount(db);
    if (!account) return { orgs: [] };
    const data = await githubApiRequest(account.host, account.token, '/user/orgs?per_page=100');
    const orgs = (Array.isArray(data) ? data : [])
      .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
      .map((entry) => ({
        login: typeof entry.login === 'string' ? entry.login : '',
        name: typeof entry.login === 'string' ? entry.login : '',
        avatarUrl: typeof entry.avatar_url === 'string' ? entry.avatar_url : '',
      }))
      .filter((org) => org.login.length > 0);
    return { orgs };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.resolveAzureCliAccount, async (params) => {
    const baseUrl = String(params.base_url ?? '').trim();
    if (baseUrl.length > 0) {
      try {
        new URL(baseUrl.includes('://') ? baseUrl : `https://${baseUrl}`);
      } catch {
        throw commandError('Enter a valid Azure endpoint URL.', 'invalid_url');
      }
    }
    let stdout = '';
    try {
      const result = await execFileAsync('az', ['account', 'show', '--output', 'json'], { timeout: 15000, windowsHide: true });
      stdout = typeof result.stdout === 'string' ? result.stdout : String(result.stdout ?? '');
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : String(caught);
      throw commandError(`Azure CLI is not available or not signed in. Run "az login" and try again. (${detail})`, 'azure_cli_unavailable');
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(stdout) as Record<string, unknown>;
    } catch {
      throw commandError('Azure CLI returned unreadable account data.', 'azure_cli_invalid');
    }
    const user = typeof parsed.user === 'object' && parsed.user !== null ? (parsed.user as Record<string, unknown>) : {};
    const userName = typeof user.name === 'string' ? user.name : '';
    const tenantId = typeof parsed.tenantId === 'string' ? parsed.tenantId : '';
    if (!userName || !tenantId) {
      throw commandError('Azure CLI is not signed in. Run "az login" and try again.', 'azure_cli_unavailable');
    }
    const account: AzureCliAccount = { userName, tenantId };
    return account;
  });

  registerIfAbsent(ACCOUNT_COMMANDS.cancelResolveAzureCliAccount, () => ({ cancelled: true }));

  registerIfAbsent(ACCOUNT_COMMANDS.getStorageLocation, () => {
    const location = storageLocation(db);
    broadcast({ type: ACCOUNT_EVENTS.storageLocation, ...location });
    return location;
  });

  registerIfAbsent(ACCOUNT_COMMANDS.updateStorageLocation, (params) => {
    const path = typeof params.path === 'string' && params.path.trim().length > 0 ? params.path.trim() : STORAGE_LOCATION_DEFAULT_PATH;
    const location: StorageLocationPayload = { ...storageLocation(db), path };
    writeKv(db, STORAGE_LOCATION_KEY, location);
    broadcast({ type: ACCOUNT_EVENTS.storageLocation, ...location });
    return location;
  });
}
