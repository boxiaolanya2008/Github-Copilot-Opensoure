import { wsInvoke } from '@/protocol/client';
import { WsTimeoutError, WsTransportUnavailableError, type InvokeOptions } from '@shared/protocol';
import { formatModelName } from './format';
import type {
  ConversationAttachment,
  ConversationMessage,
  ConversationMessageKind,
  ConversationPlanItem,
  ConversationResource,
  ConversationRole,
  ConversationSessionEvent,
  ConversationSessionSummary,
  ConversationTokenUsage,
  ConversationToolPhase,
} from './types';

const MESSAGE_COMMANDS = ['list_session_messages', 'get_session_messages', 'get_session_history', 'list_messages'] as const;

const CANONICAL_EVENT_TYPES: Record<string, string> = {
  user_message: 'user.message',
  message_delta: 'assistant.message_delta',
  message_completed: 'assistant.message',
  reasoning_delta: 'assistant.reasoning_delta',
  reasoning: 'assistant.reasoning',
  tool_call: 'tool.execution_start',
  tool_delta: 'tool.arguments_delta',
  tool_update: 'tool.execution_update',
  tool_result: 'tool.execution_complete',
  plan_update: 'plan.updated',
  todos_update: 'todo.updated',
  model_change: 'session.model_change',
  usage: 'assistant.usage',
  error: 'session.error',
};

const STATUS_PHASE_EVENT_TYPES: Record<string, string> = {
  turn_start: 'assistant.turn_start',
  turn_end: 'assistant.turn_end',
  aborted: 'session.abort',
  idle: 'session.idle',
};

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

function readNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return undefined;
}

function readBoolean(record: Record<string, unknown>, keys: string[]): boolean | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') return value;
  }
  return undefined;
}

function normalizeAttachments(value: unknown): ConversationAttachment[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const result: ConversationAttachment[] = [];
  value.forEach((entry) => {
    if (typeof entry === 'string' && entry.length > 0) {
      result.push({ name: entry });
      return;
    }
    if (!isRecord(entry)) return;
    const attachment: ConversationAttachment = {};
    const id = readString(entry, ['id', 'attachmentId', 'attachment_id']);
    if (id) attachment.id = id;
    const name = readString(entry, ['name', 'filename', 'fileName', 'file_name', 'title']);
    if (name) attachment.name = name;
    const filename = readString(entry, ['filename', 'fileName', 'file_name']);
    if (filename) attachment.filename = filename;
    const path = readString(entry, ['path', 'filePath', 'file_path', 'uri', 'url']);
    if (path) attachment.path = path;
    const mimeType = readString(entry, ['mimeType', 'mime_type', 'contentType', 'content_type']);
    if (mimeType) attachment.mimeType = mimeType;
    const size = readNumber(entry, ['size', 'sizeBytes', 'size_bytes']);
    if (size !== undefined) attachment.size = size;
    const url = readString(entry, ['url', 'uri']);
    if (url) attachment.url = url;
    const kind = readString(entry, ['kind', 'type']);
    if (kind) attachment.kind = kind;
    result.push(attachment);
  });
  return result.length > 0 ? result : undefined;
}

function normalizeResources(value: unknown): ConversationResource[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const result: ConversationResource[] = [];
  value.forEach((entry) => {
    if (typeof entry === 'string' && entry.length > 0) {
      result.push({ resource: entry });
      return;
    }
    if (!isRecord(entry)) return;
    const resource: ConversationResource = {};
    const type = readString(entry, ['type', 'kind']);
    if (type) resource.type = type;
    const target = readString(entry, ['resource', 'uri', 'url', 'path', 'resourceId', 'resource_id']);
    if (target) resource.resource = target;
    const uri = readString(entry, ['uri', 'url']);
    if (uri) resource.uri = uri;
    const title = readString(entry, ['title', 'name']);
    if (title) resource.title = title;
    if (entry.result !== undefined) resource.result = entry.result;
    result.push(resource);
  });
  return result.length > 0 ? result : undefined;
}

function normalizePlanItems(value: unknown): ConversationPlanItem[] | undefined {
  let list: unknown = value;
  if (isRecord(value)) {
    list = readValue(value, ['items', 'todos', 'steps', 'plan', 'entries']);
  }
  if (!Array.isArray(list) || list.length === 0) return undefined;
  const items: ConversationPlanItem[] = [];
  list.forEach((entry) => {
    if (typeof entry === 'string' && entry.trim().length > 0) {
      items.push({ content: entry.trim(), status: 'pending' });
      return;
    }
    if (!isRecord(entry)) return;
    const item: ConversationPlanItem = {};
    const id = readString(entry, ['id', 'itemId', 'item_id']);
    if (id) item.id = id;
    const content = readString(entry, ['content', 'text', 'title', 'description', 'step']);
    if (content) item.content = content;
    const title = readString(entry, ['title']);
    if (title) item.title = title;
    const status = readString(entry, ['status', 'state']);
    if (status) item.status = status;
    const activeForm = readString(entry, ['activeForm', 'active_form']);
    if (activeForm) item.activeForm = activeForm;
    const priority = readString(entry, ['priority']);
    if (priority) item.priority = priority;
    items.push(item);
  });
  return items.length > 0 ? items : undefined;
}

