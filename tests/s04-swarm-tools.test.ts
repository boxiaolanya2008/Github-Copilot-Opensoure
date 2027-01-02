import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FALLBACK_TOOL_DEFINITIONS,
  executeFallbackTool,
  type ToolContext,
} from '../backend/src/engine/toolsFallback';
import {
  SWARM_TOOL_NAMES,
  createSwarmToolExecutor,
  executeSwarmTool,
  setSwarmToolHandler,
  type SwarmAgentView,
  type SwarmManagerLike,
} from '../backend/src/engine/swarmTools';

const EXPECTED_SWARM_TOOLS = [
  'spawn_subagent',
  'send_agent_message',
  'list_agents',
  'wait_agent',
  'cancel_agent',
] as const;

interface FakeAgent extends SwarmAgentView {
  id: string;
  name: string;
  role: string;
  status: string;
  sessionId: string;
}

function createFakeManager() {
  const agents = new Map<string, FakeAgent>();
  const spawned: unknown[] = [];
  const sent: unknown[] = [];
  const cancelled: string[] = [];
  let counter = 0;

  const manager: SwarmManagerLike = {
    spawnAgent(input) {
      spawned.push(input);
      counter += 1;
      const id = `agent_${counter}`;
      const agent: FakeAgent = {
        id,
        name: input.name,
        role: input.role ?? 'worker',
        status: 'running',
        sessionId: `sess_child_${counter}`,
        ...(input.modelId ? { modelId: input.modelId } : {}),
      };
      agents.set(id, agent);
      return agent;
    },
    sendMessage(input) {
      sent.push(input);
      return { ok: true };
    },
    listAgents() {
      return [...agents.values()];
    },
    getAgent(agentId) {
      return agents.get(agentId);
    },
    cancelAgent(agentId) {
      cancelled.push(agentId);
      const agent = agents.get(agentId);
      if (agent) agent.status = 'aborted';
      return { ok: true };
    },
  };

  return { manager, agents, spawned, sent, cancelled };
}

describe('S04 swarm tool definitions', () => {
  it('exposes the five swarm tools in FALLBACK_TOOL_DEFINITIONS', () => {
    const names = FALLBACK_TOOL_DEFINITIONS.map((definition) => definition.name);
    for (const tool of EXPECTED_SWARM_TOOLS) expect(names).toContain(tool);
    expect([...SWARM_TOOL_NAMES]).toEqual([...EXPECTED_SWARM_TOOLS]);
  });

  it('declares required parameters for spawn_subagent, send_agent_message, wait_agent and cancel_agent', () => {
    const byName = new Map(FALLBACK_TOOL_DEFINITIONS.map((definition) => [definition.name, definition]));
    const spawn = byName.get('spawn_subagent');
    expect(spawn?.parameters).toMatchObject({
      properties: { name: expect.any(Object), role: expect.any(Object), prompt: expect.any(Object), model_id: expect.any(Object) },
      required: ['name', 'prompt'],
    });
    const send = byName.get('send_agent_message');
    expect(send?.parameters).toMatchObject({ required: ['agent_id', 'message'] });
    const wait = byName.get('wait_agent');
    expect(wait?.parameters).toMatchObject({
      properties: { agent_id: expect.any(Object), timeout_ms: expect.any(Object) },
      required: ['agent_id'],
    });
    const cancel = byName.get('cancel_agent');
    expect(cancel?.parameters).toMatchObject({ required: ['agent_id'] });
    const list = byName.get('list_agents');
    expect(list?.parameters).toMatchObject({ type: 'object', properties: {} });
  });

  it('exposes the five swarm tools in TOOL_DEFINITIONS and TOOL_SPECS (agent/tools.ts)', async () => {
    const tools = await import('../backend/src/agent/tools');
    expect([...tools.TOOL_NAMES]).toEqual(expect.arrayContaining([...EXPECTED_SWARM_TOOLS]));
    const openAiNames = tools.TOOL_DEFINITIONS.map((definition) => definition.function.name);
    const anthropicNames = tools.ANTHROPIC_TOOL_DEFINITIONS.map((definition) => definition.name);
    for (const tool of EXPECTED_SWARM_TOOLS) {
      expect(openAiNames).toContain(tool);
      expect(anthropicNames).toContain(tool);
    }
    const source = await import('node:fs').then((fs) =>
      fs.readFileSync(new URL('../backend/src/agent/tools.ts', import.meta.url), 'utf8'),
    );
    const specNames = [...source.matchAll(/name:\s*'([a-z_]+)'/g)].map((match) => match[1]);
    for (const tool of EXPECTED_SWARM_TOOLS) expect(specNames).toContain(tool);
  });
});

