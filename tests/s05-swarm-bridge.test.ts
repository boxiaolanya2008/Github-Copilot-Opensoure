import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>() }));
const rowKey = (collection: string, id: string) => `${collection}\u0000${id}`;

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by swarm bridge tests');
  },
  readKv: () => undefined,
  writeKv: () => undefined,
  deleteKv: () => false,
  listRecords: (_db: unknown, collection: string) =>
    [...state.records.values()]
      .filter((row) => row.collection === collection)
      .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
      .map((row) => JSON.parse(row.data) as unknown),
  getRecord: (_db: unknown, collection: string, id: string) => {
    const row = state.records.get(rowKey(collection, id));
    return row ? (JSON.parse(row.data) as unknown) : undefined;
  },
  upsertRecord: (_db: unknown, collection: string, id: string, data: unknown) => {
    state.records.set(rowKey(collection, id), {
      collection,
      id,
      data: JSON.stringify(data),
      updated_at: new Date().toISOString(),
    });
  },
  deleteRecord: (_db: unknown, collection: string, id: string) => state.records.delete(rowKey(collection, id)),
}));

const { createSwarmBridge, SWARM_AGENT_COLLECTION, SWARM_MESSAGE_COLLECTION, SWARM_EVENTS } = await import('../backend/src/swarm/bridge');
const { SESSION_COMMANDS, SESSION_EVENTS, SESSION_EVENT_SOURCE_TYPES } = await import('../shared/src/domain/sessions');

const db = {
  prepare: (sql: string) => ({
    run: (...args: unknown[]) => {
      if (/DELETE FROM records/i.test(sql) && args.length === 2) {
        state.records.delete(rowKey(String(args[0]), String(args[1])));
      }
      return { changes: 1 };
    },
  }),
} as unknown as Parameters<typeof createSwarmBridge>[0]['db'];

function seedAgent(overrides: Record<string, unknown>) {
  const agent = {
    id: 'agent-1',
    swarmId: 'swarm-1',
    parentAgentId: null,
    sessionId: 'sess-child',
    name: 'Researcher',
    role: 'researcher',
    status: 'idle',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    depth: 1,
    ...overrides,
  };
  state.records.set(rowKey(SWARM_AGENT_COLLECTION, String(agent.id)), {
    collection: SWARM_AGENT_COLLECTION,
    id: String(agent.id),
    data: JSON.stringify(agent),
    updated_at: '2026-01-01T00:00:00.000Z',
  });
  return agent;
}

function storedMessages(): Array<Record<string, unknown>> {
  return [...state.records.values()]
    .filter((row) => row.collection === SWARM_MESSAGE_COLLECTION)
    .map((row) => JSON.parse(row.data) as Record<string, unknown>);
}

function storedAgent(id: string): Record<string, unknown> {
  return JSON.parse(state.records.get(rowKey(SWARM_AGENT_COLLECTION, id))!.data) as Record<string, unknown>;
}

function envelope(sessionId: string, type: string, sourceType: string, data: Record<string, unknown>, id = `evt-${Math.random()}`) {
  return {
    type: 'session_event',
    session_id: sessionId,
    event: { id, type, source_type: sourceType, timestamp: new Date().toISOString(), kind: 'message', data },
  };
}

function broadcasts(broadcast: ReturnType<typeof vi.fn>): Array<Record<string, unknown>> {
  return broadcast.mock.calls.map((call) => call[0] as Record<string, unknown>);
}

