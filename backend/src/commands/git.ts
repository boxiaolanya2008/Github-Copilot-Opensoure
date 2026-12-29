import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import {
  GIT_COMMANDS,
  buildDiffRowsForFile,
  buildUnifiedDiff,
  diffStats,
  hashText,
  maxLineNumber,
  summarizeStats,
  type CommitWorkspaceResult,
  type DiffAnchorResolution,
  type DiffDocumentFile,
  type DiffDocumentManifest,
  type DiffDocumentRowsResponse,
  type DiffRow,
  type DiffSearchMatch,
  type DiffSearchResult,
  type GitBranch,
  type GitChangeMode,
  type GitCommit,
  type GitFileChange,
  type GitFileStatus,
  type GitOperationState,
  type GitStatus,
  type InlineReviewComment,
  type InlineReviewReply,
  type WorkspaceChangesResult,
  type WorkspaceChangesSummaryResult,
  type WorkspaceFileDiff,
} from '../../../shared/src/domain/git';

const WORKSPACE_COLLECTION = 'git_workspaces';
const DOCUMENT_COLLECTION = 'git_documents';
const CHUNK_SIZE = 200;

interface StoredChangeFile {
  path: string;
  status: GitFileStatus;
  oldPath?: string;
  oldContent: string;
  newContent: string;
  uncommitted: boolean;
  lastCommit: boolean;
}

interface StoredWorkspaceGit {
  workspaceId: string;
  repository: string;
  baseBranch: string;
  currentBranch: string;
  upstream: string;
  ahead: number;
  behind: number;
  operation: GitOperationState | null;
  operationId: string | null;
  conflictPaths: string[];
  files: StoredChangeFile[];
  commits: GitCommit[];
  branches: GitBranch[];
  reviewComments: InlineReviewComment[];
  reviewedFiles: string[];
  updatedAt: string;
}

interface StoredDiffDocument {
  manifest: DiffDocumentManifest;
  rows: DiffRow[];
}

export interface GitCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function commandError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function readRecord<T>(db: DatabaseSync, collection: string, id: string): T | null {
  const row = db.prepare('SELECT data FROM records WHERE collection = ? AND id = ?').get(collection, id) as { data: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.data) as T;
  } catch {
    return null;
  }
}

function writeRecord(db: DatabaseSync, collection: string, id: string, value: unknown): void {
  db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  ).run(collection, id, JSON.stringify(value), new Date().toISOString());
}

