import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', () => {
  interface FakeDb {
    kv: Map<string, string>;
    records: Map<string, { collection: string; id: string; data: string; updated_at: string }>;
  }
  const key = (collection: string, id: string) => `${collection}\u0000${id}`;
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by the streaming tool argument tests');
    },
    readKv: (db: FakeDb, kvKey: string, fallback: unknown) => {
      const value = db.kv.get(kvKey);
      if (value === undefined) return fallback;
      try {
        return JSON.parse(value) as unknown;
      } catch {
        return fallback;
      }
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
      if (!row) return undefined;
      try {
        return JSON.parse(row.data) as unknown;
      } catch {
        return undefined;
      }
    },
    upsertRecord: (db: FakeDb, collection: string, id: string, data: unknown) => {
      db.records.set(key(collection, id), { collection, id, data: JSON.stringify(data), updated_at: new Date().toISOString() });
    },
    deleteRecord: (db: FakeDb, collection: string, id: string) => db.records.delete(key(collection, id)),
    countRecords: (db: FakeDb, collection: string) => [...db.records.values()].filter((row) => row.collection === collection).length,
    listCollections: (db: FakeDb) => [...new Set([...db.records.values()].map((row) => row.collection))].sort(),
  };
});

const { createAgentEngine } = await import('../src/engine/index');
const { streamChat } = await import('../src/llm/client');
const builders = await import('../src/engine/sessionEvents');

interface RecordedEvent {
  id: string;
  type: string;
  source_type: string;
  kind: string;
  timestamp: string;
  ephemeral?: boolean;
  data: Record<string, unknown>;
}

interface RecordedFrame {
  type: 'session_event';
  session_id: string;
  event: RecordedEvent;
}

interface FakeRow {
  collection: string;
  id: string;
  data: string;
  updated_at: string;
}

function createFakeDb() {
  return { kv: new Map<string, string>(), records: new Map<string, FakeRow>() };
}

function putRecord(db: ReturnType<typeof createFakeDb>, collection: string, id: string, data: unknown): void {
  db.records.set(`${collection}\u0000${id}`, {
    collection,
    id,
    data: JSON.stringify(data),
    updated_at: new Date().toISOString(),
  });
}

function seedProvider(db: ReturnType<typeof createFakeDb>, kind: 'openai' | 'anthropic', model: string): void {
  putRecord(db, 'model_providers', 'p1', {
    id: 'p1',
    name: 'Fake Provider',
    kind,
    baseUrl: kind === 'anthropic' ? 'http://fake.local' : 'http://fake.local/v1',
    apiKey: 'test-key',
    models: [model],
    enabled: true,
  });
}

