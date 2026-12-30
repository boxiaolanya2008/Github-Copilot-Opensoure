import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const USAGE_SUMMARY_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/UsageSummary.tsx', import.meta.url),
);
const STATUS_BAR_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationStatusBar.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const usageSource = readSource(USAGE_SUMMARY_PATH);
const statusSource = readSource(STATUS_BAR_PATH);

describe('round-18 context popover spacing (figure 48)', () => {
  it('narrows the label column so the Context label sits close to the progress bar', () => {
    const rowClass = usageSource.match(/const ROW_CLASS = '([^']*)'/)?.[1] ?? '';
    expect(rowClass).toContain('grid-cols-[4.5rem_minmax(0,1fr)]');
    expect(rowClass).toContain('gap-x-2');
    expect(rowClass).not.toContain('6.5rem');
    expect(rowClass).not.toContain('gap-x-3');
  });

  it('keeps both Tokens and Context rows on the same compact label/value grid', () => {
    expect(usageSource).toContain('<div className={ROW_CLASS} data-testid="usage-tokens">');
    expect(usageSource).toContain('<div ref={rowContainerRef} className={ROW_CLASS} data-testid="usage-context-row">');
  });

  it('shows full breakdown labels without truncating them to ellipsis', () => {
    const labelMatch = usageSource.match(/className="([^"]*)"[^>]*>\s*\{segment\.label\}/);
    expect(labelMatch, 'breakdown label span should render segment.label').not.toBeNull();
    expect(labelMatch![1]).toContain('whitespace-nowrap');
    expect(labelMatch![1]).toContain('min-w-0');
    expect(labelMatch![1]).toContain('flex-1');
    expect(labelMatch![1]).not.toContain('truncate');
    for (const label of ['System prompt', 'System tools', 'MCP tools', 'Messages', 'Free space', 'Buffer']) {
      expect(usageSource).toContain(`label: '${label}'`);
    }
  });

  it('right-aligns the breakdown percentage and token columns', () => {
    expect(usageSource).toMatch(/w-10 shrink-0 text-right tabular-nums[\s\S]*?formatUsagePercent\(segment\.percent\)/);
    expect(usageSource).toMatch(/w-14 shrink-0 text-right tabular-nums[\s\S]*?segment\.tokensLabel/);
  });

  it('aligns the breakdown list with the toggle button inset', () => {
    expect(usageSource).toContain('className="-mx-1 mt-1.5 -my-[3px] flex flex-col"');
  });

  it('sizes the status bar context popover to the original 336px width with a viewport cap', () => {
    const wideClass = statusSource.match(/const POPOVER_WIDE_CLASS = '([^']*)'/)?.[1] ?? '';
    expect(wideClass).toContain('!w-[336px]');
    expect(wideClass).toContain('!max-w-[calc(100vw-2rem)]');
    expect(wideClass).not.toContain('w-80');
    expect(statusSource).toContain('`${CONTEXT_POPOVER_CLASS} ${contextHasData ? POPOVER_WIDE_CLASS : POPOVER_NARROW_CLASS}`');
  });

  it('keeps the loading, unavailable and retry states intact', () => {
    expect(statusSource).toContain('Loading context usage…');
    expect(statusSource).toContain('Context usage unavailable');
    expect(statusSource).toContain('data-testid="status-context-retry"');
    expect(statusSource).toContain('data-testid="status-context-ring"');
    expect(statusSource).toContain('data-testid="status-context-popover"');
  });
});