function text(lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

function createDemoFiles(): StoredChangeFile[] {
  const diffRendererOld = text([
    "import { formatRange } from './format';",
    '',
    'export interface RenderedRow {',
    '  oldLine: number | null;',
    '  newLine: number | null;',
    "  sign: '+' | '-' | ' ';",
    '  text: string;',
    '}',
    '',
    'export function renderHunk(rows: RenderedRow[], contextLines: number): string[] {',
    '  const lines: string[] = [];',
    '  for (const row of rows) {',
    "    if (row.sign === ' ') {",
    '      lines.push(` ${row.text}`);',
    '      continue;',
    '    }',
    '    lines.push(`${row.sign}${row.text}`);',
    '  }',
    '  return lines;',
    '}',
    '',
    'export function hunkHeader(oldStart: number, oldLines: number, newStart: number, newLines: number): string {',
    '  return `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`;',
    '}',
  ]);

  const diffRendererNew = text([
    "import { formatRange } from './format';",
    '',
    'export interface RenderedRow {',
    '  oldLine: number | null;',
    '  newLine: number | null;',
    "  sign: '+' | '-' | ' ';",
    '  text: string;',
    '  filePath: string;',
    '}',
    '',
    'export function renderHunk(rows: RenderedRow[], contextLines: number): string[] {',
    '  const lines: string[] = [];',
    '  for (const row of rows) {',
    "    if (row.sign === ' ') {",
    '      lines.push(` ${row.text}`);',
    '      continue;',
    '    }',
    '    lines.push(`${row.sign}${row.text}`);',
    '  }',
    '  return lines;',
    '}',
    '',
    'export function hunkHeader(oldStart: number, oldLines: number, newStart: number, newLines: number): string {',
    '  return `@@ -${formatRange(oldStart, oldLines)} +${formatRange(newStart, newLines)} @@`;',
    '}',
    '',
    'export function collapseContext(rows: RenderedRow[], contextLines: number): RenderedRow[] {',
    "  return rows.filter((row) => row.sign !== ' ' || contextLines > 0);",
    '}',
  ]);

  const diffViewerNew = text([
    "import type { DiffRow } from '@shared/domain/git';",
    '',
    'export interface DiffViewerProps {',
    '  workspaceId?: string;',
    '  path?: string;',
    '}',
    '',
    'export function DiffViewer({ workspaceId = "demo", path }: DiffViewerProps) {',
    '  const rows: DiffRow[] = [];',
    '  return (',
    '    <div className="diff-surface-v4" data-testid="diff-surface-v4">',
    '      {rows.map((row) => (',
    '        <div key={row.row_index} className="diff-row diff-row-code diff-row-ctx">',
    '          <span className="diff-cell diff-cell-text">{row.text}</span>',
    '        </div>',
    '      ))}',
    '    </div>',
    '  );',
    '}',
  ]);

  const legacyParseOld = text([
    'export function parsePatch(input: string): string[][] {',
    "  return input.split('\\n').filter((line) => line.startsWith('+') || line.startsWith('-'));",
    '}',
    '',
    'export function patchLineCount(input: string): number {',
    "  return input.split('\\n').length;",
    '}',
  ]);

  const readmeOld = text([
    '# Hello World',
    '',
    'A minimal repository used to exercise the Copilot desktop diff surface.',
    '',
    '## Getting started',
    '',
    '1. Install dependencies with `npm install`.',
    '2. Run the test suite with `npm test`.',
  ]);

  const readmeNew = text([
    '# Hello World',
    '',
    'A minimal repository used to exercise the Copilot desktop diff surface.',
    '',
    '## Getting started',
    '',
    '1. Install dependencies with `npm install`.',
    '2. Run the test suite with `npm test`.',
    '',
    '## Diff viewer',
    '',
    'The workspace changes view renders unified diffs grouped by file with hunk folding,',
    'inline review comments and a horizontal scrollbar for long lines.',
  ]);

  const parseOld = text([
    "export type PatchLine = '+' | '-' | ' ';",
    '',
    'export function classifyLine(line: string): PatchLine {',
    "  if (line.startsWith('+') && !line.startsWith('+++')) return '+';",
    "  if (line.startsWith('-') && !line.startsWith('---')) return '-';",
    "  return ' ';",
    '}',
  ]);

  const parseNew = text([
    "export type PatchSign = '+' | '-' | ' ';",
    '',
    'export interface ParsedLine {',
    '  sign: PatchSign;',
    '  content: string;',
    '}',
    '',
    'export function classifyLine(line: string): PatchSign {',
    "  if (line.startsWith('+') && !line.startsWith('+++')) return '+';",
    "  if (line.startsWith('-') && !line.startsWith('---')) return '-';",
    "  return ' ';",
    '}',
    '',
    'export function parseLine(line: string): ParsedLine {',
    '  return { sign: classifyLine(line), content: line.slice(1) };',
    '}',
  ]);

  return [
    {
      path: 'src/lib/diffRenderer.ts',
      status: 'modified',
      oldContent: diffRendererOld,
      newContent: diffRendererNew,
      uncommitted: true,
      lastCommit: false,
    },
    {
      path: 'src/components/DiffViewer.tsx',
      status: 'added',
      oldContent: '',
      newContent: diffViewerNew,
      uncommitted: true,
      lastCommit: false,
    },
    {
      path: 'src/legacy/parsePatch.ts',
      status: 'deleted',
      oldContent: legacyParseOld,
      newContent: '',
      uncommitted: false,
      lastCommit: true,
    },
    {
      path: 'src/utils/diffParser.ts',
      status: 'renamed',
      oldPath: 'src/utils/parseDiff.ts',
      oldContent: parseOld,
      newContent: parseNew,
      uncommitted: true,
      lastCommit: false,
    },
    {
      path: 'README.md',
      status: 'modified',
      oldContent: readmeOld,
      newContent: readmeNew,
      uncommitted: false,
      lastCommit: true,
    },
  ];
}

function createDemoWorkspace(workspaceId: string): StoredWorkspaceGit {
  const now = Date.now();
  const files = createDemoFiles();
  const lastCommitFiles = files.filter((file) => file.lastCommit);
  const lastStats = summarizeStats(
    lastCommitFiles.map((file) => {
      const stats = diffStats(file.oldContent, file.newContent);
      return { path: file.path, status: file.status, additions: stats.additions, deletions: stats.deletions };
    }),
  );
  const headSha = hashText(`head:${workspaceId}`);
  const parentSha = hashText(`parent:${workspaceId}`);
  const rootSha = hashText(`root:${workspaceId}`);
  const commits: GitCommit[] = [
    {
      sha: headSha,
      message: 'Add diff viewer surface',
      summary: 'Add diff viewer surface',
      author: 'Mona Lisa',
      authorEmail: 'mona@github.com',
      date: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      parents: [parentSha],
      filesChanged: lastStats.filesChanged,
      additions: lastStats.insertions,
      deletions: lastStats.deletions,
    },
    {
      sha: parentSha,
      message: 'Refactor diff renderer',
      summary: 'Refactor diff renderer',
      author: 'Mona Lisa',
      authorEmail: 'mona@github.com',
      date: new Date(now - 26 * 60 * 60 * 1000).toISOString(),
      parents: [rootSha],
      filesChanged: 1,
      additions: 12,
      deletions: 8,
    },
    {
      sha: rootSha,
      message: 'Initial commit',
      summary: 'Initial commit',
      author: 'Mona Lisa',
      authorEmail: 'mona@github.com',
      date: new Date(now - 72 * 60 * 60 * 1000).toISOString(),
      parents: [],
      filesChanged: 3,
      additions: 64,
      deletions: 0,
    },
  ];

  const branches: GitBranch[] = [
    { name: 'main', current: false, remote: false, isDefault: true, sha: parentSha },
    { name: 'feature/diff-viewer', current: true, remote: false, isDefault: false, sha: headSha },
    { name: 'fix/scrollbar', current: false, remote: false, isDefault: false, sha: parentSha },
    { name: 'origin/main', current: false, remote: true, isDefault: true, sha: parentSha },
  ];

  const reviewComments: InlineReviewComment[] = [
    {
      id: 'review-comment-1',
      workspaceId,
      path: 'src/lib/diffRenderer.ts',
      line: 28,
      side: 'new',
      author: 'mona',
      body: 'Should `contextLines` clamp to at least 0 before filtering rows?',
      createdAt: new Date(now - 50 * 60 * 1000).toISOString(),
      resolved: false,
      isBot: false,
      replies: [],
    },
    {
      id: 'review-comment-2',
      workspaceId,
      path: 'src/components/DiffViewer.tsx',
      line: 9,
      side: 'new',
      author: 'copilot-pull-request-reviewer',
      body: 'Consider memoizing the rendered rows when the manifest revision token is unchanged.',
      createdAt: new Date(now - 35 * 60 * 1000).toISOString(),
      resolved: false,
      isBot: true,
      replies: [],
    },
  ];

  return {
    workspaceId,
    repository: 'octocat/hello-world',
    baseBranch: 'main',
    currentBranch: 'feature/diff-viewer',
    upstream: 'origin/feature/diff-viewer',
    ahead: 2,
    behind: 0,
    operation: null,
    operationId: null,
    conflictPaths: [],
    files,
    commits,
    branches,
    reviewComments,
    reviewedFiles: [],
    updatedAt: new Date(now).toISOString(),
  };
}

function loadWorkspace(db: DatabaseSync, workspaceId: string): StoredWorkspaceGit {
  const existing = readRecord<StoredWorkspaceGit>(db, WORKSPACE_COLLECTION, workspaceId);
  if (existing) return existing;
  const seeded = createDemoWorkspace(workspaceId);
  writeRecord(db, WORKSPACE_COLLECTION, workspaceId, seeded);
  return seeded;
}

function saveWorkspace(db: DatabaseSync, workspace: StoredWorkspaceGit): void {
  workspace.updatedAt = new Date().toISOString();
  writeRecord(db, WORKSPACE_COLLECTION, workspace.workspaceId, workspace);
}

function normalizedMode(value: unknown): GitChangeMode {
  const mode = String(value ?? 'branch');
  if (mode === 'uncommitted' || mode === 'lastcommit' || mode === 'conflicts' || mode === 'all' || mode === 'commit') return mode;
  return 'branch';
}

function changeFromStored(file: StoredChangeFile, ignoreWhitespace = false): GitFileChange {
  const stats = diffStats(file.oldContent, file.newContent, ignoreWhitespace);
  return {
    path: file.path,
    status: file.status,
    ...(file.oldPath ? { oldPath: file.oldPath } : {}),
    additions: stats.additions,
    deletions: stats.deletions,
  };
}

function filesForMode(workspace: StoredWorkspaceGit, mode: GitChangeMode): StoredChangeFile[] {
  if (mode === 'uncommitted') return workspace.files.filter((file) => file.uncommitted);
  if (mode === 'lastcommit' || mode === 'commit') return workspace.files.filter((file) => file.lastCommit);
  if (mode === 'conflicts') return workspace.files.filter((file) => file.status === 'conflict' || workspace.conflictPaths.includes(file.path));
  return workspace.files;
}

function changesForMode(workspace: StoredWorkspaceGit, mode: GitChangeMode, ignoreWhitespace = false): GitFileChange[] {
  return filesForMode(workspace, mode).map((file) => changeFromStored(file, ignoreWhitespace));
}

function buildWorkspaceChanges(workspace: StoredWorkspaceGit, mode: GitChangeMode, ignoreWhitespace = false): WorkspaceChangesResult {
  const changes = changesForMode(workspace, mode, ignoreWhitespace);
  return {
    workspace_id: workspace.workspaceId,
    mode,
    baseBranch: workspace.baseBranch,
    changes,
    stats: summarizeStats(changes),
  };
}

function buildStatus(workspace: StoredWorkspaceGit): GitStatus {
  const uncommitted = workspace.files.filter((file) => file.uncommitted).map((file) => changeFromStored(file));
  const hasUncommittedChanges = uncommitted.length > 0;
  return {
    isClean: !hasUncommittedChanges && workspace.conflictPaths.length === 0 && workspace.operation == null,
    currentBranch: workspace.currentBranch,
    upstream: workspace.upstream,
    ahead: workspace.ahead,
    behind: workspace.behind,
    operation: workspace.operation,
    operationId: workspace.operationId,
    conflictPaths: workspace.conflictPaths,
    hasUncommittedChanges,
    hasUnpushedCommits: workspace.ahead > 0,
    files: uncommitted,
  };
}

function workspaceEvents(workspace: StoredWorkspaceGit): Array<Record<string, unknown>> {
  const status = buildStatus(workspace);
  const events: Array<Record<string, unknown>> = [
    { type: 'git_status_result', workspace_id: workspace.workspaceId, status },
  ];
  for (const mode of ['branch', 'uncommitted', 'lastcommit', 'all'] as GitChangeMode[]) {
    const payload = buildWorkspaceChanges(workspace, mode);
    events.push({
      type: 'workspace_changes',
      workspace_id: workspace.workspaceId,
      mode,
      result: { Ok: { baseBranch: payload.baseBranch, changes: payload.changes, stats: payload.stats } },
    });
  }
  return events;
}

function buildDocument(workspace: StoredWorkspaceGit, mode: GitChangeMode, commitSha: string | undefined, ignoreWhitespace: boolean): StoredDiffDocument {
  const modeFiles = filesForMode(workspace, mode);
  const files: DiffDocumentFile[] = [];
  let rows: DiffRow[] = [];
  let insertions = 0;
  let deletions = 0;
  for (const file of modeFiles) {
    const fileRows = buildDiffRowsForFile(file.path, file.oldContent, file.newContent, {
      contextLines: 3,
      startRowIndex: rows.length,
      ignoreWhitespace,
    });
    const stats = diffStats(file.oldContent, file.newContent, ignoreWhitespace);
    insertions += stats.additions;
    deletions += stats.deletions;
    files.push({
      path: file.path,
      status: file.status,
      old_path: file.oldPath ?? null,
      row_start: rows.length,
      row_end: rows.length + fileRows.length,
      additions: stats.additions,
      deletions: stats.deletions,
      max_old_line: maxLineNumber(file.oldContent),
      max_new_line: maxLineNumber(file.newContent),
    });
    rows = rows.concat(fileRows);
  }

  const revisionSource = [
    workspace.workspaceId,
    mode,
    commitSha ?? '',
    ...files.map((file) => `${file.path}:${file.status}:${file.old_path ?? ''}:${file.additions}:${file.deletions}`),
    ...rows.map((row) => `${row.row_index}:${row.sign ?? ''}:${row.text}`),
  ].join('\n');
  const revisionToken = hashText(revisionSource);
  const documentId = `doc-${hashText(`${workspace.workspaceId}:${mode}:${revisionToken}`).slice(0, 16)}`;
  const generatedAt = new Date().toISOString();
  const manifest: DiffDocumentManifest = {
    workspace_id: workspace.workspaceId,
    mode,
    document_id: documentId,
    revision_token: revisionToken,
    ...(commitSha ? { commit_sha: commitSha } : {}),
    partial: false,
    total_rows: rows.length,
    chunk_size: CHUNK_SIZE,
    generated_at: generatedAt,
    files,
    stats: { files_changed: files.length, insertions, deletions },
    expansion_ref: null,
    dynamic_blocks: [],
    initial_rows: {
      row_start: 0,
      row_end: Math.min(rows.length, CHUNK_SIZE),
      rows: rows.slice(0, CHUNK_SIZE),
    },
  };
  return { manifest, rows };
}

function loadDocument(db: DatabaseSync, documentId: unknown): StoredDiffDocument {
  const id = String(documentId ?? '');
  if (!id) throw commandError('Missing document_id.', 'invalid_params');
  const document = readRecord<StoredDiffDocument>(db, DOCUMENT_COLLECTION, id);
  if (!document) throw commandError('Unknown diff document.', 'not_found');
  return document;
}

function toRangeNumber(value: unknown, fallback: number): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : fallback;
}

