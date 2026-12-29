import { wsInvoke } from '@/protocol/client';
import { WsTimeoutError, WsTransportUnavailableError, type InvokeOptions } from '@shared/protocol';
import { formatModelName } from './format';
import type {
  ConversationMessage,
  ConversationMessageKind,
  ConversationRole,
  ConversationSessionEvent,
  ConversationSessionSummary,
} from './types';

const MESSAGE_COMMANDS = ['list_session_messages', 'get_session_messages', 'get_session_history', 'list_messages'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') return value;
  }
  return undefined;
}

function readValue(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (key in record && record[key] !== undefined) return record[key];
  }
  return undefined;
}

function normalizeRole(value: unknown, kind: string | undefined): ConversationRole {
  const role = typeof value === 'string' ? value.toLowerCase() : '';
  if (role === 'user' || role === 'assistant' || role === 'tool' || role === 'system') return role;
  if (kind === 'tool_call' || kind === 'tool_result') return 'tool';
  if (kind === 'model_change' || kind === 'thought' || kind === 'reasoning') return kind === 'model_change' ? 'system' : 'assistant';
  return 'assistant';
}

function normalizeContent(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return String(value);
}

function looksLikeEvent(entry: unknown): boolean {
  return (
    isRecord(entry) &&
    typeof entry.type === 'string' &&
    !('role' in entry) &&
    !('content' in entry) &&
    !('text' in entry)
  );
}

export function normalizeConversationMessage(
  raw: unknown,
  index: number,
  sessionId?: string,
): ConversationMessage | null {
  if (!isRecord(raw)) return null;
  if (looksLikeEvent(raw)) return null;
  const rawKind = readString(raw, ['kind', 'messageKind', 'type', 'message_type']);
  const role = normalizeRole(readValue(raw, ['role', 'author', 'sender']), rawKind);
  const content = normalizeContent(readValue(raw, ['content', 'text', 'message']));
  const id =
    readString(raw, ['id', 'messageId', 'message_id', 'toolCallId', 'tool_call_id']) ??
    `${sessionId ?? 'message'}:${index}`;
  let kind: ConversationMessageKind = rawKind ?? (role === 'tool' ? 'tool_call' : 'text');
  if (
    role === 'system' &&
    (kind === 'text' || kind === 'system') &&
    /^(model changed|model will change|changing model|queued: model|limit reached\. model changed|content policy refusal\. model changed|auto switched)/i.test(
      content.trim(),
    )
  ) {
    kind = 'model_change';
  }
  const message: ConversationMessage = {
    id,
    role,
    content,
    kind,
    createdAt: readString(raw, ['createdAt', 'created_at', 'timestamp']),
    status: readString(raw, ['status', 'state']),
    toolName: readString(raw, ['toolName', 'tool_name', 'name']),
    toolCallId: readString(raw, ['toolCallId', 'tool_call_id']),
    modelId: readString(raw, ['modelId', 'model_id']),
    sessionId: readString(raw, ['sessionId', 'session_id']) ?? sessionId,
  };
  const argumentsValue = readValue(raw, ['arguments', 'args']);
  if (argumentsValue !== undefined) message.arguments = argumentsValue;
  const resultValue = readValue(raw, ['result', 'output']);
  if (resultValue !== undefined) message.result = resultValue;
  if (typeof raw.success === 'boolean') message.success = raw.success;
  const duration = readValue(raw, ['durationMs', 'duration_ms', 'thoughtMs', 'thought_ms']);
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    message.durationMs = duration;
    if ('thoughtMs' in raw || 'thought_ms' in raw) message.thoughtMs = duration;
  }
  const startedAt = readString(raw, ['startedAt', 'started_at']);
  const completedAt = readString(raw, ['completedAt', 'completed_at']);
  if (startedAt) message.startedAt = startedAt;
  if (completedAt) message.completedAt = completedAt;
  return message;
}

function extractMessageArray(payload: unknown): unknown[] | null {
  if (Array.isArray(payload)) {
    if (payload.length > 0 && looksLikeEvent(payload[0])) return null;
    return payload;
  }
  if (!isRecord(payload)) return null;
  const candidates: unknown[] = [
    payload.messages,
    payload.items,
    payload.records,
    payload.history,
    isRecord(payload.data) ? payload.data.messages : undefined,
    isRecord(payload.data) ? payload.data.items : undefined,
    isRecord(payload.result) ? payload.result.messages : undefined,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && !(candidate.length > 0 && looksLikeEvent(candidate[0]))) return candidate;
    if (isRecord(candidate) && Array.isArray(candidate.messages)) return candidate.messages;
  }
  return null;
}

