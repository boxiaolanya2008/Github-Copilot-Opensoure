import {
  LLM_ERROR_CODES,
  LlmRequestError,
  imageBase64Data,
  imageMimeType,
  isLlmProviderKind,
  mergeRequestHeaders,
  modelSupportsReasoningEffort,
  normalizeBaseUrl,
  normalizeContextWindow,
  normalizeReasoningEffort,
  openCodeSessionHeaders,
  type LlmChatMessage,
  type LlmImageAttachment,
  type LlmProviderKind,
  type LlmStreamResult,
  type LlmToolCall,
  type LlmToolDefinition,
  type LlmUsage,
  type ModelProviderRecord,
  type ProviderHeaders,
  type ProviderTestResult,
} from '../../../shared/src/domain/llm';

const ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_ERROR_BODY_CHARS = 1_000;
const MAX_DETAIL_CHARS = 400;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function joinUrl(base: string, suffix: string): string {
  return `${base.replace(/\/+$/, '')}${suffix}`;
}

function anthropicUrl(baseUrl: string, path: string): string {
  const trimmed = baseUrl.replace(/\/+$/, '');
  if (/\/v1$/i.test(trimmed)) return `${trimmed}${path}`;
  return `${trimmed}/v1${path}`;
}

function providerLabel(provider: Pick<ModelProviderRecord, 'kind'>): string {
  return provider.kind === 'anthropic' ? 'Anthropic' : 'OpenAI';
}

function extractApiErrorMessage(bodyText: string, fallback: string): string {
  try {
    const json: unknown = JSON.parse(bodyText);
    if (isRecord(json)) {
      const error = json.error;
      if (typeof error === 'string' && error.trim()) return error.trim();
      if (isRecord(error)) {
        const message = asString(error.message);
        if (message) return message;
        const type = asString(error.type);
        if (type) return type;
      }
      const message = asString(json.message);
      if (message) return message;
    }
  } catch {
    // Non-JSON error bodies are reported as trimmed plain text below.
  }
  const trimmed = bodyText.trim();
  return trimmed ? trimmed.slice(0, MAX_DETAIL_CHARS) : fallback;
}

function toLlmError(err: unknown, context: string): LlmRequestError {
  if (err instanceof LlmRequestError) return err;
  if (err instanceof Error) {
    if (err.name === 'AbortError') return new LlmRequestError('Request aborted', { code: LLM_ERROR_CODES.aborted });
    if (err.name === 'TimeoutError') return new LlmRequestError('Request timed out.', { code: LLM_ERROR_CODES.requestFailed });
    const cause = (err as { cause?: unknown }).cause;
    let causeText = '';
    if (cause instanceof Error) causeText = ` (${cause.message})`;
    else if (isRecord(cause) && typeof cause.code === 'string') causeText = ` (${cause.code})`;
    return new LlmRequestError(`${context}: ${err.message}${causeText}`, { code: LLM_ERROR_CODES.requestFailed });
  }
  return new LlmRequestError(`${context}: ${String(err)}`, { code: LLM_ERROR_CODES.requestFailed });
}

async function requestWithErrors(url: string, init: RequestInit, label: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (err) {
    throw toLlmError(err, `${label}: unable to reach ${url}`);
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    const detail = extractApiErrorMessage(body, response.statusText || 'Request failed');
    throw new LlmRequestError(`${label} (${response.status}): ${detail}`, {
      status: response.status,
      body: body.slice(0, MAX_ERROR_BODY_CHARS),
      code: LLM_ERROR_CODES.requestFailed,
    });
  }
  return response;
}

