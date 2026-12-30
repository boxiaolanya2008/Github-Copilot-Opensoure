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

function renderAssistant(props: Record<string, unknown>): string {
  return renderToStaticMarkup(
    createElement(MessageBubble, { role: 'assistant', content: 'Hello from Copilot', ...props }),
  );
}

describe('R11-02 assistant copy bar waits for streaming to finish', () => {
  it('does not render copy or timestamp actions while the message is streaming', () => {
    const html = renderAssistant({ streaming: true, createdAt: CREATED_AT, messageId: 'assistant-1' });
    expect(html).not.toContain('assistant-message-actions');
    expect(html).not.toContain('Copy assistant message');
    expect(html).not.toContain('<time');
    expect(html).toContain('Hello from Copilot');
    expect(html).toContain('data-status="streaming"');
  });

  it('hides actions when the message status is still streaming even if the streaming prop is false', () => {
    const html = renderAssistant({ status: 'streaming', createdAt: CREATED_AT });
    expect(html).not.toContain('assistant-message-actions');
    expect(html).not.toContain('Copy assistant message');
    expect(html).not.toContain('<time');
  });

  it('renders the copy bar once the stream completes', () => {
    const html = renderAssistant({ createdAt: CREATED_AT, messageId: 'assistant-1' });
    expect(html.match(/aria-label="Copy assistant message"/g)?.length).toBe(1);
    expect(html.match(/<time\b/g)?.length).toBe(1);
    expect(html).toContain('data-testid="assistant-message-actions"');
    expect(html).toContain(formatTimestamp(CREATED_AT));
    expect(html).toContain('data-status="complete"');
  });

  it('does not render actions for completed messages without content', () => {
    const empty = renderAssistant({ content: '   ', createdAt: CREATED_AT });
    expect(empty).not.toContain('assistant-message-actions');
    expect(empty).not.toContain('Copy assistant message');
    expect(empty).not.toContain('<time');
  });

  it('shows the copy bar in the completed state after the response is interrupted', () => {
    const html = renderAssistant({ content: 'Partial answer', status: 'interrupted', createdAt: CREATED_AT });
    expect(html).toContain('Incomplete response');
    expect(html).toContain('data-status="interrupted"');
    expect(html).toContain('assistant-message-actions');
    expect(html.match(/aria-label="Copy assistant message"/g)?.length).toBe(1);
    expect(html.match(/<time\b/g)?.length).toBe(1);
  });

  it('shows the copy bar after cancellation and keeps a single copy control', () => {
    const html = renderAssistant({ content: 'Stopped answer', status: 'cancelled', createdAt: CREATED_AT });
    expect(html).toContain('Incomplete response');
    expect(html.match(/aria-label="Copy assistant message"/g)?.length).toBe(1);
  });

  it('keeps the user message action row behavior unchanged', () => {
    const html = renderToStaticMarkup(
      createElement(MessageBubble, { role: 'user', content: 'Question', createdAt: CREATED_AT }),
    );
    expect(html.match(/aria-label="Copy user message"/g)?.length).toBe(1);
    expect(html).toContain('data-testid="user-message-actions"');
    expect(html).toContain(formatTimestamp(CREATED_AT));
  });

  it('remains compatible with merged multi-paragraph turn content', () => {
    const merged = 'Before the tool call\n\nAfter the tool call';
    const completed = renderAssistant({ content: merged, createdAt: CREATED_AT });
    expect(completed).toContain('Before the tool call');
    expect(completed).toContain('After the tool call');
    expect(completed.match(/aria-label="Copy assistant message"/g)?.length).toBe(1);

    const streaming = renderAssistant({ content: merged, streaming: true, createdAt: CREATED_AT });
    expect(streaming).toContain('Before the tool call');
    expect(streaming).not.toContain('assistant-message-actions');
  });
});

describe('R11-02 spacing between adjacent conversation blocks', () => {
  it('does not stack container gap with assistant text padding in MessageBubble', () => {
    const source = readConversationSource('MessageBubble.tsx');
    expect(source).not.toContain('`py-2 ${failed');
    expect(source).not.toMatch(/className=\{`py-2/);
    expect(source).toContain('effectiveStatus');
    expect(source).toMatch(/\{!isStreaming && hasContent \? \(/);
  });

  it('does not add inline bottom margin to every generic tool card', () => {
    const source = readConversationSource('ToolCardShell.tsx');
    expect(source).not.toContain('marginBottom');
    expect(source).not.toMatch(/style=\{\{\s*marginBottom/);
  });

  it('lets the tool group gap own spacing instead of stacking item and button margins', () => {
    const group = readConversationSource('ToolCallGroup.tsx');
    expect(group).toContain('flex flex-col gap-2');
    expect(group).not.toContain('mb-2');

    const timeline = readConversationSource('ConversationTimeline.tsx');
    expect(timeline).not.toMatch(/className="group mb-2 flex/);
    expect(timeline).toContain('flex min-w-0 flex-col gap-2');
  });

  it('removes the extra bottom margin from the Create file card inside the panel', () => {
    const source = readConversationSource('WriteFileTool.tsx');
    expect(source).not.toContain('mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default');
    expect(source).toContain('w-full overflow-hidden rounded-medium border border-muted bg-default');
  });

  it('keeps timeline, tree line and data-testid contracts intact', () => {
    const timeline = readConversationSource('ConversationTimeline.tsx');
    for (const marker of [
      'data-testid="conversation-recent-activity"',
      'data-testid="tool-call-list"',
      'data-testid="tool-call-list-show-earlier"',
      'data-conversation-row-layout',
    ]) {
      expect(timeline).toContain(marker);
    }
    const thought = readConversationSource('ThoughtRow.tsx');
    expect(thought).toContain('ConversationTreeLine');
    expect(thought).toContain('data-testid="assistant-reasoning-progress"');
  });
});
