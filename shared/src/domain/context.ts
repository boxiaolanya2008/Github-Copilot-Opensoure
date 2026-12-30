export const CONTEXT_COMMANDS = {
  getSessionUsage: 'get_session_usage',
  getContextUsage: 'get_context_usage',
  sessionContext: 'session_context',
  sessionUsage: 'session_usage',
} as const;

export type ContextCommandName = (typeof CONTEXT_COMMANDS)[keyof typeof CONTEXT_COMMANDS];

export const CONTEXT_EVENTS = {
  usageInfo: 'session.usage_info',
  contextInfo: 'session_context_info',
} as const;

export const DEFAULT_CONTEXT_WINDOW = 128_000;
export const DEFAULT_COMPACT_THRESHOLD_PERCENTAGE = 80;
export const DEFAULT_WARNING_THRESHOLD_PERCENTAGE = 75;
export const CHARS_PER_TOKEN = 4;

export const CONTEXT_USAGE_STATUSES = ['ok', 'warning', 'compact', 'exceeded'] as const;

export type ContextUsageStatus = (typeof CONTEXT_USAGE_STATUSES)[number];

export interface ContextUsageBreakdown {
  system: number;
  tools: number;
  messages: number;
  files: number;
  free: number;
  buffer?: number;
}

export interface ContextUsageTokenTotals {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  totalCacheReadTokens?: number;
  totalCacheWriteTokens?: number;
  totalReasoningTokens: number;
}

export interface ObservedContextWindow {
  tokenLimit?: number;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  currentTokens?: number;
  systemTokens?: number;
  conversationTokens?: number;
  toolDefinitionsTokens?: number;
  mcpToolsTokens?: number;
  fileTokens?: number;
  bufferTokens?: number;
}

export interface ContextUsageSnapshot {
  version: 1;
  session_id: string | null;
  model: string | null;
  contextWindow: number;
  limit: number;
  inputTokenLimit: number;
  used: number;
  currentTokens: number;
  remaining: number;
  percentage: number;
  compactThreshold: number;
  compactThresholdPercentage: number;
  warningThreshold: number;
  status: ContextUsageStatus;
  shouldCompact: boolean;
  breakdown: ContextUsageBreakdown;
  bufferTokens?: number;
  tokenUsage: ContextUsageTokenTotals | null;
  source: 'observed' | 'estimated';
  updatedAt: string;
}

export interface ContextUsageMessage {
  role?: string;
  content?: unknown;
  kind?: string;
  toolName?: string;
  arguments?: unknown;
  result?: unknown;
  attachments?: unknown[];
}

export interface ContextUsageToolDefinition {
  name: string;
  description?: string;
  parameters?: unknown;
}

export interface ContextUsageMessageInput {
  role: string;
  content: string;
  kind?: string;
  toolName?: string;
  arguments?: unknown;
  result?: unknown;
  attachments?: unknown[];
}

export interface ComputeContextUsageInput {
  sessionId?: string | null;
  model?: string | null;
  contextWindow?: number | null;
  providerContextWindow?: number | null;
  systemPrompt?: string;
  tools?: ReadonlyArray<ContextUsageToolDefinition | string>;
  messages?: ReadonlyArray<ContextUsageMessage>;
  attachments?: ReadonlyArray<unknown>;
  bufferTokens?: number;
  compactThresholdPercentage?: number;
  warningThresholdPercentage?: number;
  observed?: ObservedContextWindow | null;
  tokenUsage?: unknown;
  updatedAt?: string;
}

const MODEL_CONTEXT_WINDOWS: ReadonlyArray<readonly [RegExp, number]> = [
  [/gemini-(?:1\.5|2\.|3\.)/, 1_048_576],
  [/gpt-4\.1/, 1_047_576],
  [/gpt-4o|chatgpt-4o|gpt-4-turbo/, 128_000],
  [/gpt-4\.5/, 128_000],
  [/gpt-4-32k/, 32_768],
  [/gpt-4|gpt-3\.5/, 8_192],
  [/claude/, 200_000],
  [/^o[134](?:-|$)/, 200_000],
  [/deepseek|qwen|llama|mistral|mixtral|command-r/, 128_000],
];

function toTokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : undefined;
}

function firstPositive(...values: Array<number | undefined>): number | undefined {
  for (const value of values) {
    if (value !== undefined && Number.isFinite(value) && value > 0) return Math.round(value);
  }
  return undefined;
}

function clampPercentage(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(1, value));
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function resolveModelContextWindow(model: string | null | undefined, fallback = DEFAULT_CONTEXT_WINDOW): number {
  if (!model) return fallback;
  const normalized = model.trim().toLowerCase();
  if (normalized.length === 0) return fallback;
  const shortName = normalized.includes('::') ? normalized.slice(normalized.lastIndexOf('::') + 2) : normalized;
  for (const [pattern, window] of MODEL_CONTEXT_WINDOWS) {
    if (pattern.test(shortName) || pattern.test(normalized)) return window;
  }
  return fallback;
}

