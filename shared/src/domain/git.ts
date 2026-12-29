export const GIT_COMMANDS = {
  getGitStatus: 'get_git_status',
  getBranches: 'get_branches',
  getWorkspaceChanges: 'get_workspace_changes',
  getWorkspaceChangesSummary: 'get_workspace_changes_summary',
  subscribeWorkspaceChanges: 'subscribe_workspace_changes',
  unsubscribeWorkspaceChanges: 'unsubscribe_workspace_changes',
  getDiffDocumentManifest: 'get_diff_document_manifest',
  getDiffDocumentRows: 'get_diff_document_rows',
  eagerLoadDiffDocumentRows: 'eager_load_diff_document_rows',
  searchDiffDocument: 'search_diff_document',
  resolveDiffAnchor: 'resolve_diff_anchor',
  getExpandedDiffHunk: 'get_expanded_diff_hunk',
  getWorkspaceFileDiff: 'get_workspace_file_diff',
  commitWorkspaceBranch: 'commit_workspace_branch',
  commitWorkspaceFiles: 'commit_workspace_files',
  pushWorkspaceBranch: 'push_workspace_branch',
  pullWorkspaceBranch: 'pull_workspace_branch',
  checkWorkspaceSafety: 'check_workspace_safety',
  listWorkspaceCommits: 'list_workspace_commits',
  getInlineReviewComments: 'get_inline_review_comments',
  saveInlineReviewComment: 'save_inline_review_comment',
  deleteInlineReviewComment: 'delete_inline_review_comment',
  discardWorkspaceFileDraft: 'discard_workspace_file_draft',
  discardAllWorkspaceFileDrafts: 'discard_all_workspace_file_drafts',
  status: 'git.status',
  changes: 'git.changes',
  diff: 'git.diff',
  branches: 'git.branches',
  checkout: 'git.checkout',
  commit: 'git.commit',
  log: 'git.log',
  discard: 'git.discard',
  stage: 'git.stage',
} as const;

export type GitCommandType = (typeof GIT_COMMANDS)[keyof typeof GIT_COMMANDS];

export type GitFileStatus =
  | 'modified'
  | 'added'
  | 'deleted'
  | 'renamed'
  | 'untracked'
  | 'conflict'
  | 'copied'
  | 'changed';

export type GitChangeMode = 'branch' | 'uncommitted' | 'lastcommit' | 'conflicts' | 'all' | 'commit';

export type DiffSign = '+' | '-' | ' ';

export interface GitFileChange {
  path: string;
  status: GitFileStatus;
  oldPath?: string;
  additions: number;
  deletions: number;
}

export interface GitDiffStats {
  filesChanged: number;
  insertions: number;
  deletions: number;
}

export interface GitOperationState {
  type: string;
  operationId?: string;
}

export interface GitStatus {
  isClean: boolean;
  currentBranch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  operation: GitOperationState | null;
  operationId: string | null;
  conflictPaths: string[];
  hasUncommittedChanges: boolean;
  hasUnpushedCommits: boolean;
  files: GitFileChange[];
}

export interface GitBranch {
  name: string;
  current: boolean;
  remote: boolean;
  isDefault: boolean;
  sha: string;
}

export interface GitCommit {
  sha: string;
  message: string;
  summary: string;
  author: string;
  authorEmail: string;
  date: string;
  parents: string[];
  filesChanged: number;
  additions: number;
  deletions: number;
}

export interface DiffLine {
  kind: 'context' | 'addition' | 'deletion';
  sign: DiffSign;
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  section?: string;
  lines: DiffLine[];
}

export interface ParsedFileDiff {
  oldPath: string;
  newPath: string;
  hunks: DiffHunk[];
  additions: number;
  deletions: number;
}

export interface DiffRow {
  row_index: number;
  kind: 'code_line' | 'hunk_header' | 'file_header';
  old_line: number | null;
  new_line: number | null;
  sign: DiffSign | null;
  text: string;
  file_path?: string;
}

