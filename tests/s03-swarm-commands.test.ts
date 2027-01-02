import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../backend/src/registry';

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

const state = vi.hoisted(() => ({
  db: {
    records: new Map<string, FakeRow>(),
    kv: new Map<string, string>(),
  } as FakeDbState,
}));

const rowKey = (collection: string, id: string) => `${collection}\u0000${id}`;

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by swarm command tests');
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
    db.records.set(rowKey(collection, id), {
      collection,
      id,
      data: JSON.stringify(data),
      updated_at: new Date().toISOString(),
    });
  },
  deleteRecord: (db: FakeDbState, collection: string, id: string) => db.records.delete(rowKey(collection, id)),
  countRecords: (db: FakeDbState, collection: string) =>
    [...db.records.values()].filter((row) => row.collection === collection).length,
  listCollections: (db: FakeDbState) => [...new Set([...db.records.values()].map((row) => row.collection))].sort(),
}));

const { SWARM_COMMANDS, SWARM_EVENTS } = await import('../shared/src/domain/swarm');
const { CommandRegistry } = await import('../backend/src/registry');
const { registerCommands } = await import('../backend/src/commands/swarm');

const ctx: CommandContext = { clientId: 'test', send: () => undefined, broadcast: () => undefined };

function makeFakeDb(db: FakeDbState) {
  return {
    kv: db.kv,
    records: db.records,
    prepare: (sql: string) => ({
      run: (...args: unknown[]) => {
        if (/DELETE FROM records/i.test(sql) && args.length === 2) {
          return { changes: db.records.delete(rowKey(String(args[0]), String(args[1]))) ? 1 : 0 };
        }
        return { changes: 1 };
      },
    }),
  };
}

function putRecord(collection: string, id: string, data: unknown): void {
  state.db.records.set(rowKey(collection, id), {
    collection,
    id,
    data: JSON.stringify(data),
    updated_at: new Date().toISOString(),
  });
}

function hasRecord(collection: string, id: string): boolean {
  return state.db.records.has(rowKey(collection, id));
}

function makeEngine() {
  return {
    startRun: vi.fn(() => ({ runId: 'run-1', sessionId: 's', userMessageId: 'u', assistantMessageId: 'a', modelId: 'm' })),
    cancelRun: vi.fn(() => true),
    isRunning: vi.fn(() => false),
  };
}

function createHarness() {
  const db = makeFakeDb(state.db);
  const engine = makeEngine();
  const broadcasts: Array<Record<string, unknown>> = [];
  const registry = new CommandRegistry();
  registerCommands(registry, {
    db: db as never,
    broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>),
    engine,
  });
  const dispatch = async (type: string, params: Record<string, unknown> = {}) => {
    const result = await registry.dispatch(type, params, ctx);
    return result as Record<string, unknown>;
  };
  return { db, engine, broadcasts, dispatch, registry };
}

function seedRootSession(id = 'sess-root'): void {
  putRecord('sessions', id, {
    id,
    title: 'Root',
    cwd: '/repo',
    workspaceId: 'ws-1',
    status: 'idle',
    isRunning: false,
    createdAt: '2026-12-31T10:00:00.000Z',
    updatedAt: '2026-12-31T10:00:00.000Z',
  });
}

function eventsOf(broadcasts: Array<Record<string, unknown>>, type: string): Array<Record<string, unknown>> {
  return broadcasts.filter((payload) => payload.type === type);
}

beforeEach(() => {
  state.db.records.clear();
  state.db.kv.clear();
});

describe('swarm command registration', () => {
  it('registers every SWARM_COMMANDS name', () => {
    const { registry } = createHarness();
    for (const name of Object.values(SWARM_COMMANDS)) {
      expect(registry.has(name)).toBe(true);
    }
    expect(SWARM_COMMANDS).toEqual({
      start: 'swarm_start',
      spawn: 'swarm_spawn',
      send: 'swarm_send',
      list: 'swarm_list',
      get: 'swarm_get',
      status: 'swarm_status',
      abort: 'swarm_abort',
      graph: 'swarm_graph',
      deleteAgent: 'swarm_delete_agent',
    });
  });
});

