import { wsInvoke } from '@/protocol/client';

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

export type SwarmCommandName = (typeof SWARM_COMMANDS)[keyof typeof SWARM_COMMANDS];

export const SWARM_EVENTS = {
  updated: 'swarm_updated',
  agentEvent: 'swarm_agent_event',
  agentMessage: 'swarm_agent_message',
} as const;

export type SwarmAgentStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted';

export type SwarmStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted';

export interface SwarmAgent {
  id: string;
  swarmId: string;
  parentAgentId: string | null;
  sessionId: string;
  name: string;
  role: string;
  title?: string;
  prompt: string;
  status: SwarmAgentStatus;
  modelId?: string;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string;
  depth: number;
}

export type SwarmAgentRecord = SwarmAgent;

export interface Swarm {
  id: string;
  rootSessionId: string;
  title: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
  status: SwarmStatus;
  agentIds: string[];
}

export type SwarmRecord = Swarm;

export type SwarmMessageKind = 'user' | 'assistant' | 'system' | 'tool' | 'broadcast';

export interface SwarmMessage {
  id: string;
  swarmId: string;
  fromAgentId: string;
  toAgentId: string | null;
  kind: SwarmMessageKind;
  content: string;
  createdAt: string;
  sessionId?: string;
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

export interface SwarmStartOptions {
  name?: string;
  count?: number;
  modelId?: string;
  workspaceId?: string;
}

export interface SwarmStartResponse {
  swarm: Swarm;
  agents?: SwarmAgent[];
  sessionId?: string;
}

export interface SwarmGetResponse {
  swarm: Swarm;
  agents?: SwarmAgent[];
  messages?: SwarmMessage[];
}

export interface SwarmListResponse {
  swarms: Swarm[];
}

export interface SpawnAgentInput {
  parentAgentId: string | null;
  name: string;
  role?: string;
  prompt: string;
  modelId?: string;
}

export interface SendAgentMessageOptions {
  fromAgentId?: string | null;
  toAgentId?: string | 'all' | null;
}

export async function startSwarm(
  sessionId: string,
  prompt: string,
  options: SwarmStartOptions = {},
): Promise<SwarmStartResponse> {
  const params: Record<string, unknown> = {
    session_id: sessionId,
    prompt,
  };
  if (options.name) params.name = options.name;
  if (options.modelId) {
    params.model_id = options.modelId;
    params.modelId = options.modelId;
  }
  const extra: Record<string, unknown> = {};
  if (options.count !== undefined) extra.count = options.count;
  if (options.workspaceId) extra.workspaceId = options.workspaceId;
  if (Object.keys(extra).length > 0) params.options = extra;
  return wsInvoke<SwarmStartResponse>(SWARM_COMMANDS.start, params);
}

export async function spawnAgent(swarmId: string, input: SpawnAgentInput): Promise<SwarmAgent> {
  return wsInvoke<SwarmAgent>(SWARM_COMMANDS.spawn, {
    swarm_id: swarmId,
    parent_agent_id: input.parentAgentId,
    name: input.name,
    ...(input.role ? { role: input.role } : {}),
    prompt: input.prompt,
    ...(input.modelId ? { model_id: input.modelId } : {}),
  });
}

export async function sendAgentMessage(
  swarmId: string,
  content: string,
  options: SendAgentMessageOptions = {},
): Promise<SwarmMessage> {
  return wsInvoke<SwarmMessage>(SWARM_COMMANDS.send, {
    swarm_id: swarmId,
    from_agent_id: options.fromAgentId ?? null,
    to_agent_id: options.toAgentId ?? null,
    content,
  });
}

export async function listSwarms(): Promise<Swarm[]> {
  const response = await wsInvoke<SwarmListResponse | Swarm[]>(SWARM_COMMANDS.list, {});
  if (Array.isArray(response)) return response;
  return Array.isArray(response?.swarms) ? response.swarms : [];
}

export async function getSwarm(swarmId: string): Promise<SwarmGetResponse> {
  return wsInvoke<SwarmGetResponse>(SWARM_COMMANDS.get, { swarm_id: swarmId });
}

export async function getSwarmGraph(swarmId: string): Promise<SwarmGraph> {
  return wsInvoke<SwarmGraph>(SWARM_COMMANDS.graph, { swarm_id: swarmId });
}

export async function abortSwarm(swarmId: string): Promise<unknown> {
  return wsInvoke<unknown>(SWARM_COMMANDS.abort, { swarm_id: swarmId });
}

export async function deleteAgent(swarmId: string, agentId: string): Promise<unknown> {
  return wsInvoke<unknown>(SWARM_COMMANDS.deleteAgent, { swarm_id: swarmId, agent_id: agentId });
}
