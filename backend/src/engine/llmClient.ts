import type { DatabaseSync } from 'node:sqlite';
import {
  imageBase64Data,
  imageMimeType,
  mergeRequestHeaders,
  modelSupportsReasoningEffort,
  normalizeContextWindow,
  normalizeProviderHeaders,
  normalizeReasoningEffort,
  openCodeSessionHeaders,
  type LlmImageAttachment,
  type ProviderHeaders,
} from '../../../shared/src/domain/llm';
import { listRecords, readKv } from '../db';
import { advanceToolArgumentText, type ToolArgumentTextState, type ToolCallStreamDelta } from '../llm/client';

const ENGINE_DEFAULT_MAX_TOKENS = 8192;


export const MODEL_PROVIDER_COLLECTION = 'model_providers';
export const ACTIVE_MODEL_KV_KEY = 'active_model';

export interface LlmProviderRecord {
  id: string;
  name: string;
  kind: 'openai' | 'anthropic';
  baseUrl: string;
  apiKey: string;
  models: string[];
  enabled: boolean;
  headers?: ProviderHeaders;
}

export interface LlmModelOption {
  id: string;
  model: string;
  providerId: string;
  providerName: string;
  displayName: string;
  provider: string;
  description: string;
}

export interface ResolvedModel {
  modelId: string;
  provider: LlmProviderRecord;
  model: string;
}

export interface ToolCallSpec {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ChatTurnMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  images?: LlmImageAttachment[];
  toolCalls?: ToolCallSpec[];
  toolCallId?: string;
  name?: string;
}

export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatUsage {
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  reasoningTokens?: number;
}

export interface StreamChatOptions {
  provider: LlmProviderRecord;
  model: string;
  messages: ChatTurnMessage[];
  tools?: LlmToolDefinition[];
  /** Stable id used for the x-opencode-session header on opencode.ai providers. */
  sessionId?: string;
  signal?: AbortSignal;
  reasoningEffort?: string | null;
  contextWindow?: number | null;
  onDelta?: (text: string) => void;
  onReasoningDelta?: (text: string) => void;
  onToolCallDelta?: (delta: ToolCallStreamDelta) => void;
}

export interface StreamChatResult {
  content: string;
  toolCalls: ToolCallSpec[];
  finishReason?: string;
  reasoning?: string;
  usage?: ChatUsage;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function defaultBaseUrl(kind: 'openai' | 'anthropic'): string {
  return kind === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1';
}

export function normalizeProviderKind(value: unknown): 'openai' | 'anthropic' {
  const raw = typeof value === 'string' ? value.toLowerCase() : '';
  if (raw.includes('anthropic') || raw.includes('claude')) return 'anthropic';
  return 'openai';
}

export function normalizeBaseUrl(value: string | undefined, kind: 'openai' | 'anthropic'): string {
  const base = (value ?? '').trim() || defaultBaseUrl(kind);
  return base.replace(/\/+$/, '');
}

export function normalizeProviderRecord(raw: unknown): LlmProviderRecord | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id) ?? readString(raw.provider_id) ?? readString(raw.providerId);
  if (!id) return null;
  const kind = normalizeProviderKind(raw.kind ?? raw.type ?? raw.provider);
  const baseUrl = normalizeBaseUrl(readString(raw.baseUrl) ?? readString(raw.base_url) ?? readString(raw.baseURL), kind);
  const apiKey = readString(raw.apiKey) ?? readString(raw.api_key) ?? readString(raw.secret) ?? readString(raw.key) ?? '';
  const models: string[] = [];
  if (Array.isArray(raw.models)) {
    for (const entry of raw.models) {
      if (typeof entry === 'string' && entry.trim().length > 0) models.push(entry.trim());
      else if (isRecord(entry)) {
        const modelId = readString(entry.id) ?? readString(entry.model) ?? readString(entry.name);
        if (modelId && !models.includes(modelId)) models.push(modelId);
      }
    }
  }
  const enabledRaw = raw.enabled;
  const enabled = enabledRaw === undefined ? true : enabledRaw !== false;
  const headers = normalizeProviderHeaders(raw.headers);
  return {
    id,
    name: readString(raw.name) ?? id,
    kind,
    baseUrl,
    apiKey,
    models,
    enabled,
    ...(Object.keys(headers).length > 0 ? { headers } : {}),
  };
}

