import { createStore, useStore } from '@/lib/store';
import { onServerEvent } from '@/protocol/client';
import type { ServerEvent } from '@shared/protocol';
import {
  abortSwarm as abortSwarmCommand,
  getSwarm,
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
  type SwarmMessage,
  type SwarmStartOptions,
  type SwarmStatus,
} from '@/features/swarm/api';

export interface SwarmGraphNode {
  id: string;
  name: string;
  role: string;
  status: SwarmAgentStatus;
  depth: number;
  parentAgentId: string | null;
}

export interface SwarmGraphEdge {
  from: string;
  to: string;
}

export interface SwarmGraph {
  nodes: SwarmGraphNode[];
  edges: SwarmGraphEdge[];
}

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

const DEFAULT_GROUP_KEY = 'default';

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

function normalizeAgent(raw: unknown, fallbackGroupId = ''): SwarmAgent | null {
  const unwrapped = unwrap(raw);
  if (!isRecord(unwrapped)) return null;
  const id = readString(unwrapped, 'id', 'agent_id', 'agentId');
  if (!id) return null;
  const parentSessionId = readString(unwrapped, 'parentSessionId', 'parent_session_id', 'rootSessionId', 'root_session_id');
  const swarmId = readString(unwrapped, 'swarmId', 'swarm_id') ?? parentSessionId ?? fallbackGroupId;
  const now = new Date().toISOString();
  const parentRaw = unwrapped.parentAgentId ?? unwrapped.parent_agent_id;
  const agent: SwarmAgent = {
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
  if (parentSessionId) agent.parentSessionId = parentSessionId;
  return agent;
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
    rootSessionId: readString(unwrapped, 'rootSessionId', 'root_session_id', 'parentSessionId', 'parent_session_id', 'sessionId', 'session_id') ?? '',
    title: readString(unwrapped, 'title', 'name') ?? id,
    prompt: readString(unwrapped, 'prompt') ?? '',
    createdAt: readString(unwrapped, 'createdAt', 'created_at') ?? now,
    updatedAt: readString(unwrapped, 'updatedAt', 'updated_at') ?? now,
    status: normalizeAgentStatus(unwrapped.status) ?? 'idle',
    agentIds,
  };
}

function normalizeMessage(raw: unknown, fallbackGroupId = ''): SwarmMessage | null {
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
    swarmId: readString(unwrapped, 'swarmId', 'swarm_id', 'parentSessionId', 'parent_session_id') ?? fallbackGroupId,
    fromAgentId: readString(unwrapped, 'fromAgentId', 'from_agent_id', 'agentId', 'agent_id') ?? '',
    toAgentId: typeof toRaw === 'string' && toRaw.length > 0 ? toRaw : null,
    kind,
    content,
    createdAt: readString(unwrapped, 'createdAt', 'created_at', 'timestamp') ?? new Date().toISOString(),
    sessionId: readString(unwrapped, 'sessionId', 'session_id'),
  };
}

function deriveGroupStatus(agents: SwarmAgent[], fallback: SwarmStatus = 'idle'): SwarmStatus {
  if (agents.length === 0) return fallback;
  if (agents.some((agent) => agent.status === 'running')) return 'running';
  if (agents.some((agent) => agent.status === 'error')) return 'error';
  if (agents.some((agent) => agent.status === 'idle')) return 'idle';
  if (agents.every((agent) => agent.status === 'aborted')) return 'aborted';
  return 'done';
}