export function estimateTokens(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'string') return value.length === 0 ? 0 : Math.ceil(value.length / CHARS_PER_TOKEN);
  if (typeof value === 'number' || typeof value === 'boolean') return 1;
  try {
    const serialized = JSON.stringify(value);
    return serialized === undefined || serialized.length === 0 ? 0 : Math.ceil(serialized.length / CHARS_PER_TOKEN);
  } catch {
    return 0;
  }
}

export function estimateAttachmentTokens(attachment: unknown): number {
  if (attachment === null || attachment === undefined) return 0;
  if (typeof attachment === 'string') return estimateTokens(attachment);
  if (typeof attachment === 'number') return Math.ceil(attachment / CHARS_PER_TOKEN);
  if (typeof attachment !== 'object') return 1;
  const record = attachment as Record<string, unknown>;
  const bytes = toTokenCount(record.bytes) ?? toTokenCount(record.size) ?? toTokenCount(record.byteLength);
  if (bytes !== undefined && bytes > 0) return Math.ceil(bytes / CHARS_PER_TOKEN);
  for (const key of ['content', 'text', 'data', 'dataUrl']) {
    const candidate = record[key];
    if (typeof candidate === 'string' && candidate.length > 0) return estimateTokens(candidate);
  }
  return Math.max(1, estimateTokens(record));
}

function estimateToolTokens(tool: ContextUsageToolDefinition | string): number {
  if (typeof tool === 'string') return estimateTokens(tool) + 4;
  return estimateTokens({ name: tool.name, description: tool.description ?? '', parameters: tool.parameters ?? {} }) + 4;
}

interface MessageEstimate {
  messages: number;
  files: number;
}

function estimateMessages(messages: ReadonlyArray<ContextUsageMessage>): MessageEstimate {
  let messageTokens = 0;
  let fileTokens = 0;
  for (const message of messages) {
    const content = typeof message.content === 'string' && message.content.length > 0 ? message.content : undefined;
    let tokens = 4;
    if (content !== undefined) tokens += estimateTokens(content);
    else if (message.arguments !== undefined) tokens += estimateTokens(message.arguments);
    if (message.result !== undefined) tokens += estimateTokens(message.result) + 8;
    if (message.toolName) tokens += estimateTokens(message.toolName);
    messageTokens += tokens;
    if (Array.isArray(message.attachments)) {
      for (const attachment of message.attachments) fileTokens += estimateAttachmentTokens(attachment);
    }
  }
  return { messages: messageTokens, files: fileTokens };
}

function normalizeTokenTotals(value: unknown): ContextUsageTokenTotals | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const read = (...keys: string[]): number | undefined => {
    for (const key of keys) {
      const parsed = toTokenCount(record[key]);
      if (parsed !== undefined) return parsed;
    }
    return undefined;
  };
  const totalInputTokens = read('totalInputTokens', 'total_input_tokens', 'inputTokens', 'input_tokens');
  const totalOutputTokens = read('totalOutputTokens', 'total_output_tokens', 'outputTokens', 'output_tokens');
  const cacheRead = read('totalCacheReadTokens', 'total_cache_read_tokens', 'cacheReadTokens', 'cache_read_tokens');
  const cacheWrite = read('totalCacheWriteTokens', 'total_cache_write_tokens', 'cacheWriteTokens', 'cache_write_tokens');
  const cachedRaw = read('totalCachedTokens', 'total_cached_tokens', 'cachedTokens', 'cached_tokens');
  const totalCachedTokens = cachedRaw ?? (cacheRead ?? 0) + (cacheWrite ?? 0);
  const totalReasoningTokens = read('totalReasoningTokens', 'total_reasoning_tokens', 'reasoningTokens', 'reasoning_tokens') ?? 0;
  if (
    totalInputTokens === undefined &&
    totalOutputTokens === undefined &&
    cachedRaw === undefined &&
    cacheRead === undefined &&
    cacheWrite === undefined &&
    totalReasoningTokens === 0
  ) {
    return null;
  }
  return {
    totalInputTokens: totalInputTokens ?? 0,
    totalOutputTokens: totalOutputTokens ?? 0,
    totalCachedTokens,
    ...(cacheRead !== undefined ? { totalCacheReadTokens: cacheRead } : {}),
    ...(cacheWrite !== undefined ? { totalCacheWriteTokens: cacheWrite } : {}),
    totalReasoningTokens,
  };
}

