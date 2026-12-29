import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createBlankArtifact } from './blankArtifact';
import { loadOfficeDocument, saveOfficeDocument } from './officeDocumentStorage';
import {
  DOCX_PAGE_STYLE,
  PARAGRAPH_STYLES,
  cloneDocument,
  createParagraph,
  createTable,
  insertBlockAfter,
  markState,
  paragraphInlineStyle,
  paragraphText,
  removeBlock,
  runStyle,
  setParagraphText,
  toggleParagraphMark,
  updateTable,
} from './documentModel';
import { OfficeEditableText } from './OfficeEditableText';
import { TOOLBAR_BUTTON_CLASS, TOOLBAR_SELECT_CLASS } from './OfficeButtons';
import type { DocumentParagraph, DocumentTable, ParagraphAlign, ParagraphStyleId, RunMark, WordArtifact, WordDocument } from './types';

export interface DocxEditableCanvasProps {
  artifact?: WordArtifact;
  file?: { metadata?: { version?: number } };
  readOnly?: boolean;
  suppressLoadingIndicator?: boolean;
  onLoadingChange?: (loading: boolean) => void;
  onDocumentChange?: (document: WordDocument) => void;
}

const MARKS: { mark: RunMark; label: string; glyph: string }[] = [
  { mark: 'bold', label: 'Bold', glyph: 'B' },
  { mark: 'italic', label: 'Italic', glyph: 'I' },
  { mark: 'underline', label: 'Underline', glyph: 'U' },
  { mark: 'strike', label: 'Strikethrough', glyph: 'S' },
];

const ALIGNMENTS: { align: ParagraphAlign; label: string; glyph: string }[] = [
  { align: 'left', label: 'Align left', glyph: '⯇' },
  { align: 'center', label: 'Align center', glyph: '≡' },
  { align: 'right', label: 'Align right', glyph: '⯈' },
  { align: 'justify', label: 'Justify', glyph: '☰' },
];

function numberedIndex(blocks: WordDocument['blocks'], paragraph: DocumentParagraph): number {
  if (paragraph.list !== 'number') return 0;
  let count = 0;
  for (const block of blocks) {
    if (block.kind !== 'paragraph' || block.list !== 'number') {
      if (block.id === paragraph.id) return count + 1;
      count = 0;
      continue;
    }
    count += 1;
    if (block.id === paragraph.id) return count;
  }
  return count;
}

