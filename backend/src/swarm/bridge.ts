import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AgentRunStateChange } from '../engine/index';
import { isRecord } from '../../../shared/src/domain/sessions';
import { getRecord, listRecords, upsertRecord } from '../db';


export const SWARM_AGENT_COLLECTION = 'swarm_agents';
export const SWARM_MESSAGE_COLLECTION = 'swarm_messages';
export const SWARM_EVENTS = {
  updated: 'swarm_updated',
  agentEvent: 'swarm_agent_event',
} as const;

export type SwarmAgentStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted';
export type SwarmMessageKind = 'user' | 'assistant' | 'system' | 'tool' | 'broadcast';

export interface SwarmAgentRecordLike {
  id: string;
  swarmId: string;
  parentAgentId: string | null;
  sessionId: string;
  name: string;
  role?: string;
  title?: string;
  prompt?: string;
  modelId?: string;
  status: SwarmAgentStatus;
  lastMessage?: string;
  depth?: number;
  workspaceId?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface SwarmAgentShape extends SwarmAgentRecordLike {
  [key: string]: unknown;
}

export interface SwarmMessageRecordLike {
  id: string;
  swarmId: string;
  fromAgentId: string;
  toAgentId: string | null;
  kind: SwarmMessageKind;
  content: string;
  createdAt: string;
  sessionId?: string;
  [key: string]: unknown;
}

export interface SwarmManagerLike {
  sendMessage?: (
    swarmId: string,
    fromAgentId: string,
    toAgentId: string | null,
    content: string,
    options?: { kind?: SwarmMessageKind },
  ) => unknown;
  handleRunStateChange?: (change: { sessionId: string; phase: string }) => unknown;
  onAgentIdle?: (agentId: string) => unknown;
  flushQueue?: (agentId: string) => void;
  syncSwarmStatus?: (swarmId: string) => unknown;
  findScopeBySession?: (sessionId: string) => { swarmId: string; agentId?: string } | undefined;
  getAgent?: (agentId: string) => SwarmAgentRecordLike | undefined;
}

export interface SwarmToolManagerAdapter {
  spawnAgent(input: {
    swarmId?: string;
    parentAgentId?: string | null;
    name: string;
    role?: string;
    prompt: string;
    modelId?: string;
  }): SwarmAgentShape;
  sendMessage(input: { swarmId?: string; fromAgentId?: string | null; agentId: string; message: string }): unknown;
  listAgents(swarmId?: string): SwarmAgentShape[];
  cancelAgent(agentId: string): unknown;
  getAgent(agentId: string): SwarmAgentShape | undefined;
  findScopeBySession?(sessionId: string): { swarmId: string; agentId?: string } | undefined;
}

export interface SwarmToolManagerSource {
  getAgent(agentId: string): SwarmAgentRecordLike | undefined;
  listAgents(swarmId: string): SwarmAgentRecordLike[];
  listSwarms?: () => Array<{ id: string }>;
  findScopeBySession?: (sessionId: string) => { swarmId: string; agentId?: string } | undefined;
  spawnAgent: (...args: never[]) => unknown;
  sendMessage: (...args: never[]) => unknown;
  abortAgent(agentId: string): unknown;
}

export function createSwarmToolManagerAdapter(manager: SwarmToolManagerSource): SwarmToolManagerAdapter {
  const resolveSwarmId = (candidate: string | undefined, fromAgentId: string | null | undefined): string => {
    if (candidate) return candidate;
    if (fromAgentId) {
      const from = manager.getAgent(fromAgentId);
      if (from) return from.swarmId;
    }
    const swarms = typeof manager.listSwarms === 'function' ? manager.listSwarms() : [];
    return swarms.length > 0 ? swarms[swarms.length - 1].id : '';
  };
  const spawn = manager.spawnAgent as unknown as (
    swarmId: string,
    options: Record<string, unknown>,
    parentAgentId?: string | null,
  ) => SwarmAgentShape;
  const send = manager.sendMessage as unknown as (
    swarmId: string,
    fromAgentId: string | null,
    toAgentId: string | null,
    content: string,
    options?: { kind?: SwarmMessageKind },
  ) => unknown;
  return {
    spawnAgent(input) {
      const swarmId = resolveSwarmId(input.swarmId, input.parentAgentId ?? null);
      return spawn(
        swarmId,
        {
          parentAgentId: input.parentAgentId ?? null,
          name: input.name,
          ...(input.role ? { role: input.role } : {}),
          prompt: input.prompt,
          ...(input.modelId ? { modelId: input.modelId } : {}),
        },
        input.parentAgentId ?? null,
      );
    },
    sendMessage(input) {
      const swarmId = resolveSwarmId(input.swarmId, input.fromAgentId ?? null);
      return send(swarmId, input.fromAgentId ?? null, input.agentId, input.message);
    },
    listAgents(swarmId) {
      const agents = swarmId
        ? manager.listAgents(swarmId)
        : (typeof manager.listSwarms === 'function' ? manager.listSwarms() : []).flatMap((swarm) => manager.listAgents(swarm.id));
      return agents as SwarmAgentShape[];
    },
    cancelAgent(agentId) {
      const cancellable = manager as unknown as { cancelAgent?: (id: string) => unknown };
      return typeof cancellable.cancelAgent === 'function' ? cancellable.cancelAgent(agentId) : manager.abortAgent(agentId);
    },
    getAgent(agentId) {
      return manager.getAgent(agentId) as SwarmAgentShape | undefined;
    },
    findScopeBySession(sessionId) {
      if (typeof manager.findScopeBySession === 'function') {
        return manager.findScopeBySession(sessionId);
      }
      const agent = readAgentsSafe(manager).find((entry) => entry.sessionId === sessionId);
      if (agent) return { swarmId: agent.swarmId, agentId: agent.id };
      const swarms = typeof manager.listSwarms === 'function' ? manager.listSwarms() : [];
      const swarm = swarms.find((entry) => (entry as { rootSessionId?: string }).rootSessionId === sessionId);
      if (!swarm) return undefined;
      const root = manager.listAgents(swarm.id).find((entry) => entry.parentAgentId === null);
      return root ? { swarmId: swarm.id, agentId: root.id } : undefined;
    },
  };
}

function readAgentsSafe(manager: SwarmToolManagerSource): SwarmAgentRecordLike[] {
  const swarms = typeof manager.listSwarms === 'function' ? manager.listSwarms() : [];
  const rows: SwarmAgentRecordLike[] = [];
  for (const swarm of swarms) {
    for (const agent of manager.listAgents(swarm.id)) rows.push(agent);
  }
  return rows;
}

export interface SwarmBridgeDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
  manager?: SwarmManagerLike | null;
}

