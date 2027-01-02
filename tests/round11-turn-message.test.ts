import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyChatEvent, normalizeStoredMessages } from '../frontend/src/features/chats/chatEvents';
import { applySessionEvent } from '../frontend/src/features/conversation/conversationApi';
import type { ConversationMessage } from '../frontend/src/features/conversation/types';

interface FakeDb {
  records: Map<string, { collection: string; id: string; data: string; updated_at: string }>;
  kv: Map<string, string>;
}

const state = vi.hoisted(() => ({
  db: {
    records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>(),
    kv: new Map<string, string>(),
  } as FakeDb,
  streamRounds: [] as Array<{ chunks: string[]; content?: string; toolCalls?: Array<Record<string, unknown>> }>,
}));

vi.mock('../backend/src/db', () => {
  const key = (collection: string, id: string) => `${collection}\u0000${id}`;
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by turn message tests');
    },
    readKv: (db: FakeDb, kvKey: string, fallback: unknown) => {
      const value = db.kv.get(kvKey);
      return value === undefined ? fallback : (JSON.parse(value) as unknown);
    },
    writeKv: (db: FakeDb, kvKey: string, value: unknown) => {
      db.kv.set(kvKey, JSON.stringify(value));
    },
    deleteKv: (db: FakeDb, kvKey: string) => db.kv.delete(kvKey),
    listRecords: (db: FakeDb, collection: string) =>
      [...db.records.values()]
        .filter((row) => row.collection === collection)
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
        .map((row) => JSON.parse(row.data) as unknown),
    getRecord: (db: FakeDb, collection: string, id: string) => {
      const row = db.records.get(key(collection, id));
      return row ? (JSON.parse(row.data) as unknown) : undefined;
    },
    upsertRecord: (db: FakeDb, collection: string, id: string, data: unknown) => {
      db.records.set(key(collection, id), {
        collection,
        id,
        data: JSON.stringify(data),
        updated_at: new Date().toISOString(),
      });
    },
    deleteRecord: (db: FakeDb, collection: string, id: string) => db.records.delete(key(collection, id)),
    countRecords: (db: FakeDb, collection: string) =>
      [...db.records.values()].filter((row) => row.collection === collection).length,
    listCollections: (db: FakeDb) => [...new Set([...db.records.values()].map((row) => row.collection))].sort(),
  };
});

const fakeProvider = {
  id: 'prov-1',
  name: 'Fake Provider',
  kind: 'openai',
  apiKey: 'test-key',
  baseUrl: 'http://localhost',
  models: ['fake-model'],
};

