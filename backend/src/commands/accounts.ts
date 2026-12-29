import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  ACTIVE_ACCOUNT_SETTING_KEY,
  DEVICE_CODE_POLL_INTERVAL_SECONDS,
  DEVICE_CODE_TTL_SECONDS,
  GITHUB_DOTCOM_HOST,
  HostValidationError,
  RpcError,
  buildDeviceVerificationUri,
  generateUserCode,
  isValidSignInMethod,
  normalizeAccountHost,
  providerForHost,
  type Account,
  type AccountAddParams,
  type AccountAddResult,
  type AccountChangedEvent,
  type AccountListResult,
  type AccountProvider,
  type AccountRemoveParams,
  type AccountRemoveResult,
  type AccountSetDefaultParams,
  type AccountSetDefaultResult,
  type AccountSignInMethod,
  type AccountSignInParams,
  type AccountSignInResult,
  type AccountSwitchParams,
  type AccountSwitchResult,
} from '@copilot-rebuild/shared';
import type { CommandContext, CommandRegistry } from '../registry';

export interface AccountsCommandDeps {
  db: DatabaseSync;
}

interface AccountRow {
  id: string;
  login: string;
  name: string | null;
  host: string | null;
  avatar_url: string | null;
  is_default: number | null;
  created_at: string | null;
}

const DOTCOM_SIMULATED_LOGINS = ['octocat', 'hubot', 'mona', 'octo-dev'];

function rowToAccount(row: AccountRow): Account {
  const host = row.host || GITHUB_DOTCOM_HOST;
  const provider = providerForHost(host);
  const account: Account = {
    id: row.id,
    login: row.login,
    name: row.name || row.login,
    host,
    avatarUrl: row.avatar_url ?? '',
    provider,
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at ?? '',
  };
  if (provider === 'microsoft') account.secondaryLabel = 'Microsoft · Work or school or personal account';
  if (provider === 'google') account.secondaryLabel = 'Google Workspace';
  return account;
}

function readAccounts(db: DatabaseSync): Account[] {
  const rows = db
    .prepare('SELECT * FROM accounts ORDER BY is_default DESC, created_at ASC, login ASC')
    .all() as unknown as AccountRow[];
  return rows.map(rowToAccount);
}

function readSetting(db: DatabaseSync, key: string): unknown {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value?: string } | undefined;
  if (!row || typeof row.value !== 'string') return undefined;
  try {
    return JSON.parse(row.value);
  } catch {
    return undefined;
  }
}

function writeSetting(db: DatabaseSync, key: string, value: unknown): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, JSON.stringify(value));
}

function readActiveAccountId(db: DatabaseSync, accounts: Account[]): string | null {
  const stored = readSetting(db, ACTIVE_ACCOUNT_SETTING_KEY);
  if (typeof stored === 'string' && accounts.some((account) => account.id === stored)) return stored;
  const defaultAccount = accounts.find((account) => account.isDefault) ?? accounts[0];
  return defaultAccount?.id ?? null;
}

function buildSnapshot(db: DatabaseSync): AccountListResult {
  const accounts = readAccounts(db);
  return {
    accounts,
    defaultAccountId: accounts.find((account) => account.isDefault)?.id ?? null,
    activeAccountId: readActiveAccountId(db, accounts),
  };
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', `${field} is required`);
  }
  return value.trim();
}

function findAccountRow(db: DatabaseSync, id: string): AccountRow | undefined {
  return db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as AccountRow | undefined;
}

function pickSimulatedLogin(db: DatabaseSync, host: string, provider: AccountProvider, requestedLogin?: string): string {
  if (requestedLogin && requestedLogin.trim().length > 0) return requestedLogin.trim();
  const existingLogins = new Set(
    readAccounts(db)
      .filter((account) => account.host === host && account.provider === provider)
      .map((account) => account.login.toLowerCase()),
  );
  if (provider === 'microsoft') return 'microsoft-user';
  if (provider === 'google') return 'google-user';
  if (host === GITHUB_DOTCOM_HOST) {
    const free = DOTCOM_SIMULATED_LOGINS.find((login) => !existingLogins.has(login));
    return free ?? `octocat-${existingLogins.size + 1}`;
  }
  const label = host.split('.')[0]?.replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'enterprise';
  const base = `${label}-user`;
  if (!existingLogins.has(base)) return base;
  return `${base}-${existingLogins.size + 1}`;
}

