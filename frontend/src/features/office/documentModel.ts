import type { CSSProperties } from 'react';
import type {
  DocumentBlock,
  DocumentParagraph,
  DocumentRun,
  DocumentTable,
  ParagraphStyleId,
  RunMark,
  WordDocument,
} from './types';

export interface ParagraphStyleDefinition {
  id: ParagraphStyleId;
  label: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  marginTop: number;
  marginBottom: number;
  italic?: boolean;
  color?: string;
}

export const PARAGRAPH_STYLES: ParagraphStyleDefinition[] = [
  { id: 'normal', label: 'Normal', fontSize: 14, fontWeight: 400, lineHeight: 1.55, marginTop: 0, marginBottom: 10 },
  { id: 'title', label: 'Title', fontSize: 32, fontWeight: 700, lineHeight: 1.2, marginTop: 0, marginBottom: 18 },
  { id: 'heading1', label: 'Heading 1', fontSize: 26, fontWeight: 700, lineHeight: 1.25, marginTop: 18, marginBottom: 10 },
  { id: 'heading2', label: 'Heading 2', fontSize: 21, fontWeight: 700, lineHeight: 1.3, marginTop: 16, marginBottom: 8 },
  { id: 'heading3', label: 'Heading 3', fontSize: 17, fontWeight: 600, lineHeight: 1.35, marginTop: 14, marginBottom: 6 },
  { id: 'quote', label: 'Quote', fontSize: 14, fontWeight: 400, lineHeight: 1.55, marginTop: 6, marginBottom: 10, italic: true, color: 'var(--fgColor-muted)' },
];

export const FONT_FAMILIES = [
  'Calibri',
  'Calibri Light',
  'Arial',
  'Aptos',
  'Cambria',
  'Times New Roman',
  'Georgia',
  'Garamond',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Courier New',
];

export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];

let idCounter = 0;

export function createBlockId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

export function paragraphText(paragraph: DocumentParagraph): string {
  return paragraph.runs.map((run) => run.text).join('');
}

export function createParagraph(text: string, overrides: Partial<DocumentParagraph> = {}): DocumentParagraph {
  return {
    id: createBlockId('p'),
    kind: 'paragraph',
    runs: text ? [{ text }] : [],
    styleId: 'normal',
    align: 'left',
    list: null,
    indentLevel: 0,
    ...overrides,
  };
}

export function createTable(rows = 2, cols = 2): DocumentTable {
  return {
    id: createBlockId('table'),
    kind: 'table',
    rows: Array.from({ length: rows }, () => Array.from({ length: cols }, () => '')),
  };
}

export function paragraphStyle(paragraph: DocumentParagraph): ParagraphStyleDefinition {
  return PARAGRAPH_STYLES.find((style) => style.id === paragraph.styleId) ?? PARAGRAPH_STYLES[0];
}

export function markState(paragraph: DocumentParagraph) {
  const runs = paragraph.runs;
  return {
    bold: runs.length > 0 && runs.every((run) => run.bold),
    italic: runs.length > 0 && runs.every((run) => run.italic),
    underline: runs.length > 0 && runs.every((run) => run.underline),
    strike: runs.length > 0 && runs.every((run) => run.strike),
  };
}

export function setRunMark(runs: DocumentRun[], mark: RunMark, value: boolean): DocumentRun[] {
  if (runs.length === 0) return runs;
  return runs.map((run) => ({ ...run, [mark]: value }));
}

export function setParagraphText(paragraph: DocumentParagraph, text: string): DocumentParagraph {
  const first = paragraph.runs[0];
  const marks: Omit<DocumentRun, 'text'> = first
    ? { bold: first.bold, italic: first.italic, underline: first.underline, strike: first.strike }
    : {};
  return { ...paragraph, runs: text ? [{ text, ...marks }] : [] };
}

export function toggleParagraphMark(paragraph: DocumentParagraph, mark: RunMark): DocumentParagraph {
  const active = markState(paragraph)[mark];
  return { ...paragraph, runs: setRunMark(paragraph.runs, mark, !active) };
}

export function plainDocumentText(document: WordDocument): string {
  return document.blocks
    .map((block) => {
      if (block.kind === 'paragraph') return paragraphText(block);
      return block.rows.map((row) => row.join('\t')).join('\n');
    })
    .join('\n');
}

export function cloneDocument(document: WordDocument): WordDocument {
  return {
    ...document,
    blocks: document.blocks.map((block) =>
      block.kind === 'paragraph'
        ? { ...block, runs: block.runs.map((run) => ({ ...run })) }
        : { ...block, rows: block.rows.map((row) => row.slice()) },
    ),
    headerFooter: document.headerFooter ? { ...document.headerFooter } : undefined,
  };
}

export function mapParagraphs(document: WordDocument, updater: (paragraph: DocumentParagraph) => DocumentParagraph): WordDocument {
  return {
    ...document,
    blocks: document.blocks.map((block) => (block.kind === 'paragraph' ? updater(block) : block)),
  };
}

export function insertBlockAfter(document: WordDocument, afterId: string | null, block: DocumentBlock): WordDocument {
  const blocks = document.blocks.slice();
  const index = afterId ? blocks.findIndex((item) => item.id === afterId) : blocks.length - 1;
  blocks.splice(index + 1, 0, block);
  return { ...document, blocks };
}

export function removeBlock(document: WordDocument, blockId: string): WordDocument {
  return { ...document, blocks: document.blocks.filter((block) => block.id !== blockId) };
}

export function updateTable(document: WordDocument, tableId: string, updater: (table: DocumentTable) => DocumentTable): WordDocument {
  return {
    ...document,
    blocks: document.blocks.map((block) => (block.kind === 'table' && block.id === tableId ? updater(block) : block)),
  };
}

export function runStyle(run: DocumentRun): CSSProperties {
  return {
    fontWeight: run.bold ? 700 : undefined,
    fontStyle: run.italic ? 'italic' : undefined,
    textDecoration: [run.underline ? 'underline' : '', run.strike ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
  };
}

export function paragraphInlineStyle(paragraph: DocumentParagraph): CSSProperties {
  const style = paragraphStyle(paragraph);
  const marks = markState(paragraph);
  return {
    fontSize: paragraph.fontSizePt ? paragraph.fontSizePt * (96 / 72) : style.fontSize,
    fontFamily: paragraph.fontFamily || undefined,
    fontWeight: marks.bold ? 700 : style.fontWeight,
    lineHeight: paragraph.lineSpacing ?? style.lineHeight,
    fontStyle: marks.italic || style.italic ? 'italic' : undefined,
    textDecoration: [marks.underline ? 'underline' : '', marks.strike ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
    color: paragraph.color ?? style.color,
    textAlign: paragraph.align ?? 'left',
    marginTop: paragraph.spaceBefore ?? style.marginTop,
    marginBottom: paragraph.spaceAfter ?? style.marginBottom,
    marginLeft: paragraph.list ? (paragraph.indentLevel ?? 0) * 28 + 24 : (paragraph.indentLevel ?? 0) * 36,
  };
}

export const DOCX_PAGE_STYLE: CSSProperties = {
  width: 816,
  minHeight: 1056,
  padding: '72px 84px',
  background: 'var(--bgColor-default)',
  color: 'var(--fgColor-default)',
  boxShadow: '0 1px 3px rgba(31, 35, 40, 0.12), 0 8px 24px rgba(31, 35, 40, 0.12)',
  fontFamily: 'Calibri, Arial, sans-serif',
};
