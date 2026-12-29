import { useState, type ReactNode } from 'react';
import { writeClipboard } from './CodeBlock';

export type MarkdownEditorMode = 'live' | 'raw';

function RichTextIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 4h10M8 4v8M5.5 12h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function RawIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9 3.5 7 12.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3.5 10.5V4a1.5 1.5 0 0 1 1.5-1.5h5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export interface MarkdownToolbarProps {
  mode?: MarkdownEditorMode;
  onModeChange?: (mode: MarkdownEditorMode) => void;
  copyValue?: string;
  disabled?: boolean;
  formattingDisabled?: boolean;
  formattingSlot?: ReactNode;
  showFormattingControls?: boolean;
  showModeToggle?: boolean;
  showActions?: boolean;
  showContentActions?: boolean;
  trailingActions?: ReactNode;
  showTrailingActionsDivider?: boolean;
  surface?: 'default' | 'muted';
  collapseFormattingToOverflow?: boolean;
  className?: string;
  onCopyError?: (message: { title: string; description: string }) => void;
}

export function MarkdownToolbar({
  mode = 'live',
  onModeChange,
  copyValue = '',
  disabled = false,
  formattingDisabled,
  formattingSlot,
  showFormattingControls = true,
  showModeToggle = true,
  showActions = true,
  showContentActions = true,
  trailingActions,
  showTrailingActionsDivider = true,
  surface = 'muted',
  collapseFormattingToOverflow = false,
  className,
  onCopyError,
}: MarkdownToolbarProps) {
  const [copied, setCopied] = useState(false);
  const formattingOff = formattingDisabled ?? disabled;

  if (!showActions) return null;

  const handleCopy = async () => {
    const ok = await writeClipboard(copyValue);
    if (!ok) {
      onCopyError?.({ title: "Couldn't copy", description: 'Try selecting it and copying manually.' });
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const rootClass = [
    'flex min-h-[37px] w-full items-center gap-1 border-b border-default py-1 pr-2 pl-1',
    surface === 'default' ? 'bg-default' : 'bg-muted',
    collapseFormattingToOverflow ? 'overflow-hidden' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const divider = <div aria-hidden="true" className="mx-1 h-4 border-l border-muted" />;

  return (
    <div className={rootClass} data-markdown-toolbar="true">
      {showModeToggle ? (
        <div
          role="group"
          aria-label="Editor mode"
          className="inline-flex items-center gap-0.5 rounded-medium border border-muted bg-default p-0.5"
        >
          <button
            type="button"
            aria-label="Rich text editing"
            title="Rich text editing"
            aria-pressed={mode === 'live'}
            disabled={disabled}
            onClick={() => onModeChange?.('live')}
            className={`inline-flex size-6 items-center justify-center rounded-small ${mode === 'live' ? 'bg-button-invisible-active text-button-invisible-active' : 'text-muted hover:bg-button-invisible-hover hover:text-default'}`}
          >
            <RichTextIcon />
          </button>
          <button
            type="button"
            aria-label="Raw"
            title="Raw"
            aria-pressed={mode === 'raw'}
            disabled={disabled}
            onClick={() => onModeChange?.('raw')}
            className={`inline-flex size-6 items-center justify-center rounded-small ${mode === 'raw' ? 'bg-button-invisible-active text-button-invisible-active' : 'text-muted hover:bg-button-invisible-hover hover:text-default'}`}
          >
            <RawIcon />
          </button>
        </div>
      ) : null}

      <div className={`ml-auto flex min-w-0 items-center justify-end gap-0.5${collapseFormattingToOverflow ? ' flex-1' : ''}`}>
        {showFormattingControls ? (
          <>
            <div className="-m-0.5 min-w-0 overflow-hidden p-0.5 [&_[aria-pressed='true']]:bg-button-invisible-active [&_[aria-pressed='true']]:text-button-invisible-active">
              {formattingSlot ?? (
                <span className="text-caption text-muted" aria-hidden="true" />
              )}
            </div>
            {showTrailingActionsDivider && trailingActions ? divider : null}
          </>
        ) : null}

        {formattingDisabled !== undefined || showContentActions ? (
          <>
            {!collapseFormattingToOverflow ? (
              <button
                type="button"
                aria-label="Copy markdown contents"
                title={copied ? 'Copied' : 'Copy contents'}
                disabled={disabled || copyValue.length === 0}
                onClick={handleCopy}
                className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-50"
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
              </button>
            ) : null}
          </>
        ) : null}

        {trailingActions ? (
          <>
            {showTrailingActionsDivider ? divider : null}
            {trailingActions}
          </>
        ) : null}
      </div>
    </div>
  );
}