vi.mock('../backend/src/engine/llmClient', () => ({
  defaultModelId: () => 'fake-model',
  listModelOptions: () => [],
  resolveModelSelection: () => ({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  resolveModelForRun: () =>
    Promise.resolve({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  streamChat: async (options: { onDelta?: (text: string) => void }) => {
    const round = state.streamRounds.shift();
    if (!round) throw new Error('unexpected streamChat call');
    for (const chunk of round.chunks) options.onDelta?.(chunk);
    return {
      content: round.content ?? round.chunks.join(''),
      toolCalls: round.toolCalls ?? [],
    };
  },
}));

const { createAgentEngine } = await import('../backend/src/engine/index');

interface BroadcastEnvelope {
  type?: string;
  session_id?: string;
  event?: {
    id?: string;
    type?: string;
    source_type?: string;
    timestamp?: string;
    data?: Record<string, unknown>;
  };
}

function storedMessages(): Array<Record<string, unknown>> {
  return [...state.db.records.values()]
    .filter((row) => row.collection === 'messages')
    .map((row) => JSON.parse(row.data) as Record<string, unknown>);
}

function runTurn(userText: string): { events: BroadcastEnvelope[]; assistantMessageId: string } {
  const events: BroadcastEnvelope[] = [];
  const engine = createAgentEngine({
    db: state.db as never,
    broadcast: (payload) => {
      events.push(payload as BroadcastEnvelope);
    },
  });
  const started = engine.startRun('sess-turn', userText, { modelId: 'fake-model' });
  return { events, assistantMessageId: started.assistantMessageId };
}

async function waitForIdle(events: BroadcastEnvelope[]): Promise<void> {
  await vi.waitFor(
    () => {
      const idle = events.some(
        (envelope) =>
          envelope.event?.type === 'status' && envelope.event?.data?.phase === 'idle',
      );
      expect(idle).toBe(true);
    },
    { timeout: 5000, interval: 10 },
  );
}

function ingestLive(events: BroadcastEnvelope[]): ConversationMessage[] {
  let messages: ConversationMessage[] = [];
  for (const envelope of events) {
    const event = envelope.event;
    if (!event || typeof event.type !== 'string') continue;
    const applied = applyChatEvent(messages, 'sess-turn', event);
    if (applied.messages) messages = applied.messages;
  }
  return messages;
}

function summary(messages: ConversationMessage[]) {
  return messages.map((message) => ({
    role: message.role,
    kind: message.kind,
    content: message.content,
    ...(message.toolCallId ? { toolCallId: message.toolCallId } : {}),
  }));
}

beforeEach(() => {
  state.db.records.clear();
  state.db.kv.clear();
  state.streamRounds.length = 0;
});

describe('engine turn assistant message segments', () => {
  it('persists text before a tool call as its own segment so the tool call precedes later text', async () => {
    state.streamRounds.push(
      {
        chunks: ['First ', 'look.'],
        toolCalls: [{ id: 'call_1', name: 'missing_tool', arguments: { path: 'a.txt' } }],
      },
      { chunks: ['After ', 'tool done.'] },
    );
    const { events, assistantMessageId } = runTurn('check the file');
    await waitForIdle(events);

    const messageCompleted = events.filter((envelope) => envelope.event?.type === 'message_completed');
    expect(messageCompleted).toHaveLength(2);
    expect(messageCompleted[0].event?.data?.messageId).toBe(assistantMessageId);
    expect(messageCompleted[0].event?.data?.content).toBe('First look.');
    const secondMessageId = messageCompleted[1].event?.data?.messageId;
    expect(secondMessageId).not.toBe(assistantMessageId);
    expect(messageCompleted[1].event?.data?.content).toBe('After tool done.');

    const deltas = events.filter((envelope) => envelope.event?.type === 'message_delta');
    expect(deltas.length).toBeGreaterThanOrEqual(4);
    const firstDeltas = deltas.filter((envelope) => envelope.event?.data?.messageId === assistantMessageId);
    const secondDeltas = deltas.filter((envelope) => envelope.event?.data?.messageId === secondMessageId);
    expect(firstDeltas.map((envelope) => envelope.event?.data?.deltaContent).join('')).toBe('First look.');
    expect(secondDeltas.map((envelope) => envelope.event?.data?.deltaContent).join('')).toBe('After tool done.');
    expect(firstDeltas.length + secondDeltas.length).toBe(deltas.length);

    const persisted = storedMessages();
    const ordered = persisted
      .slice()
      .sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)));
    expect(ordered.map((message) => `${message.role}:${message.kind}`)).toEqual([
      'user:text',
      'assistant:text',
      'tool:tool_call',
      'assistant:text',
    ]);
    const assistantRows = ordered.filter((message) => message.role === 'assistant' && message.kind === 'text');
    expect(assistantRows[0].id).toBe(assistantMessageId);
    expect(assistantRows[0].content).toBe('First look.');
    expect(assistantRows[0].status).toBe('complete');
    expect(assistantRows[1].id).toBe(secondMessageId);
    expect(assistantRows[1].content).toBe('After tool done.');
    expect(assistantRows[1].status).toBe('complete');
    expect((ordered[2] as Record<string, unknown>).toolCallId).toBe('call_1');

    const live = ingestLive(events);
    const reloaded = normalizeStoredMessages({ messages: ordered }, 'sess-turn');
    expect(summary(live)).toEqual(summary(reloaded));
    expect(summary(live).map((message) => message.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
    expect(summary(live).map((message) => message.content)).toEqual([
      'check the file',
      'First look.',
      JSON.stringify({ path: 'a.txt' }),
      'After tool done.',
    ]);
  });

  it('keeps interleaved order across multiple tool rounds and uses the turn id for the first text segment', async () => {
    state.streamRounds.push(
      {
        chunks: ['Step one.'],
        toolCalls: [{ id: 'call_a', name: 'missing_tool', arguments: {} }],
      },
      {
        chunks: ['Step two.'],
        toolCalls: [{ id: 'call_b', name: 'missing_tool', arguments: {} }],
      },
      { chunks: ['Final', ' answer.'] },
    );
    const { events, assistantMessageId } = runTurn('multi round');
    await waitForIdle(events);

    const messageCompleted = events.filter((envelope) => envelope.event?.type === 'message_completed');
    expect(messageCompleted.map((envelope) => envelope.event?.data?.content)).toEqual([
      'Step one.',
      'Step two.',
      'Final answer.',
    ]);
    const messageIds = messageCompleted.map((envelope) => String(envelope.event?.data?.messageId));
    expect(messageIds[0]).toBe(assistantMessageId);
    expect(new Set(messageIds).size).toBe(3);

    const ordered = storedMessages()
      .slice()
      .sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)));
    expect(ordered.map((message) => `${message.role}:${message.kind}`)).toEqual([
      'user:text',
      'assistant:text',
      'tool:tool_call',
      'assistant:text',
      'tool:tool_call',
      'assistant:text',
    ]);
    const assistantRows = ordered.filter((message) => message.role === 'assistant' && message.kind === 'text');
    expect(assistantRows.map((message) => message.id)).toEqual(messageIds);
    expect(assistantRows.map((message) => message.content)).toEqual(['Step one.', 'Step two.', 'Final answer.']);

    const live = ingestLive(events);
    const reloaded = normalizeStoredMessages({ messages: ordered }, 'sess-turn');
    expect(summary(live)).toEqual(summary(reloaded));
    expect(summary(live).map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'assistant',
      'tool',
      'assistant',
    ]);
  });

  it('starts the first text segment after a leading tool call with the turn assistantMessageId', async () => {
    state.streamRounds.push(
      {
        chunks: [],
        content: '',
        toolCalls: [{ id: 'call_2', name: 'missing_tool', arguments: {} }],
      },
      { chunks: ['Final ', 'answer.'] },
    );
    const { events, assistantMessageId } = runTurn('tool first');
    await waitForIdle(events);

    const persisted = storedMessages();
    const assistantRows = persisted.filter((message) => message.role === 'assistant' && message.kind === 'text');
    expect(assistantRows).toHaveLength(1);
    expect(assistantRows[0].id).toBe(assistantMessageId);
    expect(assistantRows[0].content).toBe('Final answer.');

    const live = ingestLive(events);
    const reloaded = normalizeStoredMessages({ messages: persisted }, 'sess-turn');
    expect(summary(live)).toEqual(summary(reloaded));
    expect(summary(live).map((message) => message.role)).toEqual(['user', 'tool', 'assistant']);
  });
});

