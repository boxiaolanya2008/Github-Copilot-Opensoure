import { useEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { detectFileLanguage } from '@shared/domain/files';
import { cx } from '@/lib/utils';
import { tokenizeCode } from './syntax';
import { FileLabel } from './FileLabel';
import { CheckIcon, CopyIcon } from './viewerIcons';

export interface CodeFileViewerProps {
  path: string;
  content: string;
  language?: string;
  dirty?: boolean;
  onChange?: (next: string) => void;
  readOnly?: boolean;
  className?: string;
}

type CopyState = 'idle' | 'copied' | 'failed';

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return;
  }
  const helper = document.createElement('textarea');
  helper.value = text;
  helper.setAttribute('readonly', '');
  helper.style.position = 'fixed';
  helper.style.opacity = '0';
  document.body.appendChild(helper);
  helper.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(helper);
  if (!copied) throw new Error('Clipboard copy was rejected');
}

export function CodeFileViewer({
  path,
  content,
  language,
  dirty = false,
  onChange,
  readOnly = false,
  className,
}: CodeFileViewerProps) {
  const resolvedLanguage = language ?? detectFileLanguage(path);
  const editable = Boolean(onChange) && !readOnly;
  const tokenLines = useMemo(() => tokenizeCode(content, resolvedLanguage), [content, resolvedLanguage]);
  const lineCount = Math.max(tokenLines.length, 1);
  const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1), [lineCount]);

  const [copyState, setCopyState] = useState<CopyState>('idle');
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const handleCopyPath = async (): Promise<void> => {
    try {
      await writeClipboard(path);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyState('idle'), 1600);
  };

  const syncOverlayScroll = (event: UIEvent<HTMLTextAreaElement>): void => {
    const { scrollTop, scrollLeft } = event.currentTarget;
    if (highlightRef.current) highlightRef.current.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
    if (gutterRef.current) gutterRef.current.style.transform = `translateY(${-scrollTop}px)`;
  };

  const gutter = lineNumbers.map((lineNumber) => (
    <div className="fv-code-viewer__line-number" key={lineNumber}>
      {lineNumber}
    </div>
  ));

  const highlightedLines = tokenLines.map((tokens, lineIndex) => (
    <div className="fv-code-viewer__line" key={lineIndex}>
      {tokens.length > 0
        ? tokens.map((token, tokenIndex) => (
            <span className={`fv-token fv-token--${token.kind}`} key={tokenIndex}>
              {token.text}
            </span>
          ))
        : '\u200b'}
    </div>
  ));

  const copyLabel = copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy path';

  return (
    <div className={cx('fv-code-viewer', editable && 'is-editable', className)}>
      <header className="fv-code-viewer__header">
        <div className="fv-code-viewer__identity">
          <FileLabel path={path} className="fv-code-viewer__file-label" />
          {dirty && <span className="fv-badge fv-badge--dirty">Modified</span>}
          {readOnly && <span className="fv-badge fv-badge--readonly">Read only</span>}
          <span className="fv-badge fv-badge--language">{resolvedLanguage}</span>
        </div>
        <button
          type="button"
          className={cx('fv-btn', copyState === 'copied' && 'is-confirmed')}
          onClick={() => void handleCopyPath()}
          aria-label={`Copy path ${path}`}
        >
          {copyState === 'copied' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
          <span>{copyLabel}</span>
        </button>
      </header>

      <div className="fv-code-viewer__body">
        {editable ? (
          <div className="fv-code-viewer__viewport">
            <div className="fv-code-viewer__layer" aria-hidden="true">
              <div className="fv-code-viewer__gutter" ref={gutterRef}>
                {gutter}
              </div>
              <pre className="fv-code-viewer__highlight" ref={highlightRef}>
                {highlightedLines}
              </pre>
            </div>
            <textarea
              className="fv-code-viewer__input"
              value={content}
              onChange={(event) => onChange?.(event.target.value)}
              onScroll={syncOverlayScroll}
              spellCheck={false}
              wrap="off"
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={`Edit ${path}`}
              data-testid="code-file-editor"
            />
          </div>
        ) : (
          <div className="fv-code-viewer__scroll" data-testid="code-file-editor">
            <div className="fv-code-viewer__canvas">
              <div className="fv-code-viewer__gutter" aria-hidden="true">
                {gutter}
              </div>
              <pre className="fv-code-viewer__highlight" aria-label={`${path} source code`}>
                {highlightedLines}
              </pre>
            </div>
          </div>
        )}
      </div>

      <footer className="fv-code-viewer__footer">
        <span>{lineCount === 1 ? '1 line' : `${lineCount} lines`}</span>
        <span className="fv-code-viewer__footer-dot" aria-hidden="true">
          ·
        </span>
        <span>{resolvedLanguage}</span>
      </footer>
    </div>
  );
}
