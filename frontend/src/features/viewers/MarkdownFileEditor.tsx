import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { FileViewMode } from '@shared/domain/files';
import { cx } from '@/lib/utils';
import { MarkdownPreview } from './markdownPreview';
import { SaveIcon } from './viewerIcons';

export interface MarkdownFileEditorProps {
  value: string;
  onChange?: (next: string) => void;
  readOnly?: boolean;
  onSave?: (value: string) => void;
  className?: string;
}

type FormatAction = 'bold' | 'italic' | 'heading' | 'link' | 'code' | 'list';

interface EditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

const HEADING_PREFIX = /^#{1,6}\s+/;
const BULLET_PREFIX = /^[-*+]\s+/;

function wrapSelection(
  source: string,
  start: number,
  end: number,
  prefix: string,
  suffix: string,
  placeholder: string,
): EditResult {
  const selected = source.slice(start, end);
  const body = selected || placeholder;
  const value = source.slice(0, start) + prefix + body + suffix + source.slice(end);
  const bodyStart = start + prefix.length;
  return { value, selectionStart: bodyStart, selectionEnd: bodyStart + body.length };
}

function toggleLinePrefix(
  source: string,
  start: number,
  end: number,
  prefix: string,
  existing: RegExp,
): EditResult {
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const selectionEnd = end > start && source[end - 1] === '\n' ? end - 1 : end;
  const lineEndIndex = source.indexOf('\n', Math.max(selectionEnd, lineStart));
  const lineEnd = lineEndIndex === -1 ? source.length : lineEndIndex;
  const block = source.slice(lineStart, lineEnd);
  const lines = block.split('\n');
  const allPrefixed = lines.every((line) => existing.test(line));
  const updated = lines
    .map((line) => {
      if (allPrefixed) return line.replace(existing, '');
      return existing.test(line) ? line : prefix + line;
    })
    .join('\n');
  const value = source.slice(0, lineStart) + updated + source.slice(lineEnd);
  const delta = updated.length - block.length;
  let selectionStart = start;
  let newSelectionEnd = end + delta;
  if (allPrefixed) {
    const removedOnFirstLine = lines[0].length - lines[0].replace(existing, '').length;
    selectionStart = Math.max(lineStart, start - removedOnFirstLine);
  } else if (!existing.test(lines[0])) {
    selectionStart = start + prefix.length;
  }
  if (newSelectionEnd < selectionStart) newSelectionEnd = selectionStart;
  return { value, selectionStart, selectionEnd: newSelectionEnd };
}

export function applyMarkdownFormat(action: FormatAction, source: string, start: number, end: number): EditResult {
  switch (action) {
    case 'bold':
      return wrapSelection(source, start, end, '**', '**', 'bold text');
    case 'italic':
      return wrapSelection(source, start, end, '*', '*', 'italic text');
    case 'code':
      return wrapSelection(source, start, end, '`', '`', 'code');
    case 'link':
      return wrapSelection(source, start, end, '[', '](https://)', 'link text');
    case 'heading':
      return toggleLinePrefix(source, start, end, '## ', HEADING_PREFIX);
    case 'list':
      return toggleLinePrefix(source, start, end, '- ', BULLET_PREFIX);
  }
}

const FORMAT_ACTIONS: ReadonlyArray<{ action: FormatAction; label: string; title: string; glyph: string }> = [
  { action: 'bold', label: 'Bold', title: 'Bold', glyph: 'B' },
  { action: 'italic', label: 'Italic', title: 'Italic', glyph: 'I' },
  { action: 'heading', label: 'Heading', title: 'Heading', glyph: 'H' },
  { action: 'link', label: 'Link', title: 'Link', glyph: 'Link' },
  { action: 'code', label: 'Code', title: 'Inline code', glyph: '</>' },
  { action: 'list', label: 'List', title: 'Bullet list', glyph: 'List' },
];

