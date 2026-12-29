export type AccountProvider = 'github' | 'microsoft' | 'google';

export type AccountHostKind = 'dotcom' | 'enterprise-cloud' | 'enterprise-server';

export type AccountSignInMethod = 'device-code' | 'browser';

export interface Account {
  id: string;
  login: string;
  name: string;
  host: string;
  avatarUrl: string;
  provider: AccountProvider;
  isDefault: boolean;
  createdAt: string;
  secondaryLabel?: string;
}

export interface AccountListResult {
  accounts: Account[];
  defaultAccountId: string | null;
  activeAccountId: string | null;
}

export interface AccountAddParams {
  login: string;
  name?: string;
  host?: string;
}

export interface AccountAddResult extends AccountListResult {
  account: Account;
}

export interface AccountRemoveParams {
  id: string;
}

export interface AccountRemoveResult extends AccountListResult {
  removedId: string;
}

export interface AccountSwitchParams {
  id: string;
}

export interface AccountSwitchResult extends AccountListResult {
  account: Account;
}

export interface AccountSetDefaultParams {
  id: string;
}

export interface AccountSetDefaultResult extends AccountListResult {
  account: Account;
}

export interface AccountSignInParams {
  host?: string;
  method?: AccountSignInMethod;
  login?: string;
}

export interface AccountSignInResult extends AccountListResult {
  requestId: string;
  host: string;
  method: AccountSignInMethod;
  provider: AccountProvider;
  userCode: string;
  deviceCode: string;
  verificationUri: string;
  expiresInSeconds: number;
  intervalSeconds: number;
  account: Account;
}

export type AccountChangedEvent = AccountListResult;

export interface OnboardingRepository {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  description: string;
  isPrivate: boolean;
  defaultBranch: string;
  language: string;
  stars: number;
  suggested: boolean;
}

export interface OnboardingCompletion {
  completed: boolean;
  completedAt: string | null;
}

export const ONBOARDING_COMPLETED_SETTING_KEY = 'onboarding.completed';
export const ONBOARDING_COMPLETED_AT_SETTING_KEY = 'onboarding.completedAt';
export const ONBOARDING_STORAGE_KEY = 'copilot-rebuild.onboarded';
export const ACTIVE_ACCOUNT_SETTING_KEY = 'accounts.activeAccountId';

export const GITHUB_DOTCOM_HOST = 'github.com';
export const ENTERPRISE_CLOUD_DOMAIN_SUFFIX = '.ghe.com';
export const MICROSOFT_HOST = 'dev.azure.com';
export const GOOGLE_HOST = 'googleapis.com';
export const GITHUB_DEVICE_VERIFICATION_PATH = '/login/device';
export const DEVICE_CODE_TTL_SECONDS = 120;
export const DEVICE_CODE_POLL_INTERVAL_SECONDS = 5;
export const DEVICE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';

const DOTCOM_HOSTNAMES = new Set(['github.com', 'www.github.com', 'api.github.com']);
const DNS_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4_PATTERN = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export class HostValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HostValidationError';
  }
}

export type HostValidationResult =
  | { ok: true; address: string; host: string; kind: AccountHostKind }
  | { ok: false; message: string };

export function providerForHost(host: string): AccountProvider {
  const normalized = host.trim().toLowerCase();
  if (normalized === MICROSOFT_HOST || normalized.endsWith('.azure.com') || normalized === 'microsoft.com') return 'microsoft';
  if (normalized === GOOGLE_HOST || normalized.endsWith('.googleapis.com') || normalized === 'google.com') return 'google';
  return 'github';
}

