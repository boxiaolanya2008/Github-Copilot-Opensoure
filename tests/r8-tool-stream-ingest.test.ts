import { describe, expect, it } from 'vitest';
import { applyChatEvent, normalizeStoredMessages } from '../frontend/src/features/chats/chatEvents';
import {
  applySessionEvent,
  normalizeConversationMessage,
} from '../frontend/src/features/conversation/conversationApi';
import type { ConversationMessage } from '../frontend/src/features/conversation/types';

const BASE_TIME = '2026-12-30T10:00:00.000Z';

function toolMessage(messages: ConversationMessage[], toolCallId: string): ConversationMessage {
  const matches = messages.filter((message) => message.toolCallId === toolCallId);
  expect(matches).toHaveLength(1);
  return matches[0];
}

function parsePartialContent(message: ConversationMessage): string | undefined {
  const partial = message.partialArguments ?? (typeof message.arguments === 'string' ? message.arguments : undefined);
  if (!partial) return undefined;
  try {
    const parsed = JSON.parse(partial) as Record<string, unknown>;
    const content = parsed.content;
    if (typeof content === 'string') return content;
  } catch {
    // JSON is still incomplete while streaming; fall through to tolerant extraction.
  }
  const match = /"content"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(partial);
  if (!match) return undefined;
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return match[1];
  }
}

describe('chatEvents streaming tool arguments ingest', () => {
  it('merges multiple tool.arguments_delta chunks into one message and marks streaming', () => {
    let messages: ConversationMessage[] = [];
    const chunks = ['{"file_path":"src/a.ts","content":"line1\\n', 'line2\\n', 'line3\\n"}'];
    chunks.forEach((chunk, index) => {
      messages = applyChatEvent(messages, 's1', {
        id: `delta-${index}`,
        type: 'tool.arguments_delta',
        timestamp: BASE_TIME,
        data: { toolCallId: 'call_write', toolName: 'write_file', argumentsDelta: chunk },
      }).messages ?? messages;
    });

    expect(messages.filter((message) => message.role === 'tool')).toHaveLength(1);
    const tool = toolMessage(messages, 'call_write');
    expect(tool.status).toBe('running');
    expect(tool.streaming).toBe(true);
    expect(tool.toolName).toBe('write_file');
    expect(tool.partialArguments).toBe(chunks.join(''));
    expect(parsePartialContent(tool)).toBe('line1\nline2\nline3\n');
  });

  it('grows write_file content line by line per delta', () => {
    let messages: ConversationMessage[] = [];
    const lines = ['first line'];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.arguments_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_write', toolName: 'write_file', argumentsDelta: '{"file_path":"a.txt","content":"first line' },
    }).messages ?? [];
    expect(parsePartialContent(toolMessage(messages, 'call_write'))).toBe('first line');

    lines.push('second line');
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.arguments_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_write', argumentsDelta: '\\nsecond line' },
    }).messages ?? [];
    expect(parsePartialContent(toolMessage(messages, 'call_write'))).toBe('first line\nsecond line');

    lines.push('third line');
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.arguments_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_write', argumentsDelta: '\\nthird line"}', toolName: 'write_file' },
    }).messages ?? [];
    expect(parsePartialContent(toolMessage(messages, 'call_write'))).toBe(lines.join('\n'));
  });

  it('overrides arguments and result on tool.execution_complete and clears streaming without duplicates', () => {
    let messages: ConversationMessage[] = [];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.arguments_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_edit', toolName: 'edit_file', argumentsDelta: '{"file_path":"a.txt","old_string":"x","new_string":"y"' },
    }).messages ?? [];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.execution_complete',
      timestamp: BASE_TIME,
      data: {
        toolCallId: 'call_edit',
        toolName: 'edit_file',
        success: true,
        arguments: { file_path: 'a.txt', old_string: 'x', new_string: 'y' },
        result: { content: 'Edited a.txt' },
      },
    }).messages ?? [];

    expect(messages.filter((message) => message.role === 'tool')).toHaveLength(1);
    const tool = toolMessage(messages, 'call_edit');
    expect(tool.streaming).toBe(false);
    expect(tool.status).toBe('complete');
    expect(tool.partialArguments).toBeUndefined();
    expect(tool.arguments).toEqual({ file_path: 'a.txt', old_string: 'x', new_string: 'y' });
    expect(tool.result).toEqual({ content: 'Edited a.txt' });
  });

  it('parses accumulated partial arguments on completion when completion omits arguments', () => {
    let messages: ConversationMessage[] = [];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.parameters_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_bash', toolName: 'bash', delta: '{"command":"ls' },
    }).messages ?? [];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.parameters_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_bash', delta: ' -la"}' },
    }).messages ?? [];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.execution_complete',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_bash', success: true, output: 'a.txt' },
    }).messages ?? [];

    const tool = toolMessage(messages, 'call_bash');
    expect(tool.streaming).toBe(false);
    expect(tool.arguments).toEqual({ command: 'ls -la' });
    expect(tool.output).toBe('a.txt');
    expect(tool.result).toBe('a.txt');
  });

  it('extracts tool_use fragments embedded in assistant.message_delta', () => {
    let messages: ConversationMessage[] = [];
    messages = applyChatEvent(messages, 's1', {
      type: 'assistant.message_delta',
      timestamp: BASE_TIME,
      data: {
        turnId: 'turn_1',
        tool_calls: [{ id: 'call_1', name: 'write_file', partial_json: '{"file_path":"b.txt","content":"hello' }],
      },
    }).messages ?? [];
    messages = applyChatEvent(messages, 's1', {
      type: 'assistant.message_delta',
      timestamp: BASE_TIME,
      data: {
        turnId: 'turn_1',
        tool_calls: [{ id: 'call_1', partial_json: ' world"}' }],
      },
    }).messages ?? [];

    expect(messages.filter((message) => message.role === 'assistant')).toHaveLength(0);
    const tool = toolMessage(messages, 'call_1');
    expect(tool.streaming).toBe(true);
    expect(JSON.parse(tool.partialArguments ?? '{}')).toEqual({ file_path: 'b.txt', content: 'hello world' });
  });

  it('appends tool.execution_update progress and argument fragments to an existing tool row', () => {
    let messages: ConversationMessage[] = [
      { id: 'tool:call_1', role: 'tool', content: '', kind: 'tool_call', toolCallId: 'call_1', toolName: 'bash', status: 'running' },
    ];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.execution_update',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_1', argumentsDelta: '{"command":"echo hi"}', status: 'running', message: 'Running' },
    }).messages ?? [];
    messages = applyChatEvent(messages, 's1', {
      type: 'tool.execution_update',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_1', status: 'running', structured: { output: 'hi\n' } },
    }).messages ?? [];

    expect(messages).toHaveLength(1);
    const tool = toolMessage(messages, 'call_1');
    expect(tool.arguments).toBe('{"command":"echo hi"}');
    expect(tool.output).toBe('hi\n');
    expect(tool.outputDelta).toBe('hi\n');
    expect(tool.progress).toBe('Running');
  });

  it('preserves streaming fields when normalizing stored messages', () => {
    const normalized = normalizeStoredMessages(
      [
        {
          id: 'tool:call_1',
          role: 'tool',
          kind: 'tool_call',
          toolCallId: 'call_1',
          content: '{"file_path":"a.txt"',
          arguments: '{"file_path":"a.txt"',
          partialArguments: '{"file_path":"a.txt"',
          streaming: true,
          outputDelta: 'chunk',
          status: 'running',
        },
      ],
      's1',
    );
    expect(normalized[0].streaming).toBe(true);
    expect(normalized[0].partialArguments).toBe('{"file_path":"a.txt"');
    expect(normalized[0].outputDelta).toBe('chunk');
  });
});

