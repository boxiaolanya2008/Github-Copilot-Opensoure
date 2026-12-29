import { execFile } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import type { CommandRegistry } from '../registry';
import {
  GIT_COMMANDS,
  buildDiffDocumentFromPatch,
  buildUnifiedDiff,
  hashText,
  parseUnifiedDiff,
  splitLines,
  summarizeStats,
  type CommitWorkspaceResult,
  type DiffAnchorResolution,
  type DiffDocumentManifest,
  type DiffDocumentRowsResponse,
  type DiffRow,
  type DiffSearchMatch,
  type DiffSearchResult,
  type GitBranch,
  type GitChangeMode,
  type GitChangesResult,
  type GitCheckoutResult,
  type GitCommit,
  type GitDiffResult,
  type GitDiscardResult,
  type GitFileChange,
  type GitFileStatus,
  type GitLogResult,
  type GitOperationState,
  type GitStageResult,
  type GitStatus,
  type InlineReviewComment,
  type InlineReviewReply,
  type WorkspaceChangesSummaryResult,
  type WorkspaceFileDiff,
} from '../../../shared/src/domain/git';
import { WORKSPACE_COLLECTION } from '../../../shared/src/domain/workspaces';

const execFileAsync = promisify(execFile);
const REVIEW_COMMENT_COLLECTION = 'git_review_comments';
const CHUNK_SIZE = 200;
const GIT_MAX_BUFFER = 64 * 1024 * 1024;
const DOCUMENT_CACHE_LIMIT = 40;
const DEFAULT_AUTHOR_NAME = 'Copilot';
const DEFAULT_AUTHOR_EMAIL = 'copilot@localhost';

export interface GitCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

interface WorkspaceRecord {
  id: string;
  name?: string;
  path?: string | null;
  isGit?: boolean;
  branch?: string | null;
  baseBranch?: string | null;
}

interface RepoContext {
  workspaceId: string;
  workspace: WorkspaceRecord;
  root: string;
}

interface StoredReviewComments {
  workspace_id: string;
  comments: InlineReviewComment[];
}

interface StoredDiffDocument {
  manifest: DiffDocumentManifest;
  rows: DiffRow[];
}

interface PorcelainEntry {
  path: string;
  oldPath?: string;
  status: GitFileStatus;
  staged: boolean;
  untracked: boolean;
  conflict: boolean;
}

interface NumstatEntry {
  additions: number;
  deletions: number;
  binary: boolean;
}

interface CollectedChanges {
  changes: GitFileChange[];
  baseBranch: string;
  baseRef: string | null;
}

type Handler = (params: Record<string, unknown>, ctx: { send: (payload: unknown) => void; broadcast: (payload: unknown) => void }) => unknown | Promise<unknown>;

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

function workspaceIdOf(params: Record<string, unknown>): string {
  const raw = params.workspace_id ?? params.workspaceId ?? params.id;
  return typeof raw === 'string' ? raw.trim() : '';
}

function collectPaths(params: Record<string, unknown>): string[] {
  const rawList = Array.isArray(params.paths) ? params.paths : Array.isArray(params.files) ? params.files : null;
  const paths: string[] = [];
  if (typeof params.path === 'string' && params.path.trim()) paths.push(params.path.trim());
  if (rawList) {
    for (const entry of rawList) {
      if (typeof entry === 'string' && entry.trim()) paths.push(entry.trim());
    }
  }
  return [...new Set(paths)];
}

function toRangeNumber(value: unknown, fallback: number): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : fallback;
}

function normalizedMode(value: unknown, fallback: GitChangeMode = 'branch'): GitChangeMode {
  const mode = String(value ?? fallback);
  if (mode === 'uncommitted' || mode === 'lastcommit' || mode === 'conflicts' || mode === 'all' || mode === 'commit' || mode === 'branch') return mode;
  return fallback;
}

function normalizeRepoPath(raw: string): string {
  const normalized = raw.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  const segments = normalized.split('/');
  if (
    normalized.length === 0 ||
    normalized.includes('\0') ||
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized) ||
    segments.some((segment) => segment === '' || segment === '.' || segment === '..')
  ) {
    throw commandError(`Invalid file path: ${raw}`, 'invalid_path');
  }
  return segments.join('/');
}

function resolveRepoFile(root: string, relPath: string): string | null {
  const abs = resolve(root, relPath);
  const rel = relative(root, abs);
  if (rel.length === 0 || rel.startsWith('..') || rel.includes(`..${sep}`)) return null;
  return abs;
}

function isInsideRoot(root: string, abs: string): boolean {
  const rel = relative(root, abs);
  return rel.length > 0 && !rel.startsWith('..') && !rel.startsWith(sep);
}

function cleanGitError(raw: string, fallback: string): string {
  const text = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('warning:') && !line.startsWith('hint:'))
    .join(' ');
  return text.length > 0 ? text : fallback;
}

interface GitResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function git(root: string, args: string[], options: { allowFailure?: boolean } = {}): Promise<GitResult> {
  try {
    const { stdout, stderr } = await execFileAsync('git', ['-c', 'core.quotepath=false', '--literal-pathspecs', ...args], {
      cwd: root,
      maxBuffer: GIT_MAX_BUFFER,
      windowsHide: true,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        GIT_PAGER: 'cat',
        LC_ALL: 'C',
        LANG: 'C',
      },
    });
    return { code: 0, stdout: String(stdout), stderr: String(stderr) };
  } catch (error) {
    const record = error as { code?: unknown; stdout?: unknown; stderr?: unknown; message?: string };
    if (record.code === 'ENOENT') {
      throw commandError('Git is not installed or could not be found on PATH.', 'git_not_available');
    }
    const stdout = typeof record.stdout === 'string' ? record.stdout : '';
    const stderr = typeof record.stderr === 'string' ? record.stderr : '';
    const code = typeof record.code === 'number' ? record.code : 1;
    if (options.allowFailure) return { code, stdout, stderr };
    throw commandError(cleanGitError(stderr || stdout || record.message || '', 'Git command failed.'), 'git_error');
  }
}

async function gitOrNull(root: string, args: string[]): Promise<string | null> {
  const result = await git(root, args, { allowFailure: true });
  if (result.code !== 0) return null;
  const value = result.stdout.trim();
  return value.length > 0 ? value : null;
}

function readWorkspaceRecord(db: DatabaseSync, id: string): WorkspaceRecord | null {
  return readRecord<WorkspaceRecord>(db, WORKSPACE_COLLECTION, id);
}

