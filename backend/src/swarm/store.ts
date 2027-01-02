import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { deleteRecord, getRecord, listRecords, upsertRecord } from '../db';

export const SWARM_COLLECTION = 'swarms';
export const SWARM_AGENT_COLLECTION = 'swarm_agents';
export const SWARM_MESSAGE_COLLECTION = 'swarm_messages';

export const SWARM_EVENTS = {
  updated: 'swarm_updated',
  agentEvent: 'swarm_agent_event',
  message: 'swarm_agent_message',
  agentMessage: 'swarm_agent_message',
} as const;

export type SwarmAgentStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted';
export type SwarmStatus = SwarmAgentStatus;
export type SwarmMessageKind = 'user' | 'assistant' | 'system' | 'tool' | 'broadcast';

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

export interface SwarmAgentRecord {
  id: string;
  swarmId: string;
  parentAgentId: string | null;
  parentSessionId?: string;
  rootSessionId?: string;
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
  workspaceId?: string;
}

export interface SwarmMessage {
  id: string;
  swarmId: string;
  fromAgentId: string | null;
  toAgentId: string | null;
  kind: SwarmMessageKind;
  content: string;
  createdAt: string;
  sessionId?: string;
  parentSessionId?: string;
}

export interface CreateSwarmInput {
  rootSessionId: string;
  title?: string;
  prompt?: string;
  status?: SwarmStatus;
}

export interface SwarmAgentInput {
  id?: string;
  swarmId?: string;
  parentSessionId?: string;
  rootSessionId?: string;
  parentAgentId?: string | null;
  sessionId: string;
  name: string;
  role?: string;
  title?: string;
  prompt?: string;
  status?: SwarmAgentStatus;
  modelId?: string;
  lastMessage?: string;
  depth?: number;
  workspaceId?: string;
}

export interface AppendMessageInput {
  swarmId?: string;
  parentSessionId?: string;
  fromAgentId: string | null;
  toAgentId: string | null;
  kind?: SwarmMessageKind;
  content: string;
  sessionId?: string;
}

let lastTimestampMs = 0;

const ISO_PREFIX = (): string => {
  const now = Date.now();
  lastTimestampMs = now > lastTimestampMs ? now : lastTimestampMs + 1;
  return new Date(lastTimestampMs).toISOString();
};

function byCreatedAt(a: { createdAt: string; id?: string }, b: { createdAt: string; id?: string }): number {
  const diff = String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''));
  return diff !== 0 ? diff : String(a.id ?? '').localeCompare(String(b.id ?? ''));
}

export function createSwarm(db: DatabaseSync, input: CreateSwarmInput): SwarmRecord {
  const now = ISO_PREFIX();
  const prompt = typeof input.prompt === 'string' ? input.prompt : '';
  const swarm: SwarmRecord = {
    id: `swarm_${randomUUID()}`,
    rootSessionId: input.rootSessionId,
    title: (input.title ?? prompt).slice(0, 80) || 'Sub-agents',
    prompt,
    createdAt: now,
    updatedAt: now,
    status: input.status ?? 'idle',
    agentIds: [],
  };
  upsertRecord(db, SWARM_COLLECTION, swarm.id, swarm);
  return swarm;
}

export function getSwarm(db: DatabaseSync, swarmId: string): SwarmRecord | undefined {
  return getRecord<SwarmRecord>(db, SWARM_COLLECTION, swarmId);
}

export function listSwarms(db: DatabaseSync): SwarmRecord[] {
  return listRecords<SwarmRecord>(db, SWARM_COLLECTION)
    .filter((swarm) => swarm && typeof swarm.id === 'string')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}

export function updateSwarm(
  db: DatabaseSync,
  swarmId: string,
  patch: Partial<Omit<SwarmRecord, 'id' | 'createdAt'>>,
): SwarmRecord | undefined {
  const existing = getSwarm(db, swarmId);
  if (!existing) return undefined;
  const next: SwarmRecord = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: ISO_PREFIX(),
    agentIds: patch.agentIds ? [...patch.agentIds] : existing.agentIds,
  };
  upsertRecord(db, SWARM_COLLECTION, next.id, next);
  return next;
}