describe('swarm_start', () => {
  it('creates the swarm, starts the main agent run and broadcasts swarm_updated', async () => {
    seedRootSession();
    const { dispatch, broadcasts, engine } = createHarness();
    const result = await dispatch(SWARM_COMMANDS.start, {
      session_id: 'sess-root',
      prompt: 'Refactor the parser',
      name: 'Lead',
    });
    const swarm = result.swarm as Record<string, unknown>;
    const agents = result.agents as Array<Record<string, unknown>>;
    expect(swarm.rootSessionId).toBe('sess-root');
    expect(swarm.prompt).toBe('Refactor the parser');
    expect(swarm.status).toBe('running');
    expect(result.sessionId).toBe('sess-root');
    expect(agents).toHaveLength(1);
    expect(agents[0].parentAgentId).toBeNull();
    expect(agents[0].name).toBe('Lead');
    expect(agents[0].role).toBe('coordinator');
    expect(agents[0].status).toBe('running');
    expect(engine.startRun).toHaveBeenCalledWith('sess-root', 'Refactor the parser', expect.any(Object));

    const updated = eventsOf(broadcasts, SWARM_EVENTS.updated);
    expect(updated).toHaveLength(1);
    expect(updated[0].swarmId).toBe(swarm.id);
    expect((updated[0].agents as unknown[]).length).toBe(1);
    const sessionEvents = eventsOf(broadcasts, 'session_event');
    expect(sessionEvents.some((event) => (event.event as Record<string, unknown>).type === 'session.swarm_started')).toBe(true);
    const storedRoot = JSON.parse(state.db.records.get(rowKey('sessions', 'sess-root'))!.data) as Record<string, unknown>;
    expect(storedRoot.swarmId).toBe(swarm.id);
    expect(storedRoot.swarmAgentId).toBe(agents[0].id);
    expect(eventsOf(broadcasts, 'session_updated')).toHaveLength(1);
    expect(eventsOf(broadcasts, 'general_chat_sessions_changed')).toHaveLength(1);
  });

  it('accepts camelCase sessionId and text aliases', async () => {
    seedRootSession();
    const { dispatch } = createHarness();
    const result = await dispatch(SWARM_COMMANDS.start, { sessionId: 'sess-root', text: 'Ship it' });
    expect((result.swarm as Record<string, unknown>).prompt).toBe('Ship it');
    expect(result.sessionId).toBe('sess-root');
  });

  it('rejects a missing session id', async () => {
    const { dispatch } = createHarness();
    await expect(dispatch(SWARM_COMMANDS.start, { prompt: 'x' })).rejects.toMatchObject({
      message: 'session_id is required',
      code: 'invalid_params',
    });
  });

  it('rejects a missing prompt', async () => {
    seedRootSession();
    const { dispatch } = createHarness();
    await expect(dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root' })).rejects.toMatchObject({
      message: 'prompt is required',
      code: 'invalid_params',
    });
  });
});

describe('swarm_spawn', () => {
  it('spawns a child agent session and broadcasts swarm_updated', async () => {
    seedRootSession();
    const { dispatch, broadcasts, engine } = createHarness();
    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'coordinate' });
    const swarm = started.swarm as Record<string, unknown>;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];
    const before = eventsOf(broadcasts, SWARM_EVENTS.updated).length;

    const result = await dispatch(SWARM_COMMANDS.spawn, {
      swarm_id: swarm.id,
      parent_agent_id: rootAgent.id,
      name: 'Scout',
      role: 'researcher',
      prompt: 'Read the docs',
      model_id: 'model-x',
    });
    const agent = result.agent as Record<string, unknown>;
    expect(agent.name).toBe('Scout');
    expect(agent.role).toBe('researcher');
    expect(agent.parentAgentId).toBe(rootAgent.id);
    expect(agent.depth).toBe(1);
    expect(agent.modelId).toBe('model-x');
    expect(agent.status).toBe('running');
    expect(typeof agent.sessionId).toBe('string');
    expect(agent.sessionId).not.toBe('sess-root');
    expect(hasRecord('sessions', String(agent.sessionId))).toBe(true);
    expect(engine.startRun).toHaveBeenCalledWith(String(agent.sessionId), 'Read the docs', expect.objectContaining({ modelId: 'model-x' }));
    expect(eventsOf(broadcasts, SWARM_EVENTS.updated).length).toBeGreaterThan(before);
    expect((result.swarm as Record<string, unknown>).agentIds).toContain(agent.id);
  });

  it('rejects a missing swarm', async () => {
    const { dispatch } = createHarness();
    await expect(dispatch(SWARM_COMMANDS.spawn, { swarm_id: 'swarm-nope', name: 'A', prompt: 'x' })).rejects.toMatchObject({
      code: 'swarm_not_found',
    });
  });

  it('rejects a missing name or prompt', async () => {
    seedRootSession();
    const { dispatch } = createHarness();
    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id;
    await expect(dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmId, prompt: 'x' })).rejects.toMatchObject({ code: 'invalid_params' });
    await expect(dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmId, name: 'A' })).rejects.toMatchObject({ code: 'invalid_params' });
  });

  it('rejects a parent agent that belongs to another swarm', async () => {
    seedRootSession('sess-root');
    seedRootSession('sess-other');
    const { dispatch } = createHarness();
    const a = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'a' });
    const b = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-other', prompt: 'b' });
    const foreignAgent = (b.agents as Array<Record<string, unknown>>)[0];
    await expect(
      dispatch(SWARM_COMMANDS.spawn, {
        swarm_id: (a.swarm as Record<string, unknown>).id,
        parent_agent_id: foreignAgent.id,
        name: 'X',
        prompt: 'p',
      }),
    ).rejects.toMatchObject({ code: 'agent_not_found' });
  });
});