function commitWorkspaceFiles(workspace: StoredWorkspaceGit, selectedPaths: string[] | null, message: string): CommitWorkspaceResult {
  const candidates = workspace.files.filter((file) => file.uncommitted && (selectedPaths == null || selectedPaths.includes(file.path)));
  if (candidates.length === 0) {
    return { success: false, error: 'No changes to commit.' };
  }
  const changes = candidates.map((file) => changeFromStored(file));
  const stats = summarizeStats(changes);
  const sha = hashText(`${workspace.workspaceId}:${message}:${Date.now()}:${candidates.map((file) => file.path).join(',')}`);
  const commit: GitCommit = {
    sha,
    message,
    summary: message.split('\n')[0] ?? message,
    author: 'Mona Lisa',
    authorEmail: 'mona@github.com',
    date: new Date().toISOString(),
    parents: workspace.commits[0] ? [workspace.commits[0].sha] : [],
    filesChanged: stats.filesChanged,
    additions: stats.insertions,
    deletions: stats.deletions,
  };
  for (const file of workspace.files) file.lastCommit = false;
  for (const file of workspace.files) {
    if (candidates.includes(file)) {
      file.uncommitted = false;
      file.lastCommit = true;
    }
  }
  workspace.commits.unshift(commit);
  workspace.ahead += 1;
  return { success: true, commit, status: buildStatus(workspace) };
}

