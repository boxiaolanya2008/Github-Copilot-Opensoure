# S34 — Office, Gist & Invertocat Canvases

Subsystem owner: worker-34 (task T34). Research notes: [../research/34-office-canvases.md](../research/34-office-canvases.md).

## Purpose

Dependency-free React surface components for the office and auxiliary canvases: an editable spreadsheet, a slide deck,
a block-based document editor, a page-style word editor with statistics, a gist explorer/editor with persisted UI state,
and an SVG Invertocat mascot canvas. Components are self-contained and can be mounted by the canvas platform or used
in isolation.

## Files

| Path | Role |
|---|---|
| `frontend/src/features/office/types.ts` | Data contracts and props for all office canvases |
| `frontend/src/features/office/spreadsheetRefs.ts` | A1 reference helpers, column labels, range enumeration |
| `frontend/src/features/office/spreadsheetFormulas.ts` | Formula tokenizer/parser/evaluator, sheet evaluator with caching and cycle detection, selection summaries |
| `frontend/src/features/office/SpreadsheetCanvas.tsx` | Editable grid, formula bar, selection, keyboard navigation, sheet tabs, summary footer |
| `frontend/src/features/office/PptxSlideCanvas.tsx` | Slide thumbnails, scaled 16:9 stage, shape selection/drag/nudge, text editing, toolbar, notes |
| `frontend/src/features/office/EditableTextBlock.tsx` | Shared plain-text contentEditable block with placeholder and caret management |
| `frontend/src/features/office/DocxEditor.tsx` | Content-block editor: headings, paragraphs, bullet/numbered lists, bold/italic, block reorder |
| `frontend/src/features/office/wordCount.ts` | CJK-aware word count, character counts, paragraph count, reading time |
| `frontend/src/features/office/WordEditor.tsx` | Page-style document editor with paragraph styles, save status/retry, live statistics |
| `frontend/src/features/office/OfficeCanvasHost.tsx` | Kind-dispatched host (`spreadsheet` / `pptx` / `docx` / `word`) |
| `frontend/src/features/office/officeDemoData.ts` | Default demonstration state builders and id generator |
| `frontend/src/features/office/office.css` | Office canvas styles |
| `frontend/src/features/gists/types.ts` | Gist data model, persisted canvas state, component props |
| `frontend/src/features/gists/gistsState.ts` | localStorage persistence (`gists-canvas-state`), normalization, sort/filter, filename validation, relative time, language detection |
| `frontend/src/features/gists/GistsCanvas.tsx` | Gist explorer, file tabs, content editor, rename/delete/add flows, copy/attach actions |
| `frontend/src/features/gists/gistsDemoData.ts` | Default demonstration gists |
| `frontend/src/features/gists/gists.css` | Gist canvas styles |
| `frontend/src/features/invertocat/types.ts` | Theme and props types |
| `frontend/src/features/invertocat/InvertocatCanvas.tsx` | SVG mascot, palettes, animation and wave controls |
| `frontend/src/features/invertocat/invertocat.css` | Mascot styles and keyframes (respects `prefers-reduced-motion`) |

## Exports

### `@/features/office` (`frontend/src/features/office/index.tsx`)

Components: `SpreadsheetCanvas`, `PptxSlideCanvas`, `DocxEditor`, `WordEditor`, `OfficeCanvasHost`.

Pure helpers: `columnLabel`, `columnIndex`, `decodeCellAddress`, `encodeCellAddress`, `SheetEvaluator`, `evaluateCell`,
`evaluateFormula`, `summarizeSelection`, `countWords`, `countCharacters`, `countCharactersWithoutSpaces`,
`collectDocumentStatistics`, `estimateReadingMinutes`, `createDemoSpreadsheetState`, `createDemoPptxState`,
`createDemoDocxState`, `createDemoWordState`.

### `@/features/gists` (`frontend/src/features/gists/index.tsx`)

Components: `GistsCanvas`.