describe('swarm_send', () => {
  async function seedSwarm() {
    seedRootSession();
    const harness = createHarness();
    const started = await harness.dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0] as Record<string, unknown>;
    const spawn = (name: string) =>
      harness.dispatch(SWARM_COMMANDS.spawn, {
        swarm_id: swarmId,
        parent_agent_id: rootAgent.id,
        name,
        prompt: `task for ${name}`,
      });
    const child1 = ((await spawn('C1')).agent as Record<string, unknown>);
    const child2 = ((await spawn('C2')).agent as Record<string, unknown>);
    harness.engine.startRun.mockClear();
    return { ...harness, swarmId, rootAgent, child1, child2 };
  }

  it('delivers a message to a specific agent', async () => {
    const { dispatch, engine, swarmId, rootAgent, child1 } = await seedSwarm();
    const result = await dispatch(SWARM_COMMANDS.send, {
      swarm_id: swarmId,
      from_agent_id: rootAgent.id,
      to_agent_id: child1.id,
      content: 'please check tests',
    });
    const message = result.message as Record<string, unknown>;
    expect(message.swarmId).toBe(swarmId);
    expect(message.fromAgentId).toBe(rootAgent.id);
    expect(message.toAgentId).toBe(child1.id);
    expect(message.content).toBe('please check tests');
    expect(engine.startRun).toHaveBeenCalledWith(String(child1.sessionId), 'please check tests', expect.any(Object));
  });

  it('routes a null recipient to the root/main agent', async () => {
    const { dispatch, engine, swarmId, rootAgent } = await seedSwarm();
    const result = await dispatch(SWARM_COMMANDS.send, {
      swarm_id: swarmId,
      from_agent_id: null,
      to_agent_id: null,
      content: 'status?',
    });
    expect((result.message as Record<string, unknown>).toAgentId).toBe(rootAgent.id);
    expect(engine.startRun).toHaveBeenCalledWith('sess-root', 'status?', expect.any(Object));
  });

  it('broadcasts to every child agent for to_agent_id=all', async () => {
    const { dispatch, engine, swarmId, rootAgent, child1, child2 } = await seedSwarm();
    const result = await dispatch(SWARM_COMMANDS.send, {
      swarm_id: swarmId,
      from_agent_id: rootAgent.id,
      to_agent_id: 'all',
      content: 'everyone report',
    });
    expect(result.message).toBeDefined();
    expect(engine.startRun).toHaveBeenCalledWith(String(child1.sessionId), 'everyone report', expect.any(Object));
    expect(engine.startRun).toHaveBeenCalledWith(String(child2.sessionId), 'everyone report', expect.any(Object));
    expect(engine.startRun).not.toHaveBeenCalledWith('sess-root', 'everyone report', expect.any(Object));
    const stored = [...state.db.records.values()]
      .filter((row) => row.collection === 'swarm_messages')
      .map((row) => JSON.parse(row.data) as Record<string, unknown>)
      .filter((message) => message.content === 'everyone report');
    expect(stored.map((message) => message.toAgentId).sort()).toEqual([child1.id, child2.id].sort());
  });

  it('rejects an empty content, unknown target and missing swarm', async () => {
    const { dispatch, swarmId, rootAgent } = await seedSwarm();
    await expect(
      dispatch(SWARM_COMMANDS.send, { swarm_id: swarmId, from_agent_id: rootAgent.id, to_agent_id: 'all', content: '   ' }),
    ).rejects.toMatchObject({ code: 'invalid_params' });
    await expect(
      dispatch(SWARM_COMMANDS.send, { swarm_id: swarmId, from_agent_id: null, to_agent_id: 'agent-ghost', content: 'hi' }),
    ).rejects.toMatchObject({ code: 'agent_not_found' });
    await expect(
      dispatch(SWARM_COMMANDS.send, { swarm_id: 'swarm-ghost', from_agent_id: null, to_agent_id: null, content: 'hi' }),
    ).rejects.toMatchObject({ code: 'swarm_not_found' });
  });
});

