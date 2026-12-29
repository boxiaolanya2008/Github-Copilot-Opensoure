import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export interface AgentModelInfo {
  id: string;
  name: string;
  provider: string;
  description: string;
}

export interface AgentEngineDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

export interface StartRunOptions {
  modelId?: string;
  attachments?: unknown[];
  [key: string]: unknown;
}

export interface RunStartResult {
  runId: string;
  sessionId: string;
  userMessageId: string;
  assistantMessageId: string;
  modelId: string;
}

export interface AgentEngine {
  startRun(sessionId: string, userText: string, options?: StartRunOptions): RunStartResult;
  cancelRun(sessionId: string): boolean;
  isRunning(sessionId: string): boolean;
  listModels(): AgentModelInfo[];
  dispose(): void;
}

export class AgentEngineError extends Error {
  readonly code: string;

  constructor(message: string, code = 'bad_request') {
    super(message);
    this.name = 'AgentEngineError';
    this.code = code;
  }
}

export const DEFAULT_AGENT_MODEL = 'gpt-5.6-sol';

export const AGENT_MODELS: readonly AgentModelInfo[] = [
  {
    id: 'gpt-5.6-sol',
    name: 'GPT-5.6 Sol',
    provider: 'OpenAI',
    description: 'Default coding agent model with balanced reasoning, speed, and tool use.',
  },
  {
    id: 'gpt-5.6-sol-fast',
    name: 'GPT-5.6 Sol Fast',
    provider: 'OpenAI',
    description: 'Lower-latency variant of Sol for quick edits and short questions.',
  },
  {
    id: 'gpt-5.6-luna',
    name: 'GPT-5.6 Luna',
    provider: 'OpenAI',
    description: 'Lightweight model tuned for fast, low-cost completions.',
  },
  {
    id: 'gpt-5.6-terra',
    name: 'GPT-5.6 Terra',
    provider: 'OpenAI',
    description: 'Deep reasoning model for large refactors and multi-step planning.',
  },
  {
    id: 'gpt-5.5',
    name: 'GPT-5.5',
    provider: 'OpenAI',
    description: 'General-purpose model for coding and explanation tasks.',
  },
  {
    id: 'gpt-5.4',
    name: 'GPT-5.4',
    provider: 'OpenAI',
    description: 'Previous generation model, stable for everyday tasks.',
  },
  {
    id: 'gpt-5.3-codex',
    name: 'GPT-5.3 Codex',
    provider: 'OpenAI',
    description: 'Code-focused model optimized for generation and review.',
  },
  {
    id: 'claude-sonnet-4.6',
    name: 'Claude Sonnet 4.6',
    provider: 'Anthropic',
    description: 'Fast, capable model for coding, analysis, and tool use.',
  },
  {
    id: 'claude-opus-4.6',
    name: 'Claude Opus 4.6',
    provider: 'Anthropic',
    description: 'High-capability model for complex reasoning and long tasks.',
  },
  {
    id: 'claude-opus-4.6-fast',
    name: 'Claude Opus 4.6 Fast',
    provider: 'Anthropic',
    description: 'Reduced-latency Opus variant for interactive sessions.',
  },
  {
    id: 'claude-opus-4.6-1m',
    name: 'Claude Opus 4.6 1M',
    provider: 'Anthropic',
    description: 'Extended context Opus variant for very large repositories.',
  },
  {
    id: 'claude-opus-4.7',
    name: 'Claude Opus 4.7',
    provider: 'Anthropic',
    description: 'Latest Opus refinement with stronger code editing.',
  },
  {
    id: 'claude-opus-4.8',
    name: 'Claude Opus 4.8',
    provider: 'Anthropic',
    description: 'Preview Opus model for advanced agentic workflows.',
  },
  {
    id: 'claude-opus-5',
    name: 'Claude Opus 5',
    provider: 'Anthropic',
    description: 'Next-generation Opus model for the hardest coding tasks.',
  },
];

export type EventChannel = 'message' | 'delta' | 'status';

export type OriginalEventType =
  | 'user.message'
  | 'assistant.turn_start'
  | 'tool.execution_start'
  | 'tool.execution_complete'
  | 'assistant.message_delta'
  | 'assistant.message'
  | 'assistant.turn_end'
  | 'session.abort'
  | 'session.error'
  | 'session.idle';

export type MessageRole = 'user' | 'assistant' | 'tool' | 'system';
export type MessageKind = 'text' | 'tool_call';

