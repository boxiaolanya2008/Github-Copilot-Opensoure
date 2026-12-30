import { useEffect, useMemo, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { formatLanguage } from '../markdown/CodeBlock';
import { tokenClassName, tokenColorVar, tokenizeCode, type SyntaxToken } from './toolHighlight';
import { useClipboard } from './useClipboard';

export interface DiffLine {
  type: 'add' | 'del' | 'context' | 'hunk';
  text: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface ToolCodeViewProps {
  code?: string;
  language?: string;
  showLineNumbers?: boolean;
  startLine?: number;
  diffLines?: DiffLine[];
  className?: string;
  maxHeightClassName?: string;
  streaming?: boolean;
  onCopy?: () => void;
}

const CODE_FONT_SIZE = 12;
const CODE_ROW_HEIGHT = 18;

const CODE_FONT_STYLE: CSSProperties = {
  fontFamily: 'var(--code-font-family, var(--font-mono))',
  fontSize: CODE_FONT_SIZE,
  lineHeight: `${CODE_ROW_HEIGHT}px`,
};

const DIFF_GUTTER_STYLE = {
  '--diff-gutter-old': '36px',
  '--diff-gutter-new': '36px',
  '--diff-gutter-sign': '20px',
} as CSSProperties;

const SCROLL_CLASS =
  'overflow-auto [scrollbar-width:thin] [scrollbar-color:var(--app-scrollbar-thumb-color)_transparent] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-[var(--app-scrollbar-thumb-color)] [&::-webkit-scrollbar-thumb]:bg-clip-content [&::-webkit-scrollbar-thumb:hover]:border-0 [&::-webkit-scrollbar-thumb:hover]:bg-[var(--app-scrollbar-thumb-hover-color)] [&::-webkit-scrollbar-thumb:hover]:bg-clip-border';

const COPY_BUTTON_CLASS =
  'inline-flex cursor-pointer items-center gap-1 rounded-small px-1.5 py-0.5 text-body-small leading-body-small text-muted hover:bg-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

const CODE_LINE_NUMBER_STYLE: CSSProperties = {
  width: 36,
  flexShrink: 0,
  position: 'sticky',
  left: 0,
  zIndex: 1,
};

const CODE_LINE_TEXT_STYLE: CSSProperties = {
  flex: '1 1 auto',
  minWidth: 0,
  paddingLeft: 8,
  paddingRight: 12,
  whiteSpace: 'pre',
};

const DIFF_LINE_TEXT_STYLE: CSSProperties = {
  color: 'var(--text-color-default)',
  cursor: 'text',
};

function CopyIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3.5 10.5V4a1.5 1.5 0 0 1 1.5-1.5h5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AnimatedRow({
  animate,
  className,
  style,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { animate: boolean }) {
  const [entered, setEntered] = useState(!animate);

  useEffect(() => {
    if (!animate || entered) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setEntered(true);
      return;
    }
    let outer = 0;
    let inner = 0;
    outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [animate, entered]);

  const animationStyle: CSSProperties = animate
    ? {
        opacity: entered ? 1 : 0,
        transform: entered ? 'none' : 'translateY(2px)',
        transition: 'opacity 150ms ease-out, transform 150ms ease-out',
      }
    : {};

  return (
    <div className={className} style={{ ...style, ...animationStyle }} {...rest}>
      {children}
    </div>
  );
}

function renderTokens(tokens: SyntaxToken[]): ReactNode {
  return tokens.map((token, index) => {
    if (token.type === 'plain') return token.text;
    const colorVar = tokenColorVar(token.type);
    return (
      <span
        key={index}
        className={tokenClassName(token.type)}
        style={colorVar ? { color: `var(${colorVar}, var(--text-color-default))` } : undefined}
      >
        {token.text}
      </span>
    );
  });
}

function splitTokenLines(code: string, language: string): SyntaxToken[][] {
  const normalized = code.replace(/\r\n?/g, '\n');
  const lines: SyntaxToken[][] = [[]];
  for (const token of tokenizeCode(normalized, language)) {
    const parts = token.text.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ type: token.type, text: part });
    });
  }
  if (normalized.endsWith('\n') && lines.length > 1) lines.pop();
  return lines;
}

function diffLinePrefix(type: DiffLine['type']): string {
  if (type === 'add') return '+';
  if (type === 'del') return '-';
  if (type === 'context') return ' ';
  return '';
}

function diffCopyText(diffLines: DiffLine[]): string {
  return diffLines
    .map((line) => {
      if (line.type === 'hunk') return line.text;
      const sign = diffLinePrefix(line.type);
      return `${sign === ' ' ? '' : sign}${line.text}`;
    })
    .join('\n');
}

function diffSignClass(type: DiffLine['type']): string {
  if (type === 'add') return 'text-diffBlob-addSign';
  if (type === 'del') return 'text-diffBlob-delSign';
  return 'text-muted';
}