describe('read commands', () => {
  async function seedTwo() {
    seedRootSession('sess-root');
    seedRootSession('sess-other');
    const harness = createHarness();
    const a = await harness.dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'alpha' });
    const b = await harness.dispatch(SWARM_COMMANDS.start, { session_id: 'sess-other', prompt: 'beta' });
    return {
      ...harness,
      swarmA: a.swarm as Record<string, unknown>,
      swarmB: b.swarm as Record<string, unknown>,
      rootA: (a.agents as Array<Record<string, unknown>>)[0],
    };
  }

  it('lists swarms', async () => {
    const { dispatch, swarmA, swarmB } = await seedTwo();
    const result = await dispatch(SWARM_COMMANDS.list);
    const ids = (result.swarms as Array<Record<string, unknown>>).map((swarm) => swarm.id);
    expect(ids).toEqual(expect.arrayContaining([swarmA.id, swarmB.id]));
    expect(ids).toHaveLength(2);
  });

  it('gets a swarm by id or root session with agents and messages', async () => {
    const { dispatch, swarmA, rootA } = await seedTwo();
    await dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmA.id, parent_agent_id: rootA.id, name: 'C1', prompt: 'sub' });
    await dispatch(SWARM_COMMANDS.send, { swarm_id: swarmA.id, from_agent_id: null, to_agent_id: null, content: 'hello' });

    const byId = await dispatch(SWARM_COMMANDS.get, { swarm_id: swarmA.id });
    expect((byId.swarm as Record<string, unknown>).id).toBe(swarmA.id);
    expect(byId.agents as unknown[]).toHaveLength(2);
    const messages = byId.messages as Array<Record<string, unknown>>;
    expect(messages.map((message) => message.content)).toEqual(expect.arrayContaining(['alpha', 'sub', 'hello']));

    const bySession = await dispatch(SWARM_COMMANDS.get, { session_id: 'sess-root' });
    expect((bySession.swarm as Record<string, unknown>).id).toBe(swarmA.id);
  });

  it('returns an empty get result for an unknown swarm and rejects missing params', async () => {
    const { dispatch } = await seedTwo();
    const missing = await dispatch(SWARM_COMMANDS.get, { swarm_id: 'swarm-unknown' });
    expect(missing).toEqual({ swarm: null, agents: [], messages: [] });
    await expect(dispatch(SWARM_COMMANDS.get, {})).rejects.toMatchObject({ code: 'invalid_params' });
  });

  it('reports status and graph for a swarm', async () => {
    const { dispatch, swarmA, rootA } = await seedTwo();
    const spawned = await dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmA.id, parent_agent_id: rootA.id, name: 'C1', prompt: 'sub' });
    const child = spawned.agent as Record<string, unknown>;

    const status = await dispatch(SWARM_COMMANDS.status, { swarm_id: swarmA.id });
    expect((status.swarm as Record<string, unknown>).id).toBe(swarmA.id);
    expect(status.agents as unknown[]).toHaveLength(2);

    const graph = await dispatch(SWARM_COMMANDS.graph, { swarm_id: swarmA.id });
    const nodes = graph.nodes as Array<Record<string, unknown>>;
    const edges = graph.edges as Array<Record<string, unknown>>;
    expect(nodes.map((node) => node.id).sort()).toEqual([rootA.id, child.id].sort());
    expect(edges).toEqual([{ from: rootA.id, to: child.id }]);

    await expect(dispatch(SWARM_COMMANDS.status, { swarm_id: 'swarm-unknown' })).rejects.toMatchObject({ code: 'swarm_not_found' });
    await expect(dispatch(SWARM_COMMANDS.graph, { swarm_id: 'swarm-unknown' })).rejects.toMatchObject({ code: 'swarm_not_found' });
  });
});