export interface SwarmBridge {
  attachToEngine<T extends object>(engine: T): T;
  handlePayload(payload: unknown): boolean;
  handleRunStateChange(change: AgentRunStateChange): boolean;
}

const TERMINAL_STATUSES = new Set<SwarmAgentStatus>(['done', 'error', 'aborted']);
const MAX_SUMMARY_LENGTH = 200;
const MAX_TOOL_TEXT_LENGTH = 500;

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function normalizeAgent(raw: unknown): SwarmAgentRecordLike | null {
  if (!isRecord(raw)) return null;
  const sessionId = readString(raw.sessionId) ?? readString(raw.session_id);
  const id = readString(raw.id);
  const swarmId = readString(raw.swarmId) ?? readString(raw.swarm_id);
  if (!id || !sessionId || !swarmId) return null;
  const statusRaw = raw.status;
  const status: SwarmAgentStatus =
    statusRaw === 'idle' || statusRaw === 'running' || statusRaw === 'done' || statusRaw === 'error' || statusRaw === 'aborted'
      ? statusRaw
      : 'idle';
  const parentAgentId = readString(raw.parentAgentId) ?? readString(raw.parent_agent_id) ?? null;
  return {
    ...raw,
    id,
    swarmId,
    sessionId,
    parentAgentId,
    name: readString(raw.name) ?? id,
    status,
  };
}

function truncate(text: string, max: number): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length > max ? `${compact.slice(0, max - 1)}…` : compact;
}

function describeValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

interface ParsedEvent {
  sessionId: string;
  eventType: string;
  sourceType?: string;
  eventId?: string;
  timestamp?: string;
  data: Record<string, unknown>;
}

