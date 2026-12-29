import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { readKv, writeKv } from '../db';
import type { CommandRegistry } from '../registry';
import {
  ACCOUNT_COMMANDS,
  ACCOUNT_EVENTS,
  DEFAULT_ACCOUNT_LOGIN_URL,
  STORAGE_LOCATION_DEFAULT_PATH,
  accountAvatarUrl,
  defaultLoginForKind,
  isAccountKind,
  type Account,
  type AccountKind,
  type AccountsListPayload,
  type AzureCliAccount,
  type LoginFailedEvent,
  type LoginProgressEvent,
  type LoginSucceededEvent,
  type StorageLocationPayload,
} from '../../../shared/src/domain/accounts';

const ACCOUNTS_KEY = 'accounts';
const STORAGE_LOCATION_KEY = 'storage_location';
const DEVICE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
const LOGIN_COMPLETION_MS = 1200;

interface AccountDependencies {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function makeDeviceCode(): string {
  let code = '';
  for (let index = 0; index < 8; index += 1) {
    code += DEVICE_CODE_ALPHABET[Math.floor(Math.random() * DEVICE_CODE_ALPHABET.length)];
    if (index === 3) code += '-';
  }
  return code;
}

function verificationUriFor(kind: AccountKind, host: string): string {
  if (kind === 'github') {
    return host === 'github.com' ? DEFAULT_ACCOUNT_LOGIN_URL : `https://${host}/login/device`;
  }
  if (kind === 'microsoft') return 'https://microsoft.com/devicelogin';
  if (kind === 'google') return 'https://accounts.google.com/o/oauth2/auth';
  return 'https://github.com/login/device';
}

function defaultHostFor(kind: AccountKind): string {
  return defaultLoginForKind(kind).host;
}

function seedAccount(): Account {
  return {
    id: 'acct_github_octocat',
    kind: 'github',
    login: 'octocat',
    name: 'The Octocat',
    host: 'github.com',
    avatarUrl: accountAvatarUrl('octocat', 'github.com', 64),
    isDefault: true,
    createdAt: new Date().toISOString(),
    copilotAccess: true,
    copilotCapable: true,
    isCurrentAppToken: true,
  };
}

function loadAccounts(db: DatabaseSync): Account[] {
  const stored = readKv<Account[] | null>(db, ACCOUNTS_KEY, null);
  if (stored === null) {
    const seeded = [seedAccount()];
    writeKv(db, ACCOUNTS_KEY, seeded);
    return seeded;
  }
  return stored;
}

function saveAccounts(db: DatabaseSync, accounts: Account[]): void {
  writeKv(db, ACCOUNTS_KEY, accounts);
}

function normalizeDefault(accounts: Account[]): Account[] {
  if (accounts.length === 0) return accounts;
  const defaultIndex = accounts.findIndex((account) => account.isDefault);
  if (defaultIndex >= 0) {
    return accounts.map((account, index) => (account.isDefault && index !== defaultIndex ? { ...account, isDefault: false } : account));
  }
  return accounts.map((account, index) => (index === 0 ? { ...account, isDefault: true } : account));
}

function listPayload(accounts: Account[]): AccountsListPayload {
  return { accounts, gist_sharing_unavailable_reason: null };
}

function uniqueLogin(accounts: Account[], kind: AccountKind, host: string, baseLogin: string): string {
  const taken = new Set(accounts.filter((account) => account.kind === kind && account.host === host).map((account) => account.login));
  if (!taken.has(baseLogin)) return baseLogin;
  let suffix = 2;
  while (taken.has(`${baseLogin}-${suffix}`)) suffix += 1;
  return `${baseLogin}-${suffix}`;
}

function storageLocation(db: DatabaseSync): StorageLocationPayload {
  const stored = readKv<StorageLocationPayload | null>(db, STORAGE_LOCATION_KEY, null);
  if (stored && typeof stored.path === 'string') return stored;
  return { path: STORAGE_LOCATION_DEFAULT_PATH, worktree_path_template: null };
}

export function registerCommands(registry: CommandRegistry, deps: AccountDependencies): void {
  const { db, broadcast } = deps;
  const pendingLoginTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const registerIfAbsent = (type: string, handler: (params: Record<string, unknown>) => unknown) => {
    if (registry.has(type)) return;
    registry.register(type, (params) => handler(params));
  };

  const handleListAccounts = (): AccountsListPayload => {
    const payload = listPayload(loadAccounts(db));
    return payload;
  };

  const handleSetDefault = (accountId: string): AccountsListPayload => {
    const accounts = loadAccounts(db);
    const target = accounts.find((account) => account.id === accountId);
    if (!target) {
      const error = new Error(`Account not found: ${accountId}`) as Error & { code?: string };
      error.code = 'not_found';
      throw error;
    }
    const next = accounts.map((account) => ({ ...account, isDefault: account.id === accountId }));
    saveAccounts(db, next);
    broadcast({ type: ACCOUNT_EVENTS.accountsChanged, ...listPayload(next) });
    return listPayload(next);
  };

  const handleRemoveAccount = (accountId: string): { removed: boolean } & AccountsListPayload => {
    const accounts = loadAccounts(db);
    if (!accounts.some((account) => account.id === accountId)) {
      broadcast({ type: ACCOUNT_EVENTS.removalFailed, account_id: accountId, message: 'Account not found.' });
      const error = new Error(`Account not found: ${accountId}`) as Error & { code?: string };
      error.code = 'not_found';
      throw error;
    }
    const next = normalizeDefault(accounts.filter((account) => account.id !== accountId));
    saveAccounts(db, next);
    broadcast({ type: ACCOUNT_EVENTS.accountsChanged, ...listPayload(next) });
    return { removed: true, ...listPayload(next) };
  };

  const startLogin = (rawKind: unknown, rawHost: unknown): { started: boolean } => {
    const kind: AccountKind = isAccountKind(rawKind) ? rawKind : 'github';
    const host = typeof rawHost === 'string' && rawHost.trim().length > 0 ? rawHost.trim() : defaultHostFor(kind);
    const internalId = randomUUID();
    const userCode = makeDeviceCode();
    const progress: LoginProgressEvent = {
      type: ACCOUNT_EVENTS.loginProgress,
      kind,
      user_code: userCode,
      verification_uri: verificationUriFor(kind, host),
      expires_in: 900,
      interval: 5,
    };
    broadcast(progress);

    const timer = setTimeout(() => {
      pendingLoginTimers.delete(internalId);
      const existing = loadAccounts(db);
      const defaults = defaultLoginForKind(kind);
      const login = uniqueLogin(existing, kind, host, defaults.login);
      const account: Account = {
        id: `acct_${kind}_${randomUUID().slice(0, 8)}`,
        kind,
        login,
        name: login === defaults.login ? defaults.name : `${defaults.name} ${login.slice(-1)}`,
        host,
        avatarUrl: accountAvatarUrl(login, host, 64),
        isDefault: existing.length === 0,
        createdAt: new Date().toISOString(),
        copilotAccess: kind === 'github' ? true : undefined,
        copilotCapable: kind === 'github' ? true : undefined,
        isCurrentAppToken: true,
      };
      const next = normalizeDefault([...existing, account]);
      saveAccounts(db, next);
      const succeeded: LoginSucceededEvent = {
        type: ACCOUNT_EVENTS.loginSucceeded,
        account_id: account.id,
        kind,
        account,
      };
      broadcast(succeeded);
      broadcast({ type: ACCOUNT_EVENTS.accountsChanged, ...listPayload(next) });
    }, LOGIN_COMPLETION_MS);
    pendingLoginTimers.set(internalId, timer);
    return { started: true };
  };

  const cancelPendingLogins = (requestId?: string): { cancelled: boolean } => {
    if (requestId) {
      const timer = pendingLoginTimers.get(requestId);
      if (timer) {
        clearTimeout(timer);
        pendingLoginTimers.delete(requestId);
        return { cancelled: true };
      }
      return { cancelled: false };
    }
    for (const timer of pendingLoginTimers.values()) clearTimeout(timer);
    pendingLoginTimers.clear();
    return { cancelled: true };
  };

  registerIfAbsent(ACCOUNT_COMMANDS.listAccounts, handleListAccounts);
  registerIfAbsent(ACCOUNT_COMMANDS.listAccountsAlias, handleListAccounts);

  registerIfAbsent(ACCOUNT_COMMANDS.startLogin, (params) => startLogin(params.kind, params.host));
  registerIfAbsent(ACCOUNT_COMMANDS.addAccountAlias, (params) => startLogin(params.kind, params.host));
  registerIfAbsent(ACCOUNT_COMMANDS.signInAlias, (params) => startLogin(params.kind, params.host));

  registerIfAbsent(ACCOUNT_COMMANDS.cancelGithubAuth, (params) => cancelPendingLogins(typeof params.request_id === 'string' ? params.request_id : undefined));

  registerIfAbsent(ACCOUNT_COMMANDS.refreshAccountAuth, (params) => {
    const accountId = typeof params.account_id === 'string' ? params.account_id : '';
    const accounts = loadAccounts(db);
    const account = accounts.find((item) => item.id === accountId);
    if (!account) {
      const failure: LoginFailedEvent = { type: ACCOUNT_EVENTS.loginFailed, kind: 'github', message: 'Account not found.' };
      broadcast(failure);
      return { started: false };
    }
    broadcast({ type: ACCOUNT_EVENTS.authRefreshed, account_id: account.id, request_id: params.request_id });
    broadcast({ type: ACCOUNT_EVENTS.loginSucceeded, account_id: account.id, kind: account.kind, account });
    return { started: true };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.removeAccount, (params) => handleRemoveAccount(String(params.account_id ?? '')));
  registerIfAbsent(ACCOUNT_COMMANDS.removeAccountAlias, (params) => handleRemoveAccount(String(params.account_id ?? params.id ?? '')));

  registerIfAbsent(ACCOUNT_COMMANDS.setDefaultGithubAccount, (params) => handleSetDefault(String(params.account_id ?? '')));
  registerIfAbsent(ACCOUNT_COMMANDS.switchAccountAlias, (params) => handleSetDefault(String(params.account_id ?? params.id ?? '')));

  registerIfAbsent(ACCOUNT_COMMANDS.logoutGithub, () => {
    for (const timer of pendingLoginTimers.values()) clearTimeout(timer);
    pendingLoginTimers.clear();
    saveAccounts(db, []);
    broadcast({ type: ACCOUNT_EVENTS.logoutSuccess });
    broadcast({ type: ACCOUNT_EVENTS.accountsChanged, ...listPayload([]) });
    return { ok: true };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.getAccountAuthStatuses, () => {
    const accounts = loadAccounts(db);
    return {
      statuses: accounts.map((account) => ({ accountId: account.id, status: 'ok' as const, message: undefined })),
    };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.getAccountQuota, (params) => {
    const accounts = loadAccounts(db);
    const accountId = typeof params.account_id === 'string' ? params.account_id : accounts.find((account) => account.isDefault)?.id ?? accounts[0]?.id ?? null;
    return {
      account_id: accountId,
      has_quota: true,
      can_upgrade_plan: true,
      overage_count: 0,
      overage_entitlement: 0,
      reset_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      usage: { used: 0, limit: 300, remaining: 300 },
    };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.listAccountOrgs, (params) => {
    const accounts = loadAccounts(db);
    const account = accounts.find((item) => item.id === params.account_id) ?? accounts.find((item) => item.isDefault) ?? accounts[0];
    if (!account) return { orgs: [] };
    return { orgs: [{ login: account.login, name: `${account.name} Organization`, avatarUrl: account.avatarUrl }] };
  });

  registerIfAbsent(ACCOUNT_COMMANDS.resolveAzureCliAccount, (params) => {
    const baseUrl = String(params.base_url ?? '');
    let host = 'azure.example.com';
    try {
      const parsed = new URL(baseUrl.includes('://') ? baseUrl : `https://${baseUrl}`);
      host = parsed.hostname;
    } catch {
      throw new Error('Enter a valid Azure endpoint URL.');
    }
    const account: AzureCliAccount = {
      userName: `azure-cli-user@${host}`,
      tenantId: '00000000-0000-0000-0000-000000000000',
    };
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
