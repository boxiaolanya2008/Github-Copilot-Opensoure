import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_SESSION_MODEL,
  RpcError,
  SESSION_EVENT_NAMES,
  isKnownSessionStatus,
  normalizeSessionTitle,
  type Message,
  type MessageKind,
  type MessageRole,
  type Session,
  type SessionAttachment,
  type SessionStatus,
  type SessionsMessageEvent,
  type SessionsUpdatedEvent,
} from '@copilot-rebuild/shared';
import { listEngineModels, type EngineModelOption } from './models';
import { composeReplyPlan, type PlannedMessage, type ReplyPlan } from './replyComposer';

export type { EngineModelOption, ModelProvider } from './models';
export { DEFAULT_ENGINE_MODEL_ID, MODEL_CATALOG, listEngineModels, providerForModel } from './models';
export { composeReplyPlan } from './replyComposer';
export type { PlannedMessage, PlannedToolStep, ReplyContext, ReplyIntent, ReplyLanguage, ReplyPlan } from './replyComposer';

export type EngineRunStatus = 'running' | 'done' | 'error' | 'cancelled';

export interface EngineDeps {
  db: DatabaseSync;
  broadcast: (method: string, params?: unknown) => void;
}

export interface StartRunOptions {
  model?: string;
  attachments?: SessionAttachment[];
}

export interface StartRunResult {
  session: Session;
  userMessage: Message;
  assistantMessage: null;
}

export interface SessionsStatusEvent {
  sessionId: string;
  status: EngineRunStatus;
}

export interface SessionsDeltaEvent {
  sessionId: string;
  messageId: string;
  delta: string;
}

export const ENGINE_EVENT_NAMES = {
  message: SESSION_EVENT_NAMES.message,
  updated: SESSION_EVENT_NAMES.updated,
  status: 'sessions.status',
  delta: 'sessions.delta',
} as const;

const TOOL_PHASE_START_MS = 140;
const TOOL_STEP_SPACING_MS = 240;
const TOOL_RESULT_OFFSET_MS = 110;
const STREAM_START_GAP_MS = 180;
const STREAM_INTERVAL_MS = 80;
const MESSAGE_END_PAUSE_MS = 180;
const MESSAGE_FINALIZE_DELAY_MS = 60;
const FINISH_MARGIN_MS = 220;
const MIN_RUN_DURATION_MS = 1500;
const MAX_RUN_DURATION_MS = 4000;

const SHARED_STATUS_BY_RUN: Record<EngineRunStatus, SessionStatus> = {
  running: 'working',
  done: 'completed',
  error: 'failed',
  cancelled: 'interrupted',
};

export interface AgentEngine {
  startRun(sessionId: string, userText: string, options?: StartRunOptions): StartRunResult;
  cancelRun(sessionId: string): boolean;
  isRunning(sessionId: string): boolean;
  listModels(): EngineModelOption[];
  dispose(): void;
}

interface SessionRow {
  id: string;
  title: string | null;
  model: string | null;
  status: string | null;
  workspace_id: string | null;
  repo_id: string | null;
  created_at: string;
  updated_at: string;
}

interface ScheduledAction {
  at: number;
  execute: () => void;
}

interface ActiveRun {
  sessionId: string;
  startedAt: number;
  actions: ScheduledAction[];
  cursor: number;
  timer: ReturnType<typeof setTimeout> | null;
  cancelled: boolean;
  finished: boolean;
  language: ReplyPlan['language'];
  activeMessage: Message | null;
}

function clampDuration(durationMs: number): number {
  return Math.min(MAX_RUN_DURATION_MS, Math.max(MIN_RUN_DURATION_MS, durationMs));
}

function composeUserContent(text: string, attachments: SessionAttachment[] | undefined): string {
  if (!attachments || attachments.length === 0) return text;
  const labels = attachments.map((attachment) => `[Attachment: ${attachment.name}]`).join('\n');
  return `${text}\n\n${labels}`;
}

