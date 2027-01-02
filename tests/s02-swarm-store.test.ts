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

vi.mock('../backend/src/db', () => {
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by swarm tests');
    },
    readKv: (db: FakeDbState, kvKey: string, fallback: unknown) => {
      const value = db.kv.get(kvKey);
      return value === undefined ? fallback : (JSON.parse(value) as unknown);
    },
    writeKv: (db: FakeDbState, kvKey: string, value: unknown) => {
      db.kv.set(kvKey, JSON.stringify(value));
    },
    deleteKv: (db: FakeDbState, kvKey: string) => db.kv.delete(kvKey),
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
  };
});

const store = await import('../backend/src/swarm/store');
const { SwarmManager, buildSwarmGraph, SWARM_EVENTS } = await import('../backend/src/swarm/index');
type SwarmEngine = import('../backend/src/swarm/manager').SwarmEngine;

function makeEngine(overrides: Partial<SwarmEngine> = {}) {
  const runs: Array<{ sessionId: string; text: string; options: Record<string, unknown> | undefined }> = [];
  const cancelled: string[] = [];
  const running = new Set<string>();
  const engine: SwarmEngine = {
    startRun: vi.fn((sessionId: string, text: string, options?: Record<string, unknown>) => {
      runs.push({ sessionId, text, options });
      running.add(sessionId);
      return { runId: `run_${runs.length}` };
    }),
    cancelRun: vi.fn((sessionId: string) => {
      cancelled.push(sessionId);
      const wasRunning = running.has(sessionId);
      running.delete(sessionId);
      return wasRunning;
    }),
    isRunning: vi.fn((sessionId: string) => running.has(sessionId)),
    ...overrides,
  };
  return { engine, runs, cancelled, running };
}

function createHarness(engineOverrides: Partial<SwarmEngine> = {}) {
  const db = state.db as never;
  const broadcasts: Array<Record<string, unknown>> = [];
  const fake = makeEngine(engineOverrides);
  const manager = new SwarmManager({
    db,
    broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>),
    engine: fake.engine,
  });
  return { db, broadcasts, manager, ...fake };
}

beforeEach(() => {
  state.db.records.clear();
  state.db.kv.clear();
  clock = 0;
});

