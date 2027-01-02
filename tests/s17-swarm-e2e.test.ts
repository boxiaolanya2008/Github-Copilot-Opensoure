import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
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
  messages: ChatMessage[];
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}

interface DelegateState {
  mode: 'delegate' | 'block';
  childGate: { promise: Promise<void>; release: () => void };
  childPrompts: string[];
  streamCalls: string[];
}

const state = vi.hoisted(() => {
  const db: FakeDbState = { records: new Map(), kv: new Map() };
  const createScenario = (mode: DelegateState['mode']): DelegateState => {
    let release = (): void => undefined;
    const promise = new Promise<void>((resolveGate) => {
      release = resolveGate;
    });
    return { mode, childGate: { promise, release }, childPrompts: [], streamCalls: [] };
  };
  return { db, scenario: createScenario('delegate'), createScenario };
});

vi.mock('../backend/src/db', () => {
  const rowKey = (collection: string, id: string) => `${collection}\u0000${id}`;
  return {
    DEFAULT_DB_PATH: '',
    openDatabase: () => {
      throw new Error('openDatabase is not used by swarm e2e tests');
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

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

function waitForAbort(signal?: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    signal?.addEventListener('abort', () => reject(abortError()), { once: true });
  });
}

async function fakeStreamChat(options: StreamOptions): Promise<{ content: string; toolCalls: Array<Record<string, unknown>> }> {
  const scenario = state.scenario;
  const messages = options.messages ?? [];
  let lastUserIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') {
      lastUserIndex = index;
      break;
    }
  }
  const userText = lastUserIndex >= 0 ? messages[lastUserIndex].content : '';
  const toolMessages = lastUserIndex >= 0 ? messages.slice(lastUserIndex + 1).filter((message) => message.role === 'tool') : [];
  scenario.streamCalls.push(userText);

  const speak = (text: string) => {
    options.onDelta?.(text);
    return { content: text, toolCalls: [] as Array<Record<string, unknown>> };
  };

  if (userText.startsWith('Research topic') || userText.startsWith('Supplement')) {
    if (scenario.mode === 'block') return waitForAbort(options.signal);
    scenario.childPrompts.push(userText);
    await scenario.childGate.promise;
    if (options.signal?.aborted) throw abortError();
    return speak(`Findings for ${userText}`);
  }

  if (userText.startsWith('Coordinate')) {
    if (scenario.mode === 'block') {
      if (toolMessages.length === 0) {
        return {
          content: 'Spawning two researchers.',
          toolCalls: [
            { id: 'call_spawn_a', name: 'spawn_subagent', arguments: { name: 'researcher', role: 'researcher', prompt: 'Research topic A' } },
            { id: 'call_spawn_b', name: 'spawn_subagent', arguments: { name: 'analyst', role: 'analyst', prompt: 'Research topic B' } },
          ],
        };
      }
      return waitForAbort(options.signal);
    }
    if (toolMessages.length === 0) {
      return {
        content: 'Dispatching two researchers.',
        toolCalls: [
          { id: 'call_spawn_a', name: 'spawn_subagent', arguments: { name: 'researcher', role: 'researcher', prompt: 'Research topic A' } },
          { id: 'call_spawn_b', name: 'spawn_subagent', arguments: { name: 'analyst', role: 'analyst', prompt: 'Research topic B' } },
        ],
      };
    }
    if (toolMessages.length === 2) {
      const researcherId = /\(([^)]+)\)/.exec(toolMessages[0]?.content ?? '')?.[1] ?? '';
      return {
        content: 'Checking the roster and steering the researcher.',
        toolCalls: [
          { id: 'call_list', name: 'list_agents', arguments: {} },
          { id: 'call_send', name: 'send_agent_message', arguments: { agent_id: researcherId, message: 'Please include a source link.' } },
        ],
      };
    }
    if (options.signal?.aborted) throw abortError();
    const reply = speak('All subagents dispatched.');
    scenario.childGate.release();
    return reply;
  }

  if (userText.startsWith('Agent ')) {
    return speak(`Acknowledged: ${userText}`);
  }
  return speak(`echo:${userText}`);
}

