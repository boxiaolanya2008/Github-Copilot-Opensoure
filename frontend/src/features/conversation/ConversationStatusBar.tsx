import { useEffect, useId, useRef, useState } from 'react';
import { StreamingIndicator, type StreamingIndicatorStatus } from './StreamingIndicator';
import { capitalizeFirst, formatModelName } from './format';
import UsageSummary, { USAGE_ACTION_ROW_CLASS, type ConversationUsage } from './UsageSummary';
import { useContextUsage, type ContextUsageLike, type ContextTokenUsage, type ContextUsageWindow } from '@/features/composer/ComposerContextMenu';
import { MODE_LABELS } from '@/features/composer/composerStrings';
import type { ComposerMode } from '@/features/composer/types';
import {
  describeModelLabel,
  resolveModelOption,
  useComposerModels,
  type ComposerModelLabelState,
} from '@/features/composer/useComposerModels';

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
  selectedModelId?: string;
  sessionId?: string;
  sessionTitle?: string;
  mode?: ComposerMode | (string & {});
  modeLabel?: string;
  running?: boolean;
  elapsedMs?: number;
  onSelectModel?: (modelId: string) => void;
  onOpenModelSettings?: () => void;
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

const ROOT_CLASS = 'relative flex min-w-0 items-center gap-2 text-body-small leading-body-small text-muted';
const BUTTON_CLASS =
  'inline-flex shrink-0 items-center gap-1 rounded-medium border border-muted bg-default px-2 py-0.5 text-body-small text-default transition-colors hover:bg-control-transparent-hover disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';
const TRIGGER_CLASS =
  'inline-flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default data-popup-open:bg-control-transparent-hover';
const POPOVER_CLASS =
  'absolute bottom-full left-0 z-overlay mb-2 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-large surface-floating !gap-0 !p-0 shadow-[var(--shadow-floating-border-medium)]';
const POPOVER_WIDE_CLASS = 'w-80 max-w-none';
const POPOVER_NARROW_CLASS = 'w-48 max-w-none';
const DOT_CLASS = 'size-2 shrink-0 rounded-full';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_DOT_TONES: Record<string, string> = {
  error: 'bg-danger-emphasis',
  failed: 'bg-danger-emphasis',
  stopped: 'bg-attention-emphasis',
  cancelled: 'bg-attention-emphasis',
  canceled: 'bg-attention-emphasis',
  interrupted: 'bg-attention-emphasis',
  completed: 'bg-success-emphasis',
  done: 'bg-success-emphasis',
  idle: 'bg-neutral-emphasis',
};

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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeContextUsage(raw: ContextUsageLike | null | undefined): ConversationUsage | null {
  if (!raw) return null;
  const tokens = (raw.tokenUsage ?? undefined) as ContextTokenUsage | undefined;
  const contextWindow =
    typeof raw.contextWindow === 'object' && raw.contextWindow !== null
      ? (raw.contextWindow as ContextUsageWindow & { percentage?: number })
      : undefined;
  const windowLimit = typeof raw.contextWindow === 'number' ? raw.contextWindow : undefined;
  const breakdown = raw.breakdown;
  const pick = (...values: Array<number | undefined>) => values.find(isFiniteNumber);
  return {
    inputTokens: pick(tokens?.totalInputTokens, raw.inputTokens, raw.totalInputTokens),
    outputTokens: pick(tokens?.totalOutputTokens, raw.outputTokens, raw.totalOutputTokens),
    cachedTokens: pick(tokens?.totalCachedTokens, raw.cachedTokens, raw.totalCachedTokens),
    reasoningTokens: pick(tokens?.totalReasoningTokens, raw.reasoningTokens, raw.totalReasoningTokens),
    contextTokens: pick(contextWindow?.currentTokens, raw.used, raw.contextTokens, raw.currentTokens),
    contextLimit: pick(raw.limit, contextWindow?.tokenLimit, windowLimit, raw.contextLimit, raw.tokenLimit),
    inputTokenLimit: pick(raw.inputTokenLimit, contextWindow?.inputTokenLimit, windowLimit),
    percentage: pick(raw.percentage, contextWindow?.percentage),
    systemTokens: pick(breakdown?.system, contextWindow?.systemTokens, raw.systemTokens),
    toolDefinitionsTokens: pick(breakdown?.tools, contextWindow?.toolDefinitionsTokens, raw.toolDefinitionsTokens),
    mcpToolsTokens: pick(contextWindow?.mcpToolsTokens, raw.mcpToolsTokens),
    conversationTokens: pick(breakdown?.messages, contextWindow?.conversationTokens, raw.conversationTokens),
    bufferTokens: pick(breakdown?.buffer, raw.bufferTokens, contextWindow?.bufferTokens),
  };
}