function combineAbortWithTimeout(signal: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onAbort = () => {
    controller.abort(signal?.reason ?? new LlmRequestError('Request aborted', { code: LLM_ERROR_CODES.aborted }));
  };
  if (signal) {
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => {
    controller.abort(new LlmRequestError(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`, { code: LLM_ERROR_CODES.requestFailed }));
  }, timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    },
  };
}

function buildHeaders(
  kind: LlmProviderKind,
  apiKey: string,
  streaming: boolean,
  custom: ProviderHeaders | null | undefined,
  baseUrl: string | undefined,
  sessionId: string | undefined,
): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: streaming ? 'text/event-stream' : 'application/json',
  };
  if (kind === 'anthropic') {
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    if (apiKey) headers['x-api-key'] = apiKey;
  } else if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  return mergeRequestHeaders({ ...headers, ...openCodeSessionHeaders(baseUrl, sessionId) }, custom);
}

function buildModelListHeaders(
  kind: LlmProviderKind,
  apiKey: string,
  custom?: ProviderHeaders | null,
  baseUrl?: string,
): Record<string, string> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (kind === 'anthropic') {
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    if (apiKey) headers['x-api-key'] = apiKey;
  } else if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  return mergeRequestHeaders({ ...headers, ...openCodeSessionHeaders(baseUrl) }, custom);
}

function extractModelIds(json: unknown): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  const pushId = (value: unknown) => {
    if (typeof value !== 'string') return;
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    ids.push(trimmed);
  };
  if (Array.isArray(json)) {
    for (const item of json) {
      if (typeof item === 'string') pushId(item);
      else if (isRecord(item)) pushId(item.id ?? item.name ?? item.model);
    }
  } else if (isRecord(json)) {
    const list = Array.isArray(json.data) ? json.data : Array.isArray(json.models) ? json.models : [];
    for (const item of list) {
      if (typeof item === 'string') pushId(item);
      else if (isRecord(item)) pushId(item.id ?? item.name ?? item.model);
    }
  }
  return ids.sort((a, b) => a.localeCompare(b));
}

export async function fetchProviderModels(
  provider: Pick<ModelProviderRecord, 'kind' | 'baseUrl' | 'apiKey'> & { headers?: ProviderHeaders },
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<string[]> {
  if (!isLlmProviderKind(provider.kind)) {
    throw new LlmRequestError(`Unsupported provider kind: ${String(provider.kind)}`, { code: LLM_ERROR_CODES.requestFailed });
  }
  const base = normalizeBaseUrl(provider.kind, provider.baseUrl);
  const url = provider.kind === 'anthropic' ? `${anthropicUrl(base, '/models')}?limit=1000` : joinUrl(base, '/models');
  const timeout = combineAbortWithTimeout(options.signal, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const label = `${providerLabel(provider)} model list failed`;
    const response = await requestWithErrors(
      url,
      { method: 'GET', headers: buildModelListHeaders(provider.kind, provider.apiKey, provider.headers, base), signal: timeout.signal },
      label,
    );
    const json: unknown = await response.json().catch(() => null);
    return extractModelIds(json);
  } finally {
    timeout.cleanup();
  }
}

export async function testProviderConnection(
  provider: Pick<ModelProviderRecord, 'kind' | 'baseUrl' | 'apiKey'> & { headers?: ProviderHeaders },
): Promise<Omit<ProviderTestResult, 'provider_id'>> {
  const startedAt = Date.now();
  try {
    const models = await fetchProviderModels(provider, { timeoutMs: DEFAULT_TIMEOUT_MS });
    const latency = Date.now() - startedAt;
    const noun = models.length === 1 ? 'model' : 'models';
    return {
      ok: true,
      status: 'ok',
      message: `Connection succeeded. ${models.length} ${noun} available.`,
      latency_ms: latency,
      models,
    };
  } catch (err) {
    const latency = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 'error', message, latency_ms: latency };
  }
}

export interface SseEvent {
  event: string | null;
  data: string;
}

export interface ToolCallStreamDelta {
  index: number;
  id: string;
  name: string;
  argumentsDelta: string;
  arguments: string;
  contentField?: string;
  contentDelta?: string;
}

export interface ToolArgumentTextState {
  field: string;
  length: number;
}

const STREAMED_STRING_FIELD_PATTERN = /"(content|new_string|new_str|file_text|text|old_string)"\s*:\s*"/;

function decodePartialJsonString(raw: string): string {
  let out = '';
  for (let index = 0; index < raw.length; index += 1) {
    const ch = raw[index];
    if (ch === '"') break;
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    if (index + 1 >= raw.length) break;
    const escape = raw[index + 1];
    if (escape === 'u') {
      const hex = raw.slice(index + 2, index + 6);
      if (hex.length < 4 || !/^[0-9a-fA-F]{4}$/.test(hex)) break;
      out += String.fromCharCode(parseInt(hex, 16));
      index += 5;
      continue;
    }
    const simple: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
    if (escape in simple) {
      out += simple[escape];
      index += 1;
      continue;
    }
    break;
  }
  return out;
}

export function advanceToolArgumentText(
  argumentsJson: string,
  previous: ToolArgumentTextState | undefined,
): { state: ToolArgumentTextState; delta: string } | null {
  let state = previous;
  if (!state) {
    const match = STREAMED_STRING_FIELD_PATTERN.exec(argumentsJson);
    if (!match) return null;
    state = { field: match[1], length: 0 };
  }
  const fieldPattern = new RegExp(`"${state.field}"\\s*:\\s*"`);
  const match = fieldPattern.exec(argumentsJson);
  if (!match) return null;
  const decoded = decodePartialJsonString(argumentsJson.slice(match.index + match[0].length));
  const next = { field: state.field, length: decoded.length };
  return { state: next, delta: decoded.slice(Math.min(state.length, decoded.length)) };
}

export async function* readSseStream(stream: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const parseBlock = (block: string): SseEvent | null => {
    let event: string | null = null;
    const dataLines: string[] = [];
    for (const rawLine of block.split(/\r?\n/)) {
      if (!rawLine || rawLine.startsWith(':')) continue;
      const colon = rawLine.indexOf(':');
      const field = colon === -1 ? rawLine : rawLine.slice(0, colon);
      let value = colon === -1 ? '' : rawLine.slice(colon + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'event') event = value;
      else if (field === 'data') dataLines.push(value);
    }
    if (dataLines.length === 0) return null;
    return { event, data: dataLines.join('\n') };
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let match = /\r?\n\r?\n/.exec(buffer);
      while (match) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        const parsed = parseBlock(block);
        if (parsed) yield parsed;
        match = /\r?\n\r?\n/.exec(buffer);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      const parsed = parseBlock(buffer);
      if (parsed) yield parsed;
    }
  } finally {
    reader.releaseLock();
  }
}

export function openAiUserContent(content: string, images: LlmImageAttachment[]): Array<Record<string, unknown>> {
  return [
    { type: 'text', text: content },
    ...images.map((image) => ({ type: 'image_url', image_url: { url: image.dataUrl } })),
  ];
}

export function anthropicImageBlocks(images: LlmImageAttachment[]): AnthropicContentBlock[] {
  return images.map((image) => ({
    type: 'image',
    source: { type: 'base64', media_type: imageMimeType(image), data: imageBase64Data(image) },
  }));
}

function toOpenAiMessages(messages: LlmChatMessage[]): Record<string, unknown>[] {
  return messages.map((message) => {
    if (message.role === 'user' && message.images && message.images.length > 0) {
      return { role: 'user', content: openAiUserContent(message.content ?? '', message.images) };
    }
    if (message.role === 'tool') {
      return { role: 'tool', tool_call_id: message.toolCallId ?? '', content: message.content ?? '' };
    }
    if (message.role === 'assistant') {
      const payload: Record<string, unknown> = { role: 'assistant', content: message.content ?? null };
      if (message.toolCalls && message.toolCalls.length > 0) {
        payload.tool_calls = message.toolCalls.map((call) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: call.arguments },
        }));
      }
      if (payload.content === null && !payload.tool_calls) payload.content = '';
      return payload;
    }
    return { role: message.role, content: message.content ?? '' };
  });
}

