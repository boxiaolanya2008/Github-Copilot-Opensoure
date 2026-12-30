import type { DatabaseSync } from 'node:sqlite';
import {
  CONTEXT_COMMANDS,
  computeContextUsage,
  type ComputeContextUsageInput,
  type ContextUsageMessage,
  type ContextUsageSnapshot,
  type ContextUsageToolDefinition,
  type ObservedContextWindow,
} from '../../../shared/src/domain/context';
import { getRecord, listRecords } from '../db';
import {
  MODEL_PROVIDER_COLLECTION,
  defaultModelId,
  readActiveModelId,
} from '../engine/llmClient';
import { FALLBACK_TOOL_DEFINITIONS } from '../engine/toolsFallback';
import type { CommandRegistry } from '../registry';
import type { CommandDeps } from '../index';

const SESSION_COLLECTION = 'sessions';
const MESSAGE_COLLECTIONS = ['messages', 'session_messages'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readToken(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : undefined;
}

function readSessionId(params: Record<string, unknown>): string | undefined {
  return (
    readString(params.session_id) ??
    readString(params.sessionId) ??
    readString(params.chat_id) ??
    readString(params.chatId) ??
    readString(params.id)
  );
}

function readObserved(value: unknown): ObservedContextWindow | undefined {
  if (!isRecord(value)) return undefined;
  const limits = isRecord(value.limits) ? value.limits : undefined;
  const observed: ObservedContextWindow = {
    tokenLimit:
      readToken(value.tokenLimit) ??
      readToken(value.token_limit) ??
      readToken(value.max_context_window_tokens) ??
      readToken(value.maxContextWindowTokens) ??
      readToken(limits?.max_context_window_tokens) ??
      readToken(value.limit),
    inputTokenLimit: readToken(value.inputTokenLimit) ?? readToken(value.input_token_limit),
    outputTokenLimit: readToken(value.outputTokenLimit) ?? readToken(value.output_token_limit),
    currentTokens: readToken(value.currentTokens) ?? readToken(value.current_tokens),
    systemTokens: readToken(value.systemTokens) ?? readToken(value.system_tokens),
    conversationTokens: readToken(value.conversationTokens) ?? readToken(value.conversation_tokens),
    toolDefinitionsTokens: readToken(value.toolDefinitionsTokens) ?? readToken(value.tool_definitions_tokens),
    mcpToolsTokens: readToken(value.mcpToolsTokens) ?? readToken(value.mcp_tools_tokens),
    fileTokens: readToken(value.fileTokens) ?? readToken(value.file_tokens),
    bufferTokens: readToken(value.bufferTokens) ?? readToken(value.buffer_tokens),
  };
  const hasValue = Object.values(observed).some((entry) => entry !== undefined);
  return hasValue ? observed : undefined;
}

function readObservedParam(params: Record<string, unknown>): ObservedContextWindow | undefined {
  const nested = readObserved(params.observed) ?? readObserved(params.usage_info) ?? readObserved(params.usageInfo);
  const direct: ObservedContextWindow = {
    tokenLimit: readToken(params.token_limit) ?? readToken(params.tokenLimit),
    inputTokenLimit: readToken(params.input_token_limit) ?? readToken(params.inputTokenLimit),
    outputTokenLimit: readToken(params.output_token_limit) ?? readToken(params.outputTokenLimit),
    currentTokens: readToken(params.current_tokens) ?? readToken(params.currentTokens),
    systemTokens: readToken(params.system_tokens) ?? readToken(params.systemTokens),
    conversationTokens: readToken(params.conversation_tokens) ?? readToken(params.conversationTokens),
    toolDefinitionsTokens: readToken(params.tool_definitions_tokens) ?? readToken(params.toolDefinitionsTokens),
    mcpToolsTokens: readToken(params.mcp_tools_tokens) ?? readToken(params.mcpToolsTokens),
    fileTokens: readToken(params.file_tokens) ?? readToken(params.fileTokens),
    bufferTokens: readToken(params.buffer_tokens) ?? readToken(params.bufferTokens),
  };
  const hasDirect = Object.values(direct).some((entry) => entry !== undefined);
  if (!nested && !hasDirect) return undefined;
  const merged: ObservedContextWindow = { ...nested };
  for (const [key, value] of Object.entries(direct)) {
    if (value !== undefined) (merged as Record<string, number | undefined>)[key] = value;
  }
  return merged;
}

function readThresholdPercentage(params: Record<string, unknown>): number | undefined {
  const explicit = params.compact_threshold_percentage ?? params.compactThresholdPercentage;
  if (typeof explicit === 'number' && Number.isFinite(explicit)) {
    return explicit > 0 && explicit <= 1 ? explicit * 100 : explicit;
  }
  const threshold = params.compact_threshold ?? params.compactThreshold;
  if (typeof threshold === 'number' && Number.isFinite(threshold)) {
    return threshold > 0 && threshold <= 1 ? threshold * 100 : threshold;
  }
  return undefined;
}

function readTools(params: Record<string, unknown>): ReadonlyArray<ContextUsageToolDefinition | string> {
  const raw = params.tools ?? params.tool_definitions ?? params.toolDefinitions;
  if (!Array.isArray(raw)) return FALLBACK_TOOL_DEFINITIONS;
  const tools: Array<ContextUsageToolDefinition | string> = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim().length > 0) {
      tools.push(entry.trim());
      continue;
    }
    if (!isRecord(entry)) continue;
    const name = readString(entry.name) ?? readString(entry.id);
    if (!name) continue;
    tools.push({
      name,
      description: readString(entry.description),
      parameters: entry.parameters ?? entry.inputSchema ?? entry.input_schema,
    });
  }
  return tools;
}