export function DocxEditableCanvas({
  artifact,
  file,
  readOnly = false,
  suppressLoadingIndicator = false,
  onLoadingChange,
  onDocumentChange,
}: DocxEditableCanvasProps) {
  const source = artifact ?? createBlankArtifact('word');
  const [doc, setDoc] = useState<WordDocument>(() =>
    cloneDocument(loadOfficeDocument<WordDocument>('word', source.document.id) ?? source.document),
  );
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [headerFooterOpen, setHeaderFooterOpen] = useState(false);
  const [headerDraft, setHeaderDraft] = useState(doc.headerFooter?.header ?? '');
  const [footerDraft, setFooterDraft] = useState(doc.headerFooter?.footer ?? '');
  const documentRef = useRef(doc);
  documentRef.current = doc;
  const sourceKey = `${source.id}:${file?.metadata?.version ?? source.metadata.version ?? 0}`;

  useEffect(() => {
    const next = cloneDocument(loadOfficeDocument<WordDocument>('word', source.document.id) ?? source.document);
    setDoc(next);
    setHeaderDraft(next.headerFooter?.header ?? '');
    setFooterDraft(next.headerFooter?.footer ?? '');
    setFocusedBlockId(null);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  useEffect(() => {
    if (!doc.blocks.length) return;
    saveOfficeDocument('word', doc.id, doc);
  }, [doc]);

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    if (!loading) return;
    const frame = requestAnimationFrame(() => setLoading(false));
    return () => cancelAnimationFrame(frame);
  }, [loading, sourceKey]);

  const focusedParagraph = useMemo(() => {
    const blocks = doc.blocks;
    const target = blocks.find((block) => block.id === focusedBlockId);
    if (target && target.kind === 'paragraph') return target;
    return blocks.find((block): block is DocumentParagraph => block.kind === 'paragraph') ?? null;
  }, [doc.blocks, focusedBlockId]);

  const applyDocument = useCallback(
    (next: WordDocument) => {
      documentRef.current = next;
      setDoc(next);
      setDirty(true);
      saveOfficeDocument('word', next.id, next);
      onDocumentChange?.(next);
    },
    [onDocumentChange],
  );

  const updateParagraph = useCallback(
    (id: string, updater: (paragraph: DocumentParagraph) => DocumentParagraph) => {
      const current = documentRef.current;
      applyDocument({
        ...current,
        blocks: current.blocks.map((block) => (block.kind === 'paragraph' && block.id === id ? updater(block) : block)),
      });
    },
    [applyDocument],
  );

  const focusBlock = useCallback((id: string) => {
    requestAnimationFrame(() => document.getElementById(`docx-block-${id}`)?.focus());
  }, []);

  const insertParagraphAfter = useCallback(
    (afterId: string | null) => {
      const paragraph = createParagraph('');
      const next = insertBlockAfter(documentRef.current, afterId, paragraph);
      applyDocument(next);
      setFocusedBlockId(paragraph.id);
      focusBlock(paragraph.id);
    },
    [applyDocument, focusBlock],
  );

  const deleteParagraph = useCallback(
    (id: string) => {
      const current = documentRef.current;
      if (current.blocks.length <= 1) return;
      const index = current.blocks.findIndex((block) => block.id === id);
      const previous = index > 0 ? current.blocks[index - 1] : null;
      applyDocument(removeBlock(current, id));
      if (previous && previous.kind === 'paragraph') {
        setFocusedBlockId(previous.id);
        focusBlock(previous.id);
      }
    },
    [applyDocument, focusBlock],
  );

  const handleParagraphKeyDown = useCallback(
    (paragraph: DocumentParagraph, event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        insertParagraphAfter(paragraph.id);
        return;
      }
      if (event.key === 'Backspace' && paragraphText(paragraph) === '') {
        event.preventDefault();
        deleteParagraph(paragraph.id);
      }
    },
    [deleteParagraph, insertParagraphAfter],
  );

  const insertTable = useCallback(() => {
    const table = createTable(2, 2);
    applyDocument(insertBlockAfter(documentRef.current, focusedParagraph?.id ?? null, table));
  }, [applyDocument, focusedParagraph]);

  const toggleHeaderFooter = useCallback(() => {
    setHeaderFooterOpen((open) => {
      const next = !open;
      if (next) {
        setHeaderDraft(documentRef.current.headerFooter?.header ?? '');
        setFooterDraft(documentRef.current.headerFooter?.footer ?? '');
      }
      return next;
    });
  }, []);

  const applyHeaderFooter = useCallback(() => {
    const current = documentRef.current;
    applyDocument({
      ...current,
      headerFooter: {
        header: headerDraft || undefined,
        footer: footerDraft || undefined,
      },
    });
    setHeaderFooterOpen(false);
  }, [applyDocument, footerDraft, headerDraft]);

  const applyToFocusedParagraph = useCallback(
    (updater: (paragraph: DocumentParagraph) => DocumentParagraph) => {
      if (!focusedParagraph) return;
      updateParagraph(focusedParagraph.id, updater);
    },
    [focusedParagraph, updateParagraph],
  );

  const updateTableRow = useCallback(
    (tableId: string, row: number, col: number, value: string) => {
      const current = documentRef.current;
      applyDocument(
        updateTable(current, tableId, (table) => ({
          ...table,
          rows: table.rows.map((cells, r) => (r === row ? cells.map((cell, c) => (c === col ? value : cell)) : cells)),
        })),
      );
    },
    [applyDocument],
  );

  const marks = focusedParagraph ? markState(focusedParagraph) : { bold: false, italic: false, underline: false, strike: false };

  return (
    <div className="flex h-full min-h-0 flex-col bg-muted">
      {readOnly ? null : (
        <>
          <div className="flex min-h-10 flex-wrap items-center gap-1 border-b border-muted bg-default px-3 py-1.5">
            <select
              aria-label="Paragraph style"
              className={TOOLBAR_SELECT_CLASS}
              value={focusedParagraph?.styleId ?? 'normal'}
              onChange={(event) =>
                applyToFocusedParagraph((paragraph) => ({ ...paragraph, styleId: event.target.value as ParagraphStyleId }))
              }
            >
              {PARAGRAPH_STYLES.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.label}
                </option>
              ))}
            </select>
            <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
            {MARKS.map(({ mark, label, glyph }) => (
              <button
                key={mark}
                type="button"
                aria-label={label}
                aria-pressed={marks[mark]}
                disabled={!focusedParagraph}
                onClick={() => applyToFocusedParagraph((paragraph) => toggleParagraphMark(paragraph, mark))}
                className={TOOLBAR_BUTTON_CLASS}
                style={{
                  fontWeight: mark === 'bold' ? 700 : undefined,
                  fontStyle: mark === 'italic' ? 'italic' : undefined,
                  textDecoration: mark === 'underline' ? 'underline' : mark === 'strike' ? 'line-through' : undefined,
                  background: marks[mark] ? 'var(--bgColor-accent-muted)' : undefined,
                }}
              >
                {glyph}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
            {ALIGNMENTS.map(({ align, label, glyph }) => (
              <button
                key={align}
                type="button"
                aria-label={label}
                aria-pressed={focusedParagraph?.align === align}
                disabled={!focusedParagraph}
                onClick={() => applyToFocusedParagraph((paragraph) => ({ ...paragraph, align }))}
                className={TOOLBAR_BUTTON_CLASS}
                style={{ background: focusedParagraph?.align === align ? 'var(--bgColor-accent-muted)' : undefined }}
              >
                {glyph}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
            <button
              type="button"
              aria-label="Bulleted list"
              aria-pressed={focusedParagraph?.list === 'bullet'}
              disabled={!focusedParagraph}
              onClick={() =>
                applyToFocusedParagraph((paragraph) => ({
                  ...paragraph,
                  list: paragraph.list === 'bullet' ? null : 'bullet',
                }))
              }
              className={TOOLBAR_BUTTON_CLASS}
            >
              • List
            </button>
            <button
              type="button"
              aria-label="Numbered list"
              aria-pressed={focusedParagraph?.list === 'number'}
              disabled={!focusedParagraph}
              onClick={() =>
                applyToFocusedParagraph((paragraph) => ({
                  ...paragraph,
                  list: paragraph.list === 'number' ? null : 'number',
                }))
              }
              className={TOOLBAR_BUTTON_CLASS}
            >
              1. List
            </button>
            <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
            <button type="button" onClick={insertTable} className={TOOLBAR_BUTTON_CLASS}>
              Insert table
            </button>
            <button type="button" aria-expanded={headerFooterOpen} onClick={toggleHeaderFooter} className={TOOLBAR_BUTTON_CLASS}>
              Header and footer
            </button>
            <span className="ml-auto min-w-0 truncate text-body-small text-muted">{dirty ? 'Edited' : 'Saved'}</span>
          </div>
          {headerFooterOpen ? (
            <div className="flex items-start gap-3 border-b border-muted bg-default px-3 py-1.5">
              <div className="flex flex-1 flex-col gap-1 text-body-small text-muted">
                <span>Header</span>
                <input
                  aria-label="Header"
                  placeholder="Default header text"
                  value={headerDraft}
                  onChange={(event) => setHeaderDraft(event.target.value)}
                  className="h-7 rounded-medium border border-muted bg-default px-1.5 text-body-small text-default outline-none"
                />
              </div>
              <div className="flex flex-1 flex-col gap-1 text-body-small text-muted">
                <span>Footer</span>
                <input
                  aria-label="Footer"
                  placeholder="Default footer text"
                  value={footerDraft}
                  onChange={(event) => setFooterDraft(event.target.value)}
                  className="h-7 rounded-medium border border-muted bg-default px-1.5 text-body-small text-default outline-none"
                />
              </div>
              <button type="button" onClick={applyHeaderFooter} className={`mt-5 shrink-0 ${TOOLBAR_BUTTON_CLASS}`}>
                Apply
              </button>
              <button type="button" onClick={() => setHeaderFooterOpen(false)} className={`mt-5 shrink-0 ${TOOLBAR_BUTTON_CLASS}`}>
                Close header and footer
              </button>
            </div>
          ) : null}
        </>
      )}
      <div className="relative min-h-0 flex-1 overflow-auto">
        <article className="docx-preview-surface mx-auto py-6 outline-none" data-testid="docx-canvas">
          <div className="docx" style={DOCX_PAGE_STYLE}>
            {doc.headerFooter?.header ? (
              <div
                style={{
                  borderBottom: '1px solid var(--borderColor-muted)',
                  color: 'var(--fgColor-muted)',
                  fontSize: 11,
                  paddingBottom: 6,
                  marginBottom: 28,
                }}
              >
                {doc.headerFooter.header}
              </div>
            ) : null}
            {doc.blocks.map((block) => {
              if (block.kind === 'table') {
                return (
                  <table
                    key={block.id}
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      margin: '12px 0',
                      fontSize: 14,
                    }}
                  >
                    <tbody>
                      {block.rows.map((cells, rowIndex) => (
                        <tr key={rowIndex}>
                          {cells.map((cell, colIndex) => (
                            <td
                              key={colIndex}
                              style={{
                                border: '1px solid var(--borderColor-muted)',
                                padding: '6px 10px',
                                verticalAlign: 'top',
                                fontWeight: rowIndex === 0 ? 600 : undefined,
                              }}
                            >
                              {readOnly ? (
                                <span>{cell}</span>
                              ) : (
                                <OfficeEditableText
                                  value={cell}
                                  ariaLabel={`Table cell ${rowIndex + 1}, ${colIndex + 1}`}
                                  style={{ outline: 'none', minHeight: 20, whiteSpace: 'pre-wrap' }}
                                  onInput={(value) => updateTableRow(block.id, rowIndex, colIndex, value)}
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              }
              return <DocxParagraphView
                key={block.id}
                paragraph={block}
                blocks={doc.blocks}
                readOnly={readOnly}
                onInput={(value) => updateParagraph(block.id, (paragraph) => setParagraphText(paragraph, value))}
                onFocus={() => setFocusedBlockId(block.id)}
                onKeyDown={(event) => handleParagraphKeyDown(block, event)}
              />;
            })}
            {doc.headerFooter?.footer ? (
              <div
                style={{
                  borderTop: '1px solid var(--borderColor-muted)',
                  color: 'var(--fgColor-muted)',
                  fontSize: 11,
                  paddingTop: 6,
                  marginTop: 36,
                }}
              >
                {doc.headerFooter.footer}
              </div>
            ) : null}
          </div>
        </article>
        {loading && !suppressLoadingIndicator ? (
          <div className="absolute inset-0 flex items-center justify-center bg-default/60">
            <span className="sr-only">Rendering Word document</span>
            <div className="text-body-small text-muted" aria-hidden="true">
              Rendering Word document
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface DocxParagraphViewProps {
  paragraph: DocumentParagraph;
  blocks: WordDocument['blocks'];
  readOnly: boolean;
  onInput: (value: string) => void;
  onFocus: () => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
}

function DocxParagraphView({ paragraph, blocks, readOnly, onInput, onFocus, onKeyDown }: DocxParagraphViewProps) {
  const style = paragraphInlineStyle(paragraph);
  const listPrefix = paragraph.list === 'bullet' ? '•' : paragraph.list === 'number' ? `${numberedIndex(blocks, paragraph)}.` : null;
  const text = paragraphText(paragraph);

  if (readOnly) {
    return (
      <p style={{ ...style, whiteSpace: 'pre-wrap', marginLeft: style.marginLeft, textIndent: listPrefix ? -24 : undefined }}>
        {listPrefix ? <span style={{ display: 'inline-block', width: 24 }}>{listPrefix}</span> : null}
        {paragraph.runs.map((run, index) => (
          <span key={index} style={runStyle(run)}>
            {run.text}
          </span>
        ))}
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', ...style }}>
      {listPrefix ? (
        <span style={{ width: 24, flexShrink: 0, paddingLeft: 0 }} aria-hidden="true">
          {listPrefix}
        </span>
      ) : null}
      <OfficeEditableText
        id={`docx-block-${paragraph.id}`}
        value={text}
        ariaLabel={`Paragraph ${paragraph.id}`}
        className="min-h-5 w-full outline-none"
        style={{ outline: 'none', whiteSpace: 'pre-wrap', flex: 1 }}
        onInput={onInput}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

export const DocxEditor = DocxEditableCanvas;
