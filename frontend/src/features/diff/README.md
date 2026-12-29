# features/diff

Faithful reconstruction of the Copilot desktop Git diff surface (`DiffSurfaceV4` + `DiffViewer` chunks).

## Exports

- `DiffViewer({ workspaceId?, path?, mode? })` — main workspace diff view. Fetches the diff document manifest and rows over the flat WS protocol (`get_diff_document_manifest` / `get_diff_document_rows`), shows loading / error / empty states, a changed-files sidebar (`DiffFileList`) and the diff surface (`DiffSurface`).
- `DiffSurface` — sticky file headers, collapsible hunks, inline review comment cards, horizontal scrollbar.
- `DiffFileList` — changed files list with file filter, status icons, comment counts and `DiffStat`.
- `DiffFileHeader` — original `diff-file-header-*` header with rename arrow, stat badge and `Reviewed` checkbox.
- `DiffHunkView` / `DiffCodeRow` — unified diff hunk rows using the original `.diff-row`, `.diff-cell-*`, `.diff-code-scroll-text` classes.
- `DiffStat` — `+insertions` / `-deletions` badge (`text-success` / `text-danger`).
- `DiffHorizontalScrollbar` — original `diff-horizontal-scrollbar` component.
- `InlineCommentCard` — review thread card (`rounded-large border border-default bg-default`, header/body/reply footer).
- `gitClient` helpers — `getDiffDocumentManifest`, `getDiffDocumentRows`, `getWorkspaceFileDiff`, `getInlineReviewComments`, `saveInlineReviewComment`, `getGitStatus`, `getBranches`. (`get_workspace_changes` is owned by the workspaces domain.)

## Notes

- Styles come from `frontend/src/styles/original/DiffSurfaceV4-BGsAOV3i.css`, `DiffViewer-B4azO_hV.css` and the original utility classes in `App-qt0aIhk0.css`; no new design tokens are introduced.
- Shared diff computation (`computeLineDiff`, `buildHunks`, `buildUnifiedDiff`, `parseUnifiedDiff`, `buildDiffRowsForFile`) lives in `shared/src/domain/git.ts`.
