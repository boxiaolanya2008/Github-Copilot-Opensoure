import { describe, expect, it } from 'vitest';
import { applyChatEvent, normalizeStoredMessages } from '../frontend/src/features/chats/chatEvents';
import {
  applySessionEvent,
  normalizeConversationMessages,
  sortMessages,
} from '../frontend/src/features/conversation/conversationApi';
import type { ConversationMessage } from '../frontend/src/features/conversation/types';

const T0 = '2026-12-30T10:00:00.000Z';
const T1 = '2026-12-30T10:00:01.000Z';
const T2 = '2026-12-30T10:00:02.000Z';
const T3 = '2026-12-30T10:00:03.000Z';
const T4 = '2026-12-30T10:00:04.000Z';
const T5 = '2026-12-30T10:00:05.000Z';

function outline(messages: ConversationMessage[]): string[] {
  return messages.map((message) => {
    if (message.role === 'tool') return `tool:${message.toolCallId}`;
    if (message.role === 'assistant') return `assistant:${message.content}`;
    if (message.role === 'user') return `user:${message.content}`;
    return `${message.role}:${message.kind ?? ''}:${message.content}`;
  });
}

describe('chatEvents output order (text -> tool -> text)', () => {
  it('keeps tool call before continuation text sharing one messageId and is reload-stable', () => {
    let messages: ConversationMessage[] = [];
    const id = 'msg_assistant_turn';
    const steps: Array<Parameters<typeof applyChatEvent>[2]> = [
      { type: 'message_delta', timestamp: T0, data: { messageId: id, deltaContent: 'Before' } },
      { type: 'message_completed', timestamp: T1, data: { messageId: id, content: 'Before', status: 'complete' } },
      { type: 'tool_call', timestamp: T2, data: { toolCallId: 'call_1', toolName: 'read_file', arguments: { path: 'a.txt' } } },
      { type: 'tool_result', timestamp: T3, data: { toolCallId: 'call_1', toolName: 'read_file', success: true, result: { content: 'ok' } } },
      { type: 'message_delta', timestamp: T4, data: { messageId: id, deltaContent: 'After' } },
      { type: 'message_completed', timestamp: T5, data: { messageId: id, content: 'BeforeAfter', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applyChatEvent(messages, 's1', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(outline(messages)).toEqual(['assistant:Before', 'tool:call_1', 'assistant:After']);
    expect(messages[0].id).toBe(id);
    expect(messages[2].id).toBe(`${id}::seg:2`);
    expect(messages[1].status).toBe('complete');
    expect(messages[2].status).toBe('complete');

    const stored = messages.map((message) => ({
      id: message.id.replace('::seg:', '#'),
      role: message.role,
      kind: message.kind,
      content: message.content,
      toolCallId: message.toolCallId,
      createdAt: message.createdAt,
      status: message.status,
    }));
    expect(outline(normalizeStoredMessages({ messages: stored }, 's1'))).toEqual(outline(messages));
    expect(outline(normalizeStoredMessages({ messages: messages.map((m) => ({ ...m })) }, 's1'))).toEqual(outline(messages));
  });

  it('keeps multiple tool rounds interleaved with text segments', () => {
    let messages: ConversationMessage[] = [];
    const id = 'msg_multi';
    const steps: Array<Parameters<typeof applyChatEvent>[2]> = [
      { type: 'message_delta', timestamp: T0, data: { messageId: id, deltaContent: 'Step one' } },
      { type: 'tool_call', timestamp: T1, data: { toolCallId: 'call_a', toolName: 'bash', arguments: { command: 'ls' } } },
      { type: 'message_delta', timestamp: T2, data: { messageId: id, deltaContent: 'Step two' } },
      { type: 'tool_call', timestamp: T3, data: { toolCallId: 'call_b', toolName: 'bash', arguments: { command: 'pwd' } } },
      { type: 'message_delta', timestamp: T4, data: { messageId: id, deltaContent: 'Final' } },
    ];
    for (const step of steps) {
      const applied = applyChatEvent(messages, 's1', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(outline(messages)).toEqual([
      'assistant:Step one',
      'tool:call_a',
      'assistant:Step two',
      'tool:call_b',
      'assistant:Final',
    ]);
    expect(messages.filter((message) => message.role === 'assistant').map((message) => message.id)).toEqual([
      id,
      `${id}::seg:2`,
      `${id}::seg:3`,
    ]);
  });

  it('appends continuation deltas when tool_call fragments arrive inside message_delta', () => {
    let messages: ConversationMessage[] = [];
    const id = 'msg_inline';
    const steps: Array<Parameters<typeof applyChatEvent>[2]> = [
      { type: 'message_delta', timestamp: T0, data: { messageId: id, deltaContent: 'Pre ' } },
      {
        type: 'message_delta',
        timestamp: T1,
        data: {
          messageId: id,
          turnId: 'turn_1',
          tool_calls: [{ id: 'call_inline', name: 'write_file', arguments: { file_path: 'a.txt' } }],
        },
      },
      { type: 'message_delta', timestamp: T2, data: { messageId: id, deltaContent: 'Post' } },
    ];
    for (const step of steps) {
      const applied = applyChatEvent(messages, 's1', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(outline(messages)).toEqual(['assistant:Pre ', 'tool:call_inline', 'assistant:Post']);
    expect(messages[0].content).toBe('Pre ');
    expect(messages[2].content).toBe('Post');
  });

  it('appends distinct messageId segments in arrival order', () => {
    let messages: ConversationMessage[] = [];
    const steps: Array<Parameters<typeof applyChatEvent>[2]> = [
      { type: 'message_delta', timestamp: T0, data: { messageId: 'seg_1', deltaContent: 'Before' } },
      { type: 'tool_call', timestamp: T1, data: { toolCallId: 'call_x', toolName: 'bash', arguments: { command: 'ls' } } },
      { type: 'message_delta', timestamp: T2, data: { messageId: 'seg_2', deltaContent: 'After' } },
      { type: 'message_completed', timestamp: T3, data: { messageId: 'seg_1', content: 'Before', status: 'complete' } },
      { type: 'message_completed', timestamp: T4, data: { messageId: 'seg_2', content: 'After', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applyChatEvent(messages, 's1', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(outline(messages)).toEqual(['assistant:Before', 'tool:call_x', 'assistant:After']);
    expect(messages[0].status).toBe('complete');
    expect(messages[2].status).toBe('complete');
  });

  it('keeps a completed text row before a later tool call without rewriting it', () => {
    let messages: ConversationMessage[] = [];
    const steps: Array<Parameters<typeof applyChatEvent>[2]> = [
      { type: 'message_delta', timestamp: T0, data: { messageId: 'msg_1', deltaContent: 'Done reading.' } },
      { type: 'message_completed', timestamp: T1, data: { messageId: 'msg_1', content: 'Done reading.', status: 'complete' } },
      { type: 'tool_call', timestamp: T2, data: { toolCallId: 'call_after', toolName: 'bash', arguments: {} } },
      { type: 'message_completed', timestamp: T3, data: { messageId: 'msg_1', content: 'Done reading.', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applyChatEvent(messages, 's1', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(outline(messages)).toEqual(['assistant:Done reading.', 'tool:call_after']);
  });
});

describe('conversationApi output order (text -> tool -> text)', () => {
  it('keeps tool call before continuation text sharing one messageId and is reload-stable', () => {
    let messages: ConversationMessage[] = [];
    const id = 'msg_assistant_turn';
    const steps: Array<Parameters<typeof applySessionEvent>[2]> = [
      { id: 'e1', type: 'assistant.message_delta', timestamp: T0, data: { messageId: id, deltaContent: 'Before' } },
      { id: 'e2', type: 'tool.execution_start', timestamp: T1, data: { toolCallId: 'call_1', toolName: 'read_file', arguments: { path: 'a.txt' } } },
      { id: 'e3', type: 'tool.execution_complete', timestamp: T2, data: { toolCallId: 'call_1', toolName: 'read_file', success: true, result: { content: 'ok' } } },
      { id: 'e4', type: 'assistant.message_delta', timestamp: T3, data: { messageId: id, deltaContent: 'After' } },
      { id: 'e5', type: 'assistant.message', timestamp: T4, data: { messageId: id, content: 'BeforeAfter', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applySessionEvent(messages, 's1', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(outline(messages)).toEqual(['assistant:Before', 'tool:call_1', 'assistant:After']);
    expect(messages[0].id).toBe(id);
    expect(messages[2].id).toBe(`${id}::seg:2`);

    const stored = messages.map((message) => ({ ...message }));
    const normalized = normalizeConversationMessages({ messages: stored }, 's1');
    expect(normalized).not.toBeNull();
    expect(outline(sortMessages(normalized ?? []))).toEqual(outline(messages));
  });

  it('handles continuation text delivered as a separate messageId', () => {
    let messages: ConversationMessage[] = [];
    const steps: Array<Parameters<typeof applySessionEvent>[2]> = [
      { id: 'e1', type: 'assistant.message_delta', timestamp: T0, data: { messageId: 'seg_1', deltaContent: 'Before' } },
      { id: 'e2', type: 'assistant.message', timestamp: T1, data: { messageId: 'seg_1', content: 'Before', status: 'complete' } },
      { id: 'e3', type: 'tool.execution_start', timestamp: T2, data: { toolCallId: 'call_2', toolName: 'bash', arguments: { command: 'ls' } } },
      { id: 'e4', type: 'assistant.message_delta', timestamp: T3, data: { messageId: 'seg_2', deltaContent: 'After' } },
      { id: 'e5', type: 'assistant.message', timestamp: T4, data: { messageId: 'seg_2', content: 'After', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applySessionEvent(messages, 's1', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(outline(messages)).toEqual(['assistant:Before', 'tool:call_2', 'assistant:After']);
    expect(messages[2].id).toBe('seg_2');
  });
});

describe('stored message ordering', () => {
  it('normalizeStoredMessages keeps tools before following text when timestamps are equal', () => {
    const normalized = normalizeStoredMessages(
      {
        messages: [
          { id: 'user-1', role: 'user', content: 'hi', createdAt: T0 },
          { id: 'assistant-1', role: 'assistant', kind: 'text', content: 'Before', createdAt: T1 },
          { id: 'tool:call_1', role: 'tool', kind: 'tool_call', toolCallId: 'call_1', content: '{}', createdAt: T1 },
          { id: 'assistant-1', role: 'assistant', kind: 'text', content: 'After', createdAt: T1 },
        ],
      },
      's1',
    );
    expect(outline(normalized)).toEqual(['user:hi', 'assistant:Before', 'tool:call_1', 'assistant:After']);
    expect(normalized.map((message) => message.id)).toEqual(['user-1', 'assistant-1', 'tool:call_1', 'assistant-1::seg:2']);
  });

  it('sortMessages keeps tool rows before following text when timestamps are equal', () => {
    const sorted = sortMessages([
      { id: 'a', role: 'assistant', content: 'Before', createdAt: T1 },
      { id: 'tool:call_1', role: 'tool', kind: 'tool_call', toolCallId: 'call_1', content: '{}', createdAt: T1 },
      { id: 'a::seg:2', role: 'assistant', content: 'After', createdAt: T1 },
    ]);
    expect(outline(sorted)).toEqual(['assistant:Before', 'tool:call_1', 'assistant:After']);
  });

  it('normalizeStoredMessages detaches duplicate assistant text ids around tool rows', () => {
    const normalized = normalizeStoredMessages(
      [
        { id: 'assistant-1', role: 'assistant', kind: 'text', content: 'One', createdAt: T0 },
        { id: 'tool:call_1', role: 'tool', kind: 'tool_call', toolCallId: 'call_1', content: '{}', createdAt: T1 },
        { id: 'assistant-1', role: 'assistant', kind: 'text', content: 'Two', createdAt: T2 },
        { id: 'assistant-1', role: 'assistant', kind: 'text', content: 'Three', createdAt: T3 },
      ],
      's1',
    );
    expect(normalized.map((message) => message.id)).toEqual([
      'assistant-1',
      'tool:call_1',
      'assistant-1::seg:2',
      'assistant-1::seg:3',
    ]);
    expect(outline(normalized)).toEqual(['assistant:One', 'tool:call_1', 'assistant:Two', 'assistant:Three']);

    const normalizedConversation = normalizeConversationMessages(
      [
        { id: 'assistant-1', role: 'assistant', kind: 'text', content: 'One', createdAt: T0 },
        { id: 'tool:call_1', role: 'tool', kind: 'tool_call', toolCallId: 'call_1', content: '{}', createdAt: T1 },
        { id: 'assistant-1', role: 'assistant', kind: 'text', content: 'Two', createdAt: T2 },
      ],
      's1',
    );
    expect(normalizedConversation?.map((message) => message.id)).toEqual(['assistant-1', 'tool:call_1', 'assistant-1::seg:2']);
  });
});
