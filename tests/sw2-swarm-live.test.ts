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
      throw new Error('openDatabase is not used by swarm live tests');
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
const { SwarmManager, SWARM_EVENTS } = await import('../backend/src/swarm/index');
const { createSwarmBridge } = await import('../backend/src/swarm/bridge');
const { createSwarmToolExecutor } = await import('../backend/src/engine/swarmTools');
type SwarmEngine = import('../backend/src/swarm/manager').SwarmEngine;

function makeEngine() {
  const runs: Array<{ sessionId: string; text: string; options: Record<string, unknown> | undefined }> = [];
  const running = new Set<string>();
  const engine: SwarmEngine = {
    startRun: vi.fn((sessionId: string, text: string, options?: Record<string, unknown>) => {
      runs.push({ sessionId, text, options });
      running.add(sessionId);
      return { runId: `run_${runs.length}` };
    }),
    cancelRun: vi.fn((sessionId: string) => {
      const wasRunning = running.has(sessionId);
      running.delete(sessionId);
      return wasRunning;
    }),
    isRunning: vi.fn((sessionId: string) => running.has(sessionId)),
  };
  return { engine, runs, running };
}

function createHarness() {
  const db = state.db as never;
  const broadcasts: Array<Record<string, unknown>> = [];
  const fake = makeEngine();
  const manager = new SwarmManager({
    db,
    broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>),
    engine: fake.engine,
  });
  return { db, broadcasts, manager, ...fake };
}

function latestUpdated(broadcasts: Array<Record<string, unknown>>): Record<string, unknown> | undefined {
  for (let index = broadcasts.length - 1; index >= 0; index -= 1) {
    if (broadcasts[index].type === SWARM_EVENTS.updated) return broadcasts[index];
  }
  return undefined;
}

function updatedAgents(payload: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  return Array.isArray(payload?.agents) ? (payload.agents as Array<Record<string, unknown>>) : [];
}

beforeEach(() => {
  state.db.records.clear();
  state.db.kv.clear();
  clock = 0;
});

describe('SW2 live swarm status updates', () => {
  it('emits a full swarm_updated payload whenever an agent status changes', () => {
    const { manager, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead the work');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });

    broadcasts.length = 0;
    manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'start' });
    let payload = latestUpdated(broadcasts);
    expect(payload?.swarmId).toBe(swarm.id);
    expect((payload?.swarm as Record<string, unknown>)?.id).toBe(swarm.id);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('running');

    broadcasts.length = 0;
    manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' });
    payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('done');
    expect(updatedAgents(payload)).toHaveLength(2);

    broadcasts.length = 0;
    manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'failed' });
    payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('error');

    broadcasts.length = 0;
    manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'aborted' });
    payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('aborted');
  });

  it('emits swarm_updated and swarm_agent_event on session error, idle and abort', () => {
    const { manager, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');

    broadcasts.length = 0;
    manager.handleSessionEvent('sess-root', {
      type: 'session_event',
      session_id: 'sess-root',
      event: { type: 'status', data: { phase: 'idle' } },
    });
    let payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === root.id)?.status).toBe('done');
    expect(broadcasts.some((event) => event.type === SWARM_EVENTS.agentEvent && event.agentId === root.id && event.status === 'done')).toBe(true);

    broadcasts.length = 0;
    manager.handleSessionEvent('sess-root', {
      type: 'session_event',
      session_id: 'sess-root',
      event: { type: 'error', data: { message: 'boom' } },
    });
    payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === root.id)?.status).toBe('error');

    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    broadcasts.length = 0;
    manager.abortAgent(child.id);
    payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('aborted');
  });

  it('emits the new child agent and running status on spawn and when a queued message starts a run', () => {
    const { manager, broadcasts, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    broadcasts.length = 0;
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    let payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).map((agent) => agent.id)).toEqual([root.id, child.id]);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('running');

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);
    manager.sendMessage(swarm.id, root.id, child.id, 'queued work');
    manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' });
    broadcasts.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    manager.flushQueue(child.id);
    payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('running');
  });

  it('bridge status changes broadcast a full swarm_updated with swarm and agents', () => {
    const { manager } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    const broadcasts: Array<Record<string, unknown>> = [];
    const bridge = createSwarmBridge({
      db: state.db as never,
      broadcast: (payload) => broadcasts.push(payload as Record<string, unknown>),
      manager,
    });

    bridge.handleRunStateChange({ sessionId: child.sessionId, runId: 'r1', phase: 'completed' });
    const payload = latestUpdated(broadcasts);
    expect(payload?.swarmId).toBe(swarm.id);
    expect((payload?.swarm as Record<string, unknown>)?.id).toBe(swarm.id);
    const agents = updatedAgents(payload);
    expect(agents).toHaveLength(2);
    expect(agents.find((agent) => agent.id === child.id)?.status).toBe('done');
    expect(payload?.agent_id).toBe(child.id);
    expect(payload?.status).toBe('done');
  });
});