describe('S04 swarm tool executor', () => {
  it('runs spawn_subagent and returns the spawned agent text', async () => {
    const fake = createFakeManager();
    const executor = createSwarmToolExecutor(fake.manager);
    const result = await executor.execute('spawn_subagent', {
      name: 'researcher',
      role: 'researcher',
      prompt: 'Read the docs',
      model_id: 'gpt-test',
    });
    expect(result.ok).toBe(true);
    expect(result.content).toBe('Spawned agent researcher (agent_1) session=sess_child_1');
    expect(fake.spawned[0]).toMatchObject({ name: 'researcher', role: 'researcher', prompt: 'Read the docs', modelId: 'gpt-test' });
  });

  it('runs send_agent_message, list_agents, wait_agent and cancel_agent', async () => {
    const fake = createFakeManager();
    const executor = createSwarmToolExecutor(fake.manager);
    await executor.execute('spawn_subagent', { name: 'builder', prompt: 'Build' });

    const sent = await executor.execute('send_agent_message', { agent_id: 'agent_1', message: 'Focus on tests' });
    expect(sent).toMatchObject({ ok: true, content: 'Sent message to agent agent_1' });
    expect(fake.sent[0]).toMatchObject({ agentId: 'agent_1', message: 'Focus on tests' });

    const listed = await executor.execute('list_agents', {});
    expect(listed.ok).toBe(true);
    expect(listed.content).toContain('builder (agent_1)');
    expect(listed.content).toContain('status=running');

    fake.agents.get('agent_1')!.status = 'done';
    const waited = await executor.execute('wait_agent', { agent_id: 'agent_1', timeout_ms: 50 });
    expect(waited.ok).toBe(true);
    expect(waited.content).toContain('status=done');

    const cancelled = await executor.execute('cancel_agent', { agent_id: 'agent_1' });
    expect(cancelled).toMatchObject({ ok: true, content: 'Cancelled agent agent_1' });
    expect(fake.cancelled).toEqual(['agent_1']);
  });

  it('waits until the agent becomes terminal and reports timeout when it stays running', async () => {
    const fake = createFakeManager();
    const executor = createSwarmToolExecutor(fake.manager);
    await executor.execute('spawn_subagent', { name: 'slow', prompt: 'Work' });

    const timedOut = await executor.execute('wait_agent', { agent_id: 'agent_1', timeout_ms: 0 });
    expect(timedOut.ok).toBe(true);
    expect(timedOut.content).toContain('still running');
    expect(timedOut.metadata).toMatchObject({ timedOut: true });

    setTimeout(() => {
      fake.agents.get('agent_1')!.status = 'done';
    }, 30);
    const finished = await executor.execute('wait_agent', { agent_id: 'agent_1', timeout_ms: 1000 });
    expect(finished.ok).toBe(true);
    expect(finished.content).toContain('status=done');
  });

  it('returns ok:false with a message when required arguments are missing', async () => {
    const fake = createFakeManager();
    const executor = createSwarmToolExecutor(fake.manager);
    const spawnMissingName = await executor.execute('spawn_subagent', { prompt: 'x' });
    expect(spawnMissingName.ok).toBe(false);
    expect(spawnMissingName.error).toContain('name');
    const spawnMissingPrompt = await executor.execute('spawn_subagent', { name: 'x' });
    expect(spawnMissingPrompt.ok).toBe(false);
    expect(spawnMissingPrompt.error).toContain('prompt');
    const sendMissing = await executor.execute('send_agent_message', { agent_id: 'agent_1' });
    expect(sendMissing.ok).toBe(false);
    expect(sendMissing.error).toContain('message');
    const sendMissingId = await executor.execute('send_agent_message', { message: 'hi' });
    expect(sendMissingId.ok).toBe(false);
    expect(sendMissingId.error).toContain('agent_id');
    const waitMissing = await executor.execute('wait_agent', {});
    expect(waitMissing.ok).toBe(false);
    expect(waitMissing.error).toContain('agent_id');
    const cancelMissing = await executor.execute('cancel_agent', {});
    expect(cancelMissing.ok).toBe(false);
    expect(cancelMissing.error).toContain('agent_id');
  });

  it('returns a clear error when no swarm manager is attached', async () => {
    const executor = createSwarmToolExecutor(null);
    const result = await executor.execute('list_agents', {});
    expect(result.ok).toBe(false);
    expect(result.error).toContain('no swarm manager');
    const fallback = await executeFallbackTool('list_agents', {}, {});
    expect(fallback.ok).toBe(false);
    expect(fallback.error).toContain('no swarm manager');
  });

  it('reports unknown agents in wait_agent', async () => {
    const fake = createFakeManager();
    const executor = createSwarmToolExecutor(fake.manager);
    const result = await executor.execute('wait_agent', { agent_id: 'missing', timeout_ms: 10 });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Unknown agent');
  });

  it('routes swarm tools through executeFallbackTool and the registered global handler', async () => {
    const fake = createFakeManager();
    const context: ToolContext = {};
    setSwarmToolHandler(createSwarmToolExecutor(fake.manager));
    try {
      const spawned = await executeFallbackTool('spawn_subagent', { name: 'helper', prompt: 'do it' }, context);
      expect(spawned.ok).toBe(true);
      expect(spawned.content).toBe('Spawned agent helper (agent_1) session=sess_child_1');
      const listed = await executeFallbackTool('list_agents', {}, {});
      expect(listed.ok).toBe(true);
      expect(listed.content).toContain('helper (agent_1)');
    } finally {
      setSwarmToolHandler(null);
    }
  });

  it('routes swarm tools through agent/tools executeTool without a workspace', async () => {
    const fake = createFakeManager();
    const tools = await import('../backend/src/agent/tools');
    const handler = createSwarmToolExecutor(fake.manager);
    const spawned = await tools.executeTool('spawn_subagent', { name: 'solo', prompt: 'task' }, { swarmHandler: handler });
    expect(spawned.ok).toBe(true);
    expect(spawned.output).toBe('Spawned agent solo (agent_1) session=sess_child_1');
    const listed = await tools.executeTool('list_agents', {}, { swarmHandler: handler });
    expect(listed.ok).toBe(true);
    expect(listed.output).toContain('solo (agent_1)');
    const missing = await tools.executeTool('spawn_subagent', { name: 'x' }, { swarmHandler: handler });
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain('prompt');
  });

  it('supports the positional SwarmManager call shape (spawnAgent(swarmId, options), sendMessage(swarmId, from, to, content), abortAgent(agentId))', async () => {
    const agents = new Map<string, FakeAgent>();
    const spawnCalls: unknown[][] = [];
    const sendCalls: unknown[][] = [];
    const abortCalls: string[] = [];
    let counter = 0;
    const positional = {
      spawnAgent(swarmId: string, options: { parentAgentId?: string | null; name: string; role?: string; prompt: string; modelId?: string }) {
        spawnCalls.push([swarmId, options]);
        counter += 1;
        const agent: FakeAgent & { swarmId: string; parentAgentId: string | null } = {
          id: `agent_${counter}`,
          name: options.name,
          role: options.role ?? 'worker',
          status: 'running',
          sessionId: `sess_child_${counter}`,
          swarmId,
          parentAgentId: options.parentAgentId ?? null,
        };
        agents.set(agent.id, agent);
        return agent;
      },
      sendMessage(swarmId: string, fromAgentId: string | null, toAgentId: string | null, content: string) {
        sendCalls.push([swarmId, fromAgentId, toAgentId, content]);
        return { ok: true };
      },
      listAgents(swarmId?: string) {
        return [...agents.values()].filter((agent) => (agent as unknown as { swarmId: string }).swarmId === swarmId);
      },
      getAgent(agentId: string) {
        return agents.get(agentId);
      },
      abortAgent(agentId: string) {
        abortCalls.push(agentId);
        return true;
      },
    };
    const executor = createSwarmToolExecutor(positional);
    const scope = { swarm: { swarmId: 'swarm_7', parentAgentId: 'agent_root' } };

    const spawned = await executor.execute('spawn_subagent', { name: 'coder', role: 'implementer', prompt: 'Write tests' }, scope);
    expect(spawned.ok).toBe(true);
    expect(spawned.content).toBe('Spawned agent coder (agent_1) session=sess_child_1');
    expect(spawnCalls[0]).toEqual(['swarm_7', { parentAgentId: 'agent_root', name: 'coder', role: 'implementer', prompt: 'Write tests' }]);

    const sent = await executor.execute('send_agent_message', { agent_id: 'agent_1', message: 'Focus on edge cases' }, scope);
    expect(sent.ok).toBe(true);
    expect(sendCalls[0]).toEqual(['swarm_7', 'agent_root', 'agent_1', 'Focus on edge cases']);

    const listed = await executor.execute('list_agents', {}, scope);
    expect(listed.ok).toBe(true);
    expect(listed.content).toContain('coder (agent_1)');

    const cancelled = await executor.execute('cancel_agent', { agent_id: 'agent_1' }, scope);
    expect(cancelled.ok).toBe(true);
    expect(abortCalls).toEqual(['agent_1']);
  });

  it('reports a clear error when a positional manager has no session context to spawn into', async () => {
    const positional = {
      spawnAgent(_groupId: string, _options: unknown) {
        throw new Error('Swarm not found');
      },
      sendMessage() {
        return { ok: true };
      },
      listAgents() {
        return [];
      },
    };
    const executor = createSwarmToolExecutor(positional);
    const result = await executor.execute('spawn_subagent', { name: 'orphan', prompt: 'no session' }, {});
    expect(result.ok).toBe(false);
    expect(result.error).toContain('active session context');
    expect(result.error).not.toContain('/swarm');
  });

  it('fails cancel_agent for an unknown agent instead of reporting success', async () => {
    const fake = createFakeManager();
    const executor = createSwarmToolExecutor(fake.manager);
    const missing = await executor.execute('cancel_agent', { agent_id: 'agent_missing' });
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain('Unknown agent');
    expect(fake.cancelled).toEqual([]);
  });

  it('passes swarm scope from the tool context to the manager', async () => {
    const fake = createFakeManager();
    const executor = createSwarmToolExecutor(fake.manager);
    await executor.execute('spawn_subagent', { name: 'child', prompt: 'x' }, { swarm: { swarmId: 'swarm_9', parentAgentId: 'agent_root' } });
    expect(fake.spawned[0]).toMatchObject({ swarmId: 'swarm_9', parentAgentId: 'agent_root' });
  });
});

