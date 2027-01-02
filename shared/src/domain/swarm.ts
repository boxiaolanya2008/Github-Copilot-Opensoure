import { isRecord } from './sessions';

export const SWARM_COLLECTION = 'swarms';
export const SWARM_AGENT_COLLECTION = 'swarm_agents';
export const SWARM_MESSAGE_COLLECTION = 'swarm_messages';

// Compatibility RPC names kept for older callers; the UI and normal conversations no longer require them.
export const SWARM_COMMANDS = {
  start: 'swarm_start',
  spawn: 'swarm_spawn',
  send: 'swarm_send',
  list: 'swarm_list',
  get: 'swarm_get',
  status: 'swarm_status',
  abort: 'swarm_abort',
  graph: 'swarm_graph',
  deleteAgent: 'swarm_delete_agent',
} as const;

export const SWARM_EVENTS = {
  updated: 'swarm_updated',
  agentEvent: 'swarm_agent_event',
  message: 'swarm_agent_message',
  agentMessage: 'swarm_agent_message',
} as const;

export const SWARM_TOOL_NAMES = [
  'spawn_subagent',
  'send_agent_message',
  'list_agents',
  'wait_agent',
  'cancel_agent',
] as const;

export type SwarmToolName = (typeof SWARM_TOOL_NAMES)[number];

export const SWARM_AGENT_STATUSES = ['idle', 'running', 'done', 'error', 'aborted'] as const;

export type SwarmAgentStatus = (typeof SWARM_AGENT_STATUSES)[number];

export const SWARM_STATUSES = ['idle', 'running', 'done', 'error', 'aborted'] as const;

export type SwarmStatus = (typeof SWARM_STATUSES)[number];

export const SWARM_MESSAGE_KINDS = ['user', 'assistant', 'system', 'tool', 'broadcast'] as const;

export type SwarmMessageKind = (typeof SWARM_MESSAGE_KINDS)[number];

export const SWARM_MAX_DEPTH = 4;

export interface SwarmAgentRecord {
  id: string;
  swarmId: string;
  parentAgentId: string | null;
  sessionId: string;
  name: string;
  role: string;
  title: string;
  prompt: string;
  status: SwarmAgentStatus;
  modelId?: string;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string;
  depth: number;
  parentSessionId?: string;
  rootSessionId?: string;
}

export interface SwarmRecord {
  id: string;
  rootSessionId: string;
  title: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
  status: SwarmStatus;
  agentIds: string[];
}

export interface SwarmMessage {
  id: string;
  swarmId: string;
  fromAgentId: string;
  toAgentId: string | null;
  kind: SwarmMessageKind;
  content: string;
  createdAt: string;
  sessionId?: string;
  parentSessionId?: string;
}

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

export interface SwarmStartParams {
  sessionId?: string;
  session_id?: string;
  prompt: string;
  title?: string;
  model?: string;
  modelId?: string;
  model_id?: string;
  maxAgents?: number;
}

export interface SwarmStartResponse {
  swarm: SwarmRecord;
  agents: SwarmAgentRecord[];
}

export interface SwarmSpawnParams {
  swarmId?: string;
  swarm_id?: string;
  sessionId?: string;
  session_id?: string;
  parentSessionId?: string;
  parent_session_id?: string;
  parentAgentId?: string | null;
  parent_agent_id?: string | null;
  name?: string;
  role?: string;
  title?: string;
  prompt: string;
  modelId?: string;
  model_id?: string;
}

export interface SwarmSpawnResponse {
  agent: SwarmAgentRecord;
  swarm: SwarmRecord | null;
}

export interface SwarmSendParams {
  swarmId?: string;
  swarm_id?: string;
  sessionId?: string;
  session_id?: string;
  parentSessionId?: string;
  parent_session_id?: string;
  fromAgentId?: string;
  from_agent_id?: string;
  fromSessionId?: string;
  from_session_id?: string;
  toAgentId?: string | null;
  to_agent_id?: string | null;
  toAgentName?: string | null;
  to_agent_name?: string | null;
  toSessionId?: string | null;
  to_session_id?: string | null;
  content: string;
  kind?: SwarmMessageKind;
}

export interface SwarmSendResponse {
  message: SwarmMessage;
}

