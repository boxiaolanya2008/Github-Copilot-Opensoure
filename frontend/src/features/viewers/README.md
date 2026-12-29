# Viewers (`frontend/src/features/viewers`)

Reusable code and Markdown viewing/editing components reconstructed from the Copilot desktop bundle
(`CodeFileEditor`, `MarkdownFileEditor`, `DirectoryPickerTree`, `FileViewBanner`, `TruncatedPath`, `file-label`).

## Components

| Export | Purpose |
|---|---|
| `CodeFileViewer` | Monospace code viewer with line numbers, lightweight syntax highlighting, copy-path button and optional textarea editing |
| `MarkdownFileEditor` | Markdown editor with edit/split/preview modes, formatting toolbar and Ctrl/Cmd+S save |
| `MarkdownPreview` | Preview renderer delegating to `@/features/markdown` `MarkdownView` when present, with built-in fallback |
| `FileTree` | Expandable/collapsible tree with selection |
| `FileViewBanner` | File header banner with dirty/read-only badges and save/reload/keep-local/discard actions |
| `DirectoryPicker` | Folder picker with filter and selected-path footer |
| `TruncatedPath`, `FileLabel` | Path display helpers |

Shared types and pure path/tree helpers live in `shared/src/domain/files.ts` and are re-exported from `index.tsx`.
Styles are in `viewers.css` (classes prefixed `fv-`, global theme tokens).

## Usage

```tsx
import { CodeFileViewer, FileTree, FileViewBanner, MarkdownFileEditor } from '@/features/viewers';

<FileTree nodes={tree} selectedPath={path} onSelect={(next) => setPath(next)} />
<CodeFileViewer path={path} content={content} dirty={dirty} onChange={setContent} />
<MarkdownFileEditor value={doc} onChange={setDoc} onSave={saveDoc} />
```

See `docs/subsystems/17-viewers.md` for the full contract.