describe('conversationApi streaming tool arguments ingest', () => {
  it('accumulates tool.arguments_delta / tool_delta envelopes into a single tool message', () => {
    let messages: ConversationMessage[] = [];
    const events = [
      { type: 'tool_delta', source_type: 'tool.arguments_delta', timestamp: BASE_TIME, data: { toolCallId: 'call_1', toolName: 'write_file', argumentsDelta: '{"file_path":"c.txt","content":"a' } },
      { type: 'tool.parameters_delta', timestamp: BASE_TIME, data: { toolCallId: 'call_1', partial_json: '\\nb' } },
      { type: 'assistant.tool_call_delta', timestamp: BASE_TIME, data: { toolCallId: 'call_1', delta: '\\nc"}' } },
    ];
    events.forEach((event, index) => {
      const applied = applySessionEvent(messages, 's1', { id: `e${index}`, ...event });
      messages = applied.messages;
      expect(applied.streaming).toBe(true);
    });

    expect(messages.filter((message) => message.role === 'tool')).toHaveLength(1);
    const tool = toolMessage(messages, 'call_1');
    expect(tool.streaming).toBe(true);
    expect(tool.status).toBe('running');
    expect(tool.toolPhase).toBe('running');
    expect(parsePartialContent(tool)).toBe('a\nb\nc');
  });

  it('merges deltas into an existing restored tool row without duplicating it', () => {
    const restored: ConversationMessage[] = [
      {
        id: 'tool:call_1',
        role: 'tool',
        content: '',
        kind: 'tool_call',
        toolCallId: 'call_1',
        toolName: 'write_file',
        status: 'running',
        createdAt: BASE_TIME,
      },
    ];
    const applied = applySessionEvent(restored, 's1', {
      id: 'e1',
      type: 'tool.arguments_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_1', argumentsDelta: '{"content":"x"}' },
    });
    expect(applied.messages).toHaveLength(1);
    expect(applied.messages[0].id).toBe('tool:call_1');
    expect(applied.messages[0].partialArguments).toBe('{"content":"x"}');
  });

  it('overrides final arguments on tool.execution_complete and stops streaming', () => {
    let messages: ConversationMessage[] = [];
    messages = applySessionEvent(messages, 's1', {
      id: 'e1',
      type: 'tool.arguments_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_1', toolName: 'write_file', argumentsDelta: '{"file_path":"d.txt","content":"partial' },
    }).messages;
    messages = applySessionEvent(messages, 's1', {
      id: 'e2',
      type: 'assistant.tool_call_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_1', delta: '"}' },
    }).messages;
    expect(parsePartialContent(toolMessage(messages, 'call_1'))).toBe('partial');

    messages = applySessionEvent(messages, 's1', {
      id: 'e3',
      type: 'tool.execution_complete',
      timestamp: BASE_TIME,
      data: {
        toolCallId: 'call_1',
        success: true,
        arguments: { file_path: 'd.txt', content: 'final' },
        result: { content: 'Wrote d.txt' },
      },
    }).messages;

    expect(messages.filter((message) => message.role === 'tool')).toHaveLength(1);
    const tool = toolMessage(messages, 'call_1');
    expect(tool.streaming).toBe(false);
    expect(tool.status).toBe('complete');
    expect(tool.partialArguments).toBeUndefined();
    expect(tool.arguments).toEqual({ file_path: 'd.txt', content: 'final' });
    expect(tool.content).toBe('{"file_path":"d.txt","content":"final"}');
    expect(tool.result).toEqual({ content: 'Wrote d.txt' });
  });

  it('extracts anthropic-style tool_use content blocks from assistant.message_delta', () => {
    let messages: ConversationMessage[] = [];
    messages = applySessionEvent(messages, 's1', {
      id: 'e1',
      type: 'assistant.message_delta',
      timestamp: BASE_TIME,
      data: {
        turnId: 'turn_1',
        content: [
          { type: 'tool_use', id: 'toolu_1', name: 'edit_file', input: { file_path: 'e.txt', old_string: 'a', new_string: 'b' } },
        ],
      },
    }).messages;
    expect(messages).toHaveLength(1);
    const tool = toolMessage(messages, 'toolu_1');
    expect(tool.streaming).toBe(true);
    expect(tool.arguments).toBe('{"file_path":"e.txt","old_string":"a","new_string":"b"}');
    expect(tool.toolName).toBe('edit_file');
  });

  it('handles tool.execution_update with partial_json and output chunks', () => {
    let messages: ConversationMessage[] = [];
    messages = applySessionEvent(messages, 's1', {
      id: 'e1',
      type: 'tool.execution_update',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_2', toolName: 'write_file', partial_json: '{"content":"one' },
    }).messages;
    messages = applySessionEvent(messages, 's1', {
      id: 'e2',
      type: 'tool.execution_update',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_2', partial_json: ' two"}', outputDelta: 'ok' },
    }).messages;
    expect(messages).toHaveLength(1);
    const tool = toolMessage(messages, 'call_2');
    expect(JSON.parse(tool.partialArguments ?? '{}')).toEqual({ content: 'one two' });
    expect(tool.output).toBe('ok');
    expect(tool.outputDelta).toBe('ok');
    expect(tool.streaming).toBe(true);
  });

  it('settles streaming flags when the session idles', () => {
    let messages: ConversationMessage[] = [];
    messages = applySessionEvent(messages, 's1', {
      id: 'e1',
      type: 'tool.arguments_delta',
      timestamp: BASE_TIME,
      data: { toolCallId: 'call_3', argumentsDelta: '{"a":1}' },
    }).messages;
    const settled = applySessionEvent(messages, 's1', {
      id: 'e2',
      type: 'session.idle',
      timestamp: BASE_TIME,
      data: {},
    });
    expect(settled.streaming).toBe(false);
    expect(toolMessage(settled.messages, 'call_3').streaming).toBe(false);
    expect(toolMessage(settled.messages, 'call_3').status).toBe('complete');
  });

  it('preserves streaming fields in normalizeConversationMessage', () => {
    const message = normalizeConversationMessage(
      {
        id: 'tool:call_9',
        role: 'tool',
        kind: 'tool_call',
        toolCallId: 'call_9',
        content: '{"content":"x"',
        arguments: '{"content":"x"',
        partialArguments: '{"content":"x"',
        streaming: true,
        outputDelta: 'chunk',
        status: 'running',
      },
      0,
      's1',
    );
    expect(message?.streaming).toBe(true);
    expect(message?.partialArguments).toBe('{"content":"x"');
    expect(message?.outputDelta).toBe('chunk');
  });
});
