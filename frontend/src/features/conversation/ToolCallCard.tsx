import { useState } from 'react';
import { cx } from '@/lib/utils';
import { MarkdownContent } from './markdown';

export interface ToolCallCardProps {
  name: string;
  arguments?: unknown;
  result?: string;
  status?: string;
  defaultOpen?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  streaming: 'Running',
  running: 'Running',
  complete: 'Completed',
  completed: 'Completed',
  success: 'Completed',
  failed: 'Failed',
  error: 'Failed',
};

function formatToolArguments(input: unknown): string {
  if (input === undefined || input === null) return '';
  if (typeof input === 'string') return input;
  try {
    return JSON.stringify(input, null, 2);
  } catch {
    return String(input);
  }
}

function normalizeStatus(status: string | undefined): string {
  if (!status) return '';
  return STATUS_LABELS[status.toLowerCase()] ?? status;
}

export function ToolCallCard({ name, arguments: toolArguments, result, status, defaultOpen }: ToolCallCardProps) {
  const failed = status === 'failed' || status === 'error';
  const [open, setOpen] = useState(defaultOpen ?? failed);
  const formattedArguments = formatToolArguments(toolArguments);
  const hasDetails = formattedArguments.length > 0 || (result?.length ?? 0) > 0;

  return (
    <div className={cx('conv-tool', status && `conv-tool--${status}`, open && 'is-open')}>
      <button
        type="button"
        className="conv-tool-header"
        aria-expanded={open}
        disabled={!hasDetails}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="conv-tool-chevron" aria-hidden="true">
          <svg viewBox="0 0 12 12" width="10" height="10">
            <path fill="currentColor" d="M4 2l4 4-4 4z" />
          </svg>
        </span>
        <span className="conv-tool-glyph" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="14" height="14">
            <path
              fill="currentColor"
              d="M10.3 1.5a3.7 3.7 0 0 0-3.2 5.6L2 12.2V14h2l1-1v-1.5h1.5l.8-.8v-1h1l.9-.9a3.7 3.7 0 1 0 1.1-7.3zm1 2.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"
            />
          </svg>
        </span>
        <span className="conv-tool-name">{name}</span>
        {status && <span className={cx('conv-tool-status', failed && 'is-failed')}>{normalizeStatus(status)}</span>}
      </button>
      {open && hasDetails && (
        <div className="conv-tool-body">
          {formattedArguments.length > 0 && (
            <section className="conv-tool-section">
              <div className="conv-tool-section-title">Arguments</div>
              <pre className="conv-tool-pre">{formattedArguments}</pre>
            </section>
          )}
          {result && result.length > 0 && (
            <section className="conv-tool-section">
              <div className="conv-tool-section-title">Result</div>
              <MarkdownContent text={result} className="conv-tool-result" />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