function diffRowClass(type: DiffLine['type']): string {
  switch (type) {
    case 'add':
      return 'diff-row diff-row-code diff-row-add';
    case 'del':
      return 'diff-row diff-row-code diff-row-del';
    case 'hunk':
      return 'diff-row diff-row-hunk';
    default:
      return 'diff-row diff-row-code diff-row-ctx';
  }
}

export function ToolCodeView({
  code = '',
  language,
  showLineNumbers = false,
  startLine = 1,
  diffLines,
  className,
  maxHeightClassName = 'max-h-72',
  streaming = false,
  onCopy,
}: ToolCodeViewProps): JSX.Element {
  const { copy, copied } = useClipboard();
  const isDiff = Array.isArray(diffLines);
  const effectiveLanguage = (language ?? '').trim() || 'plaintext';
  const label = isDiff ? 'Diff' : formatLanguage(language);
  const lineGroups = useMemo(
    () => (isDiff ? [] : splitTokenLines(code, effectiveLanguage)),
    [isDiff, code, effectiveLanguage],
  );
  const copyText = useMemo(() => (isDiff ? diffCopyText(diffLines ?? []) : code), [isDiff, diffLines, code]);

  const handleCopy = async () => {
    const ok = await copy(copyText);
    if (ok) onCopy?.();
  };

  const copyLabel = copied ? 'Copied' : 'Copy';
  const ariaLabel = copied ? 'Copied' : 'Copy code';

  return (
    <div
      className={`group relative overflow-hidden rounded-medium border border-muted bg-default ${className ?? ''}`.trim()}
      data-testid="tool-code-view"
      data-mode={isDiff ? 'diff' : 'code'}
      data-streaming={streaming ? 'true' : undefined}
    >
      <div
        className="flex items-center justify-between gap-2 border-b border-muted bg-default px-2 py-1"
        data-testid="tool-code-view-toolbar"
      >
        <span
          className="min-w-0 truncate text-body-small leading-body-small text-muted select-none"
          data-testid="tool-code-view-language"
        >
          {label}
        </span>
        <button
          type="button"
          aria-label={ariaLabel}
          title={ariaLabel}
          data-testid="tool-code-view-copy"
          data-copied={copied ? 'true' : undefined}
          onClick={() => {
            void handleCopy();
          }}
          className={COPY_BUTTON_CLASS}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
          <span>{copyLabel}</span>
        </button>
      </div>
      <div
        tabIndex={0}
        data-testid="tool-code-view-scroll"
        data-selectable="true"
        className={`${SCROLL_CLASS} focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default ${maxHeightClassName}`.trim()}
      >
        {isDiff ? (
          <div className="font-mono" style={{ minWidth: 'max-content', ...DIFF_GUTTER_STYLE, ...CODE_FONT_STYLE }}>
            {(diffLines ?? []).map((line, index) => {
              if (line.type === 'hunk') {
                return (
                  <AnimatedRow
                    key={index}
                    animate={streaming}
                    className={diffRowClass('hunk')}
                    style={{ lineHeight: `${CODE_ROW_HEIGHT}px` }}
                    data-diff-line-type="hunk"
                    data-code-line=""
                  >
                    <div className="diff-cell diff-cell-hunk">{line.text || ' '}</div>
                  </AnimatedRow>
                );
              }
              return (
                <AnimatedRow
                  key={index}
                  animate={streaming}
                  className={diffRowClass(line.type)}
                  style={{ lineHeight: `${CODE_ROW_HEIGHT}px` }}
                  data-diff-line-type={line.type}
                  data-code-line=""
                >
                  <div className="diff-cell diff-cell-old" aria-hidden="true">
                    {line.oldLineNumber ?? ''}
                  </div>
                  <div className="diff-cell diff-cell-new" aria-hidden="true">
                    {line.newLineNumber ?? ''}
                  </div>
                  <div className={`diff-cell diff-cell-sign ${diffSignClass(line.type)}`} aria-hidden="true">
                    {diffLinePrefix(line.type)}
                  </div>
                  <div className="diff-cell diff-cell-text" style={DIFF_LINE_TEXT_STYLE} data-selectable="true">
                    {line.text || ' '}
                  </div>
                </AnimatedRow>
              );
            })}
          </div>
        ) : (
          <div
            className={`font-mono language-${effectiveLanguage}`}
            style={{ minWidth: 'max-content', ...CODE_FONT_STYLE }}
          >
            {lineGroups.map((tokens, index) => (
              <AnimatedRow
                key={index}
                animate={streaming}
                className="flex"
                style={{ minHeight: CODE_ROW_HEIGHT }}
                data-code-line=""
                data-line-number={showLineNumbers ? startLine + index : undefined}
              >
                {showLineNumbers ? (
                  <span className="diff-cell diff-cell-old" style={CODE_LINE_NUMBER_STYLE} aria-hidden="true">
                    {startLine + index}
                  </span>
                ) : null}
                <span style={CODE_LINE_TEXT_STYLE}>{renderTokens(tokens)}</span>
              </AnimatedRow>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ToolCodeView;
