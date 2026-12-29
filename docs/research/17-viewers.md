# 17 — Code / Markdown viewers and editors — source research

Source assets inspected in `github-app-no-soure/files/github-exe-extracted/assets/` (treated as read-only data):

| Asset | Size | Role |
|---|---|---|
| `CodeFileEditor-Dg7dY8OR.js` | 5.2 KB | Lazy loader for the code editor implementation; preload helper |
| `CodeFileEditorImpl-BLSMsHGR.js` | 74 KB | CodeMirror 6 based code editor (read-only view + editable mode) |
| `MarkdownFileEditor-BYt-9y52.js` | 270 KB | Rich Markdown editor (live / source / preview modes) |
| `MarkdownFileEditor-BzVRpXFy.css` | 1.3 KB | Writing-space, section rhythm and task-drag styles |
| `DirectoryPickerTree-BA7qbKns.js` | 37 KB | File explorer tree with search, create/rename/delete, context menu |
| `FileViewBanner-DSb2kYBi.js` | 1.5 KB | Generic tone banner with primary/secondary actions |
| `TruncatedPath-BhD-i0ve.js` | 6.7 KB | Width-measured path truncation and row layout budget helpers |
| `file-label-hGDPfmcF.js` | 0.7 KB | Directory + file name label |
| `useGoToFileWorkerSearch-CCWGGj9F.js` | 5.8 KB | Worker-backed fuzzy search over changed files and artifacts |
| `useFindInWorkspace-*` | — | Find-in-workspace query state (referenced only) |

## CodeFileEditor

- `CodeFileEditor-*.js` wraps the implementation behind a lazy module (`useLazyModule` + `import(CodeFileEditorImpl-*)`) and exports a preload function that logs `Failed to preload the code editor` on error. The public component renders `null` until the chunk has loaded.
- `CodeFileEditorImpl-*.js` is built on CodeMirror 6 (`EditorView`, `EditorState`, compartments). Observed behaviour:
  - Gutter with dedicated line numbers and a line-number indicator (`cm-codeFileLineNumbers`, `cm-codeFileSelectedLine`, `cm-codeFileRevealedLine`).
  - A read-only compartment and editable compartment reconfigured together with `tabindex=0` / `aria-readonly="true"` when locked.
  - Language support loaded asynchronously per file name via `matchFilename`; failures are logged (`Failed to load CodeMirror language support for ...`).
  - Search state (`query`, `activeMatchIndex`, `caseSensitive`, `regex`, `wholeWord`) highlights matches and scrolls the active one to the centre.
  - Conflict / stale file banner rendered above the editor with tone `warning`, actions `Reload file` and `Keep local changes` (reuses the banner chunk).
  - Floating action bar at the bottom-right when editing is enabled: `Discard changes` and `Apply changes` / `Applying...`.
  - Right-click context menu: `Attach to prompt` (session action), `Copy` (read-only action, failure text `Couldn't copy the selected text.`), `Paste`, `Paste as text`, and a `Markdown source` switch for Markdown files.
  - Root container test id `code-file-editor`, actions test id `code-file-editor-actions`.

## MarkdownFileEditor

- A very large TipTap/ProseMirror-based editor (`270 KB`) with three modes — `live`, `source`, `preview` — chosen through a mode switcher (`Edit` / `Preview` / source).
- Canvas-oriented layout: centered content column (`max(1rem, 50% - 28.125rem)`), a writing-space class adding bottom padding for scrolling comfort, section rhythm rules (spacing before headings/sections), and a task-drag cursor style.
- Supports block parsing/preparation (`data-canvas-markdown-section-preview`, `data-markdown-block-loading`), footnote definitions, links, embeds, comments layer and selection-attach actions.
- Editor toolbar exposes formatting controls and attachment/comment actions; preview is rendered through the shared Markdown renderer (`vendor-markdown-*`).
- The CSS chunk (`MarkdownFileEditor-*.css`) only contains writing-space, centered-content, section-rhythm and task-dragging rules; most visual styling comes from the global Tailwind-like utility classes.