export function listProviderRecords(db: DatabaseSync): LlmProviderRecord[] {
  const providers: LlmProviderRecord[] = [];
  for (const raw of listRecords<unknown>(db, MODEL_PROVIDER_COLLECTION)) {
    const provider = normalizeProviderRecord(raw);
    if (provider && !providers.some((existing) => existing.id === provider.id)) providers.push(provider);
  }
  return providers;
}

export function isProviderUsable(provider: LlmProviderRecord): boolean {
  return provider.enabled && provider.apiKey.trim().length > 0;
}

export function listModelOptions(db: DatabaseSync): LlmModelOption[] {
  const options: LlmModelOption[] = [];
  for (const provider of listProviderRecords(db)) {
    if (!isProviderUsable(provider)) continue;
    for (const model of provider.models) {
      options.push({
        id: `${provider.id}::${model}`,
        model,
        providerId: provider.id,
        providerName: provider.name,
        displayName: model,
        provider: provider.name,
        description: `${provider.name} · ${model}`,
      });
    }
  }
  return options;
}

export function readActiveModelId(db: DatabaseSync): string | null {
  const stored = readKv<unknown>(db, ACTIVE_MODEL_KV_KEY, null);
  if (typeof stored === 'string') return stored.trim() || null;
  if (isRecord(stored)) {
    const candidate =
      readString(stored.modelId) ?? readString(stored.model_id) ?? readString(stored.id) ?? readString(stored.model);
    if (!candidate) return null;
    const providerId = readString(stored.providerId) ?? readString(stored.provider_id);
    if (!candidate.includes('::') && providerId) return `${providerId}::${candidate}`;
    return candidate;
  }
  return null;
}

function splitModelId(modelId: string): { providerId?: string; model: string } {
  const separator = modelId.indexOf('::');
  if (separator === -1) return { model: modelId };
  return { providerId: modelId.slice(0, separator), model: modelId.slice(separator + 2) };
}

function resolveWithinProviders(providers: LlmProviderRecord[], modelId: string): ResolvedModel | null {
  const { providerId, model } = splitModelId(modelId);
  if (!model) return null;
  if (providerId) {
    const provider = providers.find((entry) => entry.id === providerId);
    if (!provider) return null;
    return { modelId: `${provider.id}::${model}`, provider, model };
  }
  const matching = providers.find((entry) => entry.models.includes(model));
  if (matching) return { modelId: `${matching.id}::${model}`, provider: matching, model };
  if (providers.length === 1 && providers[0].models.length === 0) {
    return { modelId: `${providers[0].id}::${model}`, provider: providers[0], model };
  }
  return null;
}

export function resolveModelSelection(db: DatabaseSync, requestedModelId?: string): ResolvedModel | null {
  const providers = listProviderRecords(db).filter(isProviderUsable);
  if (providers.length === 0) return null;
  if (requestedModelId) {
    const resolved = resolveWithinProviders(providers, requestedModelId);
    if (resolved) return resolved;
    throw new Error(`Unknown model "${requestedModelId}". Select a configured model in Settings → Model providers.`);
  }
  const active = readActiveModelId(db);
  if (active) {
    const resolved = resolveWithinProviders(providers, active);
    if (resolved) return resolved;
  }
  for (const provider of providers) {
    if (provider.models.length > 0) {
      const model = provider.models[0];
      return { modelId: `${provider.id}::${model}`, provider, model };
    }
  }
  return null;
}

export function defaultModelId(db: DatabaseSync): string | null {
  try {
    const resolved = resolveModelSelection(db);
    return resolved ? resolved.modelId : null;
  } catch {
    return null;
  }
}

type DynamicModule = Record<string, unknown>;

let externalModulePromise: Promise<DynamicModule | null> | null = null;
let externalModuleLoaded = false;

