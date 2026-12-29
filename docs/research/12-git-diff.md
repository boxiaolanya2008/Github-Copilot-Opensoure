# Research 12 — Git operations and Diff surface

Source slice in `github-app-no-soure/files/github-exe-extracted/assets/`:

| Asset | Raw bytes | Role |
|---|---:|---|
| `DiffSurfaceV4-CsyEUOfd.js` | 365,568 | Row model, file headers, hunk rows, split view, review-thread rows, line selection |
| `DiffSurfaceV4-BGsAOV3i.css` | 14,747 | Row grid, add/del/ctx/hunk tokens, split row, card rows, selection, fold notices |
| `DiffViewer-DRsaPty8.js` | 27,779 | Hunk row virtualization metrics, intraline word diff, context collapse heights, transcript context |
| `DiffViewer-B4azO_hV.css` | 1,109 | Agent-transcript typography overrides (diff in transcript) |
| `DiffStat-CjerlshW.js` | 834 | `+N -M` badge (`insertions`, `deletions`, `size: 'small' \| 'ui'`) |
| `DiffHorizontalScrollbar-BVbRyhkw.js` | 2,988 | Shared horizontal scrollbar synced to the active file, vertical wheel → horizontal scroll |
| `WorkspaceDiffViewMenu-BXafEPsf.js` | 31,978 | Changed-files panel: tree/flat list, search, view options, reviewed/hidden/ignored filters |
| `diffFindTargetController-E45O6PHm.js` | 5,558 | Diff document search/find service contract (`getDiffDocumentRows`, `searchDiffDocument`, `resolveDiffAnchor`, …) |
| `diffRenderShared-CM_26_rf.js` | 2,358 | Shared row rendering helpers: sign/line/number/accent classes per line kind, intraline token segmentation |
| `diff-ChtP43wD.js`, `diff-woXpYk--.js`, `diff-*.js` | small | Diff syntax highlighting (Diff language tokenizer + Shiki `source.diff` grammar) |
| `useWorkspaceHoverPreviewDiffStats-DGMpE_Rc.js` | 3,539 | Hover preview stats in workspace file list |

## DiffSurfaceV4

The surface is a virtualized list of display rows (`data-file-path` on the container). Row kinds found in the JS/CSS:

- `diff-row` with grid `--diff-gutter-old` / `--diff-gutter-new` / `--diff-gutter-sign` / `minmax(0, 1fr)` and `font-size: 12px; line-height: 20px; white-space: pre`.
- Variants: `diff-row-add` (green line background, 3px accent bar via `::before`, add-sign coloured numbers), `diff-row-del` (red), `diff-row-ctx` (default, hover muted), `diff-row-hunk` (hunk header spanning all columns), `diff-row-hunk-notice` (centred fold notice, "N unmodified lines"), `diff-row-split` (7-column split layout: old gutter, old sign, old text, 1px divider, new gutter, new sign, new text), `diff-row-card` / `diff-row-card-bottom` (review thread cards extending the row width), `diff-row-file-header-placeholder`, `diff-row-skeleton`, selection helpers `diff-row-selected-start/end/selected`, `diff-row-handle-l/r`.
- File header actions: diffstat, full-file action (`Expand full file`), discard (`Discard changes to this file?`), copy path, open file / open in new tab, reviewed toggle, image comparison for binary assets.
- Line selection: gutter with `data-line-selection-gutter`, `diff-line-selection-indicator`, `diff-line-selection-handle`, "Select line", and "Attach to prompt" to send selected lines to the agent composer.
- Collapse/expand strings: `Collapse to changes`, `Collapse expanded context ${n}`, `Collapse ${H}`, `Expand full file`.
- Editing in diff: `diff-file-editor-text`, `diff-file-editor-caret`, "The selected line changed before the editor opened.", "File editing unavailable" (inline editing of the working-tree file).
- Diff tokens consumed by CSS: `--background-color-diffBlob-addLine`, `addLineHover`, `delLine`, `delLineHover`, `hunkLine`, `additionNum`, `deletionNum`; `--text-color-diffBlob-addSign`, `delSign`, `lineNum`; `--diff-viewport-width`, `--diff-last-file-block-px`.

## DiffViewer chunk

