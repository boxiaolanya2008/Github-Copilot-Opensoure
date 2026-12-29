import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, UIEvent as ReactUIEvent } from 'react';
import { detectFileLanguage, type FileLanguageId } from '@shared/domain/files';
import { tokenizeLines } from './highlight';
import { FileViewBanner } from './FileViewBanner';
import { ViewerButton } from './buttons';
import { CopyIcon } from './icons';

export interface CodeFileViewerProps {
  path: string;
  content: string;
  language?: FileLanguageId;
  dirty?: boolean;
  onChange?: (content: string) => void;
  readOnly?: boolean;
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
}: CodeFileViewerProps) {
  const resolvedLanguage = useMemo<FileLanguageId>(
    () => language ?? detectFileLanguage(path),
    [language, path],
  );
  const editable = Boolean(onChange) && !readOnly;
  const [draft, setDraft] = useState(content);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(content);
  }, [content, path]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const value = editable ? draft : content;
  const lines = useMemo(() => tokenizeLines(value, resolvedLanguage), [value, resolvedLanguage]);
  const lineCount = Math.max(1, lines.length);
  const hasLocalChanges = editable && draft !== content;
  const showDirtyBanner = dirty || hasLocalChanges;

  const applyChanges = () => {
    if (!editable) return;
    onChange?.(draft);
  };

  const discardChanges = () => {
    if (!editable) return;
    setDraft(content);
    onChange?.(content);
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
      applyChanges();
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

  return (
    <div
      className="relative flex h-full min-h-0 flex-col bg-default"
      data-testid="code-file-viewer"
      data-language={resolvedLanguage}
      onKeyDown={handleKeyDown}
    >
      {showDirtyBanner ? (
        <FileViewBanner
          path={path}
          dirty={dirty || hasLocalChanges}
          readOnly={readOnly}
          onSave={editable ? applyChanges : undefined}
        />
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
                onChange={(event) => {
                  const next = event.target.value;
                  setDraft(next);
                  onChange?.(next);
                }}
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
              disabled={!hasLocalChanges}
              onClick={discardChanges}
            >
              Discard changes
            </ViewerButton>
            <ViewerButton
              variant="primary"
              aria-label={`Apply changes, ${path}`}
              disabled={!hasLocalChanges}
              onClick={applyChanges}
            >
              Apply changes
            </ViewerButton>
          </>
        ) : null}
      </div>
    </div>
  );
}
