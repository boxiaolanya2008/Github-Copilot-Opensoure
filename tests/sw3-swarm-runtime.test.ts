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

const state = vi.hoisted(() => ({
  db: {
    records: new Map<string, FakeRow>(),
    kv: new Map<string, string>(),
  } as FakeDbState,
}));

const rowKey = (collection: string, id: string) => `${collection}\u0000${id}`;
let clock = 0;

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by swarm runtime tests');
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
  countRecords: (db: FakeDbState, collection: string) =>
    [...db.records.values()].filter((row) => row.collection === collection).length,
  listCollections: (db: FakeDbState) => [...new Set([...db.records.values()].map((row) => row.collection))].sort(),
}));

const store = await import('../backend/src/swarm/store');
const { createSwarmRuntime } = await import('../backend/src/commands/swarm');
const { createSwarmToolExecutor } = await import('../backend/src/engine/swarmTools');
const sessionsCommands = await import('../backend/src/commands/sessions');
const { CommandRegistry } = await import('../backend/src/registry');

const SWARM_UPDATED = 'swarm_updated';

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
    }),
  } as never;
}

function makeEngine() {
  const running = new Set<string>();
  const starts: Array<{ sessionId: string; text: string }> = [];
  return {
    running,
    starts,
    engine: {
      startRun: vi.fn((sessionId: string, text: string) => {
        running.add(sessionId);
        starts.push({ sessionId, text });
        return { runId: `run_${starts.length}`, sessionId, userMessageId: 'u', assistantMessageId: 'a', modelId: 'm' };
      }),
      cancelRun: vi.fn((sessionId: string) => running.delete(sessionId)),
      isRunning: vi.fn((sessionId: string) => running.has(sessionId)),
    },
  };
}

function createHarness() {
  const db = makeFakeDb();
  const broadcasts: Array<Record<string, unknown>> = [];
  const fake = makeEngine();
  const runtime = createSwarmRuntime({
    db,
    broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>),
    engine: fake.engine,
  });
  return { db, broadcasts, runtime, ...fake };
}

function seedRootSession(id = 'sess-root'): void {
  state.db.records.set(rowKey('sessions', id), {
    collection: 'sessions',
    id,
    data: JSON.stringify({
      id,
      title: 'Root',
      cwd: '/repo',
      status: 'idle',
      isRunning: false,
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
    }),
    updated_at: '2027-01-01T00:00:00.000Z',
  });
}

function updatedPayloads(broadcasts: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return broadcasts.filter((payload) => payload.type === SWARM_UPDATED);
}

function latestUpdated(broadcasts: Array<Record<string, unknown>>): Record<string, unknown> | undefined {
  const all = updatedPayloads(broadcasts);
  return all[all.length - 1];
}

function agentsOf(payload: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  return Array.isArray(payload?.agents) ? (payload.agents as Array<Record<string, unknown>>) : [];
}

beforeEach(() => {
  state.db.records.clear();
  state.db.kv.clear();
  clock = 0;
});

