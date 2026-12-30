import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import { useSessionStore } from '@/stores/sessionStore';
import UsageSummary, {
  USAGE_ACTION_ROW_CLASS,
  formatContextLimit,
  formatTokenCount,
  type ConversationUsage,
} from '@/features/conversation/UsageSummary';

// Original bundle: composer-DIv7Hazy.js Kh/Gh (composer footer usage trigger + popover),
// Fh (token/context block), Rh (Compact conversation row), Bh/zh (gauge tones), Ch (percent label).
// The planned shared contract lives in `@shared/domain/context` (ContextUsage) and is served by the
// `get_session_usage` command (w6-context-usage); until that module merges, this file defines a
// structurally compatible local type. When the shared type lands it can be passed straight in.
export const CONTEXT_USAGE_COMMAND = 'get_session_usage';

export interface ContextTokenUsage {
  totalInputTokens?: number;
  totalOutputTokens?: number;
  totalCachedTokens?: number;
  totalReasoningTokens?: number;
}

export interface ContextUsageWindow {
  currentTokens?: number;
  tokenLimit?: number;
  inputTokenLimit?: number;
  systemTokens?: number;
  toolDefinitionsTokens?: number;
  mcpToolsTokens?: number;
  conversationTokens?: number;
  bufferTokens?: number;
}

export interface ContextUsageBreakdownLike {
  system?: number;
  tools?: number;
  messages?: number;
  files?: number;
  free?: number;
  buffer?: number;
}

// Accepts the `get_session_usage` snapshot (feat/r6-11 shared/src/domain/context.ts ContextUsageSnapshot),
// the original session `contextWindow`/`tokenUsage` records, and flat ConversationUsage aliases.
export interface ContextUsageLike extends ContextTokenUsage, ContextUsageWindow {
  percentage?: number;
  used?: number;
  limit?: number;
  remaining?: number;
  breakdown?: ContextUsageBreakdownLike;
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  contextTokens?: number;
  contextLimit?: number;
  tokenUsage?: ContextTokenUsage | null;
  contextWindow?: number | (ContextUsageWindow & { percentage?: number });
}

export interface ComposerContextMenuProps {
  usage?: ContextUsageLike | null;
  loading?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onCompact?: () => void;
  compacting?: boolean;
  sessionId?: string | null;
  className?: string;
}

const POPOVER_SURFACE =
  'absolute bottom-full right-0 z-overlay mb-2 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-large surface-floating !gap-0 !p-0 shadow-[var(--shadow-floating-border-medium)]';
const ACTION_ROW_CLASS = USAGE_ACTION_ROW_CLASS;
const TRIGGER_CLASS =
  'inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default data-popup-open:bg-control-transparent-hover';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeContextUsage(raw: ContextUsageLike | null | undefined): ConversationUsage | null {
  if (!raw) return null;
  const tokens = raw.tokenUsage ?? undefined;
  const contextWindow = typeof raw.contextWindow === 'object' && raw.contextWindow !== null ? raw.contextWindow : undefined;
  const windowLimit = typeof raw.contextWindow === 'number' ? raw.contextWindow : undefined;
  const breakdown = raw.breakdown;
  const pick = (...values: Array<number | undefined>) => values.find(isFiniteNumber);
  const inputTokens = pick(tokens?.totalInputTokens, raw.inputTokens, raw.totalInputTokens);
  const outputTokens = pick(tokens?.totalOutputTokens, raw.outputTokens, raw.totalOutputTokens);
  const cachedTokens = pick(tokens?.totalCachedTokens, raw.cachedTokens, raw.totalCachedTokens);
  const reasoningTokens = pick(tokens?.totalReasoningTokens, raw.reasoningTokens, raw.totalReasoningTokens);
  const contextTokens = pick(contextWindow?.currentTokens, raw.used, raw.contextTokens, raw.currentTokens);
  const tokenLimit = pick(raw.limit, contextWindow?.tokenLimit, windowLimit, raw.contextLimit, raw.tokenLimit);
  const inputTokenLimit = pick(raw.inputTokenLimit, contextWindow?.inputTokenLimit, windowLimit);
  const normalized: ConversationUsage = {
    inputTokens,
    outputTokens,
    cachedTokens,
    reasoningTokens,
    contextTokens,
    contextLimit: tokenLimit,
    inputTokenLimit,
    percentage: pick(raw.percentage, contextWindow?.percentage),
    systemTokens: pick(breakdown?.system, contextWindow?.systemTokens, raw.systemTokens),
    toolDefinitionsTokens: pick(breakdown?.tools, contextWindow?.toolDefinitionsTokens, raw.toolDefinitionsTokens),
    mcpToolsTokens: pick(contextWindow?.mcpToolsTokens, raw.mcpToolsTokens),
    conversationTokens: pick(breakdown?.messages, contextWindow?.conversationTokens, raw.conversationTokens),
    bufferTokens: pick(breakdown?.buffer, raw.bufferTokens, contextWindow?.bufferTokens),
  };
  return normalized;
}

function usagePercent(usage: ConversationUsage | null): number {
  if (!usage) return 0;
  const limit = usage.contextLimit ?? 0;
  const current = usage.contextTokens ?? 0;
  if (isFiniteNumber(usage.percentage)) return Math.max(0, Math.min(100, usage.percentage));
  if (limit <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((current / limit) * 100)));
}