function describeSimulatedName(login: string, provider: AccountProvider, host: string): string {
  if (provider === 'microsoft') return 'Microsoft account';
  if (provider === 'google') return 'Google account';
  if (host === GITHUB_DOTCOM_HOST && login.toLowerCase() === 'octocat') return 'The Octocat';
  return login
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function upsertSignedInAccount(db: DatabaseSync, host: string, provider: AccountProvider, login: string): AccountRow {
  const existing = db
    .prepare('SELECT * FROM accounts WHERE lower(login) = lower(?) AND host = ?')
    .get(login, host) as AccountRow | undefined;
  if (existing) return existing;
  const now = new Date().toISOString();
  const accountCount = (db.prepare('SELECT COUNT(*) AS n FROM accounts').get() as { n: number }).n;
  const id = `acc-${randomUUID().slice(0, 8)}`;
  const name = describeSimulatedName(login, provider, host);
  db.prepare(
    'INSERT INTO accounts (id, login, name, host, avatar_url, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(id, login, name, host, '', accountCount === 0 ? 1 : 0, now);
  return findAccountRow(db, id) as AccountRow;
}

function broadcastAccounts(ctx: CommandContext, snapshot: AccountListResult): void {
  const event: AccountChangedEvent = snapshot;
  ctx.broadcast('accounts.changed', event);
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as AccountsCommandDeps;

  registry.register<Record<string, never>, AccountListResult>('accounts.list', () => buildSnapshot(db));

  registry.register<AccountAddParams, AccountAddResult>('accounts.add', (params, ctx) => {
    const login = requireString(params?.login, 'login');
    let host: string;
    try {
      host = normalizeAccountHost(params?.host);
    } catch (err) {
      if (err instanceof HostValidationError) throw new RpcError('BAD_REQUEST', err.message);
      throw err;
    }
    const duplicate = db
      .prepare('SELECT id FROM accounts WHERE lower(login) = lower(?) AND host = ?')
      .get(login, host) as { id: string } | undefined;
    if (duplicate) {
      throw new RpcError('CONFLICT', `An account for @${login} on ${host} already exists`);
    }
    const name = typeof params?.name === 'string' && params.name.trim().length > 0 ? params.name.trim() : login;
    const accountCount = (db.prepare('SELECT COUNT(*) AS n FROM accounts').get() as { n: number }).n;
    const id = `acc-${randomUUID().slice(0, 8)}`;
    db.prepare(
      'INSERT INTO accounts (id, login, name, host, avatar_url, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, login, name, host, '', accountCount === 0 ? 1 : 0, new Date().toISOString());
    const snapshot = buildSnapshot(db);
    const account = snapshot.accounts.find((item) => item.id === id);
    if (!account) throw new RpcError('INTERNAL', `Account ${id} was not persisted`);
    broadcastAccounts(ctx, snapshot);
    return { ...snapshot, account };
  });

  registry.register<AccountRemoveParams, AccountRemoveResult>('accounts.remove', (params, ctx) => {
    const id = requireString(params?.id, 'id');
    const row = findAccountRow(db, id);
    if (!row) throw new RpcError('NOT_FOUND', `Account not found: ${id}`);
    db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
    if (row.is_default) {
      const nextDefault = db
        .prepare('SELECT id FROM accounts ORDER BY created_at ASC, id ASC LIMIT 1')
        .get() as { id: string } | undefined;
      if (nextDefault) db.prepare('UPDATE accounts SET is_default = 1 WHERE id = ?').run(nextDefault.id);
    }
    const active = readSetting(db, ACTIVE_ACCOUNT_SETTING_KEY);
    if (active === id) {
      db.prepare('DELETE FROM settings WHERE key = ?').run(ACTIVE_ACCOUNT_SETTING_KEY);
    }
    const snapshot = buildSnapshot(db);
    broadcastAccounts(ctx, snapshot);
    return { ...snapshot, removedId: id };
  });

  registry.register<AccountSwitchParams, AccountSwitchResult>('accounts.switch', (params, ctx) => {
    const id = requireString(params?.id, 'id');
    if (!findAccountRow(db, id)) throw new RpcError('NOT_FOUND', `Account not found: ${id}`);
    writeSetting(db, ACTIVE_ACCOUNT_SETTING_KEY, id);
    const snapshot = buildSnapshot(db);
    const account = snapshot.accounts.find((item) => item.id === id);
    if (!account) throw new RpcError('NOT_FOUND', `Account not found: ${id}`);
    broadcastAccounts(ctx, snapshot);
    return { ...snapshot, account };
  });

  registry.register<AccountSetDefaultParams, AccountSetDefaultResult>('accounts.setDefault', (params, ctx) => {
    const id = requireString(params?.id, 'id');
    if (!findAccountRow(db, id)) throw new RpcError('NOT_FOUND', `Account not found: ${id}`);
    db.prepare('UPDATE accounts SET is_default = CASE WHEN id = ? THEN 1 ELSE 0 END').run(id);
    writeSetting(db, ACTIVE_ACCOUNT_SETTING_KEY, id);
    const snapshot = buildSnapshot(db);
    const account = snapshot.accounts.find((item) => item.id === id);
    if (!account) throw new RpcError('NOT_FOUND', `Account not found: ${id}`);
    broadcastAccounts(ctx, snapshot);
    return { ...snapshot, account };
  });

  registry.register<AccountSignInParams, AccountSignInResult>('accounts.signIn', (params, ctx) => {
    const requestedMethod = params?.method ?? 'device-code';
    if (!isValidSignInMethod(requestedMethod)) {
      throw new RpcError('BAD_REQUEST', `Unsupported sign-in method: ${String(requestedMethod)}`);
    }
    const method: AccountSignInMethod = requestedMethod;
    let host: string;
    try {
      host = normalizeAccountHost(params?.host);
    } catch (err) {
      if (err instanceof HostValidationError) throw new RpcError('BAD_REQUEST', err.message);
      throw err;
    }
    const provider = providerForHost(host);
    const login = pickSimulatedLogin(db, host, provider, params?.login);
    const row = upsertSignedInAccount(db, host, provider, login);
    const accountId = row.id;
    writeSetting(db, ACTIVE_ACCOUNT_SETTING_KEY, accountId);
    const snapshot = buildSnapshot(db);
    const account = snapshot.accounts.find((item) => item.id === accountId);
    if (!account) throw new RpcError('INTERNAL', `Account ${accountId} was not persisted`);
    broadcastAccounts(ctx, snapshot);
    return {
      ...snapshot,
      requestId: randomUUID(),
      host,
      method,
      provider,
      userCode: generateUserCode(),
      deviceCode: `device-${randomUUID()}`,
      verificationUri: buildDeviceVerificationUri(host),
      expiresInSeconds: DEVICE_CODE_TTL_SECONDS,
      intervalSeconds: DEVICE_CODE_POLL_INTERVAL_SECONDS,
      account,
    };
  });
}