const VIEW_MODES: ReadonlyArray<{ mode: FileViewMode; label: string }> = [
  { mode: 'edit', label: 'Edit' },
  { mode: 'split', label: 'Split' },
  { mode: 'preview', label: 'Preview' },
];

export function MarkdownFileEditor({ value, onChange, readOnly = false, onSave, className }: MarkdownFileEditorProps) {
  const [mode, setMode] = useState<FileViewMode>('split');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);

  useEffect(() => {
    const pending = pendingSelection.current;
    const textarea = textareaRef.current;
    if (!pending || !textarea) return;
    pendingSelection.current = null;
    textarea.focus();
    textarea.setSelectionRange(pending.start, pending.end);
  }, [value, mode]);

  const canEdit = Boolean(onChange) && !readOnly;

  const runFormat = (action: FormatAction): void => {
    if (!canEdit || !onChange || mode === 'preview') return;
    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : value.length;
    const end = textarea ? textarea.selectionEnd : value.length;
    const result = applyMarkdownFormat(action, value, start, end);
    if (result.value === value) {
      textarea?.focus();
      textarea?.setSelectionRange(result.selectionStart, result.selectionEnd);
      return;
    }
    pendingSelection.current = { start: result.selectionStart, end: result.selectionEnd };
    onChange(result.value);
  };

  const triggerSave = (): void => {
    if (!onSave || readOnly) return;
    onSave(value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!onSave || readOnly) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      triggerSave();
    }
  };

  const showEditor = mode !== 'preview';
  const showPreview = mode !== 'edit';
  const lineCount = value.split('\n').length;
  const trimmed = value.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const toolbarDisabled = !canEdit || mode === 'preview';

  return (
    <div className={cx('fv-md-editor', `fv-md-editor--${mode}`, className)} onKeyDown={handleKeyDown}>
      <div className="fv-md-editor__header">
        <div className="fv-md-editor__toolbar" role="toolbar" aria-label="Markdown formatting">
          {FORMAT_ACTIONS.map(({ action, label, title, glyph }) => (
            <button
              key={action}
              type="button"
              className={cx('fv-md-tool', `fv-md-tool--${action}`)}
              title={title}
              aria-label={label}
              disabled={toolbarDisabled}
              onClick={() => runFormat(action)}
            >
              {glyph}
            </button>
          ))}
        </div>
        <div className="fv-md-editor__modes" role="group" aria-label="Editor view">
          {VIEW_MODES.map(({ mode: viewMode, label }) => (
            <button
              key={viewMode}
              type="button"
              className={cx('fv-md-mode', mode === viewMode && 'is-active')}
              aria-pressed={mode === viewMode}
              onClick={() => setMode(viewMode)}
            >
              {label}
            </button>
          ))}
        </div>
        {onSave && !readOnly && (
          <button type="button" className="fv-btn fv-btn--primary fv-md-editor__save" onClick={triggerSave}>
            <SaveIcon size={13} />
            <span>Save</span>
          </button>
        )}
      </div>

      <div className="fv-md-editor__panes">
        {showEditor && (
          <div className="fv-md-editor__pane fv-md-editor__pane--editor">
            <textarea
              ref={textareaRef}
              className="fv-md-editor__textarea"
              value={value}
              onChange={(event) => onChange?.(event.target.value)}
              readOnly={!canEdit}
              spellCheck={false}
              placeholder="Write Markdown..."
              aria-label="Markdown source"
            />
          </div>
        )}
        {showPreview && (
          <div className="fv-md-editor__pane fv-md-editor__pane--preview" aria-label="Markdown preview">
            <MarkdownPreview content={value} className="fv-md-editor__preview" />
          </div>
        )}
      </div>

      <div className="fv-md-editor__footer">
        <span>{canEdit ? 'Markdown' : 'Read only'}</span>
        <span aria-hidden="true">·</span>
        <span>{wordCount === 1 ? '1 word' : `${wordCount} words`}</span>
        <span aria-hidden="true">·</span>
        <span>{lineCount === 1 ? '1 line' : `${lineCount} lines`}</span>
      </div>
    </div>
  );
}