function hasAnyUsage(usage: ConversationUsage | null): boolean {
  if (!usage) return false;
  return (
    (usage.contextLimit ?? 0) > 0 ||
    (usage.contextTokens ?? 0) > 0 ||
    (usage.inputTokens ?? 0) > 0 ||
    (usage.outputTokens ?? 0) > 0 ||
    (usage.cachedTokens ?? 0) > 0 ||
    (usage.reasoningTokens ?? 0) > 0
  );
}

export function fetchContextUsage(sessionId: string): Promise<ContextUsageLike | null> {
  return wsInvoke<ContextUsageLike | null>(CONTEXT_USAGE_COMMAND, { session_id: sessionId });
}

export function useContextUsage(sessionId: string | null | undefined, enabled = true) {
  const [usage, setUsage] = useState<ContextUsageLike | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const refresh = useCallback(async () => {
    if (!sessionId) {
      requestIdRef.current += 1;
      setUsage(null);
      setError(null);
      setLoading(false);
      return;
    }
    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const result = await fetchContextUsage(sessionId);
      if (requestId !== requestIdRef.current) return;
      setUsage(result ?? null);
      setError(null);
    } catch (cause) {
      if (requestId !== requestIdRef.current) return;
      setUsage(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh]);

  return { usage, loading, error, refresh };
}

function gaugeColor(percent: number): string {
  if (percent > 90) return 'var(--text-color-danger)';
  if (percent > 75) return 'var(--text-color-attention)';
  if (percent <= 0) return 'var(--text-color-muted)';
  return 'var(--text-color-success)';
}

function ContextGauge({ percent, active }: { percent: number; active: boolean }) {
  const value = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const radius = 6.5;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - value / 100);
  const color = active ? 'var(--text-color-default)' : 'var(--text-color-icon-muted)';
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" className="shrink-0">
      <circle cx="8" cy="8" r={radius} fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color }} opacity="0.35" />
      {value > 0 ? (
        <circle
          cx="8"
          cy="8"
          r={radius}
          fill="none"
          stroke={gaugeColor(value)}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 8 8)"
        />
      ) : null}
    </svg>
  );
}

export function ComposerContextMenu({
  usage,
  loading,
  error,
  onRefresh,
  onCompact,
  compacting = false,
  sessionId,
  className,
}: ComposerContextMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const activeSessionId = useSessionStore((state) => state.activeSessionId);
  const resolvedSessionId = sessionId === undefined ? activeSessionId : sessionId;
  const selfManaged = usage === undefined && onRefresh === undefined;
  const self = useContextUsage(resolvedSessionId, selfManaged);

  const sourceUsage = usage !== undefined ? usage : self.usage;
  const busy = loading ?? (selfManaged && self.loading);
  const failure = error ?? (selfManaged ? self.error : null);
  const refresh = onRefresh ?? (selfManaged ? self.refresh : undefined);

  const normalized = normalizeContextUsage(sourceUsage);
  const hasData = hasAnyUsage(normalized);
  const percent = usagePercent(normalized);
  const limit = normalized?.contextLimit ?? 0;
  const limitLabel = formatContextLimit(limit) ?? formatTokenCount(limit);
  const triggerLabel = hasData && limit > 0 ? `${percent}% of ${limitLabel} context used` : 'Session usage and context';

  const close = useCallback(() => {
    setOpen(false);
    const focusInside =
      typeof document !== 'undefined' && panelRef.current?.contains(document.activeElement as Node | null);
    if (focusInside) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, close]);

  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  const showTrigger = hasData || Boolean(resolvedSessionId) || Boolean(busy) || Boolean(failure);
  if (!showTrigger) return null;

  const wide = hasData;
  const showCompact = Boolean(resolvedSessionId) || typeof onCompact === 'function';
  const placeholderMessage = resolvedSessionId
    ? 'Context usage not available yet.'
    : 'Context usage is available once you start a conversation.';

  return (
    <div ref={rootRef} className={`relative inline-flex ${className ?? ''}`.trim()}>
      <button
        type="button"
        ref={triggerRef}
        data-testid="composer-context-usage-trigger"
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={triggerLabel}
        data-popup-open={open ? '' : undefined}
        className={TRIGGER_CLASS}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void refresh?.();
        }}
      >
        <ContextGauge percent={percent} active={open} />
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Usage"
          tabIndex={-1}
          data-testid="composer-context-usage-popover"
          className={`${POPOVER_SURFACE} ${wide ? 'w-[21rem] max-w-[calc(100vw-2rem)]' : 'w-48 max-w-none'}`}
        >
          <div className="mx-1 flex flex-col divide-y divide-subtle">
            {hasData && normalized ? (
              <div>
                <UsageSummary
                  usage={normalized}
                  className="!gap-y-0 divide-y divide-subtle [&>div]:px-1 [&>div]:py-2 [&_.text-body-ui]:text-body-small"
                />
              </div>
            ) : (
              <p
                role="status"
                aria-busy={busy || undefined}
                title={failure ?? undefined}
                className="px-1 py-2 text-body-small text-muted"
              >
                {placeholderMessage}
              </p>
            )}
            {showCompact ? (
              <div className="py-1">
                <button
                  type="button"
                  data-testid="context-compact-button"
                  disabled={!onCompact || compacting}
                  onClick={onCompact}
                  className={ACTION_ROW_CLASS}
                >
                  Compact conversation
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default ComposerContextMenu;