function loadSessionMessages(db: DatabaseSync, sessionId: string): ContextUsageMessage[] {
  const byId = new Map<string, { message: ContextUsageMessage; createdAt: string; key: string }>();
  let index = 0;
  for (const collection of MESSAGE_COLLECTIONS) {
    for (const raw of listRecords<unknown>(db, collection)) {
      index += 1;
      if (!isRecord(raw)) continue;
      const rawSessionId = raw.sessionId ?? raw.session_id;
      if (rawSessionId !== sessionId) continue;
      const idRaw = raw.id ?? raw.messageId ?? raw.message_id ?? raw.toolCallId ?? raw.tool_call_id;
      const key = typeof idRaw === 'string' && idRaw.length > 0 ? idRaw : `${sessionId}:${index}`;
      if (byId.has(key)) continue;
      const content = raw.content ?? raw.text ?? raw.message;
      const message: ContextUsageMessage = {
        role: readString(raw.role) ?? (raw.kind === 'tool_call' || raw.kind === 'tool_result' ? 'tool' : 'assistant'),
        content: typeof content === 'string' ? content : content === undefined || content === null ? '' : JSON.stringify(content),
      };
      const kind = readString(raw.kind) ?? readString(raw.messageKind);
      if (kind) message.kind = kind;
      const toolName = readString(raw.toolName) ?? readString(raw.tool_name) ?? readString(raw.name);
      if (toolName) message.toolName = toolName;
      if (raw.arguments !== undefined) message.arguments = raw.arguments;
      if (raw.result !== undefined) message.result = raw.result;
      if (Array.isArray(raw.attachments) && raw.attachments.length > 0) message.attachments = raw.attachments;
      const createdAtRaw = raw.createdAt ?? raw.created_at ?? raw.timestamp;
      byId.set(key, { message, createdAt: typeof createdAtRaw === 'string' ? createdAtRaw : '', key });
    }
  }
  return [...byId.values()]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.key.localeCompare(right.key))
    .map((entry) => entry.message);
}

