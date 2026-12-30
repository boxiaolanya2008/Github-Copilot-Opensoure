export type AccountKind = 'github' | 'github_enterprise_server' | 'microsoft' | 'google';

export interface Account {
  id: string;
  kind: AccountKind;
  login: string;
  name: string;
  host: string;
  avatarUrl: string;
  email?: string;
  hasToken?: boolean;
  secondaryLabel?: string;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
  copilotAccess?: boolean;
  copilotCapable?: boolean;
  isCurrentAppToken?: boolean;
  noodlesAuthorized?: boolean;
}

export interface AccountAuthIssue {
  reason: string;
  accountId?: string | null;
  accountLogin?: string;
  message?: string;
}

export interface AccountKindCapabilities {
  isGitHub: boolean;
  isMicrosoft: boolean;
  isGoogle: boolean;
  isEnterpriseServer: boolean;
  copilotProvider: boolean;
  issueActions: boolean;
  genericAuthRecovery: boolean;
  providerSignIn: boolean;
}

export const ACCOUNT_KIND_CAPABILITIES: Record<AccountKind, AccountKindCapabilities> = {
  github: { isGitHub: true, isMicrosoft: false, isGoogle: false, isEnterpriseServer: false, copilotProvider: true, issueActions: true, genericAuthRecovery: true, providerSignIn: false },
  github_enterprise_server: { isGitHub: true, isMicrosoft: false, isGoogle: false, isEnterpriseServer: true, copilotProvider: false, issueActions: false, genericAuthRecovery: false, providerSignIn: false },
  microsoft: { isGitHub: false, isMicrosoft: true, isGoogle: false, isEnterpriseServer: false, copilotProvider: false, issueActions: false, genericAuthRecovery: false, providerSignIn: true },
  google: { isGitHub: false, isMicrosoft: false, isGoogle: true, isEnterpriseServer: false, copilotProvider: false, issueActions: false, genericAuthRecovery: false, providerSignIn: false },
};

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  github: 'GitHub',
  github_enterprise_server: 'GitHub Enterprise Server',
  microsoft: 'Microsoft',
  google: 'Google',
};

export const DEFAULT_ACCOUNT_HOST = 'github.com';
export const DEFAULT_ACCOUNT_LOGIN_URL = 'https://github.com/login/device';
export const STORAGE_LOCATION_DEFAULT_PATH = '~/Copilot';

export interface LoginProgressEvent {
  type: 'account_login_progress';
  kind: AccountKind;
  user_code: string;
  verification_uri: string;
  device_code?: string;
  expires_in?: number;
  interval?: number;
}

export interface LoginSucceededEvent {
  type: 'account_login_succeeded';
  account_id: string;
  kind: AccountKind;
  account?: Account;
}

export interface LoginFailedEvent {
  type: 'account_login_failed';
  kind: AccountKind;
  message: string;
  public_error?: unknown;
}

export interface AccountsListPayload {
  accounts: Account[];
  gist_sharing_unavailable_reason?: string | null;
}

export interface SignInPayload extends AccountsListPayload {
  account: Account;
}

export interface StartLoginPayload {
  started: boolean;
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
  host: string;
}

export type DeviceLoginStatus = 'pending' | 'authorized' | 'expired' | 'error';

export type GithubOAuthConfigSource = 'env' | 'settings' | 'builtin' | null;

export interface GithubOAuthConfigPayload {
  configured: boolean;
  clientIdConfigured: boolean;
  clientSecretConfigured: boolean;
  source: GithubOAuthConfigSource;
  redirectUri?: string | null;
  browserAvailable?: boolean;
  redirectUriError?: string;
}

export interface GithubOAuthFlowStatusPayload {
  status: 'idle' | 'pending' | 'authorized' | 'error';
  account?: Account;
  message?: string;
  host?: string;
  redirectUri?: string;
  browserAvailable?: boolean;
  errorCode?: string;
}

