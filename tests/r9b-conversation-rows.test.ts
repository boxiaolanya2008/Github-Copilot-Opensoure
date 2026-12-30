import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MessageBubble } from '../frontend/src/features/conversation/MessageBubble';
import { normalizeMarkdownSource, MarkdownLite } from '../frontend/src/features/conversation/MarkdownLite';
import { ReasoningActivityRow } from '../frontend/src/features/conversation/ThoughtRow';
import {
  CONVERSATION_ICON_SIZE,
  DEFAULT_CONVERSATION_ICON_SIZE,
  CopyIcon,
  ThoughtBalloonIcon,
} from '../frontend/src/features/conversation/icons';
import {
  formatDurationMs,
  formatThoughtDuration,
  formatTimestamp,
} from '../frontend/src/features/conversation/format';

const CONVERSATION_DIR = fileURLToPath(new URL('../frontend/src/features/conversation/', import.meta.url));

function readConversationSource(name: string): string {
  return readFileSync(`${CONVERSATION_DIR}${name}`, 'utf8').replace(/\r\n/g, '\n');
}

function countMatches(source: string, pattern: RegExp): number {
  return source.match(pattern)?.length ?? 0;
}

describe('R9-B-02 assistant row copy uniqueness', () => {
  it('renders exactly one copy button and one timestamp for an assistant text message', () => {
    const createdAt = '2026-01-01T12:34:00.000Z';
    const html = renderToStaticMarkup(
      createElement(MessageBubble, {
        role: 'assistant',
        content: 'First line\nSecond line',
        messageId: 'assistant-1',
        createdAt,
      }),
    );
    expect(countMatches(html, /aria-label="Copy assistant message"/g)).toBe(1);
    expect(countMatches(html, /<button[^>]*aria-label="Copy assistant message"/g)).toBe(1);
    expect(countMatches(html, /<time\b/g)).toBe(1);
    expect(html).toContain('data-testid="assistant-message-actions"');
    expect(html).toContain(formatTimestamp(createdAt));
    expect(html).not.toContain('message-copy-button');
  });

  it('keeps the user row hover action with a single copy button', () => {
    const html = renderToStaticMarkup(
      createElement(MessageBubble, {
        role: 'user',
        content: 'Hello there',
        messageId: 'user-1',
        createdAt: '2026-01-01T12:34:00.000Z',
      }),
    );
    expect(countMatches(html, /aria-label="Copy user message"/g)).toBe(1);
    expect(html).toContain('data-testid="user-message-actions"');
    expect(html).not.toContain('assistant-message-actions');
  });

  it('does not render an outer copy action in MessageActions or ConversationTimeline', () => {
    const messageActions = readConversationSource('MessageActions.tsx');
    expect(messageActions).not.toContain('CopyIcon');
    expect(messageActions).not.toContain('Copy assistant message');
    expect(messageActions).not.toContain('Copy user message');
    expect(messageActions).not.toContain('message-copy-button');
    expect(messageActions).not.toContain('useClipboard');

    const timeline = readConversationSource('ConversationTimeline.tsx');
    expect(timeline).not.toContain('CopyIcon');
    expect(timeline).not.toContain('CopyButton');
    expect(timeline).not.toContain('Copy assistant message');
    expect(countMatches(timeline, /<MessageBubble\b/g)).toBe(1);

    const bubble = readConversationSource('MessageBubble.tsx');
    expect(countMatches(bubble, /label="Copy assistant message"/g)).toBe(1);
    expect(countMatches(bubble, /label="Copy user message"/g)).toBe(1);
  });

  it('keeps the assistant action row hover/focus visibility classes', () => {
    const bubble = readConversationSource('MessageBubble.tsx');
    expect(bubble).toContain('group-hover/message:opacity-100');
    expect(bubble).toContain('group-focus-within/message:opacity-100');
    expect(bubble).toContain('pointer-events-none opacity-0');
  });
});

describe('R9-B-02 Markdown newline and blank-line normalization', () => {
  it('keeps single newlines as line breaks and collapses runs of blank lines', () => {
    expect(normalizeMarkdownSource('line one\nline two')).toBe('line one\nline two');
    expect(normalizeMarkdownSource('first\n\n\n\nsecond')).toBe('first\n\nsecond');
    expect(normalizeMarkdownSource('\n\nfirst\n \n\t\nsecond\n\n')).toBe('first\n\nsecond');
  });

  it('preserves blank lines inside fenced code blocks', () => {
    const source = 'before\n\n\n```ts\nconst a = 1;\n\n\nconst b = 2;\n```\n\n\nafter';
    expect(normalizeMarkdownSource(source)).toBe('before\n\n```ts\nconst a = 1;\n\n\nconst b = 2;\n```\n\nafter');
  });

  it('renders single newlines as <br> without extra breaks or empty paragraphs', () => {
    const single = renderToStaticMarkup(createElement(MarkdownLite, { text: 'alpha\nbeta' }));
    expect(single).toContain('alpha<br/>beta');
    expect(countMatches(single, /<br\/>/g)).toBe(1);

    const blankRuns = renderToStaticMarkup(createElement(MarkdownLite, { text: 'alpha\n\n\n\nbeta' }));
    expect(blankRuns).not.toContain('<br/><br/>');
    expect(countMatches(blankRuns, /<p>/g)).toBe(2);
    expect(blankRuns).not.toContain('<p></p>');
    expect(blankRuns).not.toContain('&nbsp;');

    const padded = renderToStaticMarkup(createElement(MarkdownLite, { text: '\n\n   \n\nalpha\n\n\n   \n' }));
    expect(countMatches(padded, /<p>/g)).toBe(1);
    expect(padded).not.toContain('<p></p>');
    expect(padded).not.toContain('&nbsp;');
  });
});

