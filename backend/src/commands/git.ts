import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { RpcError } from '@copilot-rebuild/shared';
import {
  DEFAULT_GIT_WORKSPACE,
  GIT_METHODS,
  GIT_UPDATED_EVENT,
  countDiffLines,
  parseUnifiedDiff,
  type GitCheckoutParams,
  type GitCheckoutResult,
  type GitCommit,
  type GitCommitParams,
  type GitCommitResult,
  type GitDiffParams,
  type GitDiffResult,
  type GitDiscardParams,
  type GitDiscardResult,
  type GitFileChange,
  type GitFileStatus,
  type GitLogParams,
  type GitLogResult,
  type GitStatusResult,
  type GitUpdatedEvent,
  type GitWorkspaceParams,
} from '@copilot-rebuild/shared/domain/git';
import type { CommandContext, CommandRegistry } from '../registry';
import { parseJson } from '../db';

export interface GitCommandDeps {
  db: DatabaseSync;
}

interface GitWorkspaceRow {
  workspace_id: string;
  current_branch: string;
  branches: string;
  updated_at: string;
}

interface GitChangeRow {
  workspace_id: string;
  branch: string;
  path: string;
  status: GitFileStatus;
  old_path: string | null;
  unified: string;
  additions: number;
  deletions: number;
}

interface GitCommitRow {
  sha: string;
  message: string;
  author: string;
  branch: string;
  created_at: string;
  files: string;
}

interface SeededChange {
  path: string;
  status: GitFileStatus;
  oldPath?: string;
  unified: string;
}

interface SeededCommit {
  sha: string;
  message: string;
  author: string;
  branch: string;
  ageHours: number;
}

const DEFAULT_BRANCH = 'main';

const BRANCH_NAMES = [DEFAULT_BRANCH, 'feature/diff-comments', 'fix/hunk-folding'];