function loadExternalLlmModule(): Promise<DynamicModule | null> {
  if (externalModuleLoaded) return externalModulePromise ?? Promise.resolve(null);
  externalModuleLoaded = true;
  externalModulePromise = (async () => {
    try {
      const specifier = new URL('../llm/index.ts', import.meta.url).href;
      const loaded: unknown = await import(specifier);
      return isRecord(loaded) ? (loaded as DynamicModule) : null;
    } catch {
      return null;
    }
  })();
  return externalModulePromise;
}

function normalizeExternalResolution(value: unknown, requestedModelId?: string): ResolvedModel | null {
  if (!value || !isRecord(value)) return null;
  let providerRaw: unknown = value;
  let modelName = readString(value.model) ?? readString(value.modelId) ?? readString(value.model_id);
  if (isRecord(value.provider)) {
    providerRaw = value.provider;
    modelName = modelName ?? readString(value.modelName);
  }
  const provider = normalizeProviderRecord(providerRaw);
  if (!provider || !isProviderUsable(provider)) return null;
  const requested = requestedModelId ? splitModelId(requestedModelId) : null;
  const model =
    modelName ??
    (requested && (!requested.providerId || requested.providerId === provider.id) ? requested.model : undefined) ??
    provider.models[0];
  if (!model) return null;
  return { modelId: `${provider.id}::${model}`, provider, model };
}

export async function resolveModelForRun(db: DatabaseSync, requestedModelId?: string): Promise<ResolvedModel | null> {
  const external = await loadExternalLlmModule();
  const resolver = external?.resolveProviderForModel;
  if (typeof resolver === 'function') {
    try {
      const resolved: unknown = await (resolver as (database: DatabaseSync, modelId?: string) => unknown)(db, requestedModelId);
      const normalized = normalizeExternalResolution(resolved, requestedModelId);
      if (normalized) return normalized;
    } catch {
      // fall through to the spec-defined records collection resolver
    }
  }
  return resolveModelSelection(db, requestedModelId);
}

function logSseParseFailure(): void {
  // Malformed SSE chunks are skipped; the stream keeps its accumulated state.
}

async function readSseData(response: Response, onEvent: (payload: string) => void, signal?: AbortSignal): Promise<void> {
  if (!response.body) throw new Error('LLM response has no body');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const flushLines = (chunk: string, final: boolean) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = final ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload.length === 0) continue;
      onEvent(payload);
    }
  };
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      flushLines(decoder.decode(value, { stream: true }), false);
    }
    flushLines(decoder.decode(), true);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader already released after an abort.
    }
  }
}

function errorMessageFromBody(text: string, status: number, statusText: string): string {
  const trimmed = text.trim();
  if (trimmed.length > 0) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRecord(parsed)) {
        if (isRecord(parsed.error) && typeof parsed.error.message === 'string') return parsed.error.message;
        if (typeof parsed.error === 'string') return parsed.error;
        if (typeof parsed.message === 'string') return parsed.message;
      }
    } catch {
      if (trimmed.length <= 400) return trimmed;
    }
  }
  return `HTTP ${status}${statusText ? ` ${statusText}` : ''}`;
}

function safeParseArguments(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isRecord(parsed) ? parsed : { value: parsed };
  } catch {
    return { raw: raw };
  }
}

function readReasoningText(record: Record<string, unknown>): string {
  for (const key of ['reasoning_content', 'reasoning', 'thinking']) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) return value;
    if (isRecord(value)) {
      const nested = value.content ?? value.text;
      if (typeof nested === 'string' && nested.length > 0) return nested;
    }
  }
  return '';
}

function nonNegativeNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function parseUsage(raw: unknown): ChatUsage | undefined {
  if (!isRecord(raw)) return undefined;
  const promptDetails = isRecord(raw.prompt_tokens_details)
    ? raw.prompt_tokens_details
    : isRecord(raw.input_tokens_details)
      ? raw.input_tokens_details
      : undefined;
  const completionDetails = isRecord(raw.completion_tokens_details)
    ? raw.completion_tokens_details
    : isRecord(raw.output_tokens_details)
      ? raw.output_tokens_details
      : undefined;
  const inputTokens = nonNegativeNumber(raw.inputTokens) ?? nonNegativeNumber(raw.input_tokens) ?? nonNegativeNumber(raw.prompt_tokens);
  const outputTokens = nonNegativeNumber(raw.outputTokens) ?? nonNegativeNumber(raw.output_tokens) ?? nonNegativeNumber(raw.completion_tokens);
  const cacheReadTokens =
    nonNegativeNumber(raw.cacheReadTokens) ??
    nonNegativeNumber(raw.cache_read_input_tokens) ??
    nonNegativeNumber(raw.cachedTokens) ??
    nonNegativeNumber(raw.cached_tokens) ??
    (promptDetails ? nonNegativeNumber(promptDetails.cached_tokens) : undefined);
  const cacheWriteTokens =
    nonNegativeNumber(raw.cacheWriteTokens) ?? nonNegativeNumber(raw.cache_creation_input_tokens);
  const reasoningTokens =
    nonNegativeNumber(raw.reasoningTokens) ??
    nonNegativeNumber(raw.reasoning_tokens) ??
    (completionDetails ? nonNegativeNumber(completionDetails.reasoning_tokens) : undefined);
  const usage: ChatUsage = {
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    ...(cacheReadTokens !== undefined ? { cachedTokens: cacheReadTokens, cacheReadTokens } : {}),
    ...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
    ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
  };
  return Object.keys(usage).length > 0 ? usage : undefined;
}

function mergeUsage(base: ChatUsage | undefined, next: ChatUsage | undefined): ChatUsage | undefined {
  if (!next) return base;
  if (!base) return { ...next };
  const merged: ChatUsage = { ...base };
  for (const key of ['inputTokens', 'outputTokens', 'cachedTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens'] as const) {
    const value = next[key];
    if (value !== undefined) merged[key] = value;
  }
  if (merged.cacheReadTokens !== undefined) merged.cachedTokens = merged.cacheReadTokens;
  return merged;
}

function toOpenAiMessages(messages: ChatTurnMessage[]): Array<Record<string, unknown>> {
  return messages.map((message) => {
    if (message.role === 'user' && message.images && message.images.length > 0) {
      return {
        role: 'user',
        content: [
          { type: 'text', text: message.content },
          ...message.images.map((image) => ({ type: 'image_url', image_url: { url: image.dataUrl } })),
        ],
      };
    }
    if (message.role === 'assistant' && message.toolCalls && message.toolCalls.length > 0) {
      return {
        role: 'assistant',
        content: message.content.length > 0 ? message.content : null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: JSON.stringify(call.arguments ?? {}) },
        })),
      };
    }
    if (message.role === 'tool') {
      return { role: 'tool', tool_call_id: message.toolCallId ?? '', content: message.content };
    }
    return { role: message.role, content: message.content };
  });
}