describe('swarm tool wiring', () => {
  it('registers a global swarm tool handler backed by the command manager', async () => {
    seedRootSession();
    const { dispatch } = createHarness();
    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];

    const { getSwarmToolHandler, executeSwarmTool } = await import('../backend/src/engine/swarmTools');
    const handler = getSwarmToolHandler();
    expect(handler).not.toBeNull();

    const spawned = await executeSwarmTool(
      'spawn_subagent',
      { name: 'Researcher', role: 'researcher', prompt: 'inspect the repo' },
      { swarm: { swarmId, parentAgentId: String(rootAgent.id) } },
    );
    expect(spawned.ok).toBe(true);
    expect(spawned.content).toMatch(/^Spawned agent Researcher \(/);

    const listed = await executeSwarmTool('list_agents', {}, { swarm: { swarmId, parentAgentId: String(rootAgent.id) } });
    expect(listed.ok).toBe(true);
    expect(listed.content).toContain('Researcher');
    expect(listed.content).toContain('Main');

    const agents = listAgentsInState(swarmId);
    expect(agents).toHaveLength(2);
    const child = agents.find((agent) => agent.name === 'Researcher');
    expect(child?.parentAgentId).toBe(rootAgent.id);

    const cancelled = await executeSwarmTool(
      'cancel_agent',
      { agent_id: child?.id },
      { swarm: { swarmId, parentAgentId: String(rootAgent.id) } },
    );
    expect(cancelled.ok).toBe(true);
    expect(listAgentsInState(swarmId).find((agent) => agent.id === child?.id)?.status).toBe('aborted');
  });

  it('derives swarm scope from the calling session when the engine does not pass one', async () => {
    seedRootSession();
    const { dispatch } = createHarness();
    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];

    const { executeSwarmTool } = await import('../backend/src/engine/swarmTools');
    const spawned = await executeSwarmTool('spawn_subagent', { name: 'Scout', prompt: 'look around' }, { sessionId: 'sess-root' });
    expect(spawned.ok).toBe(true);
    const child = listAgentsInState(swarmId).find((agent) => agent.name === 'Scout');
    expect(child?.parentAgentId).toBe(rootAgent.id);
  });
});

function listAgentsInState(swarmId: string): Array<Record<string, unknown>> {
  return [...state.db.records.values()]
    .filter((row) => row.collection === 'swarm_agents')
    .map((row) => JSON.parse(row.data) as Record<string, unknown>)
    .filter((agent) => agent.swarmId === swarmId);
}

function listMessagesInState(swarmId: string): Array<Record<string, unknown>> {
  return [...state.db.records.values()]
    .filter((row) => row.collection === 'swarm_messages')
    .map((row) => JSON.parse(row.data) as Record<string, unknown>)
    .filter((message) => message.swarmId === swarmId);
}