function definedFields(input: SwarmAgentInput): Partial<SwarmAgentRecord> {
  const fields: Partial<SwarmAgentRecord> = {};
  if (input.parentAgentId !== undefined) fields.parentAgentId = input.parentAgentId;
  if (input.parentSessionId !== undefined) fields.parentSessionId = input.parentSessionId;
  if (input.rootSessionId !== undefined) fields.rootSessionId = input.rootSessionId;
  if (input.sessionId !== undefined) fields.sessionId = input.sessionId;
  if (input.name !== undefined) fields.name = input.name;
  if (input.role !== undefined) fields.role = input.role;
  if (input.title !== undefined) fields.title = input.title;
  if (input.prompt !== undefined) fields.prompt = input.prompt;
  if (input.status !== undefined) fields.status = input.status;
  if (input.modelId !== undefined) fields.modelId = input.modelId;
  if (input.lastMessage !== undefined) fields.lastMessage = input.lastMessage;
  if (input.depth !== undefined) fields.depth = input.depth;
  if (input.workspaceId !== undefined) fields.workspaceId = input.workspaceId;
  return fields;
}

function groupOf(db: DatabaseSync): Map<string, SwarmAgentRecord[]> {
  const map = new Map<string, SwarmAgentRecord[]>();
  for (const agent of listRecords<SwarmAgentRecord>(db, SWARM_AGENT_COLLECTION)) {
    if (!agent || typeof agent.id !== 'string') continue;
    const keys = new Set<string>();
    if (agent.swarmId) keys.add(agent.swarmId);
    if (agent.parentSessionId) keys.add(agent.parentSessionId);
    if (agent.rootSessionId) keys.add(agent.rootSessionId);
    for (const key of keys) {
      const bucket = map.get(key) ?? [];
      bucket.push(agent);
      map.set(key, bucket);
    }
  }
  return map;
}

export function upsertAgent(db: DatabaseSync, input: SwarmAgentInput): SwarmAgentRecord {
  const now = ISO_PREFIX();
  const existing = input.id ? getAgent(db, input.id) : undefined;
  const fields = definedFields(input);
  let record: SwarmAgentRecord;
  if (existing) {
    record = { ...existing, ...fields, id: existing.id, swarmId: existing.swarmId, updatedAt: now };
  } else {
    const swarmId = input.swarmId ?? input.parentSessionId ?? input.sessionId;
    record = {
      id: input.id ?? `agent_${randomUUID()}`,
      swarmId,
      parentAgentId: input.parentAgentId ?? null,
      ...(input.parentSessionId !== undefined
        ? { parentSessionId: input.parentSessionId }
        : input.swarmId && input.swarmId !== input.sessionId
          ? { parentSessionId: input.swarmId }
          : {}),
      ...(input.rootSessionId !== undefined ? { rootSessionId: input.rootSessionId } : {}),
      sessionId: input.sessionId,
      name: input.name,
      role: input.role ?? 'worker',
      title: input.title ?? input.name,
      prompt: input.prompt ?? '',
      status: input.status ?? 'idle',
      ...(input.modelId !== undefined ? { modelId: input.modelId } : {}),
      ...(input.lastMessage !== undefined ? { lastMessage: input.lastMessage } : {}),
      ...(input.workspaceId !== undefined ? { workspaceId: input.workspaceId } : {}),
      createdAt: now,
      updatedAt: now,
      depth: input.depth ?? 0,
    };
  }
  upsertRecord(db, SWARM_AGENT_COLLECTION, record.id, record);
  const swarm = getSwarm(db, record.swarmId);
  if (swarm && !swarm.agentIds.includes(record.id)) {
    updateSwarm(db, swarm.id, { agentIds: [...swarm.agentIds, record.id] });
  }
  return record;
}

export function getAgent(db: DatabaseSync, agentId: string): SwarmAgentRecord | undefined {
  if (!agentId) return undefined;
  return getRecord<SwarmAgentRecord>(db, SWARM_AGENT_COLLECTION, agentId);
}

