import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { formatFileSize } from '@shared/domain/files';
import { renderMarkdownToHtml } from './renderMarkdown';
import { ViewerButton } from './buttons';
import { errorMessage } from './workspaceFiles';
import { useWorkspaceFile, type FileSaveStatus } from './useWorkspaceFile';

export interface MarkdownFileEditorProps {
  value?: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  onSave?: () => void | Promise<void>;
  onSaved?: (content: string) => void;
  workspaceId?: string | null;
  path?: string;
}

type MarkdownMode = 'live' | 'raw';

type ToolbarActionKind = 'wrap' | 'prefix' | 'codeBlock' | 'link' | 'indent' | 'outdent' | 'table';

interface ToolbarAction {
  id: string;
  label: string;
  glyph: string;
  kind: ToolbarActionKind;
  startsGroup?: boolean;
  before?: string;
  after?: string;
  prefix?: string;
}

const MODE_OPTIONS: ReadonlyArray<{ id: MarkdownMode; label: string }> = [
  { id: 'live', label: 'Rich text editing' },
  { id: 'raw', label: 'Raw' },
];

const TOOLBAR_ACTIONS: readonly ToolbarAction[] = [
  { id: 'heading', label: 'Add heading', glyph: 'H', kind: 'prefix', prefix: '## ' },
  { id: 'bold', label: 'Add bold text', glyph: 'B', kind: 'wrap', before: '**', after: '**' },
  { id: 'italic', label: 'Add italic text', glyph: 'I', kind: 'wrap', before: '*', after: '*' },
  { id: 'quote', label: 'Add quote', glyph: 'Q', kind: 'prefix', prefix: '> ' },
  { id: 'code', label: 'Add code', glyph: '`', kind: 'wrap', before: '`', after: '`' },
  { id: 'code-block', label: 'Add code block', glyph: '{}', kind: 'codeBlock' },
  { id: 'link', label: 'Add link', glyph: 'L', kind: 'link' },
  { id: 'unordered-list', label: 'Add bullet list', glyph: '-', kind: 'prefix', prefix: '- ', startsGroup: true },
  { id: 'ordered-list', label: 'Add numbered list', glyph: '1.', kind: 'prefix', prefix: '1. ' },
  { id: 'task-list', label: 'Add task list', glyph: '[]', kind: 'prefix', prefix: '- [ ] ' },
  { id: 'outdent', label: 'Decrease indent', glyph: '<<', kind: 'outdent' },
  { id: 'indent', label: 'Increase indent', glyph: '>>', kind: 'indent' },
  { id: 'table', label: 'Add table', glyph: '+', kind: 'table', startsGroup: true },
];

function prefixLines(value: string, selectionStart: number, selectionEnd: number, prefix: string): { next: string; start: number; end: number } {
  const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const block = value.slice(lineStart, selectionEnd);
  const lines = block.split('\n');
  const numbered = prefix === '1. ';
  const prefixed = lines
    .map((line, index) => `${numbered ? `${index + 1}. ` : prefix}${line}`)
    .join('\n');
  const next = value.slice(0, lineStart) + prefixed + value.slice(selectionEnd);
  return { next, start: lineStart, end: lineStart + prefixed.length };
}

function outdentLines(value: string, selectionStart: number, selectionEnd: number): { next: string; start: number; end: number } {
  const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const block = value.slice(lineStart, selectionEnd);
  const outdented = block
    .split('\n')
    .map((line) => line.replace(/^ {1,2}/, ''))
    .join('\n');
  const next = value.slice(0, lineStart) + outdented + value.slice(selectionEnd);
  return { next, start: lineStart, end: lineStart + outdented.length };
}

