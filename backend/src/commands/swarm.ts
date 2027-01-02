import type { DatabaseSync } from 'node:sqlite';
import {
  SWARM_COMMANDS,
  buildSwarmGraph,
  type SwarmAbortResponse,
  type SwarmAgentRecord,
  type SwarmGraphResponse,
  type SwarmListResponse,
  type SwarmRecord,
  type SwarmStatusResponse,
} from '../../../shared/src/domain/swarm';
import { SESSION_EVENTS, SESSION_COLLECTION as SESSIONS_COLLECTION, normalizeSessionRecord, isRecord, type SessionRecord } from '../../../shared/src/domain/sessions';
import { createAgentEngine, type AgentRunStateChange } from '../engine/index';
import { createSwarmToolExecutor, setSwarmToolHandler, type SwarmAgentView, type SwarmManagerLike } from '../engine/swarmTools';
import type { CommandRegistry } from '../registry';
import { createSwarmBridge } from '../swarm/bridge';
import { createSwarmManager, type SwarmEngine, type SwarmManager } from '../swarm/manager';
import { findAgentBySession, getAgent, getSwarm, listAgents, listMessages, listSwarms } from '../swarm/store';
import { getRecord, upsertRecord } from '../db';
import { getSessionSwarmRuntime } from './sessions';

export interface SwarmCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
  engine?: SwarmEngine;
  runtime?: SwarmRuntime;
}

const SESSION_COLLECTION = 'sessions';