function groupOf(agent: SwarmAgent): string {
  return agent.swarmId || agent.parentSessionId || DEFAULT_GROUP_KEY;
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

function mergeAgents(
  state: SwarmStoreState,
  incoming: SwarmAgent[],
  listedAgentIds?: string[],
  groupId?: string,
): Record<string, SwarmAgent> {
  const agents = { ...state.agents };
  for (const agent of incoming) {
    agents[agent.id] = { ...agents[agent.id], ...agent };
  }
  if (groupId && listedAgentIds) {
    const now = new Date().toISOString();
    for (const id of listedAgentIds) {
      if (!agents[id]) {
        agents[id] = {
          id,
          swarmId: groupId,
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

function syncGroups(
  swarms: Record<string, Swarm>,
  agents: Record<string, SwarmAgent>,
  touchedGroupId?: string,
): Record<string, Swarm> {
  const next = { ...swarms };
  const byGroup = new Map<string, SwarmAgent[]>();
  for (const agent of Object.values(agents)) {
    if (touchedGroupId && groupOf(agent) !== touchedGroupId) continue;
    const key = groupOf(agent);
    const list = byGroup.get(key);
    if (list) list.push(agent);
    else byGroup.set(key, [agent]);
  }
  for (const [groupId, members] of byGroup) {
    const existing = next[groupId];
    const now = new Date().toISOString();
    const latest = members.reduce((acc, agent) => (agent.updatedAt > acc ? agent.updatedAt : acc), existing?.updatedAt ?? '');
    const root = members.find((agent) => agent.parentAgentId === null);
    next[groupId] = {
      id: groupId,
      rootSessionId: existing?.rootSessionId || root?.parentSessionId || root?.sessionId || '',
      title: existing?.title ?? groupId,
      prompt: existing?.prompt ?? '',
      createdAt: existing?.createdAt ?? now,
      updatedAt: latest || now,
      status: deriveGroupStatus(members, existing?.status ?? 'idle'),
      agentIds: members.map((agent) => agent.id),
    };
  }
  return next;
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

// Recipient-keyed: child→parent reports land in the parent's chat, parent→child messages in the child's.
function messageOwnerKey(message: SwarmMessage, fallbackAgentId: string): string {
  return message.toAgentId ?? message.fromAgentId ?? (fallbackAgentId || DEFAULT_GROUP_KEY);
}

function archiveMessage(
  messagesByAgent: Record<string, SwarmMessage[]>,
  message: SwarmMessage,
  fallbackAgentId = '',
): Record<string, SwarmMessage[]> {
  return appendMessage(messagesByAgent, messageOwnerKey(message, fallbackAgentId), message);
}

function rebuildGraphs(agents: Record<string, SwarmAgent>, base: Record<string, SwarmGraph>): Record<string, SwarmGraph> {
  const groups = new Set<string>(Object.keys(base));
  for (const agent of Object.values(agents)) groups.add(groupOf(agent));
  const graphs: Record<string, SwarmGraph> = { ...base };
  for (const groupId of groups) {
    const members = Object.values(agents).filter((agent) => groupOf(agent) === groupId);
    if (members.length > 0) graphs[groupId] = buildGraphFromAgents(members);
  }
  return graphs;
}

function resolveGroupId(
  agent: SwarmAgent | null | undefined,
  payloadGroupId: string | undefined,
  state: SwarmStoreState,
): string {
  return agent ? groupOf(agent) : payloadGroupId || state.activeSwarmId || DEFAULT_GROUP_KEY;
}

async function loadSwarms(): Promise<void> {
  swarmStore.setState({ loading: true, error: null });
  try {
    const listed = await listSwarms();
    const nextSwarms: Record<string, Swarm> = {};
    for (const raw of listed) {
      const swarm = normalizeSwarm(raw);
      if (swarm) nextSwarms[swarm.id] = swarm;
    }
    const loaded = await Promise.all(
      Object.keys(nextSwarms).map(async (id) => {
        try {
          return { id, detail: await getSwarm(id) };
        } catch {
          return null;
        }
      }),
    );
    const state = swarmStore.getState();
    let swarms = { ...nextSwarms };
    let agents = { ...state.agents };
    let messagesByAgent = { ...state.messagesByAgent };
    for (const entry of loaded) {
      if (!entry) continue;
      const { id, detail } = entry;
      const detailSwarm = normalizeSwarm(detail?.swarm);
      if (detailSwarm) swarms[id] = { ...swarms[id], ...detailSwarm };
      const incomingAgents = Array.isArray(detail?.agents)
        ? detail.agents.map((raw) => normalizeAgent(raw, id)).filter((raw): raw is SwarmAgent => raw !== null)
        : [];
      agents = mergeAgents({ ...state, swarms, agents }, incomingAgents, swarms[id]?.agentIds, id);
      if (Array.isArray(detail?.messages)) {
        for (const raw of detail.messages) {
          const message = normalizeMessage(raw, id);
          if (!message) continue;
          messagesByAgent = archiveMessage(messagesByAgent, message);
        }
      }
    }
    swarms = syncGroups(swarms, agents);
    const activeSwarmId =
      state.activeSwarmId && swarms[state.activeSwarmId]
        ? state.activeSwarmId
        : Object.keys(swarms).sort((left, right) => swarms[right].updatedAt.localeCompare(swarms[left].updatedAt))[0] ?? null;
    swarmStore.setState({
      swarms,
      agents,
      graphBySwarm: rebuildGraphs(agents, {}),
      messagesByAgent,
      activeSwarmId,
      loading: false,
      error: null,
    });
  } catch (error) {
    swarmStore.setState({ loading: false, error: errorMessage(error) });
  }
}

// Legacy entry kept for compatibility; sub-agents are spawned automatically from normal conversation turns.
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
    const groupId = swarm?.id ?? response?.sessionId ?? sessionId;
    const latest = swarmStore.getState();
    const swarms = { ...latest.swarms };
    delete swarms[tempId];
    if (swarm) swarms[swarm.id] = swarm;
    else swarms[groupId] = { ...optimistic, id: groupId, rootSessionId: sessionId };
    const rawAgents = Array.isArray(response?.agents) ? response.agents : response?.agent ? [response.agent] : [];
    const incomingAgents = rawAgents
      .map((entry) => normalizeAgent(entry, groupId))
      .filter((entry): entry is SwarmAgent => entry !== null);
    const agents = mergeAgents({ ...latest, swarms }, incomingAgents, swarm?.agentIds, groupId);
    const syncedSwarms = syncGroups(swarms, agents, groupId);
    const firstAgent = Object.values(agents).find((agent) => groupOf(agent) === groupId && agent.parentAgentId === null) ??
      Object.values(agents).find((agent) => groupOf(agent) === groupId);
    swarmStore.setState({
      swarms: syncedSwarms,
      agents,
      graphBySwarm: rebuildGraphs(agents, latest.graphBySwarm),
      activeSwarmId: groupId,
      activeAgentId: latest.activeAgentId && agents[latest.activeAgentId] ? latest.activeAgentId : firstAgent?.id ?? null,
      error: null,
    });
    return syncedSwarms[groupId];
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

async function spawnAgent(groupId: string, input: SpawnAgentInput): Promise<SwarmAgent> {
  const response = await spawnAgentCommand(groupId, input);
  const agent = normalizeAgent(response, groupId);
  if (!agent) throw new Error('Swarm spawn response was empty');
  const state = swarmStore.getState();
  const agents = mergeAgents(state, [agent], [], groupId);
  const swarms = syncGroups(state.swarms, agents, groupOf(agent));
  swarmStore.setState({
    swarms,
    agents,
    graphBySwarm: rebuildGraphs(agents, state.graphBySwarm),
  });
  return agents[agent.id];
}

async function sendMessage(
  groupId: string,
  content: string,
  options: SendAgentMessageOptions = {},
): Promise<SwarmMessage | null> {
  const trimmed = content.trim();
  if (!groupId || !trimmed) throw new Error('Message content is required');
  const state = swarmStore.getState();
  const members = Object.values(state.agents).filter((agent) => groupOf(agent) === groupId);
  const targetAgentId =
    options.toAgentId ??
    state.activeAgentId ??
    state.swarms[groupId]?.agentIds[0] ??
    members.find((agent) => agent.parentAgentId === null)?.id ??
    null;
  const previousMessages = state.messagesByAgent;
  let temp: SwarmMessage | null = null;
  if (targetAgentId) {
    temp = {
      id: `pending-message-${Date.now()}`,
      swarmId: groupId,
      fromAgentId: options.fromAgentId ?? 'user',
      toAgentId: targetAgentId,
      kind: options.toAgentId === 'all' ? 'broadcast' : 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    swarmStore.setState({ messagesByAgent: appendMessage(state.messagesByAgent, targetAgentId, temp) });
  }
  try {
    const response = await sendAgentMessage(groupId, trimmed, options);
    const message = normalizeMessage(response, groupId);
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

function selectAgent(groupId: string, agentId: string | null): void {
  const state = swarmStore.getState();
  if (groupId) swarmStore.setState({ activeSwarmId: groupId, activeAgentId: agentId });
  else swarmStore.setState({ activeAgentId: agentId, activeSwarmId: agentId ? state.activeSwarmId : null });
}

async function refreshSwarm(groupId: string): Promise<void> {
  try {
    const detail = await getSwarm(groupId);
    const latest = swarmStore.getState();
    const swarm = normalizeSwarm(detail?.swarm);
    const swarms = swarm ? { ...latest.swarms, [swarm.id]: { ...latest.swarms[swarm.id], ...swarm } } : { ...latest.swarms };
    const groupIdResolved = swarm?.id ?? groupId;
    const incomingAgents = Array.isArray(detail?.agents)
      ? detail.agents.map((entry) => normalizeAgent(entry, groupIdResolved)).filter((entry): entry is SwarmAgent => entry !== null)
      : [];
    const agents = mergeAgents({ ...latest, swarms }, incomingAgents, swarm?.agentIds, groupIdResolved);
    let messagesByAgent = { ...latest.messagesByAgent };
    if (Array.isArray(detail?.messages)) {
      for (const raw of detail.messages) {
        const message = normalizeMessage(raw, groupIdResolved);
        if (!message) continue;
        messagesByAgent = archiveMessage(messagesByAgent, message);
      }
    }
    swarmStore.setState({
      swarms: syncGroups(swarms, agents, groupIdResolved),
      agents,
      graphBySwarm: rebuildGraphs(agents, latest.graphBySwarm),
      messagesByAgent,
    });
  } catch (error) {
    swarmStore.setState({ error: errorMessage(error) });
  }
}

async function abortSwarm(groupId: string): Promise<void> {
  const previous = swarmStore.getState().swarms[groupId];
  if (previous) {
    const swarms = { ...swarmStore.getState().swarms, [groupId]: { ...previous, status: 'aborted' as SwarmStatus } };
    swarmStore.setState({ swarms });
  }
  try {
    await abortSwarmCommand(groupId);
    const state = swarmStore.getState();
    const agents: Record<string, SwarmAgent> = {};
    for (const [id, agent] of Object.entries(state.agents)) {
      agents[id] =
        groupOf(agent) === groupId && (agent.status === 'running' || agent.status === 'idle')
          ? { ...agent, status: 'aborted', updatedAt: new Date().toISOString() }
          : agent;
    }
    swarmStore.setState({
      agents,
      swarms: syncGroups(state.swarms, agents, groupId),
      graphBySwarm: rebuildGraphs(agents, state.graphBySwarm),
    });
  } catch (error) {
    if (previous) swarmStore.setState({ swarms: { ...swarmStore.getState().swarms, [groupId]: previous }, error: errorMessage(error) });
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
  const payloadGroupId =
    swarm?.id ??
    readString(unwrapped, 'swarmId', 'swarm_id', 'parentSessionId', 'parent_session_id') ??
    (isRecord(swarmRaw) ? readString(swarmRaw, 'id', 'swarmId', 'swarm_id') : undefined);
  const agentListRaw = unwrapped.agents;
  const singleAgentRaw = unwrapped.agent;
  const incomingAgents = Array.isArray(agentListRaw)
    ? agentListRaw.map((entry) => normalizeAgent(entry, payloadGroupId ?? '')).filter((entry): entry is SwarmAgent => entry !== null)
    : [];
  const singleAgent = singleAgentRaw ? normalizeAgent(singleAgentRaw, payloadGroupId ?? '') : normalizeAgent(unwrapped, payloadGroupId ?? '');
  if (singleAgent && !incomingAgents.some((entry) => entry.id === singleAgent.id)) incomingAgents.push(singleAgent);
  const groupId = resolveGroupId(singleAgent ?? incomingAgents[0], payloadGroupId, state);
  const listedAgentIds = swarm?.agentIds ?? (Array.isArray(unwrapped.agent_ids) ? (unwrapped.agent_ids as string[]) : undefined);
  const swarmsBase = swarm ? { ...state.swarms, [swarm.id]: { ...state.swarms[swarm.id], ...swarm } } : { ...state.swarms };
  const agents = mergeAgents({ ...state, swarms: swarmsBase }, incomingAgents, listedAgentIds, groupId);
  const swarms = syncGroups(swarmsBase, agents, swarm?.id ?? groupId);
  // Single-agent swarm_updated frames carry no swarm object; derive a done swarm only once every known agent is done.
  const currentSwarm = swarms[groupId];
  if (currentSwarm && !swarm?.status && singleAgent?.status === 'done' && currentSwarm.status !== 'done') {
    const known = Object.values(agents).filter((entry) => groupOf(entry) === groupId);
    if (known.length > 0 && known.every((entry) => entry.status === 'done' || entry.status === 'error')) {
      const hasError = known.some((entry) => entry.status === 'error');
      swarms[groupId] = { ...currentSwarm, status: hasError ? 'error' : 'done', updatedAt: new Date().toISOString() };
    }
  }
  const updates: Partial<SwarmStoreState> = {
    swarms,
    agents,
    graphBySwarm: rebuildGraphs(agents, state.graphBySwarm),
  };
  if (!state.activeSwarmId) updates.activeSwarmId = groupId;
  if (!state.activeAgentId) {
    const root = Object.values(agents).find((entry) => groupOf(entry) === groupId && entry.parentAgentId === null);
    if (root) updates.activeAgentId = root.id;
  }
  swarmStore.setState(updates);
}

function applyAgentEvent(payload: unknown): void {
  const unwrapped = unwrap(payload);
  if (!isRecord(unwrapped)) return;
  const state = swarmStore.getState();
  const messageRaw = unwrapped.message;
  const payloadGroupId = readString(unwrapped, 'swarmId', 'swarm_id', 'parentSessionId', 'parent_session_id');
  const message = normalizeMessage(messageRaw, payloadGroupId ?? '');
  const agentId =
    readString(unwrapped, 'agentId', 'agent_id') ??
    (message ? message.toAgentId ?? message.fromAgentId : undefined) ??
    (isRecord(messageRaw) ? readString(messageRaw, 'fromAgentId', 'from_agent_id', 'agentId', 'agent_id') : undefined) ??
    '';
  const agents = { ...state.agents };
  const existing = agentId ? agents[agentId] : undefined;
  const agentRaw = isRecord(unwrapped.agent) ? unwrapped.agent : null;
  const status = normalizeAgentStatus(
    unwrapped.status ?? (agentRaw ? agentRaw.status : undefined),
  );
  const groupId =
    payloadGroupId ??
    (existing ? groupOf(existing) : undefined) ??
    message?.swarmId ??
    state.activeSwarmId ??
    DEFAULT_GROUP_KEY;
  if (existing && (status || message || typeof unwrapped.lastMessage === 'string' || typeof unwrapped.last_message === 'string')) {
    agents[agentId] = {
      ...existing,
      ...(agentRaw ? normalizeAgent(agentRaw, groupId) ?? {} : {}),
      ...(status ? { status } : {}),
      ...(message && message.fromAgentId === agentId && message.kind === 'assistant' ? { lastMessage: message.content } : {}),
      ...(typeof (unwrapped.lastMessage ?? unwrapped.last_message) === 'string'
        ? { lastMessage: String(unwrapped.lastMessage ?? unwrapped.last_message) }
        : {}),
      updatedAt: readString(unwrapped, 'updatedAt', 'updated_at') ?? new Date().toISOString(),
    };
  } else if (status && agentId) {
    const fresh = normalizeAgent(agentRaw ? { ...agentRaw, id: agentId, swarmId: groupId, status } : { ...unwrapped, id: agentId, swarmId: groupId, status }, groupId);
    if (fresh) agents[agentId] = fresh;
  }
  let messagesByAgent = state.messagesByAgent;
  if (message) {
    messagesByAgent = archiveMessage(messagesByAgent, message, agentId);
  }
  const swarms = groupId && state.swarms[groupId]
    ? { ...state.swarms, [groupId]: { ...state.swarms[groupId], updatedAt: new Date().toISOString() } }
    : state.swarms;
  const syncedSwarms = groupId ? syncGroups(swarms, agents, groupId) : swarms;
  swarmStore.setState({
    agents,
    messagesByAgent,
    swarms: syncedSwarms,
    graphBySwarm: rebuildGraphs(agents, state.graphBySwarm),
  });
}

function handleServerEvent(event: ServerEvent): void {
  const type = typeof event.type === 'string' ? event.type : '';
  if (!type) return;
  if (type === SWARM_EVENTS.updated) {
    applySwarmEvent(event);
    return;
  }
  if (type === SWARM_EVENTS.agentEvent || type === SWARM_EVENTS.agentMessage || type === SWARM_EVENTS.message) {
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

export function selectSwarmAgents(groupId: string): (state: SwarmStoreState) => SwarmAgent[] {
  return (state) => Object.values(state.agents).filter((agent) => groupOf(agent) === groupId);
}

export function selectAgentMessages(agentId: string): (state: SwarmStoreState) => SwarmMessage[] {
  return (state) => state.messagesByAgent[agentId] ?? [];
}
