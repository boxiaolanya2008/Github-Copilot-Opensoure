export type OfficeKind = 'word' | 'excel' | 'powerpoint';

export interface OfficeArtifactMetadata {
  absolutePath?: string;
  version?: number;
}

export interface OfficeArtifactBase {
  id: string;
  title: string;
  sessionId?: string;
  scope?: 'agent' | 'workspace' | 'cloud';
  metadata: OfficeArtifactMetadata;
  contentBase64?: string;
}

export interface WorkbookSheet {
  id: string;
  name: string;
  rowCount: number;
  columnCount: number;
  cells: Record<string, string>;
  hidden?: boolean;
  frozenRows?: number;
  frozenColumns?: number;
}

export interface Workbook {
  id: string;
  name: string;
  sheets: WorkbookSheet[];
}

export interface ExcelArtifact extends OfficeArtifactBase {
  kind: 'excel';
  workbook: Workbook;
}

export type RunMark = 'bold' | 'italic' | 'underline' | 'strike';

export interface DocumentRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

export type ParagraphAlign = 'left' | 'center' | 'right' | 'justify';

export type ParagraphStyleId = 'normal' | 'title' | 'heading1' | 'heading2' | 'heading3' | 'quote';

export interface DocumentParagraph {
  id: string;
  kind: 'paragraph';
  runs: DocumentRun[];
  styleId?: ParagraphStyleId;
  align?: ParagraphAlign;
  list?: 'bullet' | 'number' | null;
  indentLevel?: number;
  fontFamily?: string;
  fontSizePt?: number;
  lineSpacing?: number;
  spaceBefore?: number;
  spaceAfter?: number;
  color?: string;
}

export interface DocumentTable {
  id: string;
  kind: 'table';
  rows: string[][];
}

export type DocumentBlock = DocumentParagraph | DocumentTable;

export interface DocumentHeaderFooter {
  header?: string;
  footer?: string;
}

export interface WordDocument {
  id: string;
  blocks: DocumentBlock[];
  headerFooter?: DocumentHeaderFooter;
}

export interface WordArtifact extends OfficeArtifactBase {
  kind: 'word';
  document: WordDocument;
}

export interface PptxShape {
  id: string;
  kind: 'shape' | 'text';
  shape: 'rect' | 'roundRect' | 'ellipse' | 'text';
  x: number;
  y: number;
  cx: number;
  cy: number;
  fill?: string;
  line?: string;
  text: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
}

export interface PptxSlide {
  id: string;
  index: number;
  shapes: PptxShape[];
  notes?: string;
  background?: string;
}

export interface PptxDeck {
  id: string;
  title: string;
  widthPx: number;
  heightPx: number;
  slides: PptxSlide[];
}

export interface PowerPointArtifact extends OfficeArtifactBase {
  kind: 'powerpoint';
  deck: PptxDeck;
}

export type OfficeArtifact = ExcelArtifact | WordArtifact | PowerPointArtifact;

export interface OfficeCanvasHostProps {
  type: OfficeKind;
  title?: string;
  artifact?: OfficeArtifact;
  readOnly?: boolean;
  sourceVersion?: number;
  cloudRevision?: number;
  refreshGeneration?: number;
  googleFileId?: string;
  onOpenInDefaultApp?: (artifact: OfficeArtifact) => void;
  className?: string;
}

export interface CanvasLoadingProps {
  loading: boolean;
  label: string;
  immediateHide?: boolean;
}
