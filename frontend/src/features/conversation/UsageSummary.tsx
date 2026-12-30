import { useId, useState } from 'react';

export interface ConversationUsage {
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  contextTokens?: number;
  contextLimit?: number;
  contextWindow?: number;
  percentage?: number;
  systemTokens?: number;
  toolDefinitionsTokens?: number;
  systemToolsTokens?: number;
  mcpToolsTokens?: number;
  conversationTokens?: number;
  bufferTokens?: number;
  inputTokenLimit?: number;
}

export interface UsageSummaryProps {
  usage: ConversationUsage;
  className?: string;
}

interface ContextSegment {
  key: string;
  label: string;
  tokens: number;
  percent: number;
  tokensLabel: string;
  colorClassName: string;
  highlightColorClassName?: string;
}

const ROOT_CLASS = 'flex min-w-0 flex-col gap-1 text-body-small leading-body-small text-muted';

const TRIGGER_CLASS =
  'inline-flex min-w-0 items-center gap-2 rounded-medium border border-muted bg-default px-2 py-0.5 text-left text-body-small text-default transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const SEGMENT_LIST: ReadonlyArray<{
  key: string;
  label: string;
  colorClassName: string;
  highlightColorClassName?: string;
  select: (usage: ConversationUsage, limit: number) => number | undefined;
}> = [
  {
    key: 'system',
    label: 'System prompt',
    colorClassName: 'bg-accent-emphasis',
    select: (usage) => usage.systemTokens,
  },
  {
    key: 'system-tools',
    label: 'System tools',
    colorClassName: 'bg-done-emphasis',
    select: (usage) =>
      usage.toolDefinitionsTokens === undefined
        ? usage.systemToolsTokens
        : Math.max(usage.toolDefinitionsTokens - (usage.mcpToolsTokens ?? 0), 0),
  },
  {
    key: 'mcp-tools',
    label: 'MCP tools',
    colorClassName: 'bg-sponsors-emphasis',
    select: (usage) => usage.mcpToolsTokens,
  },
  {
    key: 'messages',
    label: 'Messages',
    colorClassName: 'bg-success-emphasis',
    select: (usage) => usage.conversationTokens,
  },
  {
    key: 'free-space',
    label: 'Free space',
    colorClassName: 'bg-neutral-muted',
    highlightColorClassName: 'bg-neutral-emphasis',
    select: (usage, limit) => {
      if (usage.contextTokens === undefined) return undefined;
      const buffer = usage.bufferTokens ?? 0;
      const inputLimit = usage.inputTokenLimit ?? usage.contextLimit ?? limit;
      return Math.max(limit - usage.contextTokens - buffer - Math.max(limit - inputLimit, 0), 0);
    },
  },
  {
    key: 'buffer',
    label: 'Buffer',
    colorClassName: 'bg-neutral-muted',
    highlightColorClassName: 'bg-neutral-emphasis',
    select: (usage) => {
      if (usage.bufferTokens === undefined) return undefined;
      const limit = usage.contextLimit ?? usage.contextWindow ?? 0;
      const inputLimit = usage.inputTokenLimit ?? usage.contextLimit ?? limit;
      return usage.bufferTokens + Math.max(limit - inputLimit, 0);
    },
  },
];

export function formatTokenCount(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  if (tokens >= 999_950_000) return `${(tokens / 1e9).toFixed(1)}B`;
  if (tokens >= 999_500) return `${(tokens / 1e6).toFixed(1)}M`;
  if (tokens >= 1000) return `${(tokens / 1e3).toFixed(1)}K`;
  return String(tokens);
}

export function formatContextLimit(limit: number | undefined): string | null {
  if (limit === undefined || !Number.isFinite(limit) || limit <= 0) return null;
  if (limit >= 950_000 && limit < 1e6) return '1M';
  if (limit >= 1e6) {
    const millions = limit / 1e6;
    return `${millions % 1 === 0 ? millions.toFixed(0) : millions.toFixed(1)}M`;
  }
  return limit >= 1000 ? `${Math.round(limit / 1000).toLocaleString()}K` : `${limit}`;
}

export function formatUsagePercent(percent: number): string {
  if (!Number.isFinite(percent) || percent <= 0) return '0%';
  if (percent > 0 && percent < 1) return '<1%';
  return `${Math.round(percent)}%`;
}

export function usagePercentToneClass(percent: number): string {
  if (percent > 90) return 'text-danger';
  if (percent > 75) return 'text-attention';
  return 'text-success';
}

function buildSegments(usage: ConversationUsage, limit: number): ContextSegment[] {
  if (limit <= 0) return [];
  const segments: ContextSegment[] = [];
  for (const definition of SEGMENT_LIST) {
    const tokens = definition.select(usage, limit);
    if (tokens === undefined || !Number.isFinite(tokens) || tokens <= 0) continue;
    segments.push({
      key: definition.key,
      label: definition.label,
      tokens,
      percent: (tokens / limit) * 100,
      tokensLabel: formatTokenCount(tokens),
      colorClassName: definition.colorClassName,
      highlightColorClassName: definition.highlightColorClassName,
    });
  }
  return segments;
}

function hasTokenBreakdown(usage: ConversationUsage): boolean {
  return (
    (usage.inputTokens !== undefined && usage.inputTokens > 0) ||
    (usage.outputTokens !== undefined && usage.outputTokens > 0) ||
    (usage.cachedTokens !== undefined && usage.cachedTokens > 0) ||
    (usage.reasoningTokens !== undefined && usage.reasoningTokens > 0)
  );
}

