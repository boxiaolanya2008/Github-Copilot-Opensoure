import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, UIEvent as ReactUIEvent } from 'react';
import { detectFileLanguage, formatFileSize, type FileLanguageId } from '@shared/domain/files';
import { tokenizeLines } from './highlight';
import { FileViewBanner } from './FileViewBanner';
import { ViewerButton } from './buttons';
import { errorMessage } from './workspaceFiles';
import { useWorkspaceFile } from './useWorkspaceFile';

export interface CodeFileViewerProps {
  path: string;
  content?: string;
  language?: FileLanguageId;
  dirty?: boolean;
  onChange?: (content: string) => void;
  readOnly?: boolean;
  workspaceId?: string | null;
  onSave?: (content: string) => void | Promise<void>;
  onSaved?: (content: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function CodeFileViewer({
  path,
  content,
  language,
  dirty = false,
  onChange,
  readOnly = false,
  workspaceId,
  onSave,
  onSaved,
  onDirtyChange,
}: CodeFileViewerProps) {
  const remote = Boolean(workspaceId) && content === undefined;
  const { file, loading, loadError, reload, saving, saveStatus, saveError, save, resetSaveStatus } = useWorkspaceFile({
    workspaceId,
    path,
    enabled: remote,
  });

  const [localSaving, setLocalSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const localTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const binary = remote && file?.binary === true;
  const truncated = remote && file?.truncated === true;
  const baseContent = remote ? (file && !file.binary ? file.content : '') : content ?? '';
  const resolvedLanguage = useMemo<FileLanguageId>(
    () => language ?? (remote ? file?.language : undefined) ?? detectFileLanguage(path),
    [language, remote, file?.language, path],
  );
  const editable = Boolean(onChange || workspaceId) && !readOnly && !binary && !truncated;

  const [draft, setDraft] = useState(baseContent);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(baseContent);
  }, [baseContent, path]);

  useEffect(
    () => () => {
      if (localTimer.current) clearTimeout(localTimer.current);
    },
    [],
  );

  const dirtyState = dirty || (editable && draft !== baseContent);
  const applying = onSave ? localSaving : saving;
  const statusError = onSave ? localError : saveError;
  const errorMessageText = onSave ? localError : saveStatus === 'error' ? saveError : null;
  const notice = binary ? 'Binary file' : truncated ? 'Large file — read-only' : null;
  const value = editable ? draft : baseContent;
  const lines = useMemo(() => tokenizeLines(value, resolvedLanguage), [value, resolvedLanguage]);
  const lineCount = Math.max(1, lines.length);

  useEffect(() => {
    onDirtyChange?.(dirtyState);
  }, [dirtyState, onDirtyChange]);

  const clearFeedback = () => {
    if (localTimer.current) {
      clearTimeout(localTimer.current);
      localTimer.current = null;
    }
    setLocalError(null);
    if (!onSave) resetSaveStatus();
  };

  const handleDraftChange = (next: string) => {
    setDraft(next);
    if (errorMessageText !== null) clearFeedback();
    onChange?.(next);
  };

  const applyChanges = async () => {
    if (!editable) return;
    if (onSave) {
      if (localTimer.current) {
        clearTimeout(localTimer.current);
        localTimer.current = null;
      }
      setLocalSaving(true);
      setLocalError(null);
      try {
        await onSave(draft);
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
      return;
    }
    onChange?.(draft);
  };

  const discardChanges = () => {
    if (!editable) return;
    setDraft(baseContent);
    clearFeedback();
    if (!remote) onChange?.(baseContent);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (editable && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void applyChanges();
    }
  };

  const handleEditorScroll = (event: ReactUIEvent<HTMLTextAreaElement>) => {
    if (gutterRef.current) {
      gutterRef.current.style.transform = `translateY(${-event.currentTarget.scrollTop}px)`;
    }
  };

  const lineNumbers = (
    <div ref={gutterRef} className="cm-lineNumbers">
      {Array.from({ length: lineCount }, (_, lineIndex) => (
        <div className="cm-gutterElement" key={lineIndex}>
          {lineIndex + 1}
        </div>
      ))}
    </div>
  );

  const hasContent = content !== undefined || file !== null;
  const showError = Boolean(statusError) && !loadError;

  let body: ReactNode;
  if (remote && loading) {
    body = (
      <div
        className="flex h-full items-center justify-center px-4 text-body-ui text-muted"
        data-testid="code-file-viewer-loading"
      >
        Loading file…
      </div>
    );
  } else if (remote && loadError) {
    body = (
      <div
        className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center"
        data-testid="code-file-viewer-error"
      >
        <p className="text-body-ui text-default">{loadError}</p>
        <ViewerButton onClick={reload}>Retry</ViewerButton>
      </div>
    );
  } else if (binary) {
    body = (
      <div
        className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center"
        data-testid="code-file-viewer-binary"
      >
        <p className="text-body-ui text-default">This file is binary and cannot be shown in the text editor.</p>
        {file && file.size > 0 ? (
          <p className="text-caption text-muted">{formatFileSize(file.size)}</p>
        ) : null}
      </div>
    );
  } else if (!hasContent) {
    body = (
      <div
        className="flex h-full items-center justify-center px-4 text-body-ui text-muted"
        data-testid="code-file-viewer-empty"
      >
        Select a workspace to open a file.
      </div>
    );
  } else if (editable) {
    body = (
      <div className="cm-editor cm-editable">
        <div className="cm-scroller">
          <div className="cm-gutters" aria-hidden="true">
            {lineNumbers}
          </div>
          <textarea
            className="cm-content cm-code-textarea"
            value={draft}
            onChange={(event) => handleDraftChange(event.target.value)}
            onScroll={handleEditorScroll}
            spellCheck={false}
            wrap="off"
            aria-label={`Edit file, ${path}`}
            data-file-keyboard-surface=""
            data-selectable="true"
          />
        </div>
      </div>
    );
  } else {
    body = (
      <div className="cm-editor">
        <div className="cm-scroller">
          <div className="cm-gutters" aria-hidden="true">
            {lineNumbers}
          </div>
          <div
            className="cm-content"
            role="textbox"
            tabIndex={0}
            aria-readonly="true"
            aria-multiline="true"
            aria-label={`Edit file, ${path}`}
            data-file-keyboard-surface=""
            data-selectable="true"
            spellCheck={false}
          >
            {lines.map((lineTokens, lineIndex) => (
              <div className="cm-line" key={lineIndex}>
                {lineTokens.length === 0
                  ? '\u200b'
                  : lineTokens.map((token, tokenIndex) => (
                      <span key={tokenIndex} className={`tok-${token.type}`}>
                        {token.value}
                      </span>
                    ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex h-full min-h-0 flex-col bg-default"
      data-testid="code-file-viewer"
      data-language={resolvedLanguage}
      onKeyDown={handleKeyDown}
    >
      {showError ? <FileViewBanner tone="warning" message={statusError ?? ''} /> : null}
      {notice && !binary ? <FileViewBanner tone="info" message={notice} /> : null}
      <div className="min-h-0 flex-1" data-testid="code-file-editor">
        {body}
      </div>
      {editable && dirtyState ? (
        <div
          className="absolute right-3 bottom-3 z-raised flex items-center gap-1 rounded-medium border border-default surface-overlay p-1 shadow-floating-small"
          data-testid="code-file-editor-actions"
        >
          <ViewerButton
            aria-label={`Discard changes, ${path}`}
            size="small"
            variant="default"
            disabled={applying}
            onClick={discardChanges}
          >
            Discard changes
          </ViewerButton>
          <ViewerButton
            aria-label={`${applying ? 'Applying...' : 'Apply changes'}, ${path}`}
            size="small"
            variant="primary"
            disabled={applying}
            onClick={() => void applyChanges()}
          >
            {applying ? 'Applying...' : 'Apply changes'}
          </ViewerButton>
        </div>
      ) : null}
    </div>
  );
}
