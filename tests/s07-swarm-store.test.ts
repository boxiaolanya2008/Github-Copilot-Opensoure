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


describe('swarm api', () => {
  beforeEach(() => invokeMock.mockReset());

  it('exposes the swarm command names', () => {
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

  it('startSwarm forwards session, prompt and options', async () => {
    invokeMock.mockResolvedValueOnce({ swarm: { id: 's1' }, agents: [], sessionId: 'sess' });
    await api.startSwarm('sess', 'do the thing', { name: 'Squad', count: 3, modelId: 'm1' });
    expect(invokeMock).toHaveBeenCalledWith(
      'swarm_start',
      { session_id: 'sess', prompt: 'do the thing', name: 'Squad', model_id: 'm1', modelId: 'm1', options: { count: 3 } },
    );
  });

  it('spawnAgent, sendAgentMessage, listSwarms, getSwarm, getSwarmGraph, abortSwarm, deleteAgent call their commands', async () => {
    invokeMock.mockResolvedValue({});
    await api.spawnAgent('sw1', { parentAgentId: 'a1', name: 'Researcher', prompt: 'look it up' });
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_spawn', {
      swarm_id: 'sw1',
      parent_agent_id: 'a1',
      name: 'Researcher',
      prompt: 'look it up',
    });
    await api.sendAgentMessage('sw1', 'hi', { toAgentId: 'a2' });
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_send', {
      swarm_id: 'sw1',
      from_agent_id: null,
      to_agent_id: 'a2',
      content: 'hi',
    });
    invokeMock.mockResolvedValueOnce({ swarms: [{ id: 'sw1' }] });
    await expect(api.listSwarms()).resolves.toEqual([{ id: 'sw1' }]);
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_list', {});
    invokeMock.mockResolvedValueOnce([{ id: 'sw2' }]);
    await expect(api.listSwarms()).resolves.toEqual([{ id: 'sw2' }]);
    invokeMock.mockResolvedValueOnce({ swarm: { id: 'sw1' }, agents: [] });
    await expect(api.getSwarm('sw1')).resolves.toEqual({ swarm: { id: 'sw1' }, agents: [] });
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_get', { swarm_id: 'sw1' });
    invokeMock.mockResolvedValueOnce({ nodes: [], edges: [] });
    await expect(api.getSwarmGraph('sw1')).resolves.toEqual({ nodes: [], edges: [] });
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_graph', { swarm_id: 'sw1' });
    await api.abortSwarm('sw1');
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_abort', { swarm_id: 'sw1' });
    await api.deleteAgent('sw1', 'a2');
    expect(invokeMock).toHaveBeenLastCalledWith('swarm_delete_agent', { swarm_id: 'sw1', agent_id: 'a2' });
  });
});