describe('S05 swarm bridge', () => {
  it('converts assistant message_completed into a persisted swarm message and broadcasts agentEvent', () => {
    state.records.clear();
    seedAgent({ parentAgentId: 'agent-root', status: 'running' });
    const broadcast = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast });

    const handled = bridge.handlePayload(
      envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: '任务完成：已汇总结果' }),
    );
    expect(handled).toBe(true);
    const messages = storedMessages();
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      swarmId: 'swarm-1',
      fromAgentId: 'agent-1',
      kind: 'assistant',
      content: '任务完成：已汇总结果',
      sessionId: 'sess-child',
    });
    const event = broadcasts(broadcast).find((p) => p.type === SWARM_EVENTS.agentEvent);
    expect(event).toMatchObject({ swarm_id: 'swarm-1', agent_id: 'agent-1' });
    expect(storedAgent('agent-1').lastMessage).toBe('任务完成：已汇总结果');
  });

  it('converts reasoning and tool events into system/tool swarm messages', () => {
    state.records.clear();
    seedAgent({ status: 'running' });
    const broadcast = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast });

    expect(
      bridge.handlePayload(envelope('sess-child', 'reasoning', SESSION_EVENT_SOURCE_TYPES.reasoning, { reasoningId: 'r1', content: 'thinking' })),
    ).toBe(true);
    expect(
      bridge.handlePayload(
        envelope('sess-child', 'tool_call', SESSION_EVENT_SOURCE_TYPES.toolStart, { toolCallId: 't1', toolName: 'read_file', arguments: { path: 'a.ts' } }),
      ),
    ).toBe(true);
    expect(
      bridge.handlePayload(
        envelope('sess-child', 'tool_result', SESSION_EVENT_SOURCE_TYPES.toolComplete, { toolCallId: 't1', toolName: 'read_file', success: true, result: 'ok' }),
      ),
    ).toBe(true);

    const messages = storedMessages();
    expect(messages.map((m) => m.kind)).toEqual(['system', 'tool', 'tool']);
    expect(String(messages[1].content)).toContain('read_file');
    expect(String(messages[2].content)).toContain('completed');
  });

  it('updates agent status to done and delivers a system message to the parent agent session', () => {
    state.records.clear();
    seedAgent({ id: 'agent-root', sessionId: 'sess-root', name: 'Root', parentAgentId: null, status: 'running' });
    seedAgent({ id: 'agent-1', parentAgentId: 'agent-root', status: 'running' });
    const broadcast = vi.fn();
    const sendMessage = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast, manager: { sendMessage } });

    bridge.handlePayload(
      envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: 'Done: summary' }),
    );
    const finished = bridge.handleRunStateChange({ sessionId: 'sess-child', runId: 'run-1', phase: 'completed' });

    expect(finished).toBe(true);
    const agent = storedAgent('agent-1');
    expect(agent.status).toBe('done');
    expect(agent.lastMessage).toContain('Done: summary');
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0].slice(0, 4)).toEqual(['swarm-1', 'agent-1', 'agent-root', 'Agent Researcher finished: Done: summary']);
    expect(sendMessage.mock.calls[0][4]).toEqual({ kind: 'system' });

    const updates = broadcasts(broadcast).filter((p) => p.type === SWARM_EVENTS.updated);
    expect(updates.some((p) => p.agent_id === 'agent-1' && p.status === 'done')).toBe(true);
  });

  it('persists a parent system message directly when no manager is provided', () => {
    state.records.clear();
    seedAgent({ id: 'agent-root', sessionId: 'sess-root', name: 'Root', parentAgentId: null, status: 'running' });
    seedAgent({ id: 'agent-1', parentAgentId: 'agent-root', status: 'running' });
    const broadcast = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast });

    bridge.handlePayload(
      envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: '任务完成' }),
    );
    bridge.handlePayload(envelope('sess-child', 'status', SESSION_EVENT_SOURCE_TYPES.idle, { phase: 'idle' }));

    const systemMessages = storedMessages().filter((m) => m.kind === 'system');
    expect(systemMessages).toHaveLength(1);
    expect(systemMessages[0]).toMatchObject({
      toAgentId: 'agent-root',
      content: 'Agent Researcher finished: 任务完成',
      sessionId: 'sess-root',
    });
    expect(storedAgent('agent-1').status).toBe('done');
  });

  it('flushes queued deliveries through manager.onAgentIdle when a swarm agent finishes', () => {
    state.records.clear();
    seedAgent({ id: 'agent-root', sessionId: 'sess-root', name: 'Root', parentAgentId: null, status: 'running' });
    seedAgent({ id: 'agent-1', parentAgentId: 'agent-root', status: 'running' });
    const onAgentIdle = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast: vi.fn(), manager: { onAgentIdle } });

    bridge.handleRunStateChange({ sessionId: 'sess-child', runId: 'run-1', phase: 'completed' });

    expect(onAgentIdle).toHaveBeenCalledTimes(1);
    expect(onAgentIdle).toHaveBeenCalledWith('agent-1');
  });

  it('handles nested sub-agents by reporting to the parent agent record', () => {
    state.records.clear();
    seedAgent({ id: 'agent-root', sessionId: 'sess-root', name: 'Root', parentAgentId: null, status: 'running' });
    seedAgent({ id: 'agent-1', sessionId: 'sess-a', name: 'Mid', parentAgentId: 'agent-root', status: 'running' });
    seedAgent({ id: 'agent-2', sessionId: 'sess-b', name: 'Leaf', parentAgentId: 'agent-1', status: 'running' });
    const sendMessage = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast: vi.fn(), manager: { sendMessage } });

    bridge.handleRunStateChange({ sessionId: 'sess-b', runId: 'run-b', phase: 'completed' });

    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0][1]).toBe('agent-2');
    expect(sendMessage.mock.calls[0][2]).toBe('agent-1');
  });

  it('marks the agent error on failed runs and aborted on aborted runs', () => {
    state.records.clear();
    seedAgent({ id: 'agent-root', sessionId: 'sess-root', name: 'Root', parentAgentId: null, status: 'running' });
    seedAgent({ id: 'agent-err', sessionId: 'sess-err', parentAgentId: 'agent-root', status: 'running' });
    seedAgent({ id: 'agent-ab', sessionId: 'sess-ab', parentAgentId: 'agent-root', status: 'running' });
    const bridge = createSwarmBridge({ db, broadcast: vi.fn() });

    bridge.handleRunStateChange({ sessionId: 'sess-err', runId: 'r1', phase: 'failed', error: 'boom' });
    bridge.handleRunStateChange({ sessionId: 'sess-ab', runId: 'r2', phase: 'aborted' });

    expect(storedAgent('agent-err')).toMatchObject({ status: 'error', lastMessage: 'boom' });
    expect(storedAgent('agent-ab')).toMatchObject({ status: 'aborted' });
  });

  it('ignores session events from non-swarm sessions', () => {
    state.records.clear();
    seedAgent({ status: 'running' });
    const broadcast = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast });

    const handled = bridge.handlePayload(
      envelope('sess-unrelated', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: 'hello' }),
    );
    expect(handled).toBe(false);
    expect(broadcast).not.toHaveBeenCalled();
    expect(storedMessages()).toHaveLength(0);
    expect(storedAgent('agent-1').status).toBe('running');
  });

  it('attachToEngine marks a swarm agent running when a run starts and leaves non-swarm sessions untouched', () => {
    state.records.clear();
    seedAgent({ id: 'agent-1', sessionId: 'sess-child', status: 'idle' });
    const broadcast = vi.fn();
    const startCalls: string[] = [];
    const engine = {
      startRun: (sessionId: string) => {
        startCalls.push(sessionId);
        return { runId: 'run-1' };
      },
      cancelRun: vi.fn(),
    };
    const bridge = createSwarmBridge({ db, broadcast });

    bridge.attachToEngine(engine);
    bridge.attachToEngine(engine);

    engine.startRun('sess-child', 'prompt');
    engine.startRun('sess-plain', 'prompt');

    expect(startCalls).toEqual(['sess-child', 'sess-plain']);
    expect(storedAgent('agent-1').status).toBe('running');
    const updates = broadcasts(broadcast).filter((p) => p.type === SWARM_EVENTS.updated);
    expect(updates).toHaveLength(1);
  });

  it('sessions command layer wires the bridge without breaking plain session events', async () => {
    state.records.clear();
    seedAgent({ id: 'agent-1', sessionId: 'sess-child', status: 'running', parentAgentId: null });
    const broadcast = vi.fn();
    const { CommandRegistry } = await import('../backend/src/registry');
    const { registerCommands } = await import('../backend/src/commands/sessions');
    const registry = new CommandRegistry();
    registerCommands(registry, { db, broadcast });

    const created = (await registry.dispatch(
      SESSION_COMMANDS.createSession,
      { title: 'plain' },
      { clientId: 't', send: () => undefined, broadcast: () => undefined },
    )) as { session_id: string };
    expect(created.session_id).toBeTruthy();
    expect(storedAgent('agent-1').status).toBe('running');
    const types = broadcasts(broadcast).map((p) => p.type);
    expect(types).toContain(SESSION_EVENTS.created);
    expect(types).not.toContain(SWARM_EVENTS.agentEvent);
  });
});

