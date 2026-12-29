# 12 — Git operations and Diff view

## Scope

Workspace git state (status, diff, branches, checkout, commit, log, discard) and the diff viewer surface. Shared contract lives in `shared/src/domain/git.ts`, backend commands in `backend/src/commands/git.ts`, UI in `frontend/src/features/diff/`.

## Shared contract (`shared/src/domain/git.ts`)

- Types: `GitFileStatus` (`added | modified | deleted | renamed | untracked`), `DiffLineKind` (`add | del | ctx | hunk`), `DiffLine { type, text, oldNumber?, newNumber? }`, `HunkRange`, `DiffHunk { header, lines, oldStart, oldLines, newStart, newLines }`, `GitFileChange { path, status, additions, deletions, oldPath? }`, `GitStatusResult`, `GitDiffResult { workspaceId, path, status, oldPath?, unified, hunks, additions, deletions, binary }`, `GitCommit`, `GitLogResult`, `GitCheckoutResult`, `GitCommitResult`, `GitDiscardResult`, `DiffComment`, parameter types, `GitUpdatedEvent`.
- Constants: `GIT_METHODS` (RPC names), `GIT_UPDATED_EVENT = 'git.updated'`, `DEFAULT_GIT_WORKSPACE = 'default'`.
- Helpers: `parseUnifiedDiff(unified)` → `DiffHunk[]` with old/new line numbers, `parseHunkHeader(header)` → `HunkRange | null`, `countDiffLines(hunks)` → `{ additions, deletions }`, `flattenDiffHunk(hunk)`.

## RPC commands (`backend/src/commands/git.ts`)

`registerCommands(registry, deps)` with `deps.db: DatabaseSync`. The module creates its own tables on registration:

- `git_workspaces(workspace_id PK, current_branch, branches JSON, updated_at)`
- `git_changes(workspace_id, branch, path, status, old_path, unified, additions, deletions, PK (workspace_id, branch, path))`
- `git_commits(id AUTOINCREMENT, workspace_id, sha, message, author, branch, created_at, files JSON)`

| Method | Params | Result |
|---|---|---|
| `git.status` | `{ workspaceId? }` | `GitStatusResult` — `{ workspaceId, branch, files, additions, deletions, clean }` |
| `git.diff` | `{ workspaceId?, path? }` | `GitDiffResult` — full unified text plus parsed hunks; without `path` picks the first changed file; `NOT_FOUND` when clean or path not changed |
| `git.branches` | `{ workspaceId? }` | `string[]` |
| `git.checkout` | `{ workspaceId?, branch }` | `{ branch, files }`; unknown branch → `NOT_FOUND`, empty branch → `BAD_REQUEST`; broadcasts `git.updated` |
| `git.commit` | `{ workspaceId?, message }` | `{ commit, remaining: [] }`; empty message → `BAD_REQUEST`, clean tree → `CONFLICT`; clears pending changes for the current branch and broadcasts `git.updated` |
| `git.log` | `{ workspaceId?, limit? }` | `{ workspaceId, branch, commits }` newest first, limit clamped 1–100 (default 20) |
| `git.discard` | `{ workspaceId?, path }` | `{ path, remaining }`; broadcasts `git.updated` |

Event: `git.updated` with payload `{ workspaceId, action: 'checkout' | 'commit' | 'discard', path? }`, broadcast to all clients; frontends filter by `workspaceId`.

### Demo seed

On first access per `workspaceId` (default `default`) the workspace is seeded with:

- Branches `main` (current), `feature/diff-comments`, `fix/hunk-folding`.
- `main` changes: `frontend/src/features/diff/DiffViewer.tsx` (modified, 2 hunks), `shared/src/domain/git.ts` (added), `backend/src/commands/git.ts` (modified), `docs/research/12-git-diff.md` (renamed from `12-diff-viewer.md`), `docs/notes/diff-folding.md` (deleted), `frontend/src/features/diff/diff.css` (untracked).
- `feature/diff-comments`: modified `InlineCommentCard.tsx` and `shared/src/domain/git.ts`.
- `fix/hunk-folding`: modified `DiffHunkView.tsx`.
- Five seeded commits across branches so `git.log` is populated before any user commit.

Additions/deletions are always derived from the parsed unified text.

## Frontend (`frontend/src/features/diff/`)

`index.tsx` exports:

- `DiffViewer({ workspaceId?, path?, author?, showFileList?, className?, onPathChange? })` — loads `git.status` and `git.diff` through `invoke`; shows changed-file list (when no `path` prop or `showFileList` true) plus a diff pane with path, status badge, `DiffStat`, open-comment count, wrap-lines toggle, collapse/expand all, refresh. Handles loading (skeleton), empty (clean tree / no file selected / binary / no hunks), and error (retry) states. Subscribes to `git.updated` to refresh.
- `DiffStat({ additions, deletions, size?, className? })` — `+N -M` badge, `null` when zero.
- `DiffHunkView({ hunk, hunkIndex?, path?, collapsed?, onToggleCollapse?, comments?, wrapLines?, foldContext?, onAddComment?, onResolveComment?, onDeleteComment? })` — hunk header row, add/del/ctx rows with old/new line numbers and sign, hunk collapse, leading/trailing context folding when a context run exceeds 3 lines, line-anchored comment composer (`+` button on hover), inline comment cards. Works uncontrolled with only `hunk` passed.
- `InlineCommentCard({ comment, onResolve?, onDelete? })` and `InlineCommentComposer({ line, side?, path?, onSubmit, onCancel? })`.
- `DiffFileList({ files, selectedPath?, onSelect, loading?, error?, onRetry?, title? })` — search filter, status glyphs (A/M/D/R/U), per-file stats, loading/error/empty states.
- `GitWorkspacePanel({ workspaceId?, className? })` — full git workflow: branch select + checkout, status summary, changed-file list, embedded diff viewer, discard selected file (with confirm), commit message box + commit, recent commit log. Subscribes to `git.updated`.

Comments are stored per `workspaceId` + `path` in `localStorage` under `copilot-rebuild.diff-comments:<workspaceId>:<path>`; the author defaults to `you` (override via the `author` prop).

CSS classes use the `diff-` / `git-` prefixes and resolve against the global tokens (`--bg-subtle`, `--success-soft`, `--danger-soft`, `--accent`, …) with literal fallbacks, so light and dark themes both work. Styles are imported by `DiffViewer.tsx` and `GitWorkspacePanel.tsx`.

Consumers: workspace views (worker-10) can mount `GitWorkspacePanel` or `DiffViewer`; pull request views (worker-14) can import `DiffViewer`, `DiffStat`, `DiffHunkView`, and `type { GitDiffResult }`.

## Verification

- `npx tsc --noEmit -p shared` (no errors from `domain/git.ts`)
- `npx tsc --noEmit -p backend` (no errors from `commands/git.ts`)
- `npx tsc --noEmit -p frontend` (no errors from `features/diff/**`)
- Smoke-tested all seven RPC commands against an in-memory `DatabaseSync` (status/diff/rename parsing, branch checkout, commit clearing changes, log ordering, discard, and NOT_FOUND/BAD_REQUEST/CONFLICT error paths).

## Related

- Research: [../research/12-git-diff.md](../research/12-git-diff.md)
- Transport: `frontend/src/lib/transport.ts`, `backend/src/registry.ts`
