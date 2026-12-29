export class InvalidUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidUrlError';
  }
}

export class InvalidProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidProtocolError';
  }
}

export type HostKind = 'cloud' | 'server';

const HOST_LABEL: Record<HostKind, string> = {
  cloud: 'GitHub Enterprise Cloud',
  server: 'GitHub Enterprise Server',
};

const HOST_EXAMPLE: Record<HostKind, string> = {
  cloud: 'https://example.ghe.com',
  server: 'https://github.example.com',
};

export function normalizeEnterpriseUrl(rawValue: string, kind: HostKind = 'cloud'): string {
  const label = HOST_LABEL[kind];
  const example = HOST_EXAMPLE[kind];
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) throw new InvalidUrlError('Please enter a server address');
  const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new InvalidUrlError(
      kind === 'server'
        ? `The ${label} address does not appear to be a valid URL (for example, ${example}).`
        : "The GitHub Enterprise Cloud address doesn't appear to be a valid URL. We're expecting something like https://example.ghe.com.",
    );
  }
  if (parsed.username || parsed.password) {
    throw new InvalidUrlError(
      kind === 'server'
        ? 'The GitHub Enterprise Server address must not include a username or password.'
        : 'A server address shouldn\'t include an "@". If you entered an email address, enter your GitHub Enterprise Cloud address instead (for example, https://example.ghe.com).',
    );
  }
  if (parsed.protocol !== 'https:') {
    throw new InvalidProtocolError(
      kind === 'server'
        ? 'The GitHub Enterprise Server address must use HTTPS.'
        : 'Unsupported protocol. Only HTTPS is supported when authenticating with GitHub Enterprise Cloud.',
    );
  }
  if (!parsed.hostname.includes('.') && !parsed.hostname.includes(':')) {
    throw new InvalidUrlError(`The ${label} address must use a fully-qualified hostname (for example, ${example}).`);
  }
  return candidate;
}

const HOSTNAME_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function validateEnterpriseCloudUrl(rawValue: string): string {
  const normalized = normalizeEnterpriseUrl(rawValue, 'cloud');
  const hostname = new URL(normalized).hostname.toLowerCase();
  if (!hostname.endsWith('.ghe.com')) {
    throw new InvalidUrlError('Enter a GitHub Enterprise Cloud address ending in .ghe.com.');
  }
  if (new URL(normalized).port) {
    throw new InvalidUrlError('Enter the GitHub Enterprise Cloud address without a port (for example, https://example.ghe.com).');
  }
  if (hostname.includes('_')) {
    throw new InvalidUrlError(
      'A GitHub Enterprise Cloud address can\'t include "_". If you entered your username, enter your enterprise\'s address instead (for example, https://example.ghe.com).',
    );
  }
  if (hostname.length > 253 || !hostname.split('.').every((label) => HOSTNAME_LABEL.test(label))) {
    throw new InvalidUrlError(
      'Enter a valid GitHub Enterprise Cloud address (for example, https://example.ghe.com). Each part between dots must start and end with a letter or number, and can contain only letters, numbers and hyphens.',
    );
  }
  return normalized;
}

export function enterpriseHost(rawValue: string): string {
  return new URL(rawValue).host;
}

const GITHUB_COM_HOSTS = new Set(['github.com', 'www.github.com', 'api.github.com']);

export function isGitHubComAddress(rawValue: string): boolean {
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) return false;
  let parsed: URL;
  try {
    parsed = new URL(/^[\w]+:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) return false;
  return GITHUB_COM_HOSTS.has(parsed.hostname.toLowerCase());
}
