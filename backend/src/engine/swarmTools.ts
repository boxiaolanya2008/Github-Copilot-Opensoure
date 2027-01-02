import type { ToolContext, ToolResult } from './toolsFallback';

export const SWARM_TOOL_NAMES = [
  'spawn_subagent',
  'send_agent_message',
  'list_agents',
  'wait_agent',
  'cancel_agent',
] as const;

export type SwarmToolName = (typeof SWARM_TOOL_NAMES)[number];

export function isSwarmToolName(name: string): name is SwarmToolName {
  return (SWARM_TOOL_NAMES as readonly string[]).includes(name);
}

export interface SwarmAgentView {
  id: string;
  name?: string;
  role?: string;
  status?: string;
  sessionId?: string;
  modelId?: string;
  swarmId?: string;
  parentAgentId?: string | null;
  parentSessionId?: string;
  [key: string]: unknown;
}

export interface SwarmSpawnInput {
  swarmId?: string;
  sessionId?: string;
  parentSessionId?: string;
  parentAgentId?: string | null;
  name: string;
  role?: string;
  prompt: string;
  modelId?: string;
}

export interface SwarmSendInput {
  swarmId?: string;
  sessionId?: string;
  parentSessionId?: string;
  fromAgentId?: string | null;
  fromSessionId?: string;
  agentId: string;
  toAgentId?: string;
  toAgentName?: string;
  toSessionId?: string;
  message: string;
}

export interface SwarmSessionScope {
  swarmId: string;
  agentId?: string;
  sessionId?: string;
}

export interface SwarmManagerObjectArgs {
  spawnAgent(input: SwarmSpawnInput): SwarmAgentView | string | Promise<SwarmAgentView | string>;
  sendMessage(input: SwarmSendInput): unknown;
  listAgents(groupId?: string): SwarmAgentView[] | Promise<SwarmAgentView[]>;
  findScopeBySession?(sessionId: string): SwarmSessionScope | undefined | Promise<SwarmSessionScope | undefined>;
  cancelAgent?(agentId: string): unknown;
  abortAgent?(agentId: string): unknown;
  getAgent?(agentId: string): SwarmAgentView | undefined | Promise<SwarmAgentView | undefined>;
}

// Native SwarmManager (backend/src/swarm/manager.ts) call shape: spawnAgent(groupId, options) and
// sendMessage(groupId, fromAgentId, toAgentId, content).
export interface SwarmManagerPositionalArgs {
  spawnAgent(
    groupId: string,
    options: { parentAgentId?: string | null; name: string; role?: string; prompt: string; modelId?: string },
  ): SwarmAgentView | string | Promise<SwarmAgentView | string>;
  sendMessage(
    groupId: string,
    fromAgentId: string | null,
    toAgentId: string | null,
    content: string,
    options?: { kind?: string },
  ): unknown;
  listAgents(groupId?: string): SwarmAgentView[] | Promise<SwarmAgentView[]>;
  findScopeBySession?(sessionId: string): SwarmSessionScope | undefined | Promise<SwarmSessionScope | undefined>;
  cancelAgent?(agentId: string): unknown;
  abortAgent?(agentId: string): unknown;
  getAgent?(agentId: string): SwarmAgentView | undefined | Promise<SwarmAgentView | undefined>;
}

export type SwarmManagerLike = SwarmManagerObjectArgs | SwarmManagerPositionalArgs;

export interface SWARM_TOOL_EXECUTOR {
  canHandle(name: string): boolean;
  execute(name: string, args: Record<string, unknown>, context?: ToolContext): Promise<ToolResult>;
}

export type SwarmToolHandler = (
  name: string,
  args: Record<string, unknown>,
  context: ToolContext,
) => ToolResult | Promise<ToolResult>;

