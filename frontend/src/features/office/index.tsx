export { OfficeCanvas, OfficeCanvasHost, OFFICE_KIND_META } from './OfficeCanvasHost';
export { SpreadsheetCanvas } from './SpreadsheetCanvas';
export type { SpreadsheetCanvasProps } from './SpreadsheetCanvas';
export { PptxSlideCanvas } from './PptxSlideCanvas';
export type { PptxSlideCanvasProps } from './PptxSlideCanvas';
export { DocxEditableCanvas, DocxEditor } from './DocxEditableCanvas';
export type { DocxEditableCanvasProps } from './DocxEditableCanvas';
export { WordEditor } from './WordEditor';
export type { WordEditorProps } from './WordEditor';
export { OfficeButton } from './OfficeButtons';
export type { OfficeButtonProps } from './OfficeButtons';
export {
  DEMO_DECK,
  DEMO_DOCUMENT,
  DEMO_EXCEL_ARTIFACT,
  DEMO_POWERPOINT_ARTIFACT,
  DEMO_WORD_ARTIFACT,
  DEMO_WORKBOOK,
  createDemoArtifact,
} from './demoData';
export { WorkbookEvaluator, cellKey, columnLabel, isFormulaInput, parseA1 } from './spreadsheetModel';
export {
  DOCX_PAGE_STYLE,
  FONT_FAMILIES,
  FONT_SIZES,
  PARAGRAPH_STYLES,
  cloneDocument,
  createBlockId,
  createParagraph,
  createTable,
  insertBlockAfter,
  markState,
  paragraphInlineStyle,
  paragraphStyle,
  paragraphText,
  plainDocumentText,
  removeBlock,
  setParagraphText,
  toggleParagraphMark,
  updateTable,
} from './documentModel';
export type * from './types';