describe('frontend ingest keeps text, tool and continuation text in order', () => {
  it('keeps the tool call between the pre-tool and post-tool text segments in chatEvents', () => {
    let messages: ConversationMessage[] = [];
    const assistantId = 'msg_assistant_turn';
    const steps: Array<Parameters<typeof applyChatEvent>[2]> = [
      { type: 'message_delta', timestamp: '2026-12-30T10:00:00.000Z', data: { messageId: assistantId, deltaContent: 'Before' } },
      { type: 'message_completed', timestamp: '2026-12-30T10:00:01.000Z', data: { messageId: assistantId, content: 'Before', status: 'complete' } },
      { type: 'tool_call', timestamp: '2026-12-30T10:00:02.000Z', data: { toolCallId: 'call_9', toolName: 'read_file', arguments: { path: 'a.txt' } } },
      { type: 'tool_result', timestamp: '2026-12-30T10:00:03.000Z', data: { toolCallId: 'call_9', toolName: 'read_file', success: true, result: { content: 'ok' } } },
      { type: 'message_delta', timestamp: '2026-12-30T10:00:04.000Z', data: { messageId: 'msg_assistant_turn_2', deltaContent: 'After' } },
      { type: 'message_completed', timestamp: '2026-12-30T10:00:05.000Z', data: { messageId: 'msg_assistant_turn_2', content: 'After', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applyChatEvent(messages, 'sess-turn', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(messages.map((message) => `${message.role}:${message.content}`)).toEqual([
      'assistant:Before',
      'tool:{"path":"a.txt"}',
      'assistant:After',
    ]);
    expect(messages[0].id).toBe(assistantId);
    expect(messages[0].createdAt).toBe('2026-12-30T10:00:00.000Z');
    expect(messages[0].status).toBe('complete');
    expect(messages[2].status).toBe('complete');
  });

  it('keeps the tool call between text segments in conversationApi session events', () => {
    let messages: ConversationMessage[] = [];
    const assistantId = 'msg_assistant_turn';
    const steps: Array<Parameters<typeof applySessionEvent>[2]> = [
      { id: 'e1', type: 'assistant.message_delta', timestamp: '2026-12-30T10:00:00.000Z', data: { messageId: assistantId, deltaContent: 'Before' } },
      { id: 'e2', type: 'tool.execution_start', timestamp: '2026-12-30T10:00:01.000Z', data: { toolCallId: 'call_10', toolName: 'read_file', arguments: { path: 'a.txt' } } },
      { id: 'e3', type: 'tool.execution_complete', timestamp: '2026-12-30T10:00:02.000Z', data: { toolCallId: 'call_10', toolName: 'read_file', success: true, result: { content: 'ok' } } },
      { id: 'e4', type: 'assistant.message_delta', timestamp: '2026-12-30T10:00:03.000Z', data: { messageId: 'msg_assistant_turn_2', deltaContent: 'After' } },
      { id: 'e5', type: 'assistant.message', timestamp: '2026-12-30T10:00:04.000Z', data: { messageId: 'msg_assistant_turn_2', content: 'After', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applySessionEvent(messages, 'sess-turn', step);
      if (applied.messages) messages = applied.messages;
    }

    expect(messages.map((message) => `${message.role}:${message.content}`)).toEqual([
      'assistant:Before',
      'tool:{"path":"a.txt"}',
      'assistant:After',
    ]);
    expect(messages[0].id).toBe(assistantId);
    expect(messages[0].createdAt).toBe('2026-12-30T10:00:00.000Z');
  });
});

describe('turn message source contract', () => {
  it('engine uses a fresh assistant message per text segment and keeps the turn id for the first segment', () => {
    const engineSource = readFileSync(resolve(process.cwd(), 'backend/src/engine/index.ts'), 'utf8');
    expect(engineSource).not.toContain('ASSISTANT_SEGMENT_SEPARATOR');
    expect(engineSource).not.toContain('assistantContent');
    expect(engineSource).toContain('const assistantMessageId = run.assistantMessageId;');
    expect(engineSource).toContain('const roundMessageId = run.assistantMessageIdUsed ? `msg_${randomUUID()}` : assistantMessageId;');
    expect(engineSource).toContain('run.pendingMessages.delete(roundMessageId);');
    expect(engineSource).toContain('messageId: roundMessageId,');
  });

  it('frontend ingest reopens completed assistant text rows on continuation deltas', () => {
    const chatEventsSource = readFileSync(resolve(process.cwd(), 'frontend/src/features/chats/chatEvents.ts'), 'utf8');
    const conversationSource = readFileSync(
      resolve(process.cwd(), 'frontend/src/features/conversation/conversationApi.ts'),
      'utf8',
    );
    for (const source of [chatEventsSource, conversationSource]) {
      expect(source).toContain("(existing.role !== 'assistant' || existing.kind !== 'text')");
    }
  });
});
