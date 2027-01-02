import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeRow {
  collection: string;
  id: string;
  data: string;
  updated_at: string;
}

interface FakeDbState {
  records: Map<string, FakeRow>;
  kv: Map<string, string>;
}

interface ChatMessage {
  role: string;
  content: string;
  toolCallId?: string;
}

interface StreamOptions {
  sessionId?: string;
  messages: ChatMessage[];
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}

interface StreamResult {
  content: string;
  toolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
}

const state = vi.hoisted(() => ({
  db: { records: new Map(), kv: new Map() } as FakeDbState,
  rounds: 0,
}));

const rowKey = (collection: string, id: string) => `${collection}\u0000${id}`;
let clock = 0;

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by order e2e tests');
  },
  readKv: (db: FakeDbState, key: string, fallback: unknown) => {
    const value = db.kv.get(key);
    return value === undefined ? fallback : (JSON.parse(value) as unknown);
  },
  writeKv: (db: FakeDbState, key: string, value: unknown) => {
    db.kv.set(key, JSON.stringify(value));
  },
  deleteKv: (db: FakeDbState, key: string) => db.kv.delete(key),
  listRecords: (db: FakeDbState, collection: string) =>
    [...db.records.values()]
      .filter((row) => row.collection === collection)
      .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
      .map((row) => JSON.parse(row.data) as unknown),
  getRecord: (db: FakeDbState, collection: string, id: string) => {
    const row = db.records.get(rowKey(collection, id));
    return row ? (JSON.parse(row.data) as unknown) : undefined;
  },
  upsertRecord: (db: FakeDbState, collection: string, id: string, data: unknown) => {
    clock += 1;
    db.records.set(rowKey(collection, id), {
      collection,
      id,
      data: JSON.stringify(data),
      updated_at: `${String(clock).padStart(10, '0')}-${new Date().toISOString()}`,
    });
  },
  deleteRecord: (db: FakeDbState, collection: string, id: string) => db.records.delete(rowKey(collection, id)),
  countRecords: (db: FakeDbState, collection: string) =>
    [...db.records.values()].filter((row) => row.collection === collection).length,
  listCollections: (db: FakeDbState) => [...new Set([...db.records.values()].map((row) => row.collection))].sort(),
}));

const fakeProvider = {
  id: 'prov-1',
  name: 'Fake Provider',
  kind: 'openai',
  apiKey: 'test-key',
  baseUrl: 'http://localhost',
  models: ['fake-model'],
};

async function fakeStreamChat(options: StreamOptions): Promise<StreamResult> {
  const messages = options.messages ?? [];
  const hasToolResult = messages.some((message) => message.role === 'tool');
  const emit = (text: string) => {
    options.onDelta?.(text);
  };
  if (!hasToolResult) {
    const text = '先说明一下';
    emit(text);
    return {
      content: text,
      toolCalls: [{ id: 'call_before_final', name: 'missing_tool', arguments: { path: 'note.txt' } }],
    };
  }
  const text = '最终答案';
  emit(text);
  return { content: text, toolCalls: [] };
}