## DirectoryPickerTree

- File explorer tree with `role=tree` semantics and keyboard navigation (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Escape`, `F10`, `ContextMenu`).
- Header search input (`Filter files...`, `Search and filter files`) with result count strings: `1 result found for "…"`, `${n} results found for "…"`, `No results found`, `No results found for "…"`, `Searching files...`, `Failed to load files.`, `Failed to search all files.`, `Failed to load`.
- Context menu actions: `New file`, `New folder`, `Rename file`, `Rename folder`, `Delete file`, `Delete folder`, `Delete`, `Copy path`, `Copy relative path`, `Copy contents`, `Download`, `Open in browser`, `Open in new tab`, `Open in…`, `Share as secret gist`, `Promote`.
- Failure strings: `Couldn't create "…".`, `Couldn't delete "…". The item was restored.`, `Couldn't rename "…".`, `Couldn't copy the file contents.`, `Couldn't copy the file path.`, `Copy failed`, `Create failed`, `Delete failed`, `Rename failed`, `Failed to load`, `No files found`.
- Delete confirmation copy mentions removing all contents (`… and all of its contents?`, `This removes the file.`).

## FileViewBanner

- Generic banner element: `{ message, className, actionLabel, onAction, secondaryActionLabel, onSecondaryAction, tone = 'info' }`.
- `tone === 'warning'` uses attention colours and the alert icon with `role="alert"`; otherwise muted colours, status icon and `role="status"`.
- Layout: icon, flexible message (`text-body-ui`), optional small default buttons for primary and secondary actions.

## TruncatedPath and file-label

- `file-label-*` renders `<span title={dir/name}>` with the directory part muted/truncated and the file name non-shrinking.
- `TruncatedPath-*` measures text width with a canvas using the UI font (`400/500/600 13px ...`) with a 6 px per character fallback, then:
  - collapses middle segments to `${leading}/…/${fileName}` when too wide;
  - computes row budgets for rename old/new paths, diff stats, generated labels, reviewed checkbox and inline action buttons.
- Pure helpers exported: `x` (split dir/name), `b` (truncate segments), `y` (row layout budget), `k` (canvas measurement), and a React `TruncatedPath` component.

## useGoToFileWorkerSearch

- Fuzzy search over changed files and artifacts via a worker (`fuzzy: 'v1'`, `rankWindow: 200`).
- Limits: `x = 100`, caps at `x + changedPaths.size` up to 200; excludes changed paths from the general file list when showing an "all files" section.
- Group titles observed: `Changed Files`, `Artifacts`. File labels use `name` + `dir` from `file-label`.
- Status icons: modified (attention), added (success), deleted (danger), renamed (muted), untracked (success).

## Reconstruction mapping

| Source | Rebuilt component / module |
|---|---|
| `CodeFileEditor` + `CodeFileEditorImpl` | `CodeFileViewer` with gutter line numbers, token-based syntax highlighting, copy path, dirty/read-only badges, editable overlay mode |
| `MarkdownFileEditor` | `MarkdownFileEditor` split editor with formatting toolbar and preview delegation |
| `DirectoryPickerTree` | `DirectoryPicker` (directory selection, filter, tree) built on `FileTree` |
| `FileViewBanner` | `FileViewBanner` adapted to file header context (`path`, `dirty`, `readOnly`, `onSave`) while keeping `message`, `tone`, `onReload`, `onKeepLocal`, `onDiscard`, `actions` from the source banner |
| `TruncatedPath` | `TruncatedPath` with segment-based middle truncation |
| `file-label` | `FileLabel` |
| `useGoToFileWorkerSearch` | Not rebuilt here (search belongs to repositories/search slices); shared path helpers live in `shared/src/domain/files.ts` |

CodeMirror 6, TipTap/ProseMirror and the lazy Markdown vendor bundle are not bundled into the reconstruction; the editors use a native textarea overlay plus a dependency-free line tokenizer, and the preview delegates to worker-26's `<MarkdownView />` when present.
