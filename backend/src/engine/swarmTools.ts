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
  [key: string]: unknown;
}

export interface SwarmSpawnInput {
  swarmId?: string;
  parentAgentId?: string | null;
  name: string;
  role?: string;
  prompt: string;
  modelId?: string;
}

export interface SwarmSendInput {
  swarmId?: string;
  fromAgentId?: string | null;
  agentId: string;
  message: string;
}

export interface SwarmSessionScope {
  swarmId: string;
  agentId?: string;
}

export interface SwarmManagerObjectArgs {
  spawnAgent(input: SwarmSpawnInput): SwarmAgentView | string | Promise<SwarmAgentView | string>;
  sendMessage(input: SwarmSendInput): unknown;
  listAgents(swarmId?: string): SwarmAgentView[] | Promise<SwarmAgentView[]>;
  findScopeBySession?(sessionId: string): SwarmSessionScope | undefined | Promise<SwarmSessionScope | undefined>;
  cancelAgent?(agentId: string): unknown;
  abortAgent?(agentId: string): unknown;
  getAgent?(agentId: string): SwarmAgentView | undefined | Promise<SwarmAgentView | undefined>;
}

// Native SwarmManager (backend/src/swarm/manager.ts) call shape: spawnAgent(swarmId, options) and
// sendMessage(swarmId, fromAgentId, toAgentId, content).
export interface SwarmManagerPositionalArgs {
  spawnAgent(
    swarmId: string,
    options: { parentAgentId?: string | null; name: string; role?: string; prompt: string; modelId?: string },
  ): SwarmAgentView | string | Promise<SwarmAgentView | string>;
  sendMessage(swarmId: string, fromAgentId: string | null, toAgentId: string | null, content: string): unknown;
  listAgents(swarmId?: string): SwarmAgentView[] | Promise<SwarmAgentView[]>;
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
  return text.length > 0 ? text : 'Swarm tool failed';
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
  return {
    ...record,
    id,
    ...(typeof record.name === 'string' ? { name: record.name } : {}),
    ...(typeof record.role === 'string' ? { role: record.role } : {}),
    ...(typeof record.status === 'string' ? { status: record.status } : {}),
    ...(sessionId ? { sessionId } : {}),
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
  const scopeOf = (context?: ToolContext): { swarmId?: string; parentAgentId?: string | null } => ({
    swarmId: context?.swarm?.swarmId,
    parentAgentId: context?.swarm?.parentAgentId ?? null,
  });

  const unavailable = (): ToolResult => ({
    ok: false,
    error: 'Swarm tools are unavailable: no swarm manager is attached to this session.',
  });

  const isPositional = (candidate: SwarmManagerLike): candidate is SwarmManagerPositionalArgs =>
    candidate.spawnAgent.length >= 2;

  const resolveScope = async (context?: ToolContext): Promise<{ swarmId?: string; parentAgentId: string | null }> => {
    const base = scopeOf(context);
    if (base.swarmId) return { swarmId: base.swarmId, parentAgentId: base.parentAgentId ?? null };
    const sessionId = context?.sessionId;
    if (sessionId && manager && typeof manager.findScopeBySession === 'function') {
      const found = await manager.findScopeBySession(sessionId);
      if (found && typeof found.swarmId === 'string' && found.swarmId.length > 0) {
        return { swarmId: found.swarmId, parentAgentId: found.agentId ?? base.parentAgentId ?? null };
      }
    }
    return { swarmId: base.swarmId, parentAgentId: base.parentAgentId ?? null };
  };

  const resolveSwarmId = async (scopeSwarmId: string | undefined, parentAgentId: string | null | undefined): Promise<string | undefined> => {
    if (scopeSwarmId) return scopeSwarmId;
    if (parentAgentId && manager && typeof manager.getAgent === 'function') {
      const parent = asAgentView(await manager.getAgent(parentAgentId));
      const parentSwarmId = parent && typeof parent.swarmId === 'string' ? parent.swarmId : undefined;
      if (parentSwarmId) return parentSwarmId;
    }
    return undefined;
  };

  const spawnSubagent = async (args: Record<string, unknown>, context?: ToolContext): Promise<ToolResult> => {
    if (!manager) return unavailable();
    const name = readString(args, 'name');
    if (!name) return { ok: false, error: 'spawn_subagent requires a "name" argument.' };
    const prompt = readString(args, 'prompt');
    if (!prompt) return { ok: false, error: 'spawn_subagent requires a "prompt" argument.' };
    const role = readString(args, 'role');
    const modelId = readString(args, 'model_id') || readString(args, 'modelId');
    const scope = await resolveScope(context);
    const options = {
      parentAgentId: scope.parentAgentId ?? null,
      name,
      ...(role ? { role } : {}),
      prompt,
      ...(modelId ? { modelId } : {}),
    };
    let spawned: unknown;
    if (isPositional(manager)) {
      const swarmId = await resolveSwarmId(scope.swarmId, scope.parentAgentId);
      if (!swarmId) {
        return { ok: false, error: 'spawn_subagent needs an active swarm: start one with /swarm first or run it from the main agent session.' };
      }
      spawned = await manager.spawnAgent(swarmId, options);
    } else {
      spawned = await manager.spawnAgent({ ...(scope.swarmId ? { swarmId: scope.swarmId } : {}), ...options });
    }
    const agent = asAgentView(spawned);
    if (!agent) {
      if (typeof spawned === 'string' && spawned.trim().length > 0) {
        return { ok: true, content: `Spawned agent ${name} (${spawned.trim()})` };
      }
      return { ok: false, error: 'Swarm manager returned no agent for spawn_subagent.' };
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
    const agentId = readString(args, 'agent_id') || readString(args, 'agentId');
    if (!agentId) return { ok: false, error: 'send_agent_message requires an "agent_id" argument.' };
    const message = readString(args, 'message');
    if (!message) return { ok: false, error: 'send_agent_message requires a "message" argument.' };
    const scope = await resolveScope(context);
    if (isPositional(manager)) {
      let swarmId = await resolveSwarmId(scope.swarmId, scope.parentAgentId);
      if (!swarmId && typeof manager.getAgent === 'function') {
        const target = asAgentView(await manager.getAgent(agentId));
        if (target && typeof target.swarmId === 'string') swarmId = target.swarmId;
      }
      if (!swarmId) {
        return { ok: false, error: `Cannot resolve which swarm agent ${agentId} belongs to.` };
      }
      await manager.sendMessage(swarmId, scope.parentAgentId ?? null, agentId, message);
    } else {
      await manager.sendMessage({
        ...(scope.swarmId ? { swarmId: scope.swarmId } : {}),
        fromAgentId: scope.parentAgentId ?? null,
        agentId,
        message,
      });
    }
    return { ok: true, content: `Sent message to agent ${agentId}`, metadata: { agentId } };
  };

  const listAllAgents = async (context?: ToolContext): Promise<SwarmAgentView[]> => {
    if (!manager) return [];
    const scope = await resolveScope(context);
    if (isPositional(manager)) {
      const swarmId = await resolveSwarmId(scope.swarmId, scope.parentAgentId);
      if (swarmId) {
        return (await manager.listAgents(swarmId)).map(asAgentView).filter((agent): agent is SwarmAgentView => agent !== null);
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
    const raw = await manager.listAgents(scope.swarmId);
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
      return { ok: false, error: 'Swarm manager does not support cancelling agents.' };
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
            return { ok: false, error: `Unknown swarm tool: ${name}` };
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
    return { ok: false, error: 'Swarm tools are unavailable: no swarm manager is registered.' };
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
  if (!isSwarmToolName(name)) return { ok: false, error: `Unknown swarm tool: ${name}` };
  const handler = context.swarmHandler ?? registeredHandler;
  return invokeSwarmToolHandler(handler, name, args, context);
}
