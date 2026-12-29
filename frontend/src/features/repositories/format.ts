export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

export function stripPullRequestSuffix(message: string): string {
  return message.replace(/\s*\(#\d+\)\s*$/, '').trimEnd();
}

export interface MessageReference {
  index: number;
  text: string;
  number: number;
}

export function* iterateMessageReferences(message: string): Generator<MessageReference> {
  for (const match of message.matchAll(/(^|[^a-zA-Z0-9_&/])#([1-9]\d{0,9})(?![a-zA-Z0-9])/g)) {
    const prefix = match[1] ?? '';
    yield {
      index: (match.index ?? 0) + prefix.length,
      text: `#${match[2]}`,
      number: Number(match[2]),
    };
  }
}

export function formatRelativeTime(timestamp: string): string {
  const date = new Date(timestamp);
  const time = date.getTime();
  if (Number.isNaN(time)) return 'Unknown date';
  const diffMs = Date.now() - time;
  if (diffMs < 0) return 'just now';
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.floor(days / 365);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

export function formatDate(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateHeading(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return `Commits on ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} Bytes`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

export function formatCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 10_000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return value.toLocaleString();
}

export function repoBasePath(owner: string, repo: string): string {
  return `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

export function codePath(owner: string, repo: string, path = '', reference?: string): string {
  const base = `${repoBasePath(owner, repo)}/code${path ? `/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`;
  return reference ? `${base}?ref=${encodeURIComponent(reference)}` : base;
}

export function commitsPath(owner: string, repo: string, reference?: string, path?: string): string {
  const params = new URLSearchParams();
  if (reference) params.set('ref', reference);
  if (path) params.set('path', path);
  const query = params.toString();
  return `${repoBasePath(owner, repo)}/commits${query ? `?${query}` : ''}`;
}

export function commitPath(owner: string, repo: string, sha: string): string {
  return `${repoBasePath(owner, repo)}/commits/${encodeURIComponent(sha)}`;
}

export function pullsPath(owner: string, repo: string, number?: number): string {
  const base = `${repoBasePath(owner, repo)}/pulls`;
  return number === undefined ? base : `${base}/${number}`;
}

export function issuesPath(owner: string, repo: string, number?: number): string {
  const base = `${repoBasePath(owner, repo)}/issues`;
  return number === undefined ? base : `${base}/${number}`;
}

export function pulsePath(owner: string, repo: string): string {
  return `${repoBasePath(owner, repo)}/pulse`;
}

export function githubBlobUrl(htmlUrl: string, sha: string, path: string, kind: 'blob' | 'tree'): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return `${htmlUrl.replace(/\/$/, '')}/${kind}/${sha}${encodedPath ? `/${encodedPath}` : ''}`;
}