describe('swarm store CRUD', () => {
  it('creates, reads, updates and lists swarms newest first', () => {
    const db = state.db as never;
    const first = store.createSwarm(db, { rootSessionId: 'sess-1', prompt: 'Refactor the API layer', title: 'API refactor' });
    expect(first.id).toMatch(/^swarm_/);
    expect(first.rootSessionId).toBe('sess-1');
    expect(first.title).toBe('API refactor');
    expect(first.agentIds).toEqual([]);
    expect(store.getSwarm(db, first.id)).toEqual(first);

    const second = store.createSwarm(db, { rootSessionId: 'sess-2', prompt: 'Second task' });
    expect(second.title).toBe('Second task');
    expect(store.listSwarms(db).map((swarm) => swarm.id)).toEqual([second.id, first.id].sort((a, b) => {
      const byCreated = store.getSwarm(db, b)!.createdAt.localeCompare(store.getSwarm(db, a)!.createdAt);
      return byCreated !== 0 ? byCreated : a.localeCompare(b);
    }));

    const updated = store.updateSwarm(db, first.id, { status: 'running', title: 'Renamed' });
    expect(updated?.status).toBe('running');
    expect(updated?.title).toBe('Renamed');
    expect(updated?.createdAt).toBe(first.createdAt);
    expect(store.updateSwarm(db, 'missing', { status: 'done' })).toBeUndefined();
  });

  it('upserts agents, tracks swarm membership and orders by depth', () => {
    const db = state.db as never;
    const swarm = store.createSwarm(db, { rootSessionId: 'sess-1', prompt: 'Task' });
    const root = store.upsertAgent(db, {
      swarmId: swarm.id,
      parentAgentId: null,
      sessionId: 'sess-1',
      name: 'Main',
      role: 'coordinator',
      prompt: 'Task',
    });
    expect(root.status).toBe('idle');
    expect(root.depth).toBe(0);
    const child = store.upsertAgent(db, {
      swarmId: swarm.id,
      parentAgentId: root.id,
      sessionId: 'sess-child',
      name: 'Researcher',
      prompt: 'Research',
      depth: 1,
    });
    const grandchild = store.upsertAgent(db, {
      swarmId: swarm.id,
      parentAgentId: child.id,
      sessionId: 'sess-grand',
      name: 'Writer',
      depth: 2,
    });
    expect(store.getSwarm(db, swarm.id)?.agentIds).toEqual([root.id, child.id, grandchild.id]);
    expect(store.listAgents(db, swarm.id).map((agent) => agent.id)).toEqual([root.id, child.id, grandchild.id]);
    expect(store.findAgentBySession(db, 'sess-child')?.id).toBe(child.id);

    const promoted = store.upsertAgent(db, { id: child.id, swarmId: swarm.id, sessionId: 'sess-child', name: 'Researcher', status: 'done', lastMessage: 'Finished' });
    expect(promoted.status).toBe('done');
    expect(promoted.lastMessage).toBe('Finished');
    expect(promoted.createdAt).toBe(child.createdAt);
    expect(store.getAgent(db, child.id)?.status).toBe('done');

    expect(store.deleteAgent(db, child.id)).toBe(true);
    expect(store.getAgent(db, child.id)).toBeUndefined();
    expect(store.getSwarm(db, swarm.id)?.agentIds).toEqual([root.id, grandchild.id]);
    expect(store.deleteAgent(db, child.id)).toBe(false);
  });

  it('appends messages and filters by swarm, agent and broadcasts', () => {
    const db = state.db as never;
    const swarm = store.createSwarm(db, { rootSessionId: 'sess-1', prompt: 'Task' });
    const first = store.appendMessage(db, { swarmId: swarm.id, fromAgentId: null, toAgentId: 'a1', kind: 'user', content: 'Go' });
    const second = store.appendMessage(db, { swarmId: swarm.id, fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'Done' });
    const broadcast = store.appendMessage(db, { swarmId: swarm.id, fromAgentId: 'a2', toAgentId: 'all', kind: 'broadcast', content: 'All hands' });
    const other = store.appendMessage(db, { swarmId: 'swarm_other', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'Elsewhere' });

    expect(first.id).toMatch(/^smsg_/);
    expect(store.listMessages(db, swarm.id).map((message) => message.id)).toEqual([first.id, second.id, broadcast.id]);
    expect(store.listMessages(db, swarm.id, 'a1').map((message) => message.id)).toEqual([first.id, second.id, broadcast.id]);
    expect(store.listMessages(db, swarm.id, 'a2').map((message) => message.id)).toEqual([broadcast.id]);
    expect(store.getAgentMessages(db, 'a1').map((message) => message.id)).toEqual([first.id, second.id, other.id]);
  });
});

