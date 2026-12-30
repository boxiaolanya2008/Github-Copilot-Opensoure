import { useEffect, useRef, useState } from 'react';
import { StreamingIndicator, type StreamingIndicatorStatus } from './StreamingIndicator';
import { capitalizeFirst, formatModelName } from './format';

export type ConversationStatus =
  | 'idle'
  | 'starting'
  | 'creating'
  | 'working'
  | 'running'
  | 'streaming'
  | 'thinking'
  | 'generating'
  | 'retrying'
  | 'stopping'
  | 'error'
  | 'failed'
  | 'stopped'
  | 'cancelled'
  | 'canceled'
  | 'interrupted'
  | 'completed'
  | 'done'
  | (string & {});

export interface ConversationStatusBarProps {
  status: ConversationStatus;
  model?: string | null;
  elapsedMs?: number;
  onStop?: () => void;
  onRetry?: () => void;
  className?: string;
}

const BUSY_STATUSES = new Set([
  'starting',
  'creating',
  'working',
  'running',
  'streaming',
  'thinking',
  'generating',
  'retrying',
  'stopping',
]);

const RETRYABLE_STATUSES = new Set(['error', 'failed', 'stopped', 'cancelled', 'canceled', 'interrupted']);

const STATUS_LABELS: Record<string, string> = {
  idle: 'Idle',
  starting: 'Starting…',
  creating: 'Creating…',
  working: 'Working…',
  running: 'Working…',
  streaming: 'Working…',
  thinking: 'Thinking…',
  generating: 'Generating…',
  retrying: 'Retrying…',
  stopping: 'Stopping…',
  error: 'Failed',
  failed: 'Failed',
  stopped: 'Stopped',
  cancelled: 'Stopped',
  canceled: 'Stopped',
  interrupted: 'Interrupted',
  completed: 'Done',
  done: 'Done',
};

// Original conversation header shows `Working` plus the live activity; thinking/generating pick the matching indicator.
const INDICATOR_STATUSES: Record<string, StreamingIndicatorStatus> = {
  starting: 'tool',
  creating: 'tool',
  working: 'tool',
  running: 'tool',
  streaming: 'generating',
  generating: 'generating',
  thinking: 'thinking',
  retrying: 'tool',
  stopping: 'tool',
};

const ROOT_CLASS = 'flex min-w-0 items-center gap-2 text-body-small leading-body-small text-muted';

const BUTTON_CLASS =
  'inline-flex shrink-0 items-center gap-1 rounded-medium border border-muted bg-default px-2 py-0.5 text-body-small text-default transition-colors hover:bg-control-transparent-hover disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

function formatStatusLabel(status: ConversationStatus): string {
  const known = STATUS_LABELS[status];
  if (known) return known;
  return status ? capitalizeFirst(status) : 'Idle';
}

export function formatElapsedMs(elapsedMs: number | undefined): string | null {
  if (elapsedMs === undefined || !Number.isFinite(elapsedMs)) return null;
  if (elapsedMs < 0) return '0s';
  const totalSeconds = Math.floor(elapsedMs / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
}

function StopGlyph() {
  return <span aria-hidden="true" className="size-2 shrink-0 rounded-[1.5px] bg-current" />;
}

export function ConversationStatusBar({
  status,
  model,
  elapsedMs,
  onStop,
  onRetry,
  className,
}: ConversationStatusBarProps) {
  const busy = BUSY_STATUSES.has(status);
  const stopping = status === 'stopping';
  const label = formatStatusLabel(status);
  const modelLabel = formatModelName(model);
  const elapsedLabel = formatElapsedMs(elapsedMs);
  const showStop = busy && typeof onStop === 'function';
  const showRetry = !busy && RETRYABLE_STATUSES.has(status) && typeof onRetry === 'function';

  // Stop is one-shot until the status changes, mirroring the original composer's `stopButtonDisabled` guard.
  const [stopRequested, setStopRequested] = useState(false);
  const stopRef = useRef(onStop);
  stopRef.current = onStop;
  useEffect(() => {
    setStopRequested(false);
  }, [status]);
  const stopDisabled = stopping || stopRequested;
  const handleStop = () => {
    if (stopDisabled) return;
    setStopRequested(true);
    stopRef.current?.();
  };

  const indicatorStatus = busy ? INDICATOR_STATUSES[status] ?? 'tool' : 'idle';
  const indicatorLabel = label.replace(/…$/, '');

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={busy || undefined}
      data-testid="conversation-status-bar"
      data-status={status}
      className={`${ROOT_CLASS} ${className ?? ''}`.trim()}
    >
      {indicatorStatus !== 'idle' ? (
        <StreamingIndicator
          status={indicatorStatus}
          label={indicatorLabel}
          className="shrink-0"
        />
      ) : null}
      <span
        data-testid="conversation-status-label"
        className={busy ? 'sr-only' : 'min-w-0 truncate text-muted'}
      >
        {label}
      </span>
      {modelLabel ? (
        <span
          data-testid="conversation-status-model"
          title={modelLabel}
          className="min-w-0 max-w-[180px] truncate text-muted"
        >
          {modelLabel}
        </span>
      ) : null}
      {elapsedLabel ? (
        <span data-testid="conversation-status-elapsed" title={`Elapsed ${elapsedLabel}`} className="shrink-0 tabular-nums text-muted">
          {elapsedLabel}
        </span>
      ) : null}
      {showStop || showRetry ? (
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {showStop ? (
            <button
              type="button"
              data-testid="conversation-status-stop"
              aria-label="Stop"
              aria-busy={stopping || stopRequested || undefined}
              title="Stop (Esc)"
              disabled={stopDisabled}
              onClick={handleStop}
              className={BUTTON_CLASS}
            >
              <StopGlyph />
              <span>Stop</span>
            </button>
          ) : null}
          {showRetry ? (
            <button
              type="button"
              data-testid="conversation-status-retry"
              aria-label="Retry"
              title="Retry"
              onClick={onRetry}
              className={BUTTON_CLASS}
            >
              <span>Retry</span>
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

export default ConversationStatusBar;