describe('SW2 inter-agent messaging', () => {
  it('delivers a message from one sub-agent to a sibling sub-agent and persists it', () => {
    const { manager, runs, engine, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const first = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'One', prompt: 'A' });
    const second = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Two', prompt: 'B' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    broadcasts.length = 0;

    const message = manager.sendMessage(swarm.id, first.id, second.id, 'Please share your findings');

    expect(message).toMatchObject({ fromAgentId: first.id, toAgentId: second.id, kind: 'user', sessionId: second.sessionId });
    expect(runs).toEqual([{ sessionId: second.sessionId, text: 'Please share your findings', options: {} }]);
    expect(store.listMessages(state.db as never, swarm.id, second.id).map((entry) => entry.id)).toContain(message.id);
    const event = broadcasts.find((payload) => payload.type === SWARM_EVENTS.agentEvent && (payload.message as Record<string, unknown>)?.id === message.id);
    expect(event).toMatchObject({ swarmId: swarm.id, agentId: second.id });
    expect((event?.message as Record<string, unknown>)?.fromAgentId).toBe(first.id);
  });

  it('delivers a sub-agent message to the main agent through the main alias and queues while busy', () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);

    const message = manager.sendMessage(swarm.id, child.id, 'main', 'Need a decision');
    expect(message).toMatchObject({ fromAgentId: child.id, toAgentId: root.id, sessionId: 'sess-root' });
    expect(runs).toEqual([{ sessionId: 'sess-root', text: 'Need a decision', options: {} }]);

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);
    runs.length = 0;
    const queued = manager.sendMessage(swarm.id, child.id, root.id, 'Second update');
    expect(queued.toAgentId).toBe(root.id);
    expect(runs).toEqual([]);
    expect(manager.pendingQueuedCount(root.id)).toBe(1);

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    manager.handleRunStateChange({ sessionId: 'sess-root', phase: 'completed' });
    expect(runs.map((run) => run.text)).toContain('Second update');
  });

  it('broadcasts to all sub-agents with "all" and excludes the root agent', () => {
    const { manager, runs, engine, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const first = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'One', prompt: 'A' });
    const second = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Two', prompt: 'B' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    broadcasts.length = 0;

    manager.sendMessage(swarm.id, root.id, 'all', 'Everyone sync');

    expect(runs.map((run) => run.sessionId)).toEqual([first.sessionId, second.sessionId]);
    const messages = manager.listMessages(swarm.id).filter((message) => message.content === 'Everyone sync');
    expect(messages.map((message) => message.toAgentId)).toEqual([first.id, second.id]);
    expect(messages.every((message) => message.fromAgentId === root.id)).toBe(true);
    expect(broadcasts.filter((payload) => payload.type === SWARM_EVENTS.agentEvent)).toHaveLength(2);
  });

  it('delivers a main-agent message to a child agent and forces the child running', () => {
    const { manager, runs, engine, broadcasts } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const child = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Worker', prompt: 'Work' });
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' });
    expect(manager.getAgent(child.id)?.status).toBe('done');
    runs.length = 0;
    broadcasts.length = 0;

    const message = manager.sendMessage(swarm.id, root.id, child.id, 'Next task');

    expect(message).toMatchObject({ fromAgentId: root.id, toAgentId: child.id, content: 'Next task' });
    expect(manager.getAgent(child.id)?.status).toBe('running');
    expect(runs).toEqual([{ sessionId: child.sessionId, text: 'Next task', options: {} }]);
    expect(updatedAgents(latestUpdated(broadcasts)).find((agent) => agent.id === child.id)?.status).toBe('running');
  });

  it('lets a sub-agent call send_agent_message to a sibling and the main agent through the swarm tool executor', async () => {
    const { manager, runs, engine } = createHarness();
    const { swarm, agent: root } = manager.startSwarm('sess-root', 'Lead');
    const first = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'One', prompt: 'A' });
    const second = manager.spawnAgent(swarm.id, { parentAgentId: root.id, name: 'Two', prompt: 'B' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    const executor = createSwarmToolExecutor({
      spawnAgent: (swarmId, options) => manager.spawnAgent(swarmId, options),
      sendMessage: (swarmId, fromAgentId, toAgentId, content) => manager.sendMessage(swarmId, fromAgentId, toAgentId, content),
      listAgents: (swarmId) => manager.listAgents(swarmId ?? ''),
      cancelAgent: (agentId) => manager.cancelAgent(agentId),
      getAgent: (agentId) => manager.getAgent(agentId),
    } as never);

    const toSibling = await executor.execute(
      'send_agent_message',
      { agent_id: second.id, message: 'Check the parser' },
      { swarm: { swarmId: swarm.id, parentAgentId: first.id } },
    );
    expect(toSibling.ok).toBe(true);
    expect(runs.at(-1)).toMatchObject({ sessionId: second.sessionId, text: 'Check the parser' });

    const toMain = await executor.execute(
      'send_agent_message',
      { agent_id: 'main', message: 'Ready for review' },
      { swarm: { swarmId: swarm.id, parentAgentId: second.id } },
    );
    expect(toMain.ok).toBe(true);
    expect(runs.at(-1)).toMatchObject({ sessionId: 'sess-root', text: 'Ready for review' });

    const messages = manager.listMessages(swarm.id);
    expect(messages.some((message) => message.fromAgentId === first.id && message.toAgentId === second.id && message.content === 'Check the parser')).toBe(true);
    expect(messages.some((message) => message.fromAgentId === second.id && message.toAgentId === root.id && message.content === 'Ready for review')).toBe(true);
  });
});