export function MarkdownFileEditor({
  value,
  onChange,
  readOnly = false,
  onSave,
  onSaved,
  workspaceId,
  path,
}: MarkdownFileEditorProps) {
  const remote = Boolean(workspaceId && path) && value === undefined;
  const { file, loading, loadError, reload, saving, saveStatus, saveError, save, resetSaveStatus } = useWorkspaceFile({
    workspaceId,
    path: path ?? '',
    enabled: remote,
  });
  const [localSaving, setLocalSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const localTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const binary = remote && file?.binary === true;
  const truncated = remote && file?.truncated === true;
  const baseValue = remote ? (file && !file.binary ? file.content : '') : value ?? '';
  const editable = !readOnly && !binary && !truncated;
  const canSave = Boolean((onSave || remote) && editable);
  const savingState = onSave ? localSaving : saving;
  const status: FileSaveStatus = onSave
    ? localSaving
      ? 'saving'
      : localError
        ? 'error'
        : 'idle'
    : saveStatus;
  const statusError = onSave ? localError : saveError;

  const [draft, setDraft] = useState(baseValue);
  const [mode, setMode] = useState<MarkdownMode>('live');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setDraft(baseValue);
  }, [baseValue, path]);

  useEffect(
    () => () => {
      if (localTimer.current) clearTimeout(localTimer.current);
    },
    [],
  );

  const previewHtml = useMemo(() => renderMarkdownToHtml(draft), [draft]);
  const dirty = editable && draft !== baseValue;

  const clearFeedback = () => {
    if (localTimer.current) {
      clearTimeout(localTimer.current);
      localTimer.current = null;
    }
    setLocalError(null);
    if (!onSave) resetSaveStatus();
  };

  const updateDraft = (next: string) => {
    setDraft(next);
    if (status === 'error' || status === 'saved') clearFeedback();
    onChange?.(next);
  };

  const restoreSelection = (start: number, end: number) => {
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(start, end);
    });
  };

  const applyAction = (action: ToolbarAction) => {
    if (!editable) return;
    const textarea = textareaRef.current;
    const selectionStart = textarea?.selectionStart ?? draft.length;
    const selectionEnd = textarea?.selectionEnd ?? draft.length;
    const selected = draft.slice(selectionStart, selectionEnd);

    if (action.kind === 'wrap') {
      const before = action.before ?? '';
      const after = action.after ?? '';
      const next = draft.slice(0, selectionStart) + before + selected + after + draft.slice(selectionEnd);
      updateDraft(next);
      const caretStart = selectionStart + before.length;
      restoreSelection(caretStart, caretStart + selected.length);
      return;
    }

    if (action.kind === 'prefix') {
      const result = prefixLines(draft, selectionStart, selectionEnd, action.prefix ?? '');
      updateDraft(result.next);
      restoreSelection(result.start, result.end);
      return;
    }

    if (action.kind === 'indent') {
      const result = prefixLines(draft, selectionStart, selectionEnd, '  ');
      updateDraft(result.next);
      restoreSelection(result.start, result.end);
      return;
    }

    if (action.kind === 'outdent') {
      const result = outdentLines(draft, selectionStart, selectionEnd);
      updateDraft(result.next);
      restoreSelection(result.start, result.end);
      return;
    }

    if (action.kind === 'codeBlock') {
      const before = selected.startsWith('\n') || selectionStart === 0 ? '```\n' : '\n```\n';
      const after = '\n```\n';
      const next = draft.slice(0, selectionStart) + before + selected + after + draft.slice(selectionEnd);
      updateDraft(next);
      const caretStart = selectionStart + before.length;
      restoreSelection(caretStart, caretStart + selected.length);
      return;
    }

    if (action.kind === 'table') {
      const table = '| Column 1 | Column 2 |\n| --- | --- |\n| Cell 1 | Cell 2 |';
      const next = draft.slice(0, selectionStart) + table + draft.slice(selectionEnd);
      updateDraft(next);
      restoreSelection(selectionStart + 2, selectionStart + 10);
      return;
    }

    const label = selected || 'text';
    const inserted = `[${label}](url)`;
    const next = draft.slice(0, selectionStart) + inserted + draft.slice(selectionEnd);
    updateDraft(next);
    const urlStart = selectionStart + label.length + 3;
    restoreSelection(urlStart, urlStart + 3);
  };

  const handleSave = async () => {
    if (!editable) return;
    if (onSave) {
      if (localTimer.current) {
        clearTimeout(localTimer.current);
        localTimer.current = null;
      }
      setLocalSaving(true);
      setLocalError(null);
      try {
        await onSave();
        onChange?.(draft);
        setLocalSaving(false);
      } catch (error) {
        setLocalSaving(false);
        setLocalError(errorMessage(error));
      }
      return;
    }
    if (remote) {
      const saved = await save(draft);
      if (saved) onSaved?.(draft);
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && canSave) {
      event.preventDefault();
      void handleSave();
    }
  };

  const statusText =
    status === 'error'
      ? statusError ?? 'Save failed.'
      : status === 'saving'
        ? 'Saving…'
        : dirty
          ? 'Unsaved changes'
          : '';

  const toolbar = (
    <div
      className="flex min-h-[37px] w-full items-center gap-1 overflow-hidden border-b border-default bg-muted py-1 pr-2 pl-1"
      data-markdown-toolbar=""
    >
      <div
        role="group"
        aria-label="Editor mode"
        data-button-group=""
        className="inline-flex shrink-0 [&_button:not(:first-of-type)]:-ml-[var(--button-group-overlap,1px)] [&_button:not(:first-of-type)]:rounded-l-none [&_button:not(:last-of-type)]:rounded-r-none"
      >
        {MODE_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={mode === option.id}
            aria-label={option.label}
            title={option.label}
            onClick={() => setMode(option.id)}
            className={[
              'inline-flex h-6 items-center justify-center rounded-small border px-2 text-body-small focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default',
              mode === option.id
                ? 'border-default bg-button-invisible-active text-default'
                : 'border-transparent text-muted hover:bg-control-transparent-hover hover:text-default',
            ].join(' ')}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="ml-auto flex min-w-0 items-center justify-end gap-0.5">
        {editable ? (
          <div
            className="-m-0.5 flex min-w-0 items-center overflow-hidden p-0.5"
            role="group"
            aria-label="Formatting"
          >
            {TOOLBAR_ACTIONS.map((action) => (
              <Fragment key={action.id}>
                {action.startsGroup ? (
                  <div aria-hidden="true" className="mx-1 h-4 border-l border-muted" />
                ) : null}
                <button
                  type="button"
                  title={action.label}
                  aria-label={action.label}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => applyAction(action)}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-body-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                >
                  {action.glyph}
                </button>
              </Fragment>
            ))}
          </div>
        ) : null}
        {statusText ? (
          <span
            role={status === 'error' ? 'alert' : 'status'}
            data-testid="markdown-file-status"
            className={`max-w-[240px] shrink-0 truncate px-1 text-caption ${status === 'error' ? 'text-attention' : 'text-muted'}`}
            title={statusText}
          >
            {statusText}
          </span>
        ) : null}
        {canSave ? (
          <ViewerButton onClick={() => void handleSave()} disabled={savingState}>
            {savingState ? 'Saving…' : 'Save'}
          </ViewerButton>
        ) : null}
      </div>
    </div>
  );

  let body: ReactNode;
  if (loading) {
    body = (
      <div
        className="flex min-h-0 flex-1 items-center justify-center px-4 text-body-ui text-muted"
        data-testid="markdown-file-loading"
      >
        Loading file…
      </div>
    );
  } else if (loadError) {
    body = (
      <div
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 text-center"
        data-testid="markdown-file-error"
      >
        <p className="text-body-ui text-default">{loadError}</p>
        <ViewerButton onClick={reload}>Retry</ViewerButton>
      </div>
    );
  } else if (binary) {
    body = (
      <div
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-4 text-center"
        data-testid="markdown-file-binary"
      >
        <p className="text-body-ui text-default">This file is binary and cannot be edited as Markdown.</p>
        {file && file.size > 0 ? <p className="text-caption text-muted">{formatFileSize(file.size)}</p> : null}
      </div>
    );
  } else if (mode === 'raw') {
    body = (
      <>
        {truncated ? (
          <div
            className="border-b border-muted bg-muted px-4 py-2 text-body-ui text-default"
            data-testid="markdown-file-truncated"
          >
            This file is too large to edit safely. Showing a truncated preview
            {file && file.size > 0 ? ` (${formatFileSize(file.size)} total)` : ''}.
          </div>
        ) : null}
        <div className="flex h-full min-h-0 flex-col bg-default">
          {toolbar}
          <div className="flex min-h-0 min-w-0 flex-1">
            <div className="relative flex h-full min-h-0 min-w-0 flex-col bg-default" data-canvas-markdown-editor="">
              <div className="relative min-h-0 flex-1 overflow-hidden bg-default">
                <textarea
                  ref={textareaRef}
                  className="markdown-source-input"
                  value={draft}
                  onChange={(event) => updateDraft(event.target.value)}
                  readOnly={!editable}
                  spellCheck={false}
                  placeholder="Write notes"
                  aria-label="Canvas Markdown editor"
                  wrap="on"
                />
              </div>
            </div>
          </div>
        </div>
      </>
    );
  } else {
    body = (
      <>
        {truncated ? (
          <div
            className="border-b border-muted bg-muted px-4 py-2 text-body-ui text-default"
            data-testid="markdown-file-truncated"
          >
            This file is too large to edit safely. Showing a truncated preview
            {file && file.size > 0 ? ` (${formatFileSize(file.size)} total)` : ''}.
          </div>
        ) : null}
        <div className="flex h-full min-h-0 flex-col bg-default">
          {toolbar}
          <div className="flex min-h-0 flex-1">
            <div
              className="relative min-h-0 flex-1 overflow-auto overscroll-contain py-3 [contain:content] [overflow-anchor:none]"
              data-canvas-markdown-preview-scroller=""
            >
              <div
                className="_sectionRhythm_1on8c_35 _centeredContent_1on8c_7 prose prose-sm max-w-none py-3 text-body-medium text-default"
                data-selectable="true"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <div
      className={`flex h-full min-h-0 flex-col overflow-hidden bg-default ${readOnly ? '' : '_writingSpace_1on8c_19'}`}
      data-testid="canvas-markdown-editor-scroll-area"
      onKeyDown={handleKeyDown}
    >
      {body}
    </div>
  );
}
