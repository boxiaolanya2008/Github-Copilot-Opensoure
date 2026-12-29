# S17 — Code / Markdown viewers and editors

Frontend component library for viewing and editing code files, editing Markdown documents, browsing file trees and
picking directories. No backend RPC is owned here; all data arrives through props.

> Registry note: `docs/INDEX.md` lists S17 as `subsystems/17-markdown-editors.md`. The implementation document is
> this file (`docs/subsystems/17-viewers.md`, task T17). The index row should point here.

## Files

| File | Purpose |
|---|---|
| `shared/src/domain/files.ts` | Domain types and pure helpers for file trees, languages, paths, snapshots and banners |
| `frontend/src/features/viewers/index.tsx` | Public barrel (imports `viewers.css`, re-exports components, shared helpers and types) |
| `frontend/src/features/viewers/CodeFileViewer.tsx` | Code viewer/editor: line numbers, syntax highlighting, copy path, overlay textarea |
| `frontend/src/features/viewers/syntax.ts` | Dependency-free line tokenizer (`tokenizeCode`) and per-language profiles |
| `frontend/src/features/viewers/MarkdownFileEditor.tsx` | Split Markdown editor: edit/split/preview modes, formatting toolbar, Ctrl/Cmd+S save |
| `frontend/src/features/viewers/markdownPreview.tsx` | Preview wrapper: delegates to `@/features/markdown` `MarkdownView` when available, built-in fallback renderer |
| `frontend/src/features/viewers/FileTree.tsx` | Expandable/collapsible file tree with selection |
| `frontend/src/features/viewers/FileViewBanner.tsx` | File header/banner: path, dirty and read-only badges, save/reload/keep-local/discard actions |
| `frontend/src/features/viewers/DirectoryPicker.tsx` | Folder picker with filter and selected-path footer |
| `frontend/src/features/viewers/TruncatedPath.tsx` | Middle-truncated path display (`a/…/file.ts`) |
| `frontend/src/features/viewers/FileLabel.tsx` | Muted directory + file name label |
| `frontend/src/features/viewers/viewerIcons.tsx` | Inline SVG icons (folder, file, chevron, copy, check, save, search, alert, info) |
| `frontend/src/features/viewers/viewers.css` | All component styles, prefixed `fv-`, using global tokens |
| `frontend/src/features/viewers/README.md` | Module overview |

## Shared contract (`shared/src/domain/files.ts`)

Types:

- `FileTreeNodeKind = 'file' | 'directory'`
- `FileTreeNode { name, path, kind, children?, size?, language? }`
- `FileViewMode = 'split' | 'edit' | 'preview'`
- `FileBannerTone = 'info' | 'warning' | 'error'`
- `FileContentSnapshot { path, content, language, readOnly, dirty }`
- `FileConflictNotice { message, canReload, canKeepLocal }`

Constants: `MARKDOWN_FILE_EXTENSIONS`.

Helpers:

| Function | Behaviour |
|---|---|
| `normalizeFilePath(path)` | Backslashes to `/`, collapses repeated slashes, strips leading `./` and `/`, trailing `/` |
| `splitFilePath(path)` | `{ directory, name }` without trailing slash on directory |
| `joinFilePath(base, child)` | Normalized join |
| `fileExtension(path)` | Lowercase extension without dot, `''` for dotfiles/no extension |
| `detectFileLanguage(path)` | Maps filename/extension to canonical language id (`typescript`, `javascript`, `json`, `css`, `html`, `markdown`, `python`, `go`, `rust`, `java`, `kotlin`, `csharp`, `cpp`, `ruby`, `php`, `shell`, `sql`, `yaml`, `toml`, `properties`, `dockerfile`, `makefile`, `plaintext`) |
| `isMarkdownFile(path)` | Language `markdown` or a Markdown extension |
| `pathAncestorDirectories(path)` | Ancestor directory paths (for auto-expanding a tree) |
| `truncateFilePath(path, maxLeadingSegments = 1)` | Keeps leading segments and the file name, collapses the middle into `…` |
| `buildFileTree(paths)` | Builds sorted `FileTreeNode[]` (directories first, case-insensitive alpha), sets `language` on files |
| `findFileNode(nodes, path)` | Depth-first lookup |
| `collectDirectoryPaths(nodes)` | All directory paths in a tree |
| `filterFileTree(nodes, query)` | Case-insensitive name/path filter keeping ancestors of matches |

## Components (`@/features/viewers`)

### `CodeFileViewer({ path, content, language?, dirty?, onChange?, readOnly?, className? })`

- Resolves the language from `language` or `detectFileLanguage(path)`.
- Header: `FileLabel`, `Modified` badge when `dirty`, `Read only` badge when `readOnly`, language badge, `Copy path` button (clipboard API with `execCommand` fallback; shows `Copied` for 1.6 s or `Copy failed`).
- Gutter line numbers; monospace font (`--font-mono`); tokens `keyword`, `string`, `comment`, `number`, `literal` from `tokenizeCode`.
- Read-only path (`readOnly` or no `onChange`): single scroller with sticky gutter and highlighted `<pre>`.
- Editable path (`onChange` provided and not `readOnly`): highlighted `<pre>` and gutter rendered as a transform-synced layer beneath a transparent-text `<textarea>` (`data-testid="code-file-editor"`), so editing keeps highlighting and line numbers.
- Footer: line count and language.
- Tokenizer: whole-text scanner handling line comments (`//`, `#`, `--`), block comments (`/* */`, `<!-- -->`), single/double/backtick strings with escapes, numbers (hex/binary/octal/decimal/underscores), identifier keywords and literals per language; profiles cached by language.