export function listAgents(db: DatabaseSync, groupId?: string): SwarmAgentRecord[] {
  const all = listRecords<SwarmAgentRecord>(db, SWARM_AGENT_COLLECTION)
    .filter((agent) => agent && typeof agent.id === 'string');
  if (!groupId) return all.sort((a, b) => a.depth - b.depth || byCreatedAt(a, b));
  const scope = groupOf(db).get(groupId) ?? [];
  const seen = new Set<string>();
  const rows: SwarmAgentRecord[] = [];
  for (const agent of scope) {
    if (seen.has(agent.id)) continue;
    seen.add(agent.id);
    rows.push(agent);
  }
  return rows.sort((a, b) => a.depth - b.depth || byCreatedAt(a, b));
}

export function listChildAgents(db: DatabaseSync, parentSessionId: string): SwarmAgentRecord[] {
  if (!parentSessionId) return [];
  return listAgents(db, parentSessionId).filter((agent) => agent.parentSessionId === parentSessionId || agent.sessionId !== parentSessionId);
}

export function findAgentBySession(db: DatabaseSync, sessionId: string): SwarmAgentRecord | undefined {
  if (!sessionId) return undefined;
  const matches = listRecords<SwarmAgentRecord>(db, SWARM_AGENT_COLLECTION).filter((agent) => agent && agent.sessionId === sessionId);
  if (matches.length <= 1) return matches[0];
  return matches.sort((left, right) => byCreatedAt(right, left))[0];
}

export function findAgentByName(db: DatabaseSync, groupId: string | undefined, name: string): SwarmAgentRecord | undefined {
  if (!name) return undefined;
  const rows = listAgents(db, groupId);
  return rows.find((agent) => agent.name === name);
}

export function deleteAgent(db: DatabaseSync, agentId: string): boolean {
  const existing = getAgent(db, agentId);
  if (!existing) return false;
  deleteRecord(db, SWARM_AGENT_COLLECTION, agentId);
  const swarm = getSwarm(db, existing.swarmId);
  if (swarm && swarm.agentIds.includes(agentId)) {
    updateSwarm(db, swarm.id, { agentIds: swarm.agentIds.filter((id) => id !== agentId) });
  }
  return true;
}

export function appendMessage(db: DatabaseSync, input: AppendMessageInput): SwarmMessage {
  const swarmId = input.swarmId ?? input.parentSessionId ?? '';
  const message: SwarmMessage = {
    id: `smsg_${randomUUID()}`,
    swarmId,
    fromAgentId: input.fromAgentId,
    toAgentId: input.toAgentId,
    kind: input.kind ?? 'user',
    content: input.content,
    createdAt: ISO_PREFIX(),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.parentSessionId ? { parentSessionId: input.parentSessionId } : {}),
  };
  upsertRecord(db, SWARM_MESSAGE_COLLECTION, message.id, message);
  return message;
}

function loadAllMessages(db: DatabaseSync): SwarmMessage[] {
  return listRecords<SwarmMessage>(db, SWARM_MESSAGE_COLLECTION)
    .filter((message) => message && typeof message.id === 'string')
    .sort(byCreatedAt);
}

export function listMessages(db: DatabaseSync, groupId: string, agentId?: string): SwarmMessage[] {
  return loadAllMessages(db).filter((message) => {
    if (message.swarmId !== groupId && message.parentSessionId !== groupId) return false;
    if (!agentId) return true;
    return message.fromAgentId === agentId || message.toAgentId === agentId || message.kind === 'broadcast';
  });
}

export function getAgentMessages(db: DatabaseSync, agentId: string): SwarmMessage[] {
  return loadAllMessages(db).filter((message) => message.fromAgentId === agentId || message.toAgentId === agentId);
}

export function deleteMessage(db: DatabaseSync, messageId: string): boolean {
  if (!messageId || !getRecord<SwarmMessage>(db, SWARM_MESSAGE_COLLECTION, messageId)) return false;
  deleteRecord(db, SWARM_MESSAGE_COLLECTION, messageId);
  return true;
}