const DEFAULT_WAIT_TIMEOUT_MS = 60_000;
const MAX_WAIT_TIMEOUT_MS = 600_000;
const WAIT_POLL_INTERVAL_MS = 200;
const TERMINAL_STATUSES = new Set(['done', 'error', 'aborted', 'failed', 'cancelled', 'completed']);

interface CallerScope {
  groupId?: string;
  parentAgentId: string | null;
  parentSessionId?: string;
}

function readString(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  return typeof value === 'string' ? value.trim() : '';
}

function readNumber(args: Record<string, unknown>, key: string): number | undefined {
  const value = args[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  const text = String(error ?? '').trim();
  return text.length > 0 ? text : 'Sub-agent tool failed';
}

function asAgentView(raw: unknown): SwarmAgentView | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id : typeof record.agentId === 'string' ? record.agentId : typeof record.agent_id === 'string' ? record.agent_id : '';
  if (!id) return null;
  const sessionId =
    typeof record.sessionId === 'string'
      ? record.sessionId
      : typeof record.session_id === 'string'
        ? record.session_id
        : undefined;
  const swarmId =
    typeof record.swarmId === 'string'
      ? record.swarmId
      : typeof record.swarm_id === 'string'
        ? record.swarm_id
        : typeof record.parentSessionId === 'string'
          ? record.parentSessionId
          : undefined;
  return {
    ...record,
    id,
    ...(typeof record.name === 'string' ? { name: record.name } : {}),
    ...(typeof record.role === 'string' ? { role: record.role } : {}),
    ...(typeof record.status === 'string' ? { status: record.status } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(swarmId ? { swarmId } : {}),
    ...(typeof record.modelId === 'string' ? { modelId: record.modelId } : {}),
  };
}

function formatAgentLine(agent: SwarmAgentView): string {
  const parts = [`${agent.name ?? 'agent'} (${agent.id})`];
  if (agent.role) parts.push(`role=${agent.role}`);
  parts.push(`status=${agent.status ?? 'unknown'}`);
  if (agent.sessionId) parts.push(`session=${agent.sessionId}`);
  if (agent.modelId) parts.push(`model=${agent.modelId}`);
  return parts.join(' ');
}

async function readAgent(manager: SwarmManagerLike, agentId: string): Promise<SwarmAgentView | null> {
  if (typeof manager.getAgent !== 'function') return null;
  const found = await manager.getAgent(agentId);
  return asAgentView(found);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function createSwarmToolExecutor(managerLike: SwarmManagerLike | null | undefined): SWARM_TOOL_EXECUTOR {
  const manager = managerLike ?? null;
  const isPositional = (candidate: SwarmManagerLike): candidate is SwarmManagerPositionalArgs =>
    candidate.spawnAgent.length >= 2;

  const unavailable = (): ToolResult => ({
    ok: false,
    error: 'Sub-agent tools are unavailable: no swarm manager is attached to this session.',
  });

  const resolveCaller = async (context?: ToolContext): Promise<CallerScope> => {
    const base = context?.swarm;
    const sessionId = context?.sessionId;
    let groupId = base?.swarmId;
    let parentAgentId = base?.parentAgentId ?? null;
    if (!parentAgentId && sessionId && manager && typeof manager.findScopeBySession === 'function') {
      try {
        const found = await manager.findScopeBySession(sessionId);
        if (found && typeof found.swarmId === 'string' && found.swarmId.length > 0) {
          groupId = groupId ?? found.swarmId;
          parentAgentId = found.agentId ?? null;
        }
      } catch {
        // Scope lookup is best-effort; the raw session id is still a valid caller context.
      }
    }
    return {
      ...(groupId ? { groupId } : {}),
      parentAgentId,
      ...(sessionId ? { parentSessionId: sessionId } : {}),
    };
  };

  const resolveGroupId = async (scope: CallerScope): Promise<string | undefined> => {
    if (scope.groupId) return scope.groupId;
    if (scope.parentAgentId && manager && typeof manager.getAgent === 'function') {
      const parent = asAgentView(await manager.getAgent(scope.parentAgentId));
      if (parent && typeof parent.swarmId === 'string' && parent.swarmId.length > 0) return parent.swarmId;
    }
    return scope.parentSessionId;
  };

  const spawnSubagent = async (args: Record<string, unknown>, context?: ToolContext): Promise<ToolResult> => {
    if (!manager) return unavailable();
    const name = readString(args, 'name');
    if (!name) return { ok: false, error: 'spawn_subagent requires a "name" argument.' };
    const prompt = readString(args, 'prompt');
    if (!prompt) return { ok: false, error: 'spawn_subagent requires a "prompt" argument.' };
    const role = readString(args, 'role');
    const modelId = readString(args, 'model_id') || readString(args, 'modelId');
    const scope = await resolveCaller(context);
    const groupId = await resolveGroupId(scope);
    const options = {
      parentAgentId: scope.parentAgentId,
      name,
      ...(role ? { role } : {}),
      prompt,
      ...(modelId ? { modelId } : {}),
    };
    let spawned: unknown;
    if (isPositional(manager)) {
      const firstArg = groupId;
      if (!firstArg) {
        return {
          ok: false,
          error: 'spawn_subagent needs an active session context: call it from a conversation session.',
        };
      }
      try {
        spawned = await manager.spawnAgent(firstArg, options);
      } catch (primaryError) {
        if (!scope.parentSessionId || groupId === scope.parentSessionId) throw primaryError;
        try {
          spawned = await (manager as unknown as SwarmManagerObjectArgs).spawnAgent({
            sessionId: scope.parentSessionId,
            parentSessionId: scope.parentSessionId,
            ...options,
          });
        } catch {
          throw primaryError;
        }
      }
    } else {
      const sessionId = scope.parentSessionId;
      spawned = await manager.spawnAgent({
        ...(groupId ? { swarmId: groupId } : {}),
        ...(sessionId ? { sessionId, parentSessionId: sessionId } : {}),
        ...options,
      });
    }
    const agent = asAgentView(spawned);
    if (!agent) {
      if (typeof spawned === 'string' && spawned.trim().length > 0) {
        return { ok: true, content: `Spawned agent ${name} (${spawned.trim()})` };
      }
      return { ok: false, error: 'Sub-agent manager returned no agent for spawn_subagent.' };
    }
    const sessionSuffix = agent.sessionId ? ` session=${agent.sessionId}` : '';
    return {
      ok: true,
      content: `Spawned agent ${agent.name ?? name} (${agent.id})${sessionSuffix}`,
      metadata: { agentId: agent.id, ...(agent.sessionId ? { sessionId: agent.sessionId } : {}) },
    };
  };

  const sendAgentMessage = async (args: Record<string, unknown>, context?: ToolContext): Promise<ToolResult> => {
    if (!manager) return unavailable();
    const target =
      readString(args, 'agent_id') ||
      readString(args, 'agentId') ||
      readString(args, 'to_agent_id') ||
      readString(args, 'toAgentId') ||
      readString(args, 'agent_name') ||
      readString(args, 'agentName') ||
      readString(args, 'name') ||
      readString(args, 'to') ||
      readString(args, 'session_id') ||
      readString(args, 'sessionId');
    if (!target) return { ok: false, error: 'send_agent_message requires an "agent_id" argument (agent id, name, session or "all").' };
    const message = readString(args, 'message') || readString(args, 'content') || readString(args, 'text');
    if (!message) return { ok: false, error: 'send_agent_message requires a "message" argument.' };
    const scope = await resolveCaller(context);
    let groupId = await resolveGroupId(scope);
    if (!groupId && target !== 'all' && typeof manager.getAgent === 'function') {
      const targetAgent = asAgentView(await manager.getAgent(target));
      if (targetAgent && typeof targetAgent.swarmId === 'string' && targetAgent.swarmId.length > 0) groupId = targetAgent.swarmId;
    }
    if (isPositional(manager)) {
      if (!groupId) {
        return { ok: false, error: `Cannot resolve which session agent ${target} belongs to.` };
      }
      try {
        await manager.sendMessage(groupId, scope.parentAgentId, target, message);
      } catch (primaryError) {
        if (!scope.parentSessionId || groupId === scope.parentSessionId) throw primaryError;
        try {
          await (manager as unknown as SwarmManagerObjectArgs).sendMessage({
            sessionId: scope.parentSessionId,
            parentSessionId: scope.parentSessionId,
            fromAgentId: scope.parentAgentId,
            agentId: target,
            message,
          });
        } catch {
          throw primaryError;
        }
      }
    } else {
      await manager.sendMessage({
        ...(groupId ? { swarmId: groupId } : {}),
        ...(scope.parentSessionId ? { sessionId: scope.parentSessionId, parentSessionId: scope.parentSessionId } : {}),
        fromAgentId: scope.parentAgentId,
        agentId: target,
        message,
      });
    }
    const label = target === 'all' ? 'all agents' : `agent ${target}`;
    return { ok: true, content: `Sent message to ${label}`, metadata: { agentId: target } };
  };

  const listAllAgents = async (context?: ToolContext): Promise<SwarmAgentView[]> => {
    if (!manager) return [];
    const scope = await resolveCaller(context);
    const groupId = await resolveGroupId(scope);
    if (isPositional(manager)) {
      if (groupId) {
        const rows = await manager.listAgents(groupId);
        return (Array.isArray(rows) ? rows : []).map(asAgentView).filter((agent): agent is SwarmAgentView => agent !== null);
      }
      const swarmLister = (manager as unknown as { listSwarms?: () => Array<{ id?: string }> }).listSwarms;
      if (typeof swarmLister === 'function') {
        const swarms = swarmLister.call(manager) ?? [];
        const collected: SwarmAgentView[] = [];
        for (const swarm of swarms) {
          if (!swarm || typeof swarm.id !== 'string') continue;
          const rows = await manager.listAgents(swarm.id);
          for (const row of rows) {
            const agent = asAgentView(row);
            if (agent) collected.push(agent);
          }
        }
        return collected;
      }
      return [];
    }
    const raw = await manager.listAgents(groupId);
    return (Array.isArray(raw) ? raw : []).map(asAgentView).filter((agent): agent is SwarmAgentView => agent !== null);
  };

  const listAgents = async (context?: ToolContext): Promise<ToolResult> => {
    if (!manager) return unavailable();
    const agents = await listAllAgents(context);
    if (agents.length === 0) return { ok: true, content: 'No agents.' };
    return {
      ok: true,
      content: agents.map(formatAgentLine).join('\n'),
      metadata: { count: agents.length },
    };
  };

  const waitAgent = async (args: Record<string, unknown>, context?: ToolContext): Promise<ToolResult> => {
    if (!manager) return unavailable();
    const agentId = readString(args, 'agent_id') || readString(args, 'agentId');
    if (!agentId) return { ok: false, error: 'wait_agent requires an "agent_id" argument.' };
    const requested = readNumber(args, 'timeout_ms');
    const timeoutMs = Math.min(Math.max(requested ?? DEFAULT_WAIT_TIMEOUT_MS, 0), MAX_WAIT_TIMEOUT_MS);
    const deadline = Date.now() + timeoutMs;

    const pollOnce = async (): Promise<SwarmAgentView | null> => {
      const direct = await readAgent(manager, agentId);
      if (direct) return direct;
      const agents = await listAllAgents(context);
      return agents.find((agent) => agent.id === agentId) ?? null;
    };

    while (true) {
      const agent = await pollOnce();
      if (!agent) return { ok: false, error: `Unknown agent: ${agentId}` };
      const status = (agent.status ?? '').toLowerCase();
      if (TERMINAL_STATUSES.has(status)) {
        return {
          ok: true,
          content: `Agent ${agent.name ?? agent.id} (${agent.id}) status=${agent.status}${agent.sessionId ? ` session=${agent.sessionId}` : ''}`,
          metadata: { agentId: agent.id, status: agent.status },
        };
      }
      if (context?.signal?.aborted) return { ok: false, error: 'wait_agent was aborted.' };
      if (Date.now() >= deadline) {
        return {
          ok: true,
          content: `Agent ${agent.name ?? agent.id} (${agent.id}) still running after ${timeoutMs}ms (status=${agent.status ?? 'unknown'})`,
          metadata: { agentId: agent.id, status: agent.status, timedOut: true },
        };
      }
      await sleep(Math.min(WAIT_POLL_INTERVAL_MS, Math.max(deadline - Date.now(), 0)), context?.signal);
    }
  };

  const cancelAgent = async (args: Record<string, unknown>, context?: ToolContext): Promise<ToolResult> => {
    if (!manager) return unavailable();
    const agentId = readString(args, 'agent_id') || readString(args, 'agentId');
    if (!agentId) return { ok: false, error: 'cancel_agent requires an "agent_id" argument.' };
    const runCancel =
      typeof manager.cancelAgent === 'function'
        ? manager.cancelAgent.bind(manager)
        : typeof manager.abortAgent === 'function'
          ? manager.abortAgent.bind(manager)
          : null;
    if (!runCancel) {
      return { ok: false, error: 'Sub-agent manager does not support cancelling agents.' };
    }
    if (typeof manager.getAgent === 'function') {
      const known = await readAgent(manager, agentId);
      if (!known) return { ok: false, error: `Unknown agent: ${agentId}` };
    }
    const outcome = await runCancel(agentId);
    if (outcome === false && !(await readAgent(manager, agentId))) {
      return { ok: false, error: `Unknown agent: ${agentId}` };
    }
    return { ok: true, content: `Cancelled agent ${agentId}`, metadata: { agentId } };
  };

  return {
    canHandle: isSwarmToolName,
    async execute(name, args, context) {
      const input = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
      try {
        switch (name) {
          case 'spawn_subagent':
            return await spawnSubagent(input, context);
          case 'send_agent_message':
            return await sendAgentMessage(input, context);
          case 'list_agents':
            return await listAgents(context);
          case 'wait_agent':
            return await waitAgent(input, context);
          case 'cancel_agent':
            return await cancelAgent(input, context);
          default:
            return { ok: false, error: `Unknown sub-agent tool: ${name}` };
        }
      } catch (error) {
        return { ok: false, error: errorMessage(error) };
      }
    },
  };
}

let registeredHandler: SwarmToolHandler | SWARM_TOOL_EXECUTOR | null = null;

export function setSwarmToolHandler(handler: SwarmToolHandler | SWARM_TOOL_EXECUTOR | null): void {
  registeredHandler = handler;
}

export function getSwarmToolHandler(): SwarmToolHandler | SWARM_TOOL_EXECUTOR | null {
  return registeredHandler;
}

export async function invokeSwarmToolHandler(
  handler: SwarmToolHandler | SWARM_TOOL_EXECUTOR | null | undefined,
  name: string,
  args: Record<string, unknown>,
  context: ToolContext,
): Promise<ToolResult> {
  if (!handler) {
    return { ok: false, error: 'Sub-agent tools are unavailable: no swarm manager is registered.' };
  }
  try {
    if (typeof handler === 'function') return await handler(name, args, context);
    return await handler.execute(name, args, context);
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function executeSwarmTool(
  name: string,
  args: Record<string, unknown>,
  context: ToolContext = {},
): Promise<ToolResult> {
  if (!isSwarmToolName(name)) return { ok: false, error: `Unknown sub-agent tool: ${name}` };
  const handler = context.swarmHandler ?? registeredHandler;
  return invokeSwarmToolHandler(handler, name, args, context);
}
