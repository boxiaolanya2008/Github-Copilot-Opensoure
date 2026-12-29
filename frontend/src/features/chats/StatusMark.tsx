import type { SessionStatus } from '@shared/domain/sessions';
import { cx } from '@/lib/utils';
import {
  getStatusAnnouncementLabel,
  resolveStatusIndicator,
  type StatusIndicator,
} from './sessionStatusModel';

export interface StatusMarkProps {
  status: SessionStatus;
  unread?: boolean;
  plain?: boolean;
  showIdleStatusLabel?: boolean;
  className?: string;
}

const STATUS_TEXT_CLASS: Record<StatusIndicator['indicatorKind'], string> = {
  running: 'text-accent',
  needs_input: 'text-attention',
  merge_ready: 'text-success',
  unread: 'text-accent',
  interrupted: 'text-attention',
  paused: 'text-muted',
  failed: 'text-danger',
  idle: 'text-muted',
};

function RunningIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="animate-spin">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
      <path d="M14 8a6 6 0 0 0-6-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function NeedsInputIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8" cy="8" r="2.25" fill="currentColor" />
    </svg>
  );
}

function MergeReadyIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5 8.2 7.1 10.3 11 6.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function UnreadIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="3" fill="currentColor" />
    </svg>
  );
}

function InterruptedIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6 6v4M10 6v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function PausedIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M6 4.5v7M10 4.5v7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

function FailedIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.8 5.8 10.2 10.2M10.2 5.8 5.8 10.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function StatusMark({ status, unread, plain, showIdleStatusLabel, className }: StatusMarkProps) {
  const indicator = resolveStatusIndicator(status);
  const label = getStatusAnnouncementLabel(status, { unread: unread ?? indicator.unread, announceIdle: showIdleStatusLabel });
  if (indicator.indicatorKind === 'idle') {
    if (!showIdleStatusLabel) return null;
    return (
      <span
        data-session-status-mark="idle"
        data-indicator-kind="idle"
        aria-label={label ?? 'Idle'}
        className={cx('inline-flex shrink-0 items-center text-caption leading-caption text-muted', className)}
      >
        Idle
      </span>
    );
  }
  let content: JSX.Element;
  switch (indicator.indicatorKind) {
    case 'running':
      content = <RunningIcon />;
      break;
    case 'needs_input':
      content = <NeedsInputIcon />;
      break;
    case 'merge_ready':
      content = <MergeReadyIcon />;
      break;
    case 'unread':
      content = <UnreadIcon />;
      break;
    case 'interrupted':
      content = <InterruptedIcon />;
      break;
    case 'paused':
      content = <PausedIcon />;
      break;
    case 'failed':
      content = <FailedIcon />;
      break;
  }
  return (
    <span
      data-session-status-mark={status}
      data-indicator-kind={indicator.indicatorKind}
      aria-label={label ?? undefined}
      role={label ? 'img' : undefined}
      className={cx(
        'inline-flex shrink-0 items-center justify-center',
        plain ? '' : 'size-4',
        STATUS_TEXT_CLASS[indicator.indicatorKind],
        className,
      )}
    >
      {content}
    </span>
  );
}
