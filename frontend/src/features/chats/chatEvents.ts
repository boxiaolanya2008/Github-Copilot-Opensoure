import type { ConversationMessage, ConversationMessageKind, ConversationRole } from '@/features/conversation';

export type ChatMessage = ConversationMessage;

export interface SessionChatEvent {
  id?: string;
  type?: string;
  source_type?: string;
  kind?: string;
  timestamp?: string;
  data?: Record<string, unknown>;
}

export interface ChatEventApplication {
  messages?: ChatMessage[];
  running?: boolean;
  sessionTitle?: string;
}

type CanonicalEventType =
  | 'user_message'
  | 'message_delta'
  | 'message_completed'
  | 'reasoning_delta'
  | 'reasoning'
  | 'tool_call'
  | 'tool_result'
  | 'status'
  | 'error'
  | 'session_title_changed'
  | 'ignored';

const LEGACY_TYPE_MAP: Record<string, CanonicalEventType> = {
  'user.message': 'user_message',
  'assistant.turn_start': 'status',
  'assistant.message_delta': 'message_delta',
  'assistant.message': 'message_completed',
  'assistant.reasoning_delta': 'reasoning_delta',
  'assistant.reasoning': 'reasoning',
  'reasoning.delta': 'reasoning_delta',
  'reasoning_delta': 'reasoning_delta',
  'reasoning': 'reasoning',
  'tool.execution_start': 'tool_call',
  'tool.execution_complete': 'tool_result',
  'assistant.turn_end': 'status',
  'session.abort': 'status',
  'session.error': 'error',
  'session.idle': 'status',
  'session.title_changed': 'session_title_changed',
};

const LEGACY_PHASE_MAP: Record<string, string> = {
  'assistant.turn_start': 'turn_start',
  'assistant.turn_end': 'turn_end',
  'session.abort': 'aborted',
  'session.idle': 'idle',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

function readNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return undefined;
}

function readReasoningText(data: Record<string, unknown>): string | undefined {
  return readString(data, ['deltaContent', 'deltaText', 'delta', 'content', 'reasoningText', 'reasoning_text']);
}

function durationBetween(startedAt: string | undefined, completedAt: string): number | undefined {
  if (!startedAt) return undefined;
  const start = Date.parse(startedAt);
  const end = Date.parse(completedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return undefined;
  return end - start;
}

function parseArgumentsText(args: unknown): string {
  if (typeof args === 'string') return args;
  if (args === undefined || args === null) return '{}';
  try {
    return JSON.stringify(args);
  } catch {
    return String(args);
  }
}

function normalizeRole(value: unknown, kind: string | undefined): ConversationRole {
  const role = typeof value === 'string' ? value.toLowerCase() : '';
  if (role === 'user' || role === 'assistant' || role === 'tool' || role === 'system') return role;
  if (kind === 'tool_call' || kind === 'tool_result') return 'tool';
  if (kind === 'error') return 'system';
  return 'assistant';
}

function normalizeStoredContent(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === undefined || value === null) return '';
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function normalizeStoredMessages(payload: unknown, sessionId: string): ChatMessage[] {
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.messages)
      ? payload.messages
      : [];
  const messages: Array<{ message: ChatMessage; index: number }> = [];
  list.forEach((raw, index) => {
    if (!isRecord(raw)) return;
    const rawKind = readString(raw, ['kind', 'messageKind', 'type']);
    const role = normalizeRole(raw.role, rawKind);
    const id = readString(raw, ['id', 'messageId', 'message_id']) ?? `${sessionId}:${index}`;
    const kind: ConversationMessageKind = rawKind ?? (role === 'tool' ? 'tool_call' : 'text');
    const message: ChatMessage = {
      id,
      role,
      content: normalizeStoredContent(raw.content ?? raw.text ?? raw.message),
      kind,
      sessionId,
      createdAt: readString(raw, ['createdAt', 'created_at', 'timestamp']),
      status: readString(raw, ['status', 'state']),
      toolName: readString(raw, ['toolName', 'tool_name', 'name']),
      toolCallId: readString(raw, ['toolCallId', 'tool_call_id']),
      modelId: readString(raw, ['modelId', 'model_id']),
    };
    if (raw.arguments !== undefined) message.arguments = raw.arguments;
    const resultValue = raw.result !== undefined ? raw.result : raw.output;
    if (resultValue !== undefined) message.result = resultValue;
    if (typeof raw.success === 'boolean') message.success = raw.success;
    const durationMs = readNumber(raw, ['durationMs', 'duration_ms']);
    if (durationMs !== undefined) message.durationMs = durationMs;
    const thoughtMs = readNumber(raw, ['thoughtMs', 'thought_ms']);
    if (thoughtMs !== undefined) message.thoughtMs = thoughtMs;
    const startedAt = readString(raw, ['startedAt', 'started_at']);
    if (startedAt) message.startedAt = startedAt;
    const completedAt = readString(raw, ['completedAt', 'completed_at']);
    if (completedAt) message.completedAt = completedAt;
    if (kind === 'thought' || kind === 'reasoning' || kind === 'thinking') {
      message.isThought = true;
      message.isReasoning = true;
    }
    messages.push({ message, index });
  });
  return messages
    .sort((left, right) => {
      const leftTime = left.message.createdAt ? Date.parse(left.message.createdAt) : NaN;
      const rightTime = right.message.createdAt ? Date.parse(right.message.createdAt) : NaN;
      if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) return leftTime - rightTime;
      return left.index - right.index;
    })
    .map((entry) => entry.message);
}