const MAIN_CHANGES: SeededChange[] = [
  {
    path: 'frontend/src/features/diff/DiffViewer.tsx',
    status: 'modified',
    unified: [
      'diff --git a/frontend/src/features/diff/DiffViewer.tsx b/frontend/src/features/diff/DiffViewer.tsx',
      'index 3f2a1c4..9b7e2d1 100644',
      '--- a/frontend/src/features/diff/DiffViewer.tsx',
      '+++ b/frontend/src/features/diff/DiffViewer.tsx',
      '@@ -18,6 +18,8 @@ export function DiffViewer({ workspaceId, path }: DiffViewerProps) {',
      '   const [status, setStatus] = useState<GitStatusResult | null>(null)',
      '   const [diff, setDiff] = useState<GitDiffResult | null>(null)',
      '   const [error, setError] = useState<string | null>(null)',
      "+  const [viewMode, setViewMode] = useState<DiffViewMode>('unified')",
      '+  const [wrapLines, setWrapLines] = useState(false)',
      ' ',
      '   useEffect(() => {',
      '     let cancelled = false',
      '@@ -30,6 +32,8 @@ export function DiffViewer({ workspaceId, path }: DiffViewerProps) {',
      '         if (!cancelled) setDiff(result)',
      '       })',
      '-      .catch((err) => setError(String(err)))',
      '+      .catch((err) => {',
      '+        if (!cancelled) setError(err instanceof Error ? err.message : String(err))',
      '+      })',
      '     return () => {',
      '       cancelled = true',
      '     }',
      '',
    ].join('\n'),
  },
  {
    path: 'shared/src/domain/git.ts',
    status: 'added',
    unified: [
      'diff --git a/shared/src/domain/git.ts b/shared/src/domain/git.ts',
      'new file mode 100644',
      'index 0000000..6c1f0aa',
      '--- /dev/null',
      '+++ b/shared/src/domain/git.ts',
      '@@ -0,0 +1,13 @@',
      "+export type GitFileStatus = 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked'",
      '+',
      '+export interface GitFileChange {',
      '+  path: string',
      '+  status: GitFileStatus',
      '+  additions: number',
      '+  deletions: number',
      '+}',
      '+',
      '+export interface DiffLine {',
      "+  type: 'add' | 'del' | 'ctx' | 'hunk'",
      '+  text: string',
      '+}',
      '',
    ].join('\n'),
  },
  {
    path: 'backend/src/commands/git.ts',
    status: 'modified',
    unified: [
      'diff --git a/backend/src/commands/git.ts b/backend/src/commands/git.ts',
      'index 1c8d4a2..f0b6e19 100644',
      '--- a/backend/src/commands/git.ts',
      '+++ b/backend/src/commands/git.ts',
      '@@ -1,4 +1,7 @@',
      " import type { CommandRegistry } from '../registry'",
      " import type { DatabaseSync } from 'node:sqlite'",
      "+import { parseUnifiedDiff } from '@copilot-rebuild/shared'",
      ' ',
      '-export function registerCommands(registry: CommandRegistry, deps: unknown): void {}',
      '+export function registerCommands(registry: CommandRegistry, deps: unknown): void {',
      "+  registry.register('git.status', (params) => readStatus(deps as GitCommandDeps, params))",
      '+}',
      '',
    ].join('\n'),
  },
  {
    path: 'docs/research/12-git-diff.md',
    status: 'renamed',
    oldPath: 'docs/research/12-diff-viewer.md',
    unified: [
      'diff --git a/docs/research/12-diff-viewer.md b/docs/research/12-git-diff.md',
      'similarity index 90%',
      'rename from docs/research/12-diff-viewer.md',
      'rename to docs/research/12-git-diff.md',
      'index 5b1c8d2..e7f3a90 100644',
      '--- a/docs/research/12-diff-viewer.md',
      '+++ b/docs/research/12-git-diff.md',
      '@@ -1,2 +1,2 @@',
      ' # Diff viewer research',
      '-The diff surface renders unified rows only.',
      '+The diff surface renders unified and split rows with foldable context.',
      '',
    ].join('\n'),
  },
  {
    path: 'docs/notes/diff-folding.md',
    status: 'deleted',
    unified: [
      'diff --git a/docs/notes/diff-folding.md b/docs/notes/diff-folding.md',
      'deleted file mode 100644',
      'index 4a9e7c1..0000000',
      '--- a/docs/notes/diff-folding.md',
      '+++ /dev/null',
      '@@ -1,4 +0,0 @@',
      '-# Diff folding notes',
      '-',
      '-- Context edges fold when a run is longer than three lines.',
      '-- Hover a hunk header to collapse it.',
      '',
    ].join('\n'),
  },
  {
    path: 'frontend/src/features/diff/diff.css',
    status: 'untracked',
    unified: [
      'diff --git a/frontend/src/features/diff/diff.css b/frontend/src/features/diff/diff.css',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/frontend/src/features/diff/diff.css',
      '@@ -0,0 +1,8 @@',
      '+.diff-row { display: grid; grid-template-columns: 48px 48px 24px minmax(0, 1fr); }',
      '+.diff-row-add { background: var(--diff-add-line); }',
      '+.diff-row-del { background: var(--diff-del-line); }',
      '+.diff-row-ctx { background: transparent; }',
      '+.diff-row-hunk { background: var(--bg-subtle); color: var(--fg-muted); }',
      '+.diff-line-number { text-align: right; user-select: none; }',
      '+.diff-line-text { white-space: pre; padding-left: 8px; }',
      '+.diff-line-text.is-wrapped { white-space: pre-wrap; }',
      '',
    ].join('\n'),
  },
];

