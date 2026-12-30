import { useEffect, useState, type ElementType } from 'react';

const DEFAULT_SPINNER_SLOT_CLASS = 'size-[13px]';
const DEFAULT_PADDING_CLASS = 'py-1';

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function formatElapsedSeconds(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes < 60) return `${minutes}m ${remainder}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m ${remainder}s`;
}

function toTimestamp(value: number | string | null | undefined): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

function useElapsedSeconds(
  startedAt: number | string | null | undefined,
  workStartedAt: number | null | undefined,
  enabled: boolean,
): number {
  const [mountTime] = useState(() => Date.now());
  const start = workStartedAt ?? toTimestamp(startedAt) ?? mountTime;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [enabled, start]);

  return Math.max(0, Math.floor((now - start) / 1000));
}

function LoadingSpinner({ ariaLabel }: { ariaLabel?: string }) {
  return (
    <svg
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      viewBox="0 0 16 16"
      fill="none"
      className="size-full animate-spin text-muted motion-reduce:animate-none"
    >
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export interface ConversationLoadingIndicatorProps {
  as?: ElementType;
  ariaLabel?: string;
  className?: string;
  label?: string;
  labelTooltip?: string;
  labelClassName?: string;
  wrapLabel?: boolean;
  layout?: 'inline' | 'centered';
  testId?: string;
  startedAt?: number | string | null;
  workStartedAt?: number | null;
  clearTimerOnUnmount?: boolean;
  showTimer?: boolean;
  showSpinner?: boolean;
  timerClassName?: string;
  timerPosition?: 'leading' | 'trailing';
  spinnerSlotClassName?: string;
  inlinePaddingClassName?: string;
}

export function ConversationLoadingIndicator({
  as: Root = 'div',
  ariaLabel,
  className,
  label,
  labelTooltip,
  labelClassName,
  wrapLabel = false,
  layout = 'inline',
  testId,
  startedAt,
  workStartedAt,
  showTimer = true,
  showSpinner = true,
  timerClassName,
  timerPosition = 'leading',
  spinnerSlotClassName = DEFAULT_SPINNER_SLOT_CLASS,
  inlinePaddingClassName = DEFAULT_PADDING_CLASS,
}: ConversationLoadingIndicatorProps) {
  const elapsed = useElapsedSeconds(startedAt, workStartedAt, showTimer);
  const timer = showTimer ? (
    <span className={cx('shrink-0 tabular-nums', timerClassName)}>{formatElapsedSeconds(elapsed)}</span>
  ) : null;
  const hasLabel = Boolean(label);
  const hasLeadingContent = showTimer || hasLabel;

  const rootClassName = cx(
    layout === 'centered'
      ? 'flex items-center justify-center text-body-ui leading-body-ui text-muted'
      : 'flex items-center text-body-ui leading-body-ui text-muted',
    inlinePaddingClassName,
    hasLeadingContent && 'gap-2',
    className,
  );

  const labelText = label ? (
    <span className={wrapLabel ? 'break-words' : 'truncate'}>{label}</span>
  ) : null;
  const leadingTimer = timerPosition === 'leading' ? timer : null;
  const trailingTimer =
    timerPosition === 'trailing' && timer ? (
      <>
        {hasLabel ? (
          <span aria-hidden="true" className={cx('shrink-0', timerClassName)}>
            {'\u00b7'}
          </span>
        ) : null}
        {timer}
      </>
    ) : null;

  return (
    <Root data-testid={testId} className={rootClassName}>
      {showSpinner ? (
        <span className={cx('flex shrink-0 items-center justify-center', spinnerSlotClassName)}>
          <LoadingSpinner ariaLabel={ariaLabel} />
        </span>
      ) : null}
      {leadingTimer}
      {label ? (
        <span className={cx('min-w-0', labelClassName)} title={labelTooltip || undefined}>
          {labelText}
        </span>
      ) : null}
      {trailingTimer}
    </Root>
  );
}

export default ConversationLoadingIndicator;
