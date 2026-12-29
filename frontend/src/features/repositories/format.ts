import type { RepositoryCommit } from '@shared/domain/repositories';

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(value);
}

export function commitSubject(message: string): string {
  return message.split('\n')[0] ?? '';
}

export function commitBody(message: string): string {
  const index = message.indexOf('\n');
  return index === -1 ? '' : message.slice(index + 1).replace(/^\n+/, '');
}

export interface CommitDayGroup {
  key: string;
  label: string;
  commits: RepositoryCommit[];
}

export function groupCommitsByDay(commits: RepositoryCommit[]): CommitDayGroup[] {
  const groups = new Map<string, RepositoryCommit[]>();
  for (const commit of commits) {
    const date = new Date(commit.committedAt);
    const key = Number.isNaN(date.getTime()) ? 'unknown' : date.toDateString();
    const list = groups.get(key);
    if (list) list.push(commit);
    else groups.set(key, [commit]);
  }
  return [...groups.entries()].map(([key, dayCommits]) => {
    const first = new Date(dayCommits[0].committedAt);
    const label = key === 'unknown'
      ? 'Unknown date'
      : `Commits on ${first.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    return { key, label, commits: dayCommits };
  });
}

export function authorInitial(login: string, name?: string): string {
  const source = (login || name || '?').trim();
  return source.charAt(0).toUpperCase() || '?';
}

export function fileNameOf(path: string): string {
  const segments = path.split('/');
  return segments[segments.length - 1] || path;
}

export function directoryOf(path: string): string {
  const index = path.lastIndexOf('/');
  return index === -1 ? '' : path.slice(0, index);
}

export function languageTone(language: string): string {
  const normalized = language.toLowerCase();
  if (normalized === 'typescript' || normalized === 'tsx') return 'blue';
  if (normalized === 'javascript' || normalized === 'jsx' || normalized === 'json') return 'yellow';
  if (normalized === 'markdown') return 'violet';
  if (normalized === 'html' || normalized === 'css' || normalized === 'scss') return 'orange';
  if (normalized === 'shell') return 'green';
  return 'neutral';
}

export function patchLineKind(line: string): 'hunk' | 'add' | 'del' | 'ctx' {
  if (line.startsWith('@@')) return 'hunk';
  if (line.startsWith('+')) return 'add';
  if (line.startsWith('-')) return 'del';
  return 'ctx';
}