- Virtualized row height: 20px per line (transcript mode uses `--text-body-medium * 1.5`), with `content-visibility: auto` and `contain-intrinsic-size` for offscreen rows.
- Per-row rendering classes are derived from line kind in `diffRenderShared`: sign/line/number/accent bar classes for `+`, `-`, context; intraline highlight spans carry `intralineOp: 'deletion' | 'insertion'`.
- Intraline diff engine: tokenizes with weights (identifiers 10, punctuation 4, whitespace 1), computes a weighted LCS similarity score (0–100, early exit when whitespace skew > 80%), trims common prefix/suffix, handles surrogate pairs and quoting, then groups tokens by op for word-level highlight.
- Context expansion heights come from collapsed ranges ("N unmodified lines") and the engine keeps the heights of skipped regions so scroll positions stay stable (offscreen skipping).
- `DiffViewer` renders inside the agent transcript via a context that switches typography (`agent-transcript-text`, `data-agent-transcript-typography="session"`).

## DiffStat

`DiffStat({ insertions, deletions, size = 'small', className })`: returns `null` when both are zero; `+N` in success colour, `-M` in danger colour; sizes `small` (`text-body-small`) and `ui` (`text-body-ui leading-body-ui`).

## DiffHorizontalScrollbar

Imperative handle `sync({ filePath, visible, label, trackWidthPx, maxScrollPx, scrollLeftPx })`; spacer width = track + max scroll; forwards vertical wheel delta to horizontal scrolling when shift is not held; hidden (`visibility: hidden; pointer-events: none; aria-hidden`) until the active file overflows.

## WorkspaceDiffViewMenu

Changed-files panel with flat/tree toggle ("Switch to tree view" / "Switch to flat view"), search ("Search and filter files"), view options menu (`Diff view options`): "Unified view", "Split view", "Wrap lines", "Show image previews", "Show Git-ignored files", "Show tracked hidden files", "Show all hidden files", "Collapse all files", "Expand all files", "File tree position", "Has review annotations", "Reviewed"; empty states "No files found" / "No files match “query”". Row test ids `changed-files-tree-row:<path>`, `changed-files-flat-row:<path>`.

## Find-in-diff controller

`diffFindTargetController` exposes a diff document service for find-in-files: `getDiffDocumentManifest`, `getDiffDocumentRows`, `eagerLoadDiffDocumentRows`, `searchDiffDocument`, `resolveDiffAnchor`, `getExpandedDiffHunk`, `requestWorkspaceFileDiffWithContents`, `requestPrFileContent`. Selection helpers respect boundaries `[data-selection-boundary="conversation-transcript"]`, `[data-selection-boundary="diff-content"]`, `[data-selection-boundary="file-content"]`.

## Git RPC

The extracted bundle contains no literal `git.status` / `git.diff` command names; git state in the original arrives through the WebSocket transport in `useWebSocketTransport-*.js` under internal names. The reconstruction therefore defines an explicit command set (`git.status`, `git.diff`, `git.branches`, `git.checkout`, `git.commit`, `git.log`, `git.discard`) with typed contracts in `shared/src/domain/git.ts` and a SQLite-backed demo implementation in `backend/src/commands/git.ts`.

## Reconstruction mapping

| Source behaviour | Rebuilt location |
|---|---|
| Unified diff rows with old/new/sign/text, add/del/ctx/hunk colours | `frontend/src/features/diff/DiffHunkView.tsx` |
| Context fold notices ("N unmodified lines") | `DiffHunkView` leading/trailing context folding (> 3 lines) |
| DiffStat badge | `frontend/src/features/diff/DiffStat.tsx` |
| Changed-files list with search, status glyph, stats | `frontend/src/features/diff/DiffFileList.tsx` |
| Review threads / inline comments | `frontend/src/features/diff/InlineCommentCard.tsx`, persisted per workspace + path in localStorage |
| Workspace diff surface with loading/empty/error states, wrap lines, collapse all | `frontend/src/features/diff/DiffViewer.tsx` |
| Branch/commit/status/log workspace panel | `frontend/src/features/diff/GitWorkspacePanel.tsx` |
| Diff tokens and row grid CSS | `frontend/src/features/diff/diff.css` |
| Unified diff parsing + hunks + line numbers | `shared/src/domain/git.ts` |

Deliberately not reconstructed: row virtualization with offscreen height compensation, inline file editing inside the diff, intraline word-level highlighting, split view rendering, image comparison, and the diff find controller. The unified diff surface, hunk/context folding, line-anchored comments, stats, branch checkout, commit, discard, and commit log are fully functional.