describe('SwarmManager lifecycle', () => {
  it('startSwarm creates the swarm with a root agent and starts the engine run on the root session', () => {
    const { manager, runs, broadcasts } = createHarness();
    const { swarm, agent, agents } = manager.startSwarm('sess-root', 'Build the feature', { title: 'Feature', modelId: 'prov::m1' });

    expect(swarm.rootSessionId).toBe('sess-root');
    expect(swarm.status).toBe('running');
    expect(agent.parentAgentId).toBeNull();
    expect(agent.sessionId).toBe('sess-root');
    expect(agent.status).toBe('running');
    expect(agent.depth).toBe(0);
    expect(agent.modelId).toBe('prov::m1');
    expect(agents.map((entry) => entry.id)).toEqual([agent.id]);
    expect(runs).toEqual([{ sessionId: 'sess-root', text: 'Build the feature', options: { modelId: 'prov::m1' } }]);
    expect(store.listMessages(state.db as never, swarm.id)).toEqual([
      expect.objectContaining({ kind: 'user', fromAgentId: null, toAgentId: agent.id, content: 'Build the feature' }),
    ]);
    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.updated && payload.swarmId === swarm.id)).toBe(true);
    expect(() => manager.startSwarm('  ', 'prompt')).toThrow(/sessionId is required/);
  });

  it('spawnAgent creates a child session record and runs the engine on it', () => {
    const { manager, runs, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead the team', { workspaceId: 'ws-1' });
    runs.length = 0;

    const child = manager.spawnAgent(swarm.id, {
      parentAgentId: root.id,
      name: 'Researcher',
      role: 'research',
      prompt: 'Investigate the codebase',
      modelId: 'prov::fast',
    });

    expect(child.parentAgentId).toBe(root.id);
    expect(child.depth).toBe(1);
    expect(child.sessionId).not.toBe('sess-root');
    expect(child.sessionId).toMatch(/^sess_swarm_/);
    expect(child.status).toBe('running');
    expect(child.modelId).toBe('prov::fast');

    const session = state.db.records.get(rowKey('sessions', child.sessionId));
    expect(session).toBeDefined();
    const storedSession = JSON.parse(session!.data) as Record<string, unknown>;
    expect(storedSession).toMatchObject({
      id: child.sessionId,
      parentSessionId: 'sess-root',
      swarmId: swarm.id,
      swarmAgentId: child.id,
      workspaceId: 'ws-1',
      modelId: 'prov::fast',
      status: 'idle',
    });

    expect(runs).toEqual([
      { sessionId: child.sessionId, text: 'Investigate the codebase', options: { modelId: 'prov::fast', workspaceId: 'ws-1' } },
    ]);
    expect(store.listMessages(state.db as never, swarm.id).some((message) => message.toAgentId === child.id && message.kind === 'user')).toBe(true);
    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.updated)).toBe(true);
    expect(() => manager.spawnAgent('swarm_missing', { name: 'X', prompt: 'y' })).toThrow(/Swarm not found/);
    expect(() => manager.spawnAgent(swarm.id, { parentAgentId: 'agent_missing', name: 'X', prompt: 'y' })).toThrow(/Parent agent not found/);
  });

  it('builds a graph with nodes and parent-child edges including nested agents', () => {
    const { manager, runs } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Researcher', role: 'research', prompt: 'Research' });
    const grandchild = manager.spawnAgent(swarm.id, { parentAgentId: child.id, name: 'Writer', prompt: 'Write' });
    runs.length = 0;

    const graph = manager.graph(swarm.id);
    expect(graph.nodes.map((node) => [node.id, node.depth, node.parentAgentId])).toEqual([
      [root.id, 0, null],
      [child.id, 1, root.id],
      [grandchild.id, 2, child.id],
    ]);
    expect(graph.edges).toEqual([
      { from: root.id, to: child.id },
      { from: child.id, to: grandchild.id },
    ]);
    const swarmRecord = store.getSwarm(state.db as never, swarm.id)!;
    expect(buildSwarmGraph(swarmRecord, manager.listAgents(swarm.id))).toEqual(graph);
    expect(manager.status(swarm.id)).toMatchObject({ swarmId: swarm.id, agentCount: 3, runningCount: 3, status: 'running' });
    expect(() => manager.graph('swarm_missing')).toThrow(/Swarm not found/);
  });
});

