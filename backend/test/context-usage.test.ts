import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', () => {
  interface FakeDb {
    kv: Map<string, string>;
    records: Map<string, { collection: string; id: string; data: string; updated_at: string }>;
  }
  const key = (collection: string, id: string) => `${collection}\u0000${id}`;
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by the context usage tests');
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

const {
  CONTEXT_COMMANDS,
  DEFAULT_CONTEXT_WINDOW,
  computeContextUsage,
  estimateAttachmentTokens,
  estimateTokens,
  resolveModelContextWindow,
  toSessionContextInfoEvent,
  toSessionUsageInfoEvent,
  toSessionUsageInfoData,
} = await import('../../shared/src/domain/context');
const { CommandRegistry } = await import('../src/registry');
const { registerCommands } = await import('../src/commands/context');
import type { CommandContext } from '../src/registry';

function createFakeDb() {
  return { kv: new Map<string, string>(), records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>() };
}

type FakeDb = ReturnType<typeof createFakeDb>;

function putRecord(db: FakeDb, collection: string, id: string, data: unknown, updatedAt = '2026-12-30T00:00:00.000Z'): void {
  db.records.set(`${collection}\u0000${id}`, {
    collection,
    id,
    data: JSON.stringify(data),
    updated_at: updatedAt,
  });
}

const ctx: CommandContext = { clientId: 'test', send: () => undefined, broadcast: () => undefined };

describe('token estimation', () => {
  it('estimates text, objects and attachments at four characters per token', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
    expect(estimateTokens({ a: 'bcde' })).toBe(Math.ceil(JSON.stringify({ a: 'bcde' }).length / 4));
    expect(estimateAttachmentTokens('12345678')).toBe(2);
    expect(estimateAttachmentTokens({ size: 400 })).toBe(100);
    expect(estimateAttachmentTokens({ content: '12345' })).toBe(2);
  });

  it('resolves model context windows from known families with a 128k fallback', () => {
    expect(resolveModelContextWindow('provider::claude-sonnet-4')).toBe(200_000);
    expect(resolveModelContextWindow('gpt-4o')).toBe(128_000);
    expect(resolveModelContextWindow('gpt-4.1-mini')).toBe(1_047_576);
    expect(resolveModelContextWindow('gemini-2.5-pro')).toBe(1_048_576);
    expect(resolveModelContextWindow('o3-mini')).toBe(200_000);
    expect(resolveModelContextWindow('gpt-3.5-turbo')).toBe(8_192);
    expect(resolveModelContextWindow('unknown-model')).toBe(DEFAULT_CONTEXT_WINDOW);
    expect(resolveModelContextWindow(null)).toBe(DEFAULT_CONTEXT_WINDOW);
  });
});

