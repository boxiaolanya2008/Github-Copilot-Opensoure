import { createStore, useStore } from '@/lib/store';
import { onServerEvent } from '@/protocol/client';
import type { ServerEvent } from '@shared/protocol';
import {
  abortSwarm as abortSwarmCommand,
  getSwarm,
  getSwarmGraph,
  listSwarms,
  sendAgentMessage,
  spawnAgent as spawnAgentCommand,
  startSwarm as startSwarmCommand,
  SWARM_EVENTS,
  type SendAgentMessageOptions,
  type SpawnAgentInput,
  type Swarm,
  type SwarmAgent,
  type SwarmAgentStatus,
  type SwarmGraph,
  type SwarmGraphNode,
  type SwarmMessage,
  type SwarmStartOptions,
  type SwarmStatus,
} from '@/features/swarm/api';

export interface SwarmStoreState {
  swarms: Record<string, Swarm>;
  agents: Record<string, SwarmAgent>;
  messagesByAgent: Record<string, SwarmMessage[]>;
  graphBySwarm: Record<string, SwarmGraph>;
  activeSwarmId: string | null;
  activeAgentId: string | null;
  loading: boolean;
  error: string | null;
}

const INITIAL_STATE: SwarmStoreState = {
  swarms: {},
  agents: {},
  messagesByAgent: {},
  graphBySwarm: {},
  activeSwarmId: null,
  activeAgentId: null,
  loading: false,
  error: null,
};

export const swarmStore = createStore<SwarmStoreState>(INITIAL_STATE, 'SwarmStore');

