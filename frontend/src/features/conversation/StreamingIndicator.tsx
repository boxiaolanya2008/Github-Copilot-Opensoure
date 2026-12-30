import type { CSSProperties } from 'react';

export type StreamingIndicatorStatus = 'thinking' | 'generating' | 'tool' | 'idle';

export interface StreamingIndicatorProps {
  status: StreamingIndicatorStatus;
  label?: string;
  className?: string;
}

const DEFAULT_LABELS: Record<Exclude<StreamingIndicatorStatus, 'idle'>, string> = {
  thinking: 'Thinking',
  generating: 'Generating',
  tool: 'Working',
};

const ROOT_CLASS = 'inline-flex min-w-0 items-center gap-1.5 text-body-ui leading-body-ui text-muted';

// Original shimmer text (useWebSocketTransport `Tot`): `--text-shimmer-duration` 1s, time-scale .65,
// spread `max(24, round(length * 2))px`, overlay `.text-shimmer-overlay > .text-shimmer-overlay-text[data-text]`.
function ShimmerText({ text }: { text: string }) {
  const spread = Math.max(24, Math.round(text.length * 2));
  const style = {
    '--text-shimmer-duration': '1s',
    '--text-shimmer-time-scale': '0.65',
    '--text-shimmer-spread': `${spread}px`,
  } as CSSProperties;
  return (
    <span data-text-shimmer="" className="min-w-0 max-w-full" style={style}>
      {text}
      <span className="text-shimmer-overlay" aria-hidden="true">
        <span className="text-shimmer-overlay-text" data-text={text} />
      </span>
    </span>
  );
}

export function StreamingIndicator({ status, label, className }: StreamingIndicatorProps) {
  if (status === 'idle') return null;
  const text = label?.trim() || DEFAULT_LABELS[status];

  return (
    <span
      data-testid="streaming-indicator"
      data-status={status}
      data-streaming="true"
      className={`${ROOT_CLASS} ${className ?? ''}`.trim()}
    >
      {status === 'generating' ? (
        // Original `ma` streaming text: MarkdownLite renders the same block cursor with `data-streaming-cursor`.
        <span
          data-streaming-cursor=""
          aria-hidden="true"
          className="inline-block h-3.5 w-0.5 shrink-0 animate-pulse rounded-full bg-current align-text-bottom"
        />
      ) : (
        // Original working status mark (`useWorkspaceRemoteHostPresentation`): 7px dot with `animate-pulse`.
        <span
          data-testid="streaming-indicator-dot"
          aria-hidden="true"
          className="size-[7px] shrink-0 animate-pulse rounded-full bg-current"
        />
      )}
      <ShimmerText text={text} />
    </span>
  );
}

export default StreamingIndicator;
