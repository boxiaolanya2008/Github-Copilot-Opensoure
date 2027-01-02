import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getRecord, upsertRecord } from '../db';
import { SESSION_COLLECTION, SESSION_EVENTS } from '../../../shared/src/domain/sessions';
import { SWARM_MAX_DEPTH } from '../../../shared/src/domain/swarm';
import {
  SWARM_EVENTS,
  appendMessage,
  createSwarm,
  deleteAgent as deleteAgentRecord,
  findAgentBySession,
  getAgent,
  getSwarm,
  listAgents,
  listMessages,
  listSwarms,
  updateSwarm,
  upsertAgent,
  type SwarmAgentRecord,
  type SwarmAgentStatus,
  type SwarmMessage,
  type SwarmMessageKind,
  type SwarmRecord,
  type SwarmStatus,
} from './store';

export interface SwarmRunHandle {
  runId?: string;
  sessionId?: string;
  userMessageId?: string;
  assistantMessageId?: string;
  modelId?: string;
}

export interface SwarmEngine {
  startRun(sessionId: string, userText: string, options?: Record<string, unknown>): SwarmRunHandle;
  cancelRun(sessionId: string): boolean;
  isRunning?(sessionId: string): boolean;
}

export interface SwarmManagerDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
  engine: SwarmEngine;
}

export interface StartSwarmOptions {
  title?: string;
  name?: string;
  role?: string;
  modelId?: string;
  workspaceId?: string;
  cwd?: string;
}

export interface SpawnAgentOptions {
  parentAgentId?: string | null;
  name: string;
  role?: string;
  prompt: string;
  modelId?: string;
  workspaceId?: string;
  parentSessionId?: string;
  sessionId?: string;
}

export interface SendMessageOptions {
  kind?: SwarmMessageKind;
}

export interface SpawnAgentObjectInput {
  swarmId?: string;
  parentSessionId?: string;
  sessionId?: string;
  parentAgentId?: string | null;
  name?: string;
  role?: string;
  prompt?: string;
  modelId?: string;
  workspaceId?: string;
}

export interface SendMessageObjectInput {
  swarmId?: string;
  sessionId?: string;
  parentSessionId?: string;
  fromAgentId?: string | null;
  fromSessionId?: string;
  toAgentId?: string | null;
  toAgentName?: string | null;
  toSessionId?: string | null;
  agentId?: string | null;
  content?: string;
  message?: string;
  kind?: SwarmMessageKind;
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

export interface SwarmStatusSummary {
  swarmId: string;
  status: SwarmStatus;
  agentCount: number;
  runningCount: number;
  agents: Array<{ id: string; name: string; role: string; status: SwarmAgentStatus }>;
}

interface QueuedDelivery {
  fromAgentId: string | null;
  content: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function buildSwarmGraph(_swarm: Pick<SwarmRecord, 'id'>, agents: SwarmAgentRecord[]): SwarmGraph {
  const ordered = [...agents].sort((a, b) => a.depth - b.depth || a.createdAt.localeCompare(b.createdAt));
  const ids = new Set(ordered.map((agent) => agent.id));
  const nodes: SwarmGraphNode[] = ordered.map((agent) => ({
    id: agent.id,
    name: agent.name,
    role: agent.role,
    status: agent.status,
    depth: agent.depth,
    parentAgentId: agent.parentAgentId,
  }));
  const edges: SwarmGraphEdge[] = ordered
    .filter((agent) => agent.parentAgentId !== null && ids.has(agent.parentAgentId))
    .map((agent) => ({ from: agent.parentAgentId as string, to: agent.id }));
  return { nodes, edges };
}

export class SwarmManager {
  private readonly db: DatabaseSync;
  private readonly broadcast: (payload: unknown) => void;
  private readonly engine: SwarmEngine;
  private readonly queues = new Map<string, QueuedDelivery[]>();
  private readonly lastAssistantContent = new Map<string, string>();
  private readonly queueWatchers = new Map<string, ReturnType<typeof setInterval>>();

  constructor(deps: SwarmManagerDeps) {
    this.db = deps.db;
    this.broadcast = deps.broadcast;
    this.engine = deps.engine;
  }

  private isLegacySwarm(groupId: string): SwarmRecord | undefined {
    return getSwarm(this.db, groupId);
  }

  private rootAgent(groupId: string): SwarmAgentRecord | undefined {
    return listAgents(this.db, groupId).find((agent) => agent.parentAgentId === null);
  }