export function useSwarmStore<U>(selector: (state: SwarmStoreState) => U): U {
  return useStore(swarmStore, selector);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function unwrap(payload: unknown): unknown {
  if (isRecord(payload) && payload.data !== undefined && payload.data !== null) return payload.data;
  return payload;
}

function readString(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

const AGENT_STATUSES: readonly SwarmAgentStatus[] = ['idle', 'running', 'done', 'error', 'aborted'];

function normalizeAgentStatus(value: unknown): SwarmAgentStatus | undefined {
  return typeof value === 'string' && (AGENT_STATUSES as readonly string[]).includes(value)
    ? (value as SwarmAgentStatus)
    : undefined;
}

function normalizeAgent(raw: unknown, fallbackSwarmId = ''): SwarmAgent | null {
  const unwrapped = unwrap(raw);
  if (!isRecord(unwrapped)) return null;
  const id = readString(unwrapped, 'id', 'agent_id', 'agentId');
  if (!id) return null;
  const swarmId = readString(unwrapped, 'swarmId', 'swarm_id') ?? fallbackSwarmId;
  const now = new Date().toISOString();
  const parentRaw = unwrapped.parentAgentId ?? unwrapped.parent_agent_id;
  return {
    id,
    swarmId,
    parentAgentId: typeof parentRaw === 'string' && parentRaw.length > 0 ? parentRaw : null,
    sessionId: readString(unwrapped, 'sessionId', 'session_id') ?? '',
    name: readString(unwrapped, 'name') ?? id,
    role: readString(unwrapped, 'role') ?? '',
    title: readString(unwrapped, 'title'),
    prompt: readString(unwrapped, 'prompt') ?? '',
    status: normalizeAgentStatus(unwrapped.status) ?? 'idle',
    modelId: readString(unwrapped, 'modelId', 'model_id'),
    createdAt: readString(unwrapped, 'createdAt', 'created_at') ?? now,
    updatedAt: readString(unwrapped, 'updatedAt', 'updated_at') ?? now,
    lastMessage: readString(unwrapped, 'lastMessage', 'last_message'),
    depth: typeof unwrapped.depth === 'number' ? unwrapped.depth : 0,
  };
}

function normalizeSwarm(raw: unknown): Swarm | null {
  const unwrapped = unwrap(raw);
  if (!isRecord(unwrapped)) return null;
  const id = readString(unwrapped, 'id', 'swarm_id', 'swarmId');
  if (!id) return null;
  const now = new Date().toISOString();
  const agentIdsRaw = unwrapped.agentIds ?? unwrapped.agent_ids;
  const agentIds = Array.isArray(agentIdsRaw)
    ? agentIdsRaw.filter((entry): entry is string => typeof entry === 'string')
    : [];
  return {
    id,
    rootSessionId: readString(unwrapped, 'rootSessionId', 'root_session_id', 'sessionId', 'session_id') ?? '',
    title: readString(unwrapped, 'title', 'name') ?? id,
    prompt: readString(unwrapped, 'prompt') ?? '',
    createdAt: readString(unwrapped, 'createdAt', 'created_at') ?? now,
    updatedAt: readString(unwrapped, 'updatedAt', 'updated_at') ?? now,
    status: normalizeAgentStatus(unwrapped.status) ?? 'idle',
    agentIds,
  };
}

function normalizeMessage(raw: unknown, fallbackSwarmId = ''): SwarmMessage | null {
  const unwrapped = unwrap(raw);
  if (!isRecord(unwrapped)) return null;
  const id = readString(unwrapped, 'id', 'message_id', 'messageId');
  const content = readString(unwrapped, 'content', 'text');
  if (!id || content === undefined) return null;
  const kindRaw = readString(unwrapped, 'kind', 'type');
  const kinds: readonly SwarmMessage['kind'][] = ['user', 'assistant', 'system', 'tool', 'broadcast'];
  const kind = kindRaw && (kinds as readonly string[]).includes(kindRaw) ? (kindRaw as SwarmMessage['kind']) : 'assistant';
  const toRaw = unwrapped.toAgentId ?? unwrapped.to_agent_id;
  return {
    id,
    swarmId: readString(unwrapped, 'swarmId', 'swarm_id') ?? fallbackSwarmId,
    fromAgentId: readString(unwrapped, 'fromAgentId', 'from_agent_id', 'agentId', 'agent_id') ?? '',
    toAgentId: typeof toRaw === 'string' && toRaw.length > 0 ? toRaw : null,
    kind,
    content,
    createdAt: readString(unwrapped, 'createdAt', 'created_at', 'timestamp') ?? new Date().toISOString(),
    sessionId: readString(unwrapped, 'sessionId', 'session_id'),
  };
}

function normalizeGraph(raw: unknown): SwarmGraph | null {
  const unwrapped = unwrap(raw);
  if (!isRecord(unwrapped)) return null;
  const graph: SwarmGraph = {
    nodes: Array.isArray(unwrapped.nodes)
      ? unwrapped.nodes.filter(isRecord).map((node) => ({
          id: readString(node, 'id', 'agent_id', 'agentId') ?? '',
          name: readString(node, 'name') ?? '',
          role: readString(node, 'role') ?? '',
          status: normalizeAgentStatus(node.status) ?? 'idle',
          depth: typeof node.depth === 'number' ? node.depth : 0,
          parentAgentId:
            typeof (node.parentAgentId ?? node.parent_agent_id) === 'string' && (node.parentAgentId ?? node.parent_agent_id)
              ? String(node.parentAgentId ?? node.parent_agent_id)
              : null,
        }))
      : [],
    edges: Array.isArray(unwrapped.edges)
      ? unwrapped.edges.filter(isRecord).map((edge) => ({
          from: readString(edge, 'from', 'source') ?? '',
          to: readString(edge, 'to', 'target') ?? '',
        }))
      : [],
  };
  return graph;
}

function buildGraphFromAgents(agents: SwarmAgent[]): SwarmGraph {
  const nodes: SwarmGraphNode[] = agents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    role: agent.role,
    status: agent.status,
    depth: agent.depth,
    parentAgentId: agent.parentAgentId,
  }));
  const edges = agents
    .filter((agent) => agent.parentAgentId)
    .map((agent) => ({ from: agent.parentAgentId as string, to: agent.id }));
  return { nodes, edges };
}