function upsertMessage(
  messages: ChatMessage[],
  id: string,
  build: (existing: ChatMessage | undefined) => ChatMessage,
): ChatMessage[] {
  const index = messages.findIndex((message) => message.id === id);
  if (index === -1) return [...messages, build(undefined)];
  const next = messages.slice();
  next[index] = build(messages[index]);
  return next;
}

function findToolMessageId(messages: ChatMessage[], toolCallId: string): string | null {
  const liveId = `tool:${toolCallId}`;
  const direct = messages.find((message) => message.id === liveId);
  if (direct) return direct.id;
  const byCallId = messages.find((message) => message.toolCallId === toolCallId);
  if (byCallId) return byCallId.id;
  const byId = messages.find((message) => message.id === toolCallId);
  return byId ? byId.id : null;
}

function canonicalize(event: SessionChatEvent): { type: CanonicalEventType; phase?: string; data: Record<string, unknown> } {
  const type = typeof event.type === 'string' ? event.type : '';
  const data = isRecord(event.data) ? event.data : {};
  const legacy = LEGACY_TYPE_MAP[type];
  if (legacy) {
    const phase = legacy === 'status' ? readString(data, ['phase']) ?? LEGACY_PHASE_MAP[type] : undefined;
    return { type: legacy, phase, data };
  }
  if (
    type === 'user_message' ||
    type === 'message_delta' ||
    type === 'message_completed' ||
    type === 'reasoning_delta' ||
    type === 'reasoning' ||
    type === 'tool_call' ||
    type === 'tool_result' ||
    type === 'status' ||
    type === 'error'
  ) {
    const sourceType = typeof event.source_type === 'string' ? event.source_type : '';
    const phase = type === 'status' ? readString(data, ['phase']) ?? LEGACY_PHASE_MAP[sourceType] : undefined;
    return { type, phase, data };
  }
  if (type === 'session.title_changed') return { type: 'session_title_changed', data };
  const sourceType = typeof event.source_type === 'string' ? event.source_type : '';
  const sourceMapped = LEGACY_TYPE_MAP[sourceType];
  if (sourceMapped && sourceMapped !== 'ignored') {
    const phase = sourceMapped === 'status' ? readString(data, ['phase']) ?? LEGACY_PHASE_MAP[sourceType] : undefined;
    return { type: sourceMapped, phase, data };
  }
  return { type: 'ignored', data };
}

