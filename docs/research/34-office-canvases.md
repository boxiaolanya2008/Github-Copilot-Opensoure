# T34 — Office, Gist & Invertocat Canvases Research

Source: `github-app-no-soure/files/github-exe-extracted/assets/` (minified data only, treated as data). Scope:
spreadsheet, presentation, document and word editors, gist explorer canvas state, and the Invertocat mascot canvas.

## Source assets reviewed

| Chunk | Size | Observed role |
|---|---:|---|
| `OfficeCanvas-Cqb7g2Cs.js` | 73 B | Re-export shim exposing `OfficeCanvas` from the controller chunk |
| `OfficeCanvas-CHt6TaWy.js` | 15.4 KB | Office canvas host/controller: Google Workspace preview refresh polling (`google_workspace_refresh_preview`, 10 s cadence, 3 failures -> paused), working-copy notice, lazy canvas surface mapping (`UniverWorkbookCanvas`, `DocxEditableCanvas`, `WordEditor`, `PptxSlideCanvas`) |
| `office-BZWoX-Rc.js` | 7.5 KB | RPC wrappers and cell/style normalization: `office_excel_read`, `office_excel_write`, `office_word_read`, `office_word_validate_preview`, `office_word_write` |
| `officeToolCallProgress-Bdnbf8S2.js` | 1.7 KB | Tool-call progress cards: `open_<app>_canvas` detection, title dedupe (`create/generate/build/make` prefix stripping), headline/details split (`1.0: headline\n details`) |
| `officeCanvasTelemetry-BY7xb4GD.js` | 190 B | Telemetry constants only |
| `useDocxWrites-DJhWc94k.js` | 1.9 KB | Exclusive save dispatcher: outcomes `written`/`busy`/`conflict`/`rejected`/`failed`, pending flag, conflict reload message, Word XML/package validation regex |
| `pptxToolbarState-MN7WVZbV.js` | 4.4 KB | Shared editor bridge: `Intl.Segmenter` grapheme clusters, hidden textarea for IME (`WordTextareaBridge`), edit-style snapshot (`align` l/ctr/r/just, `anchor` t/ctr/b, bold/italic/underline/strike, color, highlight, sizePt, lineSpacing, bullet, level, spacing, letterSpacing, fontFamily, outline), font-size presets 8–96 pt with ±2 fallback clamped 1–400 |
| `PptxSlideCanvas-kTeb16Tl.js` | 94.6 KB | Slide canvas renderer, drag/resize handles, shape selection, text editing, toolbar labels (Bold, Italic, Underline, Strikethrough, align, lists, font family/size, character spacing, Arrange, Bring forward, Bring to front, Delete shape, slide width/height px), autosave error states |
| `DocxEditableCanvas-BKGg0Orb.js` | 202 KB | Block-based document editor: paragraph blocks, line/caret stops, anchor/focus selection helpers, first/last paragraph navigation |
| `WordEditor-pfw46tUT.js` | 77.5 KB | Office Word document editor over `office_word_*` RPCs: paragraph styles, font family list (Aptos, Calibri, Cambria, Consolas, Courier New, Garamond, Georgia, Tahoma, Times New Roman, Trebuchet MS, Verdana), font colors (Black, Blue, Bright green, Dark blue, Dark red, Dark yellow, Gray 25%, Gray 50%, Green, Pink, Teal, Turquoise, Violet, Yellow), spacing, indentation, lists, loading/read-only preview |
| `UniverWorkbookCanvas-DQB7yStm.js` | 6.19 MB | Third-party Univer workbook runtime (sheet tabs such as `Sheet1`/`Sheet2`, toolbar, formula engine). Reference only; third-party code is not copied |
| `UniverWorkbookCanvas-CloOBRRW.css` | 85.2 KB | Styles for the Univer runtime |
| `GistsCanvas-C2b2z92J.js` | 56.3 KB | Gist explorer + viewer/editor: sort orders, filtering, file rename validation, delete confirmations, copy links/contents, attach to prompt, truncation notice |
| `gistsCanvasState-B0J765qU.js` | 842 B | Persisted canvas state (`gists-canvas-state`): `openGist { id, filename? }`, `accountId`, `explorerOpen` (default true), `sortOrder` (default `updated`) |
| `InvertocatCanvas-DwQJ3rZ9.js` | 128 KB | WebGL/canvas 3D mascot playground loaded from `invertocat-DxRBW3af.glb` and `invertocat-wave-DMKmGklN.glb`: physics/tuning harness (gravity, jump force, air control, bob amplitude/frequency, tentacles, trail, particles, camera follow, minigame, best score), face rendering, dark mode, hidden textarea mirror |
| `projectVisualIdentityIcons-Dbcl92Zd.js`, `projectVisualIdentityIcons-fbkgI2Ht.js` | 177 B / 546 KB | Project visual identity icon bundle (reference only) |
| `extensionGists-CFRk7yNh.js`, `gistSync-CDQNA0pN.js` | — | Gist hosting sync helpers (out of scope) |
| `officeByteSnapshots-CNVdTWTb.js` | — | Byte snapshot helpers for office save conflict detection |