export interface DiffDocumentFile {
  path: string;
  status: GitFileStatus;
  old_path?: string | null;
  row_start: number;
  row_end: number;
  additions: number;
  deletions: number;
  max_old_line: number;
  max_new_line: number;
}

export interface DiffDocumentStats {
  files_changed: number;
  insertions: number;
  deletions: number;
}

export interface DiffInitialRows {
  row_start: number;
  row_end: number;
  rows: DiffRow[];
}

export interface DiffDocumentManifest {
  workspace_id: string;
  mode: GitChangeMode;
  document_id: string;
  revision_token: string;
  commit_sha?: string;
  partial: boolean;
  total_rows: number;
  chunk_size: number;
  generated_at: string;
  files: DiffDocumentFile[];
  stats: DiffDocumentStats;
  expansion_ref: null;
  dynamic_blocks: unknown[];
  initial_rows?: DiffInitialRows;
}

export interface DiffDocumentRowsResponse {
  document_id: string;
  row_start: number;
  row_end: number;
  rows: DiffRow[];
  total_rows: number;
}

export interface DiffSearchMatch {
  row_index: number;
  file_path?: string;
  start: number;
  end: number;
  text: string;
}

export interface DiffSearchResult {
  request_id?: string;
  document_id: string;
  query: string;
  total_matches: number;
  matches: DiffSearchMatch[];
}

export interface DiffAnchorResolution {
  document_id: string;
  anchor_key: string;
  row_index: number;
  row_start: number;
  row_end: number;
  total_rows: number;
}

export interface WorkspaceChangesResult {
  workspace_id: string;
  mode: GitChangeMode;
  baseBranch: string;
  changes: GitFileChange[];
  stats: GitDiffStats;
  result?: { Ok: { baseBranch: string; changes: GitFileChange[]; stats: GitDiffStats } };
}

export interface WorkspaceChangesSummaryResult {
  workspace_id: string;
  mode: GitChangeMode;
  status: 'ready' | 'loading' | 'error';
  stats: GitDiffStats;
  changes: GitFileChange[];
  generated_at: string;
}

export interface WorkspaceFileDiff {
  workspace_id: string;
  path: string;
  status: GitFileStatus;
  old_path?: string | null;
  old_content?: string | null;
  new_content?: string | null;
  unified_diff?: string;
  error?: string;
}