describe('SwarmManager message routing', () => {
  it('sends a message to an idle agent by starting a new engine run', () => {
    const { manager, runs, engine, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Start' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);

    const message = manager.sendMessage(swarm.id, root.id, child.id, 'Please report status');

    expect(message).toMatchObject({ fromAgentId: root.id, toAgentId: child.id, kind: 'user', content: 'Please report status', sessionId: child.sessionId });
    expect(runs).toEqual([{ sessionId: child.sessionId, text: 'Please report status', options: {} }]);
    expect(manager.getAgent(child.id)?.status).toBe('running');
    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.message)).toBe(true);
  });

  it('queues messages for a running agent and delivers them once the agent goes idle', () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Start' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);

    manager.sendMessage(swarm.id, root.id, child.id, 'First queued');
    manager.sendMessage(swarm.id, root.id, child.id, 'Second queued');
    expect(runs).toEqual([]);

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    expect(manager.handleSessionEvent(child.sessionId, { type: 'session_event', session_id: child.sessionId, event: { type: 'status', data: { phase: 'idle' } } })).toBe(true);
    expect(runs).toEqual([{ sessionId: child.sessionId, text: 'First queued', options: {} }]);
    expect(manager.getAgent(child.id)?.status).toBe('running');

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    manager.handleSessionEvent(child.sessionId, { type: 'session_event', session_id: child.sessionId, event: { type: 'status', data: { phase: 'idle' } } });
    expect(runs.map((run) => run.text)).toEqual(['First queued', 'Second queued']);
  });

  it('accepts the S04 tool-executor object argument shapes for spawnAgent, sendMessage and cancelAgent', () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    runs.length = 0;

    const child = manager.spawnAgent({
      swarmId: swarm.id,
      parentAgentId: root.id,
      name: 'ToolSpawned',
      prompt: 'Work from tool',
      modelId: 'prov::m2',
    });
    expect(child.swarmId).toBe(swarm.id);
    expect(child.parentAgentId).toBe(root.id);
    expect(runs.at(-1)).toMatchObject({ sessionId: child.sessionId, text: 'Work from tool', options: { modelId: 'prov::m2' } });

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    const message = manager.sendMessage({
      swarmId: swarm.id,
      fromAgentId: root.id,
      agentId: child.id,
      message: 'Follow up from tool',
    });
    expect(message).toMatchObject({ swarmId: swarm.id, fromAgentId: root.id, toAgentId: child.id, kind: 'user', content: 'Follow up from tool' });
    expect(runs.at(-1)).toMatchObject({ sessionId: child.sessionId, text: 'Follow up from tool' });

    expect(manager.cancelAgent(child.id)).toBe(true);
    expect(manager.getAgent(child.id)?.status).toBe('aborted');
    expect(manager.abortAgent(swarm.id, root.id)).toBe(true);
    expect(manager.getAgent(root.id)?.status).toBe('aborted');
  });

  it('flushes queued messages when the target session stops running even without handleSessionEvent', async () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Start' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);

    manager.sendMessage(swarm.id, root.id, child.id, 'Queued while running');
    expect(runs).toEqual([]);

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    await vi.waitFor(() => {
      expect(runs).toEqual([{ sessionId: child.sessionId, text: 'Queued while running', options: {} }]);
    });
    expect(manager.getAgent(child.id)?.status).toBe('running');
  });

  it('flushes queues via handleRunStateChange and flushSessionQueue', () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Start' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);
    manager.sendMessage(swarm.id, root.id, child.id, 'Delivered on completion');

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    expect(manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' })).toBe(true);
    expect(manager.getAgent(child.id)?.status).toBe('running');
    expect(runs).toEqual([{ sessionId: child.sessionId, text: 'Delivered on completion', options: {} }]);

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);
    manager.sendMessage(swarm.id, root.id, child.id, 'Second');
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    expect(manager.flushSessionQueue(child.sessionId)).toBe(true);
    expect(runs.at(-1)?.text).toBe('Second');
    expect(manager.handleRunStateChange({ sessionId: 'sess-unrelated', phase: 'completed' })).toBe(false);

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);
    manager.sendMessage(swarm.id, root.id, child.id, 'Third');
    expect(manager.pendingQueuedCount(child.id)).toBe(1);
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    expect(manager.onAgentIdle(child.id)).toBe(true);
    expect(runs.at(-1)?.text).toBe('Third');
    expect(manager.flushQueueFor(child.id)).toBe(false);
  });

  it('syncSwarmStatus promotes the stored swarm status from agent states and emits updated', () => {
    const { manager, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    expect(manager.getSwarm(swarm.id)?.status).toBe('running');

    manager.setAgentStatus(root.id, 'done');
    manager.setAgentStatus(child.id, 'done');
    expect(manager.getSwarm(swarm.id)?.status).toBe('running');
    broadcasts.length = 0;
    expect(manager.syncSwarmStatus(swarm.id)).toBe('done');
    expect(manager.getSwarm(swarm.id)?.status).toBe('done');
    const promotedBroadcast = broadcasts.find((payload) => payload.type === SWARM_EVENTS.updated && payload.swarmId === swarm.id);
    expect((promotedBroadcast?.swarm as Record<string, unknown>)?.status).toBe('done');
    expect((promotedBroadcast?.agents as unknown[])?.length).toBe(2);

    manager.setAgentStatus(child.id, 'error');
    expect(manager.syncSwarmStatus(swarm.id)).toBe('error');
    expect(manager.syncSwarmStatus('swarm_missing')).toBeUndefined();
    expect(manager.syncSwarmStatus('')).toBeUndefined();

    manager.setAgentStatus(child.id, 'running');
    expect(manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' })).toBe(true);
    expect(manager.getSwarm(swarm.id)?.status).toBe('done');
    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.updated)).toBe(true);
  });

  it('never restarts a parent session with an abort report after aborting the swarm', () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);

    const message = manager.sendMessage(swarm.id, child.id, root.id, 'Agent Worker finished: aborted', { kind: 'system' });
    expect(message.content).toBe('Agent Worker finished: aborted');
    expect(runs).toEqual([]);
    expect(manager.getAgent(root.id)?.status).toBe('running');

    manager.abortSwarm(swarm.id);
    expect(manager.getAgent(root.id)?.status).toBe('aborted');
    runs.length = 0;
    manager.sendMessage(swarm.id, child.id, root.id, 'Agent Worker finished: aborted', { kind: 'system' });
    expect(runs).toEqual([]);
    expect(manager.getAgent(root.id)?.status).toBe('aborted');
  });

  it('routes null targets to the root agent and "all" to every child agent, rejecting unknown targets', () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const first = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'One', prompt: 'A' });
    const second = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Two', prompt: 'B' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);

    const rootMessage = manager.sendMessage(swarm.id, first.id, null, 'Root update');
    expect(rootMessage.toAgentId).toBe(root.id);
    expect(runs.at(-1)?.sessionId).toBe('sess-root');

    const broadcast = manager.sendMessage(swarm.id, root.id, 'all', 'Everyone sync');
    expect(broadcast.toAgentId).toBe(first.id);
    expect(runs.slice(-2).map((run) => run.sessionId)).toEqual([first.sessionId, second.sessionId]);
    const messages = manager.listMessages(swarm.id).filter((message) => message.content === 'Everyone sync');
    expect(messages.map((message) => message.toAgentId)).toEqual([first.id, second.id]);

    expect(() => manager.sendMessage(swarm.id, root.id, 'agent_missing', 'x')).toThrow(/Agent not found/);
    expect(() => manager.sendMessage(swarm.id, root.id, first.id, '   ')).toThrow(/content is required/);
    expect(() => manager.sendMessage('swarm_missing', null, null, 'x')).toThrow(/Swarm not found/);
  });
});