export interface PollLoginPayload {
  status: DeviceLoginStatus;
  account?: Account;
  message?: string;
}

export interface RefreshAccountAuthPayload {
  started: boolean;
  account?: Account;
  message?: string;
}

export interface AccountsListEvent extends AccountsListPayload {
  type: 'accounts_list' | 'accounts_changed';
}

export interface AccountRemovalFailedEvent {
  type: 'account_removal_failed';
  account_id: string;
  message: string;
}

export interface AccountAuthRefreshedEvent {
  type: 'github_account_auth_refreshed';
  account_id: string;
  request_id?: string;
}

export interface StorageLocationPayload {
  path: string;
  worktree_path_template?: string | null;
}

export interface AzureCliAccount {
  userName: string;
  tenantId: string;
}

export const ACCOUNT_COMMANDS = {
  listAccounts: 'list_accounts',
  signIn: 'account_sign_in',
  startLogin: 'account_start_login',
  pollLogin: 'account_poll_login',
  githubOAuthStart: 'github_oauth_start',
  githubOAuthStatus: 'github_oauth_status',
  githubOAuthConfig: 'github_oauth_config',
  refreshAccountAuth: 'refresh_github_account_auth',
  cancelGithubAuth: 'cancel_github_auth',
  logoutGithub: 'logout_github',
  removeAccount: 'remove_account',
  setDefaultGithubAccount: 'set_default_github_account',
  getAccountAuthStatuses: 'get_github_account_auth_statuses',
  getAccountQuota: 'get_account_quota',
  listAccountOrgs: 'list_account_orgs',
  resolveAzureCliAccount: 'resolve_azure_cli_account',
  cancelResolveAzureCliAccount: 'cancel_resolve_azure_cli_account',
  getStorageLocation: 'get_storage_location',
  updateStorageLocation: 'update_storage_location',
  listAccountsAlias: 'accounts_list',
  addAccountAlias: 'accounts_add',
  removeAccountAlias: 'accounts_remove',
  signInAlias: 'accounts_sign_in',
  switchAccountAlias: 'accounts_switch',
} as const;

export const ACCOUNT_EVENTS = {
  accountsList: 'accounts_list',
  accountsChanged: 'accounts_changed',
  loginProgress: 'account_login_progress',
  loginSucceeded: 'account_login_succeeded',
  loginFailed: 'account_login_failed',
  removalFailed: 'account_removal_failed',
  authRefreshed: 'github_account_auth_refreshed',
  logoutSuccess: 'github_logout_success',
  profileUpdated: 'account_profile_updated',
  storageLocation: 'storage_location',
} as const;

export function isAccountKind(value: unknown): value is AccountKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ACCOUNT_KIND_CAPABILITIES, value);
}

export function capabilitiesForKind(kind: unknown): AccountKindCapabilities {
  const normalized = isAccountKind(kind) ? kind : 'github';
  return ACCOUNT_KIND_CAPABILITIES[normalized];
}

export function isDotComAccount(account: Pick<Account, 'kind' | 'host'>): boolean {
  return account.kind === 'github' && account.host === DEFAULT_ACCOUNT_HOST;
}

export function isGitHubCloudAccount(account: Pick<Account, 'kind' | 'host'>): boolean {
  return account.kind === 'github' && isGitHubCloudHost(account.host);
}

export function isGitHubAccount(account: Pick<Account, 'kind'>): boolean {
  return capabilitiesForKind(account.kind ?? 'github').isGitHub;
}

export function isEnterpriseCloudAccount(account: Pick<Account, 'kind' | 'host'>): boolean {
  return account.kind === 'github' && !isDotComAccount(account);
}

export function isEnterpriseServerAccount(account: Pick<Account, 'kind'>): boolean {
  return capabilitiesForKind(account.kind).isEnterpriseServer;
}

