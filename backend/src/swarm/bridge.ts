import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AgentRunStateChange } from '../engine/index';
import { SESSION_COLLECTION, SESSION_EVENTS, isRecord } from '../../../shared/src/domain/sessions';
import { getRecord, listRecords, upsertRecord } from '../db';


export const SWARM_AGENT_COLLECTION = 'swarm_agents';
export const SWARM_MESSAGE_COLLECTION = 'swarm_messages';
export const SWARM_EVENTS = {
  updated: 'swarm_updated',
  agentEvent: 'swarm_agent_event',
  message: 'swarm_agent_message',
} as const;

export type SwarmAgentStatus = 'idle' | 'running' | 'done' | 'error' | 'aborted';
export type SwarmMessageKind = 'user' | 'assistant' | 'system' | 'tool' | 'broadcast';

export interface SwarmAgentRecordLike {
  id: string;
  swarmId: string;
  parentAgentId: string | null;
  parentSessionId?: string;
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
  listAgents?: (groupId: string) => SwarmAgentRecordLike[];
  listSwarms?: () => Array<{ id: string }>;
}

export interface SwarmToolManagerAdapter {
  spawnAgent(input: {
    swarmId?: string;
    sessionId?: string;
    parentSessionId?: string;
    parentAgentId?: string | null;
    name: string;
    role?: string;
    prompt: string;
    modelId?: string;
  }): SwarmAgentShape;
  sendMessage(input: {
    swarmId?: string;
    sessionId?: string;
    parentSessionId?: string;
    fromAgentId?: string | null;
    agentId: string;
    message: string;
  }): unknown;
  listAgents(groupId?: string): SwarmAgentShape[];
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
  const agentOf = (agentId: string | null | undefined): SwarmAgentRecordLike | undefined => {
    if (!agentId) return undefined;
    try {
      return manager.getAgent(agentId);
    } catch {
      return undefined;
    }
  };
  const scopeOf = (sessionId: string | undefined): { swarmId: string; agentId?: string } | undefined => {
    if (!sessionId || typeof manager.findScopeBySession !== 'function') return undefined;
    try {
      return manager.findScopeBySession(sessionId);
    } catch {
      return undefined;
    }
  };
  const resolveGroup = (candidate: string | undefined, fromAgentId: string | null | undefined, sessionId?: string): string => {
    if (candidate) return candidate;
    const from = agentOf(fromAgentId);
    if (from) return from.parentSessionId ?? from.swarmId;
    if (sessionId) {
      const scope = scopeOf(sessionId);
      if (scope) return scope.swarmId;
      return sessionId;
    }
    const swarms = typeof manager.listSwarms === 'function' ? manager.listSwarms() : [];
    return swarms.length > 0 ? swarms[swarms.length - 1].id : '';
  };
  const spawn = (
    manager.spawnAgent as unknown as (
      groupIdOrInput: string | Record<string, unknown>,
      options?: Record<string, unknown>,
      parentAgentId?: string | null,
    ) => SwarmAgentShape
  ).bind(manager);
  const send = (
    manager.sendMessage as unknown as (
      groupId: string,
      fromAgentId: string | null,
      toAgentId: string | null,
      content: string,
      options?: { kind?: SwarmMessageKind },
    ) => unknown
  ).bind(manager);
  return {
    spawnAgent(input) {
      const parentSessionId = input.parentSessionId ?? input.sessionId;
      const parentScope = scopeOf(parentSessionId);
      const parentAgentId = input.parentAgentId ?? parentScope?.agentId ?? null;
      const groupId = resolveGroup(input.swarmId, parentAgentId, parentSessionId);
      const options = {
        parentAgentId,
        ...(parentSessionId ? { parentSessionId, sessionId: parentSessionId } : {}),
        name: input.name,
        ...(input.role ? { role: input.role } : {}),
        prompt: input.prompt,
        ...(input.modelId ? { modelId: input.modelId } : {}),
      };
      if (!groupId) return spawn(options) as SwarmAgentShape;
      return spawn(groupId, options, parentAgentId) as SwarmAgentShape;
    },
    sendMessage(input) {
      const parentSessionId = input.parentSessionId ?? input.sessionId;
      const groupId = resolveGroup(input.swarmId, input.fromAgentId ?? null, parentSessionId);
      return send(groupId, input.fromAgentId ?? null, input.agentId, input.message);
    },
    listAgents(groupId) {
      if (groupId) return manager.listAgents(groupId) as SwarmAgentShape[];
      const swarms = typeof manager.listSwarms === 'function' ? manager.listSwarms() : [];
      if (swarms.length > 0) return swarms.flatMap((swarm) => manager.listAgents(swarm.id)) as SwarmAgentShape[];
      return manager.listAgents('') as SwarmAgentShape[];
    },
    cancelAgent(agentId) {
      const cancellable = manager as unknown as { cancelAgent?: (id: string) => unknown };
      return typeof cancellable.cancelAgent === 'function' ? cancellable.cancelAgent(agentId) : manager.abortAgent(agentId);
    },
    getAgent(agentId) {
      return agentOf(agentId) as SwarmAgentShape | undefined;
    },
    findScopeBySession(sessionId) {
      const scope = scopeOf(sessionId);
      if (scope) return scope;
      const agents = readAgentsSafe(manager);
      const agent = agents.find((entry) => entry.sessionId === sessionId);
      if (agent) return { swarmId: agent.parentSessionId ?? agent.swarmId, agentId: agent.id };
      const swarms = typeof manager.listSwarms === 'function' ? manager.listSwarms() : [];
      const swarm = swarms.find((entry) => (entry as { rootSessionId?: string }).rootSessionId === sessionId);
      if (!swarm) return undefined;
      const root = manager.listAgents(swarm.id).find((entry) => entry.parentAgentId === null);
      return root ? { swarmId: swarm.id, agentId: root.id } : undefined;
    },
  };
}

