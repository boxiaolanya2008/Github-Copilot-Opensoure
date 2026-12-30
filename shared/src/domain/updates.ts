export const UPDATE_REPOSITORY = {
  owner: 'boxiaolanya2008',
  repo: 'github-app-opensoure',
} as const;

export const DEFAULT_UPDATE_REPO = `${UPDATE_REPOSITORY.owner}/${UPDATE_REPOSITORY.repo}`;
export const GITHUB_API_BASE = 'https://api.github.com';
export const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com';
export const UPDATE_MANIFEST_ASSET_NAMES = ['update.json', 'latest.json', 'latest.yml'] as const;
export const UPDATE_RAW_BRANCHES = ['HEAD', 'main', 'master'] as const;

export const UPDATE_CHANNELS = ['stable', 'beta'] as const;
export type UpdateChannel = (typeof UPDATE_CHANNELS)[number];

export const UPDATE_STATES = [
  'idle',
  'checking',
  'available',
  'not-available',
  'downloading',
  'downloaded',
  'installing',
  'error',
] as const;
export type UpdateState = (typeof UPDATE_STATES)[number];

export const UPDATE_TRANSITIONS: Record<UpdateState, readonly UpdateState[]> = {
  idle: ['checking'],
  checking: ['available', 'not-available', 'error'],
  available: ['downloading', 'checking', 'error'],
  'not-available': ['checking'],
  downloading: ['downloaded', 'error'],
  downloaded: ['installing', 'downloading', 'checking'],
  installing: ['idle', 'error'],
  error: ['checking', 'downloading', 'idle'],
};

export const UPDATE_IPC = {
  check: 'copilot:update-check',
  download: 'copilot:update-download',
  install: 'copilot:update-install',
  status: 'copilot:update-status',
  statusEvent: 'copilot:update-status',
  appVersion: 'copilot:app-version',
} as const;

export interface UpdateManifest {
  version: string;
  url: string;
  sha256?: string;
  notes?: string;
  publishedAt?: string;
  releaseUrl?: string;
  channel?: UpdateChannel;
}

export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  latestVersion?: string;
  manifest?: UpdateManifest;
  filePath?: string;
  progress?: number;
  error?: string;
  message?: string;
  checkedAt?: string;
  channel?: UpdateChannel;
}

export interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

export function parseSemver(input: string): Semver | null {
  if (typeof input !== 'string') return null;
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(input.trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

export function compareVersions(left: string, right: string): number {
  const a = parseSemver(left);
  const b = parseSemver(right);
  if (!a || !b) {
    if (a) return 1;
    if (b) return -1;
    return 0;
  }
  for (const key of ['major', 'minor', 'patch'] as const) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const leftPart = a.prerelease[index];
    const rightPart = b.prerelease[index];
    if (leftPart === undefined) return -1;
    if (rightPart === undefined) return 1;
    const leftNumeric = /^\d+$/.test(leftPart);
    const rightNumeric = /^\d+$/.test(rightPart);
    if (leftNumeric && rightNumeric) {
      const diff = Number(leftPart) - Number(rightPart);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (leftNumeric !== rightNumeric) {
      return leftNumeric ? -1 : 1;
    } else if (leftPart !== rightPart) {
      return leftPart > rightPart ? 1 : -1;
    }
  }
  return 0;
}

export function isUpdateAvailable(currentVersion: string, latestVersion: string, channel: UpdateChannel = 'stable'): boolean {
  const latest = parseSemver(latestVersion);
  if (!latest) return false;
  if (channel === 'stable' && latest.prerelease.length > 0) return false;
  return compareVersions(latestVersion, currentVersion) > 0;
}

export function normalizeDigest(input: string | undefined | null): string | null {
  if (typeof input !== 'string') return null;
  const value = input.trim().toLowerCase().replace(/^sha(256|512)[:-]/, '');
  if (/^[0-9a-f]{64}$/.test(value) || /^[0-9a-f]{128}$/.test(value)) return value;
  return null;
}

export function digestAlgorithm(expected: string): 'sha256' | 'sha512' {
  return normalizeDigest(expected)?.length === 128 ? 'sha512' : 'sha256';
}

export function digestsMatch(expected: string, actual: string): boolean {
  const left = normalizeDigest(expected);
  const right = normalizeDigest(actual);
  return left !== null && right !== null && left === right;
}

export function buildLatestReleaseApiUrl(owner: string, repo: string, apiBase: string = GITHUB_API_BASE): string {
  return `${apiBase.replace(/\/+$/, '')}/repos/${owner}/${repo}/releases/latest`;
}

export function buildReleasesApiUrl(owner: string, repo: string, apiBase: string = GITHUB_API_BASE): string {
  return `${apiBase.replace(/\/+$/, '')}/repos/${owner}/${repo}/releases?per_page=20`;
}

export function buildReleaseAssetUrl(owner: string, repo: string, tag: string, assetName: string): string {
  return `https://github.com/${owner}/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(assetName)}`;
}

export function buildRawManifestUrls(owner: string, repo: string, rawBase: string = GITHUB_RAW_BASE): string[] {
  return UPDATE_RAW_BRANCHES.map((branch) => `${rawBase.replace(/\/+$/, '')}/${owner}/${repo}/${branch}/update.json`);
}

export function canTransition(from: UpdateState, to: UpdateState): boolean {
  return from === to || UPDATE_TRANSITIONS[from].includes(to);
}

export function resolveUpdateChannel(setting: string | undefined | null): UpdateChannel {
  return setting === 'prerelease' || setting === 'nightly' || setting === 'beta' ? 'beta' : 'stable';
}

export function updateStatusText(status: UpdateStatus): string {
  switch (status.state) {
    case 'checking':
      return 'Checking for updates…';
    case 'available':
      return `Update available v${status.latestVersion ?? status.manifest?.version ?? ''}`.trim();
    case 'not-available':
      return "You're up to date";
    case 'downloading':
      return typeof status.progress === 'number' ? `Downloading… ${status.progress}%` : 'Downloading…';
    case 'downloaded':
      return 'Restart to install';
    case 'installing':
      return 'Installing update…';
    case 'error':
      return 'Update failed';
    default:
      return 'Check for updates';
  }
}