describe('swarm run-state queue flush', () => {
  it('delivers a queued message to the parent once its run completes', async () => {
    seedRootSession();
    const running = new Set<string>();
    const starts: Array<{ sessionId: string; text: string }> = [];
    const engine = {
      startRun: vi.fn((sessionId: string, text: string) => {
        running.add(sessionId);
        starts.push({ sessionId, text });
        return { runId: 'run-1', sessionId, userMessageId: 'u', assistantMessageId: 'a', modelId: 'm' };
      }),
      cancelRun: vi.fn((sessionId: string) => running.delete(sessionId)),
      isRunning: vi.fn((sessionId: string) => running.has(sessionId)),
    };
    const db = makeFakeDb(state.db);
    const broadcasts: Array<Record<string, unknown>> = [];
    const registry = new CommandRegistry();
    const { createSwarmRuntime, registerCommands } = await import('../backend/src/commands/swarm');
    const deps = {
      db: db as never,
      broadcast: (payload: unknown) => broadcasts.push(payload as Record<string, unknown>),
      engine,
    };
    const runtime = createSwarmRuntime(deps);
    registerCommands(registry, { ...deps, runtime });
    const dispatch = async (type: string, params: Record<string, unknown> = {}) =>
      (await registry.dispatch(type, params, ctx)) as Record<string, unknown>;

    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];
    expect(running.has('sess-root')).toBe(true);

    const child = ((await dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmId, parent_agent_id: rootAgent.id, name: 'C1', prompt: 'sub' })).agent as Record<string, unknown>);
    starts.length = 0;

    await dispatch(SWARM_COMMANDS.send, {
      swarm_id: swarmId,
      from_agent_id: child.id,
      to_agent_id: null,
      content: 'Agent C1 finished: done',
    });
    expect(starts).toHaveLength(0);
    expect(listMessagesInState(swarmId).some((message) => message.toAgentId === rootAgent.id && message.content === 'Agent C1 finished: done')).toBe(true);

    running.delete('sess-root');
    runtime.handleRunStateChange({ sessionId: 'sess-root', runId: 'run-root', phase: 'completed' });

    expect(starts).toEqual([{ sessionId: 'sess-root', text: 'Agent C1 finished: done' }]);
    const updated = [...state.db.records.values()]
      .filter((row) => row.collection === 'swarm_agents')
      .map((row) => JSON.parse(row.data) as Record<string, unknown>)
      .find((agent) => agent.id === rootAgent.id);
    expect(updated?.status).toBe('running');
  });

  it('does not re-run a parent when a child is aborted', async () => {
    seedRootSession();
    const running = new Set<string>();
    const starts: Array<{ sessionId: string; text: string }> = [];
    const engine = {
      startRun: vi.fn((sessionId: string, text: string) => {
        running.add(sessionId);
        starts.push({ sessionId, text });
        return { runId: 'run-1', sessionId, userMessageId: 'u', assistantMessageId: 'a', modelId: 'm' };
      }),
      cancelRun: vi.fn((sessionId: string) => {
        running.delete(sessionId);
        return true;
      }),
      isRunning: vi.fn((sessionId: string) => running.has(sessionId)),
    };
    const db = makeFakeDb(state.db);
    const registry = new CommandRegistry();
    const { createSwarmRuntime, registerCommands } = await import('../backend/src/commands/swarm');
    const deps = { db: db as never, broadcast: () => undefined, engine };
    const runtime = createSwarmRuntime(deps);
    registerCommands(registry, { ...deps, runtime });
    const dispatch = async (type: string, params: Record<string, unknown> = {}) =>
      (await registry.dispatch(type, params, ctx)) as Record<string, unknown>;

    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];
    const child = ((await dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmId, parent_agent_id: rootAgent.id, name: 'C1', prompt: 'sub' })).agent as Record<string, unknown>);
    starts.length = 0;

    runtime.handleRunStateChange({ sessionId: String(child.sessionId), runId: 'run-child', phase: 'aborted' });

    expect(starts).toHaveLength(0);
    const agents = listAgentsInState(swarmId);
    expect(agents.find((agent) => agent.id === child.id)?.status).toBe('aborted');
    // the root agent may still show its own earlier status, but no new run was started for it
    expect(starts.some((start) => start.sessionId === 'sess-root')).toBe(false);
  });

  it('keeps all sessions idle after swarm_abort cancels every agent', async () => {
    seedRootSession();
    const running = new Set<string>(['sess-root']);
    const starts: Array<{ sessionId: string; text: string }> = [];
    const engine = {
      startRun: vi.fn((sessionId: string, text: string) => {
        running.add(sessionId);
        starts.push({ sessionId, text });
        return { runId: 'run-1', sessionId, userMessageId: 'u', assistantMessageId: 'a', modelId: 'm' };
      }),
      cancelRun: vi.fn((sessionId: string) => {
        const wasRunning = running.delete(sessionId);
        return wasRunning;
      }),
      isRunning: vi.fn((sessionId: string) => running.has(sessionId)),
    };
    const db = makeFakeDb(state.db);
    const registry = new CommandRegistry();
    const { createSwarmRuntime, registerCommands } = await import('../backend/src/commands/swarm');
    const deps = { db: db as never, broadcast: () => undefined, engine };
    const runtime = createSwarmRuntime(deps);
    registerCommands(registry, { ...deps, runtime });
    const dispatch = async (type: string, params: Record<string, unknown> = {}) =>
      (await registry.dispatch(type, params, ctx)) as Record<string, unknown>;

    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];
    const child = ((await dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmId, parent_agent_id: rootAgent.id, name: 'C1', prompt: 'sub' })).agent as Record<string, unknown>);
    running.add(String(child.sessionId));
    starts.length = 0;

    await dispatch(SWARM_COMMANDS.abort, { swarm_id: swarmId });
    // Mirror the engine's abort notifications for both agents.
    runtime.handleRunStateChange({ sessionId: String(child.sessionId), runId: 'run-child', phase: 'aborted' });
    runtime.handleRunStateChange({ sessionId: 'sess-root', runId: 'run-root', phase: 'aborted' });

    expect(starts).toHaveLength(0);
    expect(running.size).toBe(0);
    const agents = listAgentsInState(swarmId);
    expect(agents.every((agent) => agent.status === 'aborted')).toBe(true);
    const swarm = [...state.db.records.values()]
      .filter((row) => row.collection === 'swarms')
      .map((row) => JSON.parse(row.data) as Record<string, unknown>)
      .find((record) => record.id === swarmId);
    expect(swarm?.status).toBe('aborted');
  });
});