function readAgentsSafe(manager: SwarmToolManagerSource): SwarmAgentRecordLike[] {
  try {
    if (typeof manager.listSwarms === 'function') {
      const swarms = manager.listSwarms();
      if (swarms.length > 0) {
        const rows: SwarmAgentRecordLike[] = [];
        for (const swarm of swarms) {
          for (const agent of manager.listAgents(swarm.id)) rows.push(agent);
        }
        return rows;
      }
    }
    return manager.listAgents('');
  } catch {
    return [];
  }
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
  if (!id || !sessionId) return null;
  const parentSessionId = readString(raw.parentSessionId) ?? readString(raw.parent_session_id);
  const swarmId = readString(raw.swarmId) ?? readString(raw.swarm_id) ?? parentSessionId ?? readString(raw.parentAgentId) ?? 'default';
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
    ...(parentSessionId ? { parentSessionId } : {}),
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
  const { db, broadcast } = deps;
  // sessions.ts attaches the bridge with a manager getter resolved after construction, so read it lazily.
  const currentManager = (): SwarmManagerLike | null | undefined => deps.manager;
  const lastAssistantText = new Map<string, string>();
  const lastErrorText = new Map<string, string>();
  const attachedEngines = new WeakSet<object>();
  let engineRef: { startRun?: (sessionId: string, text: string, options?: Record<string, unknown>) => unknown; isRunning?: (sessionId: string) => boolean; cancelRun?: (sessionId: string) => unknown } | null = null;

  const readAgents = (): SwarmAgentRecordLike[] => {
    const agents: SwarmAgentRecordLike[] = [];
    for (const raw of listRecords<unknown>(db, SWARM_AGENT_COLLECTION)) {
      const agent = normalizeAgent(raw);
      if (agent) agents.push(agent);
    }
    return agents;
  };

  const listGroupAgents = (agent: SwarmAgentRecordLike): SwarmAgentRecordLike[] => {
    const manager = currentManager();
    if (manager && typeof manager.listAgents === 'function') {
      try {
        const listed = manager.listAgents(agent.parentSessionId ?? agent.swarmId);
        if (Array.isArray(listed) && listed.length > 0) {
          return listed.map((row) => normalizeAgent(row)).filter((row): row is SwarmAgentRecordLike => row !== null);
        }
      } catch {
        // Fall back to the stored agent collection.
      }
    }
    return readAgents().filter((entry) => entry.swarmId === agent.swarmId);
  };

  const findAgentBySessionId = (sessionId: string): SwarmAgentRecordLike | null => {
    const manager = currentManager();
    if (manager && typeof manager.findScopeBySession === 'function' && typeof manager.getAgent === 'function') {
      try {
        const scope = manager.findScopeBySession(sessionId);
        if (scope && typeof scope.agentId === 'string') {
          const agent = normalizeAgent(manager.getAgent(scope.agentId));
          if (agent) return agent;
        }
      } catch {
        // Fall through to collection lookup.
      }
    }
    const matches = readAgents().filter((agent) => agent.sessionId === sessionId);
    if (matches.length <= 1) return matches[0] ?? null;
    return matches.sort((left, right) => String(right.createdAt ?? '').localeCompare(String(left.createdAt ?? '')))[0] ?? null;
  };

  const findAgentById = (agentId: string): SwarmAgentRecordLike | null => {
    const manager = currentManager();
    if (manager && typeof manager.getAgent === 'function') {
      try {
        const agent = normalizeAgent(manager.getAgent(agentId));
        if (agent) return agent;
      } catch {
        // Fall through to collection lookup.
      }
    }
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
        swarmId: input.agent.swarmId,
        agent_id: input.agent.id,
        agentId: input.agent.id,
        sessionId: input.agent.sessionId,
        message,
      });
    }
    return message;
  };

  const broadcastAgentUpdated = (agent: SwarmAgentRecordLike): void => {
    const swarm = getRecord<Record<string, unknown>>(db, 'swarms', agent.swarmId);
    const siblings = listGroupAgents(agent);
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
      session_id: agent.sessionId,
      sessionId: agent.sessionId,
      parent_session_id: agent.parentSessionId ?? agent.swarmId,
      status: agent.status,
      agent,
    });
  };

  const ensureSubagentSession = (agent: SwarmAgentRecordLike): void => {
    const parentAgent = agent.parentAgentId ? findAgentById(agent.parentAgentId) : null;
    const parentSessionId = agent.parentSessionId ?? parentAgent?.sessionId ?? agent.sessionId;
    const existingRaw = getRecord<Record<string, unknown>>(db, SESSION_COLLECTION, agent.sessionId);
    const now = new Date().toISOString();
    if (!existingRaw) {
      const parentSession = getRecord<Record<string, unknown>>(db, SESSION_COLLECTION, parentSessionId);
      const record: Record<string, unknown> = {
        id: agent.sessionId,
        title: `${agent.name} · Sub-agent`.slice(0, 120),
        cwd: typeof parentSession?.cwd === 'string' ? parentSession.cwd : '',
        createdAt: now,
        updatedAt: now,
        sessionType: 'general_chat',
        executionLocation: 'local',
        ...(typeof parentSession?.workspaceId === 'string' ? { workspaceId: parentSession.workspaceId } : {}),
        ...(agent.modelId ? { model: agent.modelId, modelId: agent.modelId } : {}),
        status: 'working',
        isRunning: true,
        isLoading: false,
        hasUnread: false,
        pinned: false,
        archivedAt: null,
        parentSessionId,
        subagentName: agent.name,
        ...(agent.role ? { subagentRole: agent.role } : {}),
        swarmId: agent.swarmId,
        swarmAgentId: agent.id,
      };
      upsertRecord(db, SESSION_COLLECTION, agent.sessionId, record);
      broadcast({ type: SESSION_EVENTS.created, session_id: agent.sessionId, session: record });
      broadcast({ type: SESSION_EVENTS.changed });
      return;
    }
    const patch: Record<string, unknown> = {};
    if (existingRaw.parentSessionId !== parentSessionId) patch.parentSessionId = parentSessionId;
    if (existingRaw.subagentName !== agent.name) patch.subagentName = agent.name;
    if (agent.role && existingRaw.subagentRole !== agent.role) patch.subagentRole = agent.role;
    if (agent.modelId && existingRaw.modelId !== agent.modelId) patch.modelId = agent.modelId;
    if (Object.keys(patch).length === 0) return;
    const updated = { ...existingRaw, ...patch, updatedAt: now };
    upsertRecord(db, SESSION_COLLECTION, agent.sessionId, updated);
    broadcast({ type: SESSION_EVENTS.updated, session_id: agent.sessionId, session: updated });
  };

  const markRunning = (sessionId: string): boolean => {
    const agent = findAgentBySessionId(sessionId);
    if (!agent) return false;
    try {
      ensureSubagentSession(agent);
    } catch {
      // Session record sync is best-effort; agent status remains authoritative.
    }
    if (agent.status === 'running') return false;
    lastAssistantText.delete(sessionId);
    lastErrorText.delete(sessionId);
    broadcastAgentUpdated(saveAgent({ ...agent, status: 'running' }));
    syncSwarmStatus(agent.swarmId);
    return true;
  };

  const deliverViaManager = (
    child: SwarmAgentRecordLike,
    parent: SwarmAgentRecordLike,
    content: string,
  ): boolean => {
    const manager = currentManager();
    if (!manager || typeof manager.sendMessage !== 'function') return false;
    const groupId = child.parentSessionId ?? child.swarmId;
    try {
      manager.sendMessage(groupId, child.id, parent.id, content, { kind: 'system' });
      return true;
    } catch {
      // Try the object-call shape used by newer registry managers.
    }
    const flexible = (manager.sendMessage as unknown as (input: Record<string, unknown>) => unknown).bind(manager);
    try {
      flexible({
        swarmId: groupId,
        sessionId: groupId,
        parentSessionId: groupId,
        fromAgentId: child.id,
        toAgentId: parent.id,
        agentId: parent.id,
        message: content,
        content,
        kind: 'system',
      });
      return true;
    } catch {
      return false;
    }
  };

  const wakeParentSession = (parent: SwarmAgentRecordLike, content: string): void => {
    const engine = engineRef;
    if (!engine || typeof engine.startRun !== 'function') return;
    try {
      if (typeof engine.isRunning === 'function' && engine.isRunning(parent.sessionId)) return;
      engine.startRun(parent.sessionId, content, { ...(parent.modelId ? { modelId: parent.modelId } : {}) });
    } catch {
      // Parent wake-up is best-effort; the report is already persisted.
    }
  };

  const deliverParentReport = (child: SwarmAgentRecordLike, summary: string): void => {
    if (!child.parentAgentId) return;
    const parent = findAgentById(child.parentAgentId);
    if (!parent) return;
    const content = `Agent ${child.name} finished: ${summary}`;
    if (deliverViaManager(child, parent, content)) {
      wakeParentSession(parent, content);
      return;
    }
    const message = appendMessage({
      agent: { ...parent },
      kind: 'system',
      content,
      fromAgentId: parent.id,
      toAgentId: parent.id,
    });
    broadcast({ type: SWARM_EVENTS.message, swarmId: parent.swarmId, swarm_id: parent.swarmId, message, sessionId: parent.sessionId });
    wakeParentSession(parent, content);
  };

  const finishAgent = (
    agent: SwarmAgentRecordLike,
    status: 'done' | 'error' | 'aborted',
    summary: string,
  ): boolean => {
    if (TERMINAL_STATUSES.has(agent.status)) return false;
    try {
      ensureSubagentSession(agent);
    } catch {
      // Session record sync is best-effort.
    }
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
      const manager = currentManager();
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
    const manager = currentManager();
    if (!manager || typeof manager.flushQueue !== 'function') return;
    try {
      manager.flushQueue(agent.id);
    } catch {
      // Queued delivery failures must not interrupt run-state reporting.
    }
  };

  const syncSwarmStatus = (swarmId: string): void => {
    const manager = currentManager();
    if (manager && typeof manager.syncSwarmStatus === 'function') {
      try {
        manager.syncSwarmStatus(swarmId);
      } catch {
        // Status promotion is best-effort; agent records remain authoritative.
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
    engineRef = engine as unknown as typeof engineRef;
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