function toOpenAiTools(tools: LlmToolDefinition[]): Record<string, unknown>[] {
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description ?? '',
      parameters: tool.parameters ?? { type: 'object', properties: {} },
    },
  }));
}

function readUsage(raw: unknown): LlmUsage | undefined {
  if (!isRecord(raw)) return undefined;
  const input = asNumber(raw.prompt_tokens) ?? asNumber(raw.input_tokens);
  const output = asNumber(raw.completion_tokens) ?? asNumber(raw.output_tokens);
  const usage: LlmUsage = {};
  if (input !== undefined) usage.inputTokens = input;
  if (output !== undefined) usage.outputTokens = output;
  return usage.inputTokens === undefined && usage.outputTokens === undefined ? undefined : usage;
}

function mergeUsage(base: LlmUsage | undefined, patch: LlmUsage | undefined): LlmUsage | undefined {
  if (!base) return patch;
  if (!patch) return base;
  const merged: LlmUsage = {};
  const input = patch.inputTokens ?? base.inputTokens;
  const output = patch.outputTokens ?? base.outputTokens;
  if (input !== undefined) merged.inputTokens = input;
  if (output !== undefined) merged.outputTokens = output;
  return merged;
}

interface PartialToolCall {
  id: string;
  name: string;
  arguments: string;
}

