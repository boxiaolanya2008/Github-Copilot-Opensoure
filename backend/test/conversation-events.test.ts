import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
      throw new Error('openDatabase is not used by the event tests');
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
const { streamChat } = await import('../src/engine/llmClient');
const { NO_MODEL_PROVIDER_MESSAGE } = await import('../../shared/src/domain/sessions');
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

function listCollection(db: ReturnType<typeof createFakeDb>, collection: string): Array<Record<string, unknown>> {
  return [...db.records.values()]
    .filter((row) => row.collection === collection)
    .map((row) => JSON.parse(row.data) as Record<string, unknown>);
}

function seedProvider(db: ReturnType<typeof createFakeDb>, model = 'gpt-test'): void {
  putRecord(db, 'model_providers', 'p1', {
    id: 'p1',
    name: 'Fake Provider',
    kind: 'openai',
    baseUrl: 'http://fake.local/v1',
    apiKey: 'test-key',
    models: [model],
    enabled: true,
  });
}

function sseResponse(chunks: string[]): Response {
  const body = chunks.join('');
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

function openAiSse(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

function anthropicSse(payload: unknown, event: string): string {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

const originalFetch = globalThis.fetch;
const tempDirs: string[] = [];

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const dir of tempDirs.splice(0)) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Temp cleanup is best-effort.
    }
  }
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

describe('session event builders', () => {
  it('builds reasoning, tool lifecycle, error and abort envelopes with aligned fields', () => {
    const ctx = { sessionId: 's1', turnId: 'turn_1', timestamp: '2026-12-30T00:00:00.000Z' };

    const reasoningDelta = builders.buildReasoningDeltaEvent(ctx, { reasoningId: 'rsn_1', deltaContent: 'think' });
    expect(reasoningDelta).toMatchObject({
      type: 'session_event',
      session_id: 's1',
      event: {
        type: 'reasoning_delta',
        source_type: 'assistant.reasoning_delta',
        kind: 'delta',
        ephemeral: true,
        timestamp: ctx.timestamp,
        data: { reasoningId: 'rsn_1', deltaContent: 'think', turnId: 'turn_1' },
      },
    });

    const reasoning = builders.buildReasoningEvent(ctx, { reasoningId: 'rsn_1', content: 'think more', durationMs: 42 });
    expect(reasoning.event).toMatchObject({
      type: 'reasoning',
      source_type: 'assistant.reasoning',
      kind: 'message',
      data: { reasoningId: 'rsn_1', content: 'think more', reasoningText: 'think more', durationMs: 42, turnId: 'turn_1' },
    });
    expect(reasoning.event.ephemeral).toBeUndefined();

    const start = builders.buildToolStartEvent(ctx, {
      toolCallId: 'call_1',
      toolName: 'run_command',
      arguments: { command: 'ls' },
      startedAt: '2026-12-30T00:00:01.000Z',
    });
    expect(start.event).toMatchObject({
      type: 'tool_call',
      source_type: 'tool.execution_start',
      kind: 'message',
      data: {
        toolCallId: 'call_1',
        toolName: 'run_command',
        arguments: { command: 'ls' },
        turnId: 'turn_1',
        status: 'running',
        startedAt: '2026-12-30T00:00:01.000Z',
      },
    });

    const update = builders.buildToolUpdateEvent(ctx, {
      toolCallId: 'call_1',
      toolName: 'run_command',
      status: 'running',
      message: 'Running',
      updatedAt: '2026-12-30T00:00:02.000Z',
    });
    expect(update.event).toMatchObject({
      type: 'tool_update',
      source_type: 'tool.execution_update',
      kind: 'delta',
      ephemeral: true,
      data: {
        toolCallId: 'call_1',
        toolName: 'run_command',
        turnId: 'turn_1',
        status: 'running',
        message: 'Running',
        updatedAt: '2026-12-30T00:00:02.000Z',
      },
    });

    const complete = builders.buildToolCompleteEvent(ctx, {
      toolCallId: 'call_1',
      toolName: 'run_command',
      success: false,
      status: 'failed',
      result: { content: 'exit 2', error: 'Command exited with code 2', exitCode: 2 },
      startedAt: '2026-12-30T00:00:01.000Z',
      completedAt: '2026-12-30T00:00:03.000Z',
      durationMs: 2000,
      exitCode: 2,
      error: 'Command exited with code 2',
    });
    expect(complete.event).toMatchObject({
      type: 'tool_result',
      source_type: 'tool.execution_complete',
      kind: 'message',
      data: {
        toolCallId: 'call_1',
        toolName: 'run_command',
        success: false,
        status: 'failed',
        exitCode: 2,
        startedAt: '2026-12-30T00:00:01.000Z',
        completedAt: '2026-12-30T00:00:03.000Z',
        durationMs: 2000,
        error: 'Command exited with code 2',
        result: { content: 'exit 2', error: 'Command exited with code 2', exitCode: 2 },
      },
    });

    const error = builders.buildSessionErrorEvent(ctx, {
      errorType: 'model_call',
      code: 'llm_error',
      message: 'boom',
      retryable: true,
    });
    expect(error.event).toMatchObject({
      type: 'error',
      source_type: 'session.error',
      data: { errorType: 'model_call', code: 'llm_error', message: 'boom', retryable: true, turnId: 'turn_1' },
    });

    const abort = builders.buildSessionAbortEvent(ctx, { reason: 'user', durationMs: 10 });
    expect(abort.event).toMatchObject({
      type: 'status',
      source_type: 'session.abort',
      data: { phase: 'aborted', reason: 'user', turnId: 'turn_1', turnState: 'cancelled', durationMs: 10 },
    });

    const plan = builders.buildPlanUpdatedEvent('s1', ctx.timestamp, { plan: { steps: ['a'] }, turnId: 'turn_1' });
    expect(plan.event).toMatchObject({
      type: 'plan_update',
      source_type: 'session.plan_changed',
      data: { plan: { steps: ['a'] }, turnId: 'turn_1', updatedAt: ctx.timestamp },
    });

    const todos = builders.buildTodosChangedEvent('s1', ctx.timestamp, { todos: [{ id: 't1', status: 'pending' }] });
    expect(todos.event).toMatchObject({
      type: 'todos_update',
      source_type: 'session.todos_changed',
      data: { todos: [{ id: 't1', status: 'pending' }], updatedAt: ctx.timestamp },
    });

    const usage = builders.buildUsageEvent(ctx, { model: 'gpt-test', inputTokens: 12, outputTokens: 5 });
    expect(usage.event).toMatchObject({
      type: 'usage',
      source_type: 'assistant.usage',
      data: { model: 'gpt-test', turnId: 'turn_1', usageScope: 'turn', inputTokens: 12, outputTokens: 5 },
    });
  });
});

