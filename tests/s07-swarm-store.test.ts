import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '../shared/src/protocol';

type ServerEventHandler = (event: ServerEvent) => void;

const invokeMock = vi.fn();
const listeners = new Set<ServerEventHandler>();

vi.mock('@/protocol/client', () => ({
  wsInvoke: (...args: unknown[]) => invokeMock(...args),
  onServerEvent: (handler: ServerEventHandler) => {
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  },
}));

const swarm = await import('../frontend/src/stores/swarmStore');
const api = await import('../frontend/src/features/swarm/api');

function emitEvent(event: ServerEvent): void {
  for (const listener of Array.from(listeners)) listener(event);
}

const agent = (overrides: Record<string, unknown>) => ({
  id: 'a1',
  swarmId: 'sw-1',
  parentAgentId: null,
  sessionId: 'sess-1',
  name: 'Lead',
  role: 'lead',
  prompt: '',
  status: 'running',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  depth: 0,
  ...overrides,
});

const swarmRecord = (id: string, updatedAt: string, agentIds: string[] = []) => ({
  id,
  rootSessionId: 'r1',
  title: id,
  prompt: 'x',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt,
  status: 'running',
  agentIds,
});

describe('sub-agent api', () => {
  beforeEach(() => invokeMock.mockReset());

  it('exposes the sub-agent RPC command names', () => {
    expect(api.SWARM_COMMANDS).toEqual({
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

  it('spawnAgent forwards the parent scope, name, prompt and optional fields', async () => {
    invokeMock.mockResolvedValueOnce({
      id: 'a2',
      swarmId: 'sw1',
      parentAgentId: 'a1',
      sessionId: 'sess-2',
      name: 'Researcher',
      role: 'researcher',
      prompt: 'look it up',
      status: 'running',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      depth: 1,
    });
    await api.spawnAgent('sw1', { parentAgentId: 'a1', name: 'Researcher', role: 'researcher', prompt: 'look it up' });
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_spawn', {
      swarm_id: 'sw1',
      parent_agent_id: 'a1',
      name: 'Researcher',
      role: 'researcher',
      prompt: 'look it up',
    });
  });

  it('spawnAgent works from a plain session without a swarm id', async () => {
    invokeMock.mockResolvedValueOnce({
      id: 'a2',
      swarmId: 'parent-session',
      parentSessionId: 'parent-session',
      parentAgentId: null,
      sessionId: 'sess-2',
      name: 'Scout',
      role: '',
      prompt: 'find docs',
      status: 'running',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      depth: 1,
    });
    const spawned = await api.spawnAgent('', { parentSessionId: 'parent-session', name: 'Scout', prompt: 'find docs' });
    expect(spawned.sessionId).toBe('sess-2');
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_spawn', {
      session_id: 'parent-session',
      parent_agent_id: null,
      name: 'Scout',
      prompt: 'find docs',
    });
  });

  it('sendAgentMessage forwards from/to/content and accepts a wrapped response', async () => {
    invokeMock.mockResolvedValueOnce({
      message: { id: 'm1', swarmId: 'sw1', fromAgentId: null, toAgentId: 'a2', kind: 'user', content: 'hi', createdAt: '2026-01-01T00:00:00Z' },
    });
    const message = await api.sendAgentMessage('sw1', 'hi', { toAgentId: 'a2' });
    expect(message.id).toBe('m1');
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_send', {
      swarm_id: 'sw1',
      from_agent_id: null,
      to_agent_id: 'a2',
      content: 'hi',
    });
  });

  it('listSwarms accepts object and array payloads', async () => {
    invokeMock.mockResolvedValueOnce({ swarms: [{ id: 'sw1' }] });
    await expect(api.listSwarms()).resolves.toEqual([{ id: 'sw1' }]);
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_list', {});
    invokeMock.mockResolvedValueOnce([{ id: 'sw2' }]);
    await expect(api.listSwarms()).resolves.toEqual([{ id: 'sw2' }]);
  });

  it('getSwarm, abortSwarm and deleteAgent call their commands', async () => {
    invokeMock.mockResolvedValueOnce({ swarm: { id: 'sw1' }, agents: [] });
    await expect(api.getSwarm('sw1')).resolves.toEqual({ swarm: { id: 'sw1' }, agents: [] });
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_get', { swarm_id: 'sw1' });
    invokeMock.mockResolvedValueOnce({});
    await api.abortSwarm('sw1');
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_abort', { swarm_id: 'sw1' });
    invokeMock.mockResolvedValueOnce({});
    await api.deleteAgent('sw1', 'a2');
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_delete_agent', { swarm_id: 'sw1', agent_id: 'a2' });
  });
});