describe('SwarmManager session event synchronization', () => {
  it('records assistant output and marks the agent done when the session goes idle', () => {
    const { manager, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Do work' });
    broadcasts.length = 0;

    expect(manager.handleSessionEvent('sess-unrelated', { type: 'session_event', session_id: 'sess-unrelated', event: { type: 'message_completed', data: { content: 'ignored' } } })).toBe(false);

    expect(
      manager.handleSessionEvent(child.sessionId, {
        type: 'session_event',
        session_id: child.sessionId,
        event: { type: 'message_completed', data: { content: 'Report from worker' } },
      }),
    ).toBe(true);
    const assistantMessages = manager.listMessages(swarm.id).filter((message) => message.kind === 'assistant');
    expect(assistantMessages).toEqual([
      expect.objectContaining({ fromAgentId: child.id, toAgentId: root.id, content: 'Report from worker', sessionId: child.sessionId }),
    ]);

    manager.handleSessionEvent(child.sessionId, {
      type: 'session_event',
      session_id: child.sessionId,
      event: { type: 'message_completed', data: { content: 'Report from worker' } },
    });
    expect(manager.listMessages(swarm.id).filter((message) => message.kind === 'assistant')).toHaveLength(1);

    manager.handleSessionEvent(child.sessionId, {
      type: 'session_event',
      session_id: child.sessionId,
      event: { type: 'status', data: { phase: 'idle' } },
    });
    expect(manager.getAgent(child.id)?.status).toBe('done');
    expect(manager.getAgent(child.id)?.lastMessage).toBe('Report from worker');

    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.agentEvent && payload.agentId === child.id)).toBe(true);
    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.updated && payload.swarmId === swarm.id)).toBe(true);
  });

  it('records tool events and error states and updates swarm status', () => {
    const { manager } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    manager.handleSessionEvent('sess-root', {
      type: 'session_event',
      session_id: 'sess-root',
      event: { type: 'tool_call', data: { toolName: 'read_file' } },
    });
    manager.handleSessionEvent('sess-root', {
      type: 'session_event',
      session_id: 'sess-root',
      event: { type: 'tool_result', data: { toolName: 'read_file', success: false } },
    });
    const tools = manager.listMessages(swarm.id).filter((message) => message.kind === 'tool');
    expect(tools.map((message) => message.content)).toEqual(['Tool call: read_file', 'Tool failed: read_file']);

    manager.handleSessionEvent('sess-root', {
      type: 'session_event',
      session_id: 'sess-root',
      event: { type: 'error', data: { message: 'Model unavailable' } },
    });
    expect(manager.getAgent(root.id)?.status).toBe('error');
    expect(manager.getSwarm(swarm.id)?.status).toBe('error');
    expect(manager.listMessages(swarm.id).some((message) => message.kind === 'system' && message.content === 'Model unavailable')).toBe(true);
  });
});

