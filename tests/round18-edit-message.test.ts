import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../backend/src/db', () => {
  interface FakeDb {
    kv: Map<string, string>;
    records: Map<string, { collection: string; id: string; data: string; updated_at: string }>;
  }
  const key = (collection: string, id: string) => `${collection}\u0000${id}`;
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by edit-message tests');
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

const startRunCalls = vi.hoisted(() => [] as Array<{ sessionId: string; text: string; options: Record<string, unknown> }>);

vi.mock('../backend/src/engine/index', () => ({
  FILE_MUTATION_TOOLS: ['write_file', 'create_file', 'edit_file', 'replace_file', 'str_replace', 'delete_file', 'remove_file'],
  FILE_SNAPSHOT_COLLECTION: 'file_snapshots',
  createAgentEngine: () => ({
    startRun: (sessionId: string, text: string, options: Record<string, unknown> = {}) => {
      startRunCalls.push({ sessionId, text, options });
      return {
        runId: 'run-1',
        sessionId,
        userMessageId: String(options.reuseUserMessageId ?? 'user-new'),
        assistantMessageId: 'assistant-new',
        modelId: String(options.modelId ?? 'fake-model'),
      };
    },
    cancelRun: () => false,
    isRunning: () => false,
    listModels: () => [{ id: 'fake-model', name: 'fake-model', provider: 'Fake', description: '' }],
    updatePlan: () => true,
    setTodos: () => true,
    dispose: () => undefined,
  }),
}));

vi.mock('../backend/src/engine/llmClient', () => ({
  defaultModelId: () => 'fake-model',
  readActiveModelId: () => null,
  resolveModelSelection: (_db: unknown, model?: string) => ({
    modelId: model ?? 'fake-model',
    model: model ?? 'fake-model',
    provider: { id: 'prov-1', name: 'Fake', kind: 'openai' },
  }),
  streamChat: () => Promise.resolve({ content: '', toolCalls: [] }),
}));

const { SESSION_COMMANDS } = await import('../shared/src/domain/sessions');
const { CommandRegistry } = await import('../backend/src/registry');
const { registerCommands, planFileRevert, applyFileRevertPlan } = await import('../backend/src/commands/sessions');
import type { CommandContext } from '../backend/src/registry';

interface FakeDb {
  kv: Map<string, string>;
  records: Map<string, { collection: string; id: string; data: string; updated_at: string }>;
  prepare: () => { run: () => undefined };
}

function createFakeDb(): FakeDb {
  return {
    kv: new Map<string, string>(),
    records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>(),
    prepare: () => ({ run: () => undefined }),
  };
}

function putRecord(db: FakeDb, collection: string, id: string, data: unknown): void {
  db.records.set(`${collection}\u0000${id}`, {
    collection,
    id,
    data: JSON.stringify(data),
    updated_at: '2026-12-30T00:00:00.000Z',
  });
}

function registerInHarness() {
  const db = createFakeDb();
  const broadcasts: Array<Record<string, unknown>> = [];
  const registry = new CommandRegistry();
  registerCommands(registry, { db: db as never, broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>) });
  const ctx: CommandContext = { clientId: 'test', send: () => undefined, broadcast: () => undefined };
  const dispatch = (type: string, params: Record<string, unknown>) =>
    registry.dispatch(type, params, ctx) as Promise<Record<string, unknown>>;
  return { db, broadcasts, dispatch };
}

const tempDirs: string[] = [];

function makeWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'r18-edit-message-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
  startRunCalls.length = 0;
});