export interface InlineReviewReply {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface InlineReviewComment {
  id: string;
  workspaceId: string;
  path: string;
  line: number;
  side?: 'old' | 'new';
  author: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
  resolved?: boolean;
  outdated?: boolean;
  isBot?: boolean;
  replies?: InlineReviewReply[];
}

export interface CommitWorkspaceResult {
  success: boolean;
  workspace_id?: string;
  commit?: GitCommit;
  status?: GitStatus;
  error?: string;
}

export interface GitDiffResult {
  workspace_id: string;
  path: string | null;
  staged: boolean;
  unified_diff: string;
  files: ParsedFileDiff[];
  additions: number;
  deletions: number;
  binary: boolean;
  isEmpty: boolean;
}

export interface GitChangesResult {
  workspace_id: string;
  mode: GitChangeMode;
  baseBranch: string;
  changes: GitFileChange[];
  stats: GitDiffStats;
}

export interface GitBranchesResult {
  workspace_id: string;
  branches: GitBranch[];
  default_branch: string;
  current_branch: string;
}

export interface GitCheckoutResult {
  workspace_id: string;
  branch: string;
  previous: string | null;
  created: boolean;
  status: GitStatus;
}

export interface GitStageResult {
  workspace_id: string;
  staged: boolean;
  paths: string[];
  status: GitStatus;
}

export interface GitDiscardResult {
  workspace_id: string;
  path: string | null;
  discarded: string[];
  status: GitStatus;
}

export interface GitLogResult {
  workspace_id: string;
  commits: GitCommit[];
}

export function splitLines(text: string): string[] {
  if (text === '') return [];
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

type DiffOp = 'equal' | 'delete' | 'insert';

function diffOps(original: string[], modified: string[], compare: (a: string, b: string) => boolean): DiffOp[] {
  let prefix = 0;
  while (prefix < original.length && prefix < modified.length && compare(original[prefix]!, modified[prefix]!)) prefix += 1;
  let suffix = 0;
  while (
    suffix < original.length - prefix &&
    suffix < modified.length - prefix &&
    compare(original[original.length - 1 - suffix]!, modified[modified.length - 1 - suffix]!)
  ) {
    suffix += 1;
  }

  const a = original.slice(prefix, original.length - suffix);
  const b = modified.slice(prefix, modified.length - suffix);
  const ops: DiffOp[] = [];
  for (let i = 0; i < prefix; i += 1) ops.push('equal');

  if (a.length === 0) {
    for (let j = 0; j < b.length; j += 1) ops.push('insert');
  } else if (b.length === 0) {
    for (let i = 0; i < a.length; i += 1) ops.push('delete');
  } else if (a.length * b.length > 4_000_000) {
    for (let i = 0; i < a.length; i += 1) ops.push('delete');
    for (let j = 0; j < b.length; j += 1) ops.push('insert');
  } else {
    const rows = a.length + 1;
    const cols = b.length + 1;
    const lcs = new Uint32Array(rows * cols);
    for (let i = a.length - 1; i >= 0; i -= 1) {
      for (let j = b.length - 1; j >= 0; j -= 1) {
        lcs[i * cols + j] = compare(a[i]!, b[j]!)
          ? lcs[(i + 1) * cols + (j + 1)]! + 1
          : Math.max(lcs[(i + 1) * cols + j]!, lcs[i * cols + (j + 1)]!);
      }
    }
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      if (compare(a[i]!, b[j]!)) {
        ops.push('equal');
        i += 1;
        j += 1;
      } else if (lcs[(i + 1) * cols + j]! >= lcs[i * cols + (j + 1)]!) {
        ops.push('delete');
        i += 1;
      } else {
        ops.push('insert');
        j += 1;
      }
    }
    while (i < a.length) {
      ops.push('delete');
      i += 1;
    }
    while (j < b.length) {
      ops.push('insert');
      j += 1;
    }
  }

  for (let i = 0; i < suffix; i += 1) ops.push('equal');
  return ops;
}

export interface LineDiffOptions {
  oldStartLine?: number;
  newStartLine?: number;
  ignoreWhitespace?: boolean;
}

export function computeLineDiff(original: string, modified: string, options: LineDiffOptions = {}): DiffLine[] {
  const a = splitLines(original);
  const b = splitLines(modified);
  const ignoreWhitespace = options.ignoreWhitespace === true;
  const compare = ignoreWhitespace
    ? (x: string, y: string) => x.replace(/\s+$/, '') === y.replace(/\s+$/, '')
    : (x: string, y: string) => x === y;
  const ops = diffOps(a, b, compare);
  let oldLine = options.oldStartLine ?? 1;
  let newLine = options.newStartLine ?? 1;
  let oldIndex = 0;
  let newIndex = 0;
  const result: DiffLine[] = [];
  for (const op of ops) {
    if (op === 'equal') {
      result.push({ kind: 'context', sign: ' ', text: a[oldIndex]!, oldLine, newLine });
      oldIndex += 1;
      newIndex += 1;
      oldLine += 1;
      newLine += 1;
    } else if (op === 'delete') {
      result.push({ kind: 'deletion', sign: '-', text: a[oldIndex]!, oldLine, newLine: null });
      oldIndex += 1;
      oldLine += 1;
    } else {
      result.push({ kind: 'addition', sign: '+', text: b[newIndex]!, oldLine: null, newLine });
      newIndex += 1;
      newLine += 1;
    }
  }
  return result;
}

function lineBefore(lines: DiffLine[], index: number, field: 'oldLine' | 'newLine'): number {
  for (let i = Math.min(index, lines.length) - 1; i >= 0; i -= 1) {
    const value = lines[i]![field];
    if (value != null) return value;
  }
  return 0;
}

export function formatRange(start: number, count: number): string {
  return count === 1 ? String(start) : `${start},${count}`;
}

export function buildHunks(lines: DiffLine[], contextLines = 3): DiffHunk[] {
  const changed: number[] = [];
  lines.forEach((line, index) => {
    if (line.kind !== 'context') changed.push(index);
  });
  if (changed.length === 0) return [];

  const context = Math.max(0, Math.floor(contextLines));
  const groups: Array<{ first: number; last: number }> = [];
  for (const index of changed) {
    const last = groups[groups.length - 1];
    if (last && index - last.last <= context * 2 + 1) last.last = index;
    else groups.push({ first: index, last: index });
  }

  return groups.map((group) => {
    const start = Math.max(0, group.first - context);
    const end = Math.min(lines.length, group.last + context + 1);
    const slice = lines.slice(start, end);
    const oldCount = slice.filter((line) => line.oldLine != null).length;
    const newCount = slice.filter((line) => line.newLine != null).length;
    const firstWithOld = slice.find((line) => line.oldLine != null);
    const firstWithNew = slice.find((line) => line.newLine != null);
    const oldStart = firstWithOld?.oldLine ?? lineBefore(lines, start, 'oldLine');
    const newStart = firstWithNew?.newLine ?? lineBefore(lines, start, 'newLine');
    const header = `@@ -${formatRange(oldStart, oldCount)} +${formatRange(newStart, newCount)} @@`;
    return {
      header,
      oldStart,
      oldLines: oldCount,
      newStart,
      newLines: newCount,
      lines: slice,
    };
  });
}

export interface ParsedHunkHeader {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  section?: string;
}

export function parseHunkHeader(header: string): ParsedHunkHeader | null {
  const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(header.trim());
  if (!match) return null;
  const section = match[5]?.trim();
  return {
    oldStart: Number(match[1]),
    oldLines: match[2] == null ? 1 : Number(match[2]),
    newStart: Number(match[3]),
    newLines: match[4] == null ? 1 : Number(match[4]),
    ...(section ? { section } : {}),
  };
}

export interface BuildUnifiedDiffOptions {
  contextLines?: number;
  oldPath?: string;
  newPath?: string;
  ignoreWhitespace?: boolean;
}

export function buildUnifiedDiff(original: string, modified: string, options: BuildUnifiedDiffOptions = {}): string {
  if (original === modified) return '';
  const oldPath = options.oldPath ?? 'file';
  const newPath = options.newPath ?? oldPath;
  const lines = computeLineDiff(original, modified, { ignoreWhitespace: options.ignoreWhitespace });
  const hunks = buildHunks(lines, options.contextLines ?? 3);
  const header: string[] = [`diff --git a/${oldPath} b/${newPath}`];
  if (original === '') header.push('new file mode 100644');
  if (modified === '') header.push('deleted file mode 100644');
  header.push(original === '' ? '--- /dev/null' : `--- a/${oldPath}`);
  header.push(modified === '' ? '+++ /dev/null' : `+++ b/${newPath}`);
  const body: string[] = [];
  for (const hunk of hunks) {
    body.push(hunk.header);
    for (const line of hunk.lines) body.push(`${line.sign}${line.text}`);
  }
  return body.length > 0 ? `${[...header, ...body].join('\n')}\n` : '';
}

function parseDiffPathToken(raw: string): string {
  let token = raw.trim();
  if (token.startsWith('"')) {
    const end = token.indexOf('"', 1);
    token = end > 0 ? token.slice(1, end) : token.slice(1);
    token = token.replace(/\\(["\\])/g, '$1');
  } else {
    const tab = token.indexOf('\t');
    if (tab >= 0) token = token.slice(0, tab);
  }
  token = token.trim();
  if (token === '/dev/null') return '';
  if (token.startsWith('a/') || token.startsWith('b/')) return token.slice(2);
  return token;
}

export function parseUnifiedDiff(patch: string): ParsedFileDiff[] {
  const rawLines = patch.replace(/\r\n?/g, '\n').split('\n');
  if (rawLines[rawLines.length - 1] === '') rawLines.pop();
  const files: ParsedFileDiff[] = [];
  let current: ParsedFileDiff | null = null;
  let sawHunk = false;

  const ensureFile = (): ParsedFileDiff => {
    if (!current) {
      current = { oldPath: '', newPath: '', hunks: [], additions: 0, deletions: 0 };
      files.push(current);
    }
    return current;
  };

  let index = 0;
  while (index < rawLines.length) {
    const line = rawLines[index]!;
    if (line.startsWith('diff --git ')) {
      const match = /^diff --git ("?a\/.+?"?) ("?b\/.+?"?)$/.exec(line);
      const oldPath = match ? parseDiffPathToken(match[1]!) : '';
      const newPath = match ? parseDiffPathToken(match[2]!) : '';
      current = { oldPath, newPath, hunks: [], additions: 0, deletions: 0 };
      files.push(current);
      sawHunk = false;
      index += 1;
      continue;
    }
    if (line.startsWith('--- ')) {
      if (!current || sawHunk) {
        current = { oldPath: '', newPath: '', hunks: [], additions: 0, deletions: 0 };
        files.push(current);
        sawHunk = false;
      }
      current.oldPath = parseDiffPathToken(line.slice(4));
      index += 1;
      continue;
    }
    if (line.startsWith('+++ ')) {
      const file = ensureFile();
      file.newPath = parseDiffPathToken(line.slice(4));
      index += 1;
      continue;
    }
    const parsed = line.startsWith('@@') ? parseHunkHeader(line) : null;
    if (parsed) {
      const file = ensureFile();
      sawHunk = true;
      const hunk: DiffHunk = {
        header: line,
        oldStart: parsed.oldStart,
        oldLines: parsed.oldLines,
        newStart: parsed.newStart,
        newLines: parsed.newLines,
        ...(parsed.section ? { section: parsed.section } : {}),
        lines: [],
      };
      let oldRemaining = parsed.oldLines;
      let newRemaining = parsed.newLines;
      let oldLine = parsed.oldStart;
      let newLine = parsed.newStart;
      index += 1;
      while (index < rawLines.length && (oldRemaining > 0 || newRemaining > 0)) {
        const bodyLine = rawLines[index]!;
        if (bodyLine.startsWith('\\')) {
          index += 1;
          continue;
        }
        const sign = bodyLine.length === 0 ? ' ' : bodyLine[0];
        const text = bodyLine.length === 0 ? '' : bodyLine.slice(1);
        if (sign === '+') {
          if (newRemaining <= 0) break;
          hunk.lines.push({ kind: 'addition', sign: '+', text, oldLine: null, newLine });
          file.additions += 1;
          newLine += 1;
          newRemaining -= 1;
        } else if (sign === '-') {
          if (oldRemaining <= 0) break;
          hunk.lines.push({ kind: 'deletion', sign: '-', text, oldLine, newLine: null });
          file.deletions += 1;
          oldLine += 1;
          oldRemaining -= 1;
        } else if (sign === ' ') {
          hunk.lines.push({ kind: 'context', sign: ' ', text, oldLine, newLine });
          oldLine += 1;
          newLine += 1;
          oldRemaining -= 1;
          newRemaining -= 1;
        } else {
          break;
        }
        index += 1;
      }
      file.hunks.push(hunk);
      continue;
    }
    if (line.startsWith('diff --cc ') || line.startsWith('diff --combined ')) {
      current = { oldPath: '', newPath: '', hunks: [], additions: 0, deletions: 0 };
      files.push(current);
      sawHunk = false;
    }
    index += 1;
  }

  return files;
}

export interface DiffPatchDocument {
  files: DiffDocumentFile[];
  rows: DiffRow[];
  stats: DiffDocumentStats;
}

/**
 * Turns a raw unified diff (for example `git diff` output) into the row/file contract
 * consumed by DiffSurface, keeping git's own hunk boundaries and line numbers.
 */
export function buildDiffDocumentFromPatch(patch: string, statuses: Record<string, GitFileStatus> = {}): DiffPatchDocument {
  const parsed = parseUnifiedDiff(patch);
  const rows: DiffRow[] = [];
  const files: DiffDocumentFile[] = [];
  let insertions = 0;
  let deletions = 0;
  for (const file of parsed) {
    const path = file.newPath || file.oldPath;
    if (!path) continue;
    const rowStart = rows.length;
    let maxOld = 0;
    let maxNew = 0;
    for (const hunk of file.hunks) {
      rows.push({
        row_index: rows.length,
        kind: 'hunk_header',
        old_line: null,
        new_line: null,
        sign: null,
        text: hunk.header,
        file_path: path,
      });
      for (const line of hunk.lines) {
        rows.push({
          row_index: rows.length,
          kind: 'code_line',
          old_line: line.oldLine,
          new_line: line.newLine,
          sign: line.sign,
          text: line.text,
          file_path: path,
        });
        if (line.oldLine != null && line.oldLine > maxOld) maxOld = line.oldLine;
        if (line.newLine != null && line.newLine > maxNew) maxNew = line.newLine;
      }
      maxOld = Math.max(maxOld, hunk.oldStart + hunk.oldLines - 1);
      maxNew = Math.max(maxNew, hunk.newStart + hunk.newLines - 1);
    }
    const derivedStatus: GitFileStatus = file.oldPath === '' ? 'added' : file.newPath === '' ? 'deleted' : 'modified';
    const status = statuses[path] ?? statuses[file.oldPath] ?? derivedStatus;
    files.push({
      path,
      status,
      old_path: file.oldPath && file.oldPath !== path ? file.oldPath : null,
      row_start: rowStart,
      row_end: rows.length,
      additions: file.additions,
      deletions: file.deletions,
      max_old_line: Math.max(0, maxOld),
      max_new_line: Math.max(0, maxNew),
    });
    insertions += file.additions;
    deletions += file.deletions;
  }
  return {
    files,
    rows,
    stats: { files_changed: files.length, insertions, deletions },
  };
}

export interface DiffStats {
  additions: number;
  deletions: number;
}

export function diffStats(original: string, modified: string, ignoreWhitespace = false): DiffStats {
  const lines = computeLineDiff(original, modified, { ignoreWhitespace });
  let additions = 0;
  let deletions = 0;
  for (const line of lines) {
    if (line.kind === 'addition') additions += 1;
    else if (line.kind === 'deletion') deletions += 1;
  }
  return { additions, deletions };
}

export interface BuildDiffRowsOptions {
  contextLines?: number;
  startRowIndex?: number;
  ignoreWhitespace?: boolean;
}

export function buildDiffRowsForFile(filePath: string, original: string, modified: string, options: BuildDiffRowsOptions = {}): DiffRow[] {
  const lines = computeLineDiff(original, modified, { ignoreWhitespace: options.ignoreWhitespace });
  const hunks = buildHunks(lines, options.contextLines ?? 3);
  let rowIndex = options.startRowIndex ?? 0;
  const rows: DiffRow[] = [];
  for (const hunk of hunks) {
    rows.push({
      row_index: rowIndex,
      kind: 'hunk_header',
      old_line: null,
      new_line: null,
      sign: null,
      text: hunk.header,
      file_path: filePath,
    });
    rowIndex += 1;
    for (const line of hunk.lines) {
      rows.push({
        row_index: rowIndex,
        kind: 'code_line',
        old_line: line.oldLine,
        new_line: line.newLine,
        sign: line.sign,
        text: line.text,
        file_path: filePath,
      });
      rowIndex += 1;
    }
  }
  return rows;
}

export function maxLineNumber(text: string): number {
  return splitLines(text).length;
}

export function summarizeStats(changes: GitFileChange[]): GitDiffStats {
  let insertions = 0;
  let deletions = 0;
  for (const change of changes) {
    insertions += change.additions;
    deletions += change.deletions;
  }
  return { filesChanged: changes.length, insertions, deletions };
}

export function hashText(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const base = (hash >>> 0).toString(16).padStart(8, '0');
  return base.repeat(5).slice(0, 40);
}
