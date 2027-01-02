import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
  name?: string;
  toolCallId?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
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
  calls: [] as string[],
}));

const rowKey = (collection: string, id: string) => `${collection}\u0000${id}`;
let clock = 0;

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by sub-agent e2e tests');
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

const RESEARCHER_PROMPT =
  '【目标】研究登录认证流程，找出 token 校验入口。\n【约束】只读，不修改任何代码。\n【期望输出】列出关键文件与调用链。';
const ANALYST_PROMPT =
  '【目标】审查数据库结构，确认 sessions 表索引。\n【约束】只读，不启动服务。\n【期望输出】给出索引缺失与修复建议。';

function readLastUser(messages: ChatMessage[]): { text: string; toolCount: number } {
  let lastUserIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') {
      lastUserIndex = index;
      break;
    }
  }
  const text = lastUserIndex >= 0 ? messages[lastUserIndex].content : '';
  const toolCount = lastUserIndex >= 0 ? messages.slice(lastUserIndex + 1).filter((m) => m.role === 'tool').length : 0;
  return { text, toolCount };
}

async function fakeStreamChat(options: StreamOptions): Promise<StreamResult> {
  const { text, toolCount } = readLastUser(options.messages ?? []);
  state.calls.push(`${options.sessionId}:${toolCount}:${text.slice(0, 20)}`);
  const reply = (content: string, toolCalls: StreamResult['toolCalls'] = []): StreamResult => {
    if (content.length > 0) options.onDelta?.(content);
    return { content, toolCalls };
  };

  if (text.includes('分析登录流程和数据库结构')) {
    if (toolCount === 0) {
      return reply('先说明一下：我派两个子代理并行处理。', [
        { id: 'call_spawn_researcher', name: 'spawn_subagent', arguments: { name: 'researcher', role: 'researcher', prompt: RESEARCHER_PROMPT } },
        { id: 'call_spawn_analyst', name: 'spawn_subagent', arguments: { name: 'analyst', role: 'analyst', prompt: ANALYST_PROMPT } },
      ]);
    }
    return reply('已派发两个子代理，等待结果。');
  }

  if (text.includes('研究登录认证流程')) {
    if (toolCount === 0) {
      return reply('', [
        { id: 'call_research_to_sibling', name: 'send_agent_message', arguments: { agent_id: 'analyst', message: '请把数据库里与用户表相关的发现共享给我' } },
      ]);
    }
    return reply('researcher 完成：登录流程使用 JWT + refresh token。');
  }

  if (text.includes('审查数据库结构')) {
    if (toolCount === 0) {
      return reply('', [
        { id: 'call_analyst_to_main', name: 'send_agent_message', arguments: { agent_id: 'main', message: 'analyst 进展：发现 sessions 表缺少索引' } },
      ]);
    }
    return reply('analyst 完成：数据库结构已审查。');
  }

  if (text.startsWith('Agent ')) {
    return reply(`主代理已记录：${text.slice(0, 40)}`);
  }

  return reply('收到。');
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
const { registerCommands } = sessionRuntime;
const { applyChatEvent } = await import('../frontend/src/features/chats/chatEvents');
const { SwarmSpawnToolCard, OPEN_SWARM_AGENT_EVENT } = await import('../frontend/src/features/conversation/SwarmTools');
const { SESSION_COMMANDS } = await import('../shared/src/domain/sessions');

type AnyRecord = Record<string, any>;

const ROOT_DIR = resolve(__dirname, '..');

function makeFakeDb(): { kv: Map<string, string>; records: Map<string, FakeRow>; prepare: (sql: string) => unknown } {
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

function recordsOf(collection: string): AnyRecord[] {
  return [...state.db.records.values()]
    .filter((row) => row.collection === collection)
    .map((row) => JSON.parse(row.data) as AnyRecord);
}

function createHarness() {
  const db = makeFakeDb();
  const events: AnyRecord[] = [];
  const registry = new CommandRegistry();
  registerCommands(registry as never, {
    db: db as never,
    broadcast: (payload: unknown) => {
      events.push(payload as AnyRecord);
    },
  });
  const ctx = { clientId: 'test', send: () => undefined, broadcast: () => undefined };
  const dispatch = async (type: string, params: AnyRecord): Promise<AnyRecord> =>
    (await registry.dispatch(type, params, ctx as never)) as AnyRecord;
  return { db, events, registry, dispatch };
}

function debugSnapshot(): string {
  return JSON.stringify(
    {
      calls: state.calls,
      sessions: recordsOf('sessions').map((s) => ({ id: s.id, parent: s.parentSessionId, name: s.subagentName })),
      agents: recordsOf('swarm_agents').map((a) => ({ id: a.id, sessionId: a.sessionId, status: a.status, parent: a.parentAgentId })),
      messages: recordsOf('messages').map((m) => ({ s: m.sessionId, role: m.role, kind: m.kind, c: String(m.content).slice(0, 30), status: m.status, result: m.result })),
      swarmMessages: recordsOf('swarm_messages').map((m) => ({ from: m.fromAgentId, to: m.toAgentId, kind: m.kind, c: String(m.content).slice(0, 40) })),
    },
    null,
    0,
  );
}

function waitFor(predicate: () => boolean, timeout = 4000): Promise<void> {
  return vi.waitFor(
    () => {
      expect(predicate(), debugSnapshot()).toBe(true);
    },
    { timeout, interval: 15 },
  );
}

function readRepoFile(relativePath: string): string {
  return readFileSync(resolve(ROOT_DIR, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

function runtimeOf(harness: ReturnType<typeof createHarness>) {
  const runtime = sessionRuntime.getSessionSwarmRuntime(harness.db as never);
  expect(runtime).toBeTruthy();
  return runtime as NonNullable<ReturnType<typeof sessionRuntime.getSessionSwarmRuntime>>;
}

beforeEach(() => {
  clock = 0;
  state.db.records.clear();
  state.db.kv.clear();
  state.calls = [];
});

describe('SW6 sub-agent e2e (plain message → auto spawn → agent messaging → reports)', () => {
  it('delegates from an ordinary user message without any swarm command and relays inter-agent messages', async () => {
    const harness = createHarness();
    expect(harness.registry.has('swarm_start')).toBe(false);

    const created = await harness.dispatch(SESSION_COMMANDS.createSession, { title: '分析任务' });
    const mainSessionId: string = created.session_id;
    await harness.dispatch(SESSION_COMMANDS.sendMessage, {
      session_id: mainSessionId,
      text: '请分析登录流程和数据库结构，并分工完成',
    });

    const runtime = runtimeOf(harness);

    const childrenOf = (parentId: string): AnyRecord[] =>
      recordsOf('sessions').filter((session) => session.id !== parentId && session.parentSessionId === parentId);

    await waitFor(() => {
      const childSessions = childrenOf(mainSessionId);
      if (childSessions.length !== 2) return false;
      const agents = recordsOf('swarm_agents');
      return childSessions.every((session) => agents.find((agent) => agent.sessionId === session.id)?.status === 'done');
    });

    await waitFor(() => {
      const reports = recordsOf('messages').filter(
        (message) =>
          message.sessionId === mainSessionId &&
          message.role === 'user' &&
          /^Agent (researcher|analyst) finished:/.test(String(message.content)),
      );
      if (!reports.some((report) => String(report.content).startsWith('Agent researcher finished:'))) return false;
      if (!reports.some((report) => String(report.content).startsWith('Agent analyst finished:'))) return false;
      return !runtime.engine.isRunning(mainSessionId);
    });

    const childSessions = childrenOf(mainSessionId);
    expect(childSessions.map((session) => session.subagentName).sort()).toEqual(['analyst', 'researcher']);
    expect(childSessions.every((session) => session.sessionType === 'general_chat')).toBe(true);
    expect(recordsOf('swarms')).toHaveLength(0);

    const researcherSession = childSessions.find((session) => session.subagentName === 'researcher')!;
    const analystSession = childSessions.find((session) => session.subagentName === 'analyst')!;
    expect(researcherSession.id).not.toBe(analystSession.id);

    const agents = recordsOf('swarm_agents');
    const mainAgent = agents.find((agent) => agent.sessionId === mainSessionId)!;
    const researcherAgent = agents.find((agent) => agent.sessionId === researcherSession.id)!;
    const analystAgent = agents.find((agent) => agent.sessionId === analystSession.id)!;
    expect(mainAgent.parentAgentId).toBeNull();
    expect(researcherAgent.parentAgentId).toBe(mainAgent.id);
    expect(analystAgent.parentAgentId).toBe(mainAgent.id);

    const messages = recordsOf('messages');
    expect(
      messages.some(
        (message) => message.sessionId === researcherSession.id && message.role === 'user' && message.content === RESEARCHER_PROMPT,
      ),
    ).toBe(true);
    expect(
      messages.some(
        (message) => message.sessionId === analystSession.id && message.role === 'user' && message.content === ANALYST_PROMPT,
      ),
    ).toBe(true);
    expect(
      messages.some(
        (message) =>
          message.sessionId === researcherSession.id &&
          message.role === 'assistant' &&
          String(message.content).includes('researcher 完成：登录流程使用 JWT + refresh token。'),
      ),
    ).toBe(true);
    expect(
      messages.some(
        (message) =>
          message.sessionId === analystSession.id &&
          message.role === 'assistant' &&
          String(message.content).includes('analyst 完成：数据库结构已审查。'),
      ),
    ).toBe(true);

    const mainEvents = harness.events.filter(
      (envelope) => envelope.type === 'session_event' && envelope.session_id === mainSessionId,
    );
    const toolResults = mainEvents
      .filter((envelope) => envelope.event?.type === 'tool_result')
      .map((envelope) => envelope.event.data as AnyRecord);
    const spawnResults = toolResults.filter((data) => data.toolName === 'spawn_subagent');
    expect(spawnResults).toHaveLength(2);
    expect(spawnResults.every((data) => data.success === true)).toBe(true);
    const spawnContent = spawnResults.map((data) => String(data.result?.content)).join('\n');
    expect(spawnContent).toContain(`session=${researcherSession.id}`);
    expect(spawnContent).toContain(`session=${analystSession.id}`);

    const swarmMessages = recordsOf('swarm_messages');
    expect(
      swarmMessages.some(
        (message) =>
          message.fromAgentId === researcherAgent.id &&
          message.toAgentId === analystAgent.id &&
          String(message.content).includes('用户表'),
      ),
    ).toBe(true);
    expect(
      swarmMessages.some(
        (message) =>
          message.fromAgentId === analystAgent.id &&
          message.toAgentId === mainAgent.id &&
          String(message.content).includes('sessions 表缺少索引'),
      ),
    ).toBe(true);

    const reports = messages.filter(
      (message) =>
        message.sessionId === mainSessionId &&
        message.role === 'user' &&
        /^Agent (researcher|analyst) finished:/.test(String(message.content)),
    );
    expect(reports.map((message) => message.content)).toEqual(
      expect.arrayContaining([
        'Agent researcher finished: researcher 完成：登录流程使用 JWT + refresh token。',
        'Agent analyst finished: analyst 完成：数据库结构已审查。',
      ]),
    );

    const sendResults = harness.events
      .filter((envelope) => envelope.type === 'session_event')
      .filter((envelope) => envelope.event?.type === 'tool_result')
      .map((envelope) => envelope.event.data as AnyRecord)
      .filter((data) => data.toolName === 'send_agent_message');
    expect(sendResults.length).toBeGreaterThanOrEqual(2);
    expect(sendResults.every((data) => data.success === true)).toBe(true);

    await waitFor(() => {
      const sessionIds = [mainSessionId, researcherSession.id, analystSession.id];
      return sessionIds.every((sessionId) => !runtime.engine.isRunning(sessionId));
    });
    runtime.engine.dispose();
  }, 20000);

  it('links the spawn tool card straight to the child session and removes every /swarm entry', async () => {
    const harness = createHarness();
    const created = await harness.dispatch(SESSION_COMMANDS.createSession, { title: '直达子代理' });
    const mainSessionId: string = created.session_id;
    await harness.dispatch(SESSION_COMMANDS.sendMessage, {
      session_id: mainSessionId,
      text: '请分析登录流程和数据库结构，并分工完成',
    });

    const runtime = runtimeOf(harness);
    const childSessionsOfMain = (): AnyRecord[] =>
      recordsOf('sessions').filter((session) => session.id !== mainSessionId && session.parentSessionId === mainSessionId);
    await waitFor(() => childSessionsOfMain().length === 2);
    const researcherSession = childSessionsOfMain().find((session) => session.subagentName === 'researcher')!;

    let messages: AnyRecord[] = [];
    for (const envelope of harness.events) {
      if (envelope.type !== 'session_event' || envelope.session_id !== mainSessionId) continue;
      const applied = applyChatEvent(messages as never, mainSessionId, envelope.event);
      if (applied.messages) messages = applied.messages as AnyRecord[];
    }
    const spawnRow = messages.find(
      (message) =>
        message.role === 'tool' && message.toolName === 'spawn_subagent' && String(message.content).includes('researcher'),
    );
    expect(spawnRow).toBeTruthy();

    const html = renderToStaticMarkup(createElement(SwarmSpawnToolCard, { message: spawnRow as never }));
    expect(html).toContain('data-testid="swarm-open-agent"');
    expect(html).toContain(`data-session-id="${researcherSession.id}"`);
    expect(html).toContain('View sub-agent');
    expect(OPEN_SWARM_AGENT_EVENT).toBe('copilot:open-agent');

    const chatPage = readRepoFile('frontend/src/pages/ChatDetailPage.tsx');
    expect(chatPage).toContain('OPEN_SWARM_AGENT_EVENT');
    expect(chatPage).toContain('navigate(`/chats/${target}`)');
    expect(chatPage).not.toContain('SwarmWorkbench');
    expect(chatPage).not.toContain('chat-swarm-toggle');
    expect(chatPage).not.toContain('onSwarmCommand');

    const slashCommands = readRepoFile('frontend/src/features/composer/slashCommands.ts');
    expect(slashCommands).not.toMatch(/['"]\/swarm['"]/);
    expect(slashCommands).not.toMatch(/['"]\/swarm-stop['"]/);
    const composer = readRepoFile('frontend/src/features/composer/MessageComposer.tsx');
    expect(composer).not.toContain('onSwarmCommand');
    expect(composer).not.toContain('parseSwarmCommand');

    await waitFor(() => {
      const sessionIds = [mainSessionId, ...childSessionsOfMain().map((s) => s.id as string)];
      return sessionIds.every((sessionId) => !runtime.engine.isRunning(sessionId));
    });
    runtime.engine.dispose();
  }, 20000);
});