function sseResponse(chunks: string[]): Response {
  return new Response(chunks.join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

function openAiSse(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

function anthropicSse(payload: unknown, event: string): string {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function createEngineRecorder(db: ReturnType<typeof createFakeDb>) {
  const frames: RecordedFrame[] = [];
  let settle: (phase: string) => void = () => undefined;
  const finished = new Promise<string>((resolve) => {
    settle = resolve;
  });
  const engine = createAgentEngine({
    db: db as never,
    broadcast: (payload) => {
      frames.push(payload as RecordedFrame);
    },
    onRunStateChange: (change) => {
      if (change.phase === 'completed' || change.phase === 'failed' || change.phase === 'aborted') settle(change.phase);
    },
  });
  const events = (): RecordedEvent[] => frames.map((frame) => frame.event);
  return { engine, frames, events, finished };
}

describe('tool_call_delta event builder', () => {
  it('emits an ephemeral assistant.tool_call_delta envelope', () => {
    const ctx = { sessionId: 's1', turnId: 'turn_1', timestamp: '2026-12-30T00:00:00.000Z' };
    const envelope = builders.buildToolCallDeltaEvent(ctx, {
      toolCallId: 'call_1',
      toolName: 'write_file',
      argumentsDelta: '{"path":"a.txt","content":"hi',
      contentField: 'content',
      contentDelta: 'hi',
      index: 0,
    });
    expect(envelope).toMatchObject({
      type: 'session_event',
      session_id: 's1',
      event: {
        type: 'tool_call_delta',
        source_type: 'assistant.tool_call_delta',
        kind: 'delta',
        ephemeral: true,
        timestamp: ctx.timestamp,
        data: {
          toolCallId: 'call_1',
          toolName: 'write_file',
          turnId: 'turn_1',
          argumentsDelta: '{"path":"a.txt","content":"hi',
          contentField: 'content',
          contentDelta: 'hi',
          index: 0,
        },
      },
    });
  });
});

describe('engine streams tool argument deltas (OpenAI)', () => {
  it('broadcasts incremental deltas before tool execution and keeps the final event compatible', async () => {
    const db = createFakeDb();
    seedProvider(db, 'openai', 'gpt-test');
    db.kv.set('active_model', JSON.stringify('p1::gpt-test'));

    let requestCount = 0;
    globalThis.fetch = vi.fn(async () => {
      requestCount += 1;
      if (requestCount === 1) {
        return sseResponse([
          openAiSse({
            choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_w1', type: 'function', function: { name: 'write_file', arguments: '{"path":"a.txt","content":"line1\\n' } }] } }],
          }),
          openAiSse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'line2\\n' } }] } }] }),
          openAiSse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'line3"}' } }] } }] }),
          openAiSse({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }),
          'data: [DONE]\n\n',
        ]);
      }
      return sseResponse([
        openAiSse({ choices: [{ delta: { content: 'Done' } }] }),
        openAiSse({ choices: [{ delta: {}, finish_reason: 'stop' }] }),
        'data: [DONE]\n\n',
      ]);
    }) as unknown as typeof fetch;

    const { engine, frames, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'write a file');
    expect(await finished).toBe('completed');

    for (const frame of frames) {
      expect(frame.type).toBe('session_event');
      expect(frame.session_id).toBe('s1');
    }

    const all = events();
    const deltaEvents = all.filter((event) => event.source_type === 'assistant.tool_call_delta');
    expect(deltaEvents.length).toBe(3);
    for (const event of deltaEvents) {
      expect(event.type).toBe('tool_call_delta');
      expect(event.kind).toBe('delta');
      expect(event.ephemeral).toBe(true);
      expect(event.data.toolCallId).toBe('call_w1');
      expect(event.data.toolName).toBe('write_file');
      expect(event.data.turnId).toBeTypeOf('string');
      expect(event.data.index).toBe(0);
    }
    expect(deltaEvents.map((event) => event.data.argumentsDelta).join('')).toBe('{"path":"a.txt","content":"line1\\nline2\\nline3"}');
    expect(deltaEvents.map((event) => event.data.contentField)).toEqual(['content', 'content', 'content']);
    expect(deltaEvents.map((event) => event.data.contentDelta).join('')).toBe('line1\nline2\nline3');

    const sourceTypes = all.map((event) => event.source_type);
    const startIndex = sourceTypes.indexOf('tool.execution_start');
    expect(startIndex).toBeGreaterThan(0);
    for (const event of deltaEvents) {
      expect(all.indexOf(event)).toBeLessThan(startIndex);
    }
    expect(sourceTypes.filter((type) => type === 'assistant.tool_call_delta').length).toBe(3);
    expect(sourceTypes).toContain('tool.execution_update');
    expect(sourceTypes).toContain('tool.execution_complete');

    const start = all[startIndex];
    expect(start.type).toBe('tool_call');
    expect(start.data.toolCallId).toBe('call_w1');
    expect(start.data.toolName).toBe('write_file');
    expect(start.data.arguments).toEqual({ path: 'a.txt', content: 'line1\nline2\nline3' });

    const completeIndex = sourceTypes.indexOf('tool.execution_complete');
    expect(completeIndex).toBeGreaterThan(startIndex);
    const complete = all[completeIndex];
    expect(complete.data.toolCallId).toBe('call_w1');
    expect(complete.data.toolName).toBe('write_file');

    const withoutDeltas = all.filter((event) => event.type !== 'tool_call_delta');
    expect(withoutDeltas.map((event) => event.source_type)).toContain('assistant.turn_end');
    expect(withoutDeltas.at(-1)?.source_type).toBe('session.idle');
  });
});