  // Auto-register the main agent for a plain conversation session so sub-agent reports and
  // status broadcasts work without any swarm record or /swarm command.
  private ensureRootAgent(sessionId: string, hints: { modelId?: string; workspaceId?: string } = {}): SwarmAgentRecord {
    const existing = findAgentBySession(this.db, sessionId) ?? this.rootAgent(sessionId);
    if (existing) return existing;
    const session = getRecord<Record<string, unknown>>(this.db, SESSION_COLLECTION, sessionId);
    const sessionModel =
      (typeof session?.modelId === 'string' && session.modelId) ||
      (typeof session?.model === 'string' && session.model) ||
      undefined;
    const modelId = hints.modelId ?? sessionModel;
    const workspaceId =
      hints.workspaceId ?? (typeof session?.workspaceId === 'string' ? session.workspaceId : undefined);
    return upsertAgent(this.db, {
      swarmId: sessionId,
      parentSessionId: sessionId,
      rootSessionId: sessionId,
      parentAgentId: null,
      sessionId,
      name: 'Main',
      role: 'main',
      title: typeof session?.title === 'string' && session.title ? session.title : 'Main',
      prompt: '',
      status: 'running',
      depth: 0,
      ...(modelId ? { modelId } : {}),
      ...(workspaceId ? { workspaceId } : {}),
    });
  }

