# Office Canvases (`features/office`)

Dependency-free React components reconstructing the desktop office surfaces. All state shapes are plain JSON and
serializable so they fit the canvas platform's persisted state.

## Components

| Component | Description |
|---|---|
| `SpreadsheetCanvas` | Editable cell grid with A1 references, column/row headers, formula bar, range selection, sheet tabs, and `SUM`/`AVERAGE`/`MIN`/`MAX`/`COUNT`/`IF`/`ROUND`/`CONCAT` formulas |
| `PptxSlideCanvas` | Slide thumbnails, scaled 16:9 editing stage, draggable/editable text shapes, formatting toolbar, and speaker notes |
| `DocxEditor` | Content-block editor with headings, paragraphs, bulleted/numbered lists, block-level bold/italic, and block reordering |
| `WordEditor` | Page-style editor with paragraph styles, save status/retry, and live word/character/paragraph/reading-time statistics |
| `OfficeCanvasHost` | Dispatches on `kind: 'spreadsheet' \| 'pptx' \| 'docx' \| 'word'` |

## Usage

```tsx
import { OfficeCanvasHost, type SpreadsheetCanvasState } from '@/features/office';

<OfficeCanvasHost
  kind="spreadsheet"
  title="Budget.xlsx"
  state={sheetState}
  onStateChange={(next: SpreadsheetCanvasState) => saveCanvas(next)}
/>;
```

Pass `state` + `onStateChange` for controlled persistence, or omit `state` to use the built-in demo content. Set
`readOnly` to disable editing.

## Helpers

- `spreadsheetRefs.ts`: `columnLabel`, `columnIndex`, `encodeCellAddress`, `decodeCellAddress`.
- `spreadsheetFormulas.ts`: `SheetEvaluator`, `evaluateCell`, `evaluateFormula`, `summarizeSelection`.
- `wordCount.ts`: `countWords`, `countCharacters`, `collectDocumentStatistics`.
- `officeDemoData.ts`: `createDemoSpreadsheetState`, `createDemoPptxState`, `createDemoDocxState`, `createDemoWordState`.

See [docs/subsystems/34-office-canvases.md](../../../../../docs/subsystems/34-office-canvases.md) for contracts and limits.