export function registerCommands(registry: CommandRegistry, deps: GitCommandDeps): void {
  const { db, broadcast } = deps;

  const register = (type: string, handler: (params: Record<string, unknown>, ctx: { send: (payload: unknown) => void; broadcast: (payload: unknown) => void }) => unknown): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  const workspaceIdOf = (params: Record<string, unknown>): string => String(params.workspace_id ?? 'demo');

  register(GIT_COMMANDS.getGitStatus, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    return buildStatus(workspace);
  });

  register(GIT_COMMANDS.getBranches, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const query = typeof params.query === 'string' ? params.query.toLowerCase() : '';
    const branches = query ? workspace.branches.filter((branch) => branch.name.toLowerCase().includes(query)) : workspace.branches;
    return {
      workspace_id: workspace.workspaceId,
      branches,
      default_branch: workspace.baseBranch,
      current_branch: workspace.currentBranch,
    };
  });

  // get_workspace_changes / subscribe_workspace_changes / unsubscribe_workspace_changes belong to workspaces.ts
  // (the workspace store consumes its WorkspaceChangesSnapshot shape); this module owns the diff document commands.

  register(GIT_COMMANDS.getWorkspaceChangesSummary, (params): WorkspaceChangesSummaryResult => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const mode = normalizedMode(params.mode);
    const result = buildWorkspaceChanges(workspace, mode, params.ignore_whitespace === true);
    return {
      workspace_id: workspace.workspaceId,
      mode,
      status: 'ready',
      stats: result.stats,
      changes: result.changes,
      generated_at: new Date().toISOString(),
    };
  });

  register(GIT_COMMANDS.getDiffDocumentManifest, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const mode = normalizedMode(params.mode);
    const commitSha = typeof params.commit_sha === 'string' && params.commit_sha ? params.commit_sha : undefined;
    const document = buildDocument(workspace, mode, commitSha, params.ignore_whitespace === true);
    writeRecord(db, DOCUMENT_COLLECTION, document.manifest.document_id, document);
    return document.manifest;
  });

  register(GIT_COMMANDS.getDiffDocumentRows, (params): DiffDocumentRowsResponse => {
    const document = loadDocument(db, params.document_id);
    const total = document.rows.length;
    const rowStart = Math.min(toRangeNumber(params.row_start, 0), total);
    const rowEnd = Math.min(toRangeNumber(params.row_end, total), total);
    const start = Math.min(rowStart, rowEnd);
    const end = Math.max(rowStart, rowEnd);
    return {
      document_id: document.manifest.document_id,
      row_start: start,
      row_end: end,
      rows: document.rows.slice(start, end),
      total_rows: total,
    };
  });

  register(GIT_COMMANDS.eagerLoadDiffDocumentRows, (params): DiffDocumentRowsResponse => {
    const document = loadDocument(db, params.document_id);
    const total = document.rows.length;
    const rowStart = Math.min(toRangeNumber(params.row_start, 0), total);
    const chunkSize = toRangeNumber(params.chunk_size, CHUNK_SIZE) || CHUNK_SIZE;
    const requestedEnd = params.row_end == null ? rowStart + chunkSize : toRangeNumber(params.row_end, rowStart + chunkSize);
    const rowEnd = Math.min(requestedEnd, total);
    return {
      document_id: document.manifest.document_id,
      row_start: rowStart,
      row_end: rowEnd,
      rows: document.rows.slice(rowStart, rowEnd),
      total_rows: total,
    };
  });

  register(GIT_COMMANDS.searchDiffDocument, (params): DiffSearchResult => {
    const document = loadDocument(db, params.document_id);
    const query = String(params.query ?? '');
    const caseSensitive = params.case_sensitive === true;
    const excluded = typeof params.excluded_file_path === 'string' ? params.excluded_file_path : null;
    const requestId = typeof params.request_id === 'string' ? params.request_id : undefined;
    const matches: DiffSearchMatch[] = [];
    if (query.length > 0) {
      const needle = caseSensitive ? query : query.toLowerCase();
      for (const row of document.rows) {
        if (row.kind !== 'code_line') continue;
        if (excluded && row.file_path === excluded) continue;
        const haystack = caseSensitive ? row.text : row.text.toLowerCase();
        let from = 0;
        while (matches.length < 500) {
          const index = haystack.indexOf(needle, from);
          if (index < 0) break;
          matches.push({
            row_index: row.row_index,
            ...(row.file_path ? { file_path: row.file_path } : {}),
            start: index,
            end: index + needle.length,
            text: row.text,
          });
          from = index + Math.max(1, needle.length);
        }
        if (matches.length >= 500) break;
      }
    }
    return {
      ...(requestId ? { request_id: requestId } : {}),
      document_id: document.manifest.document_id,
      query,
      total_matches: matches.length,
      matches,
    };
  });

  register(GIT_COMMANDS.resolveDiffAnchor, (params): DiffAnchorResolution => {
    const document = loadDocument(db, params.document_id);
    const anchorKey = String(params.anchor_key ?? '');
    const total = document.rows.length;
    let rowIndex = 0;
    const fileMatch = /^(?:file|path):(.+)$/.exec(anchorKey);
    if (fileMatch) {
      const found = document.rows.find((row) => row.file_path === fileMatch[1]);
      if (found) rowIndex = found.row_index;
    } else {
      const numeric = /^(?:row:|hunk:)?(\d+)$/.exec(anchorKey);
      if (numeric) rowIndex = Number(numeric[1]);
    }
    rowIndex = Math.min(Math.max(0, rowIndex), Math.max(0, total - 1));
    const overscan = toRangeNumber(params.overscan, 10);
    return {
      document_id: document.manifest.document_id,
      anchor_key: anchorKey,
      row_index: rowIndex,
      row_start: Math.max(0, rowIndex - overscan),
      row_end: Math.min(total, rowIndex + overscan + 1),
      total_rows: total,
    };
  });

  register(GIT_COMMANDS.getExpandedDiffHunk, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const filePath = String(params.file_path ?? '');
    const file = workspace.files.find((entry) => entry.path === filePath || entry.oldPath === filePath);
    if (!file) throw commandError('Unknown file in workspace diff.', 'not_found');
    const count = toRangeNumber(params.count, 6);
    const direction = String(params.direction ?? 'all');
    const contextLines = direction === 'all' ? Number.MAX_SAFE_INTEGER : 3 + count;
    const rows = buildDiffRowsForFile(file.path, file.oldContent, file.newContent, { contextLines });
    return {
      workspace_id: workspace.workspaceId,
      document_id: typeof params.document_id === 'string' ? params.document_id : null,
      file_path: file.path,
      hunk_row_index: toRangeNumber(params.hunk_row_index, 0),
      context_lines: direction === 'all' ? -1 : contextLines,
      rows,
      total_rows: rows.length,
    };
  });

  register(GIT_COMMANDS.getWorkspaceFileDiff, (params, ctx): WorkspaceFileDiff => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const path = String(params.path ?? '');
    const file = workspace.files.find((entry) => entry.path === path || entry.oldPath === path);
    if (!file) {
      return {
        workspace_id: workspace.workspaceId,
        path,
        status: 'modified',
        old_path: null,
        old_content: null,
        new_content: null,
        error: 'File not found in workspace changes.',
      };
    }
    const oldPath = typeof params.old_path === 'string' && params.old_path ? params.old_path : file.oldPath ?? file.path;
    const unifiedDiff = buildUnifiedDiff(file.oldContent, file.newContent, { oldPath, newPath: file.path });
    const result: WorkspaceFileDiff = {
      workspace_id: workspace.workspaceId,
      path: file.path,
      status: file.status,
      old_path: file.oldPath ?? null,
      old_content: file.oldContent,
      new_content: file.newContent,
      unified_diff: unifiedDiff,
    };
    const requestId = typeof params.request_id === 'string' ? params.request_id : undefined;
    if (requestId) {
      ctx.send({
        type: 'workspace_file_diff',
        workspace_id: workspace.workspaceId,
        path: file.path,
        status: file.status,
        old_path: file.oldPath ?? null,
        old_content: file.oldContent,
        new_content: file.newContent,
        commit_sha: typeof params.commit_sha === 'string' ? params.commit_sha : null,
        request_id: requestId,
      });
    }
    return result;
  });

  register(GIT_COMMANDS.commitWorkspaceBranch, (params, ctx): CommitWorkspaceResult => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const message = String(params.message ?? '').trim() || 'Update workspace files';
    const result = commitWorkspaceFiles(workspace, null, message);
    if (!result.success) throw commandError(result.error ?? 'No changes to commit.', 'no_changes');
    saveWorkspace(db, workspace);
    for (const event of workspaceEvents(workspace)) ctx.broadcast(event);
    return result;
  });

  register(GIT_COMMANDS.commitWorkspaceFiles, (params, ctx): CommitWorkspaceResult => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const rawPaths = Array.isArray(params.paths) ? params.paths : Array.isArray(params.files) ? params.files : null;
    const paths = rawPaths ? rawPaths.map((entry) => String(entry)) : null;
    const message = String(params.message ?? '').trim() || 'Update workspace files';
    const result = commitWorkspaceFiles(workspace, paths, message);
    if (!result.success) throw commandError(result.error ?? 'No changes to commit.', 'no_changes');
    saveWorkspace(db, workspace);
    for (const event of workspaceEvents(workspace)) ctx.broadcast(event);
    return result;
  });

  register(GIT_COMMANDS.pushWorkspaceBranch, (params, ctx) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const pushed = workspace.ahead;
    workspace.ahead = 0;
    saveWorkspace(db, workspace);
    for (const event of workspaceEvents(workspace)) ctx.broadcast(event);
    return { success: true, workspace_id: workspace.workspaceId, branch: workspace.currentBranch, pushed };
  });

  register(GIT_COMMANDS.pullWorkspaceBranch, (params, ctx) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const updated = workspace.behind > 0;
    workspace.behind = 0;
    saveWorkspace(db, workspace);
    for (const event of workspaceEvents(workspace)) ctx.broadcast(event);
    return { success: true, workspace_id: workspace.workspaceId, branch: workspace.currentBranch, updated };
  });

  register(GIT_COMMANDS.checkWorkspaceSafety, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const status = buildStatus(workspace);
    return {
      workspace_id: workspace.workspaceId,
      safe: !status.hasUncommittedChanges && !status.hasUnpushedCommits,
      has_uncommitted_changes: status.hasUncommittedChanges,
      has_unpushed_commits: status.hasUnpushedCommits,
    };
  });

  register(GIT_COMMANDS.listWorkspaceCommits, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const limit = typeof params.limit === 'number' && params.limit > 0 ? Math.floor(params.limit) : workspace.commits.length;
    return { workspace_id: workspace.workspaceId, commits: workspace.commits.slice(0, limit) };
  });

  register(GIT_COMMANDS.getInlineReviewComments, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const path = typeof params.path === 'string' ? params.path : null;
    const comments = path ? workspace.reviewComments.filter((comment) => comment.path === path) : workspace.reviewComments;
    return { workspace_id: workspace.workspaceId, comments };
  });

  register(GIT_COMMANDS.saveInlineReviewComment, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const body = String(params.body ?? '').trim();
    if (!body) throw commandError('Comment body is required.', 'invalid_params');
    const now = new Date().toISOString();
    const author = String(params.author ?? 'you');
    const parentId = typeof params.parent_id === 'string' ? params.parent_id : null;
    if (parentId) {
      const parent = workspace.reviewComments.find((comment) => comment.id === parentId);
      if (!parent) throw commandError('Unknown review comment.', 'not_found');
      const reply: InlineReviewReply = {
        id: `reply-${hashText(`${parentId}:${body}:${now}`).slice(0, 12)}`,
        author,
        body,
        createdAt: now,
      };
      parent.replies = [...(parent.replies ?? []), reply];
      saveWorkspace(db, workspace);
      return { comment: parent, reply };
    }
    const comment: InlineReviewComment = {
      id: `review-comment-${hashText(`${workspace.workspaceId}:${params.path}:${params.line}:${body}:${now}`).slice(0, 12)}`,
      workspaceId: workspace.workspaceId,
      path: String(params.path ?? ''),
      line: toRangeNumber(params.line, 1),
      side: params.side === 'old' ? 'old' : 'new',
      author,
      body,
      createdAt: now,
      resolved: params.resolved === true,
      outdated: params.outdated === true,
      isBot: params.is_bot === true,
      replies: [],
    };
    workspace.reviewComments.push(comment);
    saveWorkspace(db, workspace);
    return { comment };
  });

  register(GIT_COMMANDS.deleteInlineReviewComment, (params) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const id = String(params.id ?? params.comment_id ?? '');
    const before = workspace.reviewComments.length;
    workspace.reviewComments = workspace.reviewComments.filter((comment) => comment.id !== id);
    if (workspace.reviewComments.length !== before) saveWorkspace(db, workspace);
    return { success: workspace.reviewComments.length !== before };
  });

  register(GIT_COMMANDS.discardWorkspaceFileDraft, (params, ctx) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    const path = String(params.path ?? '');
    workspace.files = workspace.files.filter((file) => !(file.uncommitted && (file.path === path || file.oldPath === path)));
    saveWorkspace(db, workspace);
    for (const event of workspaceEvents(workspace)) ctx.broadcast(event);
    return { success: true, workspace_id: workspace.workspaceId, path, status: buildStatus(workspace) };
  });

  register(GIT_COMMANDS.discardAllWorkspaceFileDrafts, (params, ctx) => {
    const workspace = loadWorkspace(db, workspaceIdOf(params));
    workspace.files = workspace.files.filter((file) => !file.uncommitted);
    saveWorkspace(db, workspace);
    for (const event of workspaceEvents(workspace)) ctx.broadcast(event);
    return { success: true, workspace_id: workspace.workspaceId, status: buildStatus(workspace) };
  });
}