async function streamOpenAiCompatible(options: StreamChatOptions): Promise<StreamChatResult> {
  const { provider, model, messages, tools, signal, onDelta } = options;
  const emitReasoning = (text: string): void => {
    if (text.length > 0) options.onReasoningDelta?.(text);
  };
  const url = `${provider.baseUrl}/chat/completions`;
  const body: Record<string, unknown> = {
    model,
    stream: true,
    messages: toOpenAiMessages(messages),
  };
  if (tools && tools.length > 0) {
    body.tools = tools.map((tool) => ({
      type: 'function',
      function: { name: tool.name, description: tool.description, parameters: tool.parameters },
    }));
  }
  const extra = options;
  const contextWindow = normalizeContextWindow(extra.contextWindow);
  if (contextWindow !== null) body.max_tokens = Math.min(ENGINE_DEFAULT_MAX_TOKENS, contextWindow);
  const effort = normalizeReasoningEffort(extra.reasoningEffort);
  if (effort && modelSupportsReasoningEffort('openai', model)) body.reasoning_effort = effort;
  const response = await fetch(url, {
    method: 'POST',
    headers: mergeRequestHeaders(
      {
        'content-type': 'application/json',
        authorization: `Bearer ${provider.apiKey}`,
        ...openCodeSessionHeaders(provider.baseUrl, options.sessionId),
      },
      provider.headers,
    ),
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`LLM request failed: ${errorMessageFromBody(text, response.status, response.statusText)}`);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream')) {
    const payload: unknown = await response.json();
    if (!isRecord(payload)) throw new Error('LLM response was not a JSON object');
    const choice = Array.isArray(payload.choices) && isRecord(payload.choices[0]) ? payload.choices[0] : null;
    const message = choice && isRecord(choice.message) ? choice.message : null;
    const content = message && typeof message.content === 'string' ? message.content : '';
    if (content.length > 0) onDelta?.(content);
    const reasoning = message ? readReasoningText(message) : '';
    if (reasoning.length > 0) emitReasoning(reasoning);
    const usage = parseUsage(payload.usage);
    const toolCalls: ToolCallSpec[] = [];
    if (message && Array.isArray(message.tool_calls)) {
      for (const rawCall of message.tool_calls) {
        if (!isRecord(rawCall)) continue;
        const fn = isRecord(rawCall.function) ? rawCall.function : {};
        const name = typeof fn.name === 'string' ? fn.name : '';
        if (!name) continue;
        toolCalls.push({
          id: typeof rawCall.id === 'string' && rawCall.id.length > 0 ? rawCall.id : `call_${toolCalls.length}`,
          name,
          arguments: typeof fn.arguments === 'string' ? safeParseArguments(fn.arguments) : isRecord(fn.arguments) ? fn.arguments : {},
        });
      }
    }
    return {
      content,
      toolCalls,
      finishReason: choice && typeof choice.finish_reason === 'string' ? choice.finish_reason : undefined,
      ...(reasoning.length > 0 ? { reasoning } : {}),
      ...(usage ? { usage } : {}),
    };
  }

  let content = '';
  let reasoning = '';
  let usage: ChatUsage | undefined;
  let finishReason: string | undefined;
  const pendingCalls = new Map<number, { id: string; name: string; arguments: string }>();
  const toolTextStates = new Map<number, ToolArgumentTextState>();

  await readSseData(
    response,
    (payload) => {
      if (payload === '[DONE]') return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(payload);
      } catch {
        logSseParseFailure();
        return;
      }
      if (!isRecord(parsed)) return;
      if (isRecord(parsed.error) && typeof parsed.error.message === 'string') {
        throw new Error(parsed.error.message);
      }
      usage = mergeUsage(usage, parseUsage(parsed.usage));
      const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
      const choice = isRecord(choices[0]) ? choices[0] : null;
      if (!choice) return;
      const delta = isRecord(choice.delta) ? choice.delta : null;
      if (delta) {
        const reasoningDelta = readReasoningText(delta);
        if (reasoningDelta.length > 0) {
          reasoning += reasoningDelta;
          emitReasoning(reasoningDelta);
        }
        const text = typeof delta.content === 'string' ? delta.content : '';
        if (text.length > 0) {
          content += text;
          onDelta?.(text);
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const rawCall of delta.tool_calls) {
            if (!isRecord(rawCall)) continue;
            const index = typeof rawCall.index === 'number' ? rawCall.index : pendingCalls.size;
            const entry = pendingCalls.get(index) ?? { id: '', name: '', arguments: '' };
            if (typeof rawCall.id === 'string' && rawCall.id.length > 0) entry.id = rawCall.id;
            const fn = isRecord(rawCall.function) ? rawCall.function : null;
            if (fn) {
              if (typeof fn.name === 'string') entry.name += fn.name;
              if (typeof fn.arguments === 'string' && fn.arguments.length > 0) {
                entry.arguments += fn.arguments;
                const textState = advanceToolArgumentText(entry.arguments, toolTextStates.get(index));
                if (textState) toolTextStates.set(index, textState.state);
                options.onToolCallDelta?.({
                  index,
                  id: entry.id || `call_${index}`,
                  name: entry.name,
                  argumentsDelta: fn.arguments,
                  arguments: entry.arguments,
                  ...(textState && textState.delta.length > 0 ? { contentField: textState.state.field, contentDelta: textState.delta } : {}),
                });
              }
            }
            pendingCalls.set(index, entry);
          }
        }
      }
      if (typeof choice.finish_reason === 'string' && choice.finish_reason.length > 0) finishReason = choice.finish_reason;
    },
    signal,
  );

  const toolCalls: ToolCallSpec[] = [...pendingCalls.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([, entry]) => entry.name.length > 0)
    .map(([index, entry]) => ({
      id: entry.id || `call_${index}`,
      name: entry.name,
      arguments: safeParseArguments(entry.arguments),
    }));

  return {
    content,
    toolCalls,
    finishReason,
    ...(reasoning.length > 0 ? { reasoning } : {}),
    ...(usage ? { usage } : {}),
  };
}

