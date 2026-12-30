import { useCallback, useId, useRef, useState, type KeyboardEvent } from 'react';

// Original bundle: composer-DIv7Hazy.js Fh (token/context footer block),
// Oh/wh (collapsible context meter + breakdown), Ah/jh (token lines), Nh/Ph (segments).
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

const DEFAULT_CONTAINER_CLASS = 'flex flex-col gap-y-2 border-t border-muted px-4 py-2';
const ROW_CLASS = 'grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-2';
const ROW_LABEL_CLASS = 'flex min-h-6 items-center whitespace-nowrap text-body-small text-muted';
const ROW_VALUE_CLASS = 'flex min-w-0 flex-col gap-y-0.5 text-body-small text-default';

// Original Lh is reused by the context popover's "Compact conversation" row.
export const USAGE_ACTION_ROW_CLASS =
  '-mx-1 flex min-h-8 w-[calc(100%+0.5rem)] items-center rounded-medium px-2 py-1.5 text-left text-body-small text-default transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent';

function selectBufferTokens(usage: ConversationUsage, limit: number): number | undefined {
  if (usage.bufferTokens === undefined) return undefined;
  const inputLimit = usage.inputTokenLimit ?? usage.contextLimit ?? limit;
  return usage.bufferTokens + Math.max(limit - inputLimit, 0);
}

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
        ? undefined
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
      const buffer = selectBufferTokens(usage, limit);
      if (buffer === undefined) return undefined;
      return Math.max(limit - (usage.contextTokens ?? 0) - buffer, 0);
    },
  },
  {
    key: 'buffer',
    label: 'Buffer',
    colorClassName: 'bg-neutral-muted',
    highlightColorClassName: 'bg-neutral-emphasis',
    select: selectBufferTokens,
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

export function formatCacheHitRate(inputTokens: number | undefined, cachedTokens: number | undefined): string | null {
  const input = inputTokens ?? 0;
  const cached = cachedTokens ?? 0;
  if (!Number.isFinite(input) || !Number.isFinite(cached) || input <= 0 || cached <= 0) return null;
  const rate = Math.max(0, Math.min(100, (cached / input) * 100));
  return `${rate.toFixed(1)}%`;
}

export function formatCacheHitLabel(inputTokens: number | undefined, cachedTokens: number | undefined): string | null {
  const rate = formatCacheHitRate(inputTokens, cachedTokens);
  return rate === null ? null : `Cache hit ${rate}`;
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
    (usage.inputTokens ?? 0) > 0 ||
    (usage.outputTokens ?? 0) > 0 ||
    (usage.cachedTokens ?? 0) > 0 ||
    (usage.reasoningTokens ?? 0) > 0
  );
}

function TokenLine({
  direction,
  total,
  subset,
}: {
  direction: 'input' | 'output';
  total: number;
  subset: number;
}) {
  const isInput = direction === 'input';
  const label = isInput ? 'Sent to model' : 'Received from model';
  const subsetLabel = isInput ? 'cached' : 'reasoning';
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1" title={label}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="shrink-0 text-muted">
        {isInput ? '↑' : '↓'}
      </span>
      <span className="shrink-0 tabular-nums">{formatTokenCount(total)}</span>
      <span className="whitespace-nowrap text-muted">
        ({formatTokenCount(subset)} {subsetLabel})
      </span>
    </span>
  );
}

interface BreakdownProps {
  segments: ContextSegment[];
  activeKey: string | null;
  onActiveKeyChange: (key: string | null) => void;
  onInputModeChange: (mode: 'pointer' | 'keyboard') => void;
  onFocusedKeyChange: (key: string | null) => void;
}