describe('engine streams pre-tool text ahead of tool deltas', () => {
  it('keeps text deltas, tool argument deltas and the final text segment in stream order', async () => {
    const db = createFakeDb();
    seedProvider(db, 'openai', 'gpt-test');
    db.kv.set('active_model', JSON.stringify('p1::gpt-test'));

    let requestCount = 0;
    globalThis.fetch = vi.fn(async () => {
      requestCount += 1;
      if (requestCount === 1) {
        return sseResponse([
          openAiSse({ choices: [{ delta: { content: 'Checking ' } }] }),
          openAiSse({ choices: [{ delta: { content: 'the directory.' } }] }),
          openAiSse({
            choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_l1', type: 'function', function: { name: 'list_dir', arguments: '{"path":"."}' } }] } }],
          }),
          openAiSse({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }),
          'data: [DONE]\n\n',
        ]);
      }
      return sseResponse([
        openAiSse({ choices: [{ delta: { content: 'All done' } }] }),
        openAiSse({ choices: [{ delta: {}, finish_reason: 'stop' }] }),
        'data: [DONE]\n\n',
      ]);
    }) as unknown as typeof fetch;

    const { engine, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'look around');
    expect(await finished).toBe('completed');

    const all = events();
    const textDeltas = all.filter((event) => event.source_type === 'assistant.message_delta');
    expect(textDeltas.map((event) => event.data.deltaContent).join('')).toBe('Checking the directory.All done');
    const firstRoundDeltas = textDeltas.slice(0, 2);
    expect(firstRoundDeltas.every((event) => event.data.messageId === textDeltas[0].data.messageId)).toBe(true);
    expect(textDeltas[2].data.messageId).not.toBe(textDeltas[0].data.messageId);

    const toolDeltaIndex = all.findIndex((event) => event.source_type === 'assistant.tool_call_delta');
    const toolStartIndex = all.findIndex((event) => event.source_type === 'tool.execution_start');
    const toolCompleteIndex = all.findIndex((event) => event.source_type === 'tool.execution_complete');
    expect(all.indexOf(firstRoundDeltas[1])).toBeLessThan(toolDeltaIndex);
    expect(toolDeltaIndex).toBeLessThan(toolStartIndex);
    expect(toolStartIndex).toBeLessThan(toolCompleteIndex);
    expect(toolCompleteIndex).toBeLessThan(all.indexOf(textDeltas[2]));

    const completed = all.filter((event) => event.type === 'message_completed');
    expect(completed.map((event) => event.data.content)).toEqual(['Checking the directory.', 'All done']);
    expect(completed[0].data.messageId).toBe(firstRoundDeltas[0].data.messageId);
    expect(completed[1].data.messageId).toBe(textDeltas[2].data.messageId);
  });
});

describe('engine streams tool argument deltas (Anthropic)', () => {
  it('surfaces input_json_delta fragments and decoded new_string content', async () => {
    const db = createFakeDb();
    seedProvider(db, 'anthropic', 'claude-test');
    db.kv.set('active_model', JSON.stringify('p1::claude-test'));

    let requestCount = 0;
    globalThis.fetch = vi.fn(async () => {
      requestCount += 1;
      if (requestCount === 1) {
        return sseResponse([
          anthropicSse({ type: 'message_start', message: { id: 'msg_1', usage: { input_tokens: 8 } } }, 'message_start'),
          anthropicSse(
            { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_e1', name: 'edit_file', input: {} } },
            'content_block_start',
          ),
          anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"path":"b.ts","new_string":"const a = 1;\\n' } }, 'content_block_delta'),
          anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: 'const b = 2;\\n' } }, 'content_block_delta'),
          anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: 'const c = 3;\\n"}' } }, 'content_block_delta'),
          anthropicSse({ type: 'content_block_stop', index: 0 }, 'content_block_stop'),
          anthropicSse({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } }, 'message_delta'),
          anthropicSse({ type: 'message_stop' }, 'message_stop'),
        ]);
      }
      return sseResponse([
        anthropicSse({ type: 'message_start', message: { id: 'msg_2' } }, 'message_start'),
        anthropicSse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, 'content_block_start'),
        anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Edited' } }, 'content_block_delta'),
        anthropicSse({ type: 'content_block_stop', index: 0 }, 'content_block_stop'),
        anthropicSse({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }, 'message_delta'),
        anthropicSse({ type: 'message_stop' }, 'message_stop'),
      ]);
    }) as unknown as typeof fetch;

    const { engine, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'edit b.ts');
    expect(await finished).toBe('completed');

    const all = events();
    const deltaEvents = all.filter((event) => event.source_type === 'assistant.tool_call_delta');
    expect(deltaEvents.length).toBe(3);
    for (const event of deltaEvents) {
      expect(event.type).toBe('tool_call_delta');
      expect(event.kind).toBe('delta');
      expect(event.ephemeral).toBe(true);
      expect(event.data.toolCallId).toBe('toolu_e1');
      expect(event.data.toolName).toBe('edit_file');
    }
    expect(deltaEvents.map((event) => event.data.argumentsDelta).join('')).toBe(
      '{"path":"b.ts","new_string":"const a = 1;\\nconst b = 2;\\nconst c = 3;\\n"}',
    );
    expect(deltaEvents.map((event) => event.data.contentField)).toEqual(['new_string', 'new_string', 'new_string']);
    expect(deltaEvents.map((event) => event.data.contentDelta).join('')).toBe('const a = 1;\nconst b = 2;\nconst c = 3;\n');

    const sourceTypes = all.map((event) => event.source_type);
    const startIndex = sourceTypes.indexOf('tool.execution_start');
    expect(startIndex).toBeGreaterThan(0);
    expect(sourceTypes.indexOf('assistant.tool_call_delta')).toBeLessThan(startIndex);
    const start = all[startIndex];
    expect(start.data.toolCallId).toBe('toolu_e1');
    expect(start.data.toolName).toBe('edit_file');
    expect(start.data.arguments).toEqual({ path: 'b.ts', new_string: 'const a = 1;\nconst b = 2;\nconst c = 3;\n' });
  });
});