export function extractHostname(hostOrAddress: string): string {
  const trimmed = hostOrAddress.trim();
  if (!trimmed) return GITHUB_DOTCOM_HOST;
  if (!trimmed.includes('://')) return trimmed.split('/')[0].toLowerCase();
  try {
    return new URL(trimmed).hostname.toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

export function classifyHost(hostOrAddress: string): AccountHostKind {
  const hostname = extractHostname(hostOrAddress);
  if (DOTCOM_HOSTNAMES.has(hostname)) return 'dotcom';
  if (hostname.endsWith(ENTERPRISE_CLOUD_DOMAIN_SUFFIX)) return 'enterprise-cloud';
  return 'enterprise-server';
}

export function isGitHubDotComAddress(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  let url: URL;
  try {
    url = new URL(/^[\w]+:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  return DOTCOM_HOSTNAMES.has(url.hostname.toLowerCase());
}

export function hostLabel(host: string): string {
  const hostname = extractHostname(host);
  if (DOTCOM_HOSTNAMES.has(hostname)) return 'GitHub.com';
  return hostname;
}

export function accountDisplayName(account: Pick<Account, 'login' | 'name'>): string {
  return account.name || account.login;
}

export function accountHandle(account: Pick<Account, 'login' | 'host' | 'provider' | 'secondaryLabel'>): string {
  if ((account.provider === 'microsoft' || account.provider === 'google') && account.secondaryLabel) {
    return account.secondaryLabel;
  }
  return `@${account.login} · ${account.host}`;
}

export function accountHostLabel(account: Pick<Account, 'host' | 'provider' | 'secondaryLabel'>): string {
  if ((account.provider === 'microsoft' || account.provider === 'google') && account.secondaryLabel) {
    return account.secondaryLabel;
  }
  return hostLabel(account.host);
}

export function validateEnterpriseCloudAddress(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) throw new HostValidationError('Please enter a server address');
  const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new HostValidationError(
      "The GitHub Enterprise Cloud address doesn't appear to be a valid URL. We're expecting something like https://example.ghe.com.",
    );
  }
  if (url.username || url.password) {
    throw new HostValidationError(
      'A server address shouldn\'t include an "@". If you entered an email address, enter your GitHub Enterprise Cloud address instead (for example, https://example.ghe.com).',
    );
  }
  if (url.protocol !== 'https:') {
    throw new HostValidationError('Unsupported protocol. Only HTTPS is supported when authenticating with GitHub Enterprise Cloud.');
  }
  const hostname = url.hostname.toLowerCase();
  if (!hostname.includes('.') && !hostname.includes(':')) {
    throw new HostValidationError(
      'The GitHub Enterprise Cloud address must use a fully-qualified hostname (for example, https://example.ghe.com).',
    );
  }
  if (!hostname.endsWith(ENTERPRISE_CLOUD_DOMAIN_SUFFIX)) {
    throw new HostValidationError('Enter a GitHub Enterprise Cloud address ending in .ghe.com.');
  }
  if (url.port) {
    throw new HostValidationError(
      'Enter the GitHub Enterprise Cloud address without a port (for example, https://example.ghe.com).',
    );
  }
  if (hostname.includes('_')) {
    throw new HostValidationError(
      'A GitHub Enterprise Cloud address can\'t include "_". If you entered your username, enter your enterprise\'s address instead (for example, https://example.ghe.com).',
    );
  }
  if (hostname.length > 253 || !hostname.split('.').every((label) => DNS_LABEL_PATTERN.test(label))) {
    throw new HostValidationError(
      'Enter a valid GitHub Enterprise Cloud address (for example, https://example.ghe.com). Each part between dots must start and end with a letter or number, and can contain only letters, numbers and hyphens.',
    );
  }
  return `https://${hostname}`;
}

export function validateEnterpriseServerAddress(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) throw new HostValidationError('Please enter a server address');
  if (!/^https:\/\//i.test(trimmed)) {
    throw new HostValidationError(
      'The GitHub Enterprise Server address must start with https:// (for example, https://github.example.com).',
    );
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new HostValidationError(
      'The GitHub Enterprise Server address does not appear to be a valid URL (for example, https://github.example.com).',
    );
  }
  if (url.username || url.password) {
    throw new HostValidationError('The GitHub Enterprise Server address must not include a username or password.');
  }
  const hostname = url.hostname.toLowerCase();
  const hasPath = url.pathname !== '' && url.pathname !== '/';
  const hasInvalidPort = url.port !== '' && url.port !== '443';
  if (
    hasPath ||
    url.search ||
    url.hash ||
    hasInvalidPort ||
    !hostname.includes('.') ||
    IPV4_PATTERN.test(hostname) ||
    hostname.includes('_')
  ) {
    throw new HostValidationError(
      'Use a fully-qualified GitHub Enterprise Server HTTPS hostname on port 443, with no path, query, or fragment.',
    );
  }
  return `https://${hostname}`;
}

function toValidationResult(validate: (raw: string) => string, raw: string): HostValidationResult {
  try {
    const address = validate(raw);
    const host = extractHostname(address);
    return { ok: true, address, host, kind: classifyHost(host) };
  } catch (err) {
    if (err instanceof HostValidationError) return { ok: false, message: err.message };
    throw err;
  }
}

export function checkEnterpriseCloudAddress(raw: string): HostValidationResult {
  if (isGitHubDotComAddress(raw)) {
    return { ok: false, message: 'To sign in to GitHub.com, use the regular sign-in flow instead of GitHub Enterprise Cloud.' };
  }
  return toValidationResult(validateEnterpriseCloudAddress, raw);
}

export function checkEnterpriseServerAddress(raw: string): HostValidationResult {
  if (isGitHubDotComAddress(raw)) {
    return { ok: false, message: 'To sign in to GitHub.com, use the regular sign-in flow instead of GitHub Enterprise Server.' };
  }
  return toValidationResult(validateEnterpriseServerAddress, raw);
}

export function normalizeAccountHost(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed.length === 0) return GITHUB_DOTCOM_HOST;
  if (isGitHubDotComAddress(trimmed)) return GITHUB_DOTCOM_HOST;
  const address = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
  let hostname: string;
  try {
    hostname = new URL(address).hostname.toLowerCase();
  } catch {
    throw new HostValidationError('The server address does not appear to be a valid URL.');
  }
  if (providerForHost(hostname) !== 'github') return hostname;
  if (hostname.endsWith(ENTERPRISE_CLOUD_DOMAIN_SUFFIX)) {
    validateEnterpriseCloudAddress(address);
    return hostname;
  }
  validateEnterpriseServerAddress(address);
  return hostname;
}

export function buildDeviceVerificationUri(host: string): string {
  const hostname = extractHostname(host);
  if (DOTCOM_HOSTNAMES.has(hostname)) return `https://${GITHUB_DOTCOM_HOST}${GITHUB_DEVICE_VERIFICATION_PATH}`;
  return `https://${hostname}${GITHUB_DEVICE_VERIFICATION_PATH}`;
}

export function generateUserCode(random: () => number = Math.random): string {
  const pick = (): string => DEVICE_CODE_ALPHABET[Math.floor(random() * DEVICE_CODE_ALPHABET.length)] ?? 'A';
  return `${pick()}${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}${pick()}`;
}

export function isValidSignInMethod(method: unknown): method is AccountSignInMethod {
  return method === 'device-code' || method === 'browser';
}
