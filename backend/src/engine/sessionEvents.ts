import { randomUUID } from 'node:crypto';
import {
  SESSION_EVENT_SOURCE_TYPES,
  type ChatEventType,
  type SessionAbortEventData,
  type SessionErrorEventData,
  type SessionEventChannel,
  type SessionEventEnvelope,
  type SessionEventOptions,
  type SessionIdleEventData,
  type SessionModelChangeEventData,
  type SessionPlanEventData,
  type SessionReasoningDeltaEventData,
  type SessionReasoningEventData,
  type SessionTodosEventData,
  type SessionToolCallDeltaEventData,
  type SessionToolCompleteEventData,
  type SessionToolStartEventData,
  type SessionToolUpdateEventData,
  type SessionTurnEndEventData,
  type SessionUsageEventData,
} from '../../../shared/src/domain/sessions';

const EPHEMERAL_SOURCE_TYPES = new Set<string>([
  SESSION_EVENT_SOURCE_TYPES.messageDelta,
  SESSION_EVENT_SOURCE_TYPES.reasoningDelta,
  SESSION_EVENT_SOURCE_TYPES.toolCallDelta,
  SESSION_EVENT_SOURCE_TYPES.toolUpdate,
]);

export interface SessionEventInput {
  id?: string;
  sessionId: string;
  type: ChatEventType;
  sourceType: string;
  kind: SessionEventChannel;
  timestamp: string;
  data: Record<string, unknown>;
  ephemeral?: boolean;
  parentId?: string;
}

export function createSessionEventEnvelope(input: SessionEventInput): SessionEventEnvelope {
  const ephemeral = input.ephemeral ?? EPHEMERAL_SOURCE_TYPES.has(input.sourceType);
  const record: SessionEventOptions = {
    sessionId: input.sessionId,
    type: input.type,
    sourceType: input.sourceType,
    kind: input.kind,
    timestamp: input.timestamp,
    data: input.data,
  };
  return {
    type: 'session_event',
    session_id: input.sessionId,
    event: {
      id: input.id ?? randomUUID(),
      type: record.type,
      source_type: record.sourceType,
      timestamp: record.timestamp,
      kind: record.kind,
      ...(ephemeral ? { ephemeral: true } : {}),
      ...(input.parentId ? { parentId: input.parentId } : {}),
      data: record.data,
    },
  };
}

export interface TurnContext {
  sessionId: string;
  turnId: string;
  timestamp: string;
}

export function buildUserMessageEvent(
  ctx: TurnContext,
  data: { messageId: string; content: string; transformedContent?: string; attachments?: unknown[] },
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'user_message',
    sourceType: SESSION_EVENT_SOURCE_TYPES.userMessage,
    kind: 'message',
    timestamp: ctx.timestamp,
    data: {
      messageId: data.messageId,
      content: data.content,
      transformedContent: data.transformedContent ?? data.content,
      attachments: data.attachments ?? [],
      turnId: ctx.turnId,
    },
  });
}

export function buildTurnStartEvent(
  ctx: TurnContext,
  data: { modelId?: string; modelName?: string; runId?: string },
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'status',
    sourceType: SESSION_EVENT_SOURCE_TYPES.turnStart,
    kind: 'status',
    timestamp: ctx.timestamp,
    data: {
      phase: 'turn_start',
      turnId: ctx.turnId,
      ...(data.runId ? { runId: data.runId } : {}),
      ...(data.modelId ? { modelId: data.modelId } : {}),
      ...(data.modelName ? { modelName: data.modelName } : {}),
    },
  });
}

export function buildMessageDeltaEvent(
  ctx: TurnContext,
  data: { messageId: string; deltaContent: string },
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'message_delta',
    sourceType: SESSION_EVENT_SOURCE_TYPES.messageDelta,
    kind: 'delta',
    timestamp: ctx.timestamp,
    ephemeral: true,
    data: {
      messageId: data.messageId,
      deltaContent: data.deltaContent,
      turnId: ctx.turnId,
    },
  });
}

export function buildMessageCompletedEvent(
  ctx: TurnContext,
  data: {
    messageId: string;
    content: string;
    status?: string;
    modelId?: string;
    reasoningText?: string;
    reasoningId?: string;
    durationMs?: number;
  },
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'message_completed',
    sourceType: SESSION_EVENT_SOURCE_TYPES.message,
    kind: 'message',
    timestamp: ctx.timestamp,
    data: {
      messageId: data.messageId,
      content: data.content,
      status: data.status ?? 'complete',
      ...(data.modelId ? { modelId: data.modelId } : {}),
      ...(data.reasoningText ? { reasoningText: data.reasoningText } : {}),
      ...(data.reasoningId ? { reasoningId: data.reasoningId } : {}),
      ...(typeof data.durationMs === 'number' ? { durationMs: data.durationMs } : {}),
      turnId: ctx.turnId,
    },
  });
}