async function resolveRepo(db: DatabaseSync, params: Record<string, unknown>): Promise<RepoContext> {
  const workspaceId = workspaceIdOf(params);
  if (!workspaceId) throw commandError('Select a workspace to use Git.', 'invalid_params');
  const workspace = readWorkspaceRecord(db, workspaceId);
  if (!workspace) throw commandError('Workspace not found.', 'workspace_not_found');
  const rawPath = typeof workspace.path === 'string' ? workspace.path.trim() : '';
  if (!rawPath) throw commandError('This workspace has no local folder. Open a local folder to use Git.', 'workspace_path_missing');
  const dir = resolve(rawPath);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw commandError(`Workspace folder not found: ${dir}`, 'workspace_path_missing');
  }
  const top = await git(dir, ['rev-parse', '--show-toplevel'], { allowFailure: true });
  if (top.code !== 0 || !top.stdout.trim()) {
    throw commandError('This folder is not a Git repository.', 'not_a_git_repository');
  }
  return { workspaceId, workspace, root: resolve(top.stdout.trim()) };
}

async function hasHead(root: string): Promise<boolean> {
  return Boolean(await gitOrNull(root, ['rev-parse', '--verify', 'HEAD']));
}

function parsePorcelainZ(output: string): PorcelainEntry[] {
  const tokens = output.split('\0');
  const entries: PorcelainEntry[] = [];
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index] ?? '';
    index += 1;
    if (token.length < 4) continue;
    const x = token[0]!;
    const y = token[1]!;
    if (x === '!' && y === '!') continue;
    const path = token.slice(3);
    let oldPath: string | undefined;
    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') {
      const previous = tokens[index];
      index += 1;
      if (previous) oldPath = previous;
    }
    const conflict = x === 'U' || y === 'U' || (x === 'A' && y === 'A') || (x === 'D' && y === 'D');
    const untracked = x === '?' && y === '?';
    let status: GitFileStatus = 'modified';
    if (conflict) status = 'conflict';
    else if (untracked) status = 'untracked';
    else if (x === 'R' || y === 'R') status = 'renamed';
    else if (x === 'C' || y === 'C') status = 'copied';
    else if (x === 'A' || y === 'A') status = 'added';
    else if (x === 'D' || y === 'D') status = 'deleted';
    entries.push({
      path,
      ...(oldPath ? { oldPath } : {}),
      status,
      staged: !untracked && !conflict && x !== ' ',
      untracked,
      conflict,
    });
  }
  return entries;
}

function parseNumstatZ(output: string): Map<string, NumstatEntry> {
  const tokens = output.split('\0');
  const map = new Map<string, NumstatEntry>();
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index] ?? '';
    index += 1;
    if (!token) continue;
    const parts = token.split('\t');
    if (parts.length < 3) continue;
    const rawAdd = parts[0] ?? '0';
    const rawDel = parts[1] ?? '0';
    let path = parts.slice(2).join('\t');
    if (!path) {
      const oldPath = tokens[index] ?? '';
      const newPath = tokens[index + 1] ?? '';
      index += 2;
      path = newPath || oldPath;
    }
    if (!path) continue;
    const binary = rawAdd === '-' || rawDel === '-';
    map.set(path, {
      additions: binary ? 0 : Number.parseInt(rawAdd, 10) || 0,
      deletions: binary ? 0 : Number.parseInt(rawDel, 10) || 0,
      binary,
    });
  }
  return map;
}

function mapStatusCode(letter: string): GitFileStatus {
  if (letter === 'A') return 'added';
  if (letter === 'D') return 'deleted';
  if (letter === 'U') return 'conflict';
  return 'modified';
}

function parseNameStatusZ(output: string): Array<{ path: string; oldPath?: string; status: GitFileStatus }> {
  const tokens = output.split('\0');
  const result: Array<{ path: string; oldPath?: string; status: GitFileStatus }> = [];
  let index = 0;
  while (index < tokens.length) {
    const code = tokens[index] ?? '';
    index += 1;
    if (!code) continue;
    const letter = code[0] ?? 'M';
    if (letter === 'R' || letter === 'C') {
      const oldPath = tokens[index] ?? '';
      const newPath = tokens[index + 1] ?? '';
      index += 2;
      if (!newPath) continue;
      result.push({ path: newPath, ...(oldPath ? { oldPath } : {}), status: letter === 'R' ? 'renamed' : 'copied' });
    } else {
      const path = tokens[index] ?? '';
      index += 1;
      if (!path) continue;
      result.push({ path, status: mapStatusCode(letter) });
    }
  }
  return result;
}

function isBinaryBuffer(buffer: Buffer): boolean {
  return buffer.subarray(0, Math.min(buffer.length, 8192)).includes(0);
}

function countUntrackedLines(root: string, relPath: string): { additions: number; binary: boolean } {
  const abs = resolveRepoFile(root, relPath);
  if (!abs || !existsSync(abs) || statSync(abs).isDirectory()) return { additions: 0, binary: false };
  try {
    const buffer = readFileSync(abs);
    if (isBinaryBuffer(buffer)) return { additions: 0, binary: true };
    return { additions: splitLines(buffer.toString('utf8')).length, binary: false };
  } catch {
    return { additions: 0, binary: false };
  }
}

