import './office.css';

export { SpreadsheetCanvas } from './SpreadsheetCanvas';
export { PptxSlideCanvas } from './PptxSlideCanvas';
export { DocxEditor } from './DocxEditor';
export { WordEditor } from './WordEditor';
export { OfficeCanvasHost } from './OfficeCanvasHost';

export {
  columnLabel,
  columnIndex,
  decodeCellAddress,
  encodeCellAddress,
} from './spreadsheetRefs';
export {
  SheetEvaluator,
  evaluateCell,
  evaluateFormula,
  summarizeSelection,
} from './spreadsheetFormulas';
export {
  countCharacters,
  countCharactersWithoutSpaces,
  countWords,
  collectDocumentStatistics,
  estimateReadingMinutes,
} from './wordCount';
export {
  createDemoSpreadsheetState,
  createDemoPptxState,
  createDemoDocxState,
  createDemoWordState,
} from './officeDemoData';

export type {
  FormulaEvaluation,
  FormulaScalar,
  SelectionSummary,
} from './spreadsheetFormulas';
export type {
  DocumentStatistics,
} from './wordCount';
export type {
  DocxBlock,
  DocxBlockKind,
  DocxDocumentState,
  DocxEditorProps,
  DocxHeadingLevel,
  OfficeCanvasHostProps,
  OfficeCanvasKind,
  OfficeCanvasState,
  PptxCanvasState,
  PptxShape,
  PptxShapeKind,
  PptxSlide,
  PptxSlideCanvasProps,
  PptxSlideLayout,
  PptxTextAlign,
  SpreadsheetCanvasProps,
  SpreadsheetCanvasState,
  SpreadsheetCellAddress,
  SpreadsheetSheet,
  WordDocumentState,
  WordEditorProps,
  WordParagraph,
  WordParagraphStyle,
  WordSaveStatus,
} from './types';