describe('swarm_abort and swarm_delete_agent', () => {
  it('aborts every agent session and marks the swarm aborted', async () => {
    seedRootSession();
    const { dispatch, engine, broadcasts } = createHarness();
    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];
    const child = ((await dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmId, parent_agent_id: rootAgent.id, name: 'C1', prompt: 'sub' })).agent as Record<string, unknown>);
    engine.cancelRun.mockClear();
    broadcasts.length = 0;

    const result = await dispatch(SWARM_COMMANDS.abort, { swarm_id: swarmId });
    expect(result).toEqual({ swarmId, aborted: true });
    expect(engine.cancelRun).toHaveBeenCalledWith('sess-root');
    expect(engine.cancelRun).toHaveBeenCalledWith(String(child.sessionId));
    const updated = eventsOf(broadcasts, SWARM_EVENTS.updated);
    expect(updated.length).toBeGreaterThan(0);
    const swarm = updated[updated.length - 1].swarm as Record<string, unknown>;
    expect(swarm.status).toBe('aborted');
    const agents = updated[updated.length - 1].agents as Array<Record<string, unknown>>;
    expect(agents.find((agent) => agent.id === rootAgent.id)?.status).toBe('aborted');
    expect(eventsOf(broadcasts, 'session_event').some((event) => (event.event as Record<string, unknown>).type === 'session.swarm_aborted')).toBe(true);
  });

  it('rejects abort for an unknown swarm', async () => {
    const { dispatch } = createHarness();
    await expect(dispatch(SWARM_COMMANDS.abort, { swarm_id: 'swarm-unknown' })).rejects.toMatchObject({ code: 'swarm_not_found' });
    await expect(dispatch(SWARM_COMMANDS.abort, {})).rejects.toMatchObject({ code: 'invalid_params' });
  });

  it('deletes a child agent, cancels its run and removes its session', async () => {
    seedRootSession();
    const { dispatch, engine, broadcasts } = createHarness();
    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];
    const child = ((await dispatch(SWARM_COMMANDS.spawn, { swarm_id: swarmId, parent_agent_id: rootAgent.id, name: 'C1', prompt: 'sub' })).agent as Record<string, unknown>);
    engine.cancelRun.mockClear();
    broadcasts.length = 0;

    const result = await dispatch(SWARM_COMMANDS.deleteAgent, { swarm_id: swarmId, agent_id: child.id });
    expect(result.deleted).toBe(true);
    expect(result.agentId).toBe(child.id);
    expect(result.sessionDeleted).toBe(true);
    expect(engine.cancelRun).toHaveBeenCalledWith(String(child.sessionId));
    expect(hasRecord('sessions', String(child.sessionId))).toBe(false);
    expect(hasRecord('swarm_agents', String(child.id))).toBe(false);
    expect((result.swarm as Record<string, unknown>).agentIds).not.toContain(child.id);
    expect(eventsOf(broadcasts, 'session_deleted').some((event) => event.session_id === child.sessionId)).toBe(true);
    expect(eventsOf(broadcasts, SWARM_EVENTS.updated).length).toBeGreaterThan(0);
  });

  it('keeps the root session when deleting the main agent', async () => {
    seedRootSession();
    const { dispatch } = createHarness();
    const started = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'go' });
    const swarmId = (started.swarm as Record<string, unknown>).id as string;
    const rootAgent = (started.agents as Array<Record<string, unknown>>)[0];
    const result = await dispatch(SWARM_COMMANDS.deleteAgent, { swarm_id: swarmId, agent_id: rootAgent.id });
    expect(result.deleted).toBe(true);
    expect(result.sessionDeleted).toBe(false);
    expect(hasRecord('sessions', 'sess-root')).toBe(true);
  });

  it('rejects deleting an unknown agent or one from another swarm', async () => {
    seedRootSession('sess-root');
    seedRootSession('sess-other');
    const { dispatch } = createHarness();
    const a = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-root', prompt: 'a' });
    const b = await dispatch(SWARM_COMMANDS.start, { session_id: 'sess-other', prompt: 'b' });
    const agentB = (b.agents as Array<Record<string, unknown>>)[0];
    await expect(dispatch(SWARM_COMMANDS.deleteAgent, { agent_id: 'agent-ghost' })).rejects.toMatchObject({ code: 'agent_not_found' });
    await expect(dispatch(SWARM_COMMANDS.deleteAgent, {})).rejects.toMatchObject({ code: 'invalid_params' });
    await expect(
      dispatch(SWARM_COMMANDS.deleteAgent, { swarm_id: (a.swarm as Record<string, unknown>).id, agent_id: agentB.id }),
    ).rejects.toMatchObject({ code: 'agent_not_found' });
  });
});