describe('agent engine session events', () => {
  it('streams reasoning deltas before the final reasoning event and message, then usage and turn end', async () => {
    const db = createFakeDb();
    seedProvider(db);
    db.kv.set('active_model', JSON.stringify('p1::gpt-test'));
    putRecord(db, 'sessions', 's1', { id: 's1', modelId: 'p1::previous-model' });
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        openAiSse({ choices: [{ delta: { reasoning_content: 'Let me ' } }] }),
        openAiSse({ choices: [{ delta: { reasoning_content: 'think.' } }] }),
        openAiSse({ choices: [{ delta: { content: 'Hello ' } }] }),
        openAiSse({ choices: [{ delta: { content: 'world' } }] }),
        openAiSse({ choices: [{ delta: {}, finish_reason: 'stop' }] }),
        openAiSse({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 } }),
        'data: [DONE]\n\n',
      ]),
    ) as unknown as typeof fetch;

    const { engine, frames, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'hello there');
    await finished;

    for (const frame of frames) {
      expect(frame.type).toBe('session_event');
      expect(frame.session_id).toBe('s1');
      expect(frame.event.id.length).toBeGreaterThan(0);
      expect(Number.isFinite(Date.parse(frame.event.timestamp))).toBe(true);
    }

    const sequence = events().map((event) => event.source_type);
    expect(sequence[0]).toBe('user.message');
    expect(sequence.indexOf('session.model_change')).toBeGreaterThan(0);
    expect(sequence.indexOf('session.model_change')).toBeLessThan(sequence.indexOf('assistant.turn_start'));
    expect(sequence.indexOf('assistant.reasoning_delta')).toBeLessThan(sequence.indexOf('assistant.reasoning'));
    expect(sequence.indexOf('assistant.message_delta')).toBeLessThan(sequence.indexOf('assistant.reasoning'));
    expect(sequence.indexOf('assistant.reasoning')).toBeLessThan(sequence.indexOf('assistant.message'));
    expect(sequence.indexOf('assistant.message_delta')).toBeLessThan(sequence.indexOf('assistant.message'));
    expect(sequence.indexOf('assistant.message')).toBeLessThan(sequence.indexOf('assistant.usage'));
    expect(sequence.indexOf('assistant.usage')).toBeLessThan(sequence.indexOf('assistant.turn_end'));
    expect(sequence.at(-1)).toBe('session.idle');

    const modelChange = events().find((event) => event.type === 'model_change');
    expect(modelChange?.data).toMatchObject({
      previousModel: 'p1::previous-model',
      newModel: 'p1::gpt-test',
      modelId: 'p1::gpt-test',
    });

    const reasoningDeltas = events().filter((event) => event.type === 'reasoning_delta');
    expect(reasoningDeltas).toHaveLength(2);
    expect(reasoningDeltas.map((event) => event.data.deltaContent)).toEqual(['Let me ', 'think.']);
    expect(new Set(reasoningDeltas.map((event) => event.data.reasoningId)).size).toBe(1);
    expect(reasoningDeltas.every((event) => event.ephemeral === true)).toBe(true);

    const reasoning = events().find((event) => event.type === 'reasoning');
    expect(reasoning?.data).toMatchObject({ reasoningId: reasoningDeltas[0].data.reasoningId, content: 'Let me think.' });
    expect(reasoning?.data.reasoningText).toBe('Let me think.');
    expect(reasoning?.data.turnId).toBe(reasoningDeltas[0].data.turnId);

    const messageDeltas = events().filter((event) => event.type === 'message_delta');
    expect(messageDeltas.map((event) => event.data.deltaContent)).toEqual(['Hello ', 'world']);
    expect(messageDeltas.every((event) => event.ephemeral === true)).toBe(true);
    const messageId = messageDeltas[0].data.messageId;
    expect(typeof messageId).toBe('string');

    const completed = events().find((event) => event.type === 'message_completed');
    expect(completed?.data).toMatchObject({
      messageId,
      content: 'Hello world',
      status: 'complete',
      modelId: 'p1::gpt-test',
      reasoningText: 'Let me think.',
    });

    const usage = events().find((event) => event.type === 'usage');
    expect(usage?.data).toMatchObject({
      model: 'gpt-test',
      usageScope: 'turn',
      inputTokens: 12,
      outputTokens: 5,
    });

    const turnEnd = events().find((event) => event.source_type === 'assistant.turn_end');
    expect(turnEnd?.data).toMatchObject({ phase: 'turn_end', turnState: 'complete' });
    expect(typeof turnEnd?.data.durationMs).toBe('number');

    const persistedReasoning = listCollection(db, 'messages').find(
      (message) => message.sessionId === 's1' && message.kind === 'thought',
    );
    expect(persistedReasoning).toMatchObject({ content: 'Let me think.', status: 'complete' });
  });

  it('emits tool.execution_start, tool.execution_update and tool.execution_complete around a tool call', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'conv-events-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'a.txt'), 'hello file', 'utf8');

    const db = createFakeDb();
    seedProvider(db);
    db.kv.set('active_model', JSON.stringify('p1::gpt-test'));
    let call = 0;
    globalThis.fetch = vi.fn(async () => {
      call += 1;
      if (call === 1) {
        return sseResponse([
          openAiSse({
            choices: [
              {
                delta: {
                  tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'read_', arguments: '{"pa' } }],
                },
              },
            ],
          }),
          openAiSse({
            choices: [
              { delta: { tool_calls: [{ index: 0, function: { name: 'file', arguments: 'th":"a.txt"}' } }] }, finish_reason: 'tool_calls' },
            ],
          }),
          'data: [DONE]\n\n',
        ]);
      }
      return sseResponse([
        openAiSse({ choices: [{ delta: { content: 'Done' } }] }),
        openAiSse({ choices: [{ delta: {}, finish_reason: 'stop' }] }),
        'data: [DONE]\n\n',
      ]);
    }) as unknown as typeof fetch;

    const { engine, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'read the file', { workspacePath: dir });
    await finished;
    expect(call).toBe(2);

    const toolEvents = events().filter(
      (event) =>
        event.source_type === 'tool.execution_start' ||
        event.source_type === 'tool.execution_update' ||
        event.source_type === 'tool.execution_complete',
    );
    expect(toolEvents.map((event) => event.type)).toEqual([
      'tool_call',
      'tool_update',
      'tool_result',
    ]);

    const [start, update, complete] = toolEvents;
    expect(start.data).toMatchObject({
      toolCallId: 'call_1',
      toolName: 'read_file',
      arguments: { path: 'a.txt' },
      status: 'running',
    });
    expect(typeof start.data.startedAt).toBe('string');
    expect(start.data.turnId).toBeDefined();

    expect(update.ephemeral).toBe(true);
    expect(update.data).toMatchObject({
      toolCallId: 'call_1',
      toolName: 'read_file',
      status: 'running',
      message: 'Running',
    });
    expect(typeof update.data.updatedAt).toBe('string');

    expect(complete.data).toMatchObject({
      toolCallId: 'call_1',
      toolName: 'read_file',
      success: true,
      status: 'complete',
      result: { content: 'hello file' },
    });
    expect(typeof complete.data.startedAt).toBe('string');
    expect(typeof complete.data.completedAt).toBe('string');
    expect(typeof complete.data.durationMs).toBe('number');
    expect(complete.data.durationMs as number).toBeGreaterThanOrEqual(0);

    const types = events().map((event) => event.source_type);
    expect(types.indexOf('tool.execution_start')).toBeLessThan(types.indexOf('tool.execution_update'));
    expect(types.indexOf('tool.execution_update')).toBeLessThan(types.indexOf('tool.execution_complete'));
    expect(types.indexOf('tool.execution_complete')).toBeLessThan(types.indexOf('assistant.message'));
    expect(types.at(-1)).toBe('session.idle');
  });

  it('emits pre-tool text before the tool events and post-tool text as a separate completed message', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'conv-order-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'a.txt'), 'hello file', 'utf8');

    const db = createFakeDb();
    seedProvider(db);
    db.kv.set('active_model', JSON.stringify('p1::gpt-test'));
    let call = 0;
    globalThis.fetch = vi.fn(async () => {
      call += 1;
      if (call === 1) {
        return sseResponse([
          openAiSse({ choices: [{ delta: { content: 'Let me read it.' } }] }),
          openAiSse({
            choices: [
              {
                delta: {
                  tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'read_file', arguments: '{"path":"a.txt"}' } }],
                },
              },
            ],
          }),
          openAiSse({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }),
          'data: [DONE]\n\n',
        ]);
      }
      return sseResponse([
        openAiSse({ choices: [{ delta: { content: 'Done reading.' } }] }),
        openAiSse({ choices: [{ delta: {}, finish_reason: 'stop' }] }),
        'data: [DONE]\n\n',
      ]);
    }) as unknown as typeof fetch;

    const { engine, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'read the file', { workspacePath: dir });
    expect(await finished).toBe('completed');
    expect(call).toBe(2);

    const types = events().map((event) => event.source_type);
    const preTextIndex = types.indexOf('assistant.message');
    const toolStartIndex = types.indexOf('tool.execution_start');
    const toolCompleteIndex = types.indexOf('tool.execution_complete');
    const postTextIndex = types.lastIndexOf('assistant.message');
    expect(preTextIndex).toBeGreaterThan(-1);
    expect(preTextIndex).toBeLessThan(toolStartIndex);
    expect(toolCompleteIndex).toBeLessThan(postTextIndex);

    const completed = events().filter((event) => event.type === 'message_completed');
    expect(completed.map((event) => event.data.content)).toEqual(['Let me read it.', 'Done reading.']);
    const ids = completed.map((event) => String(event.data.messageId));
    expect(ids[0]).not.toBe(ids[1]);
    expect(completed.every((event) => event.data.status === 'complete')).toBe(true);

    const persisted = listCollection(db, 'messages')
      .filter((message) => message.sessionId === 's1')
      .sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)));
    expect(persisted.map((message) => `${message.role}:${message.kind}`)).toEqual([
      'user:text',
      'assistant:text',
      'tool:tool_call',
      'assistant:text',
    ]);
    expect(persisted.filter((message) => message.role === 'assistant').map((message) => message.id)).toEqual(ids);
    expect(persisted.filter((message) => message.role === 'assistant').map((message) => message.content)).toEqual([
      'Let me read it.',
      'Done reading.',
    ]);
  });

  it('emits non-retryable session.error when no model provider is configured', async () => {
    const db = createFakeDb();
    const { engine, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'hello');
    expect(await finished).toBe('failed');

    const error = events().find((event) => event.type === 'error');
    expect(error).toMatchObject({
      source_type: 'session.error',
      kind: 'status',
      data: {
        errorType: 'model_call',
        code: 'no_model_provider',
        message: NO_MODEL_PROVIDER_MESSAGE,
        retryable: false,
      },
    });
    const idle = events().at(-1);
    expect(idle?.source_type).toBe('session.idle');
    expect(idle?.data).toMatchObject({ phase: 'idle', failed: true });
  });

  it('marks LLM call failures as retryable model_call errors', async () => {
    const db = createFakeDb();
    seedProvider(db);
    db.kv.set('active_model', JSON.stringify('p1::gpt-test'));
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: 'boom' } }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    const { engine, events, finished } = createEngineRecorder(db);
    engine.startRun('s1', 'hello');
    expect(await finished).toBe('failed');

    const error = events().find((event) => event.type === 'error');
    expect(error?.data).toMatchObject({
      errorType: 'model_call',
      code: 'llm_error',
      retryable: true,
    });
    expect(String(error?.data.message)).toContain('boom');
  });

  it('emits plan and todo update events through engine methods', () => {
    const db = createFakeDb();
    const { engine, events } = createEngineRecorder(db);

    expect(engine.updatePlan('s1', { steps: ['read', 'write'] }, { turnId: 'turn_9' })).toBe(true);
    expect(engine.setTodos('s1', [{ id: 't1', title: 'read', status: 'completed' }], { turnId: 'turn_9' })).toBe(true);
    expect(engine.updatePlan('', { steps: [] })).toBe(false);
    expect(engine.setTodos('s1', null as unknown as unknown[])).toBe(false);

    expect(events()[0]).toMatchObject({
      type: 'plan_update',
      source_type: 'session.plan_changed',
      kind: 'message',
      data: { plan: { steps: ['read', 'write'] }, turnId: 'turn_9' },
    });
    expect(events()[1]).toMatchObject({
      type: 'todos_update',
      source_type: 'session.todos_changed',
      kind: 'message',
      data: { todos: [{ id: 't1', title: 'read', status: 'completed' }], turnId: 'turn_9' },
    });
  });
});