interface AnthropicBlock {
  type: string;
  [key: string]: unknown;
}

interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string | AnthropicBlock[];
}

function pushAnthropicMessage(messages: AnthropicMessage[], role: 'user' | 'assistant', blocks: AnthropicBlock[]): void {
  const last = messages[messages.length - 1];
  if (last && last.role === role) {
    const existing: AnthropicBlock[] = typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : last.content;
    last.content = [...existing, ...blocks];
    return;
  }
  messages.push({ role, content: blocks });
}

function toAnthropicMessages(messages: ChatTurnMessage[]): { system: string; messages: AnthropicMessage[] } {
  const systemParts: string[] = [];
  const converted: AnthropicMessage[] = [];
  for (const message of messages) {
    if (message.role === 'system') {
      if (message.content.trim().length > 0) systemParts.push(message.content);
      continue;
    }
    if (message.role === 'user') {
      const blocks: AnthropicBlock[] = [];
      if (message.content.length > 0 || !message.images || message.images.length === 0) {
        blocks.push({ type: 'text', text: message.content });
      }
      for (const image of message.images ?? []) {
        blocks.push({
          type: 'image',
          source: { type: 'base64', media_type: imageMimeType(image), data: imageBase64Data(image) },
        });
      }
      pushAnthropicMessage(converted, 'user', blocks);
      continue;
    }
    if (message.role === 'assistant') {
      const blocks: AnthropicBlock[] = [];
      if (message.content.length > 0) blocks.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls ?? []) {
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments ?? {} });
      }
      if (blocks.length === 0) blocks.push({ type: 'text', text: ' ' });
      pushAnthropicMessage(converted, 'assistant', blocks);
      continue;
    }
    if (message.role === 'tool') {
      pushAnthropicMessage(converted, 'user', [
        { type: 'tool_result', tool_use_id: message.toolCallId ?? '', content: message.content },
      ]);
    }
  }
  return { system: systemParts.join('\n\n'), messages: converted };
}

