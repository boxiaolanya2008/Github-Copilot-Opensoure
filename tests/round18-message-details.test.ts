import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MessageBubble } from '../frontend/src/features/conversation/MessageBubble';
import { formatTimestamp } from '../frontend/src/features/conversation/format';

const CONVERSATION_DIR = fileURLToPath(new URL('../frontend/src/features/conversation/', import.meta.url));
const CREATED_AT = '2026-01-01T12:34:00.000Z';

function readConversationSource(name: string): string {
  return readFileSync(`${CONVERSATION_DIR}${name}`, 'utf8').replace(/\r\n/g, '\n');
}

function renderUser(extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    createElement(MessageBubble, {
      role: 'user',
      content: 'Hello there',
      messageId: 'user-1',
      createdAt: CREATED_AT,
      ...extra,
    }),
  );
}

describe('R18-06 user message actions row details', () => {
  it('renders the action row below the bubble, right-aligned, with time before copy', () => {
    const html = renderUser();
    expect(html).toContain('data-testid="user-message-actions"');
    const actionsIndex = html.indexOf('data-testid="user-message-actions"');
    const bubbleIndex = html.indexOf('data-testid="user-message-bubble"');
    expect(bubbleIndex).toBeGreaterThan(-1);
    expect(actionsIndex).toBeGreaterThan(bubbleIndex);

    const timeIndex = html.indexOf('<time');
    const copyIndex = html.indexOf('aria-label="Copy user message"');
    expect(timeIndex).toBeGreaterThan(actionsIndex);
    expect(copyIndex).toBeGreaterThan(timeIndex);
    expect(html.slice(timeIndex, copyIndex)).toContain(formatTimestamp(CREATED_AT));
    expect(html.match(/<time\b/g)?.length).toBe(1);
    expect(html.match(/aria-label="Copy user message"/g)?.length).toBe(1);
  });

  it('aligns the action row to the right edge of the bubble instead of a left gutter', () => {
    const source = readConversationSource('MessageBubble.tsx');
    expect(source).not.toMatch(/USER_ACTION_GUTTER_CLASS\s*=\s*'[^']*right-full/);
    expect(source).not.toContain('right-full');
    expect(source).toContain('justify-end');
    expect(source).toMatch(/const USER_ACTIONS_CLASS =[\s\S]*?justify-end/);
    expect(source).toContain("gap-1.5");
    expect(source).toContain('<MessageTimestamp');
    expect(source.slice(source.indexOf('<MessageTimestamp'), source.indexOf('<CopyButton'))).toContain('createdAt');
  });

  it('keeps the timestamp at 12px muted and the copy feedback', () => {
    const source = readConversationSource('MessageBubble.tsx');
    expect(source).toContain('text-body-small text-muted');
    expect(source).toContain('label="Copy user message"');
    expect(source).toContain('description="Copy"');
    expect(source).toContain('copied ?');
    expect(source).toContain('CheckIcon');
  });

  it('shows the action row only on hover or focus, matching the original behavior', () => {
    const source = readConversationSource('MessageBubble.tsx');
    expect(source).toContain('pointer-events-none opacity-0');
    expect(source).toContain('group-hover/message:pointer-events-auto');
    expect(source).toContain('group-hover/message:opacity-100');
    expect(source).toContain('group-focus-within/message:pointer-events-auto');
    expect(source).toContain('group-focus-within/message:opacity-100');
    expect(source).toContain('transition-opacity duration-150');
  });

  it('shows Pending instead of the timestamp before the user message is accepted', () => {
    const html = renderUser({ status: 'pending' });
    expect(html).toContain('Pending');
    expect(html).not.toContain('<time');
    expect(html.indexOf('Pending')).toBeLessThan(html.indexOf('aria-label="Copy user message"'));
  });

  it('leaves the assistant action row untouched: time once, copy once, only when complete', () => {
    const completed = renderToStaticMarkup(
      createElement(MessageBubble, {
        role: 'assistant',
        content: 'Answer',
        messageId: 'assistant-1',
        createdAt: CREATED_AT,
      }),
    );
    expect(completed.match(/aria-label="Copy assistant message"/g)?.length).toBe(1);
    expect(completed.match(/<time\b/g)?.length).toBe(1);
    expect(completed).toContain('data-testid="assistant-message-actions"');
    expect(completed).not.toContain('user-message-actions');

    const streaming = renderToStaticMarkup(
      createElement(MessageBubble, {
        role: 'assistant',
        content: 'Answer',
        messageId: 'assistant-1',
        createdAt: CREATED_AT,
        streaming: true,
      }),
    );
    expect(streaming).not.toContain('assistant-message-actions');
    expect(streaming).not.toContain('<time');
  });

  it('does not duplicate copy controls in MessageActions', () => {
    const messageActions = readConversationSource('MessageActions.tsx');
    expect(messageActions).not.toContain('CopyIcon');
    expect(messageActions).not.toContain('Copy user message');
    expect(messageActions).not.toContain('Copy assistant message');
  });
});