describe('SW2 plain-session sub-agent live updates', () => {
  function seedPlainSession(id = 'sess-plain'): void {
    state.db.records.set(rowKey('sessions', id), {
      collection: 'sessions',
      id,
      data: JSON.stringify({ id, title: 'Plain', cwd: '/repo', workspaceId: 'ws-plain', status: 'idle' }),
      updated_at: '2027-01-02T00:00:00.000Z',
    });
  }

  it('emits swarm_updated without a SwarmRecord when a plain session spawns and finishes sub-agents', () => {
    seedPlainSession();
    const { manager, broadcasts, engine } = createHarness();
    broadcasts.length = 0;
    const child = manager.spawnAgent('sess-plain', { name: 'Worker', prompt: 'Work' });

    let payload = latestUpdated(broadcasts);
    expect(payload?.swarmId).toBe('sess-plain');
    expect(payload?.swarm).toBeUndefined();
    expect(updatedAgents(payload).map((agent) => agent.name)).toEqual(['Main', 'Worker']);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('running');

    broadcasts.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    manager.handleRunStateChange({ sessionId: child.sessionId, phase: 'completed' });
    payload = latestUpdated(broadcasts);
    expect(updatedAgents(payload).find((agent) => agent.id === child.id)?.status).toBe('done');
    expect(updatedAgents(payload)).toHaveLength(2);
  });

  it('allows a sub-agent to message its sibling and the main agent by name and alias, and broadcast to all', () => {
    seedPlainSession();
    const { manager, runs, engine, broadcasts } = createHarness();
    const one = manager.spawnAgent('sess-plain', { name: 'One', prompt: 'A' });
    const two = manager.spawnAgent('sess-plain', { name: 'Two', prompt: 'B' });
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);
    broadcasts.length = 0;

    const toSibling = manager.sendMessage('sess-plain', one.id, 'Two', 'Coordinate on the parser');
    expect(toSibling).toMatchObject({ fromAgentId: one.id, toAgentId: two.id, kind: 'user', sessionId: two.sessionId });
    expect(runs.at(-1)).toMatchObject({ sessionId: two.sessionId, text: 'Coordinate on the parser' });
    expect(broadcasts.some((payload) => payload.type === SWARM_EVENTS.agentEvent && (payload.message as Record<string, unknown>)?.id === toSibling.id)).toBe(true);

    const toMain = manager.sendMessage('sess-plain', two.id, 'main', 'Need a decision');
    expect(toMain.toAgentId).toBeTruthy();
    expect(toMain.toAgentId).not.toBe(two.id);
    expect(runs.at(-1)).toMatchObject({ sessionId: 'sess-plain', text: 'Need a decision' });

    manager.sendMessage('sess-plain', one.id, 'all', 'Everyone sync');
    expect(runs.slice(-2).map((run) => run.sessionId)).toEqual([one.sessionId, two.sessionId]);
    expect(store.listMessages(state.db as never, 'sess-plain').filter((message) => message.content === 'Everyone sync').map((message) => message.toAgentId).sort()).toEqual([one.id, two.id].sort());
  });

  it('wakes the parent session with the Agent <name> finished report and queues while it is busy', () => {
    seedPlainSession();
    const { manager, runs, engine } = createHarness();
    const child = manager.spawnAgent('sess-plain', { name: 'Worker', prompt: 'Work' });
    const root = store.listAgents(state.db as never, 'sess-plain').find((agent) => agent.parentAgentId === null)!;
    runs.length = 0;
    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(false);

    manager.sendMessage('sess-plain', child.id, root.id, 'Agent Worker finished: all done', { kind: 'system' });
    expect(runs.at(-1)).toMatchObject({ sessionId: 'sess-plain', text: 'Agent Worker finished: all done' });

    (engine.isRunning as ReturnType<typeof vi.fn>).mockReturnValue(true);
    runs.length = 0;
    manager.sendMessage('sess-plain', child.id, root.id, 'Agent Worker finished: more', { kind: 'system' });
    expect(runs).toEqual([]);
    expect(manager.pendingQueuedCount(root.id)).toBe(1);
  });
});