function finalizeToolCalls(map: Map<number, PartialToolCall>): LlmToolCall[] {
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, call]) => ({
      id: call.id || `call_${index}`,
      name: call.name,
      arguments: call.arguments.trim() ? call.arguments : '{}',
    }))
    .filter((call) => call.name.length > 0);
}

export const DEFAULT_ANTHROPIC_MAX_TOKENS = 4096;

// contextWindow is a budget ceiling, not a provider field: it caps the output max_tokens budget
// without ever being sent on the wire (providers reject unknown context budget fields).
export function resolveEffectiveMaxTokens(
  kind: LlmProviderKind,
  maxTokens?: number,
  contextWindow?: number | null,
): number | undefined {
  const ceiling = normalizeContextWindow(contextWindow);
  const requested = typeof maxTokens === 'number' && Number.isFinite(maxTokens) && maxTokens > 0 ? Math.floor(maxTokens) : undefined;
  const base = requested ?? (kind === 'anthropic' || ceiling !== null ? DEFAULT_ANTHROPIC_MAX_TOKENS : undefined);
  if (base === undefined) return undefined;
  return ceiling !== null ? Math.min(base, ceiling) : base;
}

function reasoningFields(
  kind: LlmProviderKind,
  model: string,
  reasoningEffort: StreamChatOptions['reasoningEffort'],
): Record<string, unknown> {
  const effort = normalizeReasoningEffort(reasoningEffort);
  if (!effort || !modelSupportsReasoningEffort(kind, model)) return {};
  return kind === 'anthropic' ? { output_config: { effort } } : { reasoning_effort: effort };
}

export type ChatRequestBodyOptions = Pick<
  StreamChatOptions,
  'model' | 'messages' | 'tools' | 'maxTokens' | 'temperature' | 'reasoningEffort' | 'contextWindow'
>;

export function buildOpenAiChatBody(options: ChatRequestBodyOptions): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: options.model,
    messages: toOpenAiMessages(options.messages),
    stream: true,
  };
  if (options.tools && options.tools.length > 0) body.tools = toOpenAiTools(options.tools);
  const maxTokens = resolveEffectiveMaxTokens('openai', options.maxTokens, options.contextWindow);
  if (maxTokens !== undefined) body.max_tokens = maxTokens;
  if (options.temperature !== undefined) body.temperature = options.temperature;
  Object.assign(body, reasoningFields('openai', options.model, options.reasoningEffort));
  return body;
}