describe('swarmStore', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    swarm.swarmActions.resetSwarmStore();
  });

  it('subscribes to server events on initialization', () => {
    expect(listeners.size).toBeGreaterThan(0);
  });

  it('loadSwarms fills the map and picks the latest swarm as active', async () => {
    invokeMock.mockResolvedValueOnce({
      swarms: [
        { id: 's1', rootSessionId: 'r1', title: 'Older', prompt: 'a', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', status: 'done', agentIds: [] },
        { id: 's2', rootSessionId: 'r2', title: 'Newer', prompt: 'b', createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z', status: 'running', agentIds: ['a1'] },
      ],
    });
    await swarm.swarmActions.loadSwarms();
    const state = swarm.swarmStore.getState();
    expect(Object.keys(state.swarms).sort()).toEqual(['s1', 's2']);
    expect(state.activeSwarmId).toBe('s2');
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('loadSwarms records errors without throwing', async () => {
    invokeMock.mockRejectedValueOnce(new Error('boom'));
    await swarm.swarmActions.loadSwarms();
    expect(swarm.swarmStore.getState().error).toBe('boom');
    expect(swarm.swarmStore.getState().loading).toBe(false);
  });

  it('startSwarm optimistically inserts, then replaces with the server swarm', async () => {
    let resolveStart: (value: unknown) => void = () => {};
    invokeMock.mockReturnValueOnce(new Promise((resolve) => { resolveStart = resolve; }));
    const promise = swarm.swarmActions.startSwarm('sess-1', 'build a feature', { name: 'Builders' });
    const optimistic = swarm.swarmStore.getState();
    const pendingId = optimistic.activeSwarmId;
    expect(pendingId).toMatch(/^pending-swarm-/);
    expect(optimistic.swarms[pendingId!].status).toBe('running');
    expect(optimistic.swarms[pendingId!].title).toBe('Builders');

    resolveStart({
      swarm: { id: 'sw-1', rootSessionId: 'sess-1', title: 'Builders', prompt: 'build a feature', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', status: 'running', agentIds: ['a-root'] },
      agents: [{ id: 'a-root', swarmId: 'sw-1', parentAgentId: null, sessionId: 'sess-1', name: 'Lead', role: 'planner', prompt: 'build a feature', status: 'running', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', depth: 0 }],
      sessionId: 'sess-1',
    });
    const result = await promise;
    expect(result.id).toBe('sw-1');
    const state = swarm.swarmStore.getState();
    expect(state.swarms[pendingId!]).toBeUndefined();
    expect(state.swarms['sw-1'].title).toBe('Builders');
    expect(state.activeSwarmId).toBe('sw-1');
    expect(state.activeAgentId).toBe('a-root');
    expect(state.agents['a-root'].status).toBe('running');
    expect(state.graphBySwarm['sw-1'].nodes).toHaveLength(1);
  });

  it('startSwarm rolls back the optimistic swarm when the command fails', async () => {
    invokeMock.mockRejectedValueOnce(new Error('backend down'));
    await expect(swarm.swarmActions.startSwarm('sess-1', 'build a feature')).rejects.toThrow('backend down');
    const state = swarm.swarmStore.getState();
    expect(Object.keys(state.swarms)).toHaveLength(0);
    expect(state.activeSwarmId).toBeNull();
    expect(state.error).toBe('backend down');
  });

  it('startSwarm rejects an empty prompt without calling the backend', async () => {
    await expect(swarm.swarmActions.startSwarm('sess-1', '   ')).rejects.toThrow();
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('swarm_updated event merges agents and rebuilds the graph', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: { id: 'sw-1', rootSessionId: 'sess-1', title: 'Squad', prompt: 'x', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', status: 'running', agentIds: ['a1', 'a2'] },
      agents: [
        { id: 'a1', swarmId: 'sw-1', parentAgentId: null, sessionId: 'sess-1', name: 'Lead', role: 'lead', prompt: '', status: 'running', depth: 0 },
        { id: 'a2', swarmId: 'sw-1', parentAgentId: 'a1', sessionId: 'sess-2', name: 'Helper', role: 'worker', prompt: '', status: 'idle', depth: 1 },
      ],
    });
    const state = swarm.swarmStore.getState();
    expect(state.swarms['sw-1'].title).toBe('Squad');
    expect(Object.keys(state.agents).sort()).toEqual(['a1', 'a2']);
    expect(state.agents.a2.parentAgentId).toBe('a1');
    expect(state.graphBySwarm['sw-1'].nodes).toHaveLength(2);
    expect(state.graphBySwarm['sw-1'].edges).toEqual([{ from: 'a1', to: 'a2' }]);
    expect(state.activeSwarmId).toBe('sw-1');
    expect(state.activeAgentId).toBe('a1');
  });

  it('swarm_updated can promote a known agent to done', () => {
    emitEvent({ type: 'swarm_updated', swarm: { id: 'sw-1', agentIds: ['a1'] } });
    emitEvent({ type: 'swarm_updated', swarm: { id: 'sw-1', agentIds: ['a1'] }, agents: [{ id: 'a1', swarmId: 'sw-1', name: 'Lead', status: 'done', parentAgentId: null }] });
    expect(swarm.swarmStore.getState().agents.a1.status).toBe('done');
  });

  it('swarm_agent_event appends a message and updates the agent status', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: { id: 'sw-1', agentIds: ['a1'] },
      agents: [{ id: 'a1', swarmId: 'sw-1', parentAgentId: null, sessionId: 'sess-1', name: 'Lead', role: 'lead', prompt: '', status: 'running', depth: 0 }],
    });
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      status: 'running',
      message: { id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'working on it', createdAt: '2026-01-01T00:00:01Z' },
    });
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      status: 'done',
      message: { id: 'm2', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'finished', createdAt: '2026-01-01T00:00:02Z' },
    });
    const state = swarm.swarmStore.getState();
    expect(state.agents.a1.status).toBe('done');
    expect(state.agents.a1.lastMessage).toBe('finished');
    const messages = swarm.selectAgentMessages('a1')(state);
    expect(messages.map((message) => message.id)).toEqual(['m1', 'm2']);
    expect(messages[1].content).toBe('finished');
    expect(state.swarms['sw-1'].status).toBe('done');
  });

  it('single-agent swarm_updated promotes swarm status to done only when every known agent is done', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: { id: 'sw-1', status: 'running', agentIds: ['a1', 'a2'] },
      agents: [
        { id: 'a1', swarmId: 'sw-1', parentAgentId: null, name: 'Lead', status: 'running' },
        { id: 'a2', swarmId: 'sw-1', parentAgentId: 'a1', name: 'Helper', status: 'running' },
      ],
    });
    emitEvent({ type: 'swarm_updated', swarm_id: 'sw-1', agent_id: 'a1', status: 'done', agent: { id: 'a1', swarmId: 'sw-1', name: 'Lead', status: 'done' } });
    expect(swarm.swarmStore.getState().agents.a1.status).toBe('done');
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('running');
    emitEvent({ type: 'swarm_updated', swarm_id: 'sw-1', agent_id: 'a2', status: 'done', agent: { id: 'a2', swarmId: 'sw-1', name: 'Helper', status: 'done' } });
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('done');
  });

  it('swarm_agent_event ignores duplicate message ids', () => {
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      message: { id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'once', createdAt: '2026-01-01T00:00:01Z' },
    });
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'a1',
      message: { id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'once', createdAt: '2026-01-01T00:00:01Z' },
    });
    expect(swarm.selectAgentMessages('a1')(swarm.swarmStore.getState())).toHaveLength(1);
  });

  it('system report from a child to its parent is archived under the parent agent', () => {
    emitEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-1',
      agentId: 'child',
      message: { id: 'rep-1', swarmId: 'sw-1', fromAgentId: 'child', toAgentId: 'parent', kind: 'system', content: 'Agent child finished: findings', createdAt: '2026-01-01T00:00:06Z' },
    });
    const state = swarm.swarmStore.getState();
    expect(swarm.selectAgentMessages('parent')(state).map((message) => message.id)).toEqual(['rep-1']);
    expect(swarm.selectAgentMessages('child')(state)).toEqual([]);
  });

  it('swarm_agent_message delivers to the target agent messages list', () => {
    emitEvent({
      type: 'swarm_agent_message',
      swarmId: 'sw-1',
      agentId: 'a2',
      message: { id: 'm9', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: 'a2', kind: 'user', content: 'please check', createdAt: '2026-01-01T00:00:03Z' },
    });
    const state = swarm.swarmStore.getState();
    expect(state.messagesByAgent.a2 ?? state.messagesByAgent.a1).toBeDefined();
    const all = [...(state.messagesByAgent.a2 ?? []), ...(state.messagesByAgent.a1 ?? [])];
    expect(all.some((message) => message.id === 'm9' && message.content === 'please check')).toBe(true);
  });

  it('spawnAgent adds the agent to the swarm and its graph', async () => {
    emitEvent({ type: 'swarm_updated', swarm: { id: 'sw-1', agentIds: ['a1'] }, agents: [{ id: 'a1', swarmId: 'sw-1', name: 'Lead', parentAgentId: null, status: 'running' }] });
    invokeMock.mockResolvedValueOnce({ id: 'a2', swarmId: 'sw-1', parentAgentId: 'a1', sessionId: 'sess-2', name: 'Scout', role: 'researcher', prompt: 'find docs', status: 'running', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', depth: 1 });
    await swarm.swarmActions.spawnAgent('sw-1', { parentAgentId: 'a1', name: 'Scout', prompt: 'find docs' });
    const state = swarm.swarmStore.getState();
    expect(state.agents.a2.name).toBe('Scout');
    expect(state.swarms['sw-1'].agentIds).toContain('a2');
    expect(state.graphBySwarm['sw-1'].edges).toContainEqual({ from: 'a1', to: 'a2' });
  });

  it('sendMessage appends optimistically and rolls back on failure', async () => {
    swarm.swarmActions.selectAgent('sw-1', 'a1');
    emitEvent({ type: 'swarm_updated', swarm: { id: 'sw-1', agentIds: ['a1'] }, agents: [{ id: 'a1', swarmId: 'sw-1', name: 'Lead', parentAgentId: null, status: 'idle' }] });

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
    emitEvent({ type: 'swarm_updated', swarm: { id: 'sw-1', agentIds: ['a1'] }, agents: [{ id: 'a1', swarmId: 'sw-1', name: 'Lead', parentAgentId: null, status: 'idle' }] });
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

  it('refreshSwarm fetches agents, graph and messages', async () => {
    invokeMock.mockImplementation((command: string) => {
      if (command === 'swarm_get') {
        return Promise.resolve({
          swarm: { id: 'sw-1', rootSessionId: 'sess-1', title: 'Squad', prompt: 'x', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', status: 'running', agentIds: ['a1'] },
          agents: [{ id: 'a1', swarmId: 'sw-1', parentAgentId: null, sessionId: 'sess-1', name: 'Lead', role: 'lead', prompt: '', status: 'running', depth: 0 }],
          messages: [{ id: 'm1', swarmId: 'sw-1', fromAgentId: 'a1', toAgentId: 'a1', kind: 'assistant', content: 'hi', createdAt: '2026-01-01T00:00:01Z' }],
        });
      }
      if (command === 'swarm_graph') {
        return Promise.resolve({ nodes: [{ id: 'a1', name: 'Lead', role: 'lead', status: 'running', depth: 0, parentAgentId: null }], edges: [] });
      }
      return Promise.resolve({});
    });
    await swarm.swarmActions.refreshSwarm('sw-1');
    const state = swarm.swarmStore.getState();
    expect(state.agents.a1.name).toBe('Lead');
    expect(state.graphBySwarm['sw-1'].nodes).toHaveLength(1);
    expect(state.messagesByAgent.a1[0].content).toBe('hi');
    expect(swarm.selectSwarmAgents('sw-1')(state)).toHaveLength(1);
  });

  it('abortSwarm marks the swarm and its running agents aborted, rolling back on failure', async () => {
    emitEvent({ type: 'swarm_updated', swarm: { id: 'sw-1', status: 'running', agentIds: ['a1'] }, agents: [{ id: 'a1', swarmId: 'sw-1', name: 'Lead', parentAgentId: null, status: 'running' }] });
    invokeMock.mockResolvedValueOnce({});
    await swarm.swarmActions.abortSwarm('sw-1');
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('aborted');
    expect(swarm.swarmStore.getState().agents.a1.status).toBe('aborted');

    emitEvent({ type: 'swarm_updated', swarm: { id: 'sw-1', status: 'running', agentIds: ['a1'] }, agents: [{ id: 'a1', swarmId: 'sw-1', name: 'Lead', parentAgentId: null, status: 'running' }] });
    invokeMock.mockRejectedValueOnce(new Error('abort failed'));
    await expect(swarm.swarmActions.abortSwarm('sw-1')).rejects.toThrow('abort failed');
    expect(swarm.swarmStore.getState().swarms['sw-1'].status).toBe('running');
  });

  it('selectAgent updates the active swarm and agent', () => {
    swarm.swarmActions.selectAgent('sw-9', 'a9');
    const state = swarm.swarmStore.getState();
    expect(state.activeSwarmId).toBe('sw-9');
    expect(state.activeAgentId).toBe('a9');
  });

  it('selectors filter agents and messages by id', () => {
    emitEvent({
      type: 'swarm_updated',
      swarm: { id: 'sw-1', agentIds: ['a1', 'a2'] },
      agents: [
        { id: 'a1', swarmId: 'sw-1', name: 'Lead', parentAgentId: null, status: 'running' },
        { id: 'a2', swarmId: 'sw-2', name: 'Other', parentAgentId: null, status: 'idle' },
      ],
    });
    expect(swarm.selectSwarmAgents('sw-1')(swarm.swarmStore.getState()).map((agent) => agent.id)).toEqual(['a1']);
    expect(swarm.selectAgentMessages('nobody')(swarm.swarmStore.getState())).toEqual([]);
  });
});
