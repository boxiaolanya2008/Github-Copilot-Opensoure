import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getRecord, upsertRecord } from '../db';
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

const SESSION_COLLECTION = 'sessions';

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
}

export interface SendMessageOptions {
  kind?: SwarmMessageKind;
}

export interface SpawnAgentObjectInput {
  swarmId: string;
  parentAgentId?: string | null;
  name?: string;
  role?: string;
  prompt?: string;
  modelId?: string;
  workspaceId?: string;
}

export interface SendMessageObjectInput {
  swarmId?: string;
  fromAgentId?: string | null;
  toAgentId?: string | null;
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

export function buildSwarmGraph(_swarm: SwarmRecord, agents: SwarmAgentRecord[]): SwarmGraph {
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
    let swarmId: string;
    let input: Omit<SpawnAgentOptions, 'name' | 'prompt'> & { name?: string; prompt?: string };
    let explicitParent: string | null | undefined = parentAgentId;
    if (typeof swarmIdOrInput === 'string') {
      swarmId = swarmIdOrInput;
      input = options ?? {};
    } else {
      swarmId = typeof swarmIdOrInput.swarmId === 'string' ? swarmIdOrInput.swarmId : '';
      input = {
        parentAgentId: swarmIdOrInput.parentAgentId,
        name: swarmIdOrInput.name,
        role: swarmIdOrInput.role,
        prompt: swarmIdOrInput.prompt,
        modelId: swarmIdOrInput.modelId,
        workspaceId: swarmIdOrInput.workspaceId,
      };
      explicitParent = undefined;
    }
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) throw new Error(`Swarm not found: ${swarmId}`);
    const parentId = input.parentAgentId !== undefined ? input.parentAgentId : explicitParent ?? null;
    const parent = parentId ? getAgent(this.db, parentId) : undefined;
    if (parentId && (!parent || parent.swarmId !== swarmId)) {
      throw new Error(`Parent agent not found: ${parentId}`);
    }
    const promptText = textValue(input.prompt);
    const name = textValue(input.name) || `Agent ${listAgents(this.db, swarmId).length}`;
    const childSessionId = `sess_swarm_${randomUUID()}`;
    const now = new Date().toISOString();
    const parentSession = parent ? getRecord<Record<string, unknown>>(this.db, SESSION_COLLECTION, parent.sessionId) : undefined;
    const rootSession = getRecord<Record<string, unknown>>(this.db, SESSION_COLLECTION, swarm.rootSessionId);
    const rootAgent = listAgents(this.db, swarmId).find((entry) => entry.parentAgentId === null);
    const workspaceId =
      input.workspaceId ??
      parent?.workspaceId ??
      (parentSession?.workspaceId as string | undefined) ??
      rootAgent?.workspaceId ??
      (rootSession?.workspaceId as string | undefined);
    const cwd = (parentSession?.cwd as string | undefined) ?? (rootSession?.cwd as string | undefined) ?? '';
    const agent = upsertAgent(this.db, {
      swarmId,
      parentAgentId: parentId,
      sessionId: childSessionId,
      name,
      role: textValue(input.role) || 'worker',
      title: name,
      prompt: promptText,
      status: promptText ? 'running' : 'idle',
      modelId: input.modelId ?? (parent?.modelId ?? undefined),
      depth: parent ? parent.depth + 1 : 0,
      ...(workspaceId ? { workspaceId } : {}),
    });
    upsertRecord(this.db, SESSION_COLLECTION, childSessionId, {
      id: childSessionId,
      title: `${name} · ${swarm.title}`.slice(0, 120),
      cwd,
      createdAt: now,
      updatedAt: now,
      sessionType: 'general_chat',
      executionLocation: 'local',
      ...(workspaceId ? { workspaceId } : {}),
      ...(agent.modelId ? { model: agent.modelId, modelId: agent.modelId } : {}),
      status: 'idle',
      isRunning: false,
      isLoading: false,
      hasUnread: false,
      pinned: false,
      archivedAt: null,
      parentSessionId: parent?.sessionId ?? swarm.rootSessionId,
      swarmId,
      swarmAgentId: agent.id,
    });
    this.promoteSwarmStatus(swarmId, 'running');
    if (promptText) {
      appendMessage(this.db, {
        swarmId,
        fromAgentId: parentId,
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
    this.emitUpdated(swarmId);
    return getAgent(this.db, agent.id) ?? agent;
  }

  sendMessage(
    swarmIdOrInput: string | SendMessageObjectInput,
    fromAgentId?: string | null,
    toAgentId?: string | null,
    content?: string,
    options: SendMessageOptions = {},
  ): SwarmMessage {
    let swarmId: string;
    let from: string | null;
    let to: string | null | 'all';
    let textRaw: string;
    let messageOptions: SendMessageOptions = options;
    if (typeof swarmIdOrInput === 'string') {
      swarmId = swarmIdOrInput;
      from = fromAgentId ?? null;
      to = toAgentId ?? null;
      textRaw = content ?? '';
    } else {
      swarmId = typeof swarmIdOrInput.swarmId === 'string' ? swarmIdOrInput.swarmId : '';
      from = swarmIdOrInput.fromAgentId ?? null;
      to = (swarmIdOrInput.toAgentId ?? swarmIdOrInput.agentId ?? null) as string | null;
      textRaw = swarmIdOrInput.content ?? swarmIdOrInput.message ?? '';
      messageOptions = { ...(swarmIdOrInput.kind ? { kind: swarmIdOrInput.kind } : {}), ...options };
    }
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) throw new Error(`Swarm not found: ${swarmId}`);
    const text = textValue(textRaw);
    if (!text) throw new Error('Message content is required');
    const agents = listAgents(this.db, swarmId);
    if (from === 'main' || from === 'root') {
      from = agents.find((agent) => agent.parentAgentId === null)?.id ?? null;
    }
    const targets = this.resolveTargets(agents, to);
    if (targets.length === 0) throw new Error(`Agent not found: ${String(to)}`);
    const kind = messageOptions.kind ?? 'user';
    let firstMessage: SwarmMessage | undefined;
    for (const target of targets) {
      const message = appendMessage(this.db, {
        swarmId,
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
        swarmId,
        agentId: target.id,
        sessionId: target.sessionId,
        message,
      });
    }
    this.broadcast({ type: SWARM_EVENTS.message, swarmId, message: firstMessage });
    this.emitUpdated(swarmId);
    return firstMessage as SwarmMessage;
  }

  private resolveTargets(agents: SwarmAgentRecord[], toAgentId: string | null | 'all'): SwarmAgentRecord[] {
    if (toAgentId === 'all') return agents.filter((agent) => agent.parentAgentId !== null);
    const root = agents.find((agent) => agent.parentAgentId === null);
    if (!toAgentId || toAgentId === 'main' || toAgentId === 'root') return root ? [root] : [];
    const target = agents.find((agent) => agent.id === toAgentId);
    if (target) return [target];
    if (root && (toAgentId === root.name || toAgentId === root.sessionId)) return [root];
    const byName = agents.find((agent) => agent.name === toAgentId);
    return byName ? [byName] : [];
  }

  private deliver(agent: SwarmAgentRecord, fromAgentId: string | null, content: string, kind: SwarmMessageKind = 'user'): void {
    if (kind === 'system' && this.isAbortReport(agent, content, fromAgentId)) return;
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
        agentId: updated.id,
        sessionId: updated.sessionId,
        status: updated.status,
        agent: updated,
        ...(lastMessage !== undefined ? { lastMessage: lastMessage.slice(0, 500) } : {}),
      });
    }
    if (existing.status !== updated.status || lastMessage !== undefined) {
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
    if (!swarm) return undefined;
    const root = listAgents(this.db, swarm.id).find((entry) => entry.parentAgentId === null);
    return root ? { swarmId: swarm.id, agentId: root.id } : undefined;
  }

  getSwarm(swarmId: string): SwarmRecord | undefined {
    return getSwarm(this.db, swarmId);
  }

  listSwarms(): SwarmRecord[] {
    return listSwarms(this.db);
  }

  listAgents(swarmId: string): SwarmAgentRecord[] {
    return listAgents(this.db, swarmId);
  }

  listMessages(swarmId: string, agentId?: string): SwarmMessage[] {
    return listMessages(this.db, swarmId, agentId);
  }

  graph(swarmId: string): SwarmGraph {
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) throw new Error(`Swarm not found: ${swarmId}`);
    return buildSwarmGraph(swarm, listAgents(this.db, swarmId));
  }

  status(swarmId: string): SwarmStatusSummary {
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) throw new Error(`Swarm not found: ${swarmId}`);
    const agents = listAgents(this.db, swarmId);
    return {
      swarmId,
      status: this.deriveSwarmStatus(agents, swarm.status),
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
    if (!swarm) throw new Error(`Swarm not found: ${swarmId}`);
    let cancelled = 0;
    for (const agent of listAgents(this.db, swarmId)) {
      this.queues.delete(agent.id);
      this.stopQueueWatcher(agent.id);
      if (this.engine.cancelRun(agent.sessionId)) cancelled += 1;
      if (agent.status !== 'aborted') this.setAgentStatus(agent.id, 'aborted');
    }
    updateSwarm(this.db, swarmId, { status: 'aborted' });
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
      agentId: agent.id,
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

  private deriveSwarmStatus(agents: SwarmAgentRecord[], fallback: SwarmStatus): SwarmStatus {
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
    this.promoteSwarmStatus(swarmId);
    const status = getSwarm(this.db, swarmId)?.status;
    this.emitUpdated(swarmId);
    return status;
  }

  private emitUpdated(swarmId: string): void {
    if (!swarmId) return;
    this.promoteSwarmStatus(swarmId);
    const swarm = getSwarm(this.db, swarmId);
    if (!swarm) return;
    this.broadcast({
      type: SWARM_EVENTS.updated,
      swarm_id: swarmId,
      swarmId,
      swarm,
      agents: listAgents(this.db, swarmId),
    });
  }
}

export function createSwarmManager(deps: SwarmManagerDeps): SwarmManager {
  return new SwarmManager(deps);
}