export function buildAnthropicChatBody(options: ChatRequestBodyOptions): Record<string, unknown> {
  const converted = toAnthropicRequest(options.messages);
  const body: Record<string, unknown> = {
    model: options.model,
    max_tokens: resolveEffectiveMaxTokens('anthropic', options.maxTokens, options.contextWindow) ?? DEFAULT_ANTHROPIC_MAX_TOKENS,
    stream: true,
    messages: converted.messages,
  };
  if (converted.system) body.system = converted.system;
  if (options.temperature !== undefined) body.temperature = options.temperature;
  if (options.tools && options.tools.length > 0) {
    body.tools = options.tools.map((tool) => ({
      name: tool.name,
      description: tool.description ?? '',
      input_schema: tool.parameters ?? { type: 'object', properties: {} },
    }));
  }
  Object.assign(body, reasoningFields('anthropic', options.model, options.reasoningEffort));
  return body;
}

async function streamOpenAiChat(options: StreamChatOptions): Promise<LlmStreamResult> {
  const { provider, signal } = options;
  const label = `${providerLabel(provider)} chat request failed`;
  const base = normalizeBaseUrl('openai', provider.baseUrl);
  const body = buildOpenAiChatBody(options);

  const response = await requestWithErrors(
    joinUrl(base, '/chat/completions'),
    { method: 'POST', headers: buildHeaders('openai', provider.apiKey, true, provider.headers, base, options.sessionId), body: JSON.stringify(body), signal },
    label,
  );

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream') && contentType.includes('application/json')) {
    const json: unknown = await response.json();
    return handleOpenAiJsonCompletion(json, options);
  }
  if (!response.body) throw new LlmRequestError(`${label}: response has no body`, { code: LLM_ERROR_CODES.requestFailed });

  let text = '';
  let finishReason: string | null = null;
  let usage: LlmUsage | undefined;
  const pendingTools = new Map<number, PartialToolCall>();
  const toolTextStates = new Map<number, ToolArgumentTextState>();

  for await (const event of readSseStream(response.body)) {
    const data = event.data.trim();
    if (!data) continue;
    if (data === '[DONE]') break;
    let chunk: unknown;
    try {
      chunk = JSON.parse(data);
    } catch {
      continue;
    }
    if (!isRecord(chunk)) continue;
    if (isRecord(chunk.error)) {
      throw new LlmRequestError(`${label}: ${asString(chunk.error.message) ?? 'unknown error'}`, { code: LLM_ERROR_CODES.requestFailed });
    }
    const chunkUsage = readUsage(chunk.usage);
    if (chunkUsage) usage = chunkUsage;
    const choices = Array.isArray(chunk.choices) ? chunk.choices : [];
    const choice = isRecord(choices[0]) ? choices[0] : null;
    if (!choice) continue;
    const reason = asString(choice.finish_reason);
    if (reason) finishReason = reason;
    const delta = isRecord(choice.delta) ? choice.delta : {};
    if (typeof delta.content === 'string' && delta.content.length > 0) {
      text += delta.content;
      options.onDelta?.(delta.content);
    }
    const toolDeltas = Array.isArray(delta.tool_calls) ? delta.tool_calls : [];
    for (const rawCall of toolDeltas) {
      if (!isRecord(rawCall)) continue;
      const index = typeof rawCall.index === 'number' ? rawCall.index : pendingTools.size;
      const entry = pendingTools.get(index) ?? { id: '', name: '', arguments: '' };
      const id = asString(rawCall.id);
      if (id) entry.id = id;
      const fn = isRecord(rawCall.function) ? rawCall.function : {};
      if (typeof fn.name === 'string' && fn.name.length > 0) entry.name += fn.name;
      const fragment = typeof fn.arguments === 'string' ? fn.arguments : '';
      if (fragment.length > 0) {
        entry.arguments += fragment;
        const textState = advanceToolArgumentText(entry.arguments, toolTextStates.get(index));
        if (textState) toolTextStates.set(index, textState.state);
        options.onToolCallDelta?.({
          index,
          id: entry.id || `call_${index}`,
          name: entry.name,
          argumentsDelta: fragment,
          arguments: entry.arguments,
          ...(textState && textState.delta.length > 0 ? { contentField: textState.state.field, contentDelta: textState.delta } : {}),
        });
      }
      pendingTools.set(index, entry);
    }
  }

  const toolCalls = finalizeToolCalls(pendingTools);
  for (const call of toolCalls) options.onToolCall?.(call);
  const result: LlmStreamResult = { text, toolCalls, finishReason, usage };
  if (!result.usage) delete result.usage;
  return result;
}

