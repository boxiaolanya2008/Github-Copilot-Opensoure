export const LLM_PROVIDER_KINDS = ['openai', 'anthropic'] as const;

export type LlmProviderKind = (typeof LLM_PROVIDER_KINDS)[number];

export function isLlmProviderKind(value: unknown): value is LlmProviderKind {
  return value === 'openai' || value === 'anthropic';
}

export const DEFAULT_PROVIDER_BASE_URLS: Record<LlmProviderKind, string> = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
};

export const LLM_PROVIDER_LABELS: Record<LlmProviderKind, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
};

export const LLM_PROVIDER_DESCRIPTIONS: Record<LlmProviderKind, string> = {
  openai: 'Hosted models over the Chat Completions API.',
  anthropic: 'Hosted Claude models over the Messages API.',
};

export const MODEL_PROVIDERS_COLLECTION = 'model_providers';
export const ACTIVE_MODEL_KV_KEY = 'active_model';
export const MODEL_ID_SEPARATOR = '::';
export const AUTO_MODEL_ID = 'auto';

export const REASONING_EFFORTS = ['low', 'high', 'max'] as const;

export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export const CONTEXT_WINDOW_OPTIONS = [128_000, 200_000, 1_000_000] as const;

export const DEFAULT_MODEL_CONTEXT_WINDOW: number = CONTEXT_WINDOW_OPTIONS[0];

export function normalizeReasoningEffort(value: unknown): ReasoningEffort | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return (REASONING_EFFORTS as readonly string[]).includes(normalized) ? (normalized as ReasoningEffort) : null;
}

export function normalizeContextWindow(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim().length > 0 ? Number(value) : Number.NaN;
  if (!Number.isFinite(numeric) || numeric <= 1024) return null;
  return Math.floor(numeric);
}

