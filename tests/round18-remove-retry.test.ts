import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConversationStatusBar } from '../frontend/src/features/conversation/ConversationStatusBar';

const STATUS_BAR_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationStatusBar.tsx', import.meta.url),
);
const ERROR_ROW_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationErrorRow.tsx', import.meta.url),
);
const TIMELINE_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationTimeline.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function renderStatusBar(extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    createElement(ConversationStatusBar, {
      status: 'idle',
      sessionId: 'session-1',
      mode: 'interactive',
      ...extra,
    }),
  );
}

describe('R18-08 remove status bar Retry', () => {
  const source = readSource(STATUS_BAR_PATH);

  it('no longer renders the conversation-status-retry button', () => {
    expect(source).not.toContain('conversation-status-retry');
    expect(source).not.toContain('RETRYABLE_STATUSES');
    expect(source).not.toContain('showRetry');
  });

  it('keeps onRetry optional for existing callers without rendering text', () => {
    expect(source).toContain('onRetry?: () => void');
  });

  it('shows only the Failed dot and label for failed status even when onRetry is passed', () => {
    for (const status of ['error', 'failed', 'stopped', 'cancelled', 'canceled', 'interrupted']) {
      const html = renderStatusBar({ status, onRetry: () => undefined });
      expect(html).toContain('data-testid="conversation-status-bar"');
      expect(html).toContain('data-testid="conversation-status-dot"');
      expect(html).not.toContain('conversation-status-retry');
      expect(html).not.toContain('>Retry<');
    }
  });

  it('still renders Stop while busy', () => {
    const html = renderStatusBar({ status: 'working', running: true, onStop: () => undefined });
    expect(html).toContain('data-testid="conversation-status-stop"');
    expect(html).not.toContain('conversation-status-retry');
  });

  it('keeps the Retry inside failed message rows', () => {
    const timeline = readSource(TIMELINE_PATH);
    expect(timeline).toMatch(/function RetryButton\b/);
    const errorRow = readSource(ERROR_ROW_PATH);
    expect(errorRow).toContain('conversation-error-retry-button');
  });
});