export interface StoredMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  kind: MessageKind;
  toolName?: string;
  toolCallId?: string;
  arguments?: unknown;
  result?: unknown;
  success?: boolean;
  status?: 'streaming' | 'complete' | 'interrupted' | 'cancelled' | 'error';
  modelId?: string;
  attachments?: unknown[];
  createdAt: string;
}

interface SimulatedTool {
  name: string;
  arguments: Record<string, unknown>;
  result: { content: string };
  summary: string;
}

interface ActiveRun {
  runId: string;
  sessionId: string;
  turnId: string;
  modelId: string;
  userMessageId: string;
  assistantMessageId: string;
  cancelled: boolean;
  finished: boolean;
  timers: Set<ReturnType<typeof setTimeout>>;
  assistantPersisted: boolean;
  assistantContent: string;
  assistantCreatedAt: string;
  toolMessage: StoredMessage | null;
  emit: (type: OriginalEventType, channel: EventChannel, data: Record<string, unknown>) => void;
}

const RUN_MIN_DURATION_MS = 1500;
const RUN_MAX_DURATION_MS = 4000;
const DELTA_TARGET_CHARS = 24;

function clampDuration(base: number, length: number): number {
  return Math.min(RUN_MAX_DURATION_MS, Math.max(RUN_MIN_DURATION_MS, base + length * 4));
}