describe('planFileRevert / applyFileRevertPlan (pure revert algorithm)', () => {
  it('restores existing files from snapshots and deletes files created after the message', () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, 'app.ts'), 'const v = 2;\n', 'utf8');
    writeFileSync(join(workspace, 'created.ts'), 'export const x = 1;\n', 'utf8');

    const snapshots = [
      { id: 'tool-1', sessionId: 's1', toolName: 'write_file', path: 'app.ts', existed: true, content: 'const v = 1;\n', createdAt: '2026-12-30T00:00:01.000Z' },
      { id: 'tool-2', sessionId: 's1', toolName: 'write_file', path: 'created.ts', existed: false, content: null, createdAt: '2026-12-30T00:00:02.000Z' },
      { id: 'tool-3', sessionId: 's1', toolName: 'write_file', path: 'app.ts', existed: true, content: 'const v = 2;\n', createdAt: '2026-12-30T00:00:03.000Z' },
    ];
    const messagesAfter = snapshots.map((snapshot) => ({
      id: snapshot.id,
      sessionId: 's1',
      role: 'tool',
      content: '{}',
      kind: 'tool_call',
      toolName: snapshot.toolName,
      createdAt: snapshot.createdAt,
    }));

    const plan = planFileRevert(snapshots, messagesAfter);
    expect(plan.restores).toEqual([{ path: 'app.ts', content: 'const v = 1;\n' }]);
    expect(plan.deletes).toEqual(['created.ts']);
    expect(plan.unrevertable).toEqual([]);

    const results = applyFileRevertPlan(plan, workspace, (absolutePath) => {
      try {
        return existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : null;
      } catch {
        return null;
      }
    });
    expect(results).toEqual([
      { path: 'app.ts', action: 'restored' },
      { path: 'created.ts', action: 'deleted' },
    ]);
    expect(readFileSync(join(workspace, 'app.ts'), 'utf8')).toBe('const v = 1;\n');
    expect(existsSync(join(workspace, 'created.ts'))).toBe(false);
  });

  it('inverts edit pairs when no snapshot exists and reports unrevertable writes without old/new data', () => {
    const workspace = makeWorkspace();
    writeFileSync(join(workspace, 'notes.md'), 'goodbye world\n', 'utf8');

    const messagesAfter = [
      {
        id: 'tool-edit',
        sessionId: 's1',
        role: 'tool',
        content: '{}',
        kind: 'tool_call',
        toolName: 'edit_file',
        arguments: { path: 'notes.md', old_string: 'hello', new_string: 'goodbye' },
        createdAt: '2026-12-30T00:00:01.000Z',
      },
      {
        id: 'tool-write',
        sessionId: 's1',
        role: 'tool',
        content: '{}',
        kind: 'tool_call',
        toolName: 'write_file',
        arguments: { path: 'missing.txt', content: 'x' },
        createdAt: '2026-12-30T00:00:02.000Z',
      },
    ];

    const plan = planFileRevert([], messagesAfter);
    expect(plan.inversions).toEqual([{ path: 'notes.md', oldText: 'hello', newText: 'goodbye' }]);
    expect(plan.unrevertable).toEqual([
      { path: 'missing.txt', reason: 'No file snapshot or reversible edit was recorded for this change.' },
    ]);

    const results = applyFileRevertPlan(plan, workspace, (absolutePath) => {
      try {
        return existsSync(absolutePath) ? readFileSync(absolutePath, 'utf8') : null;
      } catch {
        return null;
      }
    });
    expect(results[0]).toEqual({ path: 'notes.md', action: 'restored' });
    expect(results[1]).toMatchObject({ path: 'missing.txt', action: 'unrevertable' });
    expect(readFileSync(join(workspace, 'notes.md'), 'utf8')).toBe('hello world\n');
  });

  it('rejects snapshot paths that escape the workspace', () => {
    const workspace = makeWorkspace();
    const plan = { restores: [{ path: '../escape.txt', content: 'x' }], deletes: [], inversions: [], unrevertable: [] };
    const results = applyFileRevertPlan(plan, workspace, () => null);
    expect(results[0]).toMatchObject({ path: '../escape.txt', action: 'unrevertable' });
    expect(existsSync(resolve(workspace, '../escape.txt'))).toBe(false);
  });
});