describe('sw3 swarm runtime', () => {
  it('spawns a sub-agent from the root session id even when tool context has no swarm scope', async () => {
    seedRootSession();
    const { runtime, starts } = createHarness();
    const started = runtime.manager.startSwarm('sess-root', 'Lead the work', { name: 'Main' });
    const root = started.agents.find((agent) => agent.parentAgentId === null)!;

    const executor = createSwarmToolExecutor(runtime.manager);
    const spawned = await executor.execute(
      'spawn_subagent',
      { name: 'Researcher', role: 'researcher', prompt: 'Read the docs' },
      { sessionId: 'sess-root' },
    );
    expect(spawned.ok).toBe(true);
    expect(spawned.content).toMatch(/^Spawned agent Researcher \(/);

    const agents = store.listAgents(state.db as never, started.swarm.id);
    expect(agents).toHaveLength(2);
    const child = agents.find((agent) => agent.name === 'Researcher');
    expect(child?.parentAgentId).toBe(root.id);
    expect(child?.status).toBe('running');
    expect(starts.some((entry) => entry.sessionId === child?.sessionId && entry.text === 'Read the docs')).toBe(true);
  });

  it('finds the root agent by swarms.rootSessionId when no agent row matches the session id', async () => {
    const { runtime } = createHarness();
    const swarm = store.createSwarm(state.db as never, { rootSessionId: 'sess-root-alias', prompt: 'go', status: 'running' });
    const root = store.upsertAgent(state.db as never, {
      swarmId: swarm.id,
      parentAgentId: null,
      sessionId: 'sess-different',
      name: 'Main',
      role: 'coordinator',
      status: 'running',
      depth: 0,
    });

    expect(runtime.manager.findScopeBySession('sess-root-alias')).toEqual({ swarmId: swarm.id, agentId: root.id });
    expect(runtime.manager.findScopeBySession('sess-different')).toEqual({ swarmId: swarm.id, agentId: root.id });
    expect(runtime.manager.findScopeBySession('sess-unknown')).toBeUndefined();

    const executor = createSwarmToolExecutor(runtime.manager);
    const spawned = await executor.execute(
      'spawn_subagent',
      { name: 'Worker', prompt: 'Work' },
      { sessionId: 'sess-root-alias' },
    );
    expect(spawned.ok).toBe(true);
    const child = store.listAgents(state.db as never, swarm.id).find((agent) => agent.name === 'Worker');
    expect(child?.parentAgentId).toBe(root.id);
  });

  it('resolves the newest agent row when an old swarm left a root agent on the same session', async () => {
    seedRootSession();
    const { runtime } = createHarness();
    const previous = runtime.manager.startSwarm('sess-root', 'Older swarm', { name: 'OldMain' });
    const second = runtime.manager.startSwarm('sess-root', 'Newer swarm', { name: 'NewMain' });
    const newRoot = second.agents.find((agent) => agent.parentAgentId === null)!;
    expect(store.findAgentBySession(state.db as never, 'sess-root')?.id).toBe(newRoot.id);
    expect(store.listAgents(state.db as never, second.swarm.id)).toHaveLength(1);

    const executor = createSwarmToolExecutor(runtime.manager);
    const spawned = await executor.execute(
      'spawn_subagent',
      { name: 'Worker', prompt: 'Work' },
      { sessionId: 'sess-root' },
    );
    expect(spawned.ok).toBe(true);
    const newAgents = store.listAgents(state.db as never, second.swarm.id);
    const oldAgents = store.listAgents(state.db as never, previous.swarm.id);
    expect(newAgents.some((agent) => agent.name === 'Worker' && agent.parentAgentId === newRoot.id)).toBe(true);
    expect(oldAgents).toHaveLength(1);
  });

  it('delivers send_agent_message from a sub-agent session to the main agent and a sibling', async () => {
    seedRootSession();
    const { runtime, starts, engine } = createHarness();
    const started = runtime.manager.startSwarm('sess-root', 'Lead', { name: 'Main' });
    const root = started.agents.find((agent) => agent.parentAgentId === null)!;
    const first = runtime.manager.spawnAgent(started.swarm.id, { parentAgentId: root.id, name: 'One', prompt: 'A' });
    const second = runtime.manager.spawnAgent(started.swarm.id, { parentAgentId: root.id, name: 'Two', prompt: 'B' });
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    starts.length = 0;

    const executor = createSwarmToolExecutor(runtime.manager);
    const toSibling = await executor.execute(
      'send_agent_message',
      { agent_id: second.id, message: 'Check the parser' },
      { sessionId: first.sessionId },
    );
    expect(toSibling.ok).toBe(true);
    expect(starts.at(-1)).toMatchObject({ sessionId: second.sessionId, text: 'Check the parser' });

    const toMain = await executor.execute(
      'send_agent_message',
      { agent_id: 'main', message: 'Ready for review' },
      { sessionId: second.sessionId },
    );
    expect(toMain.ok).toBe(true);
    expect(starts.at(-1)).toMatchObject({ sessionId: 'sess-root', text: 'Ready for review' });

    const messages = runtime.manager.listMessages(started.swarm.id);
    expect(messages.some((entry) => entry.fromAgentId === first.id && entry.toAgentId === second.id && entry.content === 'Check the parser')).toBe(true);
    expect(messages.some((entry) => entry.fromAgentId === second.id && entry.toAgentId === root.id && entry.content === 'Ready for review')).toBe(true);
  });

  it('broadcasts full swarm_updated payloads with running and done states as the root agent progresses', () => {
    seedRootSession();
    const { runtime, broadcasts, engine } = createHarness();
    const started = runtime.manager.startSwarm('sess-root', 'Lead', { name: 'Main' });
    const root = started.agents.find((agent) => agent.parentAgentId === null)!;
    const swarmId = started.swarm.id;

    const initial = latestUpdated(broadcasts);
    expect(initial?.swarmId).toBe(swarmId);
    expect(initial?.swarm_id).toBe(swarmId);
    expect((initial?.swarm as Record<string, unknown>)?.id).toBe(swarmId);
    expect(agentsOf(initial).find((agent) => agent.id === root.id)?.status).toBe('running');

    runtime.handleRunStateChange({ sessionId: 'sess-root', phase: 'completed' });
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    const done = latestUpdated(broadcasts);
    expect(done?.swarmId).toBe(swarmId);
    expect(agentsOf(done).find((agent) => agent.id === root.id)?.status).toBe('done');
    expect((done?.swarm as Record<string, unknown>)?.status).toBe('done');

    broadcasts.length = 0;
    const child = runtime.manager.spawnAgent(swarmId, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    const spawnedPayload = latestUpdated(broadcasts);
    expect(agentsOf(spawnedPayload).map((agent) => agent.id)).toEqual([root.id, child.id]);
    expect(agentsOf(spawnedPayload).find((agent) => agent.id === child.id)?.status).toBe('running');

    broadcasts.length = 0;
    runtime.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' });
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    const childDone = latestUpdated(broadcasts);
    expect(agentsOf(childDone).find((agent) => agent.id === child.id)?.status).toBe('done');
    expect(agentsOf(childDone)).toHaveLength(2);

    broadcasts.length = 0;
    runtime.handleRunStateChange({ sessionId: child.sessionId, phase: 'start' });
    expect(agentsOf(latestUpdated(broadcasts)).find((agent) => agent.id === child.id)?.status).toBe('running');

    broadcasts.length = 0;
    runtime.handleRunStateChange({ sessionId: child.sessionId, phase: 'failed', error: 'boom' });
    const failed = latestUpdated(broadcasts);
    expect(agentsOf(failed).find((agent) => agent.id === child.id)?.status).toBe('error');
    expect(agentsOf(failed)).toHaveLength(2);
  });

  it('reuses the sessions.ts runtime when it already exists for the same db', () => {
    const db = makeFakeDb();
    const registry = new CommandRegistry();
    sessionsCommands.registerCommands(registry, { db, broadcast: () => undefined });
    const sessionRuntime = sessionsCommands.getSessionSwarmRuntime(db);
    expect(sessionRuntime).toBeDefined();

    const runtime = createSwarmRuntime({ db, broadcast: () => undefined });
    expect(runtime.engine).toBe(sessionRuntime?.engine);
    expect(runtime.manager).toBe(sessionRuntime?.manager);
    expect(sessionsCommands.getSessionEngine(db)).toBe(runtime.engine);
    expect(sessionsCommands.getSessionSwarmManager(db)).toBe(runtime.manager);

    const second = createSwarmRuntime({ db, broadcast: () => undefined });
    expect(second.engine).toBe(runtime.engine);
    expect(second.manager).toBe(runtime.manager);
  });
});

describe('sw3 plain-session runtime', () => {
  it('spawns and messages sub-agents through the runtime without any SwarmRecord', async () => {
    seedRootSession('sess-plain');
    const { runtime, starts, engine } = createHarness();
    const executor = createSwarmToolExecutor(runtime.manager);
    const spawned = await executor.execute(
      'spawn_subagent',
      { name: 'Researcher', role: 'researcher', prompt: 'Read the docs' },
      { sessionId: 'sess-plain' },
    );
    expect(spawned.ok).toBe(true);
    const metadata = spawned.metadata as Record<string, string>;
    const agents = store.listAgents(state.db as never, 'sess-plain');
    const root = agents.find((agent) => agent.parentAgentId === null)!;
    expect(root.name).toBe('Main');
    expect(root.sessionId).toBe('sess-plain');
    const child = agents.find((agent) => agent.id === metadata.agentId)!;
    expect(child.parentAgentId).toBe(root.id);
    expect(child.parentSessionId).toBe('sess-plain');
    expect(store.listSwarms(state.db as never)).toEqual([]);
    expect(starts.some((entry) => entry.sessionId === child.sessionId && entry.text === 'Read the docs')).toBe(true);

    const second = await executor.execute('spawn_subagent', { name: 'Analyst', prompt: 'Check numbers' }, { sessionId: 'sess-plain' });
    expect(second.ok).toBe(true);
    const analyst = store.listAgents(state.db as never, 'sess-plain').find((agent) => agent.name === 'Analyst')!;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    starts.length = 0;

    const toSibling = await executor.execute('send_agent_message', { agent_id: 'Analyst', message: 'Cross-check this' }, { sessionId: child.sessionId });
    expect(toSibling.ok).toBe(true);
    expect(starts.at(-1)).toMatchObject({ sessionId: analyst.sessionId, text: 'Cross-check this' });

    const toMain = await executor.execute('send_agent_message', { agent_id: 'main', message: 'Ready for review' }, { sessionId: analyst.sessionId });
    expect(toMain.ok).toBe(true);
    expect(starts.at(-1)).toMatchObject({ sessionId: 'sess-plain', text: 'Ready for review' });

    const all = await executor.execute('send_agent_message', { agent_id: 'all', message: 'Sync up' }, { sessionId: child.sessionId });
    expect(all.ok).toBe(true);
    expect(starts.slice(-2).map((entry) => entry.sessionId)).toEqual([child.sessionId, analyst.sessionId]);
  });

  it('emits swarm_updated for the parent session without a SwarmRecord', () => {
    seedRootSession('sess-plain');
    const { runtime, broadcasts, engine } = createHarness();
    const child = runtime.manager.spawnAgent('sess-plain', { name: 'Worker', prompt: 'Work' });
    const payload = latestUpdated(broadcasts);
    expect(payload?.swarmId).toBe('sess-plain');
    expect(payload?.swarm).toBeUndefined();
    expect(agentsOf(payload).map((agent) => agent.name)).toEqual(['Main', 'Worker']);

    broadcasts.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    runtime.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' });
    const done = latestUpdated(broadcasts);
    expect(agentsOf(done).find((agent) => agent.id === child.id)?.status).toBe('done');
  });
});