  startSwarm(sessionId: string, prompt: string, options: StartSwarmOptions = {}): {
    swarm: SwarmRecord;
    agent: SwarmAgentRecord;
    agents: SwarmAgentRecord[];
  } {
    const rootSessionId = textValue(sessionId);
    if (!rootSessionId) throw new Error('sessionId is required');
    const promptText = textValue(prompt);
    const swarm = createSwarm(this.db, {
      rootSessionId,
      prompt: promptText,
      ...(options.title ? { title: options.title } : {}),
      status: 'running',
    });
    const agent = upsertAgent(this.db, {
      swarmId: swarm.id,
      parentSessionId: rootSessionId,
      rootSessionId,
      parentAgentId: null,
      sessionId: rootSessionId,
      name: textValue(options.name) || 'Main',
      role: textValue(options.role) || 'coordinator',
      title: textValue(options.title) || promptText.slice(0, 80) || 'Main',
      prompt: promptText,
      status: 'running',
      depth: 0,
      ...(options.modelId ? { modelId: options.modelId } : {}),
      ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}),
    });
    if (promptText) {
      appendMessage(this.db, {
        swarmId: swarm.id,
        parentSessionId: rootSessionId,
        fromAgentId: null,
        toAgentId: agent.id,
        kind: 'user',
        content: promptText,
        sessionId: rootSessionId,
      });
      this.launch(rootSessionId, promptText, {
        ...(options.modelId ? { modelId: options.modelId } : {}),
        ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}),
      });
    }
    this.emitUpdated(swarm.id);
    return { swarm: getSwarm(this.db, swarm.id) ?? swarm, agent, agents: listAgents(this.db, swarm.id) };
  }

  spawnAgent(
    swarmIdOrInput: string | SpawnAgentObjectInput,
    options?: Omit<SpawnAgentOptions, 'name' | 'prompt'> & { name?: string; prompt?: string },
    parentAgentId?: string | null,
  ): SwarmAgentRecord {
    let groupArg: string;
    let input: Omit<SpawnAgentOptions, 'name' | 'prompt'> & { name?: string; prompt?: string };
    let explicitParent: string | null | undefined;
    if (typeof swarmIdOrInput === 'string') {
      groupArg = swarmIdOrInput;
      input = options ?? {};
      explicitParent = parentAgentId;
    } else {
      groupArg = textValue(swarmIdOrInput.swarmId) || textValue(swarmIdOrInput.parentSessionId);
      input = {
        parentAgentId: swarmIdOrInput.parentAgentId,
        parentSessionId: swarmIdOrInput.parentSessionId ?? swarmIdOrInput.sessionId,
        sessionId: swarmIdOrInput.sessionId,
        name: swarmIdOrInput.name,
        role: swarmIdOrInput.role,
        prompt: swarmIdOrInput.prompt,
        modelId: swarmIdOrInput.modelId,
        workspaceId: swarmIdOrInput.workspaceId,
      };
      explicitParent = undefined;
    }
    const swarm = groupArg
      ? this.isLegacySwarm(groupArg) ?? listSwarms(this.db).find((entry) => entry.rootSessionId === groupArg)
      : undefined;
    if (!swarm && groupArg.startsWith('swarm_')) throw new Error(`Swarm not found: ${groupArg}`);
    if (!swarm && !groupArg && !input.parentSessionId && !input.sessionId) {
      throw new Error('sessionId is required');
    }

    const parentSessionId = swarm
      ? textValue(input.parentSessionId) || swarm.rootSessionId
      : textValue(input.parentSessionId) || textValue(input.sessionId) || groupArg;
    const groupId = swarm ? swarm.id : parentSessionId;

    const parentId = input.parentAgentId !== undefined ? input.parentAgentId : explicitParent ?? null;
    let parent: SwarmAgentRecord | undefined;
    if (parentId) {
      parent = getAgent(this.db, parentId);
      if (!parent) throw new Error(`Parent agent not found: ${parentId}`);
      if (swarm && parent.swarmId !== groupId && parent.parentSessionId !== parentSessionId) {
        throw new Error(`Parent agent not found: ${parentId}`);
      }
    } else if (!swarm) {
      parent = this.ensureRootAgent(parentSessionId, {
        ...(input.modelId ? { modelId: input.modelId } : {}),
        ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
      });
    }

    const promptText = textValue(input.prompt);
    const existingCount = listAgents(this.db, groupId).filter((agent) => agent.parentAgentId !== null).length;
    const name = textValue(input.name) || `Agent ${existingCount + 1}`;
    const depth = parent ? parent.depth + 1 : 0;
    if (depth > SWARM_MAX_DEPTH) throw new Error(`Maximum sub-agent depth (${SWARM_MAX_DEPTH}) reached`);
    const childSessionId = `sess_swarm_${randomUUID()}`;
    const now = new Date().toISOString();
    const parentSession = getRecord<Record<string, unknown>>(this.db, SESSION_COLLECTION, parent?.sessionId ?? parentSessionId);
    const rootSession = getRecord<Record<string, unknown>>(this.db, SESSION_COLLECTION, swarm?.rootSessionId ?? parentSessionId);
    const workspaceId =
      input.workspaceId ??
      parent?.workspaceId ??
      (parentSession?.workspaceId as string | undefined) ??
      (rootSession?.workspaceId as string | undefined);
    const cwd = (parentSession?.cwd as string | undefined) ?? (rootSession?.cwd as string | undefined) ?? '';
    const sessionModel =
      (typeof parentSession?.modelId === 'string' && parentSession.modelId) ||
      (typeof parentSession?.model === 'string' && parentSession.model) ||
      (typeof rootSession?.modelId === 'string' && rootSession.modelId) ||
      (typeof rootSession?.model === 'string' && rootSession.model) ||
      undefined;
    const modelId = input.modelId ?? parent?.modelId ?? sessionModel;
    const role = textValue(input.role) || 'sub-agent';
    const agent = upsertAgent(this.db, {
      swarmId: groupId,
      parentSessionId,
      rootSessionId: swarm?.rootSessionId ?? parentSessionId,
      parentAgentId: parent?.id ?? null,
      sessionId: childSessionId,
      name,
      role,
      title: name,
      prompt: promptText,
      status: promptText ? 'running' : 'idle',
      ...(modelId ? { modelId } : {}),
      depth,
      ...(workspaceId ? { workspaceId } : {}),
    });
    upsertRecord(this.db, SESSION_COLLECTION, childSessionId, {
      id: childSessionId,
      title: `${name} · ${swarm?.title ?? 'Sub-agent'}`.slice(0, 120),
      cwd,
      createdAt: now,
      updatedAt: now,
      sessionType: 'general_chat',
      executionLocation: 'local',
      ...(workspaceId ? { workspaceId } : {}),
      ...(modelId ? { model: modelId, modelId } : {}),
      status: 'idle',
      isRunning: false,
      isLoading: false,
      hasUnread: false,
      pinned: false,
      archivedAt: null,
      parentSessionId,
      subagentName: name,
      subagentRole: role,
      swarmId: groupId,
      swarmAgentId: agent.id,
    });
    this.broadcast({
      type: SESSION_EVENTS.created,
      session_id: childSessionId,
      session: getRecord<Record<string, unknown>>(this.db, SESSION_COLLECTION, childSessionId),
    });
    this.broadcast({ type: SESSION_EVENTS.changed });
    if (swarm) this.promoteSwarmStatus(groupId, 'running');
    if (promptText) {
      appendMessage(this.db, {
        swarmId: groupId,
        parentSessionId,
        fromAgentId: parent?.id ?? null,
        toAgentId: agent.id,
        kind: 'user',
        content: promptText,
        sessionId: childSessionId,
      });
      this.launch(childSessionId, promptText, {
        ...(agent.modelId ? { modelId: agent.modelId } : {}),
        ...(workspaceId ? { workspaceId } : {}),
      });
    }
    this.emitUpdated(groupId);
    return getAgent(this.db, agent.id) ?? agent;
  }

  sendMessage(
    swarmIdOrInput: string | SendMessageObjectInput,
    fromAgentId?: string | null,
    toAgentId?: string | null,
    content?: string,
    options: SendMessageOptions = {},
  ): SwarmMessage {
    let groupArg: string;
    let from: string | null;
    let to: string | null | 'all';
    let textRaw: string;
    let messageOptions: SendMessageOptions = options;
    if (typeof swarmIdOrInput === 'string') {
      groupArg = swarmIdOrInput;
      from = fromAgentId ?? null;
      to = toAgentId ?? null;
      textRaw = content ?? '';
    } else {
      groupArg =
        textValue(swarmIdOrInput.swarmId) ||
        textValue(swarmIdOrInput.parentSessionId) ||
        textValue(swarmIdOrInput.sessionId);
      from =
        swarmIdOrInput.fromAgentId ??
        (textValue(swarmIdOrInput.fromSessionId)
          ? findAgentBySession(this.db, textValue(swarmIdOrInput.fromSessionId))?.id ?? null
          : null);
      to = (swarmIdOrInput.toAgentId ??
        swarmIdOrInput.toAgentName ??
        swarmIdOrInput.toSessionId ??
        swarmIdOrInput.agentId ??
        null) as string | null;
      textRaw = swarmIdOrInput.content ?? swarmIdOrInput.message ?? '';
      messageOptions = { ...(swarmIdOrInput.kind ? { kind: swarmIdOrInput.kind } : {}), ...options };
    }
    const text = textValue(textRaw);
    if (!text) throw new Error('Message content is required');

    let agents: SwarmAgentRecord[];
    if (groupArg) {
      const swarm = this.isLegacySwarm(groupArg);
      if (!swarm && groupArg.startsWith('swarm_') && listAgents(this.db, groupArg).length === 0) {
        throw new Error(`Swarm not found: ${groupArg}`);
      }
      agents = listAgents(this.db, groupArg);
    } else if (from) {
      const sender = getAgent(this.db, from);
      if (!sender) throw new Error(`Agent not found: ${from}`);
      groupArg = sender.swarmId;
      agents = listAgents(this.db, groupArg);
    } else {
      agents = [];
    }
    if (from === 'main' || from === 'root') {
      from = agents.find((agent) => agent.parentAgentId === null)?.id ?? null;
    }
    if (from && !agents.some((agent) => agent.id === from)) {
      const sender = getAgent(this.db, from);
      if (sender && groupArg && sender.swarmId === groupArg) agents = listAgents(this.db, groupArg);
    }
    const targets = this.resolveTargets(agents, to);
    if (targets.length === 0) throw new Error(`Agent not found: ${String(to)}`);
    const kind = messageOptions.kind ?? 'user';
    let firstMessage: SwarmMessage | undefined;
    for (const target of targets) {
      const message = appendMessage(this.db, {
        swarmId: target.swarmId,
        parentSessionId: target.parentSessionId,
        fromAgentId: from,
        toAgentId: target.id,
        kind,
        content: text,
        sessionId: target.sessionId,
      });
      firstMessage ??= message;
      this.deliver(target, from, text, kind);
      this.broadcast({
        type: SWARM_EVENTS.agentEvent,
        swarmId: target.swarmId,
        swarm_id: target.swarmId,
        agentId: target.id,
        agent_id: target.id,
        sessionId: target.sessionId,
        message,
      });
    }
    this.broadcast({ type: SWARM_EVENTS.message, swarmId: firstMessage?.swarmId ?? groupArg, swarm_id: firstMessage?.swarmId ?? groupArg, message: firstMessage });
    if (firstMessage) this.emitUpdated(firstMessage.swarmId);
    return firstMessage as SwarmMessage;
  }

  private resolveTargets(agents: SwarmAgentRecord[], toAgentId: string | null | 'all'): SwarmAgentRecord[] {
    if (toAgentId === 'all') return agents.filter((agent) => agent.parentAgentId !== null);
    const root = agents.find((agent) => agent.parentAgentId === null);
    if (!toAgentId || toAgentId === 'main' || toAgentId === 'root') return root ? [root] : [];
    const byId = agents.find((agent) => agent.id === toAgentId);
    if (byId) return [byId];
    if (root && (toAgentId === root.name || toAgentId === root.sessionId)) return [root];
    const bySession = agents.find((agent) => agent.sessionId === toAgentId);
    if (bySession) return [bySession];
    const byName = agents.find((agent) => agent.name === toAgentId);
    if (byName) return [byName];
    const globalAgent = getAgent(this.db, toAgentId);
    if (globalAgent) return [globalAgent];
    const byAnySession = findAgentBySession(this.db, toAgentId);
    return byAnySession ? [byAnySession] : [];
  }

  private deliver(agent: SwarmAgentRecord, fromAgentId: string | null, content: string, kind: SwarmMessageKind = 'user'): void {
    if (kind === 'system' && this.isAbortReport(agent, content, fromAgentId)) return;
    if (agent.status === 'aborted') return;
    if (this.engine.isRunning?.(agent.sessionId)) {
      const queue = this.queues.get(agent.id) ?? [];
      queue.push({ fromAgentId, content });
      this.queues.set(agent.id, queue);
      this.watchQueue(agent.id, agent.sessionId);
      return;
    }
    this.setAgentStatus(agent.id, 'running');
    const session = getRecord<Record<string, unknown>>(this.db, SESSION_COLLECTION, agent.sessionId);
    const workspaceId = typeof session?.workspaceId === 'string' ? session.workspaceId : undefined;
    this.launch(agent.sessionId, content, {
      ...(agent.modelId ? { modelId: agent.modelId } : {}),
      ...(workspaceId ? { workspaceId } : {}),
    });
    this.emitUpdated(agent.swarmId);
  }

  private launch(sessionId: string, prompt: string, options: Record<string, unknown>): void {
    this.engine.startRun(sessionId, prompt, options);
  }

  setAgentStatus(agentId: string, status: SwarmAgentStatus, lastMessage?: string): SwarmAgentRecord | undefined {
    const existing = getAgent(this.db, agentId);
    if (!existing) return undefined;
    const updated = upsertAgent(this.db, {
      id: existing.id,
      swarmId: existing.swarmId,
      sessionId: existing.sessionId,
      name: existing.name,
      status,
      ...(lastMessage !== undefined ? { lastMessage: lastMessage.slice(0, 500) } : {}),
    });
    if (existing.status !== updated.status || lastMessage !== undefined) {
      this.broadcast({
        type: SWARM_EVENTS.agentEvent,
        swarmId: updated.swarmId,
        swarm_id: updated.swarmId,
        agentId: updated.id,
        agent_id: updated.id,
        sessionId: updated.sessionId,
        status: updated.status,
        agent: updated,
        ...(lastMessage !== undefined ? { lastMessage: lastMessage.slice(0, 500) } : {}),
      });
      const swarm = getSwarm(this.db, updated.swarmId);
      this.broadcast({
        type: SWARM_EVENTS.updated,
        swarm_id: updated.swarmId,
        swarmId: updated.swarmId,
        ...(swarm ? { swarm } : {}),
        agents: listAgents(this.db, updated.swarmId),
        agent_id: updated.id,
        agentId: updated.id,
        status: updated.status,
        agent: updated,
        ...(lastMessage !== undefined ? { lastMessage: lastMessage.slice(0, 500) } : {}),
      });
    }
    return updated;
  }

  getAgent(agentId: string): SwarmAgentRecord | undefined {
    return getAgent(this.db, agentId);
  }

  findScopeBySession(sessionId: string): { swarmId: string; agentId: string } | undefined {
    if (!sessionId) return undefined;
    const agent = findAgentBySession(this.db, sessionId);
    if (agent) return { swarmId: agent.swarmId, agentId: agent.id };
    const swarm = listSwarms(this.db).find((entry) => entry.rootSessionId === sessionId);
    if (swarm) {
      const root = listAgents(this.db, swarm.id).find((entry) => entry.parentAgentId === null);
      if (root) return { swarmId: swarm.id, agentId: root.id };
    }
    const groupAgents = listAgents(this.db, sessionId);
    if (groupAgents.length > 0) return { swarmId: sessionId, agentId: groupAgents[0].id };
    return undefined;
  }

  getSwarm(swarmId: string): SwarmRecord | undefined {
    return getSwarm(this.db, swarmId);
  }

  listSwarms(): SwarmRecord[] {
    return listSwarms(this.db);
  }

  listAgents(groupId?: string): SwarmAgentRecord[] {
    return listAgents(this.db, groupId);
  }

  listMessages(groupId: string, agentId?: string): SwarmMessage[] {
    return listMessages(this.db, groupId, agentId);
  }

  graph(swarmId: string): SwarmGraph {
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) throw new Error(`Swarm not found: ${swarmId}`);
    return buildSwarmGraph(swarm, listAgents(this.db, swarmId));
  }

  status(swarmId: string): SwarmStatusSummary {
    const swarm = getSwarm(this.db, swarmId);
    const agents = listAgents(this.db, swarmId);
    if (!swarm && agents.length === 0) throw new Error(`Swarm not found: ${swarmId}`);
    return {
      swarmId,
      status: this.deriveSwarmStatus(agents, swarm?.status),
      agentCount: agents.length,
      runningCount: agents.filter((agent) => agent.status === 'running').length,
      agents: agents.map((agent) => ({ id: agent.id, name: agent.name, role: agent.role, status: agent.status })),
    };
  }

  abortAgent(agentIdOrSwarmId: string, maybeAgentId?: string): boolean {
    const agent = getAgent(this.db, maybeAgentId ?? agentIdOrSwarmId);
    return this.abortAgentRecord(agent);
  }

  private abortAgentRecord(agent: SwarmAgentRecord | undefined): boolean {
    if (!agent) return false;
    const agentId = agent.id;
    this.queues.delete(agentId);
    this.stopQueueWatcher(agentId);
    const cancelled = this.engine.cancelRun(agent.sessionId);
    this.setAgentStatus(agentId, 'aborted');
    this.promoteSwarmStatus(agent.swarmId);
    this.emitUpdated(agent.swarmId);
    return cancelled;
  }

  abortSwarm(swarmId: string): number {
    const swarm = getSwarm(this.db, swarmId);
    const agents = listAgents(this.db, swarmId);
    if (!swarm && agents.length === 0) throw new Error(`Swarm not found: ${swarmId}`);
    let cancelled = 0;
    for (const agent of agents) {
      this.queues.delete(agent.id);
      this.stopQueueWatcher(agent.id);
      if (this.engine.cancelRun(agent.sessionId)) cancelled += 1;
      if (agent.status !== 'aborted') this.setAgentStatus(agent.id, 'aborted');
    }
    if (swarm) updateSwarm(this.db, swarmId, { status: 'aborted' });
    this.emitUpdated(swarmId);
    return cancelled;
  }

  requestStop(swarmId: string): number {
    return this.abortSwarm(swarmId);
  }

  cancelAgent(agentId: string, _swarmId?: string): boolean {
    return this.abortAgent(agentId);
  }

  deleteAgent(agentId: string): boolean {
    const agent = getAgent(this.db, agentId);
    if (!agent) return false;
    this.queues.delete(agentId);
    this.stopQueueWatcher(agentId);
    this.engine.cancelRun(agent.sessionId);
    const removed = deleteAgentRecord(this.db, agentId);
    this.promoteSwarmStatus(agent.swarmId);
    this.emitUpdated(agent.swarmId);
    return removed;
  }

  handleSessionEvent(sessionId: string, payload: unknown): boolean {
    const record = isRecord(payload) ? payload : {};
    const resolvedSessionId =
      textValue(record.session_id) || textValue(record.sessionId) || textValue(sessionId);
    const agent = resolvedSessionId ? findAgentBySession(this.db, resolvedSessionId) : undefined;
    if (!agent) return false;
    const inner = isRecord(record.event) ? record.event : record;
    const eventType = textValue(inner.type) || textValue(record.type);
    const data = isRecord(inner.data) ? inner.data : isRecord(record.data) ? record.data : {};

    switch (eventType) {
      case 'user_message':
        return true;
      case 'message_completed': {
        const content = typeof data.content === 'string' ? data.content : '';
        if (content.trim().length > 0) this.recordAssistantMessage(agent, content);
        break;
      }
      case 'tool_call':
      case 'tool_result': {
        const toolName = textValue(data.toolName) || 'tool';
        const summary = eventType === 'tool_call'
          ? `Tool call: ${toolName}`
          : `Tool ${data.success === false ? 'failed' : 'completed'}: ${toolName}`;
        appendMessage(this.db, {
          swarmId: agent.swarmId,
          parentSessionId: agent.parentSessionId,
          fromAgentId: agent.id,
          toAgentId: null,
          kind: 'tool',
          content: summary,
          sessionId: agent.sessionId,
        });
        break;
      }
      case 'error': {
        const detail = textValue(data.message) || textValue(data.error);
        const errorType = textValue(data.errorType);
        const message = detail ? (errorType ? `[${errorType}] ${detail}` : detail) : 'Agent error';
        this.setAgentStatus(agent.id, 'error', message);
        appendMessage(this.db, {
          swarmId: agent.swarmId,
          parentSessionId: agent.parentSessionId,
          fromAgentId: agent.id,
          toAgentId: null,
          kind: 'system',
          content: message,
          sessionId: agent.sessionId,
        });
        this.promoteSwarmStatus(agent.swarmId);
        break;
      }
      case 'status': {
        const phase = textValue(data.phase);
        if (phase === 'aborted') {
          this.setAgentStatus(agent.id, 'aborted', 'Aborted');
          this.promoteSwarmStatus(agent.swarmId);
        } else if (phase === 'idle') {
          const status: SwarmAgentStatus = data.failed === true ? 'error' : data.interrupted === true ? 'aborted' : 'done';
          if (status === 'error') {
            const reason = textValue(data.message) || textValue(data.error) || 'Agent run failed';
            this.setAgentStatus(agent.id, 'error', reason);
          } else if (status === 'aborted') {
            this.setAgentStatus(agent.id, 'aborted', 'Aborted');
          } else {
            this.setAgentStatus(agent.id, 'done');
          }
          this.promoteSwarmStatus(agent.swarmId);
          this.flushQueue(agent.id);
        }
        break;
      }
      default:
        break;
    }

    this.broadcast({
      type: SWARM_EVENTS.agentEvent,
      swarmId: agent.swarmId,
      swarm_id: agent.swarmId,
      agentId: agent.id,
      agent_id: agent.id,
      sessionId: agent.sessionId,
      event: { type: eventType, data: data as Record<string, unknown>, timestamp: (inner as Record<string, unknown>).timestamp },
    });
    this.emitUpdated(agent.swarmId);
    return true;
  }

  private recordAssistantMessage(agent: SwarmAgentRecord, content: string): void {
    const previous = this.lastAssistantContent.get(agent.id);
    if (previous === content) return;
    this.lastAssistantContent.set(agent.id, content);
    appendMessage(this.db, {
      swarmId: agent.swarmId,
      parentSessionId: agent.parentSessionId,
      fromAgentId: agent.id,
      toAgentId: agent.parentAgentId,
      kind: 'assistant',
      content,
      sessionId: agent.sessionId,
    });
    this.setAgentStatus(agent.id, agent.status === 'running' ? 'running' : agent.status, content);
  }

  flushQueue(agentId: string): boolean {
    const queue = this.queues.get(agentId);
    if (!queue || queue.length === 0) {
      this.stopQueueWatcher(agentId);
      return false;
    }
    const agent = getAgent(this.db, agentId);
    if (!agent) {
      this.queues.delete(agentId);
      this.stopQueueWatcher(agentId);
      return false;
    }
    const next = queue.shift() as QueuedDelivery;
    if (queue.length === 0) {
      this.queues.delete(agentId);
      this.stopQueueWatcher(agentId);
    }
    this.setAgentStatus(agentId, 'running');
    this.deliver({ ...agent, status: 'running' }, next.fromAgentId, next.content);
    return true;
  }

  flushSessionQueue(sessionId: string): boolean {
    const agent = findAgentBySession(this.db, sessionId);
    return agent ? this.flushQueue(agent.id) : false;
  }

  flushQueueFor(agentId: string): boolean {
    return this.onAgentIdle(agentId);
  }

  onAgentIdle(agentId: string): boolean {
    const agent = getAgent(this.db, agentId);
    const delivered = this.flushQueue(agentId);
    if (agent) {
      this.promoteSwarmStatus(agent.swarmId);
      this.emitUpdated(agent.swarmId);
    }
    return delivered;
  }

  pendingQueuedCount(agentId: string): number {
    return this.queues.get(agentId)?.length ?? 0;
  }

  handleRunStateChange(change: { sessionId: string; phase: string; error?: string }): boolean {
    const agent = change.sessionId ? findAgentBySession(this.db, change.sessionId) : undefined;
    if (!agent) return false;
    if (change.phase === 'completed') {
      this.setAgentStatus(agent.id, 'done');
    } else if (change.phase === 'failed') {
      this.setAgentStatus(agent.id, 'error', textValue(change.error) || 'Agent run failed');
    } else if (change.phase === 'aborted') {
      this.setAgentStatus(agent.id, 'aborted', 'Aborted');
    } else if (change.phase === 'start') {
      this.setAgentStatus(agent.id, 'running');
    }
    if (change.phase === 'completed' || change.phase === 'failed' || change.phase === 'aborted') {
      this.promoteSwarmStatus(agent.swarmId);
      this.flushQueue(agent.id);
    }
    this.emitUpdated(agent.swarmId);
    return true;
  }

  private isAbortReport(agent: SwarmAgentRecord, content: string, fromAgentId?: string | null): boolean {
    if (/finished:\s*aborted/i.test(content)) return true;
    if (fromAgentId) {
      const sender = getAgent(this.db, fromAgentId);
      if (sender?.status === 'aborted') return true;
    }
    if (agent.status === 'aborted') return true;
    return getSwarm(this.db, agent.swarmId)?.status === 'aborted';
  }

  private watchQueue(agentId: string, sessionId: string): void {
    if (this.queueWatchers.has(agentId)) return;
    const timer = setInterval(() => {
      try {
        if (this.engine.isRunning?.(sessionId)) return;
        this.stopQueueWatcher(agentId);
        this.flushQueue(agentId);
        this.emitUpdated(getAgent(this.db, agentId)?.swarmId ?? '');
      } catch {
        this.stopQueueWatcher(agentId);
      }
    }, 25);
    timer.unref?.();
    this.queueWatchers.set(agentId, timer);
  }

  private stopQueueWatcher(agentId: string): void {
    const timer = this.queueWatchers.get(agentId);
    if (!timer) return;
    clearInterval(timer);
    this.queueWatchers.delete(agentId);
  }

  private deriveSwarmStatus(agents: SwarmAgentRecord[], fallback: SwarmStatus = 'idle'): SwarmStatus {
    if (agents.length === 0) return fallback;
    if (agents.some((agent) => agent.status === 'running')) return 'running';
    if (agents.some((agent) => agent.status === 'error')) return 'error';
    if (agents.some((agent) => agent.status === 'aborted')) return 'aborted';
    if (agents.every((agent) => agent.status === 'done')) return 'done';
    if (agents.every((agent) => agent.status === 'idle')) return 'idle';
    return fallback;
  }

  private promoteSwarmStatus(swarmId: string, override?: SwarmStatus): void {
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) return;
    const agents = listAgents(this.db, swarmId);
    const status = override ?? this.deriveSwarmStatus(agents, swarm.status);
    if (swarm.status !== status) updateSwarm(this.db, swarmId, { status });
  }

  syncSwarmStatus(swarmId: string): SwarmStatus | undefined {
    if (!swarmId) return undefined;
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) {
      const agents = listAgents(this.db, swarmId);
      return agents.length > 0 ? this.deriveSwarmStatus(agents) : undefined;
    }
    this.promoteSwarmStatus(swarmId);
    const status = getSwarm(this.db, swarmId)?.status;
    this.emitUpdated(swarmId);
    return status;
  }

  private emitUpdated(swarmId: string): void {
    if (!swarmId) return;
    this.promoteSwarmStatus(swarmId);
    const swarm = getSwarm(this.db, swarmId);
    const agents = listAgents(this.db, swarmId);
    if (!swarm && agents.length === 0) return;
    this.broadcast({
      type: SWARM_EVENTS.updated,
      swarm_id: swarmId,
      swarmId,
      ...(swarm ? { swarm } : {}),
      agents,
    });
  }
}

export function createSwarmManager(deps: SwarmManagerDeps): SwarmManager {
  return new SwarmManager(deps);
}