export function buildReasoningDeltaEvent(
  ctx: TurnContext,
  data: SessionReasoningDeltaEventData,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'reasoning_delta',
    sourceType: SESSION_EVENT_SOURCE_TYPES.reasoningDelta,
    kind: 'delta',
    timestamp: ctx.timestamp,
    ephemeral: true,
    data: {
      reasoningId: data.reasoningId,
      deltaContent: data.deltaContent,
      turnId: ctx.turnId,
      ...(data.messageId ? { messageId: data.messageId } : {}),
    },
  });
}

export function buildReasoningEvent(
  ctx: TurnContext,
  data: SessionReasoningEventData,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'reasoning',
    sourceType: SESSION_EVENT_SOURCE_TYPES.reasoning,
    kind: 'message',
    timestamp: ctx.timestamp,
    data: {
      reasoningId: data.reasoningId,
      content: data.content,
      reasoningText: data.reasoningText ?? data.content,
      turnId: ctx.turnId,
      ...(data.messageId ? { messageId: data.messageId } : {}),
      ...(typeof data.durationMs === 'number' ? { durationMs: data.durationMs } : {}),
    },
  });
}

export function buildToolStartEvent(
  ctx: TurnContext,
  data: Omit<SessionToolStartEventData, 'turnId' | 'status'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'tool_call',
    sourceType: SESSION_EVENT_SOURCE_TYPES.toolStart,
    kind: 'message',
    timestamp: ctx.timestamp,
    data: {
      toolCallId: data.toolCallId,
      toolName: data.toolName,
      arguments: data.arguments,
      turnId: ctx.turnId,
      status: 'running',
      startedAt: data.startedAt,
    },
  });
}

export function buildToolCallDeltaEvent(
  ctx: TurnContext,
  data: Omit<SessionToolCallDeltaEventData, 'turnId'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'tool_call_delta',
    sourceType: SESSION_EVENT_SOURCE_TYPES.toolCallDelta,
    kind: 'delta',
    timestamp: ctx.timestamp,
    ephemeral: true,
    data: {
      toolCallId: data.toolCallId,
      ...(data.toolName ? { toolName: data.toolName } : {}),
      turnId: ctx.turnId,
      argumentsDelta: data.argumentsDelta,
      ...(data.contentField ? { contentField: data.contentField } : {}),
      ...(data.contentDelta ? { contentDelta: data.contentDelta } : {}),
      ...(typeof data.index === 'number' ? { index: data.index } : {}),
    },
  });
}

export function buildToolUpdateEvent(
  ctx: TurnContext,
  data: Omit<SessionToolUpdateEventData, 'turnId'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'tool_update',
    sourceType: SESSION_EVENT_SOURCE_TYPES.toolUpdate,
    kind: 'delta',
    timestamp: ctx.timestamp,
    ephemeral: true,
    data: {
      toolCallId: data.toolCallId,
      ...(data.toolName ? { toolName: data.toolName } : {}),
      turnId: ctx.turnId,
      status: data.status,
      ...(data.message !== undefined ? { message: data.message } : {}),
      ...(data.structured !== undefined ? { structured: data.structured } : {}),
      updatedAt: data.updatedAt,
    },
  });
}

export function buildToolCompleteEvent(
  ctx: TurnContext,
  data: Omit<SessionToolCompleteEventData, 'turnId'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'tool_result',
    sourceType: SESSION_EVENT_SOURCE_TYPES.toolComplete,
    kind: 'message',
    timestamp: ctx.timestamp,
    data: {
      toolCallId: data.toolCallId,
      toolName: data.toolName,
      turnId: ctx.turnId,
      success: data.success,
      status: data.status,
      result: data.result,
      ...(data.startedAt ? { startedAt: data.startedAt } : {}),
      ...(data.completedAt ? { completedAt: data.completedAt } : {}),
      ...(typeof data.durationMs === 'number' ? { durationMs: data.durationMs } : {}),
      ...(typeof data.exitCode === 'number' ? { exitCode: data.exitCode } : {}),
      ...(data.error ? { error: data.error } : {}),
    },
  });
}

export function buildPlanUpdatedEvent(
  sessionId: string,
  timestamp: string,
  data: Omit<SessionPlanEventData, 'updatedAt'> & { updatedAt?: string },
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId,
    type: 'plan_update',
    sourceType: SESSION_EVENT_SOURCE_TYPES.planChanged,
    kind: 'message',
    timestamp,
    data: {
      plan: data.plan,
      ...(data.turnId ? { turnId: data.turnId } : {}),
      updatedAt: data.updatedAt ?? timestamp,
    },
  });
}