describe('sub-agent store', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    swarm.swarmActions.resetSwarmStore();
  });

  it('subscribes to server events on initialization', () => {
    expect(listeners.size).toBeGreaterThan(0);
  });

  it('loadSwarms fills the map and picks the latest group as active', async () => {
    invokeMock.mockImplementation((command: string, params: { swarm_id?: string }) => {
      if (command === 'swarm_list') {
        return Promise.resolve({ swarms: [swarmRecord('s1', '2026-01-01T00:00:00Z'), swarmRecord('s2', '2026-01-02T00:00:00Z', ['a1'])] });
      }
      if (command === 'swarm_get' && params.swarm_id === 's2') {
        return Promise.resolve({ swarm: swarmRecord('s2', '2026-01-02T00:00:00Z', ['a1']), agents: [agent({ id: 'a1', swarmId: 's2', status: 'running' })] });
      }
      return Promise.resolve({ swarm: null, agents: [] });
    });
    await swarm.swarmActions.loadSwarms();
    const state = swarm.swarmStore.getState();
    expect(Object.keys(state.swarms).sort()).toEqual(['s1', 's2']);
    expect(state.activeSwarmId).toBe('s2');
    expect(state.agents.a1.name).toBe('Lead');
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(invokeMock.mock.calls.some(([command]) => command === 'swarm_graph')).toBe(false);
  });

  it('loadSwarms records errors without throwing', async () => {
    invokeMock.mockRejectedValueOnce(new Error('boom'));
    await swarm.swarmActions.loadSwarms();
    expect(swarm.swarmStore.getState().error).toBe('boom');
    expect(swarm.swarmStore.getState().loading).toBe(false);
  });

  it('spawnAgent adds a sub-agent to the store and derives its group', async () => {
    emitEvent({ type: 'swarm_updated', swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']), agents: [agent({ id: 'a1', parentAgentId: null })] });
    invokeMock.mockResolvedValueOnce(agent({ id: 'a2', parentAgentId: 'a1', sessionId: 'sess-2', name: 'Scout', role: 'researcher', prompt: 'find docs', depth: 1 }));
    await swarm.swarmActions.spawnAgent('sw-1', { parentAgentId: 'a1', name: 'Scout', prompt: 'find docs' });
    const state = swarm.swarmStore.getState();
    expect(state.agents.a2.name).toBe('Scout');
    expect(state.swarms['sw-1'].agentIds).toContain('a2');
    expect(state.graphBySwarm['sw-1'].edges).toContainEqual({ from: 'a1', to: 'a2' });
  });

  it('sendMessage appends optimistically and rolls back on failure', async () => {
    swarm.swarmActions.selectAgent('sw-1', 'a1');
    emitEvent({ type: 'swarm_updated', swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']), agents: [agent({ id: 'a1', status: 'idle' })] });

    invokeMock.mockResolvedValueOnce({ id: 'm-real', swarmId: 'sw-1', fromAgentId: 'user', toAgentId: 'a1', kind: 'user', content: 'hello', createdAt: '2026-01-01T00:00:04Z' });
    await swarm.swarmActions.sendMessage('sw-1', 'hello', { toAgentId: 'a1' });
    let list = swarm.swarmStore.getState().messagesByAgent.a1;
    expect(list.map((message) => message.id)).toEqual(['m-real']);

    invokeMock.mockRejectedValueOnce(new Error('send failed'));
    await expect(swarm.swarmActions.sendMessage('sw-1', 'again', { toAgentId: 'a1' })).rejects.toThrow('send failed');
    list = swarm.swarmStore.getState().messagesByAgent.a1;
    expect(list.map((message) => message.id)).toEqual(['m-real']);
    expect(swarm.swarmStore.getState().error).toBe('send failed');
  });

  it('sendMessage labels an all-agents broadcast and forwards to_agent_id all', async () => {
    emitEvent({ type: 'swarm_updated', swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']), agents: [agent({ id: 'a1', status: 'idle' })] });
    let resolveSend: (value: unknown) => void = () => {};
    invokeMock.mockReturnValueOnce(new Promise((resolve) => { resolveSend = resolve; }));
    const pending = swarm.swarmActions.sendMessage('sw-1', 'everyone listen', { toAgentId: 'all' });
    const optimistic = Object.values(swarm.swarmStore.getState().messagesByAgent).flat();
    expect(optimistic.some((message) => message.kind === 'broadcast' && message.content === 'everyone listen')).toBe(true);
    resolveSend({ id: 'm-all', swarmId: 'sw-1', fromAgentId: 'user', toAgentId: 'all', kind: 'broadcast', content: 'everyone listen', createdAt: '2026-01-01T00:00:05Z' });
    await pending;
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_send', {
      swarm_id: 'sw-1',
      from_agent_id: null,
      to_agent_id: 'all',
      content: 'everyone listen',
    });
  });

  it('refreshSwarm fetches the agents and messages without a graph RPC', async () => {
    invokeMock.mockImplementation((command: string) => {
      if (command === 'swarm_get') {
        return Promise.resolve({
          swarm: { ...swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']), title: 'Squad' },
          agents: [agent({ id: 'a1', name: 'Lead', status: 'running' })],
          messages: [{ id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: 'a1', kind: 'assistant', content: 'hi', createdAt: '2026-01-01T00:00:01Z' }],
        });
      }
      return Promise.resolve({});
    });
    await swarm.swarmActions.refreshSwarm('sw-1');
    const state = swarm.swarmStore.getState();
    expect(state.agents.a1.name).toBe('Lead');
    expect(state.graphBySwarm['sw-1'].nodes).toHaveLength(1);
    expect(state.messagesByAgent.a1[0].content).toBe('hi');
    expect(swarm.selectSwarmAgents('sw-1')(state)).toHaveLength(1);
    expect(invokeMock.mock.calls.some(([command]) => command === 'swarm_graph')).toBe(false);
  });

  it('abortSwarm marks running agents aborted and rolls back on failure', async () => {
    emitEvent({ type: 'swarm_updated', swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']), agents: [agent({ id: 'a1', status: 'running' })] });
    invokeMock.mockResolvedValueOnce({});
    await swarm.swarmActions.abortSwarm('sw-1');
    expect(swarm.swarmStore.getState().agents.a1.status).toBe('aborted');
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('aborted');

    emitEvent({ type: 'swarm_updated', swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']), agents: [agent({ id: 'a1', status: 'running' })] });
    invokeMock.mockRejectedValueOnce(new Error('abort failed'));
    await expect(swarm.swarmActions.abortSwarm('sw-1')).rejects.toThrow('abort failed');
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('running');
  });

  it('selectAgent updates the active group and agent', () => {
    swarm.swarmActions.selectAgent('sw-9', 'a9');
    const state = swarm.swarmStore.getState();
    expect(state.activeSwarmId).toBe('sw-9');
    expect(state.activeAgentId).toBe('a9');
  });

  it('swarm_updated event merges agents and rebuilds the graph', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1', 'a2']),
      agents: [
        agent({ id: 'a1', name: 'Lead', status: 'running' }),
        agent({ id: 'a2', parentAgentId: 'a1', sessionId: 'sess-2', name: 'Helper', role: 'worker', status: 'idle', depth: 1 }),
      ],
    });
    const state = swarm.swarmStore.getState();
    expect(state.swarms['sw-1'].title).toBe('sw-1');
    expect(Object.keys(state.agents).sort()).toEqual(['a1', 'a2']);
    expect(state.agents.a2.parentAgentId).toBe('a1');
    expect(state.graphBySwarm['sw-1'].nodes).toHaveLength(2);
    expect(state.graphBySwarm['sw-1'].edges).toEqual([{ from: 'a1', to: 'a2' }]);
    expect(state.activeSwarmId).toBe('sw-1');
    expect(state.activeAgentId).toBe('a1');
  });

  it('swarm_updated without a swarm record groups agents by their parent session', () => {
    emitEvent({
      type: 'swarm_updated',
      parent_session_id: 'parent-sess',
      agents: [agent({ id: 'a7', swarmId: '', parentSessionId: 'parent-sess', parentAgentId: null, name: 'Scout', sessionId: 'child-sess', status: 'running' })],
    } as unknown as ServerEvent);
    const state = swarm.swarmStore.getState();
    expect(state.agents.a7.name).toBe('Scout');
    expect(state.agents.a7.sessionId).toBe('child-sess');
    expect(swarm.selectSwarmAgents('parent-sess')(state).map((entry) => entry.id)).toEqual(['a7']);
  });

  it('single-agent swarm_updated promotes group status to done only when every known agent is done', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: { ...swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1', 'a2']), status: 'running' },
      agents: [
        agent({ id: 'a1', name: 'Lead', status: 'running' }),
        agent({ id: 'a2', parentAgentId: 'a1', name: 'Helper', status: 'running' }),
      ],
    });
    emitEvent({ type: 'swarm_updated', swarm_id: 'sw-1', agent_id: 'a1', status: 'done', agent: { id: 'a1', swarmId: 'sw-1', name: 'Lead', status: 'done' } } as unknown as ServerEvent);
    expect(swarm.swarmStore.getState().agents.a1.status).toBe('done');
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('running');
    emitEvent({ type: 'swarm_updated', swarm_id: 'sw-1', agent_id: 'a2', status: 'done', agent: { id: 'a2', swarmId: 'sw-1', name: 'Helper', status: 'done' } } as unknown as ServerEvent);
    expect(swarm.swarmStore.getState().agents.a2.status).toBe('done');
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('done');
  });

  it('swarm_agent_event appends a message, updates status and lastMessage', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']),
      agents: [agent({ id: 'a1', name: 'Lead', status: 'running' })],
    });
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      status: 'running',
      message: { id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'working on it', createdAt: '2026-01-01T00:00:01Z' },
    } as unknown as ServerEvent);
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      status: 'done',
      message: { id: 'm2', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'finished', createdAt: '2026-01-01T00:00:02Z' },
    } as unknown as ServerEvent);
    const state = swarm.swarmStore.getState();
    expect(state.agents.a1.status).toBe('done');
    expect(state.agents.a1.lastMessage).toBe('finished');
    const messages = swarm.selectAgentMessages('a1')(state);
    expect(messages.map((message) => message.id)).toEqual(['m1', 'm2']);
    expect(messages[1].content).toBe('finished');
    expect(state.swarms['sw-1'].status).toBe('done');
  });

  it('swarm_agent_event ignores duplicate message ids', () => {
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      message: { id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'once', createdAt: '2026-01-01T00:00:01Z' },
    } as unknown as ServerEvent);
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      message: { id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'once', createdAt: '2026-01-01T00:00:01Z' },
    } as unknown as ServerEvent);
    expect(swarm.selectAgentMessages('a1')(swarm.swarmStore.getState())).toHaveLength(1);
  });

  it('child report to its parent is archived under the parent agent', () => {
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'child',
      message: { id: 'rep-1', swarmId: 'sw-1', fromAgentId: 'child', toAgentId: 'parent', kind: 'system', content: 'Agent child finished: findings', createdAt: '2026-01-01T00:00:06Z' },
    } as unknown as ServerEvent);
    const state = swarm.swarmStore.getState();
    expect(swarm.selectAgentMessages('parent')(state).map((message) => message.id)).toEqual(['rep-1']);
    expect(swarm.selectAgentMessages('child')(state)).toEqual([]);
  });

  it('swarm_agent_message and swarm_message events deliver to the target agent list', () => {
    emitEvent({
      type: 'swarm_agent_message',
      swarmId: 'sw-1',
      agentId: 'a2',
      message: { id: 'm9', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: 'a2', kind: 'user', content: 'please check', createdAt: '2026-01-01T00:00:03Z' },
    } as unknown as ServerEvent);
    emitEvent({
      type: 'swarm_message',
      parentSessionId: 'sw-1',
      message: { id: 'm10', swarmId: 'sw-1', fromAgentId: 'a2', toAgentId: 'a1', kind: 'user', content: 'on it', createdAt: '2026-01-01T00:00:04Z' },
    } as unknown as ServerEvent);
    const state = swarm.swarmStore.getState();
    expect(swarm.selectAgentMessages('a2')(state).map((message) => message.id)).toEqual(['m9']);
    expect(swarm.selectAgentMessages('a1')(state).map((message) => message.id)).toEqual(['m10']);
  });

  it('selectors filter agents by group and default missing messages to empty', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1', 'a2']),
      agents: [
        agent({ id: 'a1', name: 'Lead', status: 'running' }),
        agent({ id: 'a2', swarmId: 'sw-2', name: 'Other', status: 'idle' }),
      ],
    });
    expect(swarm.selectSwarmAgents('sw-1')(swarm.swarmStore.getState()).map((entry) => entry.id)).toEqual(['a1']);
    expect(swarm.selectAgentMessages('nobody')(swarm.swarmStore.getState())).toEqual([]);
  });

  it('resetSwarmStore clears agents, messages and groups', () => {
    emitEvent({ type: 'swarm_updated', swarm: swarmRecord('sw-1', '2026-01-01T00:00:00Z', ['a1']), agents: [agent({ id: 'a1' })] });
    swarm.swarmActions.resetSwarmStore();
    const state = swarm.swarmStore.getState();
    expect(state.agents).toEqual({});
    expect(state.swarms).toEqual({});
    expect(state.messagesByAgent).toEqual({});
    expect(state.activeSwarmId).toBeNull();
  });
});
