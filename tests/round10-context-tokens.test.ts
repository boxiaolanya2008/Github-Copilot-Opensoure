import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  formatCacheHitLabel,
  formatCacheHitRate,
  formatTokenCount,
} from '../frontend/src/features/conversation/UsageSummary';

const USAGE_SUMMARY_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/UsageSummary.tsx', import.meta.url),
);
const CONTEXT_MENU_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/ComposerContextMenu.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const usageSource = readSource(USAGE_SUMMARY_PATH);
const menuSource = readSource(CONTEXT_MENU_PATH);

describe('round-10 context tokens formatting', () => {
  it('formats cache hit rate as a one-decimal percentage', () => {
    expect(formatCacheHitRate(18_300_000, 19_000_000)).toBe('96.3%');
    expect(formatCacheHitRate(0, 1000)).toBe('0.0%');
    expect(formatCacheHitRate(500, 500)).toBe('100.0%');
    expect(formatCacheHitLabel(18_300_000, 19_000_000)).toBe('Cache hit 96.3%');
  });

  it('falls back to an em dash when input tokens are missing or zero', () => {
    expect(formatCacheHitRate(0, 0)).toBe('—');
    expect(formatCacheHitRate(100, 0)).toBe('—');
    expect(formatCacheHitRate(100, undefined)).toBe('—');
    expect(formatCacheHitRate(undefined, undefined)).toBe('—');
    expect(formatCacheHitRate(Number.NaN, 100)).toBe('—');
    expect(formatCacheHitLabel(undefined, undefined)).toBe('Cache hit —');
  });

  it('keeps the existing token count formatter behavior', () => {
    expect(formatTokenCount(0)).toBe('0');
    expect(formatTokenCount(19_000_000)).toBe('19.0M');
    expect(formatTokenCount(18_300_000)).toBe('18.3M');
    expect(formatTokenCount(95_500)).toBe('95.5K');
    expect(formatTokenCount(49_000)).toBe('49.0K');
  });
});

describe('round-10 UsageSummary Tokens block contract', () => {
  it('renders the Tokens label and both token lines with cached/reasoning subsets', () => {
    expect(usageSource).toContain('data-testid="usage-tokens"');
    expect(usageSource).toMatch(/<dt className=\{ROW_LABEL_CLASS\}>Tokens<\/dt>/);
    expect(usageSource).toMatch(/<TokenLine direction="input" total=\{usage\.inputTokens \?\? 0\} subset=\{usage\.cachedTokens \?\? 0\} \/>/);
    expect(usageSource).toMatch(/<TokenLine direction="output" total=\{usage\.outputTokens \?\? 0\} subset=\{usage\.reasoningTokens \?\? 0\} \/>/);
    expect(usageSource).toContain("isInput ? '↑' : '↓'");
    expect(usageSource).toContain("{formatTokenCount(subset)} {subsetLabel}");
    expect(usageSource).toContain("const subsetLabel = isInput ? 'cached' : 'reasoning';");
  });

  it('renders the cache hit rate line in the Tokens block', () => {
    expect(usageSource).toContain('data-testid="usage-cache-hit"');
    expect(usageSource).toContain('formatCacheHitLabel(usage.cachedTokens, usage.inputTokens)');
    expect(usageSource).toMatch(/export function formatCacheHitRate\b/);
    expect(usageSource).toMatch(/export function formatCacheHitLabel\b/);
  });

  it('keeps Tokens and Context on the same aligned label/value grid', () => {
    expect(usageSource).toMatch(/const ROW_CLASS = 'grid grid-cols-\[4\.25rem_minmax\(0,1fr\)\] items-start gap-x-2'/);
    expect(usageSource).toContain('<div className={ROW_CLASS} data-testid="usage-tokens">');
    expect(usageSource).toContain('<div ref={rowContainerRef} className={ROW_CLASS} data-testid="usage-context-row">');
    expect(usageSource).toMatch(/<dt className=\{ROW_LABEL_CLASS\}>Context<\/dt>/);
    expect(usageSource).not.toContain('@min-[20rem]');
  });

  it('right-aligns breakdown percentages and token counts', () => {
    expect(usageSource).toMatch(/w-10 shrink-0 text-right tabular-nums[\s\S]*?formatUsagePercent\(segment\.percent\)/);
    expect(usageSource).toMatch(/w-14 shrink-0 text-right tabular-nums[\s\S]*?segment\.tokensLabel/);
    expect(usageSource).toMatch(/min-w-0 flex-1 truncate[\s\S]*?segment\.label/);
  });

  it('preserves existing props and exports used by callers', () => {
    expect(usageSource).toMatch(/export interface UsageSummaryProps\b/);
    expect(usageSource).toMatch(/usage: ConversationUsage;/);
    expect(usageSource).toMatch(/className\?: string;/);
    expect(usageSource).toMatch(/export const USAGE_ACTION_ROW_CLASS\b/);
    expect(usageSource).toMatch(/export function UsageSummary\b/);
    expect(usageSource).toMatch(/export default UsageSummary;/);
  });
});

describe('round-10 context popover data plumbing', () => {
  it('keeps token totals normalized from snapshot and flat fields', () => {
    expect(menuSource).toMatch(/inputTokens = pick\(tokens\?\.totalInputTokens, raw\.inputTokens, raw\.totalInputTokens\)/);
    expect(menuSource).toMatch(/outputTokens = pick\(tokens\?\.totalOutputTokens, raw\.outputTokens, raw\.totalOutputTokens\)/);
    expect(menuSource).toMatch(/cachedTokens = pick\(tokens\?\.totalCachedTokens, raw\.cachedTokens, raw\.totalCachedTokens\)/);
    expect(menuSource).toMatch(/reasoningTokens = pick\(tokens\?\.totalReasoningTokens, raw\.reasoningTokens, raw\.totalReasoningTokens\)/);
  });

  it('uses tighter popover padding so labels sit at the popover inset', () => {
    expect(menuSource).toContain('<div className="mx-1 flex flex-col divide-y divide-subtle">');
    expect(menuSource).toContain('<UsageSummary');
  });
});