export function buildTodosChangedEvent(
  sessionId: string,
  timestamp: string,
  data: Omit<SessionTodosEventData, 'updatedAt'> & { updatedAt?: string },
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId,
    type: 'todos_update',
    sourceType: SESSION_EVENT_SOURCE_TYPES.todosChanged,
    kind: 'message',
    timestamp,
    data: {
      todos: data.todos,
      ...(data.turnId ? { turnId: data.turnId } : {}),
      updatedAt: data.updatedAt ?? timestamp,
    },
  });
}

export function buildModelChangeEvent(
  ctx: TurnContext,
  data: Omit<SessionModelChangeEventData, 'turnId'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'model_change',
    sourceType: SESSION_EVENT_SOURCE_TYPES.modelChange,
    kind: 'message',
    timestamp: ctx.timestamp,
    data: {
      ...(data.previousModel ? { previousModel: data.previousModel } : {}),
      newModel: data.newModel,
      ...(data.modelId ? { modelId: data.modelId } : {}),
      turnId: ctx.turnId,
      ...(data.selectionReason ? { selectionReason: data.selectionReason } : {}),
    },
  });
}

export function buildUsageEvent(
  ctx: TurnContext,
  data: Omit<SessionUsageEventData, 'turnId' | 'usageScope'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'usage',
    sourceType: SESSION_EVENT_SOURCE_TYPES.usage,
    kind: 'status',
    timestamp: ctx.timestamp,
    data: {
      ...(data.model ? { model: data.model } : {}),
      ...(data.messageId ? { messageId: data.messageId } : {}),
      turnId: ctx.turnId,
      usageScope: 'turn',
      ...(typeof data.inputTokens === 'number' ? { inputTokens: data.inputTokens } : {}),
      ...(typeof data.outputTokens === 'number' ? { outputTokens: data.outputTokens } : {}),
      ...(typeof data.cachedTokens === 'number' ? { cachedTokens: data.cachedTokens } : {}),
      ...(typeof data.cacheReadTokens === 'number' ? { cacheReadTokens: data.cacheReadTokens } : {}),
      ...(typeof data.cacheWriteTokens === 'number' ? { cacheWriteTokens: data.cacheWriteTokens } : {}),
      ...(typeof data.reasoningTokens === 'number' ? { reasoningTokens: data.reasoningTokens } : {}),
    },
  });
}

export function buildTurnEndEvent(
  ctx: TurnContext,
  data: Omit<SessionTurnEndEventData, 'phase' | 'turnId'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'status',
    sourceType: SESSION_EVENT_SOURCE_TYPES.turnEnd,
    kind: 'status',
    timestamp: ctx.timestamp,
    data: {
      phase: 'turn_end',
      turnId: ctx.turnId,
      turnState: data.turnState,
      ...(typeof data.durationMs === 'number' ? { durationMs: data.durationMs } : {}),
    },
  });
}

export function buildSessionAbortEvent(
  ctx: TurnContext,
  data: Omit<SessionAbortEventData, 'phase' | 'turnId' | 'turnState'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'status',
    sourceType: SESSION_EVENT_SOURCE_TYPES.abort,
    kind: 'status',
    timestamp: ctx.timestamp,
    data: {
      phase: 'aborted',
      reason: data.reason,
      turnId: ctx.turnId,
      turnState: 'cancelled',
      ...(typeof data.durationMs === 'number' ? { durationMs: data.durationMs } : {}),
    },
  });
}

export function buildSessionErrorEvent(
  ctx: TurnContext,
  data: Omit<SessionErrorEventData, 'turnId'>,
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'error',
    sourceType: SESSION_EVENT_SOURCE_TYPES.error,
    kind: 'status',
    timestamp: ctx.timestamp,
    data: {
      errorType: data.errorType,
      code: data.code,
      message: data.message,
      retryable: data.retryable,
      turnId: ctx.turnId,
    },
  });
}

export function buildSessionIdleEvent(
  ctx: TurnContext,
  data: Omit<SessionIdleEventData, 'phase' | 'turnId'> = {},
): SessionEventEnvelope {
  return createSessionEventEnvelope({
    sessionId: ctx.sessionId,
    type: 'status',
    sourceType: SESSION_EVENT_SOURCE_TYPES.idle,
    kind: 'status',
    timestamp: ctx.timestamp,
    data: {
      phase: 'idle',
      turnId: ctx.turnId,
      ...(data.interrupted === true ? { interrupted: true } : {}),
      ...(data.failed === true ? { failed: true } : {}),
    },
  });
}