async function streamAnthropic(options: StreamChatOptions): Promise<StreamChatResult> {
  const { provider, model, messages, tools, signal, onDelta } = options;
  const emitReasoning = (text: string): void => {
    if (text.length > 0) options.onReasoningDelta?.(text);
  };
  const base = provider.baseUrl.endsWith('/v1') ? provider.baseUrl : `${provider.baseUrl}/v1`;
  const url = `${base}/messages`;
  const converted = toAnthropicMessages(messages);
  const extra = options;
  const contextWindow = normalizeContextWindow(extra.contextWindow);
  const maxTokens = contextWindow !== null ? Math.min(ENGINE_DEFAULT_MAX_TOKENS, contextWindow) : ENGINE_DEFAULT_MAX_TOKENS;
  const body: Record<string, unknown> = {
    model,
    max_tokens: maxTokens,
    stream: true,
    messages: converted.messages,
  };
  if (converted.system.length > 0) body.system = converted.system;
  if (tools && tools.length > 0) {
    body.tools = tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.parameters,
    }));
  }
  const effort = normalizeReasoningEffort(extra.reasoningEffort);
  if (effort && modelSupportsReasoningEffort('anthropic', model)) body.output_config = { effort };
  const response = await fetch(url, {
    method: 'POST',
    headers: mergeRequestHeaders(
      {
        'content-type': 'application/json',
        'x-api-key': provider.apiKey,
        'anthropic-version': '2023-06-01',
        ...openCodeSessionHeaders(provider.baseUrl, options.sessionId),
      },
      provider.headers,
    ),
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`LLM request failed: ${errorMessageFromBody(text, response.status, response.statusText)}`);
  }

  let content = '';
  let reasoning = '';
  let usage: ChatUsage | undefined;
  let finishReason: string | undefined;
  const toolBlocks = new Map<
    number,
    { id: string; name: string; inputJson: string; initialInput?: Record<string, unknown>; textState?: ToolArgumentTextState }
  >();

  const flushToolBlocks = (): ToolCallSpec[] => {
    const calls: ToolCallSpec[] = [];
    for (const index of [...toolBlocks.keys()].sort((a, b) => a - b)) {
      const block = toolBlocks.get(index);
      if (!block || !block.name) continue;
      const parsed = block.inputJson.trim().length > 0 ? safeParseArguments(block.inputJson) : (block.initialInput ?? {});
      calls.push({ id: block.id || `toolu_${index}`, name: block.name, arguments: parsed });
    }
    return calls;
  };

  await readSseData(
    response,
    (payload) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(payload);
      } catch {
        logSseParseFailure();
        return;
      }
      if (!isRecord(parsed)) return;
      const type = typeof parsed.type === 'string' ? parsed.type : '';
      if (type === 'error') {
        const error = isRecord(parsed.error) ? parsed.error : {};
        throw new Error(typeof error.message === 'string' ? error.message : 'Anthropic stream error');
      }
      if (type === 'message_start') {
        const message = isRecord(parsed.message) ? parsed.message : null;
        usage = mergeUsage(usage, message ? parseUsage(message.usage) : undefined);
        return;
      }
      if (type === 'content_block_start') {
        const index = typeof parsed.index === 'number' ? parsed.index : 0;
        const block = isRecord(parsed.content_block) ? parsed.content_block : null;
        if (!block) return;
        if (block.type === 'tool_use') {
          toolBlocks.set(index, {
            id: typeof block.id === 'string' ? block.id : '',
            name: typeof block.name === 'string' ? block.name : '',
            inputJson: '',
            initialInput: isRecord(block.input) ? block.input : undefined,
          });
        }
        return;
      }
      if (type === 'content_block_delta') {
        const index = typeof parsed.index === 'number' ? parsed.index : 0;
        const delta = isRecord(parsed.delta) ? parsed.delta : null;
        if (!delta) return;
        if (delta.type === 'text_delta' && typeof delta.text === 'string' && delta.text.length > 0) {
          content += delta.text;
          onDelta?.(delta.text);
        } else if (delta.type === 'thinking_delta') {
          const thinking = typeof delta.thinking === 'string' ? delta.thinking : typeof delta.text === 'string' ? delta.text : '';
          if (thinking.length > 0) {
            reasoning += thinking;
            emitReasoning(thinking);
          }
        } else if (delta.type === 'input_json_delta' && typeof delta.partial_json === 'string') {
          const block = toolBlocks.get(index);
          if (block && delta.partial_json.length > 0) {
            block.inputJson += delta.partial_json;
            const textState = advanceToolArgumentText(block.inputJson, block.textState);
            if (textState) block.textState = textState.state;
            options.onToolCallDelta?.({
              index,
              id: block.id || `toolu_${index}`,
              name: block.name,
              argumentsDelta: delta.partial_json,
              arguments: block.inputJson,
              ...(textState && textState.delta.length > 0 ? { contentField: textState.state.field, contentDelta: textState.delta } : {}),
            });
          }
        }
        return;
      }
      if (type === 'message_delta') {
        usage = mergeUsage(usage, parseUsage(parsed.usage));
        const delta = isRecord(parsed.delta) ? parsed.delta : null;
        if (delta && typeof delta.stop_reason === 'string') finishReason = delta.stop_reason;
      }
    },
    signal,
  );

  return {
    content,
    toolCalls: flushToolBlocks(),
    finishReason,
    ...(reasoning.length > 0 ? { reasoning } : {}),
    ...(usage ? { usage } : {}),
  };
}

export async function streamChat(options: StreamChatOptions): Promise<StreamChatResult> {
  if (options.provider.kind === 'anthropic') return streamAnthropic(options);
  return streamOpenAiCompatible(options);
}