describe('R9-B-02 Thought for Ns wording', () => {
  it('uses the original Thought for Ns wording with a floor of one second', () => {
    expect(formatThoughtDuration('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:01.900Z')).toBe('Thought for 1s');
    expect(formatThoughtDuration('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:12.500Z')).toBe('Thought for 12s');
    expect(formatThoughtDuration(undefined, undefined)).toBe('Thought for 1s');
    expect(formatDurationMs(999)).toBe('Thought for 1s');
    expect(formatDurationMs(4200)).toBe('Thought for 4s');
  });

  it('renders the completed label and keeps the Thinking shimmer while active', () => {
    const completed = renderToStaticMarkup(
      createElement(ReasoningActivityRow, {
        content: 'Checking the repository layout.',
        collapsed: true,
        onCollapsedChange: () => {},
        startedAt: '2026-01-01T00:00:00.000Z',
        completedAt: '2026-01-01T00:00:03.000Z',
      }),
    );
    expect(completed).toContain('Thought for 3s');
    expect(completed).not.toContain('Thinking');

    const active = renderToStaticMarkup(
      createElement(ReasoningActivityRow, {
        content: 'Checking the repository layout.',
        isActive: true,
        collapsed: true,
        onCollapsedChange: () => {},
        startedAt: '2026-01-01T00:00:00.000Z',
      }),
    );
    expect(active).toContain('Thinking');
    expect(active).toContain('data-text-shimmer=""');
    expect(active).not.toContain('Thought for');
  });

  it('wires ThoughtRow to the bundle-derived duration helpers', () => {
    const source = readConversationSource('ThoughtRow.tsx');
    expect(source).toContain('formatDurationMs(durationMs)');
    expect(source).toContain('formatDurationMs(thoughtMs)');
    expect(source).toContain('formatThoughtDuration(startedAt, completedAt)');
    expect(source).toContain("'Thinking'");
  });
});

describe('R9-B-02 icon sizes', () => {
  it('centralizes conversation icon sizes with a 14px floor', () => {
    expect(CONVERSATION_ICON_SIZE.thought).toBeGreaterThanOrEqual(14);
    expect(CONVERSATION_ICON_SIZE.tool).toBeGreaterThanOrEqual(14);
    expect(CONVERSATION_ICON_SIZE.action).toBeGreaterThanOrEqual(14);
    expect(DEFAULT_CONVERSATION_ICON_SIZE).toBeGreaterThanOrEqual(14);
  });

  it('renders default thought, action and generic icons at 14px or larger', () => {
    for (const html of [
      renderToStaticMarkup(createElement(ThoughtBalloonIcon)),
      renderToStaticMarkup(createElement(CopyIcon)),
    ]) {
      expect(html).toMatch(/width="(\d+)"/);
      const width = Number(/width="(\d+)"/.exec(html)?.[1]);
      const height = Number(/height="(\d+)"/.exec(html)?.[1]);
      expect(width).toBeGreaterThanOrEqual(14);
      expect(height).toBeGreaterThanOrEqual(14);
    }
  });

  it('uses the shared size constants instead of hardcoded 12px glyphs in conversation rows', () => {
    for (const file of [
      'ConversationTimeline.tsx',
      'MessageBubble.tsx',
      'MessageActions.tsx',
      'ThoughtRow.tsx',
      'ModelChangeRow.tsx',
      'MarkdownLite.tsx',
    ]) {
      const source = readConversationSource(file);
      expect(source, `${file} still has a 12px icon`).not.toMatch(/size=\{12\}|width=\{12\}|height=\{12\}/);
    }
    expect(readConversationSource('ThoughtRow.tsx')).toContain('CONVERSATION_ICON_SIZE.thought');
    expect(readConversationSource('MessageBubble.tsx')).toContain('CONVERSATION_ICON_SIZE.action');
    expect(readConversationSource('MessageActions.tsx')).toContain('CONVERSATION_ICON_SIZE.action');
    expect(readConversationSource('ModelChangeRow.tsx')).toContain('CONVERSATION_ICON_SIZE.action');
  });
});