describe('S05 plain-session bridge delivery', () => {
  it('syncs the child session record with parentSessionId and wakes the parent with the finished report', () => {
    state.records.clear();
    state.records.set(rowKey('sessions', 'sess-parent'), {
      collection: 'sessions',
      id: 'sess-parent',
      data: JSON.stringify({ id: 'sess-parent', title: 'Parent', cwd: '/repo', workspaceId: 'ws-1', status: 'working', isRunning: true }),
      updated_at: '2027-01-02T00:00:00.000Z',
    });
    seedAgent({
      id: 'agent-child',
      swarmId: 'sess-parent',
      parentAgentId: 'agent-main',
      parentSessionId: 'sess-parent',
      sessionId: 'sess-child',
      name: 'Researcher',
      status: 'running',
    });
    seedAgent({
      id: 'agent-main',
      swarmId: 'sess-parent',
      parentAgentId: null,
      parentSessionId: 'sess-parent',
      sessionId: 'sess-parent',
      name: 'Main',
      role: 'main',
      status: 'running',
    });
    const broadcast = vi.fn();
    const sendMessage = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast, manager: { sendMessage } });

    bridge.handlePayload(envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: 'Done: findings' }));
    const finished = bridge.handleRunStateChange({ sessionId: 'sess-child', runId: 'run-1', phase: 'completed' });
    expect(finished).toBe(true);

    const childSession = JSON.parse(state.records.get(rowKey('sessions', 'sess-child'))!.data) as Record<string, unknown>;
    expect(childSession).toMatchObject({ parentSessionId: 'sess-parent', subagentName: 'Researcher' });
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0][3]).toBe('Agent Researcher finished: Done: findings');
    expect(sendMessage.mock.calls[0][4]).toEqual({ kind: 'system' });
    const created = broadcasts(broadcast).filter((p) => p.type === SESSION_EVENTS.created);
    expect(created.some((p) => p.session_id === 'sess-child')).toBe(true);
    const updates = broadcasts(broadcast).filter((p) => p.type === SWARM_EVENTS.updated);
    expect(updates.some((p) => p.sessionId === 'sess-child' && p.status === 'done')).toBe(true);
  });

  it('wakes the parent session through the attached engine when no manager delivers the report', () => {
    state.records.clear();
    state.records.set(rowKey('sessions', 'sess-parent'), {
      collection: 'sessions',
      id: 'sess-parent',
      data: JSON.stringify({ id: 'sess-parent', title: 'Parent', cwd: '/repo', status: 'idle', isRunning: false }),
      updated_at: '2027-01-02T00:00:00.000Z',
    });
    seedAgent({
      id: 'agent-child',
      swarmId: 'sess-parent',
      parentAgentId: 'agent-main',
      parentSessionId: 'sess-parent',
      sessionId: 'sess-child',
      name: 'Researcher',
      status: 'running',
    });
    seedAgent({
      id: 'agent-main',
      swarmId: 'sess-parent',
      parentAgentId: null,
      parentSessionId: 'sess-parent',
      sessionId: 'sess-parent',
      name: 'Main',
      role: 'main',
      status: 'done',
    });
    const runs: Array<{ sessionId: string; text: string }> = [];
    const engine = {
      startRun: vi.fn((sessionId: string, text: string) => {
        runs.push({ sessionId, text });
        return { runId: 'r1' };
      }),
      cancelRun: vi.fn(() => true),
      isRunning: vi.fn(() => false),
    };
    const broadcast = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast });
    bridge.attachToEngine(engine);

    bridge.handlePayload(envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: 'Done: task' }));
    bridge.handleRunStateChange({ sessionId: 'sess-child', runId: 'run-1', phase: 'completed' });

    expect(runs).toEqual([{ sessionId: 'sess-parent', text: 'Agent Researcher finished: Done: task' }]);
    const message = storedMessages().find((m) => m.kind === 'system');
    expect(message).toMatchObject({ content: 'Agent Researcher finished: Done: task', sessionId: 'sess-parent' });
  });

  it('does not require any SwarmRecord for bridge events of a plain-session sub-agent', () => {
    state.records.clear();
    seedAgent({ id: 'agent-child', swarmId: 'sess-parent', parentAgentId: null, parentSessionId: 'sess-parent', sessionId: 'sess-child', status: 'running' });
    const broadcast = vi.fn();
    const bridge = createSwarmBridge({ db, broadcast });

    const handled = bridge.handlePayload(envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: 'progress' }));
    expect(handled).toBe(true);
    expect(state.records.has(rowKey('swarms', 'sess-parent'))).toBe(false);
    expect(storedMessages()[0]).toMatchObject({ fromAgentId: 'agent-child', kind: 'assistant', content: 'progress' });
    expect(storedAgent('agent-child').lastMessage).toBe('progress');
  });
});

