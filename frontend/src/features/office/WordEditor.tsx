import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createBlankArtifact } from './blankArtifact';
import { loadOfficeDocument, saveOfficeDocument } from './officeDocumentStorage';
import {
  DOCX_PAGE_STYLE,
  FONT_FAMILIES,
  FONT_SIZES,
  PARAGRAPH_STYLES,
  cloneDocument,
  createParagraph,
  createTable,
  insertBlockAfter,
  markState,
  paragraphInlineStyle,
  paragraphText,
  plainDocumentText,
  removeBlock,
  runStyle,
  setParagraphText,
  toggleParagraphMark,
  updateTable,
} from './documentModel';
import { OfficeEditableText } from './OfficeEditableText';
import { TOOLBAR_BUTTON_CLASS, TOOLBAR_SELECT_CLASS } from './OfficeButtons';
import type { DocumentParagraph, ParagraphAlign, ParagraphStyleId, RunMark, WordArtifact, WordDocument } from './types';

export interface WordEditorProps {
  artifact?: WordArtifact;
  file?: { metadata?: { version?: number } };
  readOnly?: boolean;
  suppressLoadingIndicator?: boolean;
  onLoadingChange?: (loading: boolean) => void;
  onDocumentChange?: (document: WordDocument) => void;
}

const LINE_SPACINGS = [
  { value: 1, label: 'Single' },
  { value: 1.15, label: '1.15' },
  { value: 1.5, label: '1.5' },
  { value: 2, label: 'Double' },
];

const WORD_MARKS: { mark: RunMark; label: string; glyph: string }[] = [
  { mark: 'bold', label: 'Bold', glyph: 'B' },
  { mark: 'italic', label: 'Italic', glyph: 'I' },
  { mark: 'underline', label: 'Underline', glyph: 'U' },
  { mark: 'strike', label: 'Strikethrough', glyph: 'S' },
];

const WORD_ALIGNMENTS: { align: ParagraphAlign; label: string; glyph: string }[] = [
  { align: 'left', label: 'Align left', glyph: '⯇' },
  { align: 'center', label: 'Align center', glyph: '≡' },
  { align: 'right', label: 'Align right', glyph: '⯈' },
  { align: 'justify', label: 'Justify', glyph: '☰' },
];

function stepFontSize(currentPt: number, delta: number): number {
  if (delta > 0) {
    const next = FONT_SIZES.find((size) => size > currentPt);
    return next ?? currentPt;
  }
  const reversed = FONT_SIZES.slice().reverse();
  const previous = reversed.find((size) => size < currentPt);
  return previous ?? currentPt;
}

