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

let clock = 0;
const rowKey = (collection: string, id: string) => `${collection}\u0000${id}`;

const state = vi.hoisted(() => ({
  db: {
    records: new Map<string, FakeRow>(),
    kv: new Map<string, string>(),
  } as FakeDbState,
  streamCalls: [] as Array<{ tools?: unknown; messages: Array<{ role: string; content: string }> }>,
  streamRounds: [] as Array<{ chunks?: string[]; content?: string; toolCalls?: Array<Record<string, unknown>>; error?: string }>,
}));

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by sw4 tests');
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
      updated_at: `${String(clock).padStart(8, '0')}-${new Date().toISOString()}`,
    });
  },
  deleteRecord: (db: FakeDbState, collection: string, id: string) => db.records.delete(rowKey(collection, id)),
}));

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
  resolveModelForRun: () => Promise.resolve({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  streamChat: async (options: {
    tools?: unknown;
    messages: Array<{ role: string; content: string }>;
    onDelta?: (text: string) => void;
  }) => {
    state.streamCalls.push({ tools: options.tools, messages: options.messages });
    const round = state.streamRounds.shift();
    if (!round) throw new Error('unexpected streamChat call');
    if (round.error) throw new Error(round.error);
    for (const chunk of round.chunks ?? []) options.onDelta?.(chunk);
    return {
      content: round.content ?? (round.chunks ?? []).join(''),
      toolCalls: round.toolCalls ?? [],
    };
  },
}));

const { createAgentEngine, MAX_TOOL_ROUNDS } = await import('../backend/src/engine/index');
const { createSwarmBridge, SWARM_AGENT_COLLECTION, SWARM_EVENTS } = await import('../backend/src/swarm/bridge');
const { createSwarmManager } = await import('../backend/src/swarm/manager');
const { SWARM_MAIN_PROMPT, SWARM_SUBAGENT_PROMPT } = await import('../shared/src/domain/prompts');

type Envelope = {
  type?: string;
  event?: { type?: string; data?: Record<string, unknown> };
};

const db = state.db as never;

function storedMessages(): Array<Record<string, unknown>> {
  return [...state.db.records.values()]
    .filter((row) => row.collection === 'messages')
    .map((row) => JSON.parse(row.data) as Record<string, unknown>);
}

function seedAgent(overrides: Record<string, unknown>) {
  const agent = {
    id: 'agent-1',
    swarmId: 'swarm-1',
    parentAgentId: null,
    sessionId: 'sess-child',
    name: 'Worker',
    role: 'worker',
    status: 'running',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    depth: 1,
    ...overrides,
  };
  state.db.records.set(rowKey(SWARM_AGENT_COLLECTION, String(agent.id)), {
    collection: SWARM_AGENT_COLLECTION,
    id: String(agent.id),
    data: JSON.stringify(agent),
    updated_at: '2026-01-01T00:00:00.000Z',
  });
  return agent;
}

function storedAgent(id: string): Record<string, unknown> {
  return JSON.parse(state.db.records.get(rowKey(SWARM_AGENT_COLLECTION, id))!.data) as Record<string, unknown>;
}

beforeEach(() => {
  state.db.records.clear();
  state.db.kv.clear();
  state.streamCalls.length = 0;
  state.streamRounds.length = 0;
  clock = 0;
});

describe('SW4 engine final summary after the tool round limit', () => {
  it('makes one tools-free final streamChat call and completes normally when tool rounds are exhausted', async () => {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      state.streamRounds.push({
        chunks: [`Round ${round + 1} `],
        toolCalls: [{ id: `call_${round}`, name: 'list_dir', arguments: { path: '.' } }],
      });
    }
    state.streamRounds.push({ chunks: ['Final ', 'summary.'] });

    const events: Envelope[] = [];
    const stateChanges: Array<{ phase: string; error?: string }> = [];
    const engine = createAgentEngine({
      db,
      broadcast: (payload) => events.push(payload as Envelope),
      onRunStateChange: (change) => stateChanges.push({ phase: change.phase, ...(change.error ? { error: change.error } : {}) }),
    });
    const started = engine.startRun('sess-sw4', 'do many tool rounds', { modelId: 'fake-model' });

    await vi.waitFor(
      () => {
        expect(stateChanges.some((change) => change.phase === 'completed')).toBe(true);
      },
      { timeout: 10000, interval: 10 },
    );

    expect(state.streamCalls).toHaveLength(MAX_TOOL_ROUNDS + 1);
    expect(state.streamCalls.slice(0, MAX_TOOL_ROUNDS).every((call) => Array.isArray(call.tools) && call.tools.length > 0)).toBe(true);
    const finalCall = state.streamCalls[MAX_TOOL_ROUNDS];
    expect(finalCall.tools).toBeUndefined();
    expect(finalCall.messages.some((message) => /tool call limit/i.test(message.content))).toBe(true);

    expect(events.some((envelope) => envelope.event?.type === 'error')).toBe(false);
    expect(stateChanges.some((change) => change.phase === 'failed')).toBe(false);
    expect(
      events.some(
        (envelope) => envelope.event?.type === 'status' && envelope.event?.data?.phase === 'idle' && envelope.event?.data?.failed !== true,
      ),
    ).toBe(true);
    expect(events.some((envelope) => envelope.event?.type === 'status' && envelope.event?.data?.turnState === 'complete')).toBe(true);

    const assistant = storedMessages().find((message) => message.id === started.assistantMessageId);
    expect(assistant?.status).toBe('complete');
    expect(String(assistant?.content)).toContain('Final summary.');
  });
});