function ContextBreakdown({
  segments,
  activeKey,
  onActiveKeyChange,
  onInputModeChange,
  onFocusedKeyChange,
}: BreakdownProps) {
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [tabStopKey, setTabStopKey] = useState<string | null>(null);

  const setFocus = useCallback(
    (key: string | null) => {
      setFocusedKey(key);
      onFocusedKeyChange(key);
    },
    [onFocusedKeyChange],
  );

  const focusRow = (key: string) => {
    const node = rowRefs.current.get(key);
    if (!node) return;
    setFocus(key);
    setTabStopKey(key);
    onInputModeChange('keyboard');
    node.focus();
  };

  const handleRowKeyDown = (event: KeyboardEvent<HTMLDivElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    let nextIndex = -1;
    if (event.key === 'ArrowDown') nextIndex = Math.min(index + 1, segments.length - 1);
    else if (event.key === 'ArrowUp') nextIndex = Math.max(index - 1, 0);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = segments.length - 1;
    if (nextIndex < 0 || nextIndex === index) return;
    const nextKey = segments[nextIndex]?.key;
    if (!nextKey) return;
    event.preventDefault();
    focusRow(nextKey);
  };

  const resolvedTabStop = tabStopKey && segments.some((segment) => segment.key === tabStopKey) ? tabStopKey : null;

  return (
    <div role="group" aria-label="Context usage breakdown" className="-mx-1 mt-1.5 -my-[3px] flex flex-col">
      {segments.map((segment, index) => {
        const highlighted = activeKey === segment.key;
        const dimmed = activeKey !== null && !highlighted;
        const color = highlighted
          ? (segment.highlightColorClassName ?? segment.colorClassName)
          : segment.colorClassName;
        return (
          <div
            key={segment.key}
            ref={(node) => {
              if (node) rowRefs.current.set(segment.key, node);
              else rowRefs.current.delete(segment.key);
            }}
            role="group"
            aria-label={`${segment.label}, ${formatUsagePercent(segment.percent)}, ${segment.tokensLabel} (${index + 1} of ${segments.length})`}
            data-context-breakdown-row=""
            tabIndex={resolvedTabStop === null || resolvedTabStop === segment.key ? 0 : -1}
            data-roving-focused={focusedKey === segment.key ? 'true' : undefined}
            onMouseEnter={() => {
              onActiveKeyChange(segment.key);
              onInputModeChange('pointer');
            }}
            onMouseLeave={() => onActiveKeyChange(null)}
            onPointerDown={() => {
              setFocus(null);
              onInputModeChange('pointer');
            }}
            onFocus={() => {
              setFocus(segment.key);
              setTabStopKey(segment.key);
              onInputModeChange('keyboard');
            }}
            onBlur={() => setFocus(null)}
            onKeyDown={(event) => handleRowKeyDown(event, index)}
            className={`flex min-h-6 min-w-0 items-center gap-x-2 rounded-small px-1 py-[3px] text-caption outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default data-[roving-focused=true]:outline-solid data-[roving-focused=true]:outline-2 data-[roving-focused=true]:-outline-offset-1 data-[roving-focused=true]:outline-focus-default ${highlighted ? 'bg-control-transparent-hover text-default' : 'text-muted'}`}
          >
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full transition-opacity ${color}${dimmed ? ' opacity-30' : ''}`}
            />
            <span aria-hidden="true" className="min-w-0 flex-1 whitespace-nowrap">
              {segment.label}
            </span>
            <span aria-hidden="true" className="w-10 shrink-0 text-right tabular-nums">
              {formatUsagePercent(segment.percent)}
            </span>
            <span aria-hidden="true" className="w-14 shrink-0 text-right tabular-nums">
              {segment.tokensLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function UsageSummary({ usage, className }: UsageSummaryProps) {
  const [expanded, setExpanded] = useState(false);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [keyboardKey, setKeyboardKey] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<'pointer' | 'keyboard'>('pointer');
  const breakdownId = useId();
  const rowContainerRef = useRef<HTMLDivElement>(null);
  const containerClass = className ?? DEFAULT_CONTAINER_CLASS;

  const limit = usage.contextLimit ?? usage.contextWindow ?? 0;
  const contextTokens = usage.contextTokens ?? 0;
  const hasContext = limit > 0;
  const hasTokens = hasTokenBreakdown(usage);

  if (!hasTokens && !hasContext) return null;

  const percent = hasContext ? Math.round((contextTokens / limit) * 100) : 0;
  const cacheHitLabel = formatCacheHitLabel(usage.inputTokens, usage.cachedTokens);
  const percentLabel = `${Number.isFinite(percent) ? percent : 0}%`;
  const limitLabel = formatContextLimit(limit) ?? formatTokenCount(limit);
  const segments = hasContext ? buildSegments(usage, limit) : [];
  const segmentKeys = new Set(segments.map((segment) => segment.key));

  const orderedKeys = inputMode === 'pointer' ? [hoveredKey, keyboardKey] : [keyboardKey, hoveredKey];
  const activeKey = orderedKeys.find((key): key is string => key !== null && segmentKeys.has(key)) ?? null;

  const segmentColor = (segment: ContextSegment) => {
    const base =
      activeKey === segment.key ? (segment.highlightColorClassName ?? segment.colorClassName) : segment.colorClassName;
    return `${base}${activeKey !== null && activeKey !== segment.key ? ' opacity-30' : ''}`;
  };

  const handleActiveKeyChange = (key: string | null) => {
    if (inputMode === 'keyboard') setKeyboardKey(key);
    else setHoveredKey(key);
  };

  return (
    <div data-testid="conversation-usage-summary" className={`min-w-0 ${containerClass}`.trim()}>
      {hasTokens ? (
        <div className={ROW_CLASS} data-testid="usage-tokens">
          <dt className={ROW_LABEL_CLASS}>Tokens</dt>
          <dd className={ROW_VALUE_CLASS}>
            <TokenLine direction="input" total={usage.inputTokens ?? 0} subset={usage.cachedTokens ?? 0} />
            <TokenLine direction="output" total={usage.outputTokens ?? 0} subset={usage.reasoningTokens ?? 0} />
            {cacheHitLabel ? (
              <span className="truncate text-caption text-muted" data-testid="usage-cache-hit">
                {cacheHitLabel}
              </span>
            ) : null}
          </dd>
        </div>
      ) : null}
      {hasContext ? (
        <div ref={rowContainerRef} className={ROW_CLASS} data-testid="usage-context-row">
          <dt className={ROW_LABEL_CLASS}>Context</dt>
          <dd className={ROW_VALUE_CLASS}>
            {segments.length > 0 ? (
              <>
                <button
                  type="button"
                  data-testid="usage-context-toggle"
                  aria-expanded={expanded}
                  aria-controls={breakdownId}
                  aria-label={`${percentLabel} of ${limitLabel} context used. Toggle breakdown${
                    expanded ? ' Use Down arrow to explore the breakdown.' : ''
                  }`}
                  onClick={() => {
                    setExpanded((value) => !value);
                    setHoveredKey(null);
                    setKeyboardKey(null);
                  }}
                  onKeyDown={(event) => {
                    if (
                      !expanded ||
                      event.key !== 'ArrowDown' ||
                      event.altKey ||
                      event.ctrlKey ||
                      event.metaKey ||
                      event.shiftKey
                    ) {
                      return;
                    }
                    const firstRow = rowContainerRef.current?.querySelector<HTMLElement>('[data-context-breakdown-row]');
                    if (firstRow) {
                      event.preventDefault();
                      firstRow.focus();
                    }
                  }}
                  className="-mx-1 flex w-[calc(100%+0.5rem)] flex-col rounded-medium px-1 pb-0.5 text-left transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                >
                  <span aria-hidden="true" className="flex h-6 w-full items-center">
                    <span className="flex h-1.5 w-full items-stretch rounded-full bg-neutral-muted">
                      {segments.map((segment) => (
                        <span
                          key={segment.key}
                          className={`relative flex border-r border-[color:var(--background-color-default)] transition-[width] duration-200 ease-out first:rounded-l-full last:rounded-r-full last:border-r-0 ${segment.percent > 0 ? 'min-w-0.5' : ''}`}
                          style={{ width: `${segment.percent}%` }}
                        >
                          <span
                            className={`min-w-0 flex-1 rounded-[inherit] transition-opacity duration-200 ease-out ${segmentColor(segment)}`}
                          />
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-x-2 text-body-ui text-default">
                    <span className="tabular-nums">{percentLabel}</span>
                    <span className="shrink-0 tabular-nums text-muted">{limitLabel}</span>
                  </span>
                </button>
                {expanded ? (
                  <div id={breakdownId} data-testid="usage-context-breakdown" className="flex min-w-0 flex-col">
                    <ContextBreakdown
                      segments={segments}
                      activeKey={activeKey}
                      onActiveKeyChange={handleActiveKeyChange}
                      onInputModeChange={setInputMode}
                      onFocusedKeyChange={setKeyboardKey}
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <span className="text-body-ui text-default">
                Used {percentLabel} of {limitLabel}
              </span>
            )}
          </dd>
        </div>
      ) : null}
    </div>
  );
}

export default UsageSummary;