export function WordEditor({
  artifact,
  file,
  readOnly = false,
  suppressLoadingIndicator = false,
  onLoadingChange,
  onDocumentChange,
}: WordEditorProps) {
  const source = artifact ?? createBlankArtifact('word');
  const [doc, setDoc] = useState<WordDocument>(() =>
    cloneDocument(loadOfficeDocument<WordDocument>('word', source.document.id) ?? source.document),
  );
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [colorOpen, setColorOpen] = useState(false);
  const docRef = useRef(doc);
  docRef.current = doc;
  const sourceKey = `${source.id}:${file?.metadata?.version ?? source.metadata.version ?? 0}`;

  useEffect(() => {
    setDoc(cloneDocument(loadOfficeDocument<WordDocument>('word', source.document.id) ?? source.document));
    setFocusedBlockId(null);
    setDirty(false);
    setSaveError(null);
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
    const target = doc.blocks.find((block) => block.id === focusedBlockId);
    if (target && target.kind === 'paragraph') return target;
    return doc.blocks.find((block): block is DocumentParagraph => block.kind === 'paragraph') ?? null;
  }, [doc.blocks, focusedBlockId]);

  const applyDocument = useCallback(
    (next: WordDocument) => {
      docRef.current = next;
      setDoc(next);
      setDirty(true);
      setSaving(false);
      setSaveError(saveOfficeDocument('word', next.id, next) ? null : 'Could not save this document.');
      onDocumentChange?.(next);
    },
    [onDocumentChange],
  );

  const updateParagraph = useCallback(
    (id: string, updater: (paragraph: DocumentParagraph) => DocumentParagraph) => {
      const current = docRef.current;
      applyDocument({
        ...current,
        blocks: current.blocks.map((block) => (block.kind === 'paragraph' && block.id === id ? updater(block) : block)),
      });
    },
    [applyDocument],
  );

  const focusBlock = useCallback((id: string) => {
    requestAnimationFrame(() => document.getElementById(`word-block-${id}`)?.focus());
  }, []);

  const insertParagraphAfter = useCallback(
    (afterId: string | null) => {
      const paragraph = createParagraph('');
      applyDocument(insertBlockAfter(docRef.current, afterId, paragraph));
      setFocusedBlockId(paragraph.id);
      focusBlock(paragraph.id);
    },
    [applyDocument, focusBlock],
  );

  const deleteParagraph = useCallback(
    (id: string) => {
      const current = docRef.current;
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

  const applyToFocused = useCallback(
    (updater: (paragraph: DocumentParagraph) => DocumentParagraph) => {
      if (!focusedParagraph) return;
      updateParagraph(focusedParagraph.id, updater);
    },
    [focusedParagraph, updateParagraph],
  );

  const updateTableCell = useCallback(
    (tableId: string, row: number, col: number, value: string) => {
      applyDocument(
        updateTable(docRef.current, tableId, (table) => ({
          ...table,
          rows: table.rows.map((cells, r) => (r === row ? cells.map((cell, c) => (c === col ? value : cell)) : cells)),
        })),
      );
    },
    [applyDocument],
  );

  const clearFormatting = useCallback(() => {
    applyToFocused((paragraph) => ({
      ...paragraph,
      styleId: 'normal',
      align: 'left',
      fontFamily: undefined,
      fontSizePt: undefined,
      lineSpacing: undefined,
      color: undefined,
      runs: paragraph.runs.map((run) => ({ text: run.text })),
    }));
  }, [applyToFocused]);

  const format = focusedParagraph ? markState(focusedParagraph) : { bold: false, italic: false, underline: false, strike: false };
  const styleDefinition = focusedParagraph ? paragraphInlineStyle(focusedParagraph) : null;
  const currentFontSizePt = focusedParagraph?.fontSizePt ?? Math.round((Number.parseFloat(String(styleDefinition?.fontSize ?? 14)) * 72) / 96);
  const currentFontFamily = focusedParagraph?.fontFamily ?? 'Calibri';
  const currentLineSpacing = focusedParagraph?.lineSpacing ?? 1.55;
  const currentColor = focusedParagraph?.color ?? '#1F2328';

  return (
    <div className="relative flex h-full w-full min-w-0 flex-col" data-testid="word-editor-root">
      <p className="sr-only">{readOnly ? 'Read-only document preview.' : 'Word document editor'}</p>
      {readOnly ? (
        <textarea
          readOnly
          aria-label="Document preview text"
          className="sr-only focus:not-sr-only focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default"
          value={plainDocumentText(doc)}
        />
      ) : null}
      {!readOnly ? (
        <div className="flex min-h-10 flex-wrap items-center gap-1 border-b border-muted bg-default px-3 py-1.5">
          <select
            aria-label="Paragraph style"
            className={TOOLBAR_SELECT_CLASS}
            value={focusedParagraph?.styleId ?? 'normal'}
            onChange={(event) => applyToFocused((paragraph) => ({ ...paragraph, styleId: event.target.value as ParagraphStyleId }))}
          >
            {PARAGRAPH_STYLES.map((style) => (
              <option key={style.id} value={style.id}>
                {style.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Font family"
            className={`${TOOLBAR_SELECT_CLASS} max-w-32`}
            value={currentFontFamily}
            onChange={(event) => {
              const value = event.target.value;
              if (value !== '') applyToFocused((paragraph) => ({ ...paragraph, fontFamily: value }));
            }}
          >
            {FONT_FAMILIES.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
            {FONT_FAMILIES.includes(currentFontFamily) ? null : <option value={currentFontFamily}>{currentFontFamily}</option>}
          </select>
          <button
            type="button"
            aria-label="Decrease font size"
            className={TOOLBAR_BUTTON_CLASS}
            disabled={!focusedParagraph}
            onClick={() => applyToFocused((paragraph) => ({ ...paragraph, fontSizePt: stepFontSize(currentFontSizePt, -1) }))}
          >
            −
          </button>
          <span className="min-w-7 px-0.5 text-center text-body-small tabular-nums text-muted">{currentFontSizePt}</span>
          <button
            type="button"
            aria-label="Increase font size"
            className={TOOLBAR_BUTTON_CLASS}
            disabled={!focusedParagraph}
            onClick={() => applyToFocused((paragraph) => ({ ...paragraph, fontSizePt: stepFontSize(currentFontSizePt, 1) }))}
          >
            +
          </button>
          <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
          {WORD_MARKS.map(({ mark, label, glyph }) => (
            <button
              key={mark}
              type="button"
              aria-label={label}
              aria-pressed={format[mark]}
              disabled={!focusedParagraph}
              onClick={() => applyToFocused((paragraph) => toggleParagraphMark(paragraph, mark))}
              className={TOOLBAR_BUTTON_CLASS}
              style={{
                fontWeight: mark === 'bold' ? 700 : undefined,
                fontStyle: mark === 'italic' ? 'italic' : undefined,
                textDecoration: mark === 'underline' ? 'underline' : mark === 'strike' ? 'line-through' : undefined,
                background: format[mark] ? 'var(--bgColor-accent-muted)' : undefined,
              }}
            >
              {glyph}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
          {WORD_ALIGNMENTS.map(({ align, label, glyph }) => (
            <button
              key={align}
              type="button"
              aria-label={label}
              aria-pressed={focusedParagraph?.align === align}
              disabled={!focusedParagraph}
              onClick={() => applyToFocused((paragraph) => ({ ...paragraph, align }))}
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
              applyToFocused((paragraph) => ({ ...paragraph, list: paragraph.list === 'bullet' ? null : 'bullet' }))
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
              applyToFocused((paragraph) => ({ ...paragraph, list: paragraph.list === 'number' ? null : 'number' }))
            }
            className={TOOLBAR_BUTTON_CLASS}
          >
            1. List
          </button>
          <button
            type="button"
            aria-label="Decrease indent"
            disabled={!focusedParagraph || (focusedParagraph.indentLevel ?? 0) === 0}
            onClick={() =>
              applyToFocused((paragraph) => ({ ...paragraph, indentLevel: Math.max(0, (paragraph.indentLevel ?? 0) - 1) }))
            }
            className={TOOLBAR_BUTTON_CLASS}
          >
            ⇤
          </button>
          <button
            type="button"
            aria-label="Increase indent"
            disabled={!focusedParagraph}
            onClick={() =>
              applyToFocused((paragraph) => ({ ...paragraph, indentLevel: Math.min(8, (paragraph.indentLevel ?? 0) + 1) }))
            }
            className={TOOLBAR_BUTTON_CLASS}
          >
            ⇥
          </button>
          <span className="mx-1 h-4 w-px bg-muted" aria-hidden="true" />
          <button
            type="button"
            aria-label="Font color"
            disabled={!focusedParagraph}
            onClick={() => setColorOpen((open) => !open)}
            className={TOOLBAR_BUTTON_CLASS}
          >
            <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, marginRight: 4, background: currentColor }} />
            A
          </button>
          {colorOpen ? (
            <input
              type="color"
              aria-label="Font color picker"
              autoFocus
              value={currentColor}
              onChange={(event) => applyToFocused((paragraph) => ({ ...paragraph, color: event.target.value }))}
              onBlur={() => setColorOpen(false)}
              className="h-7 w-10 rounded-medium border border-muted bg-default"
            />
          ) : null}
          <select
            aria-label="Line spacing"
            className={TOOLBAR_SELECT_CLASS}
            value={LINE_SPACINGS.some((item) => item.value === currentLineSpacing) ? currentLineSpacing : 1}
            disabled={!focusedParagraph}
            onChange={(event) => {
              const value = Number(event.target.value);
              applyToFocused((paragraph) => ({ ...paragraph, lineSpacing: value }));
            }}
          >
            {LINE_SPACINGS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <button type="button" aria-label="Clear formatting" className={TOOLBAR_BUTTON_CLASS} disabled={!focusedParagraph} onClick={clearFormatting}>
            Clear formatting
          </button>
          <button
            type="button"
            className={TOOLBAR_BUTTON_CLASS}
            onClick={() => applyDocument(insertBlockAfter(docRef.current, focusedParagraph?.id ?? null, createTable(2, 2)))}
          >
            Insert table
          </button>
          <span className="ml-auto min-w-0 truncate text-body-small text-muted">{saving ? 'Saving…' : dirty ? 'Saved' : ''}</span>
        </div>
      ) : null}
      <div
        className="min-h-0 min-w-0 flex-1 overflow-auto outline-none has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-focus-default"
        data-testid="word-editor-scroll"
      >
        {saveError ? (
          <div className="sticky top-0 z-20 bg-danger-muted px-4 py-2 text-center text-body-small text-danger">{saveError}</div>
        ) : null}
        <div className="relative">
          <article className="docx-preview-surface mx-auto py-8">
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
                    <table key={block.id} style={{ width: '100%', borderCollapse: 'collapse', margin: '12px 0', fontSize: 14 }}>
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
                                    onInput={(value) => updateTableCell(block.id, rowIndex, colIndex, value)}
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
                return (
                  <WordParagraphView
                    key={block.id}
                    paragraph={block}
                    readOnly={readOnly}
                    onInput={(value) => updateParagraph(block.id, (paragraph) => setParagraphText(paragraph, value))}
                    onFocus={() => setFocusedBlockId(block.id)}
                    onKeyDown={(event) => handleParagraphKeyDown(block, event)}
                  />
                );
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
        </div>
      </div>
      {loading && !suppressLoadingIndicator ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-default text-muted">
          <span className="sr-only">Rendering document</span>
          <div className="text-body-small text-muted" aria-hidden="true">
            Loading document…
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface WordParagraphViewProps {
  paragraph: DocumentParagraph;
  readOnly: boolean;
  onInput: (value: string) => void;
  onFocus: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}

function WordParagraphView({ paragraph, readOnly, onInput, onFocus, onKeyDown }: WordParagraphViewProps) {
  const style = paragraphInlineStyle(paragraph);
  const listPrefix = paragraph.list === 'bullet' ? '•' : paragraph.list === 'number' ? '1.' : null;
  const text = paragraphText(paragraph);

  if (readOnly) {
    return (
      <p style={{ ...style, whiteSpace: 'pre-wrap' }}>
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
        <span style={{ width: 24, flexShrink: 0 }} aria-hidden="true">
          {listPrefix}
        </span>
      ) : null}
      <OfficeEditableText
        id={`word-block-${paragraph.id}`}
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