describe('computeContextUsage', () => {
  it('breaks estimated usage into system, tools, messages, files and free', () => {
    const snapshot = computeContextUsage({
      sessionId: 's1',
      model: 'test-model',
      contextWindow: 100,
      systemPrompt: 'abcd',
      tools: ['12345678'],
      messages: [{ role: 'user', content: 'abcd' }],
      attachments: ['12345678'],
    });
    expect(snapshot.limit).toBe(100);
    expect(snapshot.breakdown).toEqual({ system: 1, tools: 6, messages: 5, files: 2, free: 86 });
    expect(snapshot.used).toBe(14);
    expect(snapshot.currentTokens).toBe(14);
    expect(snapshot.remaining).toBe(86);
    expect(snapshot.percentage).toBe(14);
    expect(snapshot.status).toBe('ok');
    expect(snapshot.shouldCompact).toBe(false);
    expect(snapshot.source).toBe('estimated');
    expect(snapshot.compactThreshold).toBe(80);
    expect(snapshot.session_id).toBe('s1');
  });

  it('counts tool arguments once and results separately', () => {
    const snapshot = computeContextUsage({
      contextWindow: 1000,
      messages: [
        {
          role: 'tool',
          content: '{"path":"a.ts"}',
          kind: 'tool_call',
          toolName: 'read_file',
          arguments: { path: 'a.ts' },
          result: { content: 'abcd' },
        },
      ],
    });
    const expectedContent = estimateTokens('{"path":"a.ts"}');
    const expectedToolName = estimateTokens('read_file');
    const expectedResult = estimateTokens({ content: 'abcd' });
    expect(snapshot.breakdown.messages).toBe(4 + expectedContent + expectedToolName + expectedResult + 8);
  });

  it('moves through warning, compact and exceeded statuses', () => {
    const warning = computeContextUsage({ contextWindow: 100, messages: [{ role: 'user', content: 'a'.repeat(284) }] });
    expect(warning.used).toBe(75);
    expect(warning.percentage).toBe(75);
    expect(warning.status).toBe('warning');
    expect(warning.shouldCompact).toBe(false);

    const compact = computeContextUsage({ contextWindow: 100, messages: [{ role: 'user', content: 'a'.repeat(304) }] });
    expect(compact.used).toBe(80);
    expect(compact.status).toBe('compact');
    expect(compact.shouldCompact).toBe(true);

    const exceeded = computeContextUsage({ contextWindow: 100, messages: [{ role: 'user', content: 'a'.repeat(404) }] });
    expect(exceeded.used).toBe(105);
    expect(exceeded.remaining).toBe(0);
    expect(exceeded.status).toBe('exceeded');
    expect(exceeded.shouldCompact).toBe(true);
  });

  it('reserves buffer tokens out of free space', () => {
    const snapshot = computeContextUsage({
      contextWindow: 100,
      messages: [{ role: 'user', content: 'a'.repeat(180) }],
      bufferTokens: 20,
    });
    expect(snapshot.used).toBe(49);
    expect(snapshot.bufferTokens).toBe(20);
    expect(snapshot.breakdown.buffer).toBe(20);
    expect(snapshot.breakdown.free).toBe(100 - 49 - 20);
  });

  it('uses observed usage info when available and keeps categories consistent', () => {
    const snapshot = computeContextUsage({
      sessionId: 's2',
      model: 'claude',
      observed: {
        tokenLimit: 1000,
        currentTokens: 850,
        systemTokens: 100,
        toolDefinitionsTokens: 150,
        conversationTokens: 600,
        bufferTokens: 50,
      },
    });
    expect(snapshot.limit).toBe(1000);
    expect(snapshot.used).toBe(850);
    expect(snapshot.percentage).toBe(85);
    expect(snapshot.status).toBe('compact');
    expect(snapshot.shouldCompact).toBe(true);
    expect(snapshot.breakdown).toEqual({ system: 100, tools: 150, messages: 600, files: 0, buffer: 50, free: 100 });
    expect(snapshot.source).toBe('observed');
  });

  it('attributes observed overflow beyond category sums to messages', () => {
    const snapshot = computeContextUsage({
      observed: { tokenLimit: 1000, currentTokens: 500, systemTokens: 100, toolDefinitionsTokens: 50, conversationTokens: 200 },
    });
    expect(snapshot.used).toBe(500);
    expect(snapshot.breakdown.messages).toBe(350);
  });

  it('normalizes token usage totals from session payloads', () => {
    const snapshot = computeContextUsage({
      contextWindow: 1000,
      tokenUsage: {
        total_input_tokens: 120,
        total_output_tokens: 30,
        total_cache_read_tokens: 10,
        total_cache_write_tokens: 5,
        total_reasoning_tokens: 7,
      },
    });
    expect(snapshot.tokenUsage).toEqual({
      totalInputTokens: 120,
      totalOutputTokens: 30,
      totalCachedTokens: 15,
      totalCacheReadTokens: 10,
      totalCacheWriteTokens: 5,
      totalReasoningTokens: 7,
    });
    expect(computeContextUsage({ contextWindow: 1000 }).tokenUsage).toBeNull();
  });

  it('builds original-compatible usage and context events', () => {
    const snapshot = computeContextUsage({
      sessionId: 's3',
      contextWindow: 1000,
      observed: { currentTokens: 250, systemTokens: 100, toolDefinitionsTokens: 50, conversationTokens: 100, bufferTokens: 10 },
    });
    expect(toSessionUsageInfoData(snapshot)).toEqual({
      tokenLimit: 1000,
      currentTokens: 250,
      systemTokens: 100,
      conversationTokens: 100,
      toolDefinitionsTokens: 50,
      bufferTokens: 10,
    });
    expect(toSessionUsageInfoEvent('s3', snapshot)).toMatchObject({
      type: 'session.usage_info',
      session_id: 's3',
      data: { tokenLimit: 1000, currentTokens: 250 },
    });
    expect(toSessionContextInfoEvent('s3', snapshot)).toMatchObject({
      type: 'session_context_info',
      session_id: 's3',
      context_window: { tokenLimit: 1000, inputTokenLimit: 1000, currentTokens: 250 },
    });
  });
});