const BRANCH_CHANGES: Record<string, SeededChange[]> = {
  [DEFAULT_BRANCH]: MAIN_CHANGES,
  'feature/diff-comments': [
    {
      path: 'frontend/src/features/diff/InlineCommentCard.tsx',
      status: 'modified',
      unified: [
        'diff --git a/frontend/src/features/diff/InlineCommentCard.tsx b/frontend/src/features/diff/InlineCommentCard.tsx',
        'index 7a2e9c4..d5b1f08 100644',
        '--- a/frontend/src/features/diff/InlineCommentCard.tsx',
        '+++ b/frontend/src/features/diff/InlineCommentCard.tsx',
        '@@ -1,5 +1,10 @@',
        " import { timeAgo } from '@/lib/utils'",
        ' ',
        '-export function InlineCommentCard({ comment }: { comment: DiffComment }) {',
        '-  return <div className="diff-comment">{comment.body}</div>',
        '+export function InlineCommentCard({ comment, onResolve }: InlineCommentCardProps) {',
        '+  return (',
        "+    <div className={`diff-comment${comment.resolved ? ' is-resolved' : ''}`}>",
        '+      <p>{comment.body}</p>',
        '+      <button onClick={() => onResolve?.(comment.id)}>Resolve</button>',
        '+    </div>',
        '+  )',
        ' }',
        '',
      ].join('\n'),
    },
    {
      path: 'shared/src/domain/git.ts',
      status: 'modified',
      unified: [
        'diff --git a/shared/src/domain/git.ts b/shared/src/domain/git.ts',
        'index 6c1f0aa..a3d8b52 100644',
        '--- a/shared/src/domain/git.ts',
        '+++ b/shared/src/domain/git.ts',
        '@@ -30,2 +30,13 @@ export interface GitFileChange {',
        '   deletions: number',
        ' }',
        '+',
        '+export interface DiffComment {',
        '+  id: string',
        '+  path: string',
        '+  line: number',
        "+  side: 'old' | 'new'",
        '+  author: string',
        '+  body: string',
        '+  createdAt: string',
        '+  resolved: boolean',
        '+}',
        '',
      ].join('\n'),
    },
  ],
  'fix/hunk-folding': [
    {
      path: 'frontend/src/features/diff/DiffHunkView.tsx',
      status: 'modified',
      unified: [
        'diff --git a/frontend/src/features/diff/DiffHunkView.tsx b/frontend/src/features/diff/DiffHunkView.tsx',
        'index 2e6f1b8..c94a7d3 100644',
        '--- a/frontend/src/features/diff/DiffHunkView.tsx',
        '+++ b/frontend/src/features/diff/DiffHunkView.tsx',
        '@@ -42,4 +42,6 @@ function classifyContextRuns(hunk: DiffHunk) {',
        "   const firstChange = hunk.lines.findIndex((line) => line.type !== 'ctx')",
        '   const lastChange = findLastChangeIndex(hunk.lines)',
        '   const leading = hunk.lines.slice(0, Math.max(firstChange, 0))',
        '+  const foldLeading = leading.length > CONTEXT_FOLD_THRESHOLD',
        '+  const foldTrailing = trailing.length > CONTEXT_FOLD_THRESHOLD',
        '   return { leading, trailing }',
        '',
      ].join('\n'),
    },
  ],
};

const SEEDED_COMMITS: SeededCommit[] = [
  {
    sha: 'a1c9e42',
    message: 'feat(diff): render unified hunks with line numbers and stats',
    author: 'octocat',
    branch: DEFAULT_BRANCH,
    ageHours: 49,
  },
  {
    sha: '7d3b0f1',
    message: 'refactor(git): extract status aggregation into backend commands',
    author: 'octocat',
    branch: DEFAULT_BRANCH,
    ageHours: 121,
  },
  {
    sha: 'c04e8aa',
    message: 'docs: add diff surface research notes',
    author: 'octocat',
    branch: DEFAULT_BRANCH,
    ageHours: 212,
  },
  {
    sha: 'e52d7c9',
    message: 'feat(diff): inline comment threads with resolve action',
    author: 'octocat',
    branch: 'feature/diff-comments',
    ageHours: 26,
  },
  {
    sha: '9b0f4a6',
    message: 'fix(diff): fold long leading and trailing context runs',
    author: 'octocat',
    branch: 'fix/hunk-folding',
    ageHours: 3,
  },
];

function ensureSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS git_workspaces (
      workspace_id TEXT PRIMARY KEY,
      current_branch TEXT NOT NULL,
      branches TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS git_changes (
      workspace_id TEXT NOT NULL,
      branch TEXT NOT NULL,
      path TEXT NOT NULL,
      status TEXT NOT NULL,
      old_path TEXT,
      unified TEXT NOT NULL,
      additions INTEGER NOT NULL DEFAULT 0,
      deletions INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (workspace_id, branch, path)
    );
    CREATE TABLE IF NOT EXISTS git_commits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id TEXT NOT NULL,
      sha TEXT NOT NULL,
      message TEXT NOT NULL,
      author TEXT NOT NULL,
      branch TEXT NOT NULL,
      created_at TEXT NOT NULL,
      files TEXT NOT NULL DEFAULT '[]'
    );
  `);
}

function normalizeWorkspaceId(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_GIT_WORKSPACE;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_GIT_WORKSPACE;
}

function resolveAuthor(db: DatabaseSync): string {
  try {
    const row = db.prepare('SELECT login FROM accounts ORDER BY is_default DESC, created_at ASC LIMIT 1').get() as
      | { login?: string }
      | undefined;
    if (row?.login) return row.login;
  } catch {
    // accounts table is optional for isolated git tests
  }
  return 'octocat';
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function insertChange(db: DatabaseSync, workspaceId: string, branch: string, change: SeededChange): void {
  const hunks = parseUnifiedDiff(change.unified);
  const { additions, deletions } = countDiffLines(hunks);
  db.prepare(
    `INSERT OR REPLACE INTO git_changes (workspace_id, branch, path, status, old_path, unified, additions, deletions)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(workspaceId, branch, change.path, change.status, change.oldPath ?? null, change.unified, additions, deletions);
}

function ensureWorkspace(db: DatabaseSync, workspaceId: string): GitWorkspaceRow {
  const existing = db
    .prepare('SELECT workspace_id, current_branch, branches, updated_at FROM git_workspaces WHERE workspace_id = ?')
    .get(workspaceId) as GitWorkspaceRow | undefined;
  if (existing) return existing;

  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO git_workspaces (workspace_id, current_branch, branches, updated_at) VALUES (?, ?, ?, ?)',
  ).run(workspaceId, DEFAULT_BRANCH, JSON.stringify(BRANCH_NAMES), now);

  for (const [branch, changes] of Object.entries(BRANCH_CHANGES)) {
    for (const change of changes) insertChange(db, workspaceId, branch, change);
  }

  const insertCommit = db.prepare(
    'INSERT INTO git_commits (workspace_id, sha, message, author, branch, created_at, files) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  for (const seeded of SEEDED_COMMITS) {
    insertCommit.run(
      workspaceId,
      seeded.sha,
      seeded.message,
      seeded.author,
      seeded.branch,
      hoursAgo(seeded.ageHours),
      JSON.stringify([]),
    );
  }

  return { workspace_id: workspaceId, current_branch: DEFAULT_BRANCH, branches: JSON.stringify(BRANCH_NAMES), updated_at: now };
}

function readBranchNames(workspace: GitWorkspaceRow): string[] {
  const parsed = parseJson<unknown>(workspace.branches, []);
  if (!Array.isArray(parsed)) return [workspace.current_branch];
  const names = parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  if (!names.includes(workspace.current_branch)) names.unshift(workspace.current_branch);
  return names;
}

function listFileChanges(db: DatabaseSync, workspaceId: string, branch: string): GitFileChange[] {
  const rows = db
    .prepare(
      `SELECT path, status, old_path, additions, deletions FROM git_changes
       WHERE workspace_id = ? AND branch = ? ORDER BY path ASC`,
    )
    .all(workspaceId, branch) as unknown as Pick<GitChangeRow, 'path' | 'status' | 'old_path' | 'additions' | 'deletions'>[];
  return rows.map((row) => ({
    path: row.path,
    status: row.status,
    additions: Number(row.additions),
    deletions: Number(row.deletions),
    ...(row.old_path ? { oldPath: row.old_path } : {}),
  }));
}