describe('SW4 swarm failure reasons', () => {
  it('bridge writes change.error into agent.lastMessage and broadcasts swarm_updated', () => {
    seedAgent({ id: 'agent-err', sessionId: 'sess-err', status: 'running' });
    const broadcasts: Array<Record<string, unknown>> = [];
    const bridge = createSwarmBridge({ db, broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>) });

    expect(bridge.handleRunStateChange({ sessionId: 'sess-err', runId: 'r1', phase: 'failed', error: 'Provider returned 401' })).toBe(true);

    expect(storedAgent('agent-err')).toMatchObject({ status: 'error', lastMessage: 'Provider returned 401' });
    const updated = broadcasts.filter((payload) => payload.type === SWARM_EVENTS.updated).at(-1);
    expect(updated?.status).toBe('error');
    const agents = updated?.agents as Array<Record<string, unknown>>;
    expect(agents.find((agent) => agent.id === 'agent-err')?.lastMessage).toBe('Provider returned 401');
  });

  it('bridge falls back to a readable message when change.error is empty', () => {
    seedAgent({ id: 'agent-err', sessionId: 'sess-err', status: 'running' });
    const bridge = createSwarmBridge({ db, broadcast: () => undefined });

    bridge.handleRunStateChange({ sessionId: 'sess-err', runId: 'r1', phase: 'failed' });

    expect(storedAgent('agent-err')).toMatchObject({ status: 'error', lastMessage: 'Agent run failed' });
  });

  it('bridge error events include data.message and errorType', () => {
    seedAgent({ id: 'agent-err', sessionId: 'sess-err', status: 'running' });
    const bridge = createSwarmBridge({ db, broadcast: () => undefined });

    bridge.handlePayload({
      type: 'session_event',
      session_id: 'sess-err',
      event: {
        id: 'evt-1',
        type: 'error',
        source_type: 'session.error',
        data: { errorType: 'model_call', message: 'Model call failed: 401 Unauthorized' },
      },
    });

    const message = [...state.db.records.values()]
      .filter((row) => row.collection === 'swarm_messages')
      .map((row) => JSON.parse(row.data) as Record<string, unknown>)
      .at(-1);
    expect(String(message?.content)).toContain('model_call');
    expect(String(message?.content)).toContain('Model call failed: 401 Unauthorized');
  });

  it('manager writes change.error into agent.lastMessage and broadcasts swarm_updated', () => {
    seedAgent({ id: 'agent-err', sessionId: 'sess-err', status: 'running' });
    const broadcasts: Array<Record<string, unknown>> = [];
    const manager = createSwarmManager({
      db,
      broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>),
      engine: {
        startRun: () => ({ runId: 'run', sessionId: 'sess-err' }),
        cancelRun: () => false,
        isRunning: () => false,
      },
    });

    expect(manager.handleRunStateChange({ sessionId: 'sess-err', phase: 'failed', error: 'Rate limit exceeded' })).toBe(true);

    expect(storedAgent('agent-err')).toMatchObject({ status: 'error', lastMessage: 'Rate limit exceeded' });
    const updated = broadcasts.filter((payload) => payload.type === SWARM_EVENTS.updated).at(-1);
    const agents = updated?.agents as Array<Record<string, unknown>>;
    expect(agents.find((agent) => agent.id === 'agent-err')?.lastMessage).toBe('Rate limit exceeded');
  });

  it('manager status idle failed carries data.message and abort uses Aborted', () => {
    seedAgent({ id: 'agent-err', sessionId: 'sess-err', status: 'running' });
    seedAgent({ id: 'agent-ab', sessionId: 'sess-ab', status: 'running' });
    const manager = createSwarmManager({
      db,
      broadcast: () => undefined,
      engine: {
        startRun: () => ({ runId: 'run', sessionId: 'sess-err' }),
        cancelRun: () => false,
        isRunning: () => false,
      },
    });

    manager.handleSessionEvent('sess-err', {
      session_id: 'sess-err',
      event: { type: 'status', data: { phase: 'idle', failed: true, message: 'Invalid API key' } },
    });
    manager.handleSessionEvent('sess-ab', {
      session_id: 'sess-ab',
      event: { type: 'status', data: { phase: 'idle', interrupted: true } },
    });

    expect(storedAgent('agent-err')).toMatchObject({ status: 'error', lastMessage: 'Invalid API key' });
    expect(storedAgent('agent-ab')).toMatchObject({ status: 'aborted', lastMessage: 'Aborted' });
  });
});

describe('SW4 swarms orchestration prompts', () => {
  it('SWARM_MAIN_PROMPT limits sub-agents to 1-3 and keeps tasks small', () => {
    expect(SWARM_MAIN_PROMPT).toMatch(/1-3 sub-agents/);
    expect(SWARM_MAIN_PROMPT).toMatch(/can do yourself/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/decorative banner comments/i);
    expect(SWARM_MAIN_PROMPT).toMatch(/final summary/i);
  });

  it('SWARM_SUBAGENT_PROMPT forbids decorative banner comments and asks for concrete failure reasons', () => {
    expect(SWARM_SUBAGENT_PROMPT).toMatch(/decorative banner or divider comments/i);
    expect(SWARM_SUBAGENT_PROMPT).toMatch(/<!-- =====/);
    expect(SWARM_SUBAGENT_PROMPT).toMatch(/specific reason/i);
    expect(SWARM_SUBAGENT_PROMPT).toMatch(/finish quickly/i);
  });
});