function mergeAgents(state: SwarmStoreState, incoming: SwarmAgent[], listedAgentIds?: string[], swarmId?: string): Record<string, SwarmAgent> {
  const agents = { ...state.agents };
  for (const agent of incoming) {
    agents[agent.id] = { ...agents[agent.id], ...agent };
  }
  if (swarmId && listedAgentIds) {
    const now = new Date().toISOString();
    for (const id of listedAgentIds) {
      if (!agents[id]) {
        agents[id] = {
          id,
          swarmId,
          parentAgentId: null,
          sessionId: '',
          name: id,
          role: '',
          prompt: '',
          status: 'idle',
          createdAt: now,
          updatedAt: now,
          depth: 0,
        };
      }
    }
  }
  return agents;
}

function appendMessage(
  messagesByAgent: Record<string, SwarmMessage[]>,
  agentId: string,
  message: SwarmMessage,
): Record<string, SwarmMessage[]> {
  const existing = messagesByAgent[agentId] ?? [];
  if (existing.some((entry) => entry.id === message.id)) return messagesByAgent;
  return { ...messagesByAgent, [agentId]: [...existing, message] };
}

// Recipient-keyed: child→parent system reports land in the parent's chat, parent→child messages in the child's.
function messageOwnerKey(message: SwarmMessage, fallbackAgentId: string): string {
  return message.toAgentId ?? message.fromAgentId ?? (fallbackAgentId || 'swarm');
}

function archiveMessage(
  messagesByAgent: Record<string, SwarmMessage[]>,
  message: SwarmMessage,
  fallbackAgentId = '',
): Record<string, SwarmMessage[]> {
  return appendMessage(messagesByAgent, messageOwnerKey(message, fallbackAgentId), message);
}

async function loadSwarms(): Promise<void> {
  swarmStore.setState({ loading: true, error: null });
  try {
    const swarms = await listSwarms();
    const nextSwarms: Record<string, Swarm> = {};
    for (const raw of swarms) {
      const swarm = normalizeSwarm(raw);
      if (swarm) nextSwarms[swarm.id] = swarm;
    }
    const loaded = await Promise.all(
      Object.keys(nextSwarms).map(async (id) => {
        try {
          return { id, detail: await getSwarm(id), graph: await getSwarmGraph(id) };
        } catch {
          return null;
        }
      }),
    );
    const state = swarmStore.getState();
    let agents = { ...state.agents };
    const graphBySwarm = { ...state.graphBySwarm };
    let messagesByAgent = { ...state.messagesByAgent };
    for (const entry of loaded) {
      if (!entry) continue;
      const { id, detail, graph } = entry;
      const incomingAgents = Array.isArray(detail?.agents)
        ? detail.agents.map((raw) => normalizeAgent(raw, id)).filter((raw): raw is SwarmAgent => raw !== null)
        : [];
      agents = mergeAgents({ ...state, swarms: nextSwarms, agents }, incomingAgents, nextSwarms[id]?.agentIds, id);
      if (Array.isArray(detail?.messages)) {
        for (const raw of detail.messages) {
          const message = normalizeMessage(raw, id);
          if (!message) continue;
          messagesByAgent = archiveMessage(messagesByAgent, message);
        }
      }
      graphBySwarm[id] = normalizeGraph(graph) ?? buildGraphFromAgents(Object.values(agents).filter((current) => current.swarmId === id));
    }
    const activeSwarmId =
      state.activeSwarmId && nextSwarms[state.activeSwarmId]
        ? state.activeSwarmId
        : Object.keys(nextSwarms).sort((left, right) => nextSwarms[right].updatedAt.localeCompare(nextSwarms[left].updatedAt))[0] ?? null;
    swarmStore.setState({ swarms: nextSwarms, agents, graphBySwarm, messagesByAgent, activeSwarmId, loading: false, error: null });
  } catch (error) {
    swarmStore.setState({ loading: false, error: errorMessage(error) });
  }
}