export function isMicrosoftAccount(account: Pick<Account, 'kind'> | null | undefined): boolean {
  return account ? capabilitiesForKind(account.kind).isMicrosoft : false;
}

export function isGoogleAccount(account: Pick<Account, 'kind'> | null | undefined): boolean {
  return account ? capabilitiesForKind(account.kind).isGoogle : false;
}

export function canOwnCopilotProvider(kind: AccountKind | unknown): boolean {
  return isAccountKind(kind) ? ACCOUNT_KIND_CAPABILITIES[kind].copilotProvider : false;
}

export function supportsIssueActions(account: Pick<Account, 'kind'>): boolean {
  return capabilitiesForKind(account.kind).issueActions;
}

export function supportsGenericAuthRecovery(account: Pick<Account, 'kind'>): boolean {
  return capabilitiesForKind(account.kind).genericAuthRecovery;
}

export function supportsProviderSignIn(kind: AccountKind | unknown): boolean {
  return isAccountKind(kind) ? ACCOUNT_KIND_CAPABILITIES[kind].providerSignIn : false;
}

export function accountKindLabel(kind: AccountKind): string {
  return ACCOUNT_KIND_LABELS[kind] ?? 'GitHub';
}

export function isGitHubCloudHost(host: string): boolean {
  return host === 'github.com' || host === 'ghe.com' || host.endsWith('.ghe.com');
}

export function accountHostFromUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).host;
  } catch {
    return undefined;
  }
}

export function resolveAccountHost(htmlUrl?: string | null, accountHost?: string | null): string {
  const host = htmlUrl ? accountHostFromUrl(htmlUrl) : undefined;
  const resolved = (host ?? accountHost ?? DEFAULT_ACCOUNT_HOST).trim().toLowerCase();
  return resolved.length > 0 ? resolved : DEFAULT_ACCOUNT_HOST;
}

export function accountAvatarUrl(login: string, host = DEFAULT_ACCOUNT_HOST, size = 32): string {
  return `https://${host}/${login}.png?size=${size}`;
}

export function accountHandle(account: Pick<Account, 'host' | 'login'>, qualified: boolean): string {
  const host = account.host?.trim();
  return qualified && host ? `${host}/${account.login}` : `@${account.login}`;
}

export function accountDisplayName(account: Pick<Account, 'name' | 'login' | 'host'>, qualified: boolean): string {
  const host = account.host?.trim();
  return qualified && host ? `${host}/${account.login}` : account.name || account.login;
}

export function accountDescription(account: Account): string {
  return account.kind === 'microsoft' ? account.secondaryLabel ?? '' : `@${account.login} · ${account.host}`;
}

export function hasMultipleGitHubHosts(accounts: Account[]): boolean {
  const hosts = new Set<string>();
  for (const account of accounts.filter(isGitHubAccount)) {
    const host = account.host?.trim().toLowerCase();
    if (host) hosts.add(host);
  }
  return hosts.size > 1;
}

export function pickDefaultGitHubAccount(accounts: Account[]): Account | undefined {
  const githubAccounts = accounts.filter(isGitHubAccount);
  return githubAccounts.find((account) => account.isDefault) ?? githubAccounts[0];
}

export function resolveGitHubAccount(accounts: Account[], accountId?: string | null): Account | undefined {
  const githubAccounts = accounts.filter(isGitHubAccount);
  if (accountId) {
    const matched = githubAccounts.find((account) => account.id === accountId);
    if (matched) return matched;
  }
  return pickDefaultGitHubAccount(githubAccounts);
}

export function resolveSessionAccountDescription(scope: string, githubAccount: Account, copilotAccount?: Account | null): string {
  if (!copilotAccount || copilotAccount.id === githubAccount.id) {
    return `All sessions in this ${scope} will run and bill under @${githubAccount.login}.`;
  }
  return `All sessions in this ${scope} will run under @${githubAccount.login}, and Copilot usage will bill to @${copilotAccount.login}.`;
}