async function currentBranchOf(root: string): Promise<string | null> {
  const symbolic = await gitOrNull(root, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (symbolic) return symbolic;
  const abbrev = await gitOrNull(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
  return abbrev && abbrev !== 'HEAD' ? abbrev : null;
}

async function resolveBaseRef(ctx: RepoContext): Promise<{ ref: string; baseBranch: string } | null> {
  if (!(await hasHead(ctx.root))) return null;
  const candidates: string[] = [];
  const configured = typeof ctx.workspace.baseBranch === 'string' ? ctx.workspace.baseBranch.trim() : '';
  if (configured) candidates.push(configured, `origin/${configured}`);
  candidates.push('origin/HEAD', 'main', 'master');
  for (const candidate of candidates) {
    const resolved = await gitOrNull(ctx.root, ['rev-parse', '--verify', candidate]);
    if (!resolved) continue;
    const mergeBase = await gitOrNull(ctx.root, ['merge-base', 'HEAD', candidate]);
    if (mergeBase) {
      return { ref: mergeBase, baseBranch: configured || candidate.replace(/^origin\//, '') };
    }
  }
  return null;
}

async function collectChanges(ctx: RepoContext, mode: GitChangeMode, commitSha?: string): Promise<CollectedChanges> {
  const status = await git(ctx.root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
  const entries = parsePorcelainZ(status.stdout);
  const untracked = entries.filter((entry) => entry.untracked);
  const conflicts = entries.filter((entry) => entry.conflict);

  if (mode === 'conflicts') {
    return {
      changes: conflicts.map((entry) => ({
        path: entry.path,
        status: 'conflict' as const,
        ...(entry.oldPath ? { oldPath: entry.oldPath } : {}),
        additions: 0,
        deletions: 0,
      })),
      baseBranch: '',
      baseRef: null,
    };
  }

  if (mode === 'lastcommit' || mode === 'commit') {
    const requested = commitSha?.trim() || 'HEAD';
    const verified = await gitOrNull(ctx.root, ['rev-parse', '--verify', `${requested}^{commit}`]);
    if (!verified) throw commandError(`Unknown commit: ${requested}`, 'commit_not_found');
    const nameStatus = await git(ctx.root, ['diff-tree', '--root', '--no-commit-id', '--name-status', '-r', '-z', verified]);
    const numstat = await git(ctx.root, ['diff-tree', '--root', '--no-commit-id', '--numstat', '-r', '-z', verified]);
    const stats = parseNumstatZ(numstat.stdout);
    const changes: GitFileChange[] = parseNameStatusZ(nameStatus.stdout).map((entry) => {
      const stat = stats.get(entry.path) ?? { additions: 0, deletions: 0 };
      return {
        path: entry.path,
        status: entry.status,
        ...(entry.oldPath ? { oldPath: entry.oldPath } : {}),
        additions: stat.additions,
        deletions: stat.deletions,
      };
    });
    return { changes, baseBranch: '', baseRef: verified };
  }

  if (mode === 'branch') {
    const base = await resolveBaseRef(ctx);
    if (base) {
      const nameStatus = await git(ctx.root, ['diff', '--name-status', '-M', '-z', base.ref]);
      const numstat = await git(ctx.root, ['diff', '--numstat', '-M', '-z', base.ref]);
      const stats = parseNumstatZ(numstat.stdout);
      const byPath = new Map<string, GitFileChange>();
      for (const entry of parseNameStatusZ(nameStatus.stdout)) {
        const stat = stats.get(entry.path) ?? { additions: 0, deletions: 0 };
        byPath.set(entry.path, {
          path: entry.path,
          status: entry.status,
          ...(entry.oldPath ? { oldPath: entry.oldPath } : {}),
          additions: stat.additions,
          deletions: stat.deletions,
        });
      }
      for (const entry of untracked) {
        if (byPath.has(entry.path)) continue;
        const lines = countUntrackedLines(ctx.root, entry.path);
        byPath.set(entry.path, { path: entry.path, status: 'untracked', additions: lines.additions, deletions: 0 });
      }
      return { changes: [...byPath.values()], baseBranch: base.baseBranch, baseRef: base.ref };
    }
  }

  const head = await hasHead(ctx.root);
  const numstat = head
    ? await git(ctx.root, ['diff', '--numstat', '-M', '-z', 'HEAD'])
    : await git(ctx.root, ['diff', '--cached', '--numstat', '-M', '-z']);
  const stats = parseNumstatZ(numstat.stdout);
  const changes: GitFileChange[] = entries.map((entry) => {
    if (entry.untracked) {
      const lines = countUntrackedLines(ctx.root, entry.path);
      return { path: entry.path, status: 'untracked', additions: lines.additions, deletions: 0 };
    }
    const stat = stats.get(entry.path) ?? (entry.oldPath ? stats.get(entry.oldPath) : undefined) ?? { additions: 0, deletions: 0 };
    return {
      path: entry.path,
      status: entry.status,
      ...(entry.oldPath ? { oldPath: entry.oldPath } : {}),
      additions: stat.additions,
      deletions: stat.deletions,
    };
  });
  return { changes, baseBranch: '', baseRef: null };
}

interface DiffBuildOptions {
  mode: GitChangeMode;
  commitSha?: string;
  staged?: boolean;
  ignoreWhitespace?: boolean;
  contextLines?: number;
  baseRef?: string | null;
}

async function buildDiffForChange(ctx: RepoContext, change: GitFileChange, options: DiffBuildOptions): Promise<{ patch: string; binary: boolean }> {
  const context = Math.max(0, Math.min(100000, Math.floor(options.contextLines ?? 3)));
  const path = change.path;
  const oldPath = change.oldPath && change.oldPath !== path ? change.oldPath : null;
  const source = resolveRepoFile(ctx.root, path);
  const existsInWorktree = Boolean(source && existsSync(source) && !statSync(source).isDirectory());

  if (change.status === 'untracked' && !options.staged) {
    if (!source || !existsInWorktree) return { patch: '', binary: false };
    let buffer: Buffer;
    try {
      buffer = readFileSync(source);
    } catch {
      return { patch: '', binary: false };
    }
    if (isBinaryBuffer(buffer)) return { patch: '', binary: true };
    const patch = buildUnifiedDiff('', buffer.toString('utf8'), { oldPath: path, newPath: path });
    return { patch, binary: false };
  }

  const uncommon = ['-M', `-U${context}`, ...(options.ignoreWhitespace ? ['-w'] : [])];
  const pathspec = ['--', path, ...(oldPath ? [oldPath] : [])];
  let stdout = '';

  if (options.staged) {
    const result = await git(ctx.root, ['diff', '--cached', ...uncommon, ...pathspec], { allowFailure: true });
    stdout = result.code === 0 ? result.stdout : '';
  } else if (options.mode === 'lastcommit' || options.mode === 'commit') {
    const sha = options.commitSha?.trim() || 'HEAD';
    const result = await git(ctx.root, ['show', '--format=', '--patch', ...uncommon, sha, ...pathspec], { allowFailure: true });
    stdout = result.code === 0 ? result.stdout : '';
  } else if (options.mode === 'branch' && options.baseRef) {
    const result = await git(ctx.root, ['diff', ...uncommon, options.baseRef, ...pathspec], { allowFailure: true });
    stdout = result.code === 0 ? result.stdout : '';
  } else if (await hasHead(ctx.root)) {
    const result = await git(ctx.root, ['diff', 'HEAD', ...uncommon, ...pathspec], { allowFailure: true });
    stdout = result.code === 0 ? result.stdout : '';
  } else {
    const staged = await git(ctx.root, ['diff', '--cached', ...uncommon, ...pathspec], { allowFailure: true });
    const unstaged = await git(ctx.root, ['diff', ...uncommon, ...pathspec], { allowFailure: true });
    stdout = `${staged.code === 0 ? staged.stdout : ''}${unstaged.code === 0 ? unstaged.stdout : ''}`;
  }

  const binary = /Binary files .* differ/.test(stdout);
  if (!stdout && change.status === 'added' && existsInWorktree && source) {
    try {
      const buffer = readFileSync(source);
      if (isBinaryBuffer(buffer)) return { patch: '', binary: true };
      return { patch: buildUnifiedDiff('', buffer.toString('utf8'), { oldPath: path, newPath: path }), binary: false };
    } catch {
      return { patch: '', binary: false };
    }
  }
  return { patch: stdout, binary };
}

async function buildDiffForChanges(
  ctx: RepoContext,
  changes: GitFileChange[],
  options: DiffBuildOptions,
): Promise<{ patch: string; binary: boolean }> {
  const parts: string[] = [];
  let binary = false;
  for (const change of changes) {
    const result = await buildDiffForChange(ctx, change, options);
    if (result.patch) {
      parts.push(result.patch.endsWith('\n') ? result.patch : `${result.patch}\n`);
    }
    if (result.binary) binary = true;
  }
  return { patch: parts.join(''), binary };
}

function statusMapOf(changes: GitFileChange[]): Record<string, GitFileStatus> {
  const map: Record<string, GitFileStatus> = {};
  for (const change of changes) {
    map[change.path] = change.status;
    if (change.oldPath) map[change.oldPath] = change.status;
  }
  return map;
}

async function detectOperation(root: string): Promise<GitOperationState | null> {
  const gitDirRaw = await gitOrNull(root, ['rev-parse', '--git-dir']);
  if (!gitDirRaw) return null;
  const gitDir = resolve(root, gitDirRaw);
  if (existsSync(join(gitDir, 'MERGE_HEAD'))) return { type: 'merge' };
  if (existsSync(join(gitDir, 'rebase-merge')) || existsSync(join(gitDir, 'rebase-apply'))) return { type: 'rebase' };
  if (existsSync(join(gitDir, 'CHERRY_PICK_HEAD'))) return { type: 'cherry-pick' };
  if (existsSync(join(gitDir, 'REVERT_HEAD'))) return { type: 'revert' };
  return null;
}

async function buildStatus(ctx: RepoContext): Promise<GitStatus> {
  const currentBranch = await currentBranchOf(ctx.root);
  const upstream = await gitOrNull(ctx.root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']);
  let ahead = 0;
  let behind = 0;
  if (upstream) {
    const counts = await gitOrNull(ctx.root, ['rev-list', '--left-right', '--count', `HEAD...${upstream}`]);
    if (counts) {
      const [aheadRaw, behindRaw] = counts.split(/\s+/);
      ahead = Number.parseInt(aheadRaw ?? '0', 10) || 0;
      behind = Number.parseInt(behindRaw ?? '0', 10) || 0;
    }
  }
  const status = await git(ctx.root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
  const entries = parsePorcelainZ(status.stdout);
  const collected = await collectChanges(ctx, 'uncommitted');
  const conflictPaths = entries.filter((entry) => entry.conflict).map((entry) => entry.path);
  const operation = await detectOperation(ctx.root);
  const hasUncommittedChanges = collected.changes.length > 0;
  return {
    isClean: !hasUncommittedChanges && conflictPaths.length === 0 && operation == null,
    currentBranch,
    upstream,
    ahead,
    behind,
    operation,
    operationId: null,
    conflictPaths,
    hasUncommittedChanges,
    hasUnpushedCommits: ahead > 0,
    files: collected.changes,
  };
}

async function collectCommits(ctx: RepoContext, limit: number): Promise<GitCommit[]> {
  if (!(await hasHead(ctx.root))) return [];
  const format = '%H%x1f%an%x1f%ae%x1f%aI%x1f%P%x1f%s%x1f%b%x1e';
  const result = await git(ctx.root, ['log', `-n`, String(limit), `--pretty=format:${format}`], { allowFailure: true });
  if (result.code !== 0) return [];
  const commits: GitCommit[] = [];
  for (const rawRecord of result.stdout.split('\x1e')) {
    const record = rawRecord.replace(/^\r?\n/, '');
    if (!record.trim()) continue;
    const fields = record.split('\x1f');
    if (fields.length < 6) continue;
    const [sha, author, authorEmail, date, parentsRaw, summary, ...bodyParts] = fields;
    if (!sha) continue;
    const body = bodyParts.join('\x1f').trim();
    const message = body.length > 0 ? `${summary ?? ''}\n\n${body}` : summary ?? '';
    const parents = (parentsRaw ?? '').split(' ').filter((entry) => entry.length > 0);
    let filesChanged = 0;
    let additions = 0;
    let deletions = 0;
    const numstat = await git(ctx.root, ['show', '--numstat', '--format=', sha], { allowFailure: true });
    if (numstat.code === 0) {
      for (const line of numstat.stdout.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const parts = line.split('\t');
        if (parts.length < 3) continue;
        filesChanged += 1;
        if (parts[0] !== '-') additions += Number.parseInt(parts[0] ?? '0', 10) || 0;
        if (parts[1] !== '-') deletions += Number.parseInt(parts[1] ?? '0', 10) || 0;
      }
    }
    commits.push({
      sha,
      message,
      summary: summary ?? '',
      author: author ?? '',
      authorEmail: authorEmail ?? '',
      date: date ?? '',
      parents,
      filesChanged,
      additions,
      deletions,
    });
  }
  return commits;
}

const documentCache = new Map<string, StoredDiffDocument>();

function cacheDocument(document: StoredDiffDocument): void {
  documentCache.delete(document.manifest.document_id);
  documentCache.set(document.manifest.document_id, document);
  while (documentCache.size > DOCUMENT_CACHE_LIMIT) {
    const oldest = documentCache.keys().next().value;
    if (oldest === undefined) break;
    documentCache.delete(oldest);
  }
}

function loadDocument(documentId: unknown): StoredDiffDocument {
  const id = String(documentId ?? '');
  if (!id) throw commandError('Missing document_id.', 'invalid_params');
  const document = documentCache.get(id);
  if (!document) throw commandError('Unknown diff document.', 'not_found');
  return document;
}

function readReviewComments(db: DatabaseSync, workspaceId: string): InlineReviewComment[] {
  const stored = readRecord<StoredReviewComments>(db, REVIEW_COMMENT_COLLECTION, workspaceId);
  return Array.isArray(stored?.comments) ? stored!.comments : [];
}

function writeReviewComments(db: DatabaseSync, workspaceId: string, comments: InlineReviewComment[]): void {
  writeRecord(db, REVIEW_COMMENT_COLLECTION, workspaceId, { workspace_id: workspaceId, comments });
}

async function broadcastChanges(broadcast: (payload: unknown) => void, ctx: RepoContext, status: GitStatus): Promise<void> {
  broadcast({ type: 'git_status_result', workspace_id: ctx.workspaceId, status });
  const collected = await collectChanges(ctx, 'uncommitted');
  broadcast({
    type: 'workspace_changes',
    workspace_id: ctx.workspaceId,
    mode: 'uncommitted',
    result: {
      Ok: {
        baseBranch: collected.baseBranch,
        changes: collected.changes,
        stats: summarizeStats(collected.changes),
      },
    },
  });
}

async function commitWorkspace(
  ctx: RepoContext,
  paths: string[] | null,
  message: string,
  author?: { name?: string; email?: string },
): Promise<CommitWorkspaceResult> {
  const before = await collectChanges(ctx, 'uncommitted');
  if (before.changes.length === 0) return { success: false, error: 'No changes to commit.' };
  if (paths && paths.length > 0) {
    const normalized = paths.map((entry) => normalizeRepoPath(entry));
    for (const path of normalized) {
      if (!resolveRepoFile(ctx.root, path)) throw commandError(`Invalid file path: ${path}`, 'invalid_path');
    }
    const wanted = new Set(normalized);
    const selected = before.changes.filter((change) => wanted.has(change.path) || (change.oldPath ? wanted.has(change.oldPath) : false));
    if (selected.length === 0) return { success: false, error: 'No changes to commit.' };
    const add = await git(ctx.root, ['add', '-A', '--', ...normalized], { allowFailure: true });
    if (add.code !== 0) return { success: false, error: cleanGitError(add.stderr || add.stdout, 'Could not stage the selected files.') };
  } else {
    const add = await git(ctx.root, ['add', '-A'], { allowFailure: true });
    if (add.code !== 0) return { success: false, error: cleanGitError(add.stderr || add.stdout, 'Could not stage changes.') };
  }
  const diffQuiet = await git(ctx.root, ['diff', '--cached', '--quiet'], { allowFailure: true });
  if (diffQuiet.code === 0) return { success: false, error: 'No changes to commit.' };
  const name = (author?.name ?? '').trim() || (await gitOrNull(ctx.root, ['config', '--get', 'user.name'])) || DEFAULT_AUTHOR_NAME;
  const email = (author?.email ?? '').trim() || (await gitOrNull(ctx.root, ['config', '--get', 'user.email'])) || DEFAULT_AUTHOR_EMAIL;
  const commitResult = await git(
    ctx.root,
    ['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-m', message],
    { allowFailure: true },
  );
  if (commitResult.code !== 0) {
    return { success: false, error: cleanGitError(commitResult.stderr || commitResult.stdout, 'Commit failed.') };
  }
  const commits = await collectCommits(ctx, 1);
  const status = await buildStatus(ctx);
  return { success: true, workspace_id: ctx.workspaceId, commit: commits[0], status };
}

async function discardChanges(ctx: RepoContext, targets: string[] | null): Promise<string[]> {
  const status = await git(ctx.root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
  const entries = parsePorcelainZ(status.stdout);
  const normalizedTargets = targets && targets.length > 0 ? targets.map((entry) => normalizeRepoPath(entry)) : null;
  const selected = normalizedTargets
    ? entries.filter((entry) => normalizedTargets.includes(entry.path) || (entry.oldPath ? normalizedTargets.includes(entry.oldPath) : false))
    : entries;
  const discarded: string[] = [];
  for (const entry of selected) {
    if (entry.untracked) {
      const abs = resolveRepoFile(ctx.root, entry.path);
      if (abs && isInsideRoot(ctx.root, abs) && existsSync(abs)) {
        rmSync(abs, { recursive: true, force: true });
        discarded.push(entry.path);
      }
      continue;
    }
    const pathspec = ['--', entry.path, ...(entry.oldPath ? [entry.oldPath] : [])];
    const restore = await git(ctx.root, ['restore', '--staged', '--worktree', ...pathspec], { allowFailure: true });
    if (restore.code !== 0) {
      const head = await hasHead(ctx.root);
      const checkout = await git(ctx.root, head ? ['checkout', 'HEAD', ...pathspec] : ['checkout', ...pathspec], { allowFailure: true });
      await git(ctx.root, head ? ['reset', '-q', 'HEAD', ...pathspec] : ['rm', '--cached', '-r', '-q', ...pathspec], { allowFailure: true });
      if (checkout.code !== 0) throw commandError(cleanGitError(checkout.stderr || checkout.stdout, `Could not discard ${entry.path}.`), 'git_error');
    }
    discarded.push(entry.path);
  }
  return discarded;
}

export function registerCommands(registry: CommandRegistry, deps: GitCommandDeps): void {
  const { db, broadcast } = deps;

  const register = (type: string, handler: Handler): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };
  const registerAll = (types: string[], handler: Handler): void => {
    for (const type of types) register(type, handler);
  };

  const statusHandler: Handler = async (params) => {
    const ctx = await resolveRepo(db, params);
    return buildStatus(ctx);
  };
  registerAll([GIT_COMMANDS.getGitStatus, GIT_COMMANDS.status], statusHandler);

  const branchesHandler: Handler = async (params) => {
    const ctx = await resolveRepo(db, params);
    const query = typeof params.query === 'string' ? params.query.trim().toLowerCase() : '';
    const format = '%(refname:short)%09%(objectname)%09%(refname)';
    const out = await git(ctx.root, ['for-each-ref', `--format=${format}`, 'refs/heads', 'refs/remotes']);
    const currentBranch = await currentBranchOf(ctx.root);
    let defaultBranch = await gitOrNull(ctx.root, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']);
    if (defaultBranch) defaultBranch = defaultBranch.replace(/^origin\//, '');
    let branches: GitBranch[] = out.stdout
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => {
        const [name = '', sha = '', full = ''] = line.split('\t');
        const remote = full.startsWith('refs/remotes/');
        return { name, current: !remote && name === currentBranch, remote, isDefault: false, sha };
      })
      .filter((branch) => branch.name.length > 0 && !branch.name.endsWith('/HEAD'));
    if (!defaultBranch) {
      defaultBranch = branches.find((branch) => !branch.remote && (branch.name === 'main' || branch.name === 'master'))?.name ?? currentBranch ?? '';
    }
    branches = branches.map((branch) => ({ ...branch, isDefault: !branch.remote && branch.name === defaultBranch }));
    if (query) branches = branches.filter((branch) => branch.name.toLowerCase().includes(query));
    return {
      workspace_id: ctx.workspaceId,
      branches,
      default_branch: defaultBranch ?? '',
      current_branch: currentBranch ?? '',
    };
  };
  registerAll([GIT_COMMANDS.getBranches, GIT_COMMANDS.branches], branchesHandler);

  const diffHandler: Handler = async (params): Promise<GitDiffResult> => {
    const ctx = await resolveRepo(db, params);
    const mode = normalizedMode(params.mode, 'uncommitted');
    const commitSha = typeof params.commit_sha === 'string' && params.commit_sha.trim() ? params.commit_sha.trim() : undefined;
    const staged = params.staged === true;
    const ignoreWhitespace = params.ignore_whitespace === true;
    const contextLines = toRangeNumber(params.context_lines ?? params.context, 3);
    const collected = await collectChanges(ctx, mode, commitSha);
    const requestedPaths = collectPaths(params);
    let targets = collected.changes;
    if (requestedPaths.length > 0) {
      const normalized = requestedPaths.map((entry) => normalizeRepoPath(entry));
      targets = collected.changes.filter(
        (change) => normalized.includes(change.path) || (change.oldPath ? normalized.includes(change.oldPath) : false),
      );
    }
    const { patch, binary } = await buildDiffForChanges(ctx, targets, {
      mode,
      commitSha,
      staged,
      ignoreWhitespace,
      contextLines,
      baseRef: collected.baseRef,
    });
    const parsed = parseUnifiedDiff(patch);
    let additions = 0;
    let deletions = 0;
    for (const file of parsed) {
      additions += file.additions;
      deletions += file.deletions;
    }
    return {
      workspace_id: ctx.workspaceId,
      path: requestedPaths.length === 1 ? normalizeRepoPath(requestedPaths[0]!) : null,
      staged,
      unified_diff: patch,
      files: parsed,
      additions,
      deletions,
      binary,
      isEmpty: patch.trim().length === 0,
    };
  };
  register(GIT_COMMANDS.diff, diffHandler);

  const changesHandler: Handler = async (params): Promise<GitChangesResult> => {
    const ctx = await resolveRepo(db, params);
    const mode = normalizedMode(params.mode, 'uncommitted');
    const commitSha = typeof params.commit_sha === 'string' && params.commit_sha.trim() ? params.commit_sha.trim() : undefined;
    const collected = await collectChanges(ctx, mode, commitSha);
    return {
      workspace_id: ctx.workspaceId,
      mode,
      baseBranch: collected.baseBranch || (typeof ctx.workspace.baseBranch === 'string' ? ctx.workspace.baseBranch : ''),
      changes: collected.changes,
      stats: summarizeStats(collected.changes),
    };
  };
  // `get_workspace_changes` is owned by workspaces.ts (it returns the WorkspaceChangesSnapshot the
  // workspace store consumes); `git.changes` exposes the same real working-tree status in the git shape.
  register(GIT_COMMANDS.changes, changesHandler);

  register(GIT_COMMANDS.getWorkspaceChangesSummary, async (params): Promise<WorkspaceChangesSummaryResult> => {
    const result = (await changesHandler(params, { send: () => undefined, broadcast: () => undefined })) as GitChangesResult;
    return {
      workspace_id: result.workspace_id,
      mode: result.mode,
      status: 'ready',
      stats: result.stats,
      changes: result.changes,
      generated_at: new Date().toISOString(),
    };
  });

  register(GIT_COMMANDS.getDiffDocumentManifest, async (params): Promise<DiffDocumentManifest> => {
    const ctx = await resolveRepo(db, params);
    const mode = normalizedMode(params.mode);
    const commitSha = typeof params.commit_sha === 'string' && params.commit_sha.trim() ? params.commit_sha.trim() : undefined;
    const ignoreWhitespace = params.ignore_whitespace === true;
    const collected = await collectChanges(ctx, mode, commitSha);
    const statuses = statusMapOf(collected.changes);
    const requestedPaths = collectPaths(params);
    let targets = collected.changes;
    if (requestedPaths.length > 0) {
      const normalized = requestedPaths.map((entry) => normalizeRepoPath(entry));
      targets = collected.changes.filter(
        (change) => normalized.includes(change.path) || (change.oldPath ? normalized.includes(change.oldPath) : false),
      );
    }
    const { patch } = await buildDiffForChanges(ctx, targets, {
      mode,
      commitSha,
      ignoreWhitespace,
      contextLines: 3,
      baseRef: collected.baseRef,
    });
    const document = buildDiffDocumentFromPatch(patch, statuses);
    const revisionSource = [
      ctx.workspaceId,
      mode,
      commitSha ?? '',
      ...document.files.map((file) => `${file.path}:${file.status}:${file.old_path ?? ''}:${file.additions}:${file.deletions}`),
      ...document.rows.map((row) => `${row.row_index}:${row.sign ?? ''}:${row.text}`),
    ].join('\n');
    const revisionToken = hashText(revisionSource);
    const documentId = `doc-${hashText(`${ctx.workspaceId}:${mode}:${revisionToken}`).slice(0, 16)}`;
    const manifest: DiffDocumentManifest = {
      workspace_id: ctx.workspaceId,
      mode,
      document_id: documentId,
      revision_token: revisionToken,
      ...(commitSha ? { commit_sha: commitSha } : {}),
      partial: false,
      total_rows: document.rows.length,
      chunk_size: CHUNK_SIZE,
      generated_at: new Date().toISOString(),
      files: document.files,
      stats: document.stats,
      expansion_ref: null,
      dynamic_blocks: [],
      initial_rows: {
        row_start: 0,
        row_end: Math.min(document.rows.length, CHUNK_SIZE),
        rows: document.rows.slice(0, CHUNK_SIZE),
      },
    };
    cacheDocument({ manifest, rows: document.rows });
    return manifest;
  });

  register(GIT_COMMANDS.getDiffDocumentRows, (params): DiffDocumentRowsResponse => {
    const document = loadDocument(params.document_id);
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
    const document = loadDocument(params.document_id);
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
    const document = loadDocument(params.document_id);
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
    const document = loadDocument(params.document_id);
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

  register(GIT_COMMANDS.getExpandedDiffHunk, async (params) => {
    const ctx = await resolveRepo(db, params);
    const filePath = typeof params.file_path === 'string' ? normalizeRepoPath(params.file_path) : '';
    if (!filePath) throw commandError('Expected a file path.', 'invalid_params');
    const mode = normalizedMode(params.mode, 'uncommitted');
    const commitSha = typeof params.commit_sha === 'string' && params.commit_sha.trim() ? params.commit_sha.trim() : undefined;
    const direction = String(params.direction ?? 'all');
    const count = toRangeNumber(params.count, 6);
    const contextLines = direction === 'all' ? 100000 : 3 + count;
    const collected = await collectChanges(ctx, mode, commitSha);
    const targets = collected.changes.filter((change) => change.path === filePath || change.oldPath === filePath);
    if (targets.length === 0) throw commandError('File not found in workspace changes.', 'not_found');
    const { patch } = await buildDiffForChanges(ctx, targets, {
      mode,
      commitSha,
      contextLines,
      baseRef: collected.baseRef,
    });
    const document = buildDiffDocumentFromPatch(patch, statusMapOf(targets));
    return {
      workspace_id: ctx.workspaceId,
      document_id: typeof params.document_id === 'string' ? params.document_id : null,
      file_path: filePath,
      hunk_row_index: toRangeNumber(params.hunk_row_index, 0),
      context_lines: direction === 'all' ? -1 : contextLines,
      rows: document.rows,
      total_rows: document.rows.length,
    };
  });

  register(GIT_COMMANDS.getWorkspaceFileDiff, async (params, ctx): Promise<WorkspaceFileDiff> => {
    const repo = await resolveRepo(db, params);
    const path = typeof params.path === 'string' && params.path.trim() ? normalizeRepoPath(params.path) : '';
    const mode = normalizedMode(params.mode, 'uncommitted');
    const commitSha = typeof params.commit_sha === 'string' && params.commit_sha.trim() ? params.commit_sha.trim() : undefined;
    const collected = await collectChanges(repo, mode, commitSha);
    const change = collected.changes.find((entry) => entry.path === path || entry.oldPath === path);
    if (!change) {
      return {
        workspace_id: repo.workspaceId,
        path,
        status: 'modified',
        old_path: null,
        old_content: null,
        new_content: null,
        error: 'File not found in workspace changes.',
      };
    }
    const { patch } = await buildDiffForChanges(repo, [change], {
      mode,
      commitSha,
      staged: params.staged === true,
      baseRef: collected.baseRef,
    });
    let oldContent = '';
    let newContent = '';
    if (change.status !== 'untracked' && change.status !== 'added') {
      const showRef = commitSha ?? 'HEAD';
      const old = await git(repo.root, ['show', `${showRef}:${change.oldPath ?? change.path}`], { allowFailure: true });
      oldContent = old.code === 0 ? old.stdout : '';
    }
    if (change.status !== 'deleted') {
      const abs = resolveRepoFile(repo.root, change.path);
      if (abs && existsSync(abs) && !statSync(abs).isDirectory()) {
        try {
          const buffer = readFileSync(abs);
          newContent = isBinaryBuffer(buffer) ? '' : buffer.toString('utf8');
        } catch {
          newContent = '';
        }
      }
    }
    const result: WorkspaceFileDiff = {
      workspace_id: repo.workspaceId,
      path: change.path,
      status: change.status,
      old_path: change.oldPath ?? null,
      old_content: oldContent,
      new_content: newContent,
      unified_diff: patch,
    };
    const requestId = typeof params.request_id === 'string' ? params.request_id : undefined;
    if (requestId) {
      ctx.send({
        type: 'workspace_file_diff',
        workspace_id: repo.workspaceId,
        path: change.path,
        status: change.status,
        old_path: change.oldPath ?? null,
        old_content: oldContent,
        new_content: newContent,
        commit_sha: commitSha ?? null,
        request_id: requestId,
      });
    }
    return result;
  });

  const commitHandler: Handler = async (params, ctx): Promise<CommitWorkspaceResult> => {
    const repo = await resolveRepo(db, params);
    const rawPaths = Array.isArray(params.paths) ? params.paths : Array.isArray(params.files) ? params.files : null;
    const paths = rawPaths ? rawPaths.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0) : null;
    const message = (typeof params.message === 'string' && params.message.trim()) || 'Update workspace files';
    const author = {
      name: typeof params.author_name === 'string' ? params.author_name : typeof params.author === 'string' ? params.author : undefined,
      email: typeof params.author_email === 'string' ? params.author_email : undefined,
    };
    const result = await commitWorkspace(repo, paths, message, author);
    if (!result.success) throw commandError(result.error ?? 'No changes to commit.', 'no_changes');
    if (result.status) await broadcastChanges(ctx.broadcast ?? broadcast, repo, result.status);
    return result;
  };
  registerAll([GIT_COMMANDS.commitWorkspaceBranch, GIT_COMMANDS.commitWorkspaceFiles, GIT_COMMANDS.commit], commitHandler);

  register(GIT_COMMANDS.pushWorkspaceBranch, async (params, ctx) => {
    const repo = await resolveRepo(db, params);
    const result = await git(repo.root, ['push'], { allowFailure: true });
    if (result.code !== 0) throw commandError(cleanGitError(result.stderr || result.stdout, 'Could not push the branch.'), 'git_error');
    const status = await buildStatus(repo);
    await broadcastChanges(ctx.broadcast ?? broadcast, repo, status);
    return { success: true, workspace_id: repo.workspaceId, branch: status.currentBranch, pushed: status.ahead };
  });

  register(GIT_COMMANDS.pullWorkspaceBranch, async (params, ctx) => {
    const repo = await resolveRepo(db, params);
    const result = await git(repo.root, ['pull', '--ff-only'], { allowFailure: true });
    if (result.code !== 0) throw commandError(cleanGitError(result.stderr || result.stdout, 'Could not pull the branch.'), 'git_error');
    const status = await buildStatus(repo);
    await broadcastChanges(ctx.broadcast ?? broadcast, repo, status);
    return { success: true, workspace_id: repo.workspaceId, branch: status.currentBranch, updated: true };
  });

  register(GIT_COMMANDS.checkWorkspaceSafety, async (params) => {
    const repo = await resolveRepo(db, params);
    const status = await buildStatus(repo);
    return {
      workspace_id: repo.workspaceId,
      safe: !status.hasUncommittedChanges && !status.hasUnpushedCommits,
      has_uncommitted_changes: status.hasUncommittedChanges,
      has_unpushed_commits: status.hasUnpushedCommits,
    };
  });

  const logHandler: Handler = async (params): Promise<GitLogResult> => {
    const repo = await resolveRepo(db, params);
    const rawLimit = Number(params.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(500, Math.floor(rawLimit)) : 30;
    return { workspace_id: repo.workspaceId, commits: await collectCommits(repo, limit) };
  };
  registerAll([GIT_COMMANDS.listWorkspaceCommits, GIT_COMMANDS.log], logHandler);

  register(GIT_COMMANDS.checkout, async (params, ctx): Promise<GitCheckoutResult> => {
    const repo = await resolveRepo(db, params);
    const branch = String(params.branch ?? params.name ?? '').trim();
    if (!branch || branch.startsWith('-') || branch.includes('..') || !/^[A-Za-z0-9._/-]+$/.test(branch)) {
      throw commandError('Enter a valid branch name.', 'invalid_params');
    }
    const create = params.create === true;
    const previous = await currentBranchOf(repo.root);
    const result = await git(repo.root, create ? ['checkout', '-b', branch] : ['checkout', branch], { allowFailure: true });
    if (result.code !== 0) throw commandError(cleanGitError(result.stderr || result.stdout, `Could not switch to ${branch}.`), 'git_error');
    const status = await buildStatus(repo);
    await broadcastChanges(ctx.broadcast ?? broadcast, repo, status);
    return {
      workspace_id: repo.workspaceId,
      branch: status.currentBranch ?? branch,
      previous,
      created: create,
      status,
    };
  });

  register(GIT_COMMANDS.stage, async (params, ctx): Promise<GitStageResult> => {
    const repo = await resolveRepo(db, params);
    const rawPaths = collectPaths(params);
    if (rawPaths.length === 0) throw commandError('Choose a file to stage.', 'invalid_params');
    const paths = rawPaths.map((entry) => normalizeRepoPath(entry));
    for (const path of paths) {
      if (!resolveRepoFile(repo.root, path)) throw commandError(`Invalid file path: ${path}`, 'invalid_path');
    }
    const unstage = params.staged === false || params.unstage === true;
    let result: GitResult;
    if (unstage) {
      const head = await hasHead(repo.root);
      result = await git(repo.root, head ? ['reset', '-q', 'HEAD', '--', ...paths] : ['rm', '--cached', '-r', '-q', '--', ...paths], { allowFailure: true });
    } else {
      result = await git(repo.root, ['add', '-A', '--', ...paths], { allowFailure: true });
    }
    if (result.code !== 0) throw commandError(cleanGitError(result.stderr || result.stdout, 'Could not update the staging area.'), 'git_error');
    const status = await buildStatus(repo);
    await broadcastChanges(ctx.broadcast ?? broadcast, repo, status);
    return { workspace_id: repo.workspaceId, staged: !unstage, paths, status };
  });

  const discardHandler = async (params: Record<string, unknown>, ctx: { broadcast: (payload: unknown) => void }): Promise<GitDiscardResult> => {
    const repo = await resolveRepo(db, params);
    const requested = collectPaths(params);
    const discarded = await discardChanges(repo, requested.length > 0 ? requested : null);
    const status = await buildStatus(repo);
    await broadcastChanges(ctx.broadcast ?? broadcast, repo, status);
    return {
      workspace_id: repo.workspaceId,
      path: requested.length === 1 ? requested[0]! : null,
      discarded,
      status,
    };
  };
  register(GIT_COMMANDS.discard, discardHandler);

  register(GIT_COMMANDS.discardWorkspaceFileDraft, async (params, ctx) => {
    const path = typeof params.path === 'string' ? params.path.trim() : '';
    if (!path) throw commandError('Expected a file path.', 'invalid_params');
    const result = await discardHandler({ ...params, paths: [path] }, ctx);
    return { success: true, workspace_id: result.workspace_id, path, discarded: result.discarded, status: result.status };
  });

  register(GIT_COMMANDS.discardAllWorkspaceFileDrafts, async (params, ctx) => {
    const result = await discardHandler({ ...params, paths: undefined, path: undefined }, ctx);
    return { success: true, workspace_id: result.workspace_id, discarded: result.discarded, status: result.status };
  });

  register(GIT_COMMANDS.getInlineReviewComments, (params) => {
    const workspaceId = workspaceIdOf(params);
    if (!workspaceId) throw commandError('Missing workspace id.', 'invalid_params');
    const path = typeof params.path === 'string' ? params.path : null;
    const comments = readReviewComments(db, workspaceId);
    return { workspace_id: workspaceId, comments: path ? comments.filter((comment) => comment.path === path) : comments };
  });

  register(GIT_COMMANDS.saveInlineReviewComment, (params) => {
    const workspaceId = workspaceIdOf(params);
    if (!workspaceId) throw commandError('Missing workspace id.', 'invalid_params');
    const comments = readReviewComments(db, workspaceId);
    const now = new Date().toISOString();
    const author = String(params.author ?? 'you');
    const parentId = typeof params.parent_id === 'string' ? params.parent_id : null;
    if (parentId) {
      const parent = comments.find((comment) => comment.id === parentId);
      if (!parent) throw commandError('Unknown review comment.', 'not_found');
      const body = String(params.body ?? '').trim();
      if (!body) throw commandError('Comment body is required.', 'invalid_params');
      const reply: InlineReviewReply = {
        id: `reply-${hashText(`${parentId}:${body}:${now}`).slice(0, 12)}`,
        author,
        body,
        createdAt: now,
      };
      parent.replies = [...(parent.replies ?? []), reply];
      writeReviewComments(db, workspaceId, comments);
      return { comment: parent, reply };
    }
    const existingId = typeof params.id === 'string' ? params.id : typeof params.comment_id === 'string' ? params.comment_id : null;
    if (existingId) {
      const existing = comments.find((comment) => comment.id === existingId);
      if (!existing) throw commandError('Unknown review comment.', 'not_found');
      if (typeof params.body === 'string' && params.body.trim()) existing.body = params.body.trim();
      if (typeof params.resolved === 'boolean') existing.resolved = params.resolved;
      if (typeof params.outdated === 'boolean') existing.outdated = params.outdated;
      existing.updatedAt = now;
      writeReviewComments(db, workspaceId, comments);
      return { comment: existing };
    }
    const body = String(params.body ?? '').trim();
    if (!body) throw commandError('Comment body is required.', 'invalid_params');
    const comment: InlineReviewComment = {
      id: `review-comment-${hashText(`${workspaceId}:${params.path}:${params.line}:${body}:${now}`).slice(0, 12)}`,
      workspaceId,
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
    comments.push(comment);
    writeReviewComments(db, workspaceId, comments);
    return { comment };
  });

  register(GIT_COMMANDS.deleteInlineReviewComment, (params) => {
    const workspaceId = workspaceIdOf(params);
    if (!workspaceId) throw commandError('Missing workspace id.', 'invalid_params');
    const id = String(params.id ?? params.comment_id ?? '');
    const comments = readReviewComments(db, workspaceId);
    const remaining = comments.filter((comment) => comment.id !== id);
    const removed = remaining.length !== comments.length;
    if (removed) writeReviewComments(db, workspaceId, remaining);
    return { success: removed };
  });
}
