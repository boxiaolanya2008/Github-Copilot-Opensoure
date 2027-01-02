import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConversationTimeline } from '../frontend/src/features/conversation/ConversationTimeline';
import type { ConversationMessage } from '../frontend/src/features/conversation/types';

function renderTimeline(messages: ConversationMessage[], streaming = false): string {
  return renderToStaticMarkup(
    createElement(ConversationTimeline, {
      messages,
      streaming,
      sessionId: 'sess-order',
    }),
  );
}

function indexOfOrThrow(html: string, marker: string): number {
  const index = html.indexOf(marker);
  expect(index, `missing marker: ${marker}`).toBeGreaterThanOrEqual(0);
  return index;
}

const USER_MESSAGE: ConversationMessage = {
  id: 'user-1',
  role: 'user',
  kind: 'text',
  content: 'List the repository files.',
  createdAt: '2026-12-30T10:00:00.000Z',
};

const BEFORE_TEXT: ConversationMessage = {
  id: 'assistant-1',
  role: 'assistant',
  kind: 'text',
  content: 'Let me inspect the directory first.',
  createdAt: '2026-12-30T10:00:01.000Z',
  status: 'complete',
};

const TOOL_CALL: ConversationMessage = {
  id: 'tool:call_1',
  role: 'tool',
  kind: 'tool_call',
  toolName: 'list_dir',
  toolCallId: 'call_1',
  content: '',
  arguments: { path: '.' },
  status: 'complete',
  createdAt: '2026-12-30T10:00:02.000Z',
};

const AFTER_TEXT: ConversationMessage = {
  id: 'assistant-2',
  role: 'assistant',
  kind: 'text',
  content: 'The repository has three top-level folders.',
  createdAt: '2026-12-30T10:00:03.000Z',
};

describe('SW6 ConversationTimeline render order', () => {
  it('renders text -> tool -> text in input order within one turn', () => {
    const html = renderTimeline([USER_MESSAGE, BEFORE_TEXT, TOOL_CALL, AFTER_TEXT]);

    const beforeIndex = indexOfOrThrow(html, 'Let me inspect the directory first.');
    const toolIndex = indexOfOrThrow(html, 'data-testid="tool-call-list"');
    const afterIndex = indexOfOrThrow(html, 'The repository has three top-level folders.');

    expect(beforeIndex).toBeLessThan(toolIndex);
    expect(toolIndex).toBeLessThan(afterIndex);
    expect(html.match(/data-role="assistant"/g)?.length).toBe(2);
    expect(html).toContain('data-tool-name="list_dir"');
  });

  it('keeps original array order when assistant text and tool rows share createdAt', () => {
    const sameTime = '2026-12-30T10:00:05.000Z';
    const text: ConversationMessage = { ...AFTER_TEXT, createdAt: sameTime };
    const tool: ConversationMessage = { ...TOOL_CALL, createdAt: sameTime };

    const textFirst = renderTimeline([USER_MESSAGE, text, tool]);
    expect(indexOfOrThrow(textFirst, 'The repository has three top-level folders.')).toBeLessThan(
      indexOfOrThrow(textFirst, 'data-testid="tool-call-list"'),
    );

    const toolFirst = renderTimeline([USER_MESSAGE, tool, text]);
    expect(indexOfOrThrow(toolFirst, 'data-testid="tool-call-list"')).toBeLessThan(
      indexOfOrThrow(toolFirst, 'The repository has three top-level folders.'),
    );
  });

  it('folds tool results into their call row without moving tool rows after text', () => {
    const result: ConversationMessage = {
      id: 'tool-result-1',
      role: 'tool',
      kind: 'tool_result',
      toolCallId: 'call_1',
      toolName: 'list_dir',
      content: '',
      result: 'a.txt\nb.txt',
      success: true,
      createdAt: '2026-12-30T10:00:02.500Z',
    };
    const html = renderTimeline([USER_MESSAGE, BEFORE_TEXT, TOOL_CALL, result, AFTER_TEXT]);

    expect(html.match(/data-testid="tool-call-row"/g)?.length).toBe(1);
    expect(indexOfOrThrow(html, 'Let me inspect the directory first.')).toBeLessThan(
      indexOfOrThrow(html, 'data-testid="tool-call-list"'),
    );
    expect(indexOfOrThrow(html, 'data-testid="tool-call-list"')).toBeLessThan(
      indexOfOrThrow(html, 'The repository has three top-level folders.'),
    );
  });

  it('keeps multiple tool calls between two assistant text segments folded in one group', () => {
    const secondTool: ConversationMessage = {
      id: 'tool:call_2',
      role: 'tool',
      kind: 'tool_call',
      toolName: 'read_file',
      toolCallId: 'call_2',
      content: '',
      arguments: { path: 'a.txt' },
      status: 'complete',
      createdAt: '2026-12-30T10:00:02.500Z',
    };
    const html = renderTimeline([USER_MESSAGE, BEFORE_TEXT, TOOL_CALL, secondTool, AFTER_TEXT]);

    expect(html.match(/data-testid="tool-call-list"/g)?.length).toBe(1);
    expect(indexOfOrThrow(html, 'Let me inspect the directory first.')).toBeLessThan(
      indexOfOrThrow(html, 'data-testid="tool-call-list"'),
    );
    expect(indexOfOrThrow(html, 'data-testid="tool-call-list"')).toBeLessThan(
      indexOfOrThrow(html, 'The repository has three top-level folders.'),
    );
  });

  it('applies the streaming marker only to the last assistant segment', () => {
    const html = renderTimeline([USER_MESSAGE, BEFORE_TEXT, TOOL_CALL, AFTER_TEXT], true);

    const assistantRows = html
      .split('data-testid="conversation-message-row"')
      .slice(1)
      .filter((row) => row.slice(0, 80).includes('data-role="assistant"'));
    expect(assistantRows).toHaveLength(2);
    expect(assistantRows[0]).toContain('data-status="complete"');
    expect(assistantRows[0]).not.toContain('data-streaming-cursor');
    expect(assistantRows[1]).toContain('data-status="streaming"');
    expect(assistantRows[1]).toContain('data-streaming-cursor');
  });

  it('does not mark earlier assistant segments as streaming when status lingers on them', () => {
    const earlierStreaming: ConversationMessage = { ...BEFORE_TEXT, status: 'streaming' };
    const html = renderTimeline([USER_MESSAGE, earlierStreaming, TOOL_CALL, AFTER_TEXT], true);

    const assistantRows = html
      .split('data-testid="conversation-message-row"')
      .slice(1)
      .filter((row) => row.slice(0, 80).includes('data-role="assistant"'));
    expect(assistantRows).toHaveLength(2);
    expect(assistantRows[0]).toContain('data-status="complete"');
    expect(assistantRows[0]).not.toContain('data-streaming-cursor');
    expect(assistantRows[1]).toContain('data-status="streaming"');
    expect(assistantRows[1]).toContain('data-streaming-cursor');
  });

  it('keeps duplicate assistant segment ids distinct when rendering repeated segments', () => {
    const first: ConversationMessage = { ...BEFORE_TEXT, id: 'assistant-same' };
    const second: ConversationMessage = { ...AFTER_TEXT, id: 'assistant-same' };
    const html = renderTimeline([USER_MESSAGE, first, TOOL_CALL, second]);

    expect(html.match(/data-assistant-message-id="assistant-same"/g)?.length).toBe(2);
    expect(indexOfOrThrow(html, 'Let me inspect the directory first.')).toBeLessThan(
      indexOfOrThrow(html, 'The repository has three top-level folders.'),
    );
  });
});