async function startSwarm(sessionId: string, prompt: string, options: SwarmStartOptions = {}): Promise<Swarm> {
  const trimmed = prompt.trim();
  if (!sessionId || !trimmed) throw new Error('Swarm prompt is required');
  const state = swarmStore.getState();
  const tempId = `pending-swarm-${Date.now()}`;
  const now = new Date().toISOString();
  const optimistic: Swarm = {
    id: tempId,
    rootSessionId: sessionId,
    title: options.name ?? (trimmed.length > 48 ? `${trimmed.slice(0, 48)}…` : trimmed),
    prompt: trimmed,
    createdAt: now,
    updatedAt: now,
    status: 'running',
    agentIds: [],
  };
  swarmStore.setState({
    swarms: { ...state.swarms, [tempId]: optimistic },
    activeSwarmId: tempId,
    activeAgentId: null,
    error: null,
  });
  try {
    const response = await startSwarmCommand(sessionId, trimmed, options);
    const swarm = normalizeSwarm(response?.swarm);
    if (!swarm) throw new Error('Swarm start response was empty');
    const latest = swarmStore.getState();
    const swarms = { ...latest.swarms };
    delete swarms[tempId];
    swarms[swarm.id] = swarm;
    const incomingAgents = Array.isArray(response?.agents)
      ? response.agents.map((entry) => normalizeAgent(entry, swarm.id)).filter((entry): entry is SwarmAgent => entry !== null)
      : [];
    const agents = mergeAgents({ ...latest, swarms }, incomingAgents, swarm.agentIds, swarm.id);
    const graph = buildGraphFromAgents(Object.values(agents).filter((agent) => agent.swarmId === swarm.id));
    const firstAgent = Object.values(agents).find((agent) => agent.swarmId === swarm.id && agent.parentAgentId === null) ??
      Object.values(agents).find((agent) => agent.swarmId === swarm.id);
    swarmStore.setState({
      swarms,
      agents,
      graphBySwarm: { ...latest.graphBySwarm, [swarm.id]: graph },
      activeSwarmId: swarm.id,
      activeAgentId: latest.activeAgentId && agents[latest.activeAgentId] ? latest.activeAgentId : firstAgent?.id ?? null,
      error: null,
    });
    return swarm;
  } catch (error) {
    const latest = swarmStore.getState();
    const swarms = { ...latest.swarms };
    delete swarms[tempId];
    swarmStore.setState({
      swarms,
      activeSwarmId: latest.activeSwarmId === tempId ? state.activeSwarmId : latest.activeSwarmId,
      activeAgentId: latest.activeSwarmId === tempId ? state.activeAgentId : latest.activeAgentId,
      error: errorMessage(error),
    });
    throw error;
  }
}

async function spawnAgent(swarmId: string, input: SpawnAgentInput): Promise<SwarmAgent> {
  const response = await spawnAgentCommand(swarmId, input);
  const agent = normalizeAgent(response, swarmId);
  if (!agent) throw new Error('Swarm spawn response was empty');
  const state = swarmStore.getState();
  const swarm = state.swarms[swarmId];
  const swarms = swarm
    ? {
        ...state.swarms,
        [swarmId]: {
          ...swarm,
          agentIds: swarm.agentIds.includes(agent.id) ? swarm.agentIds : [...swarm.agentIds, agent.id],
          updatedAt: new Date().toISOString(),
        },
      }
    : state.swarms;
  const agents = mergeAgents({ ...state, swarms }, [agent], [], swarmId);
  const graph = buildGraphFromAgents(Object.values(agents).filter((entry) => entry.swarmId === swarmId));
  swarmStore.setState({ swarms, agents, graphBySwarm: { ...state.graphBySwarm, [swarmId]: graph } });
  return agents[agent.id];
}