export interface SwarmListResponse {
  swarms: SwarmRecord[];
}

export interface SwarmGetParams {
  swarmId?: string;
  swarm_id?: string;
  sessionId?: string;
  session_id?: string;
}

export interface SwarmGetResponse {
  swarm: SwarmRecord | null;
  agents: SwarmAgentRecord[];
  messages: SwarmMessage[];
}

export interface SwarmStatusResponse {
  swarm: SwarmRecord | null;
  agents: SwarmAgentRecord[];
}

export interface SwarmAbortParams {
  swarmId?: string;
  swarm_id?: string;
}

export interface SwarmAbortResponse {
  swarmId: string;
  aborted: boolean;
}

export interface SwarmGraphParams {
  swarmId?: string;
  swarm_id?: string;
}

export type SwarmGraphResponse = SwarmGraph;

export interface SwarmDeleteAgentParams {
  swarmId?: string;
  swarm_id?: string;
  agentId?: string;
  agent_id?: string;
}

export interface SwarmDeleteAgentResponse {
  swarmId: string;
  agentId: string;
  deleted: boolean;
  swarm: SwarmRecord | null;
}

export function isSwarmAgentStatus(value: unknown): value is SwarmAgentStatus {
  return typeof value === 'string' && (SWARM_AGENT_STATUSES as readonly string[]).includes(value);
}

export function isSwarmStatus(value: unknown): value is SwarmStatus {
  return typeof value === 'string' && (SWARM_STATUSES as readonly string[]).includes(value);
}

export function isSwarmToolName(value: unknown): value is SwarmToolName {
  return typeof value === 'string' && (SWARM_TOOL_NAMES as readonly string[]).includes(value);
}