function swarmError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function readRequiredString(params: Record<string, unknown>, keys: readonly string[], code = 'invalid_params'): string {
  for (const key of keys) {
    const value = params[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  throw swarmError(`${keys[0]} is required`, code);
}

function readOptionalString(params: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = params[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

function readNullableId(params: Record<string, unknown>, keys: readonly string[]): string | null | undefined {
  for (const key of keys) {
    if (!(key in params)) continue;
    const value = params[key];
    if (value === null || value === undefined) return null;
    if (typeof value === 'string') return value.trim().length > 0 ? value.trim() : null;
    throw swarmError(`${key} must be a string or null`, 'invalid_params');
  }
  return undefined;
}

function requireSwarm(db: DatabaseSync, params: Record<string, unknown>, keys: readonly string[] = ['swarm_id', 'swarmId']): SwarmRecord {
  const swarmId = readRequiredString(params, keys);
  const swarm = getSwarm(db, swarmId);
  if (!swarm) throw swarmError(`Swarm not found: ${swarmId}`, 'swarm_not_found');
  return swarm;
}

function requireAgentInSwarm(db: DatabaseSync, swarmId: string, agentId: string): SwarmAgentRecord {
  const agent = getAgent(db, agentId);
  if (!agent || agent.swarmId !== swarmId) throw swarmError(`Agent not found: ${agentId}`, 'agent_not_found');
  return agent;
}

function deleteChildSession(db: DatabaseSync, sessionId: string): boolean {
  const statement = db.prepare('DELETE FROM records WHERE collection = ? AND id = ?');
  const result = statement.run(SESSION_COLLECTION, sessionId) as { changes?: number | bigint } | undefined;
  return result?.changes === undefined ? true : Number(result.changes) > 0;
}

function readSessionRecord(db: DatabaseSync, sessionId: string): SessionRecord | null {
  const raw = getRecord<unknown>(db, SESSIONS_COLLECTION, sessionId);
  return raw === undefined ? null : normalizeSessionRecord(raw);
}

function patchSessionRunState(db: DatabaseSync, sessionId: string, change: AgentRunStateChange): SessionRecord | null {
  const session = readSessionRecord(db, sessionId);
  if (!session) return null;
  const now = new Date().toISOString();
  const patch: Partial<SessionRecord> = { updatedAt: now };
  if (change.phase === 'start') {
    patch.status = 'working';
    patch.isRunning = true;
    patch.isLoading = false;
    patch.wasInterrupted = false;
    patch.interruptionReason = undefined;
    if (change.modelId) {
      patch.modelId = change.modelId;
      patch.model = change.modelId;
    }
  } else if (change.phase === 'completed') {
    patch.status = 'completed';
    patch.isRunning = false;
    patch.isLoading = false;
  } else if (change.phase === 'failed') {
    patch.status = 'failed';
    patch.isRunning = false;
    patch.isLoading = false;
  } else {
    patch.status = 'interrupted';
    patch.isRunning = false;
    patch.isLoading = false;
    patch.wasInterrupted = true;
    patch.interruptionReason = 'Aborted';
  }
  const updated: SessionRecord = { ...session, ...patch };
  upsertRecord(db, SESSIONS_COLLECTION, updated.id, updated);
  return updated;
}

export interface SwarmRuntime {
  engine: SwarmEngine;
  manager: SwarmManager;
  handleRunStateChange: (change: AgentRunStateChange) => void;
}

function resolveSessionScope(db: DatabaseSync, sessionId: string | undefined): { swarmId: string; parentAgentId: string } | undefined {
  if (!sessionId) return undefined;
  const agent = findAgentBySession(db, sessionId);
  if (agent) return { swarmId: agent.swarmId, parentAgentId: agent.id };
  const swarm = listSwarms(db).find((entry) => entry.rootSessionId === sessionId);
  if (!swarm) return undefined;
  const root = listAgents(db, swarm.id).find((entry) => entry.parentAgentId === null);
  return root ? { swarmId: swarm.id, parentAgentId: root.id } : undefined;
}

export function createSwarmRuntime(deps: SwarmCommandDeps): SwarmRuntime {
  const { db } = deps;
  const sessionRuntime = deps.engine ? undefined : getSessionSwarmRuntime(db);
  if (sessionRuntime) {
    const reused = sessionRuntime.manager as SwarmManager;
    const reusedEngine = sessionRuntime.engine as unknown as SwarmEngine;
    const handleRunStateChange = (change: AgentRunStateChange): void => {
      try {
        sessionRuntime.bridge.handleRunStateChange(change);
      } catch {
        // Swarm sync failures must not interrupt session state updates.
      }
      if (change.phase === 'completed' || change.phase === 'failed' || change.phase === 'aborted') {
        const agent = findAgentBySession(db, change.sessionId);
        if (agent) reused.flushQueue(agent.id);
      }
      const updated = patchSessionRunState(db, change.sessionId, change);
      if (updated) deps.broadcast({ type: SESSION_EVENTS.updated, session_id: updated.id, session: updated });
    };
    return { engine: reusedEngine, manager: reused, handleRunStateChange };
  }
  const bridge = createSwarmBridge({
    db,
    broadcast: deps.broadcast,
    manager: {
      sendMessage: (swarmId, fromAgentId, toAgentId, content, options) =>
        runtime.manager.sendMessage(swarmId, fromAgentId, toAgentId, content, options),
      syncSwarmStatus: (swarmId) => runtime.manager.syncSwarmStatus(swarmId),
      flushQueue: (agentId) => {
        runtime.manager.flushQueue(agentId);
      },
      onAgentIdle: (agentId) => runtime.manager.onAgentIdle(agentId),
      handleRunStateChange: (change) => runtime.manager.handleRunStateChange(change),
    },
  });
  const broadcast = (payload: unknown): void => {
    try {
      bridge.handlePayload(payload);
    } catch {
      // Swarm sync is best-effort and must never block the session event stream.
    }
    deps.broadcast(payload);
  };
  const handleRunStateChange = (change: AgentRunStateChange): void => {
    try {
      bridge.handleRunStateChange(change);
    } catch {
      // Swarm sync failures must not interrupt session state updates.
    }
    if (change.phase === 'completed' || change.phase === 'failed' || change.phase === 'aborted') {
      const agent = findAgentBySession(db, change.sessionId);
      if (agent) runtime.manager.flushQueue(agent.id);
    }
    const updated = patchSessionRunState(db, change.sessionId, change);
    if (updated) deps.broadcast({ type: SESSION_EVENTS.updated, session_id: updated.id, session: updated });
  };
  const engine: SwarmEngine =
    deps.engine ??
    createAgentEngine({
      db,
      broadcast,
      onRunStateChange: handleRunStateChange,
      swarmScope: (sessionId) => {
        const agent = findAgentBySession(db, sessionId);
        if (agent) {
          return {
            swarmId: agent.swarmId,
            parentAgentId: agent.id,
            swarmRole: agent.parentAgentId === null ? 'main' : 'subagent',
          };
        }
        const fallback = resolveSessionScope(db, sessionId);
        if (!fallback) return undefined;
        const rootAgent = getAgent(db, fallback.parentAgentId);
        return {
          swarmId: fallback.swarmId,
          parentAgentId: fallback.parentAgentId,
          swarmRole: rootAgent && rootAgent.parentAgentId === null ? 'main' : 'subagent',
        };
      },
    });
  if (!deps.engine) bridge.attachToEngine(engine as object);
  const manager: SwarmManager = createSwarmManager({ db, broadcast, engine });
  const runtime: SwarmRuntime = { engine, manager, handleRunStateChange };
  return runtime;
}

export function registerCommands(registry: CommandRegistry, deps: SwarmCommandDeps): void {
  const { db } = deps;
  const runtime = deps.runtime ?? createSwarmRuntime(deps);
  const { engine, manager } = runtime;
  const swarmToolManager: SwarmManagerLike = {
    spawnAgent: (swarmId: string, options) =>
      manager.spawnAgent(swarmId, options) as unknown as SwarmAgentView,
    sendMessage: (swarmId: string, fromAgentId: string | null, toAgentId: string | null, content: string) =>
      manager.sendMessage(swarmId, fromAgentId, toAgentId, content),
    listAgents: (swarmId?: string) => manager.listAgents(swarmId ?? '') as unknown as SwarmAgentView[],
    abortAgent: (agentId: string) => manager.abortAgent(agentId),
    getAgent: (agentId: string) => manager.getAgent(agentId) as unknown as SwarmAgentView | undefined,
    findScopeBySession: (sessionId: string) => manager.findScopeBySession(sessionId),
  };
  const scopeForSession = (sessionId: string | undefined) => {
    if (!sessionId) return undefined;
    const found = manager.findScopeBySession(sessionId);
    if (found) return { swarmId: found.swarmId, parentAgentId: found.agentId };
    const fallback = resolveSessionScope(db, sessionId);
    return fallback ? { swarmId: fallback.swarmId, parentAgentId: fallback.parentAgentId } : undefined;
  };
  const globalToolExecutor = createSwarmToolExecutor(swarmToolManager);
  setSwarmToolHandler({
    canHandle: (name) => globalToolExecutor.canHandle(name),
    execute: (name, args, context) => {
      const scope = context?.swarm ?? scopeForSession(context?.sessionId);
      return globalToolExecutor.execute(name, args, scope ? { ...context, swarm: scope } : context);
    },
  });

  const register = (
    type: string,
    handler: (params: Record<string, unknown>) => unknown,
  ): void => {
    if (registry.has(type)) return;
    registry.register(type, (params) => handler(params));
  };

  const broadcastSessionEvent = (sessionId: string, eventType: string, data?: Record<string, unknown>): void => {
    deps.broadcast({
      type: SESSION_EVENTS.event,
      session_id: sessionId,
      event: { type: eventType, ...(data ? { data } : {}) },
    });
  };

  const notifySessionsChanged = (): void => {
    deps.broadcast({ type: SESSION_EVENTS.changed });
  };

  const startHandler = (params: Record<string, unknown>) => {
    const sessionId = readRequiredString(params, ['session_id', 'sessionId']);
    const prompt = readRequiredString(params, ['prompt', 'text']);
    const options = isRecord(params.options) ? params.options : {};
    const name = readOptionalString(params, ['name']) ?? readOptionalString(options, ['name', 'title']);
    const title = readOptionalString(params, ['title']) ?? name ?? readOptionalString(options, ['title']);
    const modelId =
      readOptionalString(params, ['model_id', 'modelId']) ?? readOptionalString(options, ['modelId', 'model_id', 'model']);
    const workspaceId = readOptionalString(params, ['workspace_id', 'workspaceId']) ?? readOptionalString(options, ['workspaceId']);
    const result = manager.startSwarm(sessionId, prompt, {
      ...(name ? { name } : {}),
      ...(title ? { title } : {}),
      ...(modelId ? { modelId } : {}),
      ...(workspaceId ? { workspaceId } : {}),
    });
    const mainAgent = result.agents.find((agent) => agent.parentAgentId === null);
    const session = readSessionRecord(db, sessionId);
    if (session && mainAgent) {
      const updated: SessionRecord = {
        ...session,
        swarmId: result.swarm.id,
        swarmAgentId: mainAgent.id,
        updatedAt: new Date().toISOString(),
      };
      upsertRecord(db, SESSIONS_COLLECTION, updated.id, updated);
      deps.broadcast({ type: SESSION_EVENTS.updated, session_id: updated.id, session: updated });
    }
    broadcastSessionEvent(sessionId, 'session.swarm_started', {
      swarm_id: result.swarm.id,
      ...(mainAgent ? { agent_id: mainAgent.id } : {}),
    });
    notifySessionsChanged();
    return { swarm: result.swarm, agents: result.agents, sessionId: sessionId };
  };

  const resolveGroupForParams = (params: Record<string, unknown>): { groupId: string; swarm: SwarmRecord | undefined } => {
    const explicitSwarmId = readOptionalString(params, ['swarm_id', 'swarmId']);
    if (explicitSwarmId) {
      const swarm = getSwarm(db, explicitSwarmId);
      if (swarm) return { groupId: swarm.id, swarm };
      if (readSessionRecord(db, explicitSwarmId)) return { groupId: explicitSwarmId, swarm: undefined };
      throw swarmError(`Swarm not found: ${explicitSwarmId}`, 'swarm_not_found');
    }
    const sessionId = readOptionalString(params, ['session_id', 'sessionId', 'parent_session_id', 'parentSessionId']);
    if (!sessionId) throw swarmError('swarm_id or session_id is required', 'invalid_params');
    const found = findAgentBySession(db, sessionId);
    const rootSwarm = listSwarms(db).find((entry) => entry.rootSessionId === sessionId);
    if (rootSwarm) return { groupId: rootSwarm.id, swarm: rootSwarm };
    if (found) return { groupId: found.swarmId, swarm: getSwarm(db, found.swarmId) };
    return { groupId: sessionId, swarm: undefined };
  };

  const spawnHandler = (params: Record<string, unknown>) => {
    const { groupId, swarm } = resolveGroupForParams(params);
    const name = readRequiredString(params, ['name']);
    const prompt = readRequiredString(params, ['prompt']);
    const role = readOptionalString(params, ['role']);
    const modelId = readOptionalString(params, ['model_id', 'modelId']);
    const parentAgentId = readNullableId(params, ['parent_agent_id', 'parentAgentId']);
    const parentId = parentAgentId === undefined ? null : parentAgentId;
    if (parentId) {
      const parent = getAgent(db, parentId);
      if (!parent) throw swarmError(`Agent not found: ${parentId}`, 'agent_not_found');
      if (swarm && parent.swarmId !== swarm.id) throw swarmError(`Agent not found: ${parentId}`, 'agent_not_found');
    }
    const agent = manager.spawnAgent(groupId, {
      parentAgentId: parentId ?? (swarm ? null : findAgentBySession(db, groupId)?.id ?? null),
      name,
      prompt,
      ...(role ? { role } : {}),
      ...(modelId ? { modelId } : {}),
    });
    notifySessionsChanged();
    return { agent, swarm: getSwarm(db, agent.swarmId) ?? swarm ?? null };
  };

  const sendHandler = (params: Record<string, unknown>) => {
    const { groupId } = resolveGroupForParams(params);
    const content = readRequiredString(params, ['content', 'text', 'message']);
    const fromAgentId = readNullableId(params, ['from_agent_id', 'fromAgentId']);
    const fromId = fromAgentId === undefined ? null : fromAgentId;
    if (fromId && fromId !== 'main' && fromId !== 'root' && !getAgent(db, fromId)) {
      const bySession = findAgentBySession(db, fromId);
      if (!bySession) throw swarmError(`Agent not found: ${fromId}`, 'agent_not_found');
    }
    const toRaw = readNullableId(params, ['to_agent_id', 'toAgentId']);
    let toId: string | null = toRaw === undefined ? null : toRaw;
    if (toId && toId !== 'all' && toId !== 'main' && toId !== 'root') {
      const target = getAgent(db, toId) ?? findAgentBySession(db, toId) ?? listAgents(db, groupId).find((agent) => agent.name === toId);
      if (!target) throw swarmError(`Agent not found: ${toId}`, 'agent_not_found');
      toId = target.id;
    }
    const message = manager.sendMessage(groupId, fromId, toId, content);
    return { message };
  };

  const listHandler = (): SwarmListResponse => ({ swarms: listSwarms(db) });

  const findSwarmForSession = (sessionId: string): SwarmRecord | undefined =>
    listSwarms(db).find((swarm) => swarm.rootSessionId === sessionId);

  const getHandler = (params: Record<string, unknown>) => {
    const swarmId = readOptionalString(params, ['swarm_id', 'swarmId']);
    const sessionId = readOptionalString(params, ['session_id', 'sessionId']);
    if (!swarmId && !sessionId) throw swarmError('swarm_id is required', 'invalid_params');
    const swarm = swarmId ? getSwarm(db, swarmId) : findSwarmForSession(sessionId as string);
    if (!swarm) return { swarm: null, agents: [], messages: [] };
    return { swarm, agents: listAgents(db, swarm.id), messages: listMessages(db, swarm.id) };
  };

  const statusHandler = (params: Record<string, unknown>): SwarmStatusResponse => {
    const swarm = requireSwarm(db, params);
    return { swarm, agents: listAgents(db, swarm.id) };
  };

  const graphHandler = (params: Record<string, unknown>): SwarmGraphResponse => {
    const swarm = requireSwarm(db, params);
    return buildSwarmGraph(swarm, listAgents(db, swarm.id));
  };

  const abortHandler = (params: Record<string, unknown>): SwarmAbortResponse => {
    const swarm = requireSwarm(db, params);
    const cancelled = manager.abortSwarm(swarm.id);
    broadcastSessionEvent(swarm.rootSessionId, 'session.swarm_aborted', { swarm_id: swarm.id, cancelled });
    notifySessionsChanged();
    return { swarmId: swarm.id, aborted: true };
  };

  const deleteAgentHandler = (params: Record<string, unknown>) => {
    const swarmId = readOptionalString(params, ['swarm_id', 'swarmId']);
    const agentId = readRequiredString(params, ['agent_id', 'agentId']);
    const agent = getAgent(db, agentId);
    if (!agent) throw swarmError(`Agent not found: ${agentId}`, 'agent_not_found');
    if (swarmId && agent.swarmId !== swarmId) throw swarmError(`Agent not found: ${agentId}`, 'agent_not_found');
    const swarm = getSwarm(db, agent.swarmId);
    const isRootSession = !swarm || swarm.rootSessionId === agent.sessionId;
    const deleted = manager.deleteAgent(agent.id);
    let sessionDeleted = false;
    if (deleted && !isRootSession) {
      sessionDeleted = deleteChildSession(db, agent.sessionId);
      if (sessionDeleted) deps.broadcast({ type: SESSION_EVENTS.deleted, session_id: agent.sessionId, deletion_pending: false });
    }
    notifySessionsChanged();
    return { swarmId: agent.swarmId, agentId: agent.id, deleted, swarm: getSwarm(db, agent.swarmId) ?? null, sessionDeleted };
  };

  register(SWARM_COMMANDS.start, startHandler);
  register(SWARM_COMMANDS.spawn, spawnHandler);
  register(SWARM_COMMANDS.send, sendHandler);
  register(SWARM_COMMANDS.list, listHandler);
  register(SWARM_COMMANDS.get, getHandler);
  register(SWARM_COMMANDS.status, statusHandler);
  register(SWARM_COMMANDS.graph, graphHandler);
  register(SWARM_COMMANDS.abort, abortHandler);
  register(SWARM_COMMANDS.deleteAgent, deleteAgentHandler);
}
