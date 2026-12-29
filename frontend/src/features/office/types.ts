export interface SpreadsheetCellAddress {
  row: number;
  column: number;
}

export interface SpreadsheetSheet {
  id: string;
  name: string;
  rowCount: number;
  columnCount: number;
  cells: Record<string, string>;
}

export interface SpreadsheetCanvasState {
  sheets: SpreadsheetSheet[];
  activeSheetId: string;
}

export interface SpreadsheetCanvasProps {
  title?: string;
  state?: SpreadsheetCanvasState;
  defaultState?: SpreadsheetCanvasState;
  onStateChange?: (state: SpreadsheetCanvasState) => void;
  readOnly?: boolean;
}

export type PptxShapeKind = 'title' | 'body' | 'text';
export type PptxTextAlign = 'left' | 'center' | 'right';
export type PptxSlideLayout = 'title' | 'title-content' | 'blank';

export interface PptxShape {
  id: string;
  kind: PptxShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
  align?: PptxTextAlign;
}

export interface PptxSlide {
  id: string;
  title: string;
  layout: PptxSlideLayout;
  shapes: PptxShape[];
  notes?: string;
}

export interface PptxCanvasState {
  slides: PptxSlide[];
  activeSlideId: string;
}

export interface PptxSlideCanvasProps {
  title?: string;
  state?: PptxCanvasState;
  defaultState?: PptxCanvasState;
  onStateChange?: (state: PptxCanvasState) => void;
  readOnly?: boolean;
}

export type DocxBlockKind = 'heading' | 'paragraph' | 'bullet' | 'numbered';
export type DocxHeadingLevel = 1 | 2 | 3;

export interface DocxBlock {
  id: string;
  kind: DocxBlockKind;
  level?: DocxHeadingLevel;
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export interface DocxDocumentState {
  title: string;
  blocks: DocxBlock[];
}

export interface DocxEditorProps {
  title?: string;
  state?: DocxDocumentState;
  defaultState?: DocxDocumentState;
  onStateChange?: (state: DocxDocumentState) => void;
  readOnly?: boolean;
}

export type WordParagraphStyle = 'normal' | 'heading1' | 'heading2' | 'quote';
export type WordSaveStatus = 'saved' | 'saving' | 'unsaved' | 'error' | 'conflict';

export interface WordParagraph {
  id: string;
  style: WordParagraphStyle;
  text: string;
}

export interface WordDocumentState {
  title: string;
  author?: string;
  paragraphs: WordParagraph[];
}

export interface WordEditorProps {
  title?: string;
  state?: WordDocumentState;
  defaultState?: WordDocumentState;
  onStateChange?: (state: WordDocumentState) => void;
  saveStatus?: WordSaveStatus;
  saveError?: string | null;
  onSave?: () => void;
  readOnly?: boolean;
}

export type OfficeCanvasKind = 'spreadsheet' | 'pptx' | 'docx' | 'word';

export type OfficeCanvasState =
  | SpreadsheetCanvasState
  | PptxCanvasState
  | DocxDocumentState
  | WordDocumentState;

interface OfficeCanvasHostBase {
  title?: string;
  readOnly?: boolean;
}

export type OfficeCanvasHostProps =
  | (OfficeCanvasHostBase & {
      kind: 'spreadsheet';
      state?: SpreadsheetCanvasState;
      onStateChange?: (state: SpreadsheetCanvasState) => void;
    })
  | (OfficeCanvasHostBase & {
      kind: 'pptx';
      state?: PptxCanvasState;
      onStateChange?: (state: PptxCanvasState) => void;
    })
  | (OfficeCanvasHostBase & {
      kind: 'docx';
      state?: DocxDocumentState;
      onStateChange?: (state: DocxDocumentState) => void;
    })
  | (OfficeCanvasHostBase & {
      kind: 'word';
      state?: WordDocumentState;
      onStateChange?: (state: WordDocumentState) => void;
    });