function handleOpenAiJsonCompletion(json: unknown, options: StreamChatOptions): LlmStreamResult {
  if (!isRecord(json)) throw new LlmRequestError('OpenAI returned an invalid response body.', { code: LLM_ERROR_CODES.requestFailed });
  if (isRecord(json.error)) {
    throw new LlmRequestError(`OpenAI chat request failed: ${asString(json.error.message) ?? 'unknown error'}`, { code: LLM_ERROR_CODES.requestFailed });
  }
  const choices = Array.isArray(json.choices) ? json.choices : [];
  const choice = isRecord(choices[0]) ? choices[0] : {};
  const message = isRecord(choice.message) ? choice.message : {};
  let text = typeof message.content === 'string' ? message.content : '';
  if (text) options.onDelta?.(text);
  const rawCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const toolCalls: LlmToolCall[] = [];
  rawCalls.forEach((rawCall, index) => {
    if (!isRecord(rawCall)) return;
    const fn = isRecord(rawCall.function) ? rawCall.function : {};
    const name = asString(fn.name) ?? '';
    if (!name) return;
    const args = typeof fn.arguments === 'string' && fn.arguments.trim() ? fn.arguments : '{}';
    toolCalls.push({ id: asString(rawCall.id) ?? `call_${index}`, name, arguments: args });
  });
  for (const call of toolCalls) options.onToolCall?.(call);
  const result: LlmStreamResult = {
    text,
    toolCalls,
    finishReason: asString(choice.finish_reason) ?? null,
    usage: readUsage(json.usage),
  };
  if (!result.usage) delete result.usage;
  return result;
}

type AnthropicContentBlock = Record<string, unknown>;

function toAnthropicRequest(messages: LlmChatMessage[]): {
  system?: string;
  messages: Array<{ role: 'user' | 'assistant'; content: AnthropicContentBlock[] }>;
} {
  const systemParts: string[] = [];
  const converted: Array<{ role: 'user' | 'assistant'; content: AnthropicContentBlock[] }> = [];
  const push = (role: 'user' | 'assistant', blocks: AnthropicContentBlock[]) => {
    if (blocks.length === 0) return;
    const last = converted[converted.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else converted.push({ role, content: [...blocks] });
  };
  for (const message of messages) {
    if (message.role === 'system') {
      if (message.content) systemParts.push(message.content);
      continue;
    }
    if (message.role === 'user') {
      const images = message.images ?? [];
      if (images.length > 0) {
        const content = message.content ?? '';
        push('user', [...(content.length > 0 ? [{ type: 'text', text: content }] : []), ...anthropicImageBlocks(images)]);
      } else {
        push('user', [{ type: 'text', text: message.content ?? '' }]);
      }
      continue;
    }
    if (message.role === 'assistant') {
      const blocks: AnthropicContentBlock[] = [];
      if (message.content) blocks.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls ?? []) {
        let input: Record<string, unknown> = {};
        if (call.arguments) {
          try {
            const parsed: unknown = JSON.parse(call.arguments);
            if (isRecord(parsed)) input = parsed;
          } catch {
            input = {};
          }
        }
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input });
      }
      if (blocks.length === 0) blocks.push({ type: 'text', text: '' });
      push('assistant', blocks);
      continue;
    }
    if (message.role === 'tool') {
      push('user', [{ type: 'tool_result', tool_use_id: message.toolCallId ?? '', content: message.content ?? '' }]);
    }
  }
  if (converted.length === 0) converted.push({ role: 'user', content: [{ type: 'text', text: '' }] });
  if (converted[0].role !== 'user') converted.unshift({ role: 'user', content: [{ type: 'text', text: 'Continue.' }] });
  const system = systemParts.join('\n\n');
  return system ? { system, messages: converted } : { messages: converted };
}