function allocateChunks(messages: PlannedMessage[], targetChunks: number): number[] {
  const lengths = messages.map((message) => Math.max(1, message.content.length));
  const totalChars = lengths.reduce((sum, length) => sum + length, 0);
  const counts = lengths.map((length) => Math.max(1, Math.round((length / totalChars) * targetChunks)));
  let total = counts.reduce((sum, count) => sum + count, 0);
  while (total > targetChunks) {
    let largestIndex = 0;
    for (let index = 1; index < counts.length; index += 1) {
      if (counts[index] > counts[largestIndex]) largestIndex = index;
    }
    if (counts[largestIndex] <= 1) break;
    counts[largestIndex] -= 1;
    total -= 1;
  }
  while (total < targetChunks) {
    let longestIndex = 0;
    for (let index = 1; index < counts.length; index += 1) {
      if (lengths[index] / counts[index] > lengths[longestIndex] / counts[longestIndex]) longestIndex = index;
    }
    counts[longestIndex] += 1;
    total += 1;
  }
  return counts;
}

export function createAgentEngine(deps: EngineDeps): AgentEngine {
  const { db, broadcast } = deps;
  const activeRuns = new Map<string, ActiveRun>();
  let lastIssuedAt = 0;

  function monotonicIsoNow(): string {
    const now = Date.now();
    lastIssuedAt = now > lastIssuedAt ? now : lastIssuedAt + 1;
    return new Date(lastIssuedAt).toISOString();
  }

  function findSessionRow(sessionId: string): SessionRow | undefined {
    return db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId) as SessionRow | undefined;
  }

  function countMessages(sessionId: string): number {
    const row = db.prepare('SELECT COUNT(*) AS count FROM messages WHERE session_id = ?').get(sessionId) as
      | { count: number | bigint }
      | undefined;
    return Number(row?.count ?? 0);
  }

  function toSession(row: SessionRow): Session {
    return {
      id: row.id,
      title: normalizeSessionTitle(row.title),
      model: row.model || DEFAULT_SESSION_MODEL,
      status: isKnownSessionStatus(row.status) ? row.status : 'idle',
      workspaceId: row.workspace_id ?? null,
      repoId: row.repo_id ?? null,
      messageCount: countMessages(row.id),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function loadSession(sessionId: string): Session | null {
    const row = findSessionRow(sessionId);
    return row ? toSession(row) : null;
  }

  function insertMessage(
    sessionId: string,
    role: MessageRole,
    content: string,
    kind: MessageKind,
    toolName: string | null,
  ): Message {
    const id = `msg-${randomUUID().slice(0, 12)}`;
    const createdAt = monotonicIsoNow();
    db.prepare(
      'INSERT INTO messages (id, session_id, role, content, kind, tool_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, sessionId, role, content, kind, toolName, createdAt);
    return { id, sessionId, role, content, kind, toolName, createdAt };
  }

  function publishMessage(sessionId: string, message: Message): void {
    broadcast(ENGINE_EVENT_NAMES.message, { sessionId, message } satisfies SessionsMessageEvent);
  }

  function applyRunStatus(sessionId: string, runStatus: EngineRunStatus): Session | null {
    const sharedStatus = SHARED_STATUS_BY_RUN[runStatus];
    const updatedAt = monotonicIsoNow();
    db.prepare('UPDATE sessions SET status = ?, updated_at = ? WHERE id = ?').run(sharedStatus, updatedAt, sessionId);
    const session = loadSession(sessionId);
    broadcast(ENGINE_EVENT_NAMES.status, { sessionId, status: runStatus } satisfies SessionsStatusEvent);
    if (session) {
      broadcast(ENGINE_EVENT_NAMES.updated, { session } satisfies SessionsUpdatedEvent);
    }
    return session;
  }

  function buildRunActions(run: ActiveRun, plan: ReplyPlan): ScheduledAction[] {
    const { sessionId } = run;
    const actions: ScheduledAction[] = [];

    plan.tools.forEach((tool, index) => {
      const callAt = TOOL_PHASE_START_MS + index * TOOL_STEP_SPACING_MS;
      actions.push({
        at: callAt,
        execute: () => {
          const callMessage = insertMessage(
            sessionId,
            'tool',
            JSON.stringify(tool.arguments),
            'tool-call',
            tool.toolName,
          );
          publishMessage(sessionId, callMessage);
        },
      });
      actions.push({
        at: callAt + TOOL_RESULT_OFFSET_MS,
        execute: () => {
          const resultMessage = insertMessage(sessionId, 'tool', tool.resultSummary, 'tool-result', tool.toolName);
          publishMessage(sessionId, resultMessage);
        },
      });
    });

    const streamStart = TOOL_PHASE_START_MS + plan.tools.length * TOOL_STEP_SPACING_MS + STREAM_START_GAP_MS;
    const durationBudget = clampDuration(plan.durationMs);
    const available = Math.max(400, durationBudget - streamStart - FINISH_MARGIN_MS);
    const targetChunks = Math.max(plan.messages.length, Math.floor(available / STREAM_INTERVAL_MS));
    const chunksPerMessage = allocateChunks(plan.messages, targetChunks);
    let cursorTime = streamStart;

    plan.messages.forEach((planned, index) => {
      const content = planned.content;
      const chunkCountBudget = chunksPerMessage[index];
      const chunkSize = Math.max(1, Math.ceil(content.length / chunkCountBudget));
      const current: { message: Message | null } = { message: null };

      actions.push({
        at: cursorTime,
        execute: () => {
          const placeholder = insertMessage(sessionId, 'assistant', '', planned.kind, null);
          current.message = placeholder;
          run.activeMessage = placeholder;
          publishMessage(sessionId, placeholder);
        },
      });

      for (let offset = 0, chunkIndex = 0; offset < content.length; offset += chunkSize, chunkIndex += 1) {
        const delta = content.slice(offset, offset + chunkSize);
        const at = cursorTime + (chunkIndex + 1) * STREAM_INTERVAL_MS;
        actions.push({
          at,
          execute: () => {
            const message = current.message;
            if (!message) return;
            message.content += delta;
            db.prepare('UPDATE messages SET content = ? WHERE id = ?').run(message.content, message.id);
            broadcast(ENGINE_EVENT_NAMES.delta, {
              sessionId,
              messageId: message.id,
              delta,
            } satisfies SessionsDeltaEvent);
          },
        });
      }

      const emittedChunks = Math.max(1, Math.ceil(content.length / chunkSize));
      const messageEnd = cursorTime + emittedChunks * STREAM_INTERVAL_MS;
      actions.push({
        at: messageEnd + MESSAGE_FINALIZE_DELAY_MS,
        execute: () => {
          const message = current.message;
          if (!message) return;
          if (run.activeMessage?.id === message.id) run.activeMessage = null;
          publishMessage(sessionId, { ...message, content });
        },
      });
      cursorTime = messageEnd + MESSAGE_END_PAUSE_MS;
    });

    actions.sort((left, right) => left.at - right.at);
    return actions;
  }

  function finishRun(run: ActiveRun): void {
    if (run.finished || run.cancelled) return;
    run.finished = true;
    if (run.timer) clearTimeout(run.timer);
    run.timer = null;
    activeRuns.delete(run.sessionId);
    applyRunStatus(run.sessionId, 'done');
  }

  function failRun(run: ActiveRun, error: unknown): void {
    if (run.finished) return;
    run.finished = true;
    run.cancelled = true;
    if (run.timer) clearTimeout(run.timer);
    run.timer = null;
    activeRuns.delete(run.sessionId);
    run.activeMessage = null;
    const reason = error instanceof Error ? error.message : String(error);
    const notice =
      run.language === 'zh'
        ? `生成回复时出错：${reason}`
        : `Something went wrong while generating the response: ${reason}`;
    try {
      const errorMessage = insertMessage(run.sessionId, 'assistant', notice, 'error', null);
      publishMessage(run.sessionId, errorMessage);
    } catch {
      // The session may have been deleted while the run was in flight.
    }
    try {
      applyRunStatus(run.sessionId, 'error');
    } catch {
      // The session row is gone; nothing left to update.
    }
  }

  function scheduleNext(run: ActiveRun): void {
    if (run.cancelled || run.finished) return;
    const action = run.actions[run.cursor];
    if (!action) {
      finishRun(run);
      return;
    }
    const elapsed = Date.now() - run.startedAt;
    const delay = Math.max(0, action.at - elapsed);
    const timer = setTimeout(() => {
      run.timer = null;
      if (run.cancelled || run.finished) return;
      run.cursor += 1;
      try {
        action.execute();
      } catch (error) {
        failRun(run, error);
        return;
      }
      scheduleNext(run);
    }, delay);
    (timer as unknown as { unref?: () => void }).unref?.();
    run.timer = timer;
  }

  function startRun(sessionId: string, userText: string, options: StartRunOptions = {}): StartRunResult {
    if (!sessionId) throw new RpcError('BAD_REQUEST', 'startRun requires a sessionId');
    const trimmed = typeof userText === 'string' ? userText.trim() : '';
    if (!trimmed) throw new RpcError('BAD_REQUEST', 'Message text is required');
    if (activeRuns.has(sessionId)) {
      throw new RpcError('CONFLICT', `Session ${sessionId} already has an active run`);
    }
    const row = findSessionRow(sessionId);
    if (!row) throw new RpcError('NOT_FOUND', `Session not found: ${sessionId}`);
    const model = options.model?.trim() || row.model || DEFAULT_SESSION_MODEL;

    const storedUserMessage = insertMessage(
      sessionId,
      'user',
      composeUserContent(trimmed, options.attachments),
      'text',
      null,
    );
    const userMessage: Message =
      options.attachments && options.attachments.length > 0
        ? { ...storedUserMessage, attachments: options.attachments }
        : storedUserMessage;
    publishMessage(sessionId, userMessage);

    const runningSession = applyRunStatus(sessionId, 'running');
    if (!runningSession) throw new RpcError('NOT_FOUND', `Session not found: ${sessionId}`);

    const plan = composeReplyPlan(trimmed, { sessionId, model, status: 'running' });
    const run: ActiveRun = {
      sessionId,
      startedAt: Date.now(),
      actions: [],
      cursor: 0,
      timer: null,
      cancelled: false,
      finished: false,
      language: plan.language,
      activeMessage: null,
    };
    run.actions = buildRunActions(run, plan);
    activeRuns.set(sessionId, run);
    scheduleNext(run);

    return { session: runningSession, userMessage, assistantMessage: null };
  }

  function cancelRun(sessionId: string): boolean {
    const run = activeRuns.get(sessionId);
    if (!run) return false;
    run.cancelled = true;
    if (run.timer) clearTimeout(run.timer);
    run.timer = null;
    activeRuns.delete(sessionId);

    const active = run.activeMessage;
    run.activeMessage = null;
    if (active) {
      const notice = run.language === 'zh' ? '已取消回复。' : 'Response cancelled.';
      if (!active.content) {
        active.content = notice;
        db.prepare('UPDATE messages SET content = ? WHERE id = ?').run(active.content, active.id);
      }
      publishMessage(sessionId, { ...active });
    }

    try {
      applyRunStatus(sessionId, 'cancelled');
    } catch {
      // Session was deleted mid-run; the cancellation still stops the timers.
    }
    return true;
  }

  function dispose(): void {
    for (const run of activeRuns.values()) {
      run.cancelled = true;
      if (run.timer) clearTimeout(run.timer);
      run.timer = null;
    }
    activeRuns.clear();
  }

  return {
    startRun,
    cancelRun,
    isRunning: (sessionId: string) => activeRuns.has(sessionId),
    listModels: () => listEngineModels(),
    dispose,
  };
}