export function computeContextUsage(input: ComputeContextUsageInput = {}): ContextUsageSnapshot {
  const observed = input.observed ?? null;
  const limit =
    firstPositive(
      toTokenCount(input.contextWindow),
      toTokenCount(observed?.tokenLimit),
      toTokenCount(observed?.inputTokenLimit),
      toTokenCount(input.providerContextWindow),
      resolveModelContextWindow(input.model),
    ) ?? DEFAULT_CONTEXT_WINDOW;

  const estimatedSystem = estimateTokens(input.systemPrompt ?? '');
  const estimatedTools = (input.tools ?? []).reduce((sum, tool) => sum + estimateToolTokens(tool), 0);
  const messageEstimate = estimateMessages(input.messages ?? []);
  let requestFiles = 0;
  for (const attachment of input.attachments ?? []) requestFiles += estimateAttachmentTokens(attachment);

  const estimatedMessages = messageEstimate.messages;
  const estimatedFiles = messageEstimate.files + requestFiles;

  const observedSystem = toTokenCount(observed?.systemTokens);
  const observedTools = toTokenCount(observed?.toolDefinitionsTokens);
  const observedMessages = toTokenCount(observed?.conversationTokens);
  const observedFiles = toTokenCount(observed?.fileTokens);
  const observedCurrent = toTokenCount(observed?.currentTokens);

  const system = observedSystem ?? estimatedSystem;
  const tools = observedTools ?? estimatedTools;
  let messages = observedMessages ?? estimatedMessages;
  const files = observedFiles ?? estimatedFiles;
  const buffer = toTokenCount(observed?.bufferTokens) ?? toTokenCount(input.bufferTokens) ?? 0;

  const breakdownTotal = system + tools + messages + files;
  let used = breakdownTotal;
  if (observedCurrent !== undefined) {
    used = Math.max(observedCurrent, breakdownTotal);
    if (used > breakdownTotal) messages += used - breakdownTotal;
  }

  const free = Math.max(limit - used - buffer, 0);
  const percentage = limit > 0 ? roundTo((used / limit) * 100, 2) : 0;
  const compactThresholdPercentage = clampPercentage(
    input.compactThresholdPercentage,
    DEFAULT_COMPACT_THRESHOLD_PERCENTAGE,
  );
  const warningThresholdPercentage = clampPercentage(
    input.warningThresholdPercentage,
    DEFAULT_WARNING_THRESHOLD_PERCENTAGE,
  );
  const compactThreshold = Math.max(1, Math.round((limit * compactThresholdPercentage) / 100));
  const warningThreshold = Math.max(1, Math.round((limit * warningThresholdPercentage) / 100));

  let status: ContextUsageStatus = 'ok';
  if (used >= limit) status = 'exceeded';
  else if (used >= compactThreshold) status = 'compact';
  else if (used >= warningThreshold) status = 'warning';

  return {
    version: 1,
    session_id: input.sessionId ?? null,
    model: input.model ?? null,
    contextWindow: limit,
    limit,
    inputTokenLimit: limit,
    used,
    currentTokens: used,
    remaining: Math.max(limit - used, 0),
    percentage,
    compactThreshold,
    compactThresholdPercentage,
    warningThreshold,
    status,
    shouldCompact: used >= compactThreshold,
    breakdown: {
      system,
      tools,
      messages,
      files,
      free,
      ...(buffer > 0 ? { buffer } : {}),
    },
    ...(buffer > 0 ? { bufferTokens: buffer } : {}),
    tokenUsage: normalizeTokenTotals(input.tokenUsage),
    source: observedCurrent !== undefined || observedSystem !== undefined || observedTools !== undefined || observedMessages !== undefined ? 'observed' : 'estimated',
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  };
}

export interface SessionUsageInfoData {
  tokenLimit: number;
  currentTokens: number;
  systemTokens: number;
  conversationTokens: number;
  toolDefinitionsTokens: number;
  bufferTokens?: number;
}

export function toSessionUsageInfoData(snapshot: ContextUsageSnapshot): SessionUsageInfoData {
  return {
    tokenLimit: snapshot.limit,
    currentTokens: snapshot.used,
    systemTokens: snapshot.breakdown.system,
    conversationTokens: snapshot.breakdown.messages,
    toolDefinitionsTokens: snapshot.breakdown.tools + snapshot.breakdown.files,
    ...(snapshot.bufferTokens !== undefined ? { bufferTokens: snapshot.bufferTokens } : {}),
  };
}

export function toSessionContextInfoEvent(sessionId: string, snapshot: ContextUsageSnapshot): Record<string, unknown> {
  return {
    type: CONTEXT_EVENTS.contextInfo,
    session_id: sessionId,
    context_window: {
      tokenLimit: snapshot.limit,
      inputTokenLimit: snapshot.inputTokenLimit,
      currentTokens: snapshot.used,
      systemTokens: snapshot.breakdown.system,
      conversationTokens: snapshot.breakdown.messages,
      toolDefinitionsTokens: snapshot.breakdown.tools + snapshot.breakdown.files,
      ...(snapshot.bufferTokens !== undefined ? { bufferTokens: snapshot.bufferTokens } : {}),
    },
  };
}

export function toSessionUsageInfoEvent(sessionId: string, snapshot: ContextUsageSnapshot): Record<string, unknown> {
  return {
    type: CONTEXT_EVENTS.usageInfo,
    session_id: sessionId,
    data: toSessionUsageInfoData(snapshot),
  };
}