async function streamAnthropicChat(options: StreamChatOptions): Promise<LlmStreamResult> {
  const { provider, signal } = options;
  const label = 'Anthropic chat request failed';
  const base = normalizeBaseUrl('anthropic', provider.baseUrl);
  const body = buildAnthropicChatBody(options);

  const response = await requestWithErrors(
    anthropicUrl(base, '/messages'),
    { method: 'POST', headers: buildHeaders('anthropic', provider.apiKey, true, provider.headers, base, options.sessionId), body: JSON.stringify(body), signal },
    label,
  );

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream') && contentType.includes('application/json')) {
    const json: unknown = await response.json();
    return handleAnthropicJsonCompletion(json, options);
  }
  if (!response.body) throw new LlmRequestError(`${label}: response has no body`, { code: LLM_ERROR_CODES.requestFailed });

  let text = '';
  let finishReason: string | null = null;
  let usage: LlmUsage | undefined;
  const toolBlocks = new Map<number, PartialToolCall>();
  const toolTextStates = new Map<number, ToolArgumentTextState>();
  const completedCalls: LlmToolCall[] = [];

  const finishToolBlock = (index: number) => {
    const block = toolBlocks.get(index);
    if (!block) return;
    toolBlocks.delete(index);
    if (!block.name) return;
    const call: LlmToolCall = {
      id: block.id || `toolu_${index}`,
      name: block.name,
      arguments: block.arguments.trim() ? block.arguments : '{}',
    };
    completedCalls.push(call);
    options.onToolCall?.(call);
  };

  for await (const event of readSseStream(response.body)) {
    const data = event.data.trim();
    if (!data) continue;
    let payload: unknown;
    try {
      payload = JSON.parse(data);
    } catch {
      continue;
    }
    if (!isRecord(payload)) continue;
    const type = asString(payload.type) ?? event.event;
    if (type === 'error') {
      const detail = isRecord(payload.error)
        ? asString(payload.error.message) ?? asString(payload.error.type)
        : asString(payload.error);
      throw new LlmRequestError(`${label}: ${detail ?? 'unknown error'}`, { code: LLM_ERROR_CODES.requestFailed });
    }
    if (type === 'message_start') {
      const message = isRecord(payload.message) ? payload.message : {};
      const startUsage = readUsage(message.usage);
      if (startUsage) usage = mergeUsage(usage, startUsage);
      continue;
    }
    if (type === 'content_block_start') {
      const index = asNumber(payload.index) ?? toolBlocks.size;
      const block = isRecord(payload.content_block) ? payload.content_block : {};
      if (block.type === 'tool_use') {
        toolBlocks.set(index, {
          id: asString(block.id) ?? '',
          name: asString(block.name) ?? '',
          arguments: '',
        });
      } else if (block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
        text += block.text;
        options.onDelta?.(block.text);
      }
      continue;
    }
    if (type === 'content_block_delta') {
      const index = asNumber(payload.index) ?? 0;
      const delta = isRecord(payload.delta) ? payload.delta : {};
      if (delta.type === 'text_delta' && typeof delta.text === 'string' && delta.text.length > 0) {
        text += delta.text;
        options.onDelta?.(delta.text);
      } else if (delta.type === 'input_json_delta' && typeof delta.partial_json === 'string') {
        const block = toolBlocks.get(index);
        if (block && delta.partial_json.length > 0) {
          block.arguments += delta.partial_json;
          const textState = advanceToolArgumentText(block.arguments, toolTextStates.get(index));
          if (textState) toolTextStates.set(index, textState.state);
          options.onToolCallDelta?.({
            index,
            id: block.id || `toolu_${index}`,
            name: block.name,
            argumentsDelta: delta.partial_json,
            arguments: block.arguments,
            ...(textState && textState.delta.length > 0 ? { contentField: textState.state.field, contentDelta: textState.delta } : {}),
          });
        }
      }
      continue;
    }
    if (type === 'content_block_stop') {
      finishToolBlock(asNumber(payload.index) ?? 0);
      continue;
    }
    if (type === 'message_delta') {
      const delta = isRecord(payload.delta) ? payload.delta : {};
      const reason = asString(delta.stop_reason);
      if (reason) finishReason = reason;
      const deltaUsage = readUsage(payload.usage);
      if (deltaUsage) usage = mergeUsage(usage, deltaUsage);
      continue;
    }
    if (type === 'message_stop') break;
  }

  for (const index of [...toolBlocks.keys()]) finishToolBlock(index);
  const result: LlmStreamResult = { text, toolCalls: completedCalls, finishReason, usage };
  if (!result.usage) delete result.usage;
  return result;
}