interface BroadcastEnvelope {
  event?: { type?: string; data?: Record<string, unknown> };
}

const engineState = vi.hoisted(() => ({
  streamRounds: [] as Array<{ chunks: string[]; toolCalls?: Array<Record<string, unknown>> }>,
  toolDefinitions: [] as Array<Record<string, unknown>>,
}));

const engineDb = vi.hoisted(() => ({
  records: new Map<string, { collection: string; id: string; data: string; updated_at: string }>(),
  kv: new Map<string, string>(),
}));

vi.mock('../backend/src/db', () => {
  const key = (collection: string, id: string) => `${collection}\u0000${id}`;
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by s04 tests');
    },
    readKv: (db: typeof engineDb, kvKey: string, fallback: unknown) => {
      const value = db.kv.get(kvKey);
      return value === undefined ? fallback : (JSON.parse(value) as unknown);
    },
    writeKv: (db: typeof engineDb, kvKey: string, value: unknown) => {
      db.kv.set(kvKey, JSON.stringify(value));
    },
    deleteKv: (db: typeof engineDb, kvKey: string) => db.kv.delete(kvKey),
    listRecords: (db: typeof engineDb, collection: string) =>
      [...db.records.values()]
        .filter((row) => row.collection === collection)
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
        .map((row) => JSON.parse(row.data) as unknown),
    getRecord: (db: typeof engineDb, collection: string, id: string) => {
      const row = db.records.get(key(collection, id));
      return row ? (JSON.parse(row.data) as unknown) : undefined;
    },
    upsertRecord: (db: typeof engineDb, collection: string, id: string, data: unknown) => {
      db.records.set(key(collection, id), {
        collection,
        id,
        data: JSON.stringify(data),
        updated_at: new Date().toISOString(),
      });
    },
    deleteRecord: (db: typeof engineDb, collection: string, id: string) => db.records.delete(key(collection, id)),
    countRecords: (db: typeof engineDb, collection: string) =>
      [...db.records.values()].filter((row) => row.collection === collection).length,
    listCollections: (db: typeof engineDb) => [...new Set([...db.records.values()].map((row) => row.collection))].sort(),
  };
});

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
  resolveModelForRun: () =>
    Promise.resolve({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  streamChat: async (options: {
    onDelta?: (text: string) => void;
    tools?: Array<Record<string, unknown>>;
  }) => {
    engineState.toolDefinitions = options.tools ?? [];
    const round = engineState.streamRounds.shift();
    if (!round) throw new Error('unexpected streamChat call');
    for (const chunk of round.chunks) options.onDelta?.(chunk);
    return {
      content: round.chunks.join(''),
      toolCalls: round.toolCalls ?? [],
    };
  },
}));