describe('llm/client streamChat tool argument deltas', () => {
  it('reports OpenAI argument fragments and decoded content before the final tool call', async () => {
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        openAiSse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_f1', type: 'function', function: { name: 'write_file', arguments: '{"path":"c.txt","content":"ab' } }] } }] }),
        openAiSse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'c"}' } }] } }] }),
        openAiSse({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }),
        'data: [DONE]\n\n',
      ]),
    ) as unknown as typeof fetch;

    const deltas: Array<{ id: string; name: string; argumentsDelta: string; arguments: string; contentField?: string; contentDelta?: string }> = [];
    const order: string[] = [];
    const result = await streamChat({
      provider: { id: 'p1', name: 'Fake', kind: 'openai', baseUrl: 'http://fake.local/v1', apiKey: 'key' },
      model: 'gpt-test',
      messages: [{ role: 'user', content: 'write' }],
      onToolCallDelta: (delta) => {
        order.push('delta');
        deltas.push(delta);
      },
      onToolCall: () => order.push('call'),
    });

    expect(order).toEqual(['delta', 'delta', 'call']);
    expect(deltas.map((delta) => delta.argumentsDelta).join('')).toBe('{"path":"c.txt","content":"abc"}');
    expect(deltas.map((delta) => delta.contentDelta ?? '').join('')).toBe('abc');
    expect(deltas.every((delta) => delta.id === 'call_f1' && delta.name === 'write_file')).toBe(true);
    expect(result.toolCalls).toEqual([{ id: 'call_f1', name: 'write_file', arguments: '{"path":"c.txt","content":"abc"}' }]);
  });

  it('reports Anthropic input_json_delta fragments before the final tool call', async () => {
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        anthropicSse({ type: 'message_start', message: { id: 'msg_a' } }, 'message_start'),
        anthropicSse({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_a1', name: 'write_file', input: {} } }, 'content_block_start'),
        anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"path":"d.txt","content":"xy' } }, 'content_block_delta'),
        anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: 'z"}' } }, 'content_block_delta'),
        anthropicSse({ type: 'content_block_stop', index: 0 }, 'content_block_stop'),
        anthropicSse({ type: 'message_delta', delta: { stop_reason: 'tool_use' } }, 'message_delta'),
        anthropicSse({ type: 'message_stop' }, 'message_stop'),
      ]),
    ) as unknown as typeof fetch;

    const deltas: Array<{ id: string; name: string; argumentsDelta: string; contentDelta?: string }> = [];
    const result = await streamChat({
      provider: { id: 'p2', name: 'Fake', kind: 'anthropic', baseUrl: 'http://fake.local', apiKey: 'key' },
      model: 'claude-test',
      messages: [{ role: 'user', content: 'write' }],
      onToolCallDelta: (delta) => deltas.push(delta),
    });

    expect(deltas).toHaveLength(2);
    expect(deltas.every((delta) => delta.id === 'toolu_a1' && delta.name === 'write_file')).toBe(true);
    expect(deltas.map((delta) => delta.argumentsDelta).join('')).toBe('{"path":"d.txt","content":"xyz"}');
    expect(deltas.map((delta) => delta.contentDelta ?? '').join('')).toBe('xyz');
    expect(result.toolCalls).toEqual([{ id: 'toolu_a1', name: 'write_file', arguments: '{"path":"d.txt","content":"xyz"}' }]);
  });
});