Helpers: `GISTS_CANVAS_STATE_KEY`, `DEFAULT_GISTS_CANVAS_STATE`, `GIST_SORT_ORDER_LABELS`, `normalizeGistsCanvasState`,
`loadGistsCanvasState`, `saveGistsCanvasState`, `sortGists`, `filterGists`, `validateGistFilename`, `gistDisplayName`,
`gistFileLanguage`, `formatGistRelativeTime`, `findGist`, `findGistFile`, `createDemoGists`.

### `@/features/invertocat` (`frontend/src/features/invertocat/index.tsx`)

Components: `InvertocatCanvas`.

Constants/types: `INVERTOCAT_PALETTES`, `INVERTOCAT_THEMES`, `InvertocatTheme`, `InvertocatPalette`, `InvertocatCanvasProps`.

## Data contracts

### Spreadsheet

```ts
interface SpreadsheetCellAddress { row: number; column: number }
interface SpreadsheetSheet { id: string; name: string; rowCount: number; columnCount: number; cells: Record<string, string> }
interface SpreadsheetCanvasState { sheets: SpreadsheetSheet[]; activeSheetId: string }
```

`cells` keys are A1-style references; values are raw input (`"12"`, `"Label"`, `"=SUM(A1:A5)"`). Supported formula
features: numbers, strings, cell references with optional `$`, ranges, `+ - * / ^ % &`, comparisons
(`= <> < > <= >=`), parentheses, and functions `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `PRODUCT`, `ABS`,
`ROUND`, `IF`, `CONCAT`. Errors surface as `#CYCLE!`, `#DIV/0!`, `#VALUE!`, `#NAME?`, `#REF!`, `#NUM!`, `#ERROR!`.

`SpreadsheetCanvasProps`: `title?`, `state?`, `defaultState?`, `onStateChange?`, `readOnly?`. Behaviour: click selects,
Shift+click extends the range, double-click/Enter/F2-style typing starts an in-cell editor, typing a printable character
replaces the cell, Enter commits and moves down, Tab commits and moves right, Escape cancels, Delete/Backspace clears
the selection, arrow keys move (Shift extends), formula bar edits the active cell live, column/row headers select
whole columns/rows, sheet tabs switch/add sheets, footer shows Sum/Average/Count of numeric selected cells.

### Presentation

```ts
interface PptxShape { id: string; kind: 'title' | 'body' | 'text'; x: number; y: number; width: number; height: number; // percentages of the 960×540 slide
  text: string; fontSize: number; bold?: boolean; italic?: boolean; color?: string; fill?: string; align?: 'left' | 'center' | 'right' }
interface PptxSlide { id: string; title: string; layout: 'title' | 'title-content' | 'blank'; shapes: PptxShape[]; notes?: string }
interface PptxCanvasState { slides: PptxSlide[]; activeSlideId: string }
```

The 960×540 logical stage is scaled to the viewport with `ResizeObserver`; `fontSize` is logical pixels (toolbar shows
points at 0.75×). Shapes can be clicked, dragged (clamped to the slide), nudged with arrow keys (Shift = 5%), double-
clicked to edit text (Escape cancels, Ctrl/Cmd+Enter commits), reordered, aligned, styled, or deleted. Slide operations:
add, duplicate, delete, rename, speaker notes. Thumbnails render scaled read-only previews.

### Document blocks

```ts
interface DocxBlock { id: string; kind: 'heading' | 'paragraph' | 'bullet' | 'numbered'; level?: 1 | 2 | 3; text: string; bold?: boolean; italic?: boolean }
interface DocxDocumentState { title: string; blocks: DocxBlock[] }
```

Toolbar switches the focused block style (Normal, Heading 1–3, bulleted/numbered list) and toggles bold/italic or clears
formatting. Enter inserts a following block (same list kind; headings become paragraphs); Backspace on an empty block
removes it or converts a styled block back to a paragraph. Numbering recomputes per consecutive numbered run.