function readStatus(db: DatabaseSync, workspaceId: string): GitStatusResult {
  const workspace = ensureWorkspace(db, workspaceId);
  const files = listFileChanges(db, workspaceId, workspace.current_branch);
  const additions = files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = files.reduce((sum, file) => sum + file.deletions, 0);
  return {
    workspaceId,
    branch: workspace.current_branch,
    files,
    additions,
    deletions,
    clean: files.length === 0,
  };
}

function readDiff(db: DatabaseSync, workspaceId: string, requestedPath?: string): GitDiffResult {
  const workspace = ensureWorkspace(db, workspaceId);
  const branch = workspace.current_branch;
  let row: GitChangeRow | undefined;

  if (requestedPath) {
    row = db
      .prepare('SELECT * FROM git_changes WHERE workspace_id = ? AND branch = ? AND path = ?')
      .get(workspaceId, branch, requestedPath) as GitChangeRow | undefined;
    if (!row) {
      throw new RpcError('NOT_FOUND', `Path "${requestedPath}" has no pending changes on branch ${branch}`);
    }
  } else {
    row = db
      .prepare('SELECT * FROM git_changes WHERE workspace_id = ? AND branch = ? ORDER BY path ASC LIMIT 1')
      .get(workspaceId, branch) as GitChangeRow | undefined;
    if (!row) {
      throw new RpcError('NOT_FOUND', 'Working tree is clean; nothing to diff.');
    }
  }

  const unified = String(row.unified);
  const hunks = parseUnifiedDiff(unified);
  const counts = countDiffLines(hunks);
  return {
    workspaceId,
    path: row.path,
    status: row.status,
    ...(row.old_path ? { oldPath: row.old_path } : {}),
    unified,
    hunks,
    additions: counts.additions,
    deletions: counts.deletions,
    binary: hunks.length === 0 && /binary files/i.test(unified),
  };
}

function checkoutBranch(
  db: DatabaseSync,
  ctx: CommandContext,
  params: GitCheckoutParams,
): GitCheckoutResult {
  const workspaceId = normalizeWorkspaceId(params?.workspaceId);
  const target = typeof params?.branch === 'string' ? params.branch.trim() : '';
  if (!target) throw new RpcError('BAD_REQUEST', 'Branch name is required.');
  const workspace = ensureWorkspace(db, workspaceId);
  const branches = readBranchNames(workspace);
  if (!branches.includes(target)) {
    throw new RpcError('NOT_FOUND', `Branch "${target}" does not exist in workspace ${workspaceId}.`);
  }
  db.prepare('UPDATE git_workspaces SET current_branch = ?, updated_at = ? WHERE workspace_id = ?').run(
    target,
    new Date().toISOString(),
    workspaceId,
  );
  const event: GitUpdatedEvent = { workspaceId, action: 'checkout' };
  ctx.broadcast(GIT_UPDATED_EVENT, event);
  return { branch: target, files: listFileChanges(db, workspaceId, target) };
}

