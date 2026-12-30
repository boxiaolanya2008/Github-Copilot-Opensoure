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

describe('engine turn assistant message reuse', () => {
  it('keeps assistant text before and after a tool call in one message joined by a blank line', async () => {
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
    expect(messageCompleted).toHaveLength(1);
    expect(messageCompleted[0].event?.data?.messageId).toBe(assistantMessageId);
    expect(messageCompleted[0].event?.data?.content).toBe('First look.\n\nAfter tool done.');

    const deltas = events.filter((envelope) => envelope.event?.type === 'message_delta');
    expect(deltas.length).toBeGreaterThanOrEqual(4);
    expect(new Set(deltas.map((envelope) => envelope.event?.data?.messageId))).toEqual(new Set([assistantMessageId]));
    expect(deltas.map((envelope) => envelope.event?.data?.deltaContent).join('')).toBe('First look.\n\nAfter tool done.');

    const persisted = storedMessages();
    const assistantRows = persisted.filter((message) => message.role === 'assistant' && message.kind === 'text');
    expect(assistantRows).toHaveLength(1);
    expect(assistantRows[0].id).toBe(assistantMessageId);
    expect(assistantRows[0].content).toBe('First look.\n\nAfter tool done.');
    expect(assistantRows[0].status).toBe('complete');
    expect(persisted.filter((message) => message.role === 'tool')).toHaveLength(1);

    const live = ingestLive(events);
    const reloaded = normalizeStoredMessages({ messages: persisted }, 'sess-turn');
    expect(summary(live)).toEqual(summary(reloaded));
    expect(live.filter((message) => message.role === 'assistant')).toHaveLength(1);
    expect(live.find((message) => message.role === 'assistant')?.content).toBe('First look.\n\nAfter tool done.');
  });

  it('starts the single assistant message after a leading tool call without splitting later text', async () => {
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

describe('frontend ingest keeps one assistant row across tool rounds', () => {
  it('appends continuation deltas after an intermediate completion into the same chatEvents message', () => {
    let messages: ConversationMessage[] = [];
    const assistantId = 'msg_assistant_turn';
    const steps: Array<Parameters<typeof applyChatEvent>[2]> = [
      { type: 'message_delta', timestamp: '2026-12-30T10:00:00.000Z', data: { messageId: assistantId, deltaContent: 'Before' } },
      { type: 'message_completed', timestamp: '2026-12-30T10:00:01.000Z', data: { messageId: assistantId, content: 'Before', status: 'complete' } },
      { type: 'tool_call', timestamp: '2026-12-30T10:00:02.000Z', data: { toolCallId: 'call_9', toolName: 'read_file', arguments: { path: 'a.txt' } } },
      { type: 'tool_result', timestamp: '2026-12-30T10:00:03.000Z', data: { toolCallId: 'call_9', toolName: 'read_file', success: true, result: { content: 'ok' } } },
      { type: 'message_delta', timestamp: '2026-12-30T10:00:04.000Z', data: { messageId: assistantId, deltaContent: '\n\nAfter' } },
      { type: 'message_completed', timestamp: '2026-12-30T10:00:05.000Z', data: { messageId: assistantId, content: 'Before\n\nAfter', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applyChatEvent(messages, 'sess-turn', step);
      if (applied.messages) messages = applied.messages;
    }

    const assistants = messages.filter((message) => message.role === 'assistant' && message.kind === 'text');
    expect(assistants).toHaveLength(1);
    expect(assistants[0].id).toBe(assistantId);
    expect(assistants[0].content).toBe('Before\n\nAfter');
    expect(assistants[0].createdAt).toBe('2026-12-30T10:00:00.000Z');
    expect(assistants[0].status).toBe('complete');
    expect(messages.filter((message) => message.role === 'tool')).toHaveLength(1);
  });

  it('keeps one assistant row across a tool call in conversationApi session events', () => {
    let messages: ConversationMessage[] = [];
    const assistantId = 'msg_assistant_turn';
    const steps: Array<Parameters<typeof applySessionEvent>[2]> = [
      { id: 'e1', type: 'assistant.message_delta', timestamp: '2026-12-30T10:00:00.000Z', data: { messageId: assistantId, deltaContent: 'Before' } },
      { id: 'e2', type: 'tool.execution_start', timestamp: '2026-12-30T10:00:01.000Z', data: { toolCallId: 'call_10', toolName: 'read_file', arguments: { path: 'a.txt' } } },
      { id: 'e3', type: 'tool.execution_complete', timestamp: '2026-12-30T10:00:02.000Z', data: { toolCallId: 'call_10', toolName: 'read_file', success: true, result: { content: 'ok' } } },
      { id: 'e4', type: 'assistant.message_delta', timestamp: '2026-12-30T10:00:03.000Z', data: { messageId: assistantId, deltaContent: '\n\nAfter' } },
      { id: 'e5', type: 'assistant.message', timestamp: '2026-12-30T10:00:04.000Z', data: { messageId: assistantId, content: 'Before\n\nAfter', status: 'complete' } },
    ];
    for (const step of steps) {
      const applied = applySessionEvent(messages, 'sess-turn', step);
      if (applied.messages) messages = applied.messages;
    }

    const assistants = messages.filter((message) => message.role === 'assistant' && message.kind === 'text');
    expect(assistants).toHaveLength(1);
    expect(assistants[0].id).toBe(assistantId);
    expect(assistants[0].content).toBe('Before\n\nAfter');
    expect(assistants[0].createdAt).toBe('2026-12-30T10:00:00.000Z');
    expect(messages.filter((message) => message.role === 'tool')).toHaveLength(1);
  });
});

describe('turn message source contract', () => {
  it('engine reuses one assistantMessageId and separator across tool rounds', () => {
    const engineSource = readFileSync(resolve(process.cwd(), 'backend/src/engine/index.ts'), 'utf8');
    expect(engineSource).not.toContain('const roundMessageId');
    expect(engineSource).not.toContain('ensureRoundMessage');
    expect(engineSource).toContain("const ASSISTANT_SEGMENT_SEPARATOR = '\\n\\n';");
    expect(engineSource).toContain('const assistantMessageId = run.assistantMessageId;');
    expect(engineSource).toContain('run.pendingMessages.delete(assistantMessageId);');
    expect(engineSource).toContain('messageId: assistantMessageId,');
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