describe('session_edit_message command', () => {
  function seedSession(db: FakeDb, workspace: string): void {
    putRecord(db, 'sessions', 'sess-1', {
      id: 'sess-1',
      sessionType: 'general_chat',
      cwd: workspace,
      modelId: 'fake-model',
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:00:00.000Z',
    });
    putRecord(db, 'messages', 'user-1', { id: 'user-1', sessionId: 'sess-1', role: 'user', content: 'first prompt', kind: 'text', createdAt: '2026-12-30T00:00:01.000Z' });
    putRecord(db, 'messages', 'user-2', { id: 'user-2', sessionId: 'sess-1', role: 'user', content: 'second prompt', kind: 'text', createdAt: '2026-12-30T00:00:02.000Z' });
    putRecord(db, 'messages', 'tool-1', {
      id: 'tool-1',
      sessionId: 'sess-1',
      role: 'tool',
      content: '{}',
      kind: 'tool_call',
      toolName: 'write_file',
      arguments: { path: 'app.ts', content: 'new' },
      createdAt: '2026-12-30T00:00:03.000Z',
    });
    putRecord(db, 'messages', 'assistant-1', { id: 'assistant-1', sessionId: 'sess-1', role: 'assistant', content: 'done', kind: 'text', createdAt: '2026-12-30T00:00:04.000Z' });
  }

  it('exposes the wire command name', () => {
    expect(SESSION_COMMANDS.editMessage).toBe('session_edit_message');
  });

  it('truncates later messages, updates the edited text and reruns without touching files when revertCode is false', async () => {
    const { db, dispatch } = registerInHarness();
    const workspace = makeWorkspace();
    seedSession(db, workspace);
    writeFileSync(join(workspace, 'app.ts'), 'new', 'utf8');
    putRecord(db, 'file_snapshots', 'tool-1', {
      id: 'tool-1',
      sessionId: 'sess-1',
      toolName: 'write_file',
      path: 'app.ts',
      existed: true,
      content: 'old',
      createdAt: '2026-12-30T00:00:03.000Z',
    });

    const response = await dispatch(SESSION_COMMANDS.editMessage, {
      session_id: 'sess-1',
      message_id: 'user-1',
      text: 'edited prompt',
      revertCode: false,
    });

    expect(response.message_id).toBe('user-1');
    expect(response.removed_message_ids).toEqual(['user-2', 'tool-1', 'assistant-1']);
    expect(response.reverted_files).toEqual([]);
    expect(response.unrevertable_files).toEqual([]);

    const messages = await dispatch(SESSION_COMMANDS.listSessionMessages, { session_id: 'sess-1' });
    const list = messages.messages as Array<Record<string, unknown>>;
    expect(list.map((message) => message.id)).toEqual(['user-1']);
    expect(list[0].content).toBe('edited prompt');

    expect(startRunCalls).toHaveLength(1);
    expect(startRunCalls[0]).toMatchObject({
      sessionId: 'sess-1',
      text: 'edited prompt',
      options: { reuseUserMessageId: 'user-1' },
    });
    expect(readFileSync(join(workspace, 'app.ts'), 'utf8')).toBe('new');
  });

  it('reverts files changed after the message when revertCode is true and reports unrevertable files', async () => {
    const { db, dispatch } = registerInHarness();
    const workspace = makeWorkspace();
    mkdirSync(join(workspace, 'src'), { recursive: true });
    writeFileSync(join(workspace, 'src', 'app.ts'), 'written-after', 'utf8');
    writeFileSync(join(workspace, 'created.txt'), 'created', 'utf8');
    seedSession(db, workspace);
    putRecord(db, 'messages', 'tool-2', {
      id: 'tool-2',
      sessionId: 'sess-1',
      role: 'tool',
      content: '{}',
      kind: 'tool_call',
      toolName: 'write_file',
      arguments: { path: 'mystery.txt', content: 'x' },
      createdAt: '2026-12-30T00:00:05.000Z',
    });
    putRecord(db, 'file_snapshots', 'tool-1', {
      id: 'tool-1',
      sessionId: 'sess-1',
      toolName: 'write_file',
      path: 'src/app.ts',
      existed: true,
      content: 'before-edit',
      createdAt: '2026-12-30T00:00:03.000Z',
    });
    putRecord(db, 'file_snapshots', 'tool-2', {
      id: 'tool-2',
      sessionId: 'sess-1',
      toolName: 'write_file',
      path: 'created.txt',
      existed: false,
      content: null,
      createdAt: '2026-12-30T00:00:05.000Z',
    });

    const response = await dispatch(SESSION_COMMANDS.editMessage, {
      session_id: 'sess-1',
      message_id: 'user-2',
      text: 'second prompt edited',
      revertCode: true,
    });

    expect(response.removed_message_ids).toEqual(['tool-1', 'assistant-1', 'tool-2']);
    expect(response.reverted_files).toEqual([
      { path: 'src/app.ts', action: 'restored' },
      { path: 'created.txt', action: 'deleted' },
    ]);
    expect(readFileSync(join(workspace, 'src', 'app.ts'), 'utf8')).toBe('before-edit');
    expect(existsSync(join(workspace, 'created.txt'))).toBe(false);
    expect(startRunCalls[0]).toMatchObject({ sessionId: 'sess-1', text: 'second prompt edited' });
  });

  it('reports files without snapshot data as unrevertable without failing the edit', async () => {
    const { db, dispatch } = registerInHarness();
    const workspace = makeWorkspace();
    seedSession(db, workspace);
    writeFileSync(join(workspace, 'app.ts'), 'new', 'utf8');

    const response = await dispatch(SESSION_COMMANDS.editMessage, {
      session_id: 'sess-1',
      message_id: 'user-1',
      text: 'edited',
      revertCode: true,
    });

    expect(response.unrevertable_files).toEqual([
      {
        path: 'app.ts',
        action: 'unrevertable',
        reason: 'No file snapshot or reversible edit was recorded for this change.',
      },
    ]);
    expect(response.removed_message_ids).toEqual(['user-2', 'tool-1', 'assistant-1']);
    expect(startRunCalls).toHaveLength(1);
  });

  it('rejects non-user messages and missing message ids', async () => {
    const { db, dispatch } = registerInHarness();
    const workspace = makeWorkspace();
    seedSession(db, workspace);
    await expect(
      dispatch(SESSION_COMMANDS.editMessage, { session_id: 'sess-1', message_id: 'assistant-1', text: 'x' }),
    ).rejects.toThrow(/Only user messages/);
    await expect(
      dispatch(SESSION_COMMANDS.editMessage, { session_id: 'sess-1', message_id: 'nope', text: 'x' }),
    ).rejects.toThrow(/Message not found/);
    await expect(dispatch(SESSION_COMMANDS.editMessage, { session_id: 'sess-1', message_id: 'user-1', text: '   ' })).rejects.toThrow(/Message text is required/);
  });
});

