# features/diff

Faithful reconstruction of the Copilot desktop Git diff surface (`DiffSurfaceV4` + `DiffViewer` chunks), backed by real local Git data.

## Exports

- `DiffViewer({ workspaceId?, path?, mode?, commitSha?, ignoreWhitespace?, wrapLines?, className?, style? })` — workspace diff view. Fetches the diff document manifest and rows over the flat WS protocol (`get_diff_document_manifest` / `get_diff_document_rows`), shows `Loading changes...`, error (`Couldn't load changes.` + backend message + `Retry`), empty (`No uncommitted changes.` / `No unresolved conflicts` / `No changes in this commit` / `No files changed`) and no-workspace states, a changed-files sidebar (`DiffFileList`, only when no `path` is pinned) and the diff surface (`DiffSurface`). Refreshes automatically on `git_status_result` / `workspace_changed` for its workspace. The outer toolbar lives in the host panel (`ChangesTab`), not here.
- `DiffSurface` — root `data-testid="diff-surface-v4"` with the original `bg-muted` background (or `bg-default` when `spacedFileBlocks` is set), sticky file headers, hunk rows (`diff-row-hunk` / `diff-row-hunk-notice` / `diff-row-hunk-notice-last`), inline review comment cards (reply / resolve / delete persisted through `save_inline_review_comment` / `delete_inline_review_comment`), horizontal scrollbar.
- `DiffFileList` — changed files list with `Filter files...` search, status icons, comment counts, `Has review annotations` dot and `DiffStat`.
- `DiffFileHeader` — original `diff-file-header-*` header with rename arrow, `Generated` badge, stat badge, `Reviewed` checkbox and hover-only trailing open-file action.
- `DiffHunkView` / `DiffCodeRow` — unified diff hunk rows with old/new line numbers, `diff-line-selection-indicator` and `diff-row-add` / `diff-row-del` / `diff-row-ctx` coloring using the original classes. Hunk headers are plain rows as in the bundle.
- `DiffStat` — `+insertions` / `-deletions` badge (`text-success` / `text-danger`) rendered from `insertions`/`deletions` (or the `added`/`removed` aliases), optional `size` (`small` default, `ui`) and `className`. A create with `deletions` 0 renders only `+N` (e.g. `+93`); both zero returns `null`. Exposes `data-testid="diff-stat"` with `diff-stat-insertions` / `diff-stat-deletions` children. Used by `DiffToolCard`, `FileChangesTool`, `ToolCallGroup`, `DiffFileHeader`, `DiffFileList` and `conversation/WriteFileTool.tsx` (`+N` on Create cards); covered by `tests/r9b-tool-diff.test.ts`.
- `DiffHorizontalScrollbar` — original `diff-horizontal-scrollbar` component.
- `InlineCommentCard` — review thread card (`rounded-large border border-default bg-default`, header/body/reply footer).
- `gitClient` helpers — `getDiffDocumentManifest`, `getDiffDocumentRows`, `getWorkspaceFileDiff`, `getInlineReviewComments`, `saveInlineReviewComment`, `deleteInlineReviewComment`, `getGitStatus`, `getBranches`, `getWorkspaceChanges`, `getWorkspaceChangesSummary`, `diffWorkspace`, `getWorkspaceCommits`, `stageWorkspacePaths`, `discardWorkspacePaths`, `discardWorkspaceFile`, `checkoutWorkspaceBranch`, `commitWorkspaceChanges`.

## Notes

- Styles come from `frontend/src/styles/original/diff-surface.css` (original `DiffSurfaceV4-BGsAOV3i.css`), `diff-viewer.css` (original `DiffViewer-B4azO_hV.css`) and the original utility classes imported by `styles/original/index.css`; no new design tokens are introduced.
- Shared diff computation (`computeLineDiff`, `buildHunks`, `buildUnifiedDiff`, `parseUnifiedDiff`, `buildDiffDocumentFromPatch`) lives in `shared/src/domain/git.ts`.
- No demo diff or fake workspace data: without a workspace the viewer renders `No workspace selected`; non-Git folders surface the backend error (`This folder is not a Git repository.`); clean repositories show `No uncommitted changes.` / `No files changed`.