### Word editor

```ts
interface WordParagraph { id: string; style: 'normal' | 'heading1' | 'heading2' | 'quote'; text: string }
interface WordDocumentState { title: string; author?: string; paragraphs: WordParagraph[] }
type WordSaveStatus = 'saved' | 'saving' | 'unsaved' | 'error' | 'conflict'
```

`WordEditorProps` adds `saveStatus?`, `saveError?`, `onSave?`. Without a controlled `saveStatus`, local edits show
"Unsaved changes" and Save clears the dirty flag. The footer reports words (CJK characters counted individually,
Latin word tokens grouped), characters, characters without spaces, paragraphs, and estimated reading time (200 wpm).
Ctrl/Cmd+S triggers save.

### Gists

```ts
interface Gist { id: string; description: string; visibility: 'public' | 'secret'; files: GistFile[]; createdAt: string; updatedAt: string; owner?: string; htmlUrl?: string }
interface GistsCanvasPersistedState { openGist: { id: string; filename?: string } | null; accountId: string | null; explorerOpen: boolean; sortOrder: GistSortOrder }
```

`GistsCanvasProps` accepts optional server callbacks: `onOpenFile`, `onSelectionChange`, `onCreateGist` (for draft ids),
`onSaveGist`, `onDeleteGist`, `onAttachToPrompt`, `onGistsChange`; without callbacks the component mutates local demo
data. Persistence uses localStorage key `gists-canvas-state` with payload `{ state, version: 0 }` (matching the source
shape), enabled by default via `persistState`. Editing description/visibility/files marks the gist dirty (`Draft` for
unsaved new gists, `Edited` otherwise). File rename validates empty/duplicate names before commit. Delete flows use an
inline confirmation banner; a gist's last file cannot be deleted. Copy actions use the Clipboard API and fall back to
"Copy to clipboard failed. Try again.".

### Invertocat

`InvertocatCanvasProps`: `title?`, `theme?`, `defaultTheme?`, `animated?`, `defaultAnimated?`, `showControls?`,
`caption?`, `height?`, `onThemeChange?`, `onAnimatedChange?`. Themes: `light`, `dark`, `invert`, `brand`. The SVG mascot
supports continuous tentacle sway, bob, and blink when animated, click-to-wave (1.1 s), and a reduced-motion override.

## Integration notes

- All components are controlled/uncontrolled friendly: pass `state` + `onStateChange` to persist externally, or omit
  `state` to use built-in demo data. `state` prop updates are mirrored into internal state.
- `OfficeCanvasHost` narrows its discriminated `kind` union so each branch receives the matching state type.
- Shared goal contracts from the canvas platform (`kind: 'office' | 'word' | 'excel' | 'powerpoint' | 'gist'` with
  loose `state: Record<string, unknown>`) can adapt by selecting the host `kind` and casting the persisted state.

## Verification

- `npx tsc --noEmit -p frontend/tsconfig.json` reports no errors in `features/office`, `features/gists`,
  `features/invertocat`.
- Formula engine smoke checks: `=SUM(E2:E5) -> 4158`, `=AVERAGE(E2:E5) -> 1039.5`, `=ROUND(E2*0.08,2) -> 192`,
  `=IF(E11>5000,"Over budget","On track") -> On track`, `=1/0 -> #DIV/0!`, circular `A1=B1, B1=A1 -> #CYCLE!`.
- Gist state smoke checks: persisted state normalization, sort orders, filter, filename validation messages, relative
  time formatting.

## Known gaps

- Spreadsheet styling/number formats/charts and multi-sheet formulas across sheets are not reconstructed.
- Presentation canvas omits resize handles, rotation, images, and real PPTX import/export.
- Document editors do not parse/serialize OOXML; rich formatting is block-level (no inline runs).
- Gist network sync is delegated to optional callbacks; no GitHub API client is included.
- Invertocat's 3D physics minigame is intentionally reduced to an animated SVG mascot.