function readProviderContextWindow(db: DatabaseSync, modelId: string | null): number | undefined {
  if (!modelId) return undefined;
  const separator = modelId.indexOf('::');
  const providerId = separator === -1 ? undefined : modelId.slice(0, separator);
  const modelName = separator === -1 ? modelId : modelId.slice(separator + 2);
  for (const raw of listRecords<unknown>(db, MODEL_PROVIDER_COLLECTION)) {
    if (!isRecord(raw)) continue;
    const id = readString(raw.id) ?? readString(raw.provider_id) ?? readString(raw.providerId);
    if (!id) continue;
    const models = Array.isArray(raw.models)
      ? raw.models
          .map((entry) => (typeof entry === 'string' ? entry : isRecord(entry) ? readString(entry.id) ?? readString(entry.model) : undefined))
          .filter((entry): entry is string => entry !== undefined)
      : [];
    const matches = providerId ? id === providerId : models.includes(modelName);
    if (!matches) continue;
    const limits = isRecord(raw.limits) ? raw.limits : undefined;
    const capabilities = isRecord(raw.capabilities) && isRecord(raw.capabilities.limits) ? raw.capabilities.limits : undefined;
    return (
      readToken(raw.contextWindow) ??
      readToken(raw.context_window) ??
      readToken(raw.max_context_window_tokens) ??
      readToken(limits?.max_context_window_tokens) ??
      readToken(limits?.contextWindow) ??
      readToken(capabilities?.max_context_window_tokens)
    );
  }
  return undefined;
}

function buildSnapshot(db: DatabaseSync, params: Record<string, unknown>): ContextUsageSnapshot {
  const sessionId = readSessionId(params);
  const rawSession = sessionId ? getRecord<unknown>(db, SESSION_COLLECTION, sessionId) : undefined;
  const session = isRecord(rawSession) ? rawSession : undefined;

  const requestedModel =
    readString(params.model_id) ?? readString(params.modelId) ?? readString(params.model);
  const sessionModel =
    session !== undefined
      ? readString(session.modelId) ?? readString(session.model_id) ?? readString(session.model)
      : undefined;
  const model = requestedModel ?? sessionModel ?? readActiveModelId(db) ?? defaultModelId(db) ?? null;

  const sessionContextWindowRaw = session?.contextWindow ?? session?.context_window;
  const sessionContextWindow = readToken(sessionContextWindowRaw);
  const sessionObserved = readObserved(sessionContextWindowRaw);
  const paramObserved = readObservedParam(params);
  const observed: ObservedContextWindow | undefined =
    paramObserved || sessionObserved
      ? {
          ...(sessionObserved ?? {}),
          ...(paramObserved ?? {}),
        }
      : undefined;

  const contextWindow =
    readToken(params.context_window) ??
    readToken(params.contextWindow) ??
    sessionContextWindow;
  const providerContextWindow = readProviderContextWindow(db, model);

  const systemPrompt =
    readString(params.system_prompt) ??
    readString(params.systemPrompt) ??
    (session !== undefined ? readString(session.systemPrompt) ?? readString(session.system_prompt) : undefined);

  const input: ComputeContextUsageInput = {
    sessionId: sessionId ?? null,
    model,
    contextWindow: contextWindow ?? null,
    providerContextWindow: providerContextWindow ?? null,
    systemPrompt,
    tools: readTools(params),
    messages: sessionId ? loadSessionMessages(db, sessionId) : [],
    attachments: Array.isArray(params.attachments) ? params.attachments : [],
    bufferTokens: readToken(params.buffer_tokens) ?? readToken(params.bufferTokens),
    compactThresholdPercentage: readThresholdPercentage(params),
    observed: observed ?? null,
    tokenUsage: params.token_usage ?? params.tokenUsage ?? session?.tokenUsage ?? session?.token_usage,
  };

  return computeContextUsage(input);
}

export function registerCommands(registry: CommandRegistry, deps: Pick<CommandDeps, 'db'>): void {
  const { db } = deps;
  const handler = (params: Record<string, unknown>): ContextUsageSnapshot => buildSnapshot(db, params);
  const names = [
    CONTEXT_COMMANDS.getSessionUsage,
    CONTEXT_COMMANDS.getContextUsage,
    CONTEXT_COMMANDS.sessionContext,
    CONTEXT_COMMANDS.sessionUsage,
  ];
  for (const name of names) {
    if (registry.has(name)) continue;
    registry.register(name, (params) => handler(params));
  }
}