function normalizeUsage(value: unknown): ConversationTokenUsage | undefined {
  if (!isRecord(value)) return undefined;
  const source = isRecord(value.usage) ? value.usage : value;
  const usage: ConversationTokenUsage = {};
  const inputTokens = readNumber(source, ['inputTokens', 'input_tokens', 'promptTokens', 'prompt_tokens', 'input']);
  if (inputTokens !== undefined) usage.inputTokens = inputTokens;
  const outputTokens = readNumber(source, ['outputTokens', 'output_tokens', 'completionTokens', 'completion_tokens', 'output']);
  if (outputTokens !== undefined) usage.outputTokens = outputTokens;
  const totalTokens = readNumber(source, ['totalTokens', 'total_tokens', 'total']);
  if (totalTokens !== undefined) usage.totalTokens = totalTokens;
  const cachedInputTokens = readNumber(source, ['cachedInputTokens', 'cached_input_tokens', 'cacheReadInputTokens', 'cache_read_input_tokens']);
  if (cachedInputTokens !== undefined) usage.cachedInputTokens = cachedInputTokens;
  const cacheReadTokens = readNumber(source, ['cacheReadTokens', 'cache_read_tokens', 'cache_read_input_tokens']);
  if (cacheReadTokens !== undefined) usage.cacheReadTokens = cacheReadTokens;
  const cacheWriteTokens = readNumber(source, ['cacheWriteTokens', 'cache_write_tokens', 'cache_creation_input_tokens']);
  if (cacheWriteTokens !== undefined) usage.cacheWriteTokens = cacheWriteTokens;
  const reasoningTokens = readNumber(source, ['reasoningTokens', 'reasoning_tokens']);
  if (reasoningTokens !== undefined) usage.reasoningTokens = reasoningTokens;
  return Object.keys(usage).length > 0 ? usage : undefined;
}

function mergeUsage(previous: ConversationTokenUsage | undefined, next: ConversationTokenUsage): ConversationTokenUsage {
  return { ...(previous ?? {}), ...next };
}