vi.mock('../backend/src/engine/llmClient', () => ({
  defaultModelId: () => 'fake-model',
  readActiveModelId: () => 'fake-model',
  listModelOptions: () => [],
  resolveModelSelection: () => ({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  resolveModelForRun: () => Promise.resolve({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  streamChat: async (options: StreamOptions) => fakeStreamChat(options),
}));

const { CommandRegistry } = await import('../backend/src/registry');
const sessionRuntime = await import('../backend/src/commands/sessions');
const { SESSION_COMMANDS } = await import('../shared/src/domain/sessions');
const { normalizeStoredMessages, applyChatEvent } = await import('../frontend/src/features/chats/chatEvents');
const { ConversationTimeline } = await import('../frontend/src/features/conversation/ConversationTimeline');

type AnyRecord = Record<string, any>;

function makeFakeDb() {
  return {
    kv: state.db.kv,
    records: state.db.records,
    prepare: (sql: string) => ({
      run: (...args: unknown[]) => {
        if (/DELETE FROM records/i.test(sql) && args.length === 2) {
          return { changes: state.db.records.delete(rowKey(String(args[0]), String(args[1]))) ? 1 : 0 };
        }
        return { changes: 1 };
      },
      get: (collection: string, id: string) => {
        const row = state.db.records.get(rowKey(collection, id));
        return row ? { data: row.data } : undefined;
      },
      all: (collection: string) =>
        [...state.db.records.values()]
          .filter((row) => row.collection === collection)
          .map((row) => ({ data: row.data })),
    }),
  };
}

function createHarness() {
  const db = makeFakeDb();
  const events: AnyRecord[] = [];
  const registry = new CommandRegistry();
  sessionRuntime.registerCommands(registry as never, {
    db: db as never,
    broadcast: (payload: unknown) => {
      events.push(payload as AnyRecord);
    },
  });
  const ctx = { clientId: 'test', send: () => undefined, broadcast: () => undefined };
  const dispatch = async (type: string, params: AnyRecord): Promise<AnyRecord> =>
    (await registry.dispatch(type, params, ctx as never)) as AnyRecord;
  return { db, events, dispatch };
}

beforeEach(() => {
  clock = 0;
  state.rounds = 0;
  state.db.records.clear();
  state.db.kv.clear();
});

describe('SW6 output order e2e (tools before the final text, persisted/streamed/reloaded)', () => {
  it('persists text → tool_call → final text and renders the tool row before the final answer after reload', async () => {
    const harness = createHarness();
    const created = await harness.dispatch(SESSION_COMMANDS.createSession, { title: '顺序测试' });
    const sessionId: string = created.session_id;
    await harness.dispatch(SESSION_COMMANDS.sendMessage, { session_id: sessionId, text: '检查目录并给出结论' });

    const runtime = sessionRuntime.getSessionSwarmRuntime(harness.db as never)!;
    expect(runtime).toBeTruthy();

    await vi.waitFor(
      () => {
        const idle = harness.events.some(
          (envelope) =>
            envelope.type === 'session_event' &&
            envelope.session_id === sessionId &&
            envelope.event?.type === 'status' &&
            envelope.event?.data?.phase === 'idle',
        );
        expect(idle).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );

    const listed = await harness.dispatch(SESSION_COMMANDS.listSessionMessages, { session_id: sessionId });
    const stored = listed.messages as AnyRecord[];
    const outline = stored
      .filter((message) => message.role !== 'user')
      .map((message) => (message.role === 'tool' ? `tool:${message.toolCallId}` : `text:${message.content}`));
    expect(outline).toEqual(['text:先说明一下', 'tool:call_before_final', 'text:最终答案']);

    const sessionEvents = harness.events.filter(
      (envelope) => envelope.type === 'session_event' && envelope.session_id === sessionId,
    );
    const eventTypes = sessionEvents.map((envelope) => envelope.event?.type);
    const firstTextIndex = sessionEvents.findIndex(
      (envelope) => envelope.event?.type === 'message_completed' && envelope.event?.data?.content === '先说明一下',
    );
    const toolCallIndex = sessionEvents.findIndex((envelope) => envelope.event?.type === 'tool_call');
    const toolResultIndex = sessionEvents.findIndex((envelope) => envelope.event?.type === 'tool_result');
    const finalTextIndex = sessionEvents.findIndex(
      (envelope) => envelope.event?.type === 'message_completed' && envelope.event?.data?.content === '最终答案',
    );
    expect(firstTextIndex).toBeGreaterThanOrEqual(0);
    expect(toolCallIndex).toBeGreaterThanOrEqual(0);
    expect(toolResultIndex).toBeGreaterThanOrEqual(0);
    expect(finalTextIndex).toBeGreaterThanOrEqual(0);
    expect(firstTextIndex).toBeLessThan(toolCallIndex);
    expect(toolCallIndex).toBeLessThan(toolResultIndex);
    expect(toolResultIndex).toBeLessThan(finalTextIndex);
    expect(eventTypes.slice(firstTextIndex, finalTextIndex)).toContain('tool_call');

    let live: AnyRecord[] = [];
    for (const envelope of sessionEvents) {
      const applied = applyChatEvent(live as never, sessionId, envelope.event);
      if (applied.messages) live = applied.messages as AnyRecord[];
    }
    const liveOutline = live
      .filter((message) => message.role !== 'user')
      .map((message) =>
        message.role === 'tool' ? `tool:${message.toolCallId}` : `text:${message.content}`,
      );
    expect(liveOutline).toEqual(['text:先说明一下', 'tool:call_before_final', 'text:最终答案']);

    const reloaded = normalizeStoredMessages({ messages: stored }, sessionId);
    const reloadedOutline = reloaded
      .filter((message) => message.role !== 'user')
      .map((message) =>
        message.role === 'tool' ? `tool:${message.toolCallId}` : `text:${message.content}`,
      );
    expect(reloadedOutline).toEqual(['text:先说明一下', 'tool:call_before_final', 'text:最终答案']);

    const html = renderToStaticMarkup(
      createElement(ConversationTimeline, { messages: reloaded, sessionId }),
    );
    const firstTextAt = html.indexOf('先说明一下');
    const toolAt = html.indexOf('data-testid="tool-call-list"');
    const finalTextAt = html.indexOf('最终答案');
    expect(firstTextAt).toBeGreaterThanOrEqual(0);
    expect(toolAt).toBeGreaterThanOrEqual(0);
    expect(finalTextAt).toBeGreaterThanOrEqual(0);
    expect(firstTextAt).toBeLessThan(toolAt);
    expect(toolAt).toBeLessThan(finalTextAt);
    expect(html).toContain('data-tool-name="missing_tool"');

    runtime.engine.dispose();
  }, 15000);
});
