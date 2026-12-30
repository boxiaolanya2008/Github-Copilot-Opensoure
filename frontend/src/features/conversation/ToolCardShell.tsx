import { useEffect, useState, type ReactNode } from 'react';
import { CheckIcon, ChevronRightIcon, CopyIcon } from './icons';
import { formatTimestamp } from './format';
import { useClipboard } from './useClipboard';

export type ToolStatusKind = 'running' | 'success' | 'error' | 'cancelled';

export const TOOL_DISCLOSURE_TRIGGER_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

export const TOOL_CARD_BODY_CLASS = 'w-full overflow-hidden rounded-medium border border-muted bg-default';

const COLLAPSE_DURATION_MS = 200;
const COPY_BUTTON_CLASS =
  'inline-flex size-5 shrink-0 items-center justify-center rounded-small text-muted transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:pointer-events-none disabled:opacity-50';

const startedDateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const startedTimeFormatter = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
const OUTPUT_UNITS = ['KB', 'MB', 'GB', 'TB'] as const;

export function formatStartedValue(value: string | undefined): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  return `${startedDateFormatter.format(date)} · ${startedTimeFormatter.format(date)}`;
}

export function formatDurationValue(ms: number | null | undefined): string | null {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return null;
  const rounded = Math.round(ms);
  if (rounded < 1000) return `${rounded}ms`;
  if (ms < 60000) {
    const tenths = Math.round(ms / 100);
    return tenths >= 600 ? '1m 0s' : `${(tenths / 10).toFixed(1)}s`;
  }
  const seconds = Math.round(ms / 1000);
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function formatOutputBytes(bytes: number | null | undefined): string | null {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  let value = bytes / 1024;
  let unit = 0;
  while (unit < OUTPUT_UNITS.length - 1 && Number(value.toFixed(1)) >= 1024) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${OUTPUT_UNITS[unit]}`;
}

function utf8ByteLength(value: string): number {
  if (typeof TextEncoder === 'undefined') return value.length;
  return new TextEncoder().encode(value).length;
}

export interface ToolCardShellProps {
  title: ReactNode;
  titleAttr?: string;
  icon?: ReactNode;
  statusLabel?: string;
  statusKind?: ToolStatusKind;
  durationLabel?: string;
  createdAt?: string;
  startedAt?: string;
  durationMs?: number;
  outputBytes?: number;
  outputText?: string;
  showMeta?: boolean;
  added?: number;
  removed?: number;
  streaming?: boolean;
  copyText?: string;
  copyAriaLabel?: string;
  showCopyButton?: boolean;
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
  startedAt,
  durationMs,
  outputBytes,
  outputText,
  showMeta = true,
  added,
  removed,
  streaming = false,
  copyText,
  copyAriaLabel = 'Copy raw output',
  showCopyButton = true,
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
  const [mounted, setMounted] = useState(defaultExpanded);
  const { copy, copied } = useClipboard();
  const open = controlledExpanded ?? uncontrolledOpen;

  useEffect(() => {
    if (statusKind === 'error') {
      setUncontrolledOpen(true);
      onExpandedChange?.(true);
    }
  }, [statusKind, onExpandedChange]);

  const hasChildren = children !== undefined && children !== null;
  const clipOpen = expandable && open && hasChildren;

  useEffect(() => {
    if (clipOpen) setMounted(true);
  }, [clipOpen]);

  const toggle = () => {
    if (!expandable) return;
    const next = !open;
    if (controlledExpanded === undefined) setUncontrolledOpen(next);
    onExpandedChange?.(next);
  };

  const metaItems: { label: string; value: string }[] = [];
  if (showMeta) {
    const startedValue = formatStartedValue(startedAt ?? createdAt);
    if (startedValue) metaItems.push({ label: 'Started', value: startedValue });
    const durationValue = formatDurationValue(durationMs) ?? durationLabel ?? null;
    if (durationValue) metaItems.push({ label: 'Duration', value: durationValue });
    if (typeof outputBytes === 'number' && Number.isFinite(outputBytes)) {
      const outputValue = formatOutputBytes(outputBytes);
      if (outputValue) metaItems.push({ label: 'Output', value: outputValue });
    } else if (typeof outputText === 'string' && outputText.length > 0) {
      const outputValue = formatOutputBytes(utf8ByteLength(outputText));
      if (outputValue) metaItems.push({ label: 'Output', value: outputValue });
    }
  }

  const copyValue = copyText ?? outputText ?? '';
  const canCopy = showCopyButton && copyValue.length > 0;
  const hasAdded = typeof added === 'number' && Number.isFinite(added) && added > 0;
  const hasRemoved = typeof removed === 'number' && Number.isFinite(removed) && removed > 0;
  const visibleCard = expandable && hasChildren && mounted;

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
            data-panel-open={open ? '' : undefined}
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
            {hasAdded || hasRemoved ? (
              <span
                data-testid="tool-card-diff-stat"
                className="flex shrink-0 items-center gap-1 text-caption tabular-nums"
              >
                {hasAdded ? (
                  <span data-testid="tool-card-added" className="text-success">
                    +{added}
                  </span>
                ) : null}
                {hasRemoved ? (
                  <span data-testid="tool-card-removed" className="text-danger">
                    -{removed}
                  </span>
                ) : null}
              </span>
            ) : null}
            {headerExtra}
            <span className="ml-auto flex shrink-0 items-center gap-2">
              {streaming ? (
                <span
                  data-testid="tool-card-streaming"
                  className="inline-flex shrink-0 items-center gap-1 text-caption text-accent"
                >
                  <span className="size-1.5 animate-pulse rounded-full bg-accent-emphasis" aria-hidden="true" />
                  <span>Streaming</span>
                </span>
              ) : null}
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
          {visibleCard ? (
            <div
              aria-hidden={clipOpen ? undefined : true}
              data-collapsible-panel-clip-state={clipOpen ? 'open' : 'closed'}
              className="grid transition-[grid-template-rows]"
              style={{
                gridTemplateRows: clipOpen ? '1fr' : '0fr',
                transitionDuration: `${COLLAPSE_DURATION_MS}ms`,
                transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)',
              }}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  data-testid="tool-call-card"
                  className={`${TOOL_CARD_BODY_CLASS} ${cardClassName ?? ''}`.trim()}
                >
                  <div className="relative w-full">
                    {canCopy ? (
                      <div className="absolute top-2 right-3 z-10 flex items-center gap-1">
                        <button
                          type="button"
                          data-testid="tool-card-copy"
                          aria-label={copied ? 'Copied' : copyAriaLabel}
                          title={copied ? 'Copied' : copyAriaLabel}
                          onClick={() => {
                            void copy(copyValue);
                          }}
                          className={COPY_BUTTON_CLASS}
                        >
                          {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} className="shrink-0" />}
                        </button>
                      </div>
                    ) : null}
                    {children}
                  </div>
                  {metaItems.length > 0 ? (
                    <dl
                      data-testid="tool-card-meta"
                      data-agent-transcript-ancillary=""
                      className="flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted"
                    >
                      {metaItems.map((item) => (
                        <div key={item.label} className="flex min-w-0 items-baseline gap-1">
                          <dt className="shrink-0 text-muted">{item.label}</dt>
                          <dd className="min-w-0 break-words text-default">{item.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ToolCardShell;