function splitIntoChunks(text: string, maxChunk = DELTA_TARGET_CHARS): string[] {
  const parts = text.match(/\S+\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const part of parts) {
    if (current.length > 0 && current.length + part.length > maxChunk) {
      chunks.push(current);
      current = part;
    } else {
      current += part;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks.length > 0 ? chunks : [''];
}

function summarizePrompt(userText: string): string {
  const firstLine = userText.trim().split(/\r?\n/)[0].trim();
  return firstLine.length > 72 ? `${firstLine.slice(0, 71)}…` : firstLine;
}

function planTool(userText: string): SimulatedTool | null {
  const lower = userText.toLowerCase();
  const prompt = summarizePrompt(userText);
  if (/\b(test|tests|build|shell|terminal|command|git)\b/.test(lower)) {
    const command = /\bbuild\b/.test(lower) && !/\btest/.test(lower) ? 'npm run build' : 'npm test';
    return {
      name: 'bash',
      arguments: { command },
      result: {
        content:
          command === 'npm test'
            ? 'Test Files  12 passed (12)\nTests  48 passed (48)\nDuration  2.41s'
            : 'built in 3.18s\nchunks 412\nassets 22',
      },
      summary: `The simulated \`${command}\` command finished successfully.`,
    };
  }
  if (/\b(search|find|grep|where)\b/.test(lower)) {
    const pattern = prompt.split(/\s+/).slice(-1)[0] ?? prompt;
    return {
      name: 'grep',
      arguments: { pattern, path: '.' },
      result: { content: `src/index.ts:14: ${pattern}\nsrc/workspace.ts:27: ${pattern}\n2 matches` },
      summary: `Searching for "${pattern}" returned 2 matches.`,
    };
  }
  if (/\b(read|open|file|inspect|review|code|diff)\b/.test(lower)) {
    return {
      name: 'view',
      arguments: { path: 'README.md' },
      result: { content: '# Project\n\nWorkspace scripts, modules, and developer setup.' },
      summary: 'Reading README.md gave an overview of the project structure and scripts.',
    };
  }
  return null;
}

function buildReply(userText: string, tool: SimulatedTool | null): string {
  const topic = summarizePrompt(userText);
  if (tool) {
    return `Here's my plan for "${topic}":\n\n- ${tool.summary}\n- Apply the change in small, focused steps and keep the diff easy to review.\n- Run the targeted checks afterwards to confirm nothing regressed.\n\nLet me know if you'd like me to adjust the approach.`;
  }
  return `Here's how I'd approach "${topic}":\n\n1. Clarify the expected outcome and locate the relevant files.\n2. Make the smallest change that satisfies the requirement.\n3. Verify the result with focused checks.\n\nTell me if you want me to start with a specific part.`;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function createAgentEngine(deps: AgentEngineDeps): AgentEngine {
  const { db, broadcast } = deps;
  const activeRuns = new Map<string, ActiveRun>();
  let disposed = false;

  db.exec(
    `CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))`,
  );
  const upsertStatement = db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  );

  const persistMessage = (message: StoredMessage): void => {
    upsertStatement.run('messages', message.id, JSON.stringify(message), new Date().toISOString());
  };

  const modelsById = new Map(AGENT_MODELS.map((model) => [model.id, model]));

  const emitSessionEvent = (
    sessionId: string,
    type: OriginalEventType,
    channel: EventChannel,
    data: Record<string, unknown>,
  ): void => {
    broadcast({
      type: 'session_event',
      session_id: sessionId,
      event: {
        id: randomUUID(),
        type,
        timestamp: new Date().toISOString(),
        kind: channel,
        data,
      },
    });
  };

  const clearTimers = (run: ActiveRun): void => {
    for (const timer of run.timers) clearTimeout(timer);
    run.timers.clear();
  };

  const schedule = (run: ActiveRun, delayMs: number, step: () => void): void => {
    const timer = setTimeout(() => {
      run.timers.delete(timer);
      if (run.cancelled || run.finished) return;
      try {
        step();
      } catch (error) {
        failRun(run, error);
      }
    }, Math.max(0, Math.round(delayMs)));
    run.timers.add(timer);
  };

  const releaseRun = (run: ActiveRun): void => {
    clearTimers(run);
    run.finished = true;
    if (activeRuns.get(run.sessionId) === run) activeRuns.delete(run.sessionId);
  };

  const finishRun = (run: ActiveRun): void => {
    releaseRun(run);
  };

  const failRun = (run: ActiveRun, error: unknown): void => {
    if (run.finished) return;
    try {
      clearTimers(run);
    } catch {
      // ignore timer cleanup failures
    }
    run.finished = true;
    if (activeRuns.get(run.sessionId) === run) activeRuns.delete(run.sessionId);
    const message = error instanceof Error ? error.message : String(error);
    try {
      if (run.assistantPersisted) {
        persistMessage({
          id: run.assistantMessageId,
          sessionId: run.sessionId,
          role: 'assistant',
          content: run.assistantContent,
          kind: 'text',
          status: 'error',
          modelId: run.modelId,
          createdAt: run.assistantCreatedAt,
        });
      }
    } catch {
      // persistence is best-effort while reporting the original failure
    }
    run.emit('session.error', 'status', { errorType: 'engine', message, turnId: run.turnId });
    run.emit('session.idle', 'status', { turnId: run.turnId });
  };

  const abortRun = (run: ActiveRun, reason: string): void => {
    if (run.finished) return;
    clearTimers(run);
    run.finished = true;
    if (activeRuns.get(run.sessionId) === run) activeRuns.delete(run.sessionId);
    try {
      if (run.toolMessage && run.toolMessage.status === 'streaming') {
        run.toolMessage.status = 'cancelled';
        persistMessage(run.toolMessage);
      }
      if (run.assistantPersisted) {
        persistMessage({
          id: run.assistantMessageId,
          sessionId: run.sessionId,
          role: 'assistant',
          content: run.assistantContent,
          kind: 'text',
          status: 'interrupted',
          modelId: run.modelId,
          createdAt: run.assistantCreatedAt,
        });
      }
    } catch {
      // aborting must still emit lifecycle events even if SQLite is unavailable
    }
    run.emit('session.abort', 'status', { reason, turnId: run.turnId });
    run.emit('session.idle', 'status', { turnId: run.turnId, interrupted: true });
  };

  const startStreaming = (run: ActiveRun, reply: string, streamMs: number): void => {
    const chunks = splitIntoChunks(reply);
    const intervalMs = streamMs / chunks.length;

    run.assistantCreatedAt = new Date().toISOString();
    persistMessage({
      id: run.assistantMessageId,
      sessionId: run.sessionId,
      role: 'assistant',
      content: '',
      kind: 'text',
      status: 'streaming',
      modelId: run.modelId,
      createdAt: run.assistantCreatedAt,
    });
    run.assistantPersisted = true;

    let index = 0;
    const pushNextChunk = (): void => {
      const chunk = chunks[index];
      run.assistantContent += chunk;
      index += 1;
      persistMessage({
        id: run.assistantMessageId,
        sessionId: run.sessionId,
        role: 'assistant',
        content: run.assistantContent,
        kind: 'text',
        status: index >= chunks.length ? 'complete' : 'streaming',
        modelId: run.modelId,
        createdAt: run.assistantCreatedAt,
      });
      run.emit('assistant.message_delta', 'delta', {
        messageId: run.assistantMessageId,
        deltaContent: chunk,
        turnId: run.turnId,
      });
      if (index < chunks.length) {
        schedule(run, intervalMs, pushNextChunk);
        return;
      }
      run.emit('assistant.message', 'message', {
        messageId: run.assistantMessageId,
        content: run.assistantContent,
        turnId: run.turnId,
      });
      run.emit('assistant.turn_end', 'status', { turnId: run.turnId });
      run.emit('session.idle', 'status', { turnId: run.turnId });
      finishRun(run);
    };

    schedule(run, intervalMs, pushNextChunk);
  };

  const advanceToStreaming = (
    run: ActiveRun,
    tool: SimulatedTool | null,
    toolMs: number,
    streamMs: number,
    reply: string,
  ): void => {
    if (!tool) {
      startStreaming(run, reply, streamMs);
      return;
    }
    const toolCallId = `call_${randomUUID()}`;
    const toolMessage: StoredMessage = {
      id: `msg_${randomUUID()}`,
      sessionId: run.sessionId,
      role: 'tool',
      content: JSON.stringify(tool.arguments),
      kind: 'tool_call',
      toolName: tool.name,
      toolCallId,
      arguments: tool.arguments,
      status: 'streaming',
      createdAt: new Date().toISOString(),
    };
    run.toolMessage = toolMessage;
    persistMessage(toolMessage);
    run.emit('tool.execution_start', 'message', {
      toolCallId,
      toolName: tool.name,
      arguments: tool.arguments,
      turnId: run.turnId,
    });
    schedule(run, toolMs, () => {
      toolMessage.result = tool.result;
      toolMessage.success = true;
      toolMessage.status = 'complete';
      persistMessage(toolMessage);
      run.emit('tool.execution_complete', 'message', {
        toolCallId,
        toolName: tool.name,
        turnId: run.turnId,
        success: true,
        result: tool.result,
      });
      startStreaming(run, reply, streamMs);
    });
  };

  const startRun = (sessionId: string, userText: string, options: StartRunOptions = {}): RunStartResult => {
    if (disposed) throw new AgentEngineError('Agent engine has been disposed', 'conflict');
    if (!isNonEmptyString(sessionId)) throw new AgentEngineError('sessionId must be a non-empty string');
    if (!isNonEmptyString(userText)) throw new AgentEngineError('userText must be a non-empty string');

    const existing = activeRuns.get(sessionId);
    if (existing && !existing.finished) abortRun(existing, 'replaced');

    const modelId = isNonEmptyString(options.modelId) ? options.modelId : DEFAULT_AGENT_MODEL;
    const model = modelsById.get(modelId);
    const runId = `run_${randomUUID()}`;
    const turnId = `turn_${randomUUID()}`;
    const userMessageId = `msg_${randomUUID()}`;
    const assistantMessageId = `msg_${randomUUID()}`;
    const createdAt = new Date().toISOString();

    const run: ActiveRun = {
      runId,
      sessionId,
      turnId,
      modelId,
      userMessageId,
      assistantMessageId,
      cancelled: false,
      finished: false,
      timers: new Set(),
      assistantPersisted: false,
      assistantContent: '',
      assistantCreatedAt: createdAt,
      toolMessage: null,
      emit: (type, channel, data) => emitSessionEvent(sessionId, type, channel, data),
    };
    activeRuns.set(sessionId, run);

    const attachments = Array.isArray(options.attachments) ? options.attachments : undefined;
    persistMessage({
      id: userMessageId,
      sessionId,
      role: 'user',
      content: userText,
      kind: 'text',
      ...(attachments && attachments.length > 0 ? { attachments } : {}),
      createdAt,
    });
    run.emit('user.message', 'message', {
      messageId: userMessageId,
      content: userText,
      attachments: attachments ?? [],
    });
    run.emit('assistant.turn_start', 'status', {
      turnId,
      modelId,
      ...(model ? { modelName: model.name } : {}),
    });

    const tool = planTool(userText);
    const reply = buildReply(userText, tool);
    const totalMs = clampDuration(900, reply.length);
    const toolMs = tool ? Math.min(600, Math.round(totalMs * 0.25)) : 0;
    const streamMs = totalMs - toolMs;
    advanceToStreaming(run, tool, toolMs, streamMs, reply);

    return { runId, sessionId, userMessageId, assistantMessageId, modelId };
  };

  const cancelRun = (sessionId: string): boolean => {
    const run = activeRuns.get(sessionId);
    if (!run || run.finished) return false;
    run.cancelled = true;
    abortRun(run, 'user');
    return true;
  };

  const isRunning = (sessionId: string): boolean => {
    const run = activeRuns.get(sessionId);
    return run !== undefined && !run.finished;
  };

  const listModels = (): AgentModelInfo[] => AGENT_MODELS.map((model) => ({ ...model }));

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const run of [...activeRuns.values()]) {
      run.cancelled = true;
      clearTimers(run);
      run.finished = true;
    }
    activeRuns.clear();
  };

  return { startRun, cancelRun, isRunning, listModels, dispose };
}
