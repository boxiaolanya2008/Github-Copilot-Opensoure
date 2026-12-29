# features/diff

Faithful reconstruction of the Copilot desktop Git diff surface (`DiffSurfaceV4` + `DiffViewer` chunks), backed by real local Git data.

## Exports

- `DiffViewer({ workspaceId?, path?, mode?, commitSha?, ignoreWhitespace?, wrapLines?, className?, style? })` — workspace diff view. Fetches the diff document manifest and rows over the flat WS protocol (`get_diff_document_manifest` / `get_diff_document_rows`), shows loading / error (with backend message) / empty / no-workspace states, a summary bar with a `Refresh` button, a changed-files sidebar (`DiffFileList`) and the diff surface (`DiffSurface`). Refreshes automatically on `git_status_result` / `workspace_changed` for its workspace.
- `DiffSurface` — sticky file headers, collapsible hunks, inline review comment cards (reply / resolve / delete persisted through `save_inline_review_comment` / `delete_inline_review_comment`), horizontal scrollbar.
- `DiffFileList` — changed files list with file filter, status icons, comment counts and `DiffStat`.
- `DiffFileHeader` — original `diff-file-header-*` header with rename arrow, stat badge and `Reviewed` checkbox.
- `DiffHunkView` / `DiffCodeRow` — unified diff hunk rows with old/new line numbers and `diff-row-add` / `diff-row-del` / `diff-row-ctx` coloring using the original classes.
- `DiffStat` — `+insertions` / `-deletions` badge (`text-success` / `text-danger`).
- `DiffHorizontalScrollbar` — original `diff-horizontal-scrollbar` component.
- `InlineCommentCard` — review thread card (`rounded-large border border-default bg-default`, header/body/reply footer).
- `gitClient` helpers — `getDiffDocumentManifest`, `getDiffDocumentRows`, `getWorkspaceFileDiff`, `getInlineReviewComments`, `saveInlineReviewComment`, `deleteInlineReviewComment`, `getGitStatus`, `getBranches`, `getWorkspaceChanges`, `getWorkspaceChangesSummary`, `diffWorkspace`, `getWorkspaceCommits`, `stageWorkspacePaths`, `discardWorkspacePaths`, `discardWorkspaceFile`, `checkoutWorkspaceBranch`, `commitWorkspaceChanges`.

## Notes

- Styles come from `frontend/src/styles/original/DiffSurfaceV4-BGsAOV3i.css`, `DiffViewer-B4azO_hV.css` and the original utility classes in `App-qt0aIhk0.css`; no new design tokens are introduced.
- Shared diff computation (`computeLineDiff`, `buildHunks`, `buildUnifiedDiff`, `parseUnifiedDiff`, `buildDiffDocumentFromPatch`) lives in `shared/src/domain/git.ts`.
- No demo diff or fake workspace data: without a workspace the viewer renders `No workspace selected`; non-Git folders surface the backend error (`This folder is not a Git repository.`); clean repositories show `No uncommitted changes.` / `No files changed`.