function extractEventArray(payload: unknown): unknown[] | null {
  if (Array.isArray(payload)) return payload.length > 0 && looksLikeEvent(payload[0]) ? payload : null;
  if (!isRecord(payload)) return null;
  const candidates: unknown[] = [
    payload.events,
    isRecord(payload.history) ? payload.history.events : undefined,
    isRecord(payload.data) ? payload.data.events : undefined,
    isRecord(payload.result) ? payload.result.events : undefined,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }
  return null;
}

function foldEventHistory(events: unknown[], sessionId: string): ConversationMessage[] | null {
  let messages: ConversationMessage[] = [];
  let handled = false;
  events.forEach((raw, index) => {
    if (!isRecord(raw) || typeof raw.type !== 'string') return;
    const event: ConversationSessionEvent = {
      id: typeof raw.id === 'string' ? raw.id : undefined,
      type: raw.type,
      timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : undefined,
      kind: typeof raw.kind === 'string' ? raw.kind : undefined,
      data: isRecord(raw.data) ? raw.data : undefined,
    };
    const applied = applySessionEvent(messages, sessionId, event, `history:${index}`);
    messages = applied.messages;
    handled = true;
  });
  return handled ? messages : null;
}

export function normalizeConversationMessages(payload: unknown, sessionId?: string): ConversationMessage[] | null {
  const list = extractMessageArray(payload);
  if (list === null) return null;
  const messages: ConversationMessage[] = [];
  list.forEach((entry, index) => {
    const normalized = normalizeConversationMessage(entry, index, sessionId);
    if (normalized) messages.push(normalized);
  });
  return messages;
}

function normalizeSession(payload: unknown, sessionId: string): ConversationSessionSummary | null {
  if (!isRecord(payload)) return null;
  const candidate = isRecord(payload.session) && Object.keys(payload.session).length > 0 ? payload.session : payload;
  if (!isRecord(candidate)) return null;
  const id = readString(candidate, ['id', 'sessionId', 'session_id']) ?? sessionId;
  if (!id) return null;
  const summary: ConversationSessionSummary = { id };
  const title = readString(candidate, ['title', 'name']);
  if (title) summary.title = title;
  const cwd = readString(candidate, ['cwd']);
  if (cwd) summary.cwd = cwd;
  const workspaceId = readString(candidate, ['workspaceId', 'workspace_id']);
  if (workspaceId) summary.workspaceId = workspaceId;
  const repositoryId = readString(candidate, ['repositoryId', 'repository_id']);
  if (repositoryId) summary.repositoryId = repositoryId;
  const model = readString(candidate, ['model', 'modelId']);
  if (model) summary.model = model;
  const status = readString(candidate, ['status', 'state']);
  if (status) summary.status = status;
  const createdAt = readString(candidate, ['createdAt', 'created_at']);
  if (createdAt) summary.createdAt = createdAt;
  const updatedAt = readString(candidate, ['updatedAt', 'updated_at']);
  if (updatedAt) summary.updatedAt = updatedAt;
  return summary;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function isTransportFailure(error: unknown): boolean {
  return error instanceof WsTimeoutError || error instanceof WsTransportUnavailableError;
}

async function fetchSessionSummary(
  sessionId: string,
  options: InvokeOptions,
  errors: unknown[],
): Promise<ConversationSessionSummary | null> {
  const commands = ['get_session_state', 'get_session'] as const;
  const requestOptions: InvokeOptions = { timeoutMs: 10000, ...options };
  for (const command of commands) {
    try {
      const response = await wsInvoke<unknown>(command, { session_id: sessionId }, requestOptions);
      const session = normalizeSession(response, sessionId);
      if (session) return session;
    } catch (error) {
      if (isAbortError(error)) throw error;
      errors.push(error);
      if (isTransportFailure(error)) break;
    }
  }
  return null;
}

async function fetchSessionMessages(
  sessionId: string,
  options: InvokeOptions,
  errors: unknown[],
): Promise<ConversationMessage[] | null> {
  const requestOptions: InvokeOptions = { timeoutMs: 10000, ...options };
  for (const command of MESSAGE_COMMANDS) {
    try {
      const response = await wsInvoke<unknown>(command, { session_id: sessionId }, requestOptions);
      const messages = normalizeConversationMessages(response, sessionId);
      if (messages !== null) return sortMessages(messages);
      const events = extractEventArray(response);
      const folded = events ? foldEventHistory(events, sessionId) : null;
      if (folded !== null) return sortMessages(folded);
    } catch (error) {
      if (isAbortError(error)) throw error;
      errors.push(error);
      if (isTransportFailure(error)) break;
    }
  }
  return null;
}

export function sortMessages(messages: ConversationMessage[]): ConversationMessage[] {
  return messages
    .map((message, index) => ({ message, index }))
    .sort((a, b) => {
      const aTime = a.message.createdAt ? Date.parse(a.message.createdAt) : NaN;
      const bTime = b.message.createdAt ? Date.parse(b.message.createdAt) : NaN;
      if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) return aTime - bTime;
      return a.index - b.index;
    })
    .map((entry) => entry.message);
}

