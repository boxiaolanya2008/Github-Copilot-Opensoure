import type { GitFileStatus } from '@shared/domain/git';

export const GIT_STATUS_GLYPH: Record<GitFileStatus, string> = {
  added: 'A',
  modified: 'M',
  deleted: 'D',
  renamed: 'R',
  untracked: 'U',
};

export const GIT_STATUS_LABEL: Record<GitFileStatus, string> = {
  added: 'Added',
  modified: 'Modified',
  deleted: 'Deleted',
  renamed: 'Renamed',
  untracked: 'Untracked',
};

export function splitFilePath(path: string): { directory: string; fileName: string } {
  const slash = path.lastIndexOf('/');
  if (slash === -1) return { directory: '', fileName: path };
  return { directory: path.slice(0, slash + 1), fileName: path.slice(slash + 1) };
}
