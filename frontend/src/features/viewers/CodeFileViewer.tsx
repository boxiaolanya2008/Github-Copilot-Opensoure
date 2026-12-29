import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, UIEvent as ReactUIEvent } from 'react';
import { detectFileLanguage, formatFileSize, type FileLanguageId } from '@shared/domain/files';
import { tokenizeLines } from './highlight';
import { FileViewBanner } from './FileViewBanner';
import { ViewerButton } from './buttons';
import { CopyIcon } from './icons';
import { errorMessage } from './workspaceFiles';
import { useWorkspaceFile, type FileSaveStatus } from './useWorkspaceFile';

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

function writeClipboardText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(area);
      if (copied) resolve();
      else reject(new Error('Copy failed'));
    } catch (error) {
      reject(error);
    }
  });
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
  const [localSaved, setLocalSaved] = useState(false);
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
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(baseContent);
  }, [baseContent, path]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
      if (localTimer.current) clearTimeout(localTimer.current);
    },
    [],
  );

  const hasLocalChanges = editable && draft !== baseContent;
  const showDirtyBanner = dirty || hasLocalChanges;
  const savingState = onSave ? localSaving : saving;
  const status: FileSaveStatus = onSave
    ? localSaving
      ? 'saving'
      : localError
        ? 'error'
        : localSaved
          ? 'saved'
          : 'idle'
    : saveStatus;
  const statusError = onSave ? localError : saveError;
  const notice = binary ? 'Binary file' : truncated ? 'Large file — read-only' : null;
  const value = editable ? draft : baseContent;
  const lines = useMemo(() => tokenizeLines(value, resolvedLanguage), [value, resolvedLanguage]);
  const lineCount = Math.max(1, lines.length);

  useEffect(() => {
    onDirtyChange?.(showDirtyBanner);
  }, [showDirtyBanner, onDirtyChange]);

  const clearFeedback = () => {
    if (localTimer.current) {
      clearTimeout(localTimer.current);
      localTimer.current = null;
    }
    setLocalError(null);
    setLocalSaved(false);
    if (!onSave) resetSaveStatus();
  };

  const handleDraftChange = (next: string) => {
    setDraft(next);
    if (localError !== null || localSaved || saveStatus === 'error' || saveStatus === 'saved') clearFeedback();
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
      setLocalSaved(false);
      try {
        await onSave(draft);
        onChange?.(draft);
        setLocalSaving(false);
        setLocalSaved(true);
        localTimer.current = setTimeout(() => {
          localTimer.current = null;
          setLocalSaved(false);
        }, 2500);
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

  const handleCopyPath = async () => {
    try {
      await writeClipboardText(path);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => {
        copyTimer.current = null;
        setCopied(false);
      }, 1500);
    } catch {
      setCopied(false);
    }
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

  const showBanner = showDirtyBanner || status !== 'idle' || Boolean(notice) || binary || truncated;
  const hasContent = content !== undefined || file !== null;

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
  } else {
    body = (
      <>
        {truncated ? (
          <div
            className="border-b border-muted bg-muted px-4 py-1.5 text-caption text-muted"
            data-testid="code-file-viewer-truncated"
          >
            This file is too large to edit safely. Showing a truncated preview
            {file && file.size > 0 ? ` (${formatFileSize(file.size)} total)` : ''}.
          </div>
        ) : null}
        <div className="min-h-0 flex-1" data-testid="code-file-editor">
          {editable ? (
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
          ) : (
            <div className="cm-editor">
              <div className="cm-scroller">
                <div className="cm-gutters" aria-hidden="true">
                  {lineNumbers}
                </div>
                <div
                  className="cm-content"
                  role="textbox"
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
          )}
        </div>
      </>
    );
  }

  return (
    <div
      className="relative flex h-full min-h-0 flex-col bg-default"
      data-testid="code-file-viewer"
      data-language={resolvedLanguage}
      onKeyDown={handleKeyDown}
    >
      {showBanner ? (
        <FileViewBanner
          path={path}
          dirty={showDirtyBanner}
          readOnly={readOnly || binary || truncated}
          saving={savingState}
          saved={status === 'saved' && !showDirtyBanner}
          error={status === 'error' ? statusError ?? 'Save failed.' : null}
          notice={notice}
          onSave={editable ? () => void applyChanges() : undefined}
        />
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col">{body}</div>
      <div
        className="absolute right-3 bottom-3 z-raised flex items-center gap-1 rounded-medium border border-default surface-overlay p-1 shadow-floating-small"
        data-testid="code-file-editor-actions"
      >
        <ViewerButton aria-label="Copy path" title={path} onClick={() => void handleCopyPath()}>
          <CopyIcon size={12} />
          {copied ? 'Copied' : 'Copy path'}
        </ViewerButton>
        {editable ? (
          <>
            <ViewerButton
              aria-label={`Discard changes, ${path}`}
              disabled={!hasLocalChanges || savingState}
              onClick={discardChanges}
            >
              Discard changes
            </ViewerButton>
            <ViewerButton
              variant="primary"
              aria-label={`${remote ? 'Save changes' : 'Apply changes'}, ${path}`}
              disabled={!hasLocalChanges || savingState}
              onClick={() => void applyChanges()}
            >
              {savingState ? 'Saving…' : remote ? 'Save changes' : 'Apply changes'}
            </ViewerButton>
          </>
        ) : null}
      </div>
    </div>
  );
}