describe('S05 lazy manager resolution', () => {
  it('uses a manager getter that is assigned after createSwarmBridge was called', () => {
    state.records.clear();
    state.records.set(rowKey('sessions', 'sess-parent'), {
      collection: 'sessions',
      id: 'sess-parent',
      data: JSON.stringify({ id: 'sess-parent', title: 'Parent', cwd: '/repo', status: 'working', isRunning: true }),
      updated_at: '2027-01-02T00:00:00.000Z',
    });
    seedAgent({
      id: 'agent-child',
      swarmId: 'sess-parent',
      parentAgentId: 'agent-main',
      parentSessionId: 'sess-parent',
      sessionId: 'sess-child',
      name: 'Researcher',
      status: 'running',
    });
    seedAgent({
      id: 'agent-main',
      swarmId: 'sess-parent',
      parentAgentId: null,
      parentSessionId: 'sess-parent',
      sessionId: 'sess-parent',
      name: 'Main',
      role: 'main',
      status: 'running',
    });
    let lateManager: Record<string, unknown> | undefined;
    const deps = {
      db,
      broadcast: vi.fn(),
      get manager() {
        return lateManager as never;
      },
    };
    const bridge = createSwarmBridge(deps);

    const sendMessage = vi.fn();
    lateManager = { sendMessage, listAgents: () => [], getAgent: (id: string) => (id === 'agent-child' ? storedAgent('agent-child') : id === 'agent-main' ? storedAgent('agent-main') : undefined) };

    bridge.handlePayload(envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: 'Done: lazy' }));
    const finished = bridge.handleRunStateChange({ sessionId: 'sess-child', runId: 'run-1', phase: 'completed' });

    expect(finished).toBe(true);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0][3]).toBe('Agent Researcher finished: Done: lazy');
    expect(sendMessage.mock.calls[0][4]).toEqual({ kind: 'system' });
    expect(storedAgent('agent-child').status).toBe('done');
  });

  it('still finishes the agent and persists the report when no manager is ever assigned', () => {
    state.records.clear();
    seedAgent({ id: 'agent-child', swarmId: 'sess-parent', parentAgentId: 'agent-main', parentSessionId: 'sess-parent', sessionId: 'sess-child', name: 'Researcher', status: 'running' });
    seedAgent({ id: 'agent-main', swarmId: 'sess-parent', parentAgentId: null, parentSessionId: 'sess-parent', sessionId: 'sess-parent', name: 'Main', role: 'main', status: 'running' });
    const broadcast = vi.fn();
    const deps = {
      db,
      broadcast,
      get manager() {
        return undefined as never;
      },
    };
    const bridge = createSwarmBridge(deps);

    bridge.handlePayload(envelope('sess-child', 'message_completed', SESSION_EVENT_SOURCE_TYPES.message, { messageId: 'm1', content: 'Done: alone' }));
    expect(bridge.handleRunStateChange({ sessionId: 'sess-child', runId: 'run-1', phase: 'completed' })).toBe(true);
    expect(storedAgent('agent-child').status).toBe('done');
    const report = storedMessages().find((message) => message.kind === 'system' && message.toAgentId === 'agent-main');
    expect(report?.content).toBe('Agent Researcher finished: Done: alone');
  });
});