describe('llmClient reasoning and usage parsing', () => {
  it('parses Anthropic thinking deltas and usage', async () => {
    globalThis.fetch = vi.fn(async () =>
      sseResponse([
        anthropicSse({ type: 'message_start', message: { usage: { input_tokens: 7, cache_read_input_tokens: 3 } } }, 'message_start'),
        anthropicSse({ type: 'content_block_start', index: 0, content_block: { type: 'thinking' } }, 'content_block_start'),
        anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Plan ' } }, 'content_block_delta'),
        anthropicSse({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'first' } }, 'content_block_delta'),
        anthropicSse({ type: 'content_block_start', index: 1, content_block: { type: 'text' } }, 'content_block_start'),
        anthropicSse({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Answer' } }, 'content_block_delta'),
        anthropicSse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 4 } }, 'message_delta'),
      ]),
    ) as unknown as typeof fetch;

    const reasoningDeltas: string[] = [];
    const textDeltas: string[] = [];
    const result = await streamChat({
      provider: {
        id: 'a1',
        name: 'Anthropic Fake',
        kind: 'anthropic',
        baseUrl: 'http://fake.local',
        apiKey: 'k',
        models: ['claude-test'],
        enabled: true,
      },
      model: 'claude-test',
      messages: [{ role: 'user', content: 'hi' }],
      onDelta: (text) => textDeltas.push(text),
      onReasoningDelta: (text) => reasoningDeltas.push(text),
    });

    expect(reasoningDeltas).toEqual(['Plan ', 'first']);
    expect(textDeltas).toEqual(['Answer']);
    expect(result.content).toBe('Answer');
    expect(result.reasoning).toBe('Plan first');
    expect(result.usage).toMatchObject({ inputTokens: 7, outputTokens: 4, cacheReadTokens: 3, cachedTokens: 3 });
    expect(result.finishReason).toBe('end_turn');
  });
});