function normalizeRole(value: unknown, kind: string | undefined): ConversationRole {
  const role = typeof value === 'string' ? value.toLowerCase() : '';
  if (role === 'user' || role === 'assistant' || role === 'tool' || role === 'system') return role;
  if (kind === 'tool_call' || kind === 'tool_result') return 'tool';
  if (kind === 'model_change') return 'system';
  if (kind === 'thought' || kind === 'reasoning' || kind === 'thinking' || kind === 'plan') return 'assistant';
  if (kind === 'error' || kind === 'warning') return 'system';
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

function nestedResultExitCode(result: unknown): number | undefined {
  if (isRecord(result)) return readNumber(result, ['exitCode', 'exit_code']);
  return undefined;
}

function nestedResultError(result: unknown): string | undefined {
  if (isRecord(result)) return readString(result, ['error', 'errorMessage', 'error_message']);
  return undefined;
}

export function normalizeConversationMessage(
  raw: unknown,
  index: number,
  sessionId?: string,
): ConversationMessage | null {
  if (!isRecord(raw)) return null;
  if (looksLikeEvent(raw)) return null;
  const rawKind = readString(raw, ['kind', 'messageKind', 'type', 'message_type']);
  let kind: ConversationMessageKind | undefined = rawKind;
  if (!kind && (raw.reasoning === true || raw.isReasoning === true || raw.is_reasoning === true)) kind = 'reasoning';
  const role = normalizeRole(readValue(raw, ['role', 'author', 'sender']), kind);
  const content = normalizeContent(readValue(raw, ['content', 'text', 'message']));
  const id =
    readString(raw, ['id', 'messageId', 'message_id', 'toolCallId', 'tool_call_id']) ??
    `${sessionId ?? 'message'}:${index}`;
  let finalKind: ConversationMessageKind = kind ?? (role === 'tool' ? 'tool_call' : 'text');
  if (
    role === 'system' &&
    (finalKind === 'text' || finalKind === 'system') &&
    /^(model changed|model will change|changing model|queued: model|limit reached\. model changed|content policy refusal\. model changed|auto switched)/i.test(
      content.trim(),
    )
  ) {
    finalKind = 'model_change';
  }
  const message: ConversationMessage = {
    id,
    role,
    content,
    kind: finalKind,
    createdAt: readString(raw, ['createdAt', 'created_at', 'timestamp']),
    status: readString(raw, ['status', 'state']),
    toolName: readString(raw, ['toolName', 'tool_name', 'name']),
    toolCallId: readString(raw, ['toolCallId', 'tool_call_id']),
    modelId: readString(raw, ['modelId', 'model_id']),
    sessionId: readString(raw, ['sessionId', 'session_id']) ?? sessionId,
  };
  const argumentsValue = readValue(raw, ['arguments', 'args']);
  if (argumentsValue !== undefined) message.arguments = argumentsValue;
  const partialArguments = readString(raw, ['partialArguments', 'partial_arguments']);
  if (partialArguments !== undefined) message.partialArguments = partialArguments;
  const streamingValue = readBoolean(raw, ['streaming']);
  if (streamingValue !== undefined) message.streaming = streamingValue;
  const outputDelta = readString(raw, ['outputDelta', 'output_delta']);
  if (outputDelta !== undefined) message.outputDelta = outputDelta;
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

  const attachments = normalizeAttachments(readValue(raw, ['attachments', 'files']));
  if (attachments) message.attachments = attachments;
  const resources = normalizeResources(readValue(raw, ['resources']));
  if (resources) message.resources = resources;
  const isThought = readBoolean(raw, ['isThought', 'is_thought', 'isReasoning', 'is_reasoning']);
  if (isThought !== undefined) {
    message.isThought = isThought;
    if (isThought) message.isReasoning = true;
  }
  if (finalKind === 'thought' || finalKind === 'reasoning' || finalKind === 'thinking') {
    message.isThought = true;
    message.isReasoning = true;
  }
  const reasoningText = readString(raw, ['reasoningText', 'reasoning_text', 'reasoning']);
  if (reasoningText !== undefined) message.reasoningText = reasoningText;
  const reasoningEffort = readString(raw, ['reasoningEffort', 'reasoning_effort']);
  if (reasoningEffort !== undefined) message.reasoningEffort = reasoningEffort;
  const usage = normalizeUsage(readValue(raw, ['usage', 'tokenUsage', 'token_usage']));
  if (usage) message.usage = usage;
  const phase = readString(raw, ['phase', 'toolPhase', 'tool_phase']);
  if (phase) message.phase = phase;
  const toolPhase = readString(raw, ['toolPhase', 'tool_phase', 'phase']);
  if (toolPhase) message.toolPhase = toolPhase as ConversationToolPhase;
  const progress = readString(raw, ['progress', 'progressMessage', 'progress_message']);
  if (progress) message.progress = progress;
  const exitCode = readNumber(raw, ['exitCode', 'exit_code']) ?? nestedResultExitCode(message.result);
  if (exitCode !== undefined) message.exitCode = exitCode;
  const output = readString(raw, ['output', 'stdout']);
  if (output !== undefined) message.output = output;
  const errorText = readString(raw, ['error', 'errorMessage', 'error_message']) ?? nestedResultError(message.result);
  if (errorText !== undefined) message.error = errorText;
  const isError = readBoolean(raw, ['isError', 'is_error']);
  if (isError !== undefined) message.isError = isError;
  else if (finalKind === 'error' || message.status === 'error' || message.status === 'failed' || message.success === false) {
    message.isError = true;
  }
  const planItems = normalizePlanItems(readValue(raw, ['planItems', 'plan_items', 'todos']));
  if (planItems) message.planItems = planItems;
  const parentToolCallId = readString(raw, ['parentToolCallId', 'parent_tool_call_id']);
  if (parentToolCallId) message.parentToolCallId = parentToolCallId;
  const turnId = readString(raw, ['turnId', 'turn_id']);
  if (turnId) message.turnId = turnId;
  const requestId = readString(raw, ['requestId', 'request_id']);
  if (requestId) message.requestId = requestId;
  const ephemeral = readBoolean(raw, ['ephemeral']);
  if (ephemeral !== undefined) message.ephemeral = ephemeral;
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
      source_type: typeof raw.source_type === 'string' ? raw.source_type : undefined,
      timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : undefined,
      kind: typeof raw.kind === 'string' ? raw.kind : undefined,
      ephemeral: typeof raw.ephemeral === 'boolean' ? raw.ephemeral : undefined,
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
  const usedIds = new Map<string, number>();
  list.forEach((entry, index) => {
    const normalized = normalizeConversationMessage(entry, index, sessionId);
    if (!normalized) return;
    const seen = usedIds.get(normalized.id) ?? 0;
    usedIds.set(normalized.id, seen + 1);
    if (seen > 0 && normalized.role === 'assistant' && (!normalized.kind || normalized.kind === 'text')) {
      normalized.id = `${normalized.id}${TEXT_SEGMENT_SEPARATOR}${seen + 1}`;
    }
    messages.push(normalized);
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
  const modelName = readString(candidate, ['modelName', 'model_name']);
  if (modelName) summary.modelName = modelName;
  const agentName = readString(candidate, ['agentName', 'agent_name']);
  if (agentName) summary.agentName = agentName;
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
      if (textSegmentBaseId(a.message.id) === textSegmentBaseId(b.message.id)) {
        const ordinalDiff = textSegmentOrdinal(a.message.id) - textSegmentOrdinal(b.message.id);
        if (ordinalDiff !== 0) return ordinalDiff;
      }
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
  const {
    data,
    id: _id,
    type: _type,
    source_type: _sourceType,
    timestamp: _timestamp,
    kind: _kind,
    ephemeral: _ephemeral,
    ...rest
  } = event as ConversationSessionEvent & Record<string, unknown>;
  return { ...rest, ...(isRecord(data) ? data : {}) };
}

function resolveEventType(event: ConversationSessionEvent, data: Record<string, unknown>): string {
  if (event.type === 'status') {
    const phase = readString(data, ['phase', 'status', 'state']);
    if (phase && STATUS_PHASE_EVENT_TYPES[phase]) return STATUS_PHASE_EVENT_TYPES[phase];
    return 'status';
  }
  const direct = CANONICAL_EVENT_TYPES[event.type];
  if (direct) return direct;
  if (event.source_type) {
    const source = event.source_type;
    const mapped = CANONICAL_EVENT_TYPES[source] ?? source;
    if (mapped !== event.type) return mapped;
  }
  return event.type;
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

function extractOutputText(result: unknown, depth = 0): string | undefined {
  if (typeof result === 'string') return result;
  if (isRecord(result) && depth < 2) {
    for (const key of ['output', 'content', 'text', 'stdout']) {
      const value = result[key];
      if (typeof value === 'string' && value.length > 0) return value;
    }
    if (result.result !== undefined) return extractOutputText(result.result, depth + 1);
  }
  return undefined;
}

function durationBetween(startedAt: string | undefined, completedAt: string): number | undefined {
  if (!startedAt) return undefined;
  const start = Date.parse(startedAt);
  const end = Date.parse(completedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return undefined;
  return end - start;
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

const TEXT_SEGMENT_SEPARATOR = '::seg:';

function textSegmentBaseId(id: string): string {
  const index = id.indexOf(TEXT_SEGMENT_SEPARATOR);
  return index === -1 ? id : id.slice(0, index);
}

function textSegmentOrdinal(id: string): number {
  const index = id.indexOf(TEXT_SEGMENT_SEPARATOR);
  if (index === -1) return 1;
  const value = Number(id.slice(index + TEXT_SEGMENT_SEPARATOR.length));
  return Number.isInteger(value) && value > 1 ? value : 1;
}

function isAssistantTextSegment(message: ConversationMessage, messageId: string): boolean {
  return (
    message.role === 'assistant' &&
    (!message.kind || message.kind === 'text') &&
    textSegmentBaseId(message.id) === messageId
  );
}

function segmentIndices(messages: ConversationMessage[], messageId: string): number[] {
  const indices: number[] = [];
  messages.forEach((message, index) => {
    if (isAssistantTextSegment(message, messageId)) indices.push(index);
  });
  return indices;
}

function hasToolAfter(messages: ConversationMessage[], index: number): boolean {
  for (let cursor = index + 1; cursor < messages.length; cursor += 1) {
    const message = messages[cursor];
    if (message.role === 'tool' || message.kind === 'tool_call' || message.kind === 'tool_result') return true;
  }
  return false;
}

function nextTextSegmentId(messages: ConversationMessage[], messageId: string): string {
  let highest = 1;
  messages.forEach((message) => {
    if (isAssistantTextSegment(message, messageId)) {
      highest = Math.max(highest, textSegmentOrdinal(message.id));
    }
  });
  return `${messageId}${TEXT_SEGMENT_SEPARATOR}${highest + 1}`;
}

function resolveTextSegmentId(messages: ConversationMessage[], messageId: string): string {
  const indices = segmentIndices(messages, messageId);
  if (indices.length === 0) return messageId;
  const lastIndex = indices[indices.length - 1];
  if (!hasToolAfter(messages, lastIndex)) return messages[lastIndex].id;
  return nextTextSegmentId(messages, messageId);
}

interface AssistantTextCompletion {
  content?: string;
  status: string;
  modelId?: string;
  sessionId: string;
  timestamp: string;
}

function completeAssistantText(
  messages: ConversationMessage[],
  messageId: string,
  completion: AssistantTextCompletion,
): ConversationMessage[] {
  const indices = segmentIndices(messages, messageId);
  const { content, status, modelId, sessionId, timestamp } = completion;
  if (indices.length === 0) {
    if (content === undefined) return messages;
    const completedAt = timestamp;
    return [
      ...messages,
      {
        id: messageId,
        role: 'assistant',
        content,
        kind: 'text',
        status,
        sessionId,
        ...(modelId ? { modelId } : {}),
        startedAt: timestamp,
        completedAt,
        createdAt: timestamp,
      },
    ];
  }
  const lastIndex = indices[indices.length - 1];
  const last = messages[lastIndex];
  const completedAt = last.completedAt ?? timestamp;
  const durationMs = last.durationMs ?? durationBetween(last.startedAt, completedAt);
  const basePatch: Partial<ConversationMessage> = {
    status,
    ...(modelId ? { modelId } : {}),
    completedAt,
    ...(durationMs !== undefined ? { durationMs } : {}),
  };
  if (content === undefined) {
    const next = messages.slice();
    next[lastIndex] = { ...last, ...basePatch };
    return next;
  }
  let tail = content;
  let cumulative = true;
  for (let cursor = 0; cursor < indices.length - 1; cursor += 1) {
    const segment = messages[indices[cursor]];
    if (segment.content.length > 0 && tail.startsWith(segment.content)) {
      tail = tail.slice(segment.content.length);
    } else {
      cumulative = false;
      tail = content;
      break;
    }
  }
  if (hasToolAfter(messages, lastIndex)) {
    const extra =
      cumulative && last.content.length > 0 && tail.startsWith(last.content)
        ? tail.slice(last.content.length)
        : tail;
    const next = messages.slice();
    next[lastIndex] = { ...last, ...basePatch };
    if (extra.length === 0) return next;
    return [
      ...next,
      {
        id: nextTextSegmentId(messages, messageId),
        role: 'assistant',
        content: extra,
        kind: 'text',
        status,
        sessionId,
        ...(modelId ? { modelId } : {}),
        startedAt: timestamp,
        completedAt,
        createdAt: timestamp,
        ...(durationMs !== undefined ? { durationMs } : {}),
      },
    ];
  }
  const next = messages.slice();
  next[lastIndex] = { ...last, ...basePatch, content: tail };
  return next;
}

function updateToolMessage(
  messages: ConversationMessage[],
  toolCallId: string,
  update: (message: ConversationMessage) => ConversationMessage,
  fallback?: ConversationMessage,
): ConversationMessage[] {
  const liveId = `tool:${toolCallId}`;
  const index = messages.findIndex(
    (message) => message.id === liveId || message.toolCallId === toolCallId || (message.id === toolCallId && message.role === 'tool'),
  );
  if (index === -1) return fallback ? [...messages, update(fallback)] : messages;
  const next = messages.slice();
  next[index] = update(messages[index]);
  return next;
}

const ARGUMENT_DELTA_KEYS = [
  'argumentsDelta',
  'arguments_delta',
  'deltaArguments',
  'delta_arguments',
  'partialJson',
  'partial_json',
  'partialArguments',
  'partial_arguments',
  'argumentsPartial',
  'arguments_partial',
  'inputJson',
  'input_json',
  'deltaContent',
];

interface ArgumentFragment {
  text: string;
  replace: boolean;
}

function isSettledToolStatus(status: string | undefined): boolean {
  return status === 'complete' || status === 'failed' || status === 'cancelled';
}

function stringifyArguments(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function readArgumentFragment(data: Record<string, unknown>, allowContentDelta: boolean): ArgumentFragment | undefined {
  for (const key of ARGUMENT_DELTA_KEYS) {
    const value = data[key];
    if (typeof value === 'string') return { text: value, replace: false };
  }
  if (allowContentDelta) {
    for (const key of ['delta', 'content', 'deltaText']) {
      const value = data[key];
      if (typeof value === 'string') return { text: value, replace: false };
    }
  }
  for (const key of ['arguments', 'args', 'input']) {
    const value = data[key];
    if (typeof value === 'string') return { text: value, replace: false };
    if (value !== undefined && value !== null) return { text: stringifyArguments(value), replace: true };
  }
  return undefined;
}

function readToolFragments(data: Record<string, unknown>): Array<Record<string, unknown>> {
  const fragments: Array<Record<string, unknown>> = [];
  for (const key of [
    'toolCalls',
    'tool_calls',
    'toolUse',
    'tool_use',
    'toolCallDelta',
    'tool_call_delta',
    'toolArguments',
    'tool_arguments',
  ]) {
    const value = data[key];
    if (Array.isArray(value)) {
      value.forEach((entry) => {
        if (isRecord(entry)) fragments.push(entry);
      });
    } else if (isRecord(value)) {
      fragments.push(value);
    }
  }
  if (Array.isArray(data.content)) {
    data.content.forEach((entry) => {
      if (isRecord(entry) && (entry.type === 'tool_use' || entry.type === 'tool_call')) fragments.push(entry);
    });
  }
  return fragments;
}

function applyToolArgumentFragment(
  messages: ConversationMessage[],
  sessionId: string,
  toolCallId: string,
  toolName: string | undefined,
  fragment: ArgumentFragment,
  timestamp: string,
): ConversationMessage[] {
  const fallback: ConversationMessage = {
    id: `tool:${toolCallId}`,
    role: 'tool',
    content: '',
    kind: 'tool_call',
    toolCallId,
    ...(toolName ? { toolName } : {}),
    sessionId,
    createdAt: timestamp,
    status: 'running',
    toolPhase: 'running',
  };
  return updateToolMessage(
    messages,
    toolCallId,
    (existing) => {
      if (isSettledToolStatus(existing.status)) return existing;
      const base = fragment.replace ? fragment.text : `${existing.partialArguments ?? ''}${fragment.text}`;
      return {
        ...existing,
        role: 'tool',
        kind: existing.kind ?? 'tool_call',
        content: base,
        arguments: base,
        partialArguments: base,
        streaming: true,
        ...(toolName && !existing.toolName ? { toolName } : {}),
        toolCallId,
        status: 'running',
        toolPhase: 'running',
        sessionId,
        startedAt: existing.startedAt ?? timestamp,
        createdAt: existing.createdAt ?? timestamp,
      };
    },
    fallback,
  );
}

function applyToolFragments(
  messages: ConversationMessage[],
  sessionId: string,
  fragments: Array<Record<string, unknown>>,
  defaults: { turnId: string; timestamp: string },
): ConversationMessage[] {
  let next = messages;
  fragments.forEach((fragmentRecord, position) => {
    const toolCallId =
      readString(fragmentRecord, ['toolCallId', 'tool_call_id', 'callId', 'call_id', 'id']) ??
      `call:${defaults.turnId}:${readNumber(fragmentRecord, ['index']) ?? position}`;
    const toolName = readString(fragmentRecord, ['toolName', 'tool_name', 'name']);
    const fragment = readArgumentFragment(fragmentRecord, true);
    if (!fragment) return;
    next = applyToolArgumentFragment(next, sessionId, toolCallId, toolName, fragment, defaults.timestamp);
  });
  return next;
}

function resolveCompletedArguments(
  existing: ConversationMessage | undefined,
  data: Record<string, unknown>,
): { arguments?: unknown; content: string } {
  const finalArgs = readValue(data, ['arguments', 'args', 'input']);
  if (finalArgs !== undefined) {
    return { arguments: finalArgs, content: typeof finalArgs === 'string' ? finalArgs : JSON.stringify(finalArgs) };
  }
  const partial = existing?.partialArguments;
  if (partial !== undefined) {
    try {
      return { arguments: JSON.parse(partial), content: partial };
    } catch {
      return { arguments: partial, content: partial };
    }
  }
  return { content: existing?.content ?? '' };
}

function planItemsFromArguments(args: unknown): ConversationPlanItem[] | undefined {
  if (isRecord(args)) return normalizePlanItems(readValue(args, ['todos', 'items', 'plan', 'steps']));
  if (typeof args === 'string') {
    const trimmed = args.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return undefined;
    try {
      return planItemsFromArguments(JSON.parse(trimmed));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function formatPlanContent(items: ConversationPlanItem[]): string {
  return items
    .map((item) => {
      const label = item.content ?? item.title ?? '';
      if (!label) return '';
      const done = item.status === 'completed' || item.status === 'done';
      return `${done ? '- [x]' : '- [ ]'} ${label}`;
    })
    .filter((line) => line.length > 0)
    .join('\n');
}

function applyPlanUpdate(
  messages: ConversationMessage[],
  sessionId: string,
  data: Record<string, unknown>,
  timestamp: string,
): ConversationMessage[] {
  const items = normalizePlanItems(readValue(data, ['plan', 'items', 'todos', 'steps']));
  if (!items) return messages;
  const planId = readString(data, ['planId', 'plan_id', 'id']) ?? 'current';
  const id = `plan:${planId}`;
  const title = readString(data, ['title', 'summary', 'content']);
  const content = title ?? formatPlanContent(items);
  const status = readString(data, ['status']) ?? 'complete';
  return upsertMessage(messages, id, (existing) => ({
    ...(existing ?? { id, role: 'assistant', content: '', kind: 'plan' }),
    role: 'assistant',
    kind: 'plan',
    content: content.length > 0 ? content : existing?.content ?? '',
    planItems: items,
    status,
    sessionId,
    createdAt: existing?.createdAt ?? timestamp,
    ...(isRecord(data) && readString(data, ['turnId', 'turn_id']) ? { turnId: readString(data, ['turnId', 'turn_id']) } : {}),
  }));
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
  const eventType = resolveEventType(event, data);

  switch (eventType) {
    case 'user.message': {
      const messageId = readString(data, ['messageId', 'message_id']) ?? `user:${eventId}`;
      const content = normalizeContent(
        readValue(data, ['content', 'text', 'transformedContent', 'transformed_content']),
      );
      const attachments = normalizeAttachments(data.attachments);
      const turnId = readString(data, ['turnId', 'turn_id']);
      const next = upsertMessage(messages, messageId, (existing) => ({
        ...(existing ?? { id: messageId, role: 'user', content: '', kind: 'text' }),
        role: 'user',
        content,
        kind: 'text',
        status: 'complete',
        sessionId,
        ...(attachments ? { attachments } : {}),
        ...(turnId ? { turnId } : {}),
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next };
    }
    case 'assistant.turn_start':
    case 'assistant.message_start':
    case 'message_start':
    case 'turn_start': {
      return { messages, streaming: true };
    }
    case 'assistant.message_delta':
    case 'message_delta': {
      const messageId =
        readString(data, ['messageId', 'message_id']) ?? `assistant:${readString(data, ['turnId', 'turn_id']) ?? 'live'}`;
      const fragments = readToolFragments(data);
      let next = fragments.length > 0
        ? applyToolFragments(messages, sessionId, fragments, {
            turnId: readString(data, ['turnId', 'turn_id']) ?? 'live',
            timestamp,
          })
        : messages;
      const delta = readString(data, ['deltaContent', 'delta', 'text', 'content']) ?? '';
      if (delta.length === 0) return { messages: next, streaming: true };
      const targetId = resolveTextSegmentId(next, messageId);
      next = upsertMessage(next, targetId, (existing) => {
        if (
          existing &&
          existing.status &&
          existing.status !== 'streaming' &&
          (existing.role !== 'assistant' || existing.kind !== 'text')
        ) {
          return existing;
        }
        return {
          ...(existing ?? { id: targetId, role: 'assistant', content: '', kind: 'text' }),
          role: 'assistant',
          content: `${existing?.content ?? ''}${delta}`,
          kind: existing?.kind ?? 'text',
          status: 'streaming',
          sessionId,
          startedAt: existing?.startedAt ?? timestamp,
          createdAt: existing?.createdAt ?? timestamp,
          ...(readString(data, ['modelId', 'model_id']) ? { modelId: readString(data, ['modelId', 'model_id']) } : {}),
          ...(readString(data, ['turnId', 'turn_id']) ? { turnId: readString(data, ['turnId', 'turn_id']) } : {}),
        };
      });
      return { messages: next, streaming: true };
    }
    case 'assistant.reasoning_delta':
    case 'reasoning.delta':
    case 'reasoning_delta': {
      const reasoningKey =
        readString(data, ['reasoningId', 'reasoning_id', 'messageId', 'message_id', 'turnId', 'turn_id']) ?? 'live';
      const messageId = `reasoning:${reasoningKey}`;
      const delta = readString(data, ['deltaContent', 'deltaText', 'delta', 'content', 'reasoningText']) ?? '';
      if (delta.length === 0) return { messages, streaming: true };
      const next = upsertMessage(messages, messageId, (existing) => {
        if (existing && existing.status && existing.status !== 'streaming') return existing;
        return {
          ...(existing ?? { id: messageId, role: 'assistant', content: '', kind: 'reasoning' }),
          role: 'assistant',
          kind: 'reasoning',
          content: `${existing?.content ?? ''}${delta}`,
          status: 'streaming',
          isThought: true,
          isReasoning: true,
          reasoningText: `${existing?.content ?? ''}${delta}`,
          sessionId,
          startedAt: existing?.startedAt ?? timestamp,
          createdAt: existing?.createdAt ?? timestamp,
          ...(readString(data, ['modelId', 'model_id']) ? { modelId: readString(data, ['modelId', 'model_id']) } : {}),
          ...(readString(data, ['turnId', 'turn_id']) ? { turnId: readString(data, ['turnId', 'turn_id']) } : {}),
        };
      });
      return { messages: next, streaming: true };
    }
    case 'assistant.reasoning':
    case 'reasoning.reasoning':
    case 'reasoning': {
      const reasoningKey =
        readString(data, ['reasoningId', 'reasoning_id', 'messageId', 'message_id', 'turnId', 'turn_id']) ?? 'live';
      const messageId = `reasoning:${reasoningKey}`;
      const content = readString(data, ['content', 'reasoningText', 'deltaContent', 'deltaText']);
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
          status: 'complete',
          isThought: true,
          isReasoning: true,
          sessionId,
          startedAt: existing?.startedAt ?? timestamp,
          completedAt,
          ...(durationMs !== undefined ? { durationMs } : {}),
          createdAt: existing?.createdAt ?? timestamp,
        };
      });
      return { messages: next };
    }
    case 'assistant.message':
    case 'message_completed':
    case 'assistant.message_complete':
    case 'assistant.message_completed': {
      const messageId = readString(data, ['messageId', 'message_id']) ?? eventId;
      const content = readString(data, ['content', 'text', 'fullContent']);
      const status = readString(data, ['status']) ?? 'complete';
      const modelId = readString(data, ['modelId', 'model_id']);
      let next = completeAssistantText(messages, messageId, { content, status, modelId, sessionId, timestamp });
      const reasoningText = readString(data, ['reasoningText', 'reasoning_text']);
      if (reasoningText !== undefined && reasoningText.trim().length > 0) {
        const reasoningKey = readString(data, ['reasoningId', 'reasoning_id']) ?? messageId;
        const reasoningId = `reasoning:${reasoningKey}`;
        next = upsertMessage(next, reasoningId, (existing) => {
          const resolved =
            existing?.status === 'complete' && existing.content.trim().length > 0 ? existing.content : reasoningText;
          const completedAt = existing?.completedAt ?? timestamp;
          const durationMs =
            existing?.durationMs ?? durationBetween(existing?.startedAt, completedAt);
          return {
            ...(existing ?? { id: reasoningId, role: 'assistant', content: resolved, kind: 'reasoning' }),
            role: 'assistant',
            kind: 'reasoning',
            content: resolved,
            reasoningText: resolved,
            status: 'complete',
            isThought: true,
            isReasoning: true,
            sessionId,
            ...(modelId ? { modelId } : {}),
            startedAt: existing?.startedAt ?? timestamp,
            completedAt,
            ...(durationMs !== undefined ? { durationMs } : {}),
            createdAt: existing?.createdAt ?? timestamp,
          };
        });
      }
      return { messages: next };
    }
    case 'assistant.usage': {
      const usage = normalizeUsage(readValue(data, ['usage']) ?? data);
      if (!usage) return { messages };
      const targetId = readString(data, ['messageId', 'message_id']);
      let index = targetId ? messages.findIndex((message) => message.id === targetId) : -1;
      if (index === -1) {
        for (let cursor = messages.length - 1; cursor >= 0; cursor -= 1) {
          const candidate = messages[cursor];
          if (candidate.role === 'assistant' && candidate.kind !== 'reasoning' && candidate.kind !== 'thought') {
            index = cursor;
            break;
          }
        }
      }
      if (index === -1) return { messages };
      const next = messages.slice();
      next[index] = { ...next[index], usage: mergeUsage(next[index].usage, usage) };
      return { messages: next };
    }
    case 'tool.execution_start':
    case 'tool_call':
    case 'tool.user_requested': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']) ?? eventId;
      const toolName = readString(data, ['toolName', 'tool_name', 'name']);
      const args = readValue(data, ['arguments', 'args']);
      const id = `tool:${toolCallId}`;
      const content = typeof args === 'string' ? args : JSON.stringify(args ?? {});
      const planItems = planItemsFromArguments(args);
      const turnId = readString(data, ['turnId', 'turn_id']);
      const parentToolCallId = readString(data, ['parentToolCallId', 'parent_tool_call_id']);
      const next = upsertMessage(messages, id, (existing) => ({
        ...(existing ?? { id, role: 'tool', content, kind: 'tool_call' }),
        role: 'tool',
        kind: 'tool_call',
        content: args !== undefined ? content : existing?.partialArguments ?? content,
        toolName: toolName ?? existing?.toolName,
        toolCallId,
        arguments: args ?? existing?.arguments ?? existing?.partialArguments,
        partialArguments: args !== undefined ? undefined : existing?.partialArguments,
        streaming: true,
        status: 'running',
        toolPhase: 'running',
        success: undefined,
        isError: false,
        sessionId,
        startedAt: existing?.startedAt ?? timestamp,
        createdAt: existing?.createdAt ?? timestamp,
        ...(planItems ? { planItems } : {}),
        ...(turnId ? { turnId } : {}),
        ...(parentToolCallId ? { parentToolCallId } : {}),
      }));
      return { messages: next, streaming: true };
    }
    case 'tool.arguments_delta':
    case 'tool.parameters_delta':
    case 'assistant.tool_call_delta':
    case 'tool_delta': {
      const toolCallId =
        readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']) ??
        `call:${readString(data, ['turnId', 'turn_id']) ?? 'live'}:0`;
      const toolName = readString(data, ['toolName', 'tool_name', 'name']);
      const fragment = readArgumentFragment(data, true);
      if (!fragment) return { messages, streaming: true };
      const next = applyToolArgumentFragment(messages, sessionId, toolCallId, toolName, fragment, timestamp);
      return { messages: next, streaming: true };
    }
    case 'tool.execution_complete':
    case 'tool_result': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']) ?? eventId;
      const result = normalizeToolResult(data);
      const resultType = readString(data, ['resultType', 'result_type']);
      let success = toolResultSucceeded(data, result);
      let status = success ? 'complete' : 'failed';
      let toolPhase: ConversationToolPhase = success ? 'complete' : 'failed';
      if (resultType === 'denied' || resultType === 'rejected') {
        success = false;
        status = 'cancelled';
        toolPhase = 'denied';
      } else if (resultType === 'failure' || resultType === 'timeout') {
        success = false;
        status = 'failed';
        toolPhase = 'failed';
      }
      const exitCode = readNumber(data, ['exitCode', 'exit_code']) ?? nestedResultExitCode(result);
      const output = extractOutputText(result);
      const errorText = readString(data, ['error', 'errorMessage', 'error_message']) ?? nestedResultError(result);
      const toolName = readString(data, ['toolName', 'tool_name', 'name']);
      const fallback: ConversationMessage = {
        id: `tool:${toolCallId}`,
        role: 'tool',
        content: '',
        kind: 'tool_result',
        toolCallId,
        ...(toolName ? { toolName } : {}),
        sessionId,
        createdAt: timestamp,
      };
      const next = updateToolMessage(
        messages,
        toolCallId,
        (message) => {
          const completedAt = message.completedAt ?? timestamp;
          const durationMs =
            message.durationMs ??
            readNumber(data, ['durationMs', 'duration_ms']) ??
            durationBetween(message.startedAt, completedAt);
          const completedArguments = resolveCompletedArguments(message, data);
          return {
            ...message,
            ...(completedArguments.content.length > 0 ? { content: completedArguments.content } : {}),
            ...(completedArguments.arguments !== undefined ? { arguments: completedArguments.arguments } : {}),
            partialArguments: undefined,
            streaming: false,
            success,
            status,
            toolPhase,
            isError: !success,
            result: result ?? message.result,
            ...(output !== undefined ? { output } : {}),
            ...(exitCode !== undefined ? { exitCode } : {}),
            ...(errorText ? { error: errorText } : {}),
            completedAt,
            ...(durationMs !== undefined ? { durationMs } : {}),
            ...(toolName && !message.toolName ? { toolName } : {}),
          };
        },
        fallback,
      );
      return { messages: next };
    }
    case 'tool.execution_update': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']);
      if (!toolCallId) return { messages };
      const progress = readString(data, ['message', 'progress', 'progressMessage', 'progress_message', 'text']);
      const structured = isRecord(data.structured) ? data.structured : undefined;
      const chunk =
        (structured ? readString(structured, ['output', 'chunk', 'content', 'delta', 'text']) : undefined) ??
        readString(data, ['outputDelta', 'output_delta']);
      const statusRaw = readString(data, ['status', 'state']);
      const toolName = readString(data, ['toolName', 'tool_name', 'name']);
      const fragment = readArgumentFragment(data, false);
      let next = messages;
      if (fragment) {
        next = applyToolArgumentFragment(next, sessionId, toolCallId, toolName, fragment, timestamp);
      }
      next = updateToolMessage(next, toolCallId, (message) => {
        if (isSettledToolStatus(message.status)) return message;
        const status = statusRaw === 'complete' || statusRaw === 'failed' || statusRaw === 'cancelled' ? statusRaw : 'running';
        return {
          ...message,
          ...(toolName && !message.toolName ? { toolName } : {}),
          ...(progress ? { progress } : {}),
          ...(chunk ? { output: `${message.output ?? ''}${chunk}`, outputDelta: chunk } : {}),
          status,
          toolPhase: status,
          streaming: status === 'running',
        };
      });
      return { messages: next, streaming: true };
    }
    case 'tool.execution_progress': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']);
      if (!toolCallId) return { messages };
      const progress = readString(data, ['message', 'progress', 'progressMessage', 'progress_message', 'text']);
      const next = updateToolMessage(messages, toolCallId, (message) => {
        if (isSettledToolStatus(message.status)) return message;
        return {
          ...message,
          status: 'running',
          toolPhase: 'running',
          streaming: true,
          ...(progress ? { progress } : {}),
        };
      });
      return { messages: next, streaming: true };
    }
    case 'tool.shell_output':
    case 'tool.execution_partial_result': {
      const toolCallId = readString(data, ['toolCallId', 'tool_call_id', 'callId', 'call_id']);
      if (!toolCallId) return { messages };
      const chunk = readString(data, ['output', 'chunk', 'content', 'delta', 'text']);
      if (!chunk) return { messages };
      const next = updateToolMessage(messages, toolCallId, (message) => {
        if (isSettledToolStatus(message.status)) return message;
        return {
          ...message,
          status: 'running',
          toolPhase: 'running',
          streaming: true,
          output: `${message.output ?? ''}${chunk}`,
          outputDelta: chunk,
        };
      });
      return { messages: next, streaming: true };
    }
    case 'plan.updated':
    case 'plan.created':
    case 'plan_ready':
    case 'session.plan':
    case 'plan':
    case 'todo.updated': {
      const next = applyPlanUpdate(messages, sessionId, data, timestamp);
      return { messages: next };
    }
    case 'status': {
      const status = readString(data, ['status', 'state', 'phase']) ?? '';
      if (status === 'working' || status === 'running' || status === 'streaming') return { messages, streaming: true };
      if (
        status === 'idle' ||
        status === 'completed' ||
        status === 'done' ||
        status === 'error' ||
        status === 'interrupted' ||
        status === 'cancelled'
      ) {
        const settled = messages.map((message) =>
          message.status === 'running' || message.status === 'streaming' || message.streaming
            ? {
                ...message,
                status: status === 'error' ? 'failed' : message.status === 'running' ? 'complete' : message.status === 'streaming' ? 'interrupted' : message.status,
                streaming: false,
              }
            : message,
        );
        return { messages: settled, streaming: false };
      }
      return { messages };
    }
    case 'assistant.turn_end':
    case 'turn_end': {
      const settled = messages.map((message) => {
        if (message.status === 'running') return { ...message, status: 'complete', streaming: false, success: message.success ?? true };
        if (message.status === 'streaming' && (message.kind === 'reasoning' || message.kind === 'thought')) {
          return { ...message, status: 'complete', streaming: false, completedAt: message.completedAt ?? timestamp };
        }
        return message;
      });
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
        isError: true,
        error: readString(data, ['error']) ?? message,
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next, streaming: false };
    }
    case 'session.warning': {
      const message = readString(data, ['message', 'warning', 'text']) ?? 'Warning';
      const id = `system-warning:${eventId}`;
      const next = upsertMessage(messages, id, (existing) => ({
        ...(existing ?? { id, role: 'system', content: message, kind: 'warning' }),
        role: 'system',
        kind: 'warning',
        content: message,
        status: 'warning',
        sessionId,
        createdAt: existing?.createdAt ?? timestamp,
      }));
      return { messages: next };
    }
    case 'session.idle':
    case 'session.abort':
    case 'idle':
    case 'abort':
    case 'cancelled': {
      const interrupted = eventType === 'session.abort' || eventType === 'abort' || data.interrupted === true;
      const settled = messages.map((message) => {
        if (message.status === 'running') return { ...message, status: 'complete', streaming: false, success: message.success ?? true };
        if (message.status === 'streaming') {
          return { ...message, status: interrupted ? 'interrupted' : 'complete', streaming: false };
        }
        return message.streaming ? { ...message, streaming: false } : message;
      });
      return { messages: settled, streaming: false };
    }
    default: {
      if (event.type.startsWith('plan')) {
        const next = applyPlanUpdate(messages, sessionId, data, timestamp);
        return { messages: next };
      }
      return { messages };
    }
  }
}

export interface ExtractedSessionEventPayload {
  sessionId: string;
  event: ConversationSessionEvent;
}

export function extractSessionEventPayload(payload: unknown): ExtractedSessionEventPayload | null {
  if (!isRecord(payload)) return null;
  const isEnvelope = payload.type === 'session_event' || (isRecord(payload.event) && typeof payload.event.type === 'string');
  if (!isEnvelope) return null;
  const rawEvent = isRecord(payload.event) ? payload.event : payload;
  if (typeof rawEvent.type !== 'string') return null;
  const event: ConversationSessionEvent = {
    id: readString(rawEvent, ['id', 'event_id']),
    type: rawEvent.type,
    source_type: readString(rawEvent, ['source_type', 'sourceType']),
    timestamp: readString(rawEvent, ['timestamp', 'created_at', 'createdAt']),
    kind: readString(rawEvent, ['kind']),
    ephemeral: readBoolean(rawEvent, ['ephemeral']),
    data: isRecord(rawEvent.data) ? rawEvent.data : undefined,
  };
  return { sessionId: readString(payload, ['session_id', 'sessionId']) ?? '', event };
}

export interface AppliedSessionEventPayload extends AppliedSessionEvent {
  handled: boolean;
  sessionId: string;
}

export function applySessionEventPayload(
  messages: ConversationMessage[],
  payload: unknown,
  fallbackSessionId = '',
): AppliedSessionEventPayload {
  const extracted = extractSessionEventPayload(payload);
  if (!extracted) return { messages, handled: false, sessionId: fallbackSessionId };
  const sessionId = extracted.sessionId || fallbackSessionId;
  return { ...applySessionEvent(messages, sessionId, extracted.event), handled: true, sessionId };
}
