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

export interface LlmChatMessage {
  role: LlmMessageRole;
  content?: string | null;
  toolCalls?: LlmToolCall[];
  toolCallId?: string;
  name?: string;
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
