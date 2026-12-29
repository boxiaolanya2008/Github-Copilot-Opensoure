export type GitFileStatus = 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked';

export type DiffLineKind = 'add' | 'del' | 'ctx' | 'hunk';

export interface DiffLine {
  type: DiffLineKind;
  text: string;
  oldNumber?: number;
  newNumber?: number;
}

export interface HunkRange {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  context: string;
}

export interface DiffHunk {
  header: string;
  lines: DiffLine[];
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
}

export interface GitFileChange {
  path: string;
  status: GitFileStatus;
  additions: number;
  deletions: number;
  oldPath?: string;
}

export interface GitStatusResult {
  workspaceId: string;
  branch: string;
  files: GitFileChange[];
  additions: number;
  deletions: number;
  clean: boolean;
}

export interface GitDiffResult {
  workspaceId: string;
  path: string;
  status: GitFileStatus;
  oldPath?: string;
  unified: string;
  hunks: DiffHunk[];
  additions: number;
  deletions: number;
  binary: boolean;
}

export interface GitCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  branch: string;
  files: GitFileChange[];
}

export interface GitLogResult {
  workspaceId: string;
  branch: string;
  commits: GitCommit[];
}

export interface GitCheckoutResult {
  branch: string;
  files: GitFileChange[];
}

export interface GitCommitResult {
  commit: GitCommit;
  remaining: GitFileChange[];
}

export interface GitDiscardResult {
  path: string;
  remaining: GitFileChange[];
}

export interface GitWorkspaceParams {
  workspaceId?: string;
}

export interface GitDiffParams extends GitWorkspaceParams {
  path?: string;
}

export interface GitCheckoutParams extends GitWorkspaceParams {
  branch: string;
}

export interface GitCommitParams extends GitWorkspaceParams {
  message: string;
}

export interface GitLogParams extends GitWorkspaceParams {
  limit?: number;
}

export interface GitDiscardParams extends GitWorkspaceParams {
  path: string;
}

export const GIT_METHODS = {
  status: 'git.status',
  diff: 'git.diff',
  branches: 'git.branches',
  checkout: 'git.checkout',
  commit: 'git.commit',
  log: 'git.log',
  discard: 'git.discard',
} as const;

export const GIT_UPDATED_EVENT = 'git.updated';

export interface GitUpdatedEvent {
  workspaceId: string;
  action: 'checkout' | 'commit' | 'discard';
  path?: string;
}

export interface DiffComment {
  id: string;
  path: string;
  line: number;
  side: 'old' | 'new';
  author: string;
  body: string;
  createdAt: string;
  resolved: boolean;
}

export const DEFAULT_GIT_WORKSPACE = 'default';

const HUNK_HEADER_PATTERN = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/;

export function parseHunkHeader(header: string): HunkRange | null {
  const match = HUNK_HEADER_PATTERN.exec(header.trim());
  if (!match) return null;
  return {
    oldStart: Number(match[1]),
    oldLines: match[2] === undefined ? 1 : Number(match[2]),
    newStart: Number(match[3]),
    newLines: match[4] === undefined ? 1 : Number(match[4]),
    context: (match[5] ?? '').trim(),
  };
}

export function parseUnifiedDiff(unified: string): DiffHunk[] {
  const lines = unified.replace(/\r\n/g, '\n').split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const raw of lines) {
    if (raw.startsWith('@@')) {
      const range = parseHunkHeader(raw);
      if (!range) continue;
      current = {
        header: raw,
        lines: [],
        oldStart: range.oldStart,
        oldLines: range.oldLines,
        newStart: range.newStart,
        newLines: range.newLines,
      };
      hunks.push(current);
      oldLine = range.oldStart;
      newLine = range.newStart;
      continue;
    }
    if (!current) continue;
    if (raw.startsWith('\\')) continue;

    const marker = raw.charAt(0);
    if (marker === '+') {
      current.lines.push({ type: 'add', text: raw.slice(1), newNumber: newLine });
      newLine += 1;
    } else if (marker === '-') {
      current.lines.push({ type: 'del', text: raw.slice(1), oldNumber: oldLine });
      oldLine += 1;
    } else if (marker === ' ' || raw === '') {
      current.lines.push({ type: 'ctx', text: marker === ' ' ? raw.slice(1) : '', oldNumber: oldLine, newNumber: newLine });
      oldLine += 1;
      newLine += 1;
    }
  }
  return hunks;
}

export function countDiffLines(hunks: DiffHunk[]): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const hunk of hunks) {
    for (const line of hunk.lines) {
      if (line.type === 'add') additions += 1;
      else if (line.type === 'del') deletions += 1;
    }
  }
  return { additions, deletions };
}

export function flattenDiffHunk(hunk: DiffHunk): DiffLine[] {
  return [{ type: 'hunk', text: hunk.header }, ...hunk.lines];
}