function handleAnthropicJsonCompletion(json: unknown, options: StreamChatOptions): LlmStreamResult {
  if (!isRecord(json)) throw new LlmRequestError('Anthropic returned an invalid response body.', { code: LLM_ERROR_CODES.requestFailed });
  if (isRecord(json.error)) {
    throw new LlmRequestError(`Anthropic chat request failed: ${asString(json.error.message) ?? 'unknown error'}`, {
      code: LLM_ERROR_CODES.requestFailed,
    });
  }
  const blocks = Array.isArray(json.content) ? json.content : [];
  let text = '';
  const toolCalls: LlmToolCall[] = [];
  for (const rawBlock of blocks) {
    if (!isRecord(rawBlock)) continue;
    if (rawBlock.type === 'text' && typeof rawBlock.text === 'string') {
      text += rawBlock.text;
      if (rawBlock.text) options.onDelta?.(rawBlock.text);
    } else if (rawBlock.type === 'tool_use') {
      const name = asString(rawBlock.name) ?? '';
      if (!name) continue;
      const input = isRecord(rawBlock.input) ? rawBlock.input : {};
      toolCalls.push({ id: asString(rawBlock.id) ?? `toolu_${toolCalls.length}`, name, arguments: JSON.stringify(input) });
    }
  }
  for (const call of toolCalls) options.onToolCall?.(call);
  const result: LlmStreamResult = {
    text,
    toolCalls,
    finishReason: asString(json.stop_reason) ?? null,
    usage: readUsage(json.usage),
  };
  if (!result.usage) delete result.usage;
  return result;
}

export interface StreamChatOptions {
  provider: Pick<ModelProviderRecord, 'id' | 'name' | 'kind' | 'baseUrl' | 'apiKey'> & { headers?: ProviderHeaders };
  model: string;
  messages: LlmChatMessage[];
  tools?: LlmToolDefinition[];
  /** Stable id used for the x-opencode-session header on opencode.ai providers. */
  sessionId?: string;
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  reasoningEffort?: string | null;
  contextWindow?: number | null;
  onDelta?: (text: string) => void;
  onToolCallDelta?: (delta: ToolCallStreamDelta) => void;
  onToolCall?: (toolCall: LlmToolCall) => void;
  onDone?: (result: LlmStreamResult) => void;
  onError?: (error: LlmRequestError) => void;
}

export async function streamChat(options: StreamChatOptions): Promise<LlmStreamResult> {
  try {
    if (options.signal?.aborted) {
      throw new LlmRequestError('Request aborted', { code: LLM_ERROR_CODES.aborted });
    }
    if (!isLlmProviderKind(options.provider.kind)) {
      throw new LlmRequestError(`Unsupported provider kind: ${String(options.provider.kind)}`, { code: LLM_ERROR_CODES.requestFailed });
    }
    const result = options.provider.kind === 'anthropic' ? await streamAnthropicChat(options) : await streamOpenAiChat(options);
    options.onDone?.(result);
    return result;
  } catch (err) {
    const error = toLlmError(err, 'LLM request failed');
    if (error.code !== LLM_ERROR_CODES.aborted) options.onError?.(error);
    throw error;
  }
}