function hasUsageData(usage: ConversationUsage | null): boolean {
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

function computeUsagePercent(usage: ConversationUsage | null): number {
  if (!usage) return 0;
  const clamp = (value: number) => Math.max(0, Math.min(100, value));
  if (isFiniteNumber(usage.percentage)) return clamp(usage.percentage);
  const limit = usage.contextLimit ?? 0;
  if (limit <= 0) return 0;
  return clamp((((usage.contextTokens ?? 0) / limit) * 100));
}

function gaugeColor(percent: number): string {
  if (percent > 90) return 'var(--text-color-danger)';
  if (percent > 75) return 'var(--text-color-attention)';
  if (percent <= 0) return 'var(--text-color-muted)';
  return 'var(--text-color-success)';
}

function isPlaceholderModelText(value: string, sessionId?: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return true;
  if (/^no model$/i.test(trimmed)) return true;
  if (sessionId && trimmed === sessionId) return true;
  if (UUID_PATTERN.test(trimmed)) return true;
  return false;
}

function resolveModeLabel(mode: ConversationStatusBarProps['mode'], modeLabel?: string): string {
  const explicit = modeLabel?.trim();
  if (explicit) return explicit;
  if (typeof mode === 'string' && mode.trim().length > 0) {
    const known = MODE_LABELS[mode as ComposerMode];
    if (known) return known;
    return capitalizeFirst(mode.trim());
  }
  return MODE_LABELS.interactive;
}

function StopGlyph() {
  return <span aria-hidden="true" className="size-2 shrink-0 rounded-[1.5px] bg-current" />;
}

function ChevronGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" className="shrink-0" fill="currentColor">
      <path d="M4.2 6.2 8 10l3.8-3.8-1.1-1.1L8 7.8 5.3 5.1 4.2 6.2Z" />
    </svg>
  );
}

function ContextRingGlyph({ percent }: { percent: number }) {
  const value = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - value / 100);
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" className="shrink-0">
      <circle cx="8" cy="8" r={radius} fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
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

