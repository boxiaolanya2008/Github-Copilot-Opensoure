# Diff feature

Git status and diff view components reconstructed from `DiffSurfaceV4`, `DiffViewer`, `DiffStat`, and `WorkspaceDiffViewMenu`.

Import from `@/features/diff`:

- `DiffViewer` — load and render the pending changes of a workspace (`git.status` + `git.diff`), with file list, hunk folding, wrap lines, and inline comments.
- `GitWorkspacePanel` — branch checkout, discard, commit, and commit log around the diff viewer.
- `DiffStat` — `+N -M` badge.
- `DiffHunkView` — one hunk with line numbers, sign column, context folding, and comment anchors.
- `InlineCommentCard` / `InlineCommentComposer` — review comment card and composer.
- `DiffFileList` — changed-file sidebar with search and status glyphs.

Shared types and unified-diff parsing live in `shared/src/domain/git.ts`; RPC handlers live in `backend/src/commands/git.ts`.

See [docs/subsystems/12-git-diff.md](../../../../docs/subsystems/12-git-diff.md).