vi.mock('../backend/src/engine/llmClient', () => ({
  defaultModelId: () => 'fake-model',
  readActiveModelId: () => 'fake-model',
  listModelOptions: () => [],
  resolveModelSelection: () => ({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  resolveModelForRun: () => Promise.resolve({ modelId: 'fake-model', model: 'fake-model', provider: fakeProvider }),
  streamChat: async (options: StreamOptions) => fakeStreamChat(options),
}));

const rootDir = resolve(__dirname, '..');
const swarmFiles = [
  'backend/src/swarm/store.ts',
  'backend/src/swarm/manager.ts',
  'backend/src/swarm/bridge.ts',
  'backend/src/commands/swarm.ts',
  'backend/src/engine/swarmTools.ts',
];
const hasSwarmModules = swarmFiles.every((file) => existsSync(resolve(rootDir, file)));

const store = hasSwarmModules ? await import('../backend/src/swarm/store') : null;
const managerModule = hasSwarmModules ? await import('../backend/src/swarm/manager') : null;
const bridgeModule = hasSwarmModules ? await import('../backend/src/swarm/bridge') : null;
const commandsModule = hasSwarmModules ? await import('../backend/src/commands/swarm') : null;
const swarmTools = hasSwarmModules ? await import('../backend/src/engine/swarmTools') : null;
const sharedSwarm = hasSwarmModules ? await import('../shared/src/domain/swarm') : null;
const registryModule = hasSwarmModules ? await import('../backend/src/registry') : null;
const engineModule = await import('../backend/src/engine/index');

type AnyRecord = Record<string, any>;

function putRecord(collection: string, id: string, data: unknown): void {
  state.db.records.set(`${collection}\u0000${id}`, {
    collection,
    id,
    data: JSON.stringify(data),
    updated_at: `${String(state.db.records.size).padStart(8, '0')}-${new Date().toISOString()}`,
  });
}

function records(collection: string): AnyRecord[] {
  return [...state.db.records.values()]
    .filter((row) => row.collection === collection)
    .map((row) => JSON.parse(row.data) as AnyRecord)
    .sort((a, b) => String(a.createdAt ?? a.id ?? '').localeCompare(String(b.createdAt ?? b.id ?? '')));
}

function seedRootSession(id = 'sess_root'): void {
  putRecord('sessions', id, {
    id,
    title: 'Swarm root',
    sessionType: 'general_chat',
    cwd: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    status: 'idle',
  });
}

function createHarness() {
  const db = state.db as never;
  const events: AnyRecord[] = [];
  let bridge: AnyRecord | null = null;
  let executor: AnyRecord | null = null;
  const broadcast = (payload: unknown): void => {
    events.push(payload as AnyRecord);
    bridge?.handlePayload(payload);
  };
  const engine = engineModule.createAgentEngine({
    db,
    broadcast,
    onRunStateChange: (change: unknown) => {
      bridge?.handleRunStateChange(change);
    },
    swarmHandler: {
      canHandle: () => true,
      execute: async (name: string, args: Record<string, unknown>, ctx: unknown) => {
        if (!executor) return { ok: false, error: 'swarm executor not ready' };
        return executor.execute(name, args, ctx);
      },
    },
    swarmScope: (sessionId: string) => {
      const agent = store?.findAgentBySession(db, sessionId);
      return agent ? { swarmId: agent.swarmId, parentAgentId: agent.id } : undefined;
    },
  } as never);
  const manager = new managerModule!.SwarmManager({ db, broadcast, engine: engine as never });
  executor = swarmTools!.createSwarmToolExecutor(manager as never) as AnyRecord;
  bridge = bridgeModule!.createSwarmBridge({ db, broadcast, manager: manager as never }) as AnyRecord;
  return { db, engine: engine as AnyRecord, manager: manager as AnyRecord, bridge, events };
}

async function waitFor(predicate: () => boolean, timeout = 5000): Promise<void> {
  await vi.waitFor(() => {
    expect(predicate()).toBe(true);
  }, { timeout, interval: 10 });
}

beforeEach(() => {
  state.db.records.clear();
  state.db.kv.clear();
  state.scenario = state.createScenario('delegate');
  swarmTools?.setSwarmToolHandler(null);
});

describe.skipIf(!hasSwarmModules)('S17 swarm end-to-end (fake LLM → swarm tools → real manager/bridge)', () => {
  it('drives two subagents from the main agent tool calls through completion and parent reporting', async () => {
    seedRootSession('sess_root');
    const harness = createHarness();

    const started = harness.manager.startSwarm('sess_root', 'Coordinate the research', { name: 'Lead', modelId: 'fake-model' });
    const swarmId: string = started.swarm.id;
    const rootAgent: AnyRecord = started.agent;
    expect(rootAgent.parentAgentId).toBeNull();

    await waitFor(() => {
      const agents: AnyRecord[] = store!.listAgents(harness.db, swarmId);
      if (agents.length !== 3) return false;
      const children = agents.filter((agent) => agent.parentAgentId !== null);
      if (children.length !== 2 || !children.every((agent) => agent.status === 'done')) return false;
      const findings = records('swarm_messages').filter(
        (message) =>
          message.kind === 'system' &&
          message.toAgentId === rootAgent.id &&
          /^Agent (researcher|analyst) finished: Findings for Research topic/.test(String(message.content)),
      );
      if (new Set(findings.map((message) => message.content)).size !== 2) return false;
      const rootTurns = records('messages').filter(
        (message) =>
          message.sessionId === 'sess_root' &&
          message.role === 'user' &&
          /^Agent (researcher|analyst) finished: Findings for Research topic/.test(String(message.content)),
      );
      return new Set(rootTurns.map((message) => message.content)).size === 2;
    });

    const agents: AnyRecord[] = store!.listAgents(harness.db, swarmId);
    const children = agents.filter((agent) => agent.parentAgentId === rootAgent.id);
    expect(children.map((agent) => agent.name).sort()).toEqual(['analyst', 'researcher']);
    expect(children.every((agent) => agent.depth === 1)).toBe(true);

    const researcher = children.find((agent) => agent.name === 'researcher')!;
    const analyst = children.find((agent) => agent.name === 'analyst')!;
    for (const child of [researcher, analyst]) {
      const session = records('sessions').find((row) => row.id === child.sessionId);
      expect(session, `session for ${child.name}`).toBeTruthy();
      expect(session!.swarmId).toBe(swarmId);
      expect(session!.swarmAgentId).toBe(child.id);
      expect(session!.parentSessionId).toBe('sess_root');
    }
    expect(researcher.sessionId).not.toBe(analyst.sessionId);

    const researcherMessages = records('messages').filter((message) => message.sessionId === researcher.sessionId);
    expect(researcherMessages.some((message) => message.role === 'user' && message.content === 'Research topic A')).toBe(true);
    const analystMessages = records('messages').filter((message) => message.sessionId === analyst.sessionId);
    expect(analystMessages.some((message) => message.role === 'user' && message.content === 'Research topic B')).toBe(true);
    expect(state.scenario.childPrompts).toEqual(expect.arrayContaining(['Research topic A', 'Research topic B']));

    const rootAssistants = records('messages').filter(
      (message) => message.sessionId === 'sess_root' && message.role === 'assistant' && message.kind === 'text',
    );
    expect(rootAssistants.some((message) => message.content.includes('All subagents dispatched.'))).toBe(true);

    const toolResults = harness.events
      .filter((envelope) => envelope.type === 'session_event' && envelope.event?.type === 'tool_result')
      .map((envelope) => envelope.event.data as AnyRecord);
    const spawnResults = toolResults.filter((data) => data.toolName === 'spawn_subagent');
    expect(spawnResults).toHaveLength(2);
    expect(spawnResults.every((data) => data.success === true && String(data.result?.content).includes('Spawned agent'))).toBe(true);

    const listResult = toolResults.find((data) => data.toolName === 'list_agents');
    expect(listResult?.success).toBe(true);
    expect(String(listResult?.result?.content)).toContain('researcher');
    expect(String(listResult?.result?.content)).toContain('analyst');
    const listLines = String(listResult?.result?.content).split('\n').filter((line: string) => line.trim().length > 0);
    expect(listLines).toHaveLength(3);

    const sendResult = toolResults.find((data) => data.toolName === 'send_agent_message');
    expect(sendResult?.success).toBe(true);
    const sent = records('swarm_messages').find(
      (message) =>
        message.kind === 'user' &&
        message.fromAgentId === rootAgent.id &&
        message.toAgentId === researcher.id &&
        message.content === 'Please include a source link.',
    );
    expect(sent?.content).toBe('Please include a source link.');

    const swarmMessages = records('swarm_messages');
    const researcherAssistant = swarmMessages.filter(
      (message) => message.kind === 'assistant' && message.fromAgentId === researcher.id,
    );
    expect(researcherAssistant.some((message) => String(message.content).includes('Findings for Research topic A'))).toBe(true);

    const findingsReports = swarmMessages.filter(
      (message) =>
        message.kind === 'system' &&
        message.toAgentId === rootAgent.id &&
        /^Agent (researcher|analyst) finished: Findings for Research topic/.test(String(message.content)),
    );
    expect(new Set(findingsReports.map((message) => message.content))).toEqual(
      new Set([
        'Agent researcher finished: Findings for Research topic A',
        'Agent analyst finished: Findings for Research topic B',
      ]),
    );

    const rootSystemTurns = records('messages').filter(
      (message) =>
        message.sessionId === 'sess_root' &&
        message.role === 'user' &&
        /^Agent (researcher|analyst) finished: Findings for Research topic/.test(String(message.content)),
    );
    expect(new Set(rootSystemTurns.map((message) => message.content)).size).toBe(2);

    const updatedEvents = harness.events.filter((envelope) => envelope.type === 'swarm_updated');
    expect(updatedEvents.length).toBeGreaterThan(0);
    const statusAudit = updatedEvents.flatMap((envelope) => (envelope.agents ?? []) as AnyRecord[]);
    expect(statusAudit.some((agent) => agent.id === researcher.id && agent.status === 'running')).toBe(true);
    expect(statusAudit.some((agent) => agent.id === researcher.id && agent.status === 'done')).toBe(true);

    const graph = harness.manager.graph(swarmId);
    expect(graph.nodes.filter((node: AnyRecord) => node.parentAgentId === rootAgent.id)).toHaveLength(2);
    expect(graph.edges).toEqual(
      expect.arrayContaining([
        { from: rootAgent.id, to: researcher.id },
        { from: rootAgent.id, to: analyst.id },
      ]),
    );

    await waitFor(
      () =>
        !harness.engine.isRunning('sess_root') &&
        !harness.engine.isRunning(researcher.sessionId) &&
        !harness.engine.isRunning(analyst.sessionId),
    );
    harness.engine.dispose();
  });

  it('routes swarm_start/list/graph/abort through the command registry against the real manager', async () => {
    seedRootSession('sess_root');
    const harness = createHarness();
    const registry = new registryModule!.CommandRegistry();
    commandsModule!.registerCommands(registry as never, {
      db: harness.db,
      broadcast: (payload: unknown) => {
        harness.bridge.handlePayload(payload);
      },
      engine: harness.engine,
    });
    const ctx = { clientId: 'test', send: () => undefined, broadcast: () => undefined };
    const dispatch = async (type: string, params: AnyRecord) =>
      (await registry.dispatch(type, params, ctx as never)) as AnyRecord;

    const started = await dispatch(sharedSwarm!.SWARM_COMMANDS.start, {
      session_id: 'sess_root',
      prompt: 'Coordinate the research',
    });
    const swarmId: string = started.swarm.id;
    expect(swarmId).toBeTruthy();
    expect(started.agents).toHaveLength(1);

    await waitFor(() => {
      const agents: AnyRecord[] = store!.listAgents(harness.db, swarmId);
      return agents.length === 3 && agents.every((agent) => agent.status === 'done');
    });

    const listed = await dispatch(sharedSwarm!.SWARM_COMMANDS.list, {});
    expect(listed.swarms.some((swarm: AnyRecord) => swarm.id === swarmId)).toBe(true);

    const got = await dispatch(sharedSwarm!.SWARM_COMMANDS.get, { swarm_id: swarmId });
    expect(got.agents).toHaveLength(3);
    expect(got.messages.length).toBeGreaterThan(0);

    const graph = await dispatch(sharedSwarm!.SWARM_COMMANDS.graph, { swarm_id: swarmId });
    expect(graph.nodes).toHaveLength(3);
    expect(graph.edges).toHaveLength(2);

    const aborted = await dispatch(sharedSwarm!.SWARM_COMMANDS.abort, { swarm_id: swarmId });
    expect(aborted.aborted).toBe(true);
    expect(store!.getSwarm(harness.db, swarmId)?.status).toBe('aborted');

    harness.engine.dispose();
  });

  it('aborts every agent and session of a running swarm', async () => {
    seedRootSession('sess_root');
    state.scenario = state.createScenario('block');
    const harness = createHarness();

    const started = harness.manager.startSwarm('sess_root', 'Coordinate the research', { name: 'Lead', modelId: 'fake-model' });
    const swarmId: string = started.swarm.id;
    await waitFor(() => {
      const agents: AnyRecord[] = store!.listAgents(harness.db, swarmId);
      return agents.length === 3 && agents.filter((agent) => agent.parentAgentId !== null).length === 2;
    });

    const before: AnyRecord[] = store!.listAgents(harness.db, swarmId);
    const children = before.filter((agent) => agent.parentAgentId !== null);
    expect(children.every((agent) => agent.status === 'running')).toBe(true);
    expect(harness.engine.isRunning('sess_root')).toBe(true);
    for (const child of children) expect(harness.engine.isRunning(child.sessionId)).toBe(true);

    const cancelled = harness.manager.abortSwarm(swarmId);
    expect(cancelled).toBeGreaterThanOrEqual(1);

    const after: AnyRecord[] = store!.listAgents(harness.db, swarmId);
    expect(after).toHaveLength(3);
    expect(after.every((agent) => agent.status === 'aborted')).toBe(true);
    expect(store!.getSwarm(harness.db, swarmId)?.status).toBe('aborted');

    await waitFor(() => {
      const agentsNow: AnyRecord[] = store!.listAgents(harness.db, swarmId);
      const allStopped = agentsNow.every((agent) => !harness.engine.isRunning(agent.sessionId));
      const allAborted = agentsNow.every((agent) => agent.status === 'aborted');
      return allStopped && allAborted;
    });
    expect(harness.engine.isRunning('sess_root')).toBe(false);
    harness.engine.dispose();
  });
});

describe.skipIf(hasSwarmModules)('S17 swarm e2e (pending S01-S05 merge)', () => {
  it('documents that the swarm backend modules are not merged on this branch yet', () => {
    const missing = swarmFiles.filter((file) => !existsSync(resolve(rootDir, file)));
    expect(missing.length).toBeGreaterThan(0);
    expect(swarmFiles).toContain('backend/src/swarm/manager.ts');
    expect(swarmFiles).toContain('backend/src/swarm/bridge.ts');
  });
});

describe.skipIf(!hasSwarmModules)('S17 plain-session auto sub-agent end-to-end (no /swarm, no startSwarm)', () => {
  it('spawns two sub-agents from an ordinary session message, lets them talk, and reports back to the parent', async () => {
    seedRootSession('sess_root');
    state.scenario = state.createScenario('delegate');
    const harness = createHarness();
    harness.engine.startRun('sess_root', 'Coordinate the research', { modelId: 'fake-model' });

    await waitFor(() => {
      const agents: AnyRecord[] = store!.listAgents(harness.db, 'sess_root');
      const children = agents.filter((agent) => agent.parentAgentId !== null);
      if (children.length !== 2 || !children.every((agent) => agent.status === 'done')) return false;
      const rootTurns = records('messages').filter(
        (message) =>
          message.sessionId === 'sess_root' &&
          message.role === 'user' &&
          /^Agent (researcher|analyst) finished: Findings for Research topic/.test(String(message.content)),
      );
      return new Set(rootTurns.map((message) => message.content)).size === 2;
    });

    const agents: AnyRecord[] = store!.listAgents(harness.db, 'sess_root');
    const root = agents.find((agent) => agent.parentAgentId === null)!;
    expect(root.name).toBe('Main');
    expect(root.sessionId).toBe('sess_root');
    const children = agents.filter((agent) => agent.parentAgentId === root.id);
    expect(children.map((agent) => agent.name).sort()).toEqual(['analyst', 'researcher']);
    expect(store!.listSwarms(harness.db)).toEqual([]);

    for (const child of children) {
      const session = records('sessions').find((row) => row.id === child.sessionId)!;
      expect(session.parentSessionId).toBe('sess_root');
      expect(session.subagentName).toBe(child.name);
      expect(session.swarmAgentId).toBe(child.id);
      expect(session.swarmId).toBe('sess_root');
    }

    const spawned = harness.events
      .filter((envelope) => envelope.type === 'session_event' && envelope.event?.type === 'tool_result')
      .map((envelope) => envelope.event.data as AnyRecord)
      .filter((data) => data.toolName === 'spawn_subagent');
    expect(spawned).toHaveLength(2);
    expect(spawned.every((data) => data.success === true && String(data.result?.content).startsWith('Spawned agent ') && String(data.result?.content).includes('session=sess_swarm_'))).toBe(true);

    const sendResult = harness.events
      .filter((envelope) => envelope.type === 'session_event' && envelope.event?.type === 'tool_result')
      .map((envelope) => envelope.event.data as AnyRecord)
      .find((data) => data.toolName === 'send_agent_message');
    expect(sendResult?.success).toBe(true);
    const sentMessage = records('swarm_messages').find(
      (message) => message.kind === 'user' && message.fromAgentId === root.id && message.content === 'Please include a source link.',
    );
    expect(sentMessage).toBeTruthy();

    const finished = records('swarm_messages').filter(
      (message) => message.kind === 'system' && message.toAgentId === root.id && /^Agent (researcher|analyst) finished: /.test(String(message.content)),
    );
    const finishedContents = new Set(finished.map((message) => message.content));
    expect(finishedContents.has('Agent researcher finished: Findings for Research topic A')).toBe(true);
    expect(finishedContents.has('Agent analyst finished: Findings for Research topic B')).toBe(true);

    await waitFor(
      () =>
        !harness.engine.isRunning('sess_root') &&
        children.every((child) => !harness.engine.isRunning(child.sessionId)),
    );
    expect(state.scenario.childPrompts).toEqual(expect.arrayContaining(['Research topic A', 'Research topic B']));
    harness.engine.dispose();
  });

  it('lets sub-agents message each other and the main agent through send_agent_message', async () => {
    seedRootSession('sess_root');
    const harness = createHarness();
    const executor = swarmTools!.createSwarmToolExecutor(harness.manager as never) as AnyRecord;
    const one = (await executor.execute('spawn_subagent', { name: 'One', prompt: 'A' }, { sessionId: 'sess_root' })).metadata as AnyRecord;
    const two = (await executor.execute('spawn_subagent', { name: 'Two', prompt: 'B' }, { sessionId: 'sess_root' })).metadata as AnyRecord;
    const root = store!.listAgents(harness.db, 'sess_root').find((agent) => agent.parentAgentId === null)!;

    const toSibling = await executor.execute('send_agent_message', { agent_id: 'Two', message: 'Sync findings' }, { sessionId: one.sessionId });
    expect(toSibling.ok).toBe(true);
    const toMain = await executor.execute('send_agent_message', { agent_id: 'main', message: 'Found the bug' }, { sessionId: two.sessionId });
    expect(toMain.ok).toBe(true);

    const messages = records('swarm_messages');
    expect(messages.some((message) => message.fromAgentId === one.agentId && message.toAgentId === two.agentId && message.content === 'Sync findings')).toBe(true);
    expect(messages.some((message) => message.fromAgentId === two.agentId && message.toAgentId === root.id && message.content === 'Found the bug')).toBe(true);
    await waitFor(() => !harness.engine.isRunning('sess_root') && !harness.engine.isRunning(one.sessionId) && !harness.engine.isRunning(two.sessionId));
    harness.engine.dispose();
  });
});