export interface SessionDetail {
  session: ConversationSessionSummary | null;
  messages: ConversationMessage[];
  messagesAvailable: boolean;
}

export async function loadSessionDetail(sessionId: string, options: InvokeOptions = {}): Promise<SessionDetail> {
  const errors: unknown[] = [];
  const [session, messages] = await Promise.all([
    fetchSessionSummary(sessionId, options, errors),
    fetchSessionMessages(sessionId, options, errors),
  ]);
  if (session === null && messages === null && errors.length > 0) throw errors[0];
  return { session, messages: messages ?? [], messagesAvailable: messages !== null };
}

export interface AppliedSessionEvent {
  messages: ConversationMessage[];
  streaming?: boolean;
}

function eventData(event: ConversationSessionEvent): Record<string, unknown> {
  const { data, id: _id, type: _type, timestamp: _timestamp, kind: _kind, ...rest } = event as ConversationSessionEvent & Record<string, unknown>;
  return { ...rest, ...(isRecord(data) ? data : {}) };
}

function normalizeToolResult(data: Record<string, unknown>): unknown {
  const direct = readValue(data, ['result', 'output']);
  if (direct !== undefined) return direct;
  if (typeof data.error === 'string' && data.error.length > 0) return { error: data.error };
  return undefined;
}

function toolResultSucceeded(data: Record<string, unknown>, result: unknown): boolean {
  if (typeof data.success === 'boolean') return data.success;
  if (typeof data.ok === 'boolean') return data.ok;
  if (isRecord(result) && typeof result.ok === 'boolean') return result.ok;
  if (typeof data.error === 'string' && data.error.length > 0) return false;
  return true;
}

function upsertMessage(
  messages: ConversationMessage[],
  id: string,
  build: (existing: ConversationMessage | undefined) => ConversationMessage,
): ConversationMessage[] {
  const index = messages.findIndex((message) => message.id === id);
  if (index === -1) return [...messages, build(undefined)];
  const next = messages.slice();
  next[index] = build(messages[index]);
  return next;
}

function updateToolMessage(
  messages: ConversationMessage[],
  toolCallId: string,
  update: (message: ConversationMessage) => ConversationMessage,
): ConversationMessage[] {
  const liveId = `tool:${toolCallId}`;
  const index = messages.findIndex(
    (message) => message.id === liveId || message.toolCallId === toolCallId || (message.id === toolCallId && message.role === 'tool'),
  );
  if (index === -1) return messages;
  const next = messages.slice();
  next[index] = update(messages[index]);
  return next;
}

