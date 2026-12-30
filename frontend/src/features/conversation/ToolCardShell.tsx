import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRightIcon } from './icons';
import { formatTimestamp } from './format';

export type ToolStatusKind = 'running' | 'success' | 'error' | 'cancelled';

export const TOOL_DISCLOSURE_TRIGGER_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

export const TOOL_CARD_BODY_CLASS = 'w-full overflow-hidden rounded-medium border border-muted bg-default';

export interface ToolCardShellProps {
  title: ReactNode;
  titleAttr?: string;
  icon?: ReactNode;
  statusLabel?: string;
  statusKind?: ToolStatusKind;
  durationLabel?: string;
  createdAt?: string;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  errorPreview?: string;
  expandable?: boolean;
  cardTestId?: string;
  cardClassName?: string;
  announcement?: string;
  announcementId?: string;
  listItemKey?: string;
  toolName?: string;
  toolStatus?: string;
  rowTestId?: string;
  listItemTestId?: string;
  className?: string;
  headerExtra?: ReactNode;
  children?: ReactNode;
}

function StatusIcon({ kind }: { kind: ToolStatusKind }) {
  if (kind === 'running') {
    return (
      <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
        <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'success') {
    return (
      <svg className="size-3 shrink-0 text-success" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'error') {
    return (
      <svg className="size-3 shrink-0 text-danger" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M4.5 4.5l7 7m0-7l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
}

export function ToolStatusChip({ label, kind }: { label: string; kind: ToolStatusKind }) {
  const toneClass = kind === 'error' ? 'text-danger' : 'text-muted';
  return (
    <span
      data-testid="tool-call-status"
      className={`inline-flex shrink-0 items-center gap-1 text-caption ${toneClass}`}
    >
      <StatusIcon kind={kind} />
      <span>{label}</span>
    </span>
  );
}

export function ToolCardShell({
  title,
  titleAttr,
  icon,
  statusLabel,
  statusKind = 'success',
  durationLabel,
  createdAt,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onExpandedChange,
  errorPreview,
  expandable = true,
  cardTestId,
  cardClassName,
  announcement,
  announcementId,
  listItemKey,
  toolName,
  toolStatus,
  rowTestId = 'tool-call-row',
  listItemTestId = 'tool-call-list-item',
  className,
  headerExtra,
  children,
}: ToolCardShellProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultExpanded);
  const open = controlledExpanded ?? uncontrolledOpen;

  useEffect(() => {
    if (statusKind === 'error') {
      setUncontrolledOpen(true);
      onExpandedChange?.(true);
    }
  }, [statusKind, onExpandedChange]);

  const toggle = () => {
    if (!expandable) return;
    const next = !open;
    if (controlledExpanded === undefined) setUncontrolledOpen(next);
    onExpandedChange?.(next);
  };

  const hasBody = expandable && open && children !== undefined && children !== null;

  return (
    <div className={`flex justify-start ${className ?? ''}`.trim()} data-testid={rowTestId}>
      <div
        className="w-full min-w-0"
        style={{ marginBottom: 8 }}
        data-testid={listItemTestId}
        data-tool-call-list-item-key={listItemKey ?? ''}
        data-tool-name={toolName ?? ''}
        data-tool-status={toolStatus ?? ''}
        data-a11y-announcement-id={announcementId}
      >
        <div data-testid={cardTestId} data-a11y-chat-announcement={announcement} className="min-w-0">
          <button
            type="button"
            data-disclosure-row-button=""
            aria-expanded={open}
            onClick={toggle}
            className={TOOL_DISCLOSURE_TRIGGER_CLASS}
          >
            {icon ? (
              <span className="flex size-3.5 shrink-0 items-center justify-center text-muted" aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <span
              className="flex min-w-0 flex-1 items-center gap-1"
              title={titleAttr}
            >
              {title}
            </span>
            {headerExtra}
            <span className="ml-auto flex shrink-0 items-center gap-2">
              {statusLabel ? <ToolStatusChip label={statusLabel} kind={statusKind} /> : null}
              {durationLabel ? (
                <span data-testid="tool-call-duration" className="shrink-0 text-caption text-muted tabular-nums">
                  {durationLabel}
                </span>
              ) : null}
              {createdAt ? (
                <span className="shrink-0 text-caption text-muted tabular-nums">{formatTimestamp(createdAt)}</span>
              ) : null}
              <ChevronRightIcon
                size={12}
                className={`shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`}
              />
            </span>
          </button>
          {errorPreview && !open ? (
            <p className="mt-0.5 truncate pl-5.5 text-caption text-danger" data-testid="tool-call-error-preview">
              {errorPreview}
            </p>
          ) : null}
          {hasBody ? (
            <div
              data-testid="tool-call-card"
              className={`${TOOL_CARD_BODY_CLASS} ${cardClassName ?? ''}`.trim()}
            >
              {children}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ToolCardShell;