describe('SwarmManager abort and delete', () => {
  it('aborts a single agent and the whole swarm through engine.cancelRun', () => {
    const { manager, cancelled, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });

    expect(manager.abortAgent(child.id)).toBe(true);
    expect(cancelled).toContain(child.sessionId);
    expect(manager.getAgent(child.id)?.status).toBe('aborted');
    expect(manager.getAgent(root.id)?.status).toBe('running');
    expect(manager.abortAgent('agent_missing')).toBe(false);

    const count = manager.abortSwarm(swarm.id);
    expect(count).toBe(1);
    expect(engine.cancelRun).toHaveBeenCalledWith('sess-root');
    expect(manager.listAgents(swarm.id).every((agent) => agent.status === 'aborted')).toBe(true);
    expect(manager.getSwarm(swarm.id)?.status).toBe('aborted');
    expect(() => manager.abortSwarm('swarm_missing')).toThrow(/Swarm not found/);
  });

  it('requestStop delegates to abortSwarm and deleteAgent cancels and removes the agent', () => {
    const { manager, cancelled, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });

    expect(manager.requestStop(swarm.id)).toBe(2);
    expect(manager.abortSwarm(swarm.id)).toBe(0);

    const survivor = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Helper', prompt: 'Help' });
    (engine.cancelRun as ReturnType<typeof vi.fn>).mockClear();
    expect(manager.deleteAgent(survivor.id)).toBe(true);
    expect(engine.cancelRun).toHaveBeenCalledWith(survivor.sessionId);
    expect(manager.getAgent(survivor.id)).toBeUndefined();
    expect(manager.listAgents(swarm.id).map((agent) => agent.id)).toEqual([root.id, child.id]);
    expect(manager.deleteAgent('agent_missing')).toBe(false);
    expect(cancelled.length).toBeGreaterThan(0);
  });
});

function putSession(id: string, extra: Record<string, unknown> = {}): void {
  state.db.records.set(rowKey('sessions', id), {
    collection: 'sessions',
    id,
    data: JSON.stringify({
      id,
      title: 'Plain session',
      cwd: '/repo',
      workspaceId: 'ws-plain',
      modelId: 'prov::plain',
      status: 'idle',
      createdAt: '2027-01-02T00:00:00.000Z',
      updatedAt: '2027-01-02T00:00:00.000Z',
      ...extra,
    }),
    updated_at: '2027-01-02T00:00:00.000Z',
  });
}