function parsePayload(payload: unknown): ParsedEvent | null {
  if (!isRecord(payload)) return null;
  const sessionId = readString(payload.session_id) ?? readString(payload.sessionId);
  if (!sessionId) return null;
  const event = payload.event;
  if (payload.type === 'session_event' && isRecord(event)) {
    const eventType = readString(event.type);
    if (!eventType) return null;
    return {
      sessionId,
      eventType,
      ...(readString(event.source_type) ? { sourceType: readString(event.source_type) } : {}),
      ...(readString(event.id) ? { eventId: readString(event.id) } : {}),
      ...(readString(event.timestamp) ? { timestamp: readString(event.timestamp) } : {}),
      data: isRecord(event.data) ? event.data : {},
    };
  }
  const legacyType = readString(payload.type);
  if (legacyType && legacyType.includes('.') && payload.type !== 'session_event') {
    return {
      sessionId,
      eventType: legacyType,
      sourceType: legacyType,
      ...(readString(payload.timestamp) ? { timestamp: readString(payload.timestamp) } : {}),
      data: isRecord(payload.data) ? payload.data : payload,
    };
  }
  return null;
}

export function createSwarmBridge(deps: SwarmBridgeDeps): SwarmBridge {
  const { db, broadcast, manager } = deps;
  const lastAssistantText = new Map<string, string>();
  const lastErrorText = new Map<string, string>();
  const attachedEngines = new WeakSet<object>();

  const readAgents = (): SwarmAgentRecordLike[] => {
    const agents: SwarmAgentRecordLike[] = [];
    for (const raw of listRecords<unknown>(db, SWARM_AGENT_COLLECTION)) {
      const agent = normalizeAgent(raw);
      if (agent) agents.push(agent);
    }
    return agents;
  };

  const findAgentBySessionId = (sessionId: string): SwarmAgentRecordLike | null => {
    const matches = readAgents().filter((agent) => agent.sessionId === sessionId);
    if (matches.length <= 1) return matches[0] ?? null;
    return matches.sort((left, right) => String(right.createdAt ?? '').localeCompare(String(left.createdAt ?? '')))[0] ?? null;
  };

  const findAgentById = (agentId: string): SwarmAgentRecordLike | null => {
    const raw = getRecord<unknown>(db, SWARM_AGENT_COLLECTION, agentId);
    return normalizeAgent(raw);
  };

  const saveAgent = (agent: SwarmAgentRecordLike): SwarmAgentRecordLike => {
    const updated: SwarmAgentRecordLike = { ...agent, updatedAt: new Date().toISOString() };
    upsertRecord(db, SWARM_AGENT_COLLECTION, updated.id, updated);
    return updated;
  };

  const appendMessage = (input: {
    agent: SwarmAgentRecordLike;
    eventId?: string;
    kind: SwarmMessageKind;
    content: string;
    fromAgentId?: string;
    toAgentId?: string | null;
    timestamp?: string;
    broadcastEvent?: boolean;
  }): SwarmMessageRecordLike => {
    const message: SwarmMessageRecordLike = {
      id: `swm_${randomUUID()}`,
      swarmId: input.agent.swarmId,
      fromAgentId: input.fromAgentId ?? input.agent.id,
      toAgentId: input.toAgentId ?? null,
      kind: input.kind,
      content: input.content,
      createdAt: input.timestamp ?? new Date().toISOString(),
      sessionId: input.agent.sessionId,
    };
    upsertRecord(db, SWARM_MESSAGE_COLLECTION, message.id, message);
    if (input.broadcastEvent !== false) {
      broadcast({
        type: SWARM_EVENTS.agentEvent,
        swarm_id: input.agent.swarmId,
        agent_id: input.agent.id,
        message,
      });
    }
    return message;
  };

  const broadcastAgentUpdated = (agent: SwarmAgentRecordLike): void => {
    const swarm = getRecord<Record<string, unknown>>(db, 'swarms', agent.swarmId);
    const siblings = readAgents().filter((entry) => entry.swarmId === agent.swarmId);
    const agents = siblings.some((entry) => entry.id === agent.id)
      ? siblings.map((entry) => (entry.id === agent.id ? agent : entry))
      : [...siblings, agent];
    broadcast({
      type: SWARM_EVENTS.updated,
      swarm_id: agent.swarmId,
      swarmId: agent.swarmId,
      ...(swarm ? { swarm } : {}),
      agents,
      agent_id: agent.id,
      agentId: agent.id,
      status: agent.status,
      agent,
    });
  };

  const markRunning = (sessionId: string): boolean => {
    const agent = findAgentBySessionId(sessionId);
    if (!agent || agent.status === 'running') return false;
    lastAssistantText.delete(sessionId);
    lastErrorText.delete(sessionId);
    broadcastAgentUpdated(saveAgent({ ...agent, status: 'running' }));
    syncSwarmStatus(agent.swarmId);
    return true;
  };

  const deliverParentReport = (child: SwarmAgentRecordLike, summary: string): void => {
    if (!child.parentAgentId) return;
    const parent = findAgentById(child.parentAgentId);
    if (!parent) return;
    const content = `Agent ${child.name} finished: ${summary}`;
    let deliveredViaManager = false;
    if (manager && typeof manager.sendMessage === 'function') {
      try {
        manager.sendMessage(child.swarmId, child.id, parent.id, content, { kind: 'system' });
        deliveredViaManager = true;
      } catch {
        deliveredViaManager = false;
      }
    }
    if (!deliveredViaManager) {
      appendMessage({
        agent: { ...parent },
        kind: 'system',
        content,
        fromAgentId: parent.id,
        toAgentId: parent.id,
      });
    }
  };

  const finishAgent = (
    agent: SwarmAgentRecordLike,
    status: 'done' | 'error' | 'aborted',
    summary: string,
  ): boolean => {
    if (TERMINAL_STATUSES.has(agent.status)) return false;
    const text = truncate(summary, MAX_SUMMARY_LENGTH);
    lastAssistantText.delete(agent.sessionId);
    lastErrorText.delete(agent.sessionId);
    const updated = saveAgent({
      ...agent,
      status,
      ...(text.length > 0 ? { lastMessage: text } : {}),
    });
    broadcastAgentUpdated(updated);
    if (status !== 'aborted') deliverParentReport(updated, text.length > 0 ? text : status);
    const flushQueued = (): void => {
      try {
        if (typeof manager?.onAgentIdle === 'function') {
          manager.onAgentIdle(agent.id);
          return;
        }
        if (typeof manager?.handleRunStateChange === 'function') {
          manager.handleRunStateChange({
            sessionId: agent.sessionId,
            phase: status === 'done' ? 'completed' : status === 'error' ? 'failed' : 'aborted',
          });
        }
      } catch {
        // Queue flush after the terminal status is best-effort; the bridge already persisted it.
      }
    };
    flushQueued();
    syncSwarmStatus(agent.swarmId);
    return true;
  };

  const flushAgentQueue = (agent: SwarmAgentRecordLike): void => {
    if (!manager || typeof manager.flushQueue !== 'function') return;
    try {
      manager.flushQueue(agent.id);
    } catch {
      // Queued delivery failures must not interrupt run-state reporting.
    }
  };

  const syncSwarmStatus = (swarmId: string): void => {
    if (manager && typeof manager.syncSwarmStatus === 'function') {
      try {
        manager.syncSwarmStatus(swarmId);
      } catch {
        // Swarm status promotion is best-effort; agent records remain authoritative.
      }
    }
  };

  const handleRunStateChange = (change: AgentRunStateChange): boolean => {
    const agent = findAgentBySessionId(change.sessionId);
    if (!agent) return false;
    if (change.phase === 'start') return markRunning(change.sessionId);
    if (change.phase === 'completed') {
      const finished = finishAgent(agent, 'done', lastAssistantText.get(change.sessionId) ?? '');
      flushAgentQueue(findAgentBySessionId(change.sessionId) ?? agent);
      return finished;
    }
    if (change.phase === 'failed') {
      const finished = finishAgent(agent, 'error', readString(change.error) ?? 'Agent run failed');
      flushAgentQueue(findAgentBySessionId(change.sessionId) ?? agent);
      return finished;
    }
    if (change.phase === 'aborted') {
      const finished = finishAgent(agent, 'aborted', 'aborted');
      flushAgentQueue(findAgentBySessionId(change.sessionId) ?? agent);
      return finished;
    }
    return false;
  };

  const touchAgent = (agent: SwarmAgentRecordLike, patch: Partial<SwarmAgentRecordLike>): void => {
    const updated = saveAgent({ ...agent, ...patch });
    broadcastAgentUpdated(updated);
  };

  const handleParsedEvent = (parsed: ParsedEvent): boolean => {
    const agent = findAgentBySessionId(parsed.sessionId);
    if (!agent) return false;
    const data = parsed.data;
    const timestamp = parsed.timestamp;
    const eventType = parsed.eventType;
    const sourceType = parsed.sourceType ?? eventType;

    if (eventType === 'message_completed' || sourceType === 'assistant.message') {
      const content = readString(data.content) ?? readString(data.text) ?? '';
      if (content.length === 0) return false;
      lastAssistantText.set(parsed.sessionId, content);
      appendMessage({ agent, kind: 'assistant', content, ...(parsed.eventId ? { eventId: parsed.eventId } : {}), ...(timestamp ? { timestamp } : {}) });
      touchAgent(agent, { status: agent.status === 'idle' ? 'running' : agent.status, lastMessage: truncate(content, MAX_SUMMARY_LENGTH) });
      return true;
    }

    if (eventType === 'reasoning' || sourceType === 'assistant.reasoning') {
      const content = readString(data.reasoningText) ?? readString(data.content) ?? '';
      if (content.length === 0) return false;
      appendMessage({ agent, kind: 'system', content, ...(parsed.eventId ? { eventId: parsed.eventId } : {}), ...(timestamp ? { timestamp } : {}) });
      return true;
    }

    if (eventType === 'tool_call' || sourceType === 'tool.execution_start') {
      const toolName = readString(data.toolName) ?? 'tool';
      const argsText = truncate(describeValue(data.arguments), MAX_TOOL_TEXT_LENGTH);
      const content = argsText.length > 0 ? `Tool ${toolName} started: ${argsText}` : `Tool ${toolName} started`;
      appendMessage({ agent, kind: 'tool', content, ...(parsed.eventId ? { eventId: parsed.eventId } : {}), ...(timestamp ? { timestamp } : {}) });
      return true;
    }

    if (eventType === 'tool_result' || sourceType === 'tool.execution_complete') {
      const toolName = readString(data.toolName) ?? 'tool';
      const failed = data.success === false || (typeof data.status === 'string' && data.status !== 'completed' && data.status !== 'success');
      const resultText = truncate(describeValue(data.error ?? data.result), MAX_TOOL_TEXT_LENGTH);
      const headline = `Tool ${toolName} ${failed ? 'failed' : 'completed'}`;
      const content = resultText.length > 0 ? `${headline}: ${resultText}` : headline;
      appendMessage({ agent, kind: 'tool', content, ...(parsed.eventId ? { eventId: parsed.eventId } : {}), ...(timestamp ? { timestamp } : {}) });
      return true;
    }

    if (eventType === 'error' || sourceType === 'session.error') {
      const message = readString(data.message) ?? readString(data.error) ?? 'error';
      const errorType = readString(data.errorType);
      const content = errorType ? `[${errorType}] ${message}` : message;
      lastErrorText.set(parsed.sessionId, content);
      appendMessage({ agent, kind: 'system', content: `Error: ${content}`, ...(parsed.eventId ? { eventId: parsed.eventId } : {}), ...(timestamp ? { timestamp } : {}) });
      return true;
    }

    if (sourceType === 'session.idle' || (eventType === 'status' && data.phase === 'idle')) {
      const status: 'done' | 'error' | 'aborted' = data.failed === true ? 'error' : data.interrupted === true ? 'aborted' : 'done';
      const summary =
        status === 'done'
          ? lastAssistantText.get(parsed.sessionId) ?? agent.lastMessage ?? ''
          : status === 'aborted'
            ? 'Aborted'
            : readString(data.message) ?? readString(data.error) ?? lastErrorText.get(parsed.sessionId) ?? agent.lastMessage ?? 'Agent run failed';
      return finishAgent(agent, status, summary);
    }

    return false;
  };

  const handlePayload = (payload: unknown): boolean => {
    const parsed = parsePayload(payload);
    if (!parsed) return false;
    return handleParsedEvent(parsed);
  };

  const attachToEngine = <T extends object>(engine: T): T => {
    if (!engine || attachedEngines.has(engine)) return engine;
    attachedEngines.add(engine);
    const candidate = engine as unknown as {
      startRun?: (sessionId: string, text: string, options?: unknown) => unknown;
      cancelRun?: (sessionId: string) => unknown;
    };
    const originalStartRun = typeof candidate.startRun === 'function' ? candidate.startRun.bind(engine) : null;
    if (originalStartRun) {
      candidate.startRun = (sessionId: string, text: string, options?: unknown): unknown => {
        try {
          markRunning(sessionId);
        } catch {
          // Status sync must never block a run from starting.
        }
        return originalStartRun(sessionId, text, options);
      };
    }
    return engine;
  };

  return { attachToEngine, handlePayload, handleRunStateChange };
}