beforeEach(() => {
  engineDb.records.clear();
  engineDb.kv.clear();
  engineState.streamRounds.length = 0;
  engineState.toolDefinitions = [];
  setSwarmToolHandler(null);
});

describe('S04 main agent swarm tool integration', () => {
  it('sends swarm tool definitions to the main agent and dispatches a swarm tool call', async () => {
    const { createAgentEngine } = await import('../backend/src/engine/index');
    const fake = createFakeManager();
    engineState.streamRounds.push(
      {
        chunks: ['Spawning.'],
        toolCalls: [{ id: 'call_spawn', name: 'spawn_subagent', arguments: { name: 'researcher', prompt: 'Find docs' } }],
      },
      { chunks: ['Done.'] },
    );
    const envelopes: BroadcastEnvelope[] = [];
    const engine = createAgentEngine({
      db: engineDb as never,
      broadcast: (payload) => {
        envelopes.push(payload as BroadcastEnvelope);
      },
      swarmHandler: createSwarmToolExecutor(fake.manager),
      swarmScope: () => ({ swarmId: 'swarm_1', parentAgentId: 'agent_root' }),
    });
    try {
      engine.startRun('sess-swarm', 'delegate the docs research', { modelId: 'fake-model' });
      await vi.waitFor(
        () => {
          const idle = envelopes.some(
            (envelope) => envelope.event?.type === 'status' && envelope.event?.data?.phase === 'idle',
          );
          expect(idle).toBe(true);
        },
        { timeout: 5000, interval: 10 },
      );
      const toolNames = engineState.toolDefinitions.map(
        (definition) => (definition.function as { name?: string } | undefined)?.name ?? (definition.name as string | undefined),
      );
      for (const tool of EXPECTED_SWARM_TOOLS) expect(toolNames).toContain(tool);

      const completed = envelopes.find(
        (envelope) =>
          envelope.event?.type === 'tool_result' && envelope.event?.data?.toolName === 'spawn_subagent',
      );
      expect(completed).toBeTruthy();
      expect(completed?.event?.data?.success).toBe(true);
      expect(completed?.event?.data?.result).toMatchObject({
        content: 'Spawned agent researcher (agent_1) session=sess_child_1',
        metadata: { agentId: 'agent_1', sessionId: 'sess_child_1' },
      });
      expect(fake.spawned[0]).toMatchObject({
        swarmId: 'swarm_1',
        parentAgentId: 'agent_root',
        name: 'researcher',
        prompt: 'Find docs',
      });
    } finally {
      engine.dispose();
    }
  });
});