describe('SwarmManager plain-session sub-agent registry', () => {
  it('spawns a sub-agent under an ordinary session without any SwarmRecord or startSwarm', () => {
    putSession('sess-plain');
    const { manager, runs, broadcasts } = createHarness();
    const child = manager.spawnAgent({ sessionId: 'sess-plain', parentSessionId: 'sess-plain', name: 'Researcher', prompt: 'Dig into the parser' });

    expect(store.listSwarms(state.db as never)).toEqual([]);
    expect(child.parentSessionId).toBe('sess-plain');
    expect(child.swarmId).toBe('sess-plain');
    expect(child.parentAgentId).toBeTruthy();
    expect(child.depth).toBe(1);
    expect(child.role).toBe('sub-agent');
    expect(child.modelId).toBe('prov::plain');
    expect(child.status).toBe('running');
    expect(child.sessionId).toMatch(/^sess_swarm_/);

    const root = store.listAgents(state.db as never, 'sess-plain').find((agent) => agent.parentAgentId === null);
    expect(root).toMatchObject({ sessionId: 'sess-plain', name: 'Main', role: 'main', depth: 0 });
    expect(child.parentAgentId).toBe(root?.id);
    expect(store.findAgentBySession(state.db as never, 'sess-plain')?.id).toBe(root?.id);

    const storedSession = JSON.parse(state.db.records.get(rowKey('sessions', child.sessionId))!.data) as Record<string, unknown>;
    expect(storedSession).toMatchObject({
      parentSessionId: 'sess-plain',
      subagentName: 'Researcher',
      subagentRole: 'sub-agent',
      swarmId: 'sess-plain',
      swarmAgentId: child.id,
      workspaceId: 'ws-plain',
      modelId: 'prov::plain',
    });
    expect(runs).toEqual([{ sessionId: child.sessionId, text: 'Dig into the parser', options: { modelId: 'prov::plain', workspaceId: 'ws-plain' } }]);
    expect(broadcasts.some((payload) => payload.type === 'session_created' && payload.session_id === child.sessionId)).toBe(true);
    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.updated && payload.swarmId === 'sess-plain' && !('swarm' in payload))).toBe(true);
  });

  it('supports positional spawn on a plain session and main/sibling/all messaging', () => {
    putSession('sess-plain');
    const { manager, runs, engine } = createHarness();
    const one = manager.spawnAgent('sess-plain', { name: 'One', prompt: 'A' });
    const two = manager.spawnAgent('sess-plain', { name: 'Two', prompt: 'B' });
    const root = store.listAgents(state.db as never, 'sess-plain').find((agent) => agent.parentAgentId === null)!;
    expect(one.parentAgentId).toBe(root.id);
    expect(two.parentAgentId).toBe(root.id);
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);

    const sibling = manager.sendMessage('sess-plain', one.id, two.id, 'sibling ping');
    expect(sibling).toMatchObject({ fromAgentId: one.id, toAgentId: two.id, sessionId: two.sessionId, kind: 'user' });
    expect(runs.at(-1)).toMatchObject({ sessionId: two.sessionId, text: 'sibling ping' });

    manager.sendMessage({ sessionId: 'sess-plain', fromAgentId: one.id, agentId: 'main', message: 'to main' });
    expect(runs.at(-1)).toMatchObject({ sessionId: 'sess-plain', text: 'to main' });

    manager.sendMessage('sess-plain', root.id, 'all', 'broadcast');
    expect(runs.slice(-2).map((run) => run.sessionId)).toEqual([one.sessionId, two.sessionId]);

    const byName = manager.sendMessage('sess-plain', two.id, 'One', 'by name');
    expect(byName.toAgentId).toBe(one.id);
    expect(runs.at(-1)).toMatchObject({ sessionId: one.sessionId, text: 'by name' });

    const bySession = manager.sendMessage('sess-plain', root.id, two.sessionId, 'by session');
    expect(bySession.toAgentId).toBe(two.id);
  });

  it('wakes an idle parent with a finished system report and queues it while the parent runs', () => {
    putSession('sess-plain');
    const { manager, runs, engine } = createHarness();
    const child = manager.spawnAgent('sess-plain', { name: 'One', prompt: 'A' });
    const root = store.listAgents(state.db as never, 'sess-plain').find((agent) => agent.parentAgentId === null)!;
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);

    const report = manager.sendMessage('sess-plain', child.id, root.id, 'Agent One finished: done digging', { kind: 'system' });
    expect(report).toMatchObject({ kind: 'system', toAgentId: root.id, content: 'Agent One finished: done digging' });
    expect(runs.at(-1)).toMatchObject({ sessionId: 'sess-plain', text: 'Agent One finished: done digging' });
    expect(manager.getAgent(root.id)?.status).toBe('running');

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);
    runs.length = 0;
    manager.sendMessage('sess-plain', child.id, root.id, 'Agent One finished: again', { kind: 'system' });
    expect(runs).toEqual([]);
    expect(manager.pendingQueuedCount(root.id)).toBe(1);

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    manager.handleRunStateChange({ sessionId: 'sess-plain', phase: 'completed' });
    expect(runs.map((run) => run.text)).toContain('Agent One finished: again');
  });

  it('resolves plain sessions and sub-agent sessions in findScopeBySession', () => {
    putSession('sess-plain');
    const { manager } = createHarness();
    const child = manager.spawnAgent('sess-plain', { name: 'One', prompt: 'A' });
    const root = store.listAgents(state.db as never, 'sess-plain').find((agent) => agent.parentAgentId === null)!;
    expect(manager.findScopeBySession('sess-plain')).toEqual({ swarmId: 'sess-plain', agentId: root.id });
    expect(manager.findScopeBySession(child.sessionId)).toEqual({ swarmId: 'sess-plain', agentId: child.id });
    expect(manager.findScopeBySession('sess-missing')).toBeUndefined();
    expect(manager.listAgents('sess-plain').map((agent) => agent.id)).toEqual([root.id, child.id]);
  });

  it('keeps the legacy startSwarm path available for compatibility', () => {
    const { manager } = createHarness();
    const started = manager.startSwarm('sess-legacy', 'Legacy orchestration');
    expect(started.swarm.rootSessionId).toBe('sess-legacy');
    expect(started.agents[0]).toMatchObject({ parentAgentId: null, depth: 0, sessionId: 'sess-legacy' });
  });
});