function reasoningMessageId(data: Record<string, unknown>, eventId: string, allowEventFallback: boolean): string {
  const key =
    readString(data, ['reasoningId', 'reasoning_id', 'messageId', 'message_id']) ??
    (allowEventFallback ? readString(data, ['turnId', 'turn_id']) ?? eventId : undefined);
  return `reasoning:${key ?? 'live'}`;
}

export function applyChatEvent(messages: ChatMessage[], sessionId: string, event: SessionChatEvent): ChatEventApplication {
  const timestamp = event.timestamp ?? new Date().toISOString();
  const eventId = event.id ?? `${event.type ?? 'event'}:${timestamp}`;
  const { type, phase, data } = canonicalize(event);

  switch (type) {
    case 'user_message': {
      const messageId = readString(data, ['messageId', 'message_id']) ?? `user:${eventId}`;
      const content = readString(data, ['content', 'text']) ?? '';
      const next = upsertMessage(messages, messageId, (existing) => ({
        ...(existing ?? { id: messageId, role: 'user', content: '', kind: 'text' }),
        role: 'user',
        content,
        kind: 'text',
        status: 'complete',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next, running: true };
    }
    case 'message_delta': {
      const messageId =
        readString(data, ['messageId', 'message_id']) ?? `assistant:${readString(data, ['turnId', 'turn_id']) ?? 'live'}`;
      const delta = readString(data, ['deltaContent', 'delta', 'content', 'text']) ?? '';
      if (delta.length === 0) return { running: true };
      const next = upsertMessage(messages, messageId, (existing) => {
        if (existing && existing.status && existing.status !== 'streaming') return existing;
        return {
          ...(existing ?? { id: messageId, role: 'assistant', content: '', kind: 'text' }),
          role: 'assistant',
          content: `${existing?.content ?? ''}${delta}`,
          kind: 'text',
          status: 'streaming',
          sessionId,
          createdAt: existing?.createdAt ?? timestamp,
        };
      });
      return { messages: next, running: true };
    }
    case 'reasoning_delta': {
      const messageId = reasoningMessageId(data, eventId, true);
      const delta = readReasoningText(data) ?? '';
      if (delta.length === 0) return { running: true };
      const next = upsertMessage(messages, messageId, (existing) => {
        if (existing && existing.status && existing.status !== 'streaming') return existing;
        const content = `${existing?.content ?? ''}${delta}`;
        return {
          ...(existing ?? { id: messageId, role: 'assistant', content: '', kind: 'reasoning' }),
          role: 'assistant',
          kind: 'reasoning',
          content,
          reasoningText: content,
          isThought: true,
          isReasoning: true,
          status: 'streaming',
          sessionId,
          startedAt: existing?.startedAt ?? timestamp,
          createdAt: existing?.createdAt ?? timestamp,
        };
      });
      return { messages: next, running: true };
    }
    case 'reasoning': {
      const messageId = reasoningMessageId(data, eventId, true);
      const content = readReasoningText(data);
      const next = upsertMessage(messages, messageId, (existing) => {
        const resolved = content !== undefined ? content : existing?.content ?? '';
        const completedAt = existing?.completedAt ?? timestamp;
        const durationMs =
          existing?.durationMs ??
          readNumber(data, ['durationMs', 'duration_ms']) ??
          durationBetween(existing?.startedAt, completedAt);
        return {
          ...(existing ?? { id: messageId, role: 'assistant', content: '', kind: 'reasoning' }),
          role: 'assistant',
          kind: 'reasoning',
          content: resolved,
          reasoningText: resolved,
          isThought: true,
          isReasoning: true,
          status: 'complete',
          sessionId,
          startedAt: existing?.startedAt ?? timestamp,
          createdAt: existing?.createdAt ?? timestamp,
          completedAt,
          ...(durationMs !== undefined ? { durationMs } : {}),
        };
      });
      return { messages: next };
    }
    case 'message_completed': {
      const messageId = readString(data, ['messageId', 'message_id']) ?? `assistant:${eventId}`;
      const content = readString(data, ['content', 'text']);
      const status = readString(data, ['status']) ?? 'complete';
      const modelId = readString(data, ['modelId', 'model_id']);
      let next = upsertMessage(messages, messageId, (existing) => ({
        ...(existing ?? { id: messageId, role: 'assistant', content: content ?? '', kind: 'text' }),
        role: 'assistant',
        content: content ?? existing?.content ?? '',
        kind: existing?.kind === 'reasoning' || existing?.kind === 'thought' ? existing.kind : 'text',
        status,
        sessionId,
        ...(modelId ? { modelId } : {}),
        createdAt: existing?.createdAt ?? timestamp,
      }));
      const reasoningText = readString(data, ['reasoningText', 'reasoning_text']);
      if (reasoningText !== undefined && reasoningText.trim().length > 0) {
        const reasoningId = reasoningMessageId(data, messageId, false);
        next = upsertMessage(next, reasoningId, (existing) => {
          const resolved =
            existing?.status === 'complete' && existing.content.trim().length > 0 ? existing.content : reasoningText;
          const completedAt = existing?.completedAt ?? timestamp;
          const durationMs = existing?.durationMs ?? durationBetween(existing?.startedAt, completedAt);
          return {
            ...(existing ?? { id: reasoningId, role: 'assistant', content: resolved, kind: 'reasoning' }),
            role: 'assistant',
            kind: 'reasoning',
            content: resolved,
            reasoningText: resolved,
            isThought: true,
            isReasoning: true,
            status: 'complete',
            sessionId,
            ...(modelId ? { modelId } : {}),
            startedAt: existing?.startedAt ?? timestamp,
            createdAt: existing?.createdAt ?? timestamp,
            completedAt,
            ...(durationMs !== undefined ? { durationMs } : {}),
          };
        });
      }
      return { messages: next };
    }
    case 'tool_call': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id']) ?? eventId;
      const toolName = readString(data, ['toolName', 'tool_name', 'name']);
      const args = data.arguments !== undefined ? data.arguments : data.args;
      const id = `tool:${toolCallId}`;
      const next = upsertMessage(messages, id, (existing) => ({
        ...(existing ?? { id, role: 'tool', content: '{}', kind: 'tool_call' }),
        role: 'tool',
        kind: 'tool_call',
        content: parseArgumentsText(args ?? existing?.arguments),
        toolName: toolName ?? existing?.toolName,
        toolCallId,
        arguments: args ?? existing?.arguments,
        status: 'running',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next, running: true };
    }
    case 'tool_result': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id']) ?? eventId;
      const targetId = findToolMessageId(messages, toolCallId);
      const successValue = data.success;
      const errorText = readString(data, ['error']);
      const success = typeof successValue === 'boolean' ? successValue : errorText === undefined;
      const result = data.result !== undefined ? data.result : data.output;
      const next = targetId
        ? upsertMessage(messages, targetId, (existing) => ({
            ...(existing as ChatMessage),
            success,
            status: success ? 'complete' : 'failed',
            result: result ?? (errorText ? { content: errorText, error: errorText } : existing?.result),
          }))
        : messages;
      return { messages: next };
    }
    case 'status': {
      if (phase === 'turn_start' || phase === 'turn_end') {
        return { running: true };
      }
      if (phase === 'aborted' || phase === 'idle') {
        const interrupted = data.interrupted === true || phase === 'aborted';
        const settled = messages.map((message) => {
          if (message.status !== 'streaming') return message;
          return { ...message, status: interrupted ? 'interrupted' : 'complete' };
        });
        return { messages: settled, running: false };
      }
      return {};
    }
    case 'error': {
      const message = readString(data, ['message', 'error']) ?? 'Something went wrong';
      const id = `error:${eventId}`;
      const next = upsertMessage(messages, id, (existing) => ({
        ...(existing ?? { id, role: 'system', content: message, kind: 'error' }),
        role: 'system',
        kind: 'error',
        content: message,
        status: 'error',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next, running: false };
    }
    case 'session_title_changed': {
      const title = readString(data, ['title']);
      return title ? { sessionTitle: title } : {};
    }
    default:
      return {};
  }
}