## Extracted contracts

### Office document RPCs (`office-BZWoX-Rc.js`)

| Command | Params | Purpose |
|---|---|---|
| `office_excel_read` | `{ reference }` | Read workbook snapshot (charts array included) |
| `office_excel_write` | `{ reference, expectedVersion, ops }` | Apply cell/format operations |
| `office_word_read` | `{ reference }` | Read Word document snapshot |
| `office_word_validate_preview` | `{ contentBase64, expectedVersion }` | Validate base64 Word package before preview |
| `office_word_write` | `{ reference, expectedVersion, ops }` | Apply Word paragraph edits |

Spreadsheet cell model: normalized cell is `{ kind: 'empty' }`, `{ kind: 'formula', f }`, or `{ kind: 'value', v, t }`
with type constants (`t = 1` string, `t = 3` boolean, `t = 4` error/number). XML text streams (`p.body.dataStream`) are
cleaned of control characters and normalized to `\n`. Write ops are `setCell { sheetId, row, column, value }` (null
clears) and `formatRange { sheetId, range, format }` diffing bold/italic/underline/strikethrough/wrapText booleans and
fontSize/fontName/fontColor/fillColor/numberFormat/horizontalAlign/verticalAlign values. Alignment maps: 1 left,
2 center, 3 right, 4 justify; vertical: 1 top, 2 middle, 3 bottom; wrap text: 3 true, 1/2 false. Unsupported style keys
(`bd`, `tr`, `td`, `va`, `pd`, `ol`, `bbl`) are skipped.

### Document save dispatcher (`useDocxWrites-DJhWc94k.js`)

Saving is exclusive (`busy` while a write is in flight), distinguishes `conflict` ("version conflict") from `rejected`
(invalid argument, failed Word XML parse, ZIP expansion limit), and surfaces the message: "This document changed
outside the editor, so your edit wasn't saved. The latest version has been reloaded — please redo your change."

### Gist canvas (`GistsCanvas-*`, `gistsCanvasState-*`)

Persisted key `gists-canvas-state` with payload `{ state, version: 0 }`; getter reads `state` and falls back to
`{ openGist: null, accountId: null, explorerOpen: true, sortOrder: 'updated' }`. Sort orders: `name-asc`, `name-desc`,
`updated`, `created`. Recovered UI messages include: "Choose a gist from the list, or start a new one.", "Create a gist
to share a snippet, note, or file.", "Filter gists and files", "Every file needs a filename.", "A gist needs at least
one file. Delete the gist instead.", `A file named "x" already exists in this gist.`, `Filename "x" is used more than
once.`, "Attach to prompt", "Already attached", "Copy contents", "Copy gist link", "Copy to clipboard failed. Try
again.", "Delete gist?", "Delete file?", "Gist created.", "Gist deleted", "Couldn't save gist.", "Gist changed on
GitHub". Truncated files show a notice instead of full content.

### Invertocat canvas

The bundled canvas loads GLB mascot models (`invertocat.glb`, `invertocat-wave.glb`) and exposes a physics/tuning
harness (`Gravity`, `Jump Force`, `Air Control`, `Bob Amplitude`, `Bob Frequency`, `Tentacles`, `Trail`, `Particles`,
`SCORE`/`BEST`) plus face and dark-mode state. The reconstruction intentionally reduces this to a dependency-free SVG
mascot with tentacle sway, blink, bob, click-to-wave, and light/dark/invert/brand palettes.

## Domain naming decisions

| Source concept | Reconstruction name |
|---|---|
| `office_excel_*` cell `{ kind: 'formula' | 'value' | 'empty' }` | `SpreadsheetSheet.cells` raw strings (`=...` formulas), evaluated by `SheetEvaluator` |
| Univer workbook | `SpreadsheetCanvas` + `spreadsheetRefs.ts` + `spreadsheetFormulas.ts` |
| `PptxSlideCanvas` shapes/layout | `PptxSlideCanvas` with `PptxCanvasState`, `PptxSlide`, `PptxShape` (percentage coordinates) |
| `DocxEditableCanvas` paragraph blocks | `DocxEditor` with `DocxDocumentState`, `DocxBlock` |
| `WordEditor` | `WordEditor` with `WordDocumentState`, `WordParagraph`, `WordSaveStatus` |
| `officeCanvas` host switch | `OfficeCanvasHost` over `OfficeCanvasKind = 'spreadsheet' | 'pptx' | 'docx' | 'word'` |
| `gists-canvas-state` | `GistsCanvasPersistedState` + `loadGistsCanvasState` / `saveGistsCanvasState` |
| `InvertocatCanvas` WebGL scene | `InvertocatCanvas` SVG mascot + `InvertocatTheme` palettes |
| `useDocxWrites` outcomes | `WordSaveStatus = 'saved' | 'saving' | 'unsaved' | 'error' | 'conflict'` |