describe('S04 plain-session sub-agent tools', () => {
  it('spawns a sub-agent from a plain session id with no swarm scope or swarm_start', async () => {
    const { SwarmManager } = await import('../backend/src/swarm/manager');
    const store = await import('../backend/src/swarm/store');
    const db = engineDb as never;
    engineDb.records.set('sessions\u0000sess_plain', {
      collection: 'sessions',
      id: 'sess_plain',
      data: JSON.stringify({ id: 'sess_plain', title: 'Plain', workspaceId: 'ws-plain', modelId: 'prov::plain' }),
      updated_at: '2027-01-02T00:00:00.000Z',
    });
    const runs: Array<{ sessionId: string; text: string }> = [];
    const manager = new SwarmManager({
      db,
      broadcast: () => undefined,
      engine: {
        startRun: (sessionId: string, text: string) => {
          runs.push({ sessionId, text });
          return { runId: `run_${runs.length}` };
        },
        cancelRun: () => true,
        isRunning: () => true,
      },
    });

    const executor = createSwarmToolExecutor(manager);
    const spawned = await executor.execute('spawn_subagent', { name: 'Researcher', role: 'researcher', prompt: 'Read the docs' }, { sessionId: 'sess_plain' });
    expect(spawned.ok).toBe(true);
    expect(spawned.content).toMatch(/^Spawned agent Researcher \(agent_[^)]+\) session=sess_swarm_/);
    const metadata = spawned.metadata as Record<string, unknown>;
    expect(typeof metadata.agentId).toBe('string');
    expect(String(metadata.sessionId)).toMatch(/^sess_swarm_/);

    const childSession = JSON.parse(engineDb.records.get(`sessions\u0000${String(metadata.sessionId)}`)!.data) as Record<string, unknown>;
    expect(childSession).toMatchObject({ parentSessionId: 'sess_plain', subagentName: 'Researcher', subagentRole: 'researcher' });
    expect(store.listSwarms(db)).toEqual([]);
    const child = manager.getAgent(String(metadata.agentId))!;
    expect(child.parentSessionId).toBe('sess_plain');
    expect(child.parentAgentId).toBeTruthy();
    expect(runs).toEqual([{ sessionId: String(metadata.sessionId), text: 'Read the docs' }]);

    const listed = await executor.execute('list_agents', {}, { sessionId: 'sess_plain' });
    expect(listed.ok).toBe(true);
    expect(listed.content).toContain('Researcher');
    expect(listed.content).toContain('Main');

    const root = store.listAgents(db, 'sess_plain').find((agent) => agent.parentAgentId === null)!;
    (manager as unknown as { engine: { isRunning: () => boolean } }).engine.isRunning = () => false;
    const toMain = await executor.execute('send_agent_message', { agent_id: 'main', message: 'Ready for review' }, { sessionId: String(metadata.sessionId) });
    expect(toMain.ok).toBe(true);
    expect(runs.at(-1)).toMatchObject({ sessionId: 'sess_plain', text: 'Ready for review' });
    expect(manager.listMessages('sess_plain').some((message) => message.toAgentId === root.id && message.content === 'Ready for review')).toBe(true);

    const cancelled = await executor.execute('cancel_agent', { agent_id: child.id }, { sessionId: 'sess_plain' });
    expect(cancelled.ok).toBe(true);
    expect(manager.getAgent(child.id)?.status).toBe('aborted');
  });

  it('sends messages from a sub-agent to a sibling and to all agents by name/id/all', async () => {
    const { SwarmManager } = await import('../backend/src/swarm/manager');
    const db = engineDb as never;
    const runs: Array<{ sessionId: string; text: string }> = [];
    let running = false;
    const manager = new SwarmManager({
      db,
      broadcast: () => undefined,
      engine: {
        startRun: (sessionId: string, text: string) => {
          runs.push({ sessionId, text });
          return { runId: `run_${runs.length}` };
        },
        cancelRun: () => true,
        isRunning: () => running,
      },
    });
    const executor = createSwarmToolExecutor(manager);
    const one = (await executor.execute('spawn_subagent', { name: 'One', prompt: 'A' }, { sessionId: 'sess_root' })).metadata as Record<string, string>;
    const two = (await executor.execute('spawn_subagent', { name: 'Two', prompt: 'B' }, { sessionId: 'sess_root' })).metadata as Record<string, string>;
    runs.length = 0;

    const byName = await executor.execute('send_agent_message', { agent_id: 'Two', message: 'Please check the parser' }, { sessionId: one.sessionId });
    expect(byName.ok).toBe(true);
    expect(runs.at(-1)).toMatchObject({ sessionId: two.sessionId, text: 'Please check the parser' });

    const all = await executor.execute('send_agent_message', { agent_id: 'all', message: 'Everyone sync' }, { sessionId: one.sessionId });
    expect(all.ok).toBe(true);
    expect(runs.slice(-2).map((run) => run.sessionId)).toEqual([one.sessionId, two.sessionId]);
    expect(manager.listMessages('sess_root').filter((message) => message.content === 'Everyone sync').map((message) => message.toAgentId).sort()).toEqual([one.agentId, two.agentId].sort());
  });
});