export function applySessionEvent(
  messages: ConversationMessage[],
  sessionId: string,
  event: ConversationSessionEvent,
  fallbackId?: string,
): AppliedSessionEvent {
  const data = eventData(event);
  const eventId = event.id ?? fallbackId ?? `${event.type}:${event.timestamp ?? Date.now()}`;
  const timestamp = event.timestamp ?? new Date().toISOString();

  switch (event.type) {
    case 'user.message': {
      const messageId = readString(data, ['messageId', 'message_id']) ?? `user:${eventId}`;
      const content = normalizeContent(readValue(data, ['content', 'text']));
      const next = upsertMessage(messages, messageId, (existing) => ({
        ...(existing ?? { id: messageId, role: 'user', content: '', kind: 'text' }),
        role: 'user',
        content,
        kind: 'text',
        status: 'complete',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next };
    }
    case 'assistant.turn_start':
    case 'message_start':
    case 'turn_start': {
      return { messages, streaming: true };
    }
    case 'tool.execution_start':
    case 'tool_call': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']) ?? eventId;
      const toolName = readString(data, ['toolName', 'tool_name', 'name']);
      const args = readValue(data, ['arguments', 'args']);
      const id = `tool:${toolCallId}`;
      const content = typeof args === 'string' ? args : JSON.stringify(args ?? {});
      const next = upsertMessage(messages, id, (existing) => ({
        ...(existing ?? { id, role: 'tool', content, kind: 'tool_call' }),
        role: 'tool',
        kind: 'tool_call',
        content,
        toolName: toolName ?? existing?.toolName,
        toolCallId,
        arguments: args ?? existing?.arguments,
        status: 'running',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next, streaming: true };
    }
    case 'tool.execution_complete':
    case 'tool_result': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']) ?? eventId;
      const result = normalizeToolResult(data);
      const success = toolResultSucceeded(data, result);
      const next = updateToolMessage(messages, toolCallId, (message) => ({
        ...message,
        success,
        status: success ? 'complete' : 'failed',
        result: result ?? message.result,
      }));
      return { messages: next };
    }
    case 'assistant.message_delta':
    case 'message_delta': {
      const messageId = readString(data, ['messageId', 'message_id']) ?? `assistant:${readString(data, ['turnId', 'turn_id']) ?? 'live'}`;
      const delta = readString(data, ['deltaContent', 'delta', 'text', 'content']) ?? '';
      if (delta.length === 0) return { messages, streaming: true };
      const next = upsertMessage(messages, messageId, (existing) => {
        if (existing && existing.status !== 'streaming') return existing;
        return {
          ...(existing ?? { id: messageId, role: 'assistant', content: '', kind: 'text' }),
          role: 'assistant',
          content: `${existing?.content ?? ''}${delta}`,
          status: 'streaming',
          sessionId,
          createdAt: existing?.createdAt ?? timestamp,
        };
      });
      return { messages: next, streaming: true };
    }
    case 'assistant.message':
    case 'message_completed':
    case 'assistant.message_complete': {
      const messageId = readString(data, ['messageId', 'message_id']) ?? eventId;
      const content = readString(data, ['content', 'text', 'fullContent']);
      const next = upsertMessage(messages, messageId, (existing) => ({
        ...(existing ?? { id: messageId, role: 'assistant', content: content ?? '', kind: 'text' }),
        role: 'assistant',
        content: content ?? existing?.content ?? '',
        status: 'complete',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next };
    }
    case 'status': {
      const status = readString(data, ['status', 'state']) ?? '';
      if (status === 'working' || status === 'running' || status === 'streaming') return { messages, streaming: true };
      if (status === 'idle' || status === 'completed' || status === 'done' || status === 'error' || status === 'interrupted' || status === 'cancelled') {
        const settled = messages.map((message) =>
          message.status === 'running' || message.status === 'streaming'
            ? { ...message, status: status === 'error' ? 'failed' : message.status === 'running' ? 'complete' : 'interrupted' }
            : message,
        );
        return { messages: settled, streaming: false };
      }
      return { messages };
    }
    case 'assistant.turn_end':
    case 'turn_end': {
      const settled = messages.map((message) =>
        message.status === 'running' ? { ...message, status: 'complete', success: message.success ?? true } : message,
      );
      return { messages: settled, streaming: false };
    }
    case 'session.model_change': {
      const previous = formatModelName(readValue(data, ['previousModel', 'previous_model']));
      const nextModel = formatModelName(readValue(data, ['newModel', 'new_model', 'model']));
      const selectionReason = readString(data, ['selectionReason', 'selection_reason']);
      const cause = readString(data, ['cause']);
      const observedUnderAuto = data.observedUnderAuto === true || data.observed_under_auto === true;
      const isPending = data.isPending === true || data.is_pending === true;
      const isQueued = data.isQueued === true || data.is_queued === true;
      const isUnconfirmed = data.isUnconfirmed === true || data.is_unconfirmed === true;
      const target = nextModel ?? 'Auto';
      const from = previous ? `from ${previous} ` : '';
      const prefix =
        cause === 'rate_limit_auto_switch'
          ? `Limit reached. Model changed ${from}to `
          : cause === 'refusal_fallback'
            ? `Content policy refusal. Model changed ${from}to `
            : observedUnderAuto
              ? `Auto switched ${from}to `
              : isUnconfirmed && !isPending && !isQueued
                ? `Changing model ${from}to `
                : isPending || isUnconfirmed
                  ? `${isQueued ? 'Queued: ' : ''}Model will change ${from}to `
                  : `Model changed ${from}to `;
      const text = selectionReason
        ? `${selectionReason}${previous ? ` · From ${previous}` : ''}`
        : `${prefix}${target}`;
      const id = `model-change:${eventId}`;
      const next = upsertMessage(messages, id, (existing) => ({
        ...(existing ?? { id, role: 'system', content: text, kind: 'model_change' }),
        role: 'system',
        kind: 'model_change',
        content: text,
        modelId: nextModel ?? existing?.modelId,
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next };
    }
    case 'session.error':
    case 'error': {
      const message = readString(data, ['message', 'error']) ?? 'Something went wrong';
      const id = `system-error:${eventId}`;
      const next = upsertMessage(messages, id, (existing) => ({
        ...(existing ?? { id, role: 'system', content: message, kind: 'error' }),
        role: 'system',
        kind: 'error',
        content: message,
        status: 'error',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next, streaming: false };
    }
    case 'session.idle':
    case 'session.abort':
    case 'idle':
    case 'abort':
    case 'cancelled': {
      const settled = messages.map((message) => {
        if (message.status === 'running') return { ...message, status: 'complete', success: message.success ?? true };
        if (message.status === 'streaming') return { ...message, status: 'interrupted' };
        return message;
      });
      return { messages: settled, streaming: false };
    }
    default:
      return { messages };
  }
}
