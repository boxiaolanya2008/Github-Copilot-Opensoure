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
      throw new Error('openDatabase is not used by the session history metadata tests');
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

const { SESSION_COMMANDS } = await import('../../shared/src/domain/sessions');
const { CommandRegistry } = await import('../src/registry');
const { registerCommands } = await import('../src/commands/sessions');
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

async function listMessages(db: FakeDb, sessionId: string): Promise<Array<Record<string, unknown>>> {
  const registry = new CommandRegistry();
  registerCommands(registry, { db: db as never, broadcast: () => undefined });
  const response = (await registry.dispatch(SESSION_COMMANDS.listSessionMessages, { session_id: sessionId }, ctx)) as {
    messages: Array<Record<string, unknown>>;
  };
  return response.messages;
}

describe('session history message metadata', () => {
  it('keeps thought timing so reloaded history can show the real duration', async () => {
    const db = createFakeDb();
    putRecord(db, 'messages', 'msg_thought', {
      id: 'msg_thought',
      sessionId: 'sess_meta',
      role: 'assistant',
      kind: 'thought',
      content: 'Planning the change',
      status: 'complete',
      startedAt: '2026-12-30T19:11:00.000Z',
      completedAt: '2026-12-30T19:11:20.000Z',
      durationMs: 20000,
      thoughtMs: 20000,
      createdAt: '2026-12-30T19:11:00.000Z',
    });

    const messages = await listMessages(db, 'sess_meta');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      id: 'msg_thought',
      kind: 'thought',
      startedAt: '2026-12-30T19:11:00.000Z',
      completedAt: '2026-12-30T19:11:20.000Z',
      durationMs: 20000,
      thoughtMs: 20000,
    });
  });

  it('keeps tool card metadata (output, toolPhase, progress, exitCode, error, partialArguments)', async () => {
    const db = createFakeDb();
    putRecord(db, 'messages', 'msg_tool', {
      id: 'msg_tool',
      sessionId: 'sess_meta',
      role: 'tool',
      kind: 'tool_call',
      toolName: 'bash',
      toolCallId: 'call_1',
      content: '{"command":"npm test"}',
      arguments: { command: 'npm test' },
      status: 'failed',
      toolPhase: 'failed',
      progress: 'Running tests',
      exitCode: 1,
      error: 'Command failed',
      output: 'Test Files 1 failed',
      partialArguments: '{"command":"npm',
      streaming: false,
      success: false,
      startedAt: '2026-12-30T19:11:00.000Z',
      completedAt: '2026-12-30T19:11:01.000Z',
      durationMs: 1000,
      createdAt: '2026-12-30T19:11:00.000Z',
    });

    const messages = await listMessages(db, 'sess_meta');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      id: 'msg_tool',
      toolName: 'bash',
      toolCallId: 'call_1',
      toolPhase: 'failed',
      progress: 'Running tests',
      exitCode: 1,
      error: 'Command failed',
      output: 'Test Files 1 failed',
      partialArguments: '{"command":"npm',
      streaming: false,
      success: false,
      startedAt: '2026-12-30T19:11:00.000Z',
      completedAt: '2026-12-30T19:11:01.000Z',
      durationMs: 1000,
    });
  });

  it('normalizes snake_case aliases and derives durationMs from timestamps', async () => {
    const db = createFakeDb();
    putRecord(db, 'messages', 'msg_snake', {
      id: 'msg_snake',
      session_id: 'sess_meta',
      role: 'tool',
      kind: 'tool_call',
      tool_name: 'powershell',
      tool_call_id: 'call_2',
      content: '{"command":"dir"}',
      started_at: '2026-12-30T19:11:00.000Z',
      completed_at: '2026-12-30T19:11:00.900Z',
      tool_phase: 'complete',
      progress_message: 'Listing files',
      exit_code: 0,
      error_message: '',
      output_delta: 'chunk',
      partial_arguments: '{"command":',
      is_error: false,
      stdout: 'README.md',
    });

    const messages = await listMessages(db, 'sess_meta');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      id: 'msg_snake',
      sessionId: 'sess_meta',
      toolName: 'powershell',
      startedAt: '2026-12-30T19:11:00.000Z',
      completedAt: '2026-12-30T19:11:00.900Z',
      durationMs: 900,
      toolPhase: 'complete',
      progress: 'Listing files',
      exitCode: 0,
      output: 'README.md',
      outputDelta: 'chunk',
      partialArguments: '{"command":',
      isError: false,
    });
  });

  it('stays compatible with legacy stored messages missing metadata', async () => {
    const db = createFakeDb();
    putRecord(db, 'messages', 'msg_legacy', {
      id: 'msg_legacy',
      sessionId: 'sess_meta',
      role: 'assistant',
      content: 'Plain reply',
      createdAt: '2026-12-30T19:10:00.000Z',
    });

    const messages = await listMessages(db, 'sess_meta');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({
      id: 'msg_legacy',
      sessionId: 'sess_meta',
      role: 'assistant',
      content: 'Plain reply',
      kind: 'text',
      createdAt: '2026-12-30T19:10:00.000Z',
    });
    for (const key of ['startedAt', 'completedAt', 'durationMs', 'thoughtMs', 'output', 'toolPhase', 'progress', 'exitCode', 'error']) {
      expect(messages[0]).not.toHaveProperty(key);
    }
  });

  it('falls back createdAt to startedAt and ignores non-finite durations', async () => {
    const db = createFakeDb();
    putRecord(db, 'messages', 'msg_nan', {
      id: 'msg_nan',
      sessionId: 'sess_meta',
      role: 'assistant',
      kind: 'thought',
      content: 'Thinking',
      startedAt: '2026-12-30T19:11:00.000Z',
      durationMs: Number.NaN,
      duration: -1,
      thoughtMs: '20000',
    });

    const messages = await listMessages(db, 'sess_meta');
    expect(messages[0].createdAt).toBe('2026-12-30T19:11:00.000Z');
    expect(messages[0].startedAt).toBe('2026-12-30T19:11:00.000Z');
    expect(messages[0]).not.toHaveProperty('durationMs');
    expect(messages[0]).not.toHaveProperty('thoughtMs');
  });
});