function hasAnyUsage(usage: ConversationUsage): boolean {
  return (
    hasTokenBreakdown(usage) ||
    (usage.contextTokens !== undefined && usage.contextTokens > 0) ||
    (usage.contextLimit !== undefined && usage.contextLimit > 0) ||
    (usage.contextWindow !== undefined && usage.contextWindow > 0)
  );
}

export function UsageSummary({ usage, className }: UsageSummaryProps) {
  const [expanded, setExpanded] = useState(false);
  const breakdownId = useId();

  if (!hasAnyUsage(usage)) return null;

  const limit = usage.contextLimit ?? usage.contextWindow ?? 0;
  const contextTokens = usage.contextTokens ?? 0;
  const computedPercent = limit > 0 ? (contextTokens / limit) * 100 : 0;
  const rawPercent = usage.percentage ?? computedPercent;
  const percent = Number.isFinite(rawPercent) ? rawPercent : 0;
  const percentLabel = formatUsagePercent(percent);
  const limitLabel = formatContextLimit(limit) ?? formatTokenCount(limit);
  const toneClass = usagePercentToneClass(percent);
  const segments = buildSegments(usage, limit);
  const hasContext = limit > 0;
  const canExpand = hasContext || hasTokenBreakdown(usage);
  const toggleLabel = `${percentLabel} of ${limitLabel} context used. Toggle breakdown`;

  const tokens = hasTokenBreakdown(usage) ? (
    <div className="flex flex-col gap-0.5" data-testid="usage-tokens">
      <span className="text-caption text-muted">Tokens</span>
      <span className="flex flex-wrap items-center gap-x-1" title="Sent to model">
        <span className="sr-only">Sent to model</span>
        <span className="tabular-nums text-default">{formatTokenCount(usage.inputTokens ?? 0)}</span>
        {usage.cachedTokens !== undefined && usage.cachedTokens > 0 ? (
          <span className="whitespace-nowrap text-muted">({formatTokenCount(usage.cachedTokens)} cached)</span>
        ) : null}
      </span>
      <span className="flex flex-wrap items-center gap-x-1" title="Received from model">
        <span className="sr-only">Received from model</span>
        <span className="tabular-nums text-default">{formatTokenCount(usage.outputTokens ?? 0)}</span>
        {usage.reasoningTokens !== undefined && usage.reasoningTokens > 0 ? (
          <span className="whitespace-nowrap text-muted">({formatTokenCount(usage.reasoningTokens)} reasoning)</span>
        ) : null}
      </span>
    </div>
  ) : null;

  return (
    <div data-testid="conversation-usage-summary" className={`${ROOT_CLASS} ${className ?? ''}`.trim()}>
      <div className="flex min-w-0 items-center gap-2">
        {canExpand ? (
          <button
            type="button"
            data-testid="usage-context-toggle"
            aria-expanded={expanded}
            aria-controls={breakdownId}
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={() => setExpanded((value) => !value)}
            className={TRIGGER_CLASS}
          >
            <span className="shrink-0 text-muted">Context</span>
            <span className={`shrink-0 tabular-nums ${toneClass}`} data-testid="usage-context-percent">
              {percentLabel} of context
            </span>
            {hasContext ? <span className="shrink-0 tabular-nums text-muted">({limitLabel})</span> : null}
          </button>
        ) : (
          <span className="inline-flex min-w-0 items-center gap-2 text-body-small text-muted">
            <span>Context</span>
            <span className={`tabular-nums ${toneClass}`} data-testid="usage-context-percent">
              {percentLabel} of context
            </span>
          </span>
        )}
      </div>
      {expanded && canExpand ? (
        <div
          id={breakdownId}
          data-testid="usage-context-breakdown"
          className="flex flex-col gap-2 rounded-medium border border-muted bg-default p-2"
        >
          {hasContext ? (
            <div className="flex flex-col gap-1" data-testid="usage-context-row">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Context</span>
                <span className="flex items-center gap-2 tabular-nums">
                  <span className={toneClass}>{percentLabel}</span>
                  <span className="text-muted">{limitLabel}</span>
                </span>
              </div>
              {segments.length > 0 ? (
                <>
                  <span aria-hidden="true" className="flex h-6 w-full items-center">
                    <span className="flex h-1.5 w-full items-stretch rounded-full bg-neutral-muted">
                      {segments.map((segment) => (
                        <span
                          key={segment.key}
                          className="relative flex border-r border-[color:var(--background-color-default)] last:border-r-0"
                          style={{ width: `${segment.percent}%` }}
                        >
                          <span className={`min-w-0 flex-1 rounded-[inherit] ${segment.colorClassName}`} />
                        </span>
                      ))}
                    </span>
                  </span>
                  <div role="group" aria-label="Context usage breakdown" className="flex flex-col gap-0.5">
                    {segments.map((segment) => (
                      <div
                        key={segment.key}
                        role="group"
                        aria-label={`${segment.label}, ${formatUsagePercent(segment.percent)}, ${segment.tokensLabel}`}
                        className="flex items-center gap-1 px-0.5 py-[3px] text-caption text-muted"
                      >
                        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${segment.colorClassName}`} />
                        <span className="min-w-0 truncate">{segment.label}</span>
                        <span className="shrink-0 tabular-nums">{formatUsagePercent(segment.percent)}</span>
                        <span className="ml-auto shrink-0 tabular-nums">{segment.tokensLabel}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <span className="text-caption text-muted">
                  Used {percentLabel} of {limitLabel}
                </span>
              )}
            </div>
          ) : null}
          {tokens}
        </div>
      ) : null}
    </div>
  );
}

export default UsageSummary;