describe('plain-session sub-agent commands (no /swarm or swarm_start required)', () => {
  it('spawns a sub-agent for an ordinary session via swarm_spawn with session_id only', async () => {
    seedRootSession('sess-plain');
    const { dispatch, broadcasts, engine } = createHarness();
    const result = await dispatch(SWARM_COMMANDS.spawn, {
      session_id: 'sess-plain',
      name: 'Scout',
      role: 'researcher',
      prompt: 'Read the docs',
      model_id: 'model-y',
    });
    const agent = result.agent as Record<string, unknown>;
    expect(result.swarm).toBeNull();
    expect(agent.name).toBe('Scout');
    expect(agent.parentSessionId).toBe('sess-plain');
    expect(agent.swarmId).toBe('sess-plain');
    expect(agent.depth).toBe(1);
    expect(agent.status).toBe('running');
    expect(agent.parentAgentId).toBeTruthy();
    expect(String(agent.sessionId)).toMatch(/^sess_swarm_/);
    expect(hasRecord('swarm_agents', String(agent.parentAgentId))).toBe(true);
    expect(hasRecord('sessions', String(agent.sessionId))).toBe(true);
    const childSession = JSON.parse(state.db.records.get(rowKey('sessions', String(agent.sessionId)))!.data) as Record<string, unknown>;
    expect(childSession).toMatchObject({ parentSessionId: 'sess-plain', subagentName: 'Scout', subagentRole: 'researcher' });
    expect(engine.startRun).toHaveBeenCalledWith(String(agent.sessionId), 'Read the docs', expect.objectContaining({ modelId: 'model-y' }));
    expect(eventsOf(broadcasts, 'session_created').some((event) => event.session_id === agent.sessionId)).toBe(true);
    expect(eventsOf(broadcasts, SWARM_EVENTS.updated).some((event) => event.swarmId === 'sess-plain')).toBe(true);
  });

  it('routes main and sibling messages by session_id without a SwarmRecord', async () => {
    seedRootSession('sess-plain');
    const { dispatch, engine } = createHarness();
    const one = ((await dispatch(SWARM_COMMANDS.spawn, { session_id: 'sess-plain', name: 'One', prompt: 'A' })).agent as Record<string, unknown>);
    const two = ((await dispatch(SWARM_COMMANDS.spawn, { session_id: 'sess-plain', name: 'Two', prompt: 'B' })).agent as Record<string, unknown>);
    engine.startRun.mockClear();

    const sibling = await dispatch(SWARM_COMMANDS.send, {
      session_id: 'sess-plain',
      from_agent_id: one.id,
      to_agent_id: two.id,
      content: 'Please check the parser',
    });
    expect(sibling.message as Record<string, unknown>).toMatchObject({ fromAgentId: one.id, toAgentId: two.id, kind: 'user' });
    expect(engine.startRun).toHaveBeenCalledWith(String(two.sessionId), 'Please check the parser', expect.any(Object));

    await dispatch(SWARM_COMMANDS.send, {
      session_id: 'sess-plain',
      from_agent_id: two.id,
      to_agent_id: 'main',
      content: 'Ready for review',
    });
    expect(engine.startRun).toHaveBeenCalledWith('sess-plain', 'Ready for review', expect.any(Object));

    await dispatch(SWARM_COMMANDS.send, {
      session_id: 'sess-plain',
      from_agent_id: one.id,
      to_agent_id: 'all',
      content: 'Everyone report',
    });
    expect(engine.startRun).toHaveBeenCalledWith(String(one.sessionId), 'Everyone report', expect.any(Object));
    expect(engine.startRun).toHaveBeenCalledWith(String(two.sessionId), 'Everyone report', expect.any(Object));
  });

  it('runs spawn_subagent from a plain session context with the derived swarm scope', async () => {
    seedRootSession('sess-plain');
    const { dispatch, engine } = createHarness();
    await dispatch(SWARM_COMMANDS.spawn, { session_id: 'sess-plain', name: 'Existing', prompt: 'x' });
    engine.startRun.mockClear();

    const { executeSwarmTool } = await import('../backend/src/engine/swarmTools');
    const spawned = await executeSwarmTool(
      'spawn_subagent',
      { name: 'Helper', prompt: 'Do the thing' },
      { sessionId: 'sess-plain' },
    );
    expect(spawned.ok).toBe(true);
    expect(spawned.content).toMatch(/^Spawned agent Helper \(agent_/);
    const metadata = spawned.metadata as Record<string, unknown>;
    const agents = listAgentsInState('sess-plain');
    const helper = agents.find((agent) => agent.name === 'Helper')!;
    expect(helper.id).toBe(metadata.agentId);
    expect(helper.parentSessionId).toBe('sess-plain');
    expect(engine.startRun).toHaveBeenCalledWith(String(helper.sessionId), 'Do the thing', expect.any(Object));

    const sent = await executeSwarmTool('send_agent_message', { agent_id: 'main', message: 'Need a decision' }, { sessionId: String(helper.sessionId) });
    expect(sent.ok).toBe(true);
    expect(engine.startRun).toHaveBeenCalledWith('sess-plain', 'Need a decision', expect.any(Object));
  });
});