function commitChanges(db: DatabaseSync, ctx: CommandContext, params: GitCommitParams): GitCommitResult {
  const workspaceId = normalizeWorkspaceId(params?.workspaceId);
  const message = typeof params?.message === 'string' ? params.message.trim() : '';
  if (!message) throw new RpcError('BAD_REQUEST', 'Commit message is required.');

  const workspace = ensureWorkspace(db, workspaceId);
  const branch = workspace.current_branch;
  const files = listFileChanges(db, workspaceId, branch);
  if (files.length === 0) {
    throw new RpcError('CONFLICT', 'Nothing to commit: the working tree is clean.');
  }

  const author = resolveAuthor(db);
  const date = new Date().toISOString();
  const digest = createHash('sha1')
    .update([message, author, branch, date, ...files.map((file) => `${file.status}:${file.path}`)].join('\n'))
    .digest('hex');
  const commit: GitCommit = { sha: digest.slice(0, 7), message, author, date, branch, files };

  db.prepare(
    'INSERT INTO git_commits (workspace_id, sha, message, author, branch, created_at, files) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(workspaceId, commit.sha, commit.message, commit.author, commit.branch, commit.date, JSON.stringify(files));
  db.prepare('DELETE FROM git_changes WHERE workspace_id = ? AND branch = ?').run(workspaceId, branch);

  const event: GitUpdatedEvent = { workspaceId, action: 'commit' };
  ctx.broadcast(GIT_UPDATED_EVENT, event);
  return { commit, remaining: [] };
}

function readLog(db: DatabaseSync, params: GitLogParams | undefined): GitLogResult {
  const workspaceId = normalizeWorkspaceId(params?.workspaceId);
  const workspace = ensureWorkspace(db, workspaceId);
  const requested = Number(params?.limit);
  const limit = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), 100) : 20;
  const rows = db
    .prepare(
      `SELECT sha, message, author, branch, created_at, files FROM git_commits
       WHERE workspace_id = ? ORDER BY id DESC LIMIT ?`,
    )
    .all(workspaceId, limit) as unknown as GitCommitRow[];
  const commits: GitCommit[] = rows.map((row) => ({
    sha: row.sha,
    message: row.message,
    author: row.author,
    branch: row.branch,
    date: row.created_at,
    files: parseJson<GitFileChange[]>(row.files, []),
  }));
  return { workspaceId, branch: workspace.current_branch, commits };
}

function discardChange(db: DatabaseSync, ctx: CommandContext, params: GitDiscardParams): GitDiscardResult {
  const workspaceId = normalizeWorkspaceId(params?.workspaceId);
  const path = typeof params?.path === 'string' ? params.path.trim() : '';
  if (!path) throw new RpcError('BAD_REQUEST', 'File path is required.');
  const workspace = ensureWorkspace(db, workspaceId);
  const result = db
    .prepare('DELETE FROM git_changes WHERE workspace_id = ? AND branch = ? AND path = ?')
    .run(workspaceId, workspace.current_branch, path);
  if (Number(result.changes) === 0) {
    throw new RpcError('NOT_FOUND', `Path "${path}" has no pending changes in workspace ${workspaceId}.`);
  }
  const event: GitUpdatedEvent = { workspaceId, action: 'discard', path };
  ctx.broadcast(GIT_UPDATED_EVENT, event);
  return { path, remaining: listFileChanges(db, workspaceId, workspace.current_branch) };
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as GitCommandDeps;
  ensureSchema(db);

  registry.register(GIT_METHODS.status, (params: GitWorkspaceParams | undefined) =>
    readStatus(db, normalizeWorkspaceId(params?.workspaceId)),
  );

  registry.register(GIT_METHODS.diff, (params: GitDiffParams | undefined) => {
    const workspaceId = normalizeWorkspaceId(params?.workspaceId);
    const path = typeof params?.path === 'string' && params.path.trim().length > 0 ? params.path.trim() : undefined;
    return readDiff(db, workspaceId, path);
  });

  registry.register(GIT_METHODS.branches, (params: GitWorkspaceParams | undefined) => {
    const workspaceId = normalizeWorkspaceId(params?.workspaceId);
    return readBranchNames(ensureWorkspace(db, workspaceId));
  });

  registry.register(GIT_METHODS.checkout, (params: GitCheckoutParams, ctx: CommandContext) =>
    checkoutBranch(db, ctx, params),
  );

  registry.register(GIT_METHODS.commit, (params: GitCommitParams, ctx: CommandContext) =>
    commitChanges(db, ctx, params),
  );

  registry.register(GIT_METHODS.log, (params: GitLogParams | undefined) => readLog(db, params));

  registry.register(GIT_METHODS.discard, (params: GitDiscardParams, ctx: CommandContext) =>
    discardChange(db, ctx, params),
  );
}