describe('frontend contract for edit message', () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

  it('store calls session_edit_message with message_id, text and revertCode', () => {
    const store = read('frontend/src/stores/sessionStore.ts');
    expect(store).toContain('SESSION_COMMANDS.editMessage');
    expect(store).toContain('session_id: sessionId,');
    expect(store).toContain('message_id: messageId,');
    expect(store).toContain('revertCode: options.revertCode === true,');
    expect(store).toContain('async function editMessage(');
    expect(store).toContain('revertedFiles: response?.reverted_files ?? [],');
    expect(store).toContain('unrevertableFiles: response?.unrevertable_files ?? [],');
  });

  it('message bubble exposes inline edit state with Save/Cancel and Enter/Escape handling', () => {
    const bubble = read('frontend/src/features/conversation/MessageBubble.tsx');
    expect(bubble).toContain('data-testid="user-message-edit-button"');
    expect(bubble).toContain('aria-label="Edit message"');
    expect(bubble).toContain('data-testid="user-message-edit-input"');
    expect(bubble).toContain('data-testid="user-message-edit-save"');
    expect(bubble).toContain('data-testid="user-message-edit-cancel"');
    expect(bubble).toContain("event.key === 'Enter' && !event.shiftKey");
    expect(bubble).toContain("event.key === 'Escape'");
    expect(bubble).toContain('onDoubleClick={editable && !editing ? startEditing : undefined}');
    expect(bubble).toContain('onEditMessage?: (messageId: string, nextText: string) => void;');
  });

  it('timeline forwards onEditMessage and detail page renders the revert confirmation dialog', () => {
    const timeline = read('frontend/src/features/conversation/ConversationTimeline.tsx');
    expect(timeline).toContain('onEditMessage?: (messageId: string, nextText: string) => void;');
    expect(timeline).toContain('onEditMessage={onEditMessage}');

    const page = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(page).toContain('title="Edit message"');
    expect(page).toContain('Changes to files made by the conversation after this message can be reverted.');
    expect(page).toContain('Edit without reverting');
    expect(page).toContain('Revert code changes &amp; edit');
    expect(page).toContain('sessionActions.editMessage(sessionId, messageId, text, {');
    expect(page).toContain('data-testid="edit-message-unrevertable-notice"');
    expect(page).toContain('onEditMessage={handleRequestEditMessage}');
  });

  it('engine records file snapshots before mutating tools run and reuses edited user message ids', () => {
    const engine = read('backend/src/engine/index.ts');
    expect(engine).toContain('export const FILE_MUTATION_TOOLS');
    expect(engine).toContain('recordFileSnapshot(db, run.sessionId, toolMessage.id, toolCallId, toolName, workspace.workspacePath, args, startedAt);');
    expect(engine).toContain('const reuseId = isNonEmptyString(options.reuseUserMessageId) ? options.reuseUserMessageId : undefined;');
    expect(engine).toContain('const userMessageId = reuseId ?? `msg_${randomUUID()}`;');
  });
});