### `MarkdownFileEditor({ value, onChange?, readOnly?, onSave?, className? })`

- Modes: `edit`, `split` (default), `preview` via segmented control (`aria-pressed`).
- Toolbar actions: Bold `**`, Italic `*`, Heading `## `, Link `[text](https://)`, Inline code `` ` ``, Bullet list `- `. Line-level actions toggle the prefix on selected lines; inline actions wrap the selection or insert a placeholder and select it. Toolbar is disabled in preview mode, when read-only, or without `onChange`.
- `onSave(value)` fires from the Save button (shown when not read-only) and on `Ctrl/Cmd+S` within the editor.
- Edit pane uses a monospace resizable textarea; preview pane renders `<MarkdownPreview content={value} />`.
- Footer shows read-only/edit, word count and line count.

### `MarkdownPreview({ content, className? })`

- Attempts to load `MarkdownView` from `../markdown/index.tsx` or `../markdown/index.ts` through `import.meta.glob` (worker-26 module) and renders `<MarkdownView content={content} className={…} />` once loaded (cached module-level). If the module is absent or fails to load, falls back to `BuiltinMarkdownPreview`.
- Built-in renderer parses headings, paragraphs, fenced code blocks (language label), blockquotes (recursive), ordered/unordered lists, task lists, horizontal rules, images, links, inline code, bold, italic, strikethrough, escapes and hard line breaks. All text is rendered as React text (HTML is escaped); links/images are restricted to `http:`, `https:`, `mailto:`, `tel:` or relative URLs.

### `FileTree({ nodes, selectedPath?, onSelect?, defaultExpandedPaths?, emptyLabel?, className?, ariaLabel? })`

- `role="tree"` / `treeitem` / `group` markup with `aria-expanded`, `aria-selected`.
- Chevron button toggles a directory; clicking the row label toggles directories and calls `onSelect(path, node)` for both files and directories.
- Ancestors of `selectedPath` are expanded on mount and when `selectedPath` changes.
- Empty state shows `emptyLabel` (default `No files found`).

### `FileViewBanner({ path, dirty, readOnly, onSave?, message?, tone?, onReload?, onKeepLocal?, onDiscard?, actions?, className? })`

- Path shown with `TruncatedPath`; `Unsaved changes` and `Read only` badges.
- `tone` controls colours and `role` (`alert` for warning/error, `status` otherwise).
- Buttons: `Reload file` (`onReload`), `Keep local changes` (`onKeepLocal`), `Discard changes` (`onDiscard`, enabled only when dirty), `Save changes` (`onSave`, hidden when read-only, enabled only when dirty). `actions` slot accepts custom nodes.

### `DirectoryPicker({ value?, onChange?, nodes?, label?, placeholder?, className? })`

- Inline panel with title, search input (`Filter files...`), `FileTree` body and `Selected folder` footer showing `value` via `TruncatedPath` (or `None`).
- Defaults to a built-in virtual workspace tree when `nodes` is not passed; callers can supply their own tree.
- Filtering uses `filterFileTree`; matched branches auto-expand (the tree remounts per query). Empty result shows `No results found for "<query>"`.
- Only directory nodes call `onChange(path)`; clicking a file does not change the selection.

### `TruncatedPath({ path, maxLeadingSegments?, className? })` and `FileLabel({ path, className? })`

- `TruncatedPath` renders `truncateFilePath` output with the full normalized path in `title`.
- `FileLabel` renders muted `directory/` plus file name.

## Styling

All classes use the `fv-` prefix and consume global CSS variables (`--bg`, `--bg-subtle`, `--bg-hover`, `--bg-muted`, `--border`, `--border-muted`, `--fg`, `--fg-muted`, `--fg-subtle`, `--accent`, `--accent-soft`, `--success`, `--warning`, `--danger`, `--font-mono`, `--radius-*`). Syntax colours are local variables on `.fv-code-viewer` with a `[data-theme='dark']` override. Code viewer and editable overlay share `--fv-code-line-height`, `--fv-code-padding-block` and `--fv-gutter-width` so gutter, highlight and textarea align.

## Integration

- Repository code browsing (worker-16): `import { CodeFileViewer, FileTree, FileViewBanner, buildFileTree } from '@/features/viewers'`. Pass repository tree nodes to `FileTree`, file content to `CodeFileViewer`, and show `FileViewBanner` above the viewer.
- Markdown canvases/editors: use `MarkdownFileEditor`; the preview automatically upgrades to worker-26's `MarkdownView` once `frontend/src/features/markdown/index.tsx` exports it.
- For conflict banners, render `FileViewBanner` with `tone="warning"`, `message`, `onReload`, `onKeepLocal`.

## Verification

- `npx --no-install tsc --noEmit -p shared` (only `shared/src/domain/files.ts` errors count for this slice)
- `npx --no-install tsc --noEmit -p frontend` (filter output for `features/viewers`)
- Runtime smoke of helpers/tokenizer via `npx --no-install tsx` script (tree build/filter, language detection, truncation, tokenizer output).

## Known limits

- No CodeMirror/TipTap dependency: editing uses textarea overlays and whole-text tokenization; no multi-cursor, IME composition is native textarea behaviour, no find/replace highlight.
- `TruncatedPath` truncates by segment count rather than canvas text measurement.
- `DirectoryPicker` is a self-contained picker (no create/rename/delete backend operations); the explorer mutation actions in the source (`New file`, `Rename`, `Delete`, gist sharing) are not part of this slice.
- `useGoToFileWorkerSearch` and find-in-workspace stay with the search/repository slices.