describe('context commands', () => {
  it('registers all usage command aliases', () => {
    const registry = new CommandRegistry();
    registerCommands(registry, { db: createFakeDb() as never });
    const names = registry.list();
    for (const name of Object.values(CONTEXT_COMMANDS)) expect(names).toContain(name);
  });

  it('estimates a session from stored messages and model heuristics', async () => {
    const db = createFakeDb();
    putRecord(db, 'sessions', 's1', {
      id: 's1',
      modelId: 'p1::gpt-4o',
      contextWindow: { tokenLimit: 128_000 },
    });
    putRecord(db, 'messages', 'm1', {
      id: 'm1',
      sessionId: 's1',
      role: 'user',
      content: 'hello world',
      createdAt: '2026-12-30T00:00:01.000Z',
    });
    putRecord(db, 'messages', 'm2', {
      id: 'm2',
      sessionId: 's1',
      role: 'assistant',
      content: 'hi there',
      createdAt: '2026-12-30T00:00:02.000Z',
    });
    putRecord(db, 'messages', 'other', {
      id: 'other',
      sessionId: 's2',
      role: 'user',
      content: 'should not be counted',
    });

    const registry = new CommandRegistry();
    registerCommands(registry, { db: db as never });
    const snapshot = (await registry.dispatch(CONTEXT_COMMANDS.getSessionUsage, { session_id: 's1' }, ctx)) as Awaited<
      ReturnType<typeof computeContextUsage>
    >;
    expect(snapshot.session_id).toBe('s1');
    expect(snapshot.model).toBe('p1::gpt-4o');
    expect(snapshot.limit).toBe(128_000);
    expect(snapshot.contextWindow).toBe(128_000);
    expect(snapshot.source).toBe('estimated');
    expect(snapshot.breakdown.tools).toBeGreaterThan(0);
    expect(snapshot.breakdown.messages).toBeGreaterThan(estimateTokens('hello world') + estimateTokens('hi there'));
    expect(snapshot.used).toBe(
      snapshot.breakdown.system + snapshot.breakdown.tools + snapshot.breakdown.messages + snapshot.breakdown.files,
    );
    expect(snapshot.compactThreshold).toBe(Math.round(128_000 * 0.8));
  });

  it('prefers explicit parameters, provider config and observed session context', async () => {
    const db = createFakeDb();
    db.kv.set('active_model', JSON.stringify('p1::custom-model'));
    putRecord(db, 'model_providers', 'p1', {
      id: 'p1',
      name: 'Provider',
      kind: 'openai',
      models: ['custom-model'],
      context_window: 64_000,
    });

    const registry = new CommandRegistry();
    registerCommands(registry, { db: db as never });

    const fromProvider = (await registry.dispatch(CONTEXT_COMMANDS.getContextUsage, {}, ctx)) as Record<string, unknown>;
    expect(fromProvider.session_id).toBeNull();
    expect(fromProvider.model).toBe('p1::custom-model');
    expect(fromProvider.limit).toBe(64_000);

    putRecord(db, 'sessions', 's1', {
      id: 's1',
      contextWindow: {
        tokenLimit: 200_000,
        currentTokens: 40_000,
        systemTokens: 1_000,
        conversationTokens: 39_000,
        toolDefinitionsTokens: 0,
        bufferTokens: 0,
      },
      tokenUsage: { totalInputTokens: 1000, totalOutputTokens: 250, totalCachedTokens: 100, totalReasoningTokens: 0 },
    });
    const observed = (await registry.dispatch(CONTEXT_COMMANDS.sessionContext, { sessionId: 's1' }, ctx)) as Record<string, unknown>;
    expect(observed.limit).toBe(200_000);
    expect(observed.used).toBe(40_000);
    expect(observed.source).toBe('observed');
    expect(observed.percentage).toBe(20);
    expect(observed.status).toBe('ok');
    expect(observed.tokenUsage).toEqual({
      totalInputTokens: 1000,
      totalOutputTokens: 250,
      totalCachedTokens: 100,
      totalReasoningTokens: 0,
    });

    const overridden = (await registry.dispatch(
      CONTEXT_COMMANDS.sessionUsage,
      { session_id: 's1', context_window: 32_000, compact_threshold: 0.5 },
      ctx,
    )) as Record<string, unknown>;
    expect(overridden.limit).toBe(32_000);
    expect(overridden.compactThresholdPercentage).toBe(50);
    expect(overridden.compactThreshold).toBe(16_000);
    expect(overridden.used).toBe(40_000);
    expect(overridden.status).toBe('exceeded');
  });

  it('accepts request-level attachments and tool definitions', async () => {
    const db = createFakeDb();
    const registry = new CommandRegistry();
    registerCommands(registry, { db: db as never });
    const snapshot = (await registry.dispatch(
      CONTEXT_COMMANDS.getSessionUsage,
      {
        context_window: 5000,
        system_prompt: 'abcd',
        tools: [{ name: 't', description: 'desc', parameters: { type: 'object' } }],
        attachments: [{ name: 'file.txt', size: 400 }],
      },
      ctx,
    )) as Record<string, unknown>;
    const breakdown = snapshot.breakdown as Record<string, number>;
    expect(breakdown.system).toBe(1);
    expect(breakdown.files).toBe(100);
    expect(breakdown.tools).toBeGreaterThan(0);
    expect(snapshot.used).toBe(breakdown.system + breakdown.tools + breakdown.messages + breakdown.files);
  });
});