export function formatContextWindowLabel(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '';
  if (tokens >= 1_000_000) {
    const millions = tokens / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    const thousands = tokens / 1_000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`;
  }
  return String(Math.round(tokens));
}

export function resolveContextWindowOptions(providerContextWindow?: number | null): number[] {
  const options = new Set<number>(CONTEXT_WINDOW_OPTIONS);
  const custom = normalizeContextWindow(providerContextWindow);
  if (custom !== null) options.add(custom);
  return [...options].sort((a, b) => a - b);
}

export function modelSupportsReasoningEffort(kind: LlmProviderKind, model: string): boolean {
  const name = typeof model === 'string' ? model.trim().toLowerCase() : '';
  if (!name) return false;
  if (kind === 'anthropic') return name.startsWith('claude');
  return /^(o[1-9]|gpt-5|gpt-oss|codex)/.test(name) || /reasoning|thinking/.test(name);
}

export function resolveReasoningEffortOptions(
  kind: LlmProviderKind | null | undefined,
  model: string | null | undefined,
): ReasoningEffort[] {
  if (!kind || !model) return [...REASONING_EFFORTS];
  return modelSupportsReasoningEffort(kind, model) ? [...REASONING_EFFORTS] : [];
}

export const NO_MODEL_PROVIDER_MESSAGE = 'No model provider configured. Add an API key in Settings → Model providers.';

export const MODEL_PROVIDER_COMMANDS = {
  listProviders: 'list_model_providers',
  upsertProvider: 'upsert_model_provider',
  deleteProvider: 'delete_model_provider',
  testProvider: 'test_model_provider',
  listProviderModels: 'list_provider_models',
  listModels: 'list_models',
  listSessionModels: 'list_session_models',
  listProviderCatalog: 'list_provider_catalog',
  setActiveModel: 'set_active_model',
  getActiveModel: 'get_active_model',
} as const;

export type ModelProviderCommandName = (typeof MODEL_PROVIDER_COMMANDS)[keyof typeof MODEL_PROVIDER_COMMANDS];

export const MODEL_PROVIDER_EVENTS = {
  providerUpserted: 'model_provider_upserted',
  providerDeleted: 'model_provider_deleted',
  providersListed: 'model_providers_list',
  modelsListed: 'models_list',
  sessionModelsListed: 'session_models_list',
  providerModelsListed: 'provider_models_list',
  providerTested: 'provider_test_result',
  providerCatalog: 'provider_catalog_result',
  activeModelChanged: 'active_model_changed',
} as const;

export interface ModelProviderRecord {
  id: string;
  name: string;
  kind: LlmProviderKind;
  baseUrl: string;
  apiKey: string;
  models: string[];
  enabled: boolean;
  contextWindow?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ModelProviderSummary {
  id: string;
  name: string;
  kind: LlmProviderKind;
  baseUrl: string;
  models: string[];
  enabled: boolean;
  contextWindow?: number;
  hasApiKey: boolean;
  apiKeyMasked: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertModelProviderInput {
  id?: string;
  name?: string;
  kind?: LlmProviderKind;
  baseUrl?: string;
  apiKey?: string;
  models?: string[];
  enabled?: boolean;
  contextWindow?: number;
}

export interface ModelProviderListResult {
  providers: ModelProviderSummary[];
}

export interface ProviderTestResult {
  provider_id: string;
  ok: boolean;
  status: 'ok' | 'error';
  message: string;
  latency_ms: number;
  models?: string[];
}

export interface ProviderModelsResult {
  provider_id: string | null;
  models: string[];
  source: 'remote' | 'saved';
  error?: string;
}

export interface LlmModelInfo {
  id: string;
  model: string;
  providerId: string;
  providerName: string;
  kind: LlmProviderKind;
  displayName: string;
  reasoningEfforts?: ReasoningEffort[];
  contextWindow?: number;
}

export interface ModelListResult {
  models: LlmModelInfo[];
  copilot_models_unavailable: false;
  auto_tiers: null;
  provider_models_incomplete: false;
}

export interface SessionModelListResult {
  session_id: string | null;
  models: LlmModelInfo[];
  quota_snapshots: [];
  auto_tiers: null;
  auto_tiers_error: null;
  copilot_models_unavailable: false;
}

export interface ProviderCatalogResult {
  models: LlmModelInfo[];
  provider_id: string | null;
}

export interface SetActiveModelResult {
  modelId: string | null;
  auto: boolean;
}

export const LLM_ERROR_CODES = {
  missingProvider: 'llm_provider_missing',
  requestFailed: 'llm_request_failed',
  aborted: 'llm_aborted',
} as const;

export type LlmErrorCode = (typeof LLM_ERROR_CODES)[keyof typeof LLM_ERROR_CODES];

export class LlmRequestError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly body?: string;

  constructor(message: string, options: { code?: string; status?: number; body?: string } = {}) {
    super(message);
    this.name = 'LlmRequestError';
    this.code = options.code ?? LLM_ERROR_CODES.requestFailed;
    this.status = options.status;
    this.body = options.body;
  }
}

export type LlmMessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface LlmToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface LlmImageAttachment {
  dataUrl: string;
  mimeType?: string;
  name?: string;
}

export interface LlmChatMessage {
  role: LlmMessageRole;
  content?: string | null;
  images?: LlmImageAttachment[];
  toolCalls?: LlmToolCall[];
  toolCallId?: string;
  name?: string;
}

export interface LlmAttachmentCollection {
  images: LlmImageAttachment[];
  fallbackText: string;
}

const BASE64_DATA_URL_PATTERN = /^data:([^;,]+)((?:;[^,]*)?),([\s\S]*)$/i;

export function parseImageDataUrl(dataUrl: unknown): { mimeType: string; base64: string } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = BASE64_DATA_URL_PATTERN.exec(dataUrl);
  if (!match) return null;
  const [, mimeType, params, payload] = match;
  if (!/^image\/[a-z0-9.+-]+$/i.test(mimeType)) return null;
  if (!/;base64(?:;|$)/i.test(params)) return null;
  const trimmedPayload = payload.endsWith('\n') ? payload.slice(0, -1) : payload;
  if (!trimmedPayload || !/^[A-Za-z0-9+/=\r\n]+$/.test(trimmedPayload)) return null;
  return { mimeType, base64: payload };
}

// Only attachments explicitly staged as images are sent as image blocks; everything else degrades to a text note.
export function collectModelAttachments(attachments: unknown): LlmAttachmentCollection {
  if (!Array.isArray(attachments)) return { images: [], fallbackText: '' };
  const images: LlmImageAttachment[] = [];
  const notes: string[] = [];
  for (const entry of attachments) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const kindRaw = record.kind ?? record.type;
    const kind = typeof kindRaw === 'string' ? kindRaw.toLowerCase() : undefined;
    const mimeRaw = record.mimeType ?? record.mime_type;
    const mimeType = typeof mimeRaw === 'string' && /^image\/[a-z0-9.+-]+$/i.test(mimeRaw) ? mimeRaw : undefined;
    const nameRaw = record.name ?? record.path;
    const name = typeof nameRaw === 'string' && nameRaw.trim().length > 0 ? nameRaw.trim() : '';
    const dataUrl = record.dataUrl ?? record.data_url ?? record.data;
    const declaredImage = kind === 'image' || (kind === undefined && mimeType !== undefined);
    const parsed = parseImageDataUrl(dataUrl);
    if (declaredImage && parsed) {
      images.push({
        dataUrl: dataUrl as string,
        mimeType: mimeType ?? parsed.mimeType,
        ...(name ? { name } : {}),
      });
      continue;
    }
    const label = name || 'attachment';
    notes.push(declaredImage ? `Attached image: ${label} (image data unavailable)` : `Attached ${kind === 'folder' ? 'folder' : 'file'}: ${label}`);
  }
  return { images, fallbackText: notes.join('\n') };
}

export function imageMimeType(image: LlmImageAttachment): string {
  return image.mimeType ?? parseImageDataUrl(image.dataUrl)?.mimeType ?? 'image/png';
}

export function imageBase64Data(image: LlmImageAttachment): string {
  return parseImageDataUrl(image.dataUrl)?.base64 ?? image.dataUrl;
}

export interface LlmToolDefinition {
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
}

export interface LlmUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export interface LlmStreamResult {
  text: string;
  toolCalls: LlmToolCall[];
  finishReason: string | null;
  usage?: LlmUsage;
}

export function encodeModelId(providerId: string, model: string): string {
  return `${providerId}${MODEL_ID_SEPARATOR}${model}`;
}

export function parseModelId(modelId: string): { providerId: string; model: string } | null {
  if (typeof modelId !== 'string') return null;
  const index = modelId.indexOf(MODEL_ID_SEPARATOR);
  if (index <= 0) return null;
  const providerId = modelId.slice(0, index).trim();
  const model = modelId.slice(index + MODEL_ID_SEPARATOR.length).trim();
  if (!providerId || !model) return null;
  return { providerId, model };
}

export function normalizeBaseUrl(kind: LlmProviderKind, baseUrl?: string | null): string {
  const trimmed = typeof baseUrl === 'string' ? baseUrl.trim() : '';
  const candidate = trimmed.length > 0 ? trimmed : DEFAULT_PROVIDER_BASE_URLS[kind];
  return candidate.replace(/\/+$/, '');
}

export function maskApiKey(apiKey: string): string {
  if (!apiKey) return '';
  if (apiKey.length <= 8) return '••••';
  return `${apiKey.slice(0, 3)}••••${apiKey.slice(-4)}`;
}

export function normalizeModelName(value: string): string {
  return value.trim();
}

export function parseModelListInput(value: unknown): string[] {
  const raw: string[] = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string') raw.push(...item.split(/[\n,]+/));
      else if (typeof item === 'number') raw.push(String(item));
    }
  } else if (typeof value === 'string') {
    raw.push(...value.split(/[\n,]+/));
  }
  const seen = new Set<string>();
  const models: string[] = [];
  for (const item of raw) {
    const name = item.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    models.push(name);
  }
  return models;
}