export function ConversationStatusBar({
  status,
  model,
  selectedModelId,
  sessionId,
  sessionTitle,
  mode,
  modeLabel,
  running,
  elapsedMs,
  onSelectModel,
  onOpenModelSettings,
  onStop,
  onRetry,
  className,
}: ConversationStatusBarProps) {
  const busy = running === true || BUSY_STATUSES.has(status);
  const stopping = status === 'stopping';
  const label = formatStatusLabel(status);
  const elapsedLabel = formatElapsedMs(elapsedMs);
  const showStop = busy && typeof onStop === 'function';
  const showRetry = !busy && RETRYABLE_STATUSES.has(status) && typeof onRetry === 'function';
  const resolvedModeLabel = resolveModeLabel(mode, modeLabel);
  const modelMenuId = useId();
  const contextPopoverId = useId();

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

  const rootRef = useRef<HTMLDivElement>(null);
  const modelButtonRef = useRef<HTMLButtonElement>(null);
  const ringRef = useRef<HTMLButtonElement>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [optimisticModelId, setOptimisticModelId] = useState<string | null>(null);

  const catalog = useComposerModels({ sessionId: sessionId || undefined });
  const catalogState: ComposerModelLabelState = {
    models: catalog.models,
    loading: catalog.loading,
    error: catalog.error,
    defaultModelId: catalog.defaultModelId,
  };
  const legacyModel = formatModelName(model);
  const usableLegacyModel = legacyModel && !isPlaceholderModelText(legacyModel, sessionId) ? legacyModel : null;
  const resolvedSelection =
    resolveModelOption(catalog.models, selectedModelId) ?? resolveModelOption(catalog.models, optimisticModelId);
  const modelLabel = resolvedSelection?.label?.trim() || usableLegacyModel || describeModelLabel(catalogState, selectedModelId);
  const activeModelId =
    resolvedSelection?.id ?? resolveModelOption(catalog.models, catalog.defaultModelId)?.id ?? '';
  const hasModels = catalog.models.length > 0;

  const context = useContextUsage(sessionId ?? null, Boolean(sessionId));
  const normalizedUsage = normalizeContextUsage(context.usage);
  const contextHasData = hasUsageData(normalizedUsage);
  const contextPercent = computeUsagePercent(normalizedUsage);
  const contextPercentLabel = `${Math.round(contextPercent)}%`;
  const contextAriaLabel = `${contextPercentLabel} context used. Show context usage`;

  useEffect(() => {
    if (!modelMenuOpen && !contextOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setModelMenuOpen(false);
        setContextOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModelMenuOpen(false);
        setContextOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [modelMenuOpen, contextOpen]);

  const toggleModelMenu = () => {
    const next = !modelMenuOpen;
    setModelMenuOpen(next);
    if (next) setContextOpen(false);
  };

  const toggleContextPopover = () => {
    const next = !contextOpen;
    setContextOpen(next);
    if (next) {
      setModelMenuOpen(false);
      void context.refresh();
    }
  };

  const handleSelectModel = (modelId: string) => {
    setOptimisticModelId(modelId);
    setModelMenuOpen(false);
    modelButtonRef.current?.focus();
    onSelectModel?.(modelId);
  };

  const handleOpenModelSettings = () => {
    setModelMenuOpen(false);
    onOpenModelSettings?.();
  };

  const indicatorStatus = busy ? INDICATOR_STATUSES[status] ?? 'tool' : 'idle';
  const indicatorLabel = label.replace(/…$/, '');
  const dotTone = STATUS_DOT_TONES[status] ?? (busy ? 'bg-accent-emphasis' : 'bg-neutral-emphasis');
  const emptyMenuMessage = catalog.loading ? 'Loading models…' : 'No models configured';

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      aria-busy={busy || undefined}
      data-testid="conversation-status-bar"
      data-status={status}
      className={`${ROOT_CLASS} ${className ?? ''}`.trim()}
    >
      <span data-testid="conversation-status-dot" aria-hidden="true" className={`${DOT_CLASS} ${dotTone}`} />
      {indicatorStatus !== 'idle' ? (
        <StreamingIndicator status={indicatorStatus} label={indicatorLabel} className="shrink-0" />
      ) : null}
      <span
        data-testid="conversation-status-label"
        title={sessionTitle || undefined}
        className={busy ? 'sr-only' : 'min-w-0 truncate text-muted'}
      >
        {label}
      </span>
      <span className="relative inline-flex min-w-0">
        <button
          type="button"
          ref={modelButtonRef}
          data-testid="conversation-status-model-button"
          aria-haspopup="menu"
          aria-expanded={modelMenuOpen}
          aria-controls={modelMenuOpen ? modelMenuId : undefined}
          aria-label={`Model: ${modelLabel}`}
          title={modelLabel}
          onClick={toggleModelMenu}
          className={BUTTON_CLASS}
        >
          <span data-testid="conversation-status-model" className="min-w-0 truncate">
            {modelLabel}
          </span>
          <ChevronGlyph />
        </button>
        {modelMenuOpen ? (
          <div
            id={modelMenuId}
            role="menu"
            aria-label="Model"
            data-testid="conversation-status-model-menu"
            className={POPOVER_CLASS}
          >
            <div className="mx-2 flex flex-col">
              {hasModels ? (
                catalog.models.map((option) => {
                  const checked = option.id === activeModelId;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={checked}
                      data-testid="conversation-status-model-option"
                      data-model-id={option.id}
                      title={option.description ?? option.label}
                      onClick={() => handleSelectModel(option.id)}
                      className={USAGE_ACTION_ROW_CLASS}
                    >
                      <span aria-hidden="true" className="w-4 shrink-0 text-default">
                        {checked ? '✓' : ''}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {option.providerName ? (
                        <span className="shrink-0 text-muted">{option.providerName}</span>
                      ) : null}
                    </button>
                  );
                })
              ) : (
                <p role="status" aria-busy={catalog.loading || undefined} className="px-2 py-1 text-body-small text-muted">
                  {emptyMenuMessage}
                </p>
              )}
              {!hasModels && !catalog.loading && onOpenModelSettings ? (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="conversation-status-open-model-settings"
                  onClick={handleOpenModelSettings}
                  className={USAGE_ACTION_ROW_CLASS}
                >
                  <span className="min-w-0 flex-1 truncate">Open Settings → Model providers</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </span>
      <span data-testid="conversation-status-mode" className="shrink-0 text-muted">
        {resolvedModeLabel}
      </span>
      {sessionId ? (
        <span className="relative inline-flex">
          <button
            type="button"
            ref={ringRef}
            data-testid="status-context-ring"
            aria-label={contextAriaLabel}
            aria-haspopup="dialog"
            aria-expanded={contextOpen}
            aria-controls={contextOpen ? contextPopoverId : undefined}
            title={contextAriaLabel}
            data-popup-open={contextOpen ? '' : undefined}
            onClick={toggleContextPopover}
            className={TRIGGER_CLASS}
          >
            <ContextRingGlyph percent={contextPercent} />
          </button>
          {contextOpen ? (
            <div
              id={contextPopoverId}
              role="dialog"
              aria-label="Context usage"
              tabIndex={-1}
              data-testid="status-context-popover"
              className={`${POPOVER_CLASS} ${contextHasData ? POPOVER_WIDE_CLASS : POPOVER_NARROW_CLASS}`}
            >
              <div className="mx-2 flex flex-col">
                {context.error ? (
                  <div role="status" className="flex flex-col gap-1 px-1 py-2">
                    <p data-testid="status-context-error" className="text-body-small text-muted">
                      Context usage unavailable
                    </p>
                    <button
                      type="button"
                      data-testid="status-context-retry"
                      onClick={() => void context.refresh()}
                      className={USAGE_ACTION_ROW_CLASS}
                    >
                      Retry
                    </button>
                  </div>
                ) : normalizedUsage && contextHasData ? (
                  <UsageSummary usage={normalizedUsage} className="!gap-y-0 divide-y divide-subtle [&>div]:px-1 [&>div]:py-2" />
                ) : context.loading ? (
                  <p role="status" aria-busy="true" className="px-1 py-2 text-body-small text-muted">
                    Loading context usage…
                  </p>
                ) : (
                  <div role="status" className="flex flex-col gap-1 px-1 py-2">
                    <p data-testid="status-context-error" className="text-body-small text-muted">
                      Context usage unavailable
                    </p>
                    <button
                      type="button"
                      data-testid="status-context-retry"
                      onClick={() => void context.refresh()}
                      className={USAGE_ACTION_ROW_CLASS}
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </span>
      ) : null}
      {elapsedLabel ? (
        <span
          data-testid="conversation-status-elapsed"
          title={`Elapsed ${elapsedLabel}`}
          className="shrink-0 tabular-nums text-muted"
        >
          {elapsedLabel}
        </span>
      ) : null}
      {showStop || showRetry ? (
        <span className="ml-auto flex shrink-0 items-center gap-2">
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