async function sendMessage(
  swarmId: string,
  content: string,
  options: SendAgentMessageOptions = {},
): Promise<SwarmMessage | null> {
  const trimmed = content.trim();
  if (!swarmId || !trimmed) throw new Error('Message content is required');
  const state = swarmStore.getState();
  const targetAgentId =
    options.toAgentId ??
    state.activeAgentId ??
    state.swarms[swarmId]?.agentIds[0] ??
    Object.values(state.agents).find((agent) => agent.swarmId === swarmId && agent.parentAgentId === null)?.id ??
    null;
  const previousMessages = state.messagesByAgent;
  let temp: SwarmMessage | null = null;
  if (targetAgentId) {
    temp = {
      id: `pending-message-${Date.now()}`,
      swarmId,
      fromAgentId: options.fromAgentId ?? 'user',
      toAgentId: targetAgentId,
      kind: options.toAgentId === 'all' ? 'broadcast' : 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    swarmStore.setState({ messagesByAgent: appendMessage(state.messagesByAgent, targetAgentId, temp) });
  }
  try {
    const response = await sendAgentMessage(swarmId, trimmed, options);
    const message = normalizeMessage(response, swarmId);
    const latest = swarmStore.getState();
    const messagesByAgent = { ...latest.messagesByAgent };
    const targetKey = targetAgentId ?? message?.toAgentId ?? undefined;
    if (temp && targetKey) {
      messagesByAgent[targetKey] = (messagesByAgent[targetKey] ?? []).filter((entry) => entry.id !== temp.id);
    }
    if (message) {
      const key = message.toAgentId ?? targetKey ?? 'broadcast';
      messagesByAgent[key] = appendMessage(messagesByAgent, key, message)[key] ?? [];
    }
    swarmStore.setState({ messagesByAgent });
    return message;
  } catch (error) {
    swarmStore.setState({ messagesByAgent: previousMessages, error: errorMessage(error) });
    throw error;
  }
}

function selectAgent(swarmId: string, agentId: string | null): void {
  const state = swarmStore.getState();
  if (swarmId) swarmStore.setState({ activeSwarmId: swarmId, activeAgentId: agentId });
  else swarmStore.setState({ activeAgentId: agentId, activeSwarmId: agentId ? state.activeSwarmId : null });
}

async function refreshSwarm(swarmId: string): Promise<void> {
  try {
    const [detail, graph] = await Promise.all([getSwarm(swarmId), getSwarmGraph(swarmId)]);
    const latest = swarmStore.getState();
    const swarm = normalizeSwarm(detail?.swarm);
    const swarms = swarm ? { ...latest.swarms, [swarm.id]: swarm } : latest.swarms;
    const incomingAgents = Array.isArray(detail?.agents)
      ? detail.agents.map((entry) => normalizeAgent(entry, swarmId)).filter((entry): entry is SwarmAgent => entry !== null)
      : [];
    const agents = mergeAgents({ ...latest, swarms }, incomingAgents, swarm?.agentIds, swarmId);
    const normalizedGraph = normalizeGraph(graph) ?? buildGraphFromAgents(Object.values(agents).filter((entry) => entry.swarmId === swarmId));
    let messagesByAgent = { ...latest.messagesByAgent };
    if (Array.isArray(detail?.messages)) {
      for (const raw of detail.messages) {
        const message = normalizeMessage(raw, swarmId);
        if (!message) continue;
        messagesByAgent = archiveMessage(messagesByAgent, message);
      }
    }
    swarmStore.setState({
      swarms,
      agents,
      graphBySwarm: { ...latest.graphBySwarm, [swarmId]: normalizedGraph },
      messagesByAgent,
    });
  } catch (error) {
    swarmStore.setState({ error: errorMessage(error) });
  }
}

async function abortSwarm(swarmId: string): Promise<void> {
  const previous = swarmStore.getState().swarms[swarmId];
  if (previous) {
    const swarms = { ...swarmStore.getState().swarms, [swarmId]: { ...previous, status: 'aborted' as SwarmStatus } };
    swarmStore.setState({ swarms });
  }
  try {
    await abortSwarmCommand(swarmId);
    const state = swarmStore.getState();
    const agents: Record<string, SwarmAgent> = {};
    for (const [id, agent] of Object.entries(state.agents)) {
      agents[id] =
        agent.swarmId === swarmId && (agent.status === 'running' || agent.status === 'idle')
          ? { ...agent, status: 'aborted', updatedAt: new Date().toISOString() }
          : agent;
    }
    const graph = buildGraphFromAgents(Object.values(agents).filter((entry) => entry.swarmId === swarmId));
    swarmStore.setState({ agents, graphBySwarm: { ...state.graphBySwarm, [swarmId]: graph } });
  } catch (error) {
    if (previous) swarmStore.setState({ swarms: { ...swarmStore.getState().swarms, [swarmId]: previous }, error: errorMessage(error) });
    else swarmStore.setState({ error: errorMessage(error) });
    throw error;
  }
}

function applySwarmEvent(payload: unknown): void {
  const unwrapped = unwrap(payload);
  if (!isRecord(unwrapped)) return;
  const state = swarmStore.getState();
  const swarmRaw = unwrapped.swarm;
  const swarm = normalizeSwarm(swarmRaw);
  const swarmId =
    swarm?.id ??
    readString(unwrapped, 'swarmId', 'swarm_id') ??
    (isRecord(swarmRaw) ? readString(swarmRaw, 'id') : undefined) ??
    state.activeSwarmId ??
    '';
  if (!swarmId) return;
  const swarms = swarm ? { ...state.swarms, [swarm.id]: { ...state.swarms[swarm.id], ...swarm } } : { ...state.swarms };
  const agentListRaw = unwrapped.agents;
  const incomingAgents = Array.isArray(agentListRaw)
    ? agentListRaw.map((entry) => normalizeAgent(entry, swarmId)).filter((entry): entry is SwarmAgent => entry !== null)
    : [];
  const singleAgentRaw = unwrapped.agent;
  const singleAgent = singleAgentRaw ? normalizeAgent(singleAgentRaw, swarmId) : normalizeAgent(unwrapped, swarmId);
  if (singleAgent) incomingAgents.push(singleAgent);
  const listedAgentIds = swarm?.agentIds ?? (Array.isArray(unwrapped.agent_ids) ? (unwrapped.agent_ids as string[]) : undefined);
  const agents = mergeAgents({ ...state, swarms }, incomingAgents, listedAgentIds, swarmId);
  // Single-agent swarm_updated frames carry no swarm object; derive a done swarm only once every known agent is done.
  const currentSwarm = swarms[swarmId];
  if (currentSwarm && !swarm?.status && singleAgent?.status === 'done' && currentSwarm.status !== 'done') {
    const known = Object.values(agents).filter((entry) => entry.swarmId === swarmId);
    if (known.length > 0 && known.every((entry) => entry.status === 'done')) {
      swarms[swarmId] = { ...currentSwarm, status: 'done', updatedAt: new Date().toISOString() };
    }
  }
  const incomingGraph = normalizeGraph(unwrapped.graph);
  const graph = incomingGraph ?? buildGraphFromAgents(Object.values(agents).filter((entry) => entry.swarmId === swarmId));
  const updates: Partial<SwarmStoreState> = {
    swarms,
    agents,
    graphBySwarm: { ...state.graphBySwarm, [swarmId]: graph },
  };
  if (!state.activeSwarmId) updates.activeSwarmId = swarmId;
  if (!state.activeAgentId) {
    const root = Object.values(agents).find((entry) => entry.swarmId === swarmId && entry.parentAgentId === null);
    if (root) updates.activeAgentId = root.id;
  }
  swarmStore.setState(updates);
}

function applyAgentEvent(payload: unknown): void {
  const unwrapped = unwrap(payload);
  if (!isRecord(unwrapped)) return;
  const state = swarmStore.getState();
  const messageRaw = unwrapped.message;
  const message = normalizeMessage(messageRaw, readString(unwrapped, 'swarmId', 'swarm_id') ?? '');
  const agentId =
    readString(unwrapped, 'agentId', 'agent_id') ??
    (message ? message.toAgentId ?? message.fromAgentId : undefined) ??
    (isRecord(messageRaw) ? readString(messageRaw, 'fromAgentId', 'from_agent_id', 'agentId', 'agent_id') : undefined) ??
    '';
  const swarmId =
    readString(unwrapped, 'swarmId', 'swarm_id') ??
    (agentId ? state.agents[agentId]?.swarmId : undefined) ??
    message?.swarmId ??
    state.activeSwarmId ??
    '';
  const agents = { ...state.agents };
  const existing = agentId ? agents[agentId] : undefined;
  const agentRaw = isRecord(unwrapped.agent) ? unwrapped.agent : null;
  const status = normalizeAgentStatus(
    unwrapped.status ?? (agentRaw ? agentRaw.status : undefined),
  );
  if (existing && (status || message || typeof unwrapped.lastMessage === 'string' || typeof unwrapped.last_message === 'string')) {
    agents[agentId] = {
      ...existing,
      ...(agentRaw ? normalizeAgent(agentRaw, swarmId ?? existing.swarmId) ?? {} : {}),
      ...(status ? { status } : {}),
      ...(message && message.fromAgentId === agentId && message.kind === 'assistant' ? { lastMessage: message.content } : {}),
      ...(typeof (unwrapped.lastMessage ?? unwrapped.last_message) === 'string'
        ? { lastMessage: String(unwrapped.lastMessage ?? unwrapped.last_message) }
        : {}),
      updatedAt: readString(unwrapped, 'updatedAt', 'updated_at') ?? new Date().toISOString(),
    };
  } else if (status && agentId && swarmId) {
    const fresh = normalizeAgent(agentRaw ? { ...agentRaw, id: agentId, swarmId, status } : { ...unwrapped, id: agentId, swarmId, status }, swarmId);
    if (fresh) agents[agentId] = fresh;
  }
  let messagesByAgent = state.messagesByAgent;
  if (message) {
    messagesByAgent = archiveMessage(messagesByAgent, message, agentId);
  }
  const swarms = swarmId && state.swarms[swarmId]
    ? { ...state.swarms, [swarmId]: { ...state.swarms[swarmId], updatedAt: new Date().toISOString(), ...(status === 'done' ? { status: 'done' as SwarmStatus } : {}) } }
    : state.swarms;
  const graph = swarmId
    ? normalizeGraph(unwrapped.graph) ?? buildGraphFromAgents(Object.values(agents).filter((entry) => entry.swarmId === swarmId))
    : state.graphBySwarm;
  swarmStore.setState({
    agents,
    messagesByAgent,
    swarms,
    ...(swarmId ? { graphBySwarm: { ...state.graphBySwarm, [swarmId]: graph as SwarmGraph } } : {}),
  });
}

function handleServerEvent(event: ServerEvent): void {
  const type = typeof event.type === 'string' ? event.type : '';
  if (!type) return;
  if (type === SWARM_EVENTS.updated) {
    applySwarmEvent(event);
    return;
  }
  if (type === SWARM_EVENTS.agentEvent || type === SWARM_EVENTS.agentMessage) {
    applyAgentEvent(event);
  }
}

let listenerAttached = false;

export function initSwarmStore(): void {
  if (listenerAttached) return;
  listenerAttached = true;
  onServerEvent((event) => {
    handleServerEvent(event);
  });
}

initSwarmStore();

export const swarmActions = {
  loadSwarms,
  startSwarm,
  spawnAgent,
  sendMessage,
  selectAgent,
  refreshSwarm,
  abortSwarm,
  handleServerEvent,
  resetSwarmStore: () => {
    swarmStore.setState({ ...INITIAL_STATE, swarms: {}, agents: {}, messagesByAgent: {}, graphBySwarm: {} });
  },
};

export type SwarmActions = typeof swarmActions;

export function selectSwarmAgents(swarmId: string): (state: SwarmStoreState) => SwarmAgent[] {
  return (state) => Object.values(state.agents).filter((agent) => agent.swarmId === swarmId);
}

export function selectAgentMessages(agentId: string): (state: SwarmStoreState) => SwarmMessage[] {
  return (state) => state.messagesByAgent[agentId] ?? [];
}