function pickString(raw: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

function normalizeStatus(value: unknown, fallback: SwarmAgentStatus): SwarmAgentStatus {
  return isSwarmAgentStatus(value) ? value : fallback;
}

export function normalizeSwarmAgent(raw: unknown, now = new Date().toISOString()): SwarmAgentRecord | null {
  if (!isRecord(raw)) return null;
  const id = pickString(raw, ['id', 'agentId', 'agent_id']);
  if (!id) return null;
  const parentSessionId = pickString(raw, ['parentSessionId', 'parent_session_id']);
  const rootSessionId = pickString(raw, ['rootSessionId', 'root_session_id', 'parentSessionId', 'parent_session_id']);
  const swarmId = pickString(raw, ['swarmId', 'swarm_id']) ?? parentSessionId ?? '';
  const createdAt = pickString(raw, ['createdAt', 'created_at']) ?? now;
  const updatedAt = pickString(raw, ['updatedAt', 'updated_at']) ?? createdAt;
  const parentRaw = raw.parentAgentId !== undefined ? raw.parentAgentId : raw.parent_agent_id;
  const parentAgentId = typeof parentRaw === 'string' && parentRaw.length > 0 ? parentRaw : null;
  const rawDepth = typeof raw.depth === 'number' && Number.isFinite(raw.depth) ? Math.floor(raw.depth) : parentAgentId ? 1 : 0;
  const depth = Math.max(0, Math.min(SWARM_MAX_DEPTH, rawDepth));
  const name = pickString(raw, ['name']) ?? id;
  const role = pickString(raw, ['role']) ?? 'worker';
  const record: SwarmAgentRecord = {
    id,
    swarmId,
    parentAgentId,
    sessionId: pickString(raw, ['sessionId', 'session_id']) ?? '',
    name,
    role,
    title: pickString(raw, ['title']) ?? name,
    prompt: typeof raw.prompt === 'string' ? raw.prompt : '',
    status: normalizeStatus(raw.status, 'idle'),
    createdAt,
    updatedAt,
    depth,
  };
  if (parentSessionId) record.parentSessionId = parentSessionId;
  if (rootSessionId) record.rootSessionId = rootSessionId;
  const modelId = pickString(raw, ['modelId', 'model_id', 'model']);
  if (modelId) record.modelId = modelId;
  const lastMessage = typeof raw.lastMessage === 'string' ? raw.lastMessage : typeof raw.last_message === 'string' ? raw.last_message : undefined;
  if (lastMessage !== undefined) record.lastMessage = lastMessage;
  return record;
}

export function normalizeSwarmRecord(raw: unknown, now = new Date().toISOString()): SwarmRecord | null {
  if (!isRecord(raw)) return null;
  const id = pickString(raw, ['id', 'swarmId', 'swarm_id']);
  if (!id) return null;
  const createdAt = pickString(raw, ['createdAt', 'created_at']) ?? now;
  const updatedAt = pickString(raw, ['updatedAt', 'updated_at']) ?? createdAt;
  const agentIds = Array.isArray(raw.agentIds)
    ? raw.agentIds.filter((value): value is string => typeof value === 'string' && value.length > 0)
    : Array.isArray(raw.agent_ids)
      ? raw.agent_ids.filter((value): value is string => typeof value === 'string' && value.length > 0)
      : [];
  return {
    id,
    rootSessionId: pickString(raw, ['rootSessionId', 'root_session_id', 'sessionId', 'session_id']) ?? '',
    title: pickString(raw, ['title']) ?? '',
    prompt: typeof raw.prompt === 'string' ? raw.prompt : '',
    createdAt,
    updatedAt,
    status: isSwarmStatus(raw.status) ? raw.status : 'idle',
    agentIds,
  };
}

export function normalizeSwarmMessage(raw: unknown): SwarmMessage | null {
  if (!isRecord(raw)) return null;
  const id = pickString(raw, ['id']);
  if (!id) return null;
  const kind = SWARM_MESSAGE_KINDS.includes(raw.kind as SwarmMessageKind) ? (raw.kind as SwarmMessageKind) : 'system';
  const toRaw = raw.toAgentId !== undefined ? raw.toAgentId : raw.to_agent_id;
  const toAgentId = typeof toRaw === 'string' && toRaw.length > 0 ? toRaw : null;
  const message: SwarmMessage = {
    id,
    swarmId: pickString(raw, ['swarmId', 'swarm_id']) ?? '',
    fromAgentId: pickString(raw, ['fromAgentId', 'from_agent_id']) ?? '',
    toAgentId,
    kind,
    content: typeof raw.content === 'string' ? raw.content : '',
    createdAt: pickString(raw, ['createdAt', 'created_at']) ?? new Date(0).toISOString(),
  };
  const sessionId = pickString(raw, ['sessionId', 'session_id']);
  if (sessionId) message.sessionId = sessionId;
  const parentSessionId = pickString(raw, ['parentSessionId', 'parent_session_id']);
  if (parentSessionId) message.parentSessionId = parentSessionId;
  return message;
}

export function buildSwarmGraph(
  swarm: Pick<SwarmRecord, 'id' | 'agentIds'>,
  agents: readonly SwarmAgentRecord[],
): SwarmGraph {
  const known = new Set(swarm.agentIds);
  const byId = new Map<string, SwarmAgentRecord>();
  for (const agent of agents) {
    if (known.size > 0 ? !known.has(agent.id) : agent.swarmId !== swarm.id) continue;
    byId.set(agent.id, agent);
  }
  const ordered = [...byId.values()].sort(
    (left, right) => left.depth - right.depth || left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
  );
  const nodes: SwarmGraphNode[] = ordered.map((agent) => ({
    id: agent.id,
    name: agent.name,
    role: agent.role,
    status: agent.status,
    depth: agent.depth,
    parentAgentId: agent.parentAgentId,
  }));
  const edges: SwarmGraphEdge[] = [];
  for (const agent of ordered) {
    if (agent.parentAgentId && byId.has(agent.parentAgentId)) {
      edges.push({ from: agent.parentAgentId, to: agent.id });
    }
  }
  return { nodes, edges };
}

export function deriveSwarmStatus(agents: readonly SwarmAgentRecord[], fallback: SwarmStatus = 'idle'): SwarmStatus {
  if (agents.length === 0) return fallback;
  if (agents.some((agent) => agent.status === 'running' || agent.status === 'idle')) {
    return agents.some((agent) => agent.status === 'running') ? 'running' : 'idle';
  }
  if (agents.some((agent) => agent.status === 'error')) return 'error';
  if (agents.every((agent) => agent.status === 'aborted')) return 'aborted';
  return 'done';
}

export type SubagentRecord = SwarmAgentRecord;
export type SubagentMessage = SwarmMessage;
