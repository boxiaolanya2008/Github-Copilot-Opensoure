import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { readKv, writeKv } from '../db';
import { CommandError, type CommandRegistry } from '../registry';

const INSTANCE_ID_KEY = 'core:instance_id';
const PROVIDERS_KEY = 'core:model_providers';
const PROVIDER_MODELS_KEY = 'core:provider_models';

const APP_NAME = 'GitHub Copilot';
const APP_VERSION = '0.2.0';
const PROTOCOL_VERSION = 1;
const PROCESS_STARTED_AT = new Date().toISOString();

export interface CoreCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

export interface ModelCapabilities {
  supports: {
    tool_calls: boolean;
    vision: boolean;
    parallel_tool_calls?: boolean;
  };
  limits: {
    max_context_window_tokens: number;
    max_output_tokens: number;
  };
}

export interface ModelCatalogEntry {
  id: string;
  name: string;
  vendor: string;
  provider: string;
  provider_id?: string;
  family?: string;
  version?: string;
  description: string;
  model_picker_enabled: boolean;
  supported_endpoints: string[];
  capabilities: ModelCapabilities;
  policy: { state: 'enabled'; terms?: string };
  billing: { multiplier: number };
  icon: string;
}

export interface ModelProviderRecord {
  id: string;
  name: string;
  kind: string;
  base_url?: string;
  enabled: boolean;
  has_secret: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProviderModelRecord {
  id: string;
  provider_id: string;
  name: string;
  description?: string;
  context_window?: number;
  max_output_tokens?: number;
  created_at: string;
  updated_at: string;
}

function invalid(message: string): CommandError {
  return new CommandError(message, { code: 'bad_request' });
}

function notFound(message: string): CommandError {
  return new CommandError(message, { code: 'not_found' });
}

function model(
  id: string,
  name: string,
  vendor: string,
  icon: string,
  description: string,
  contextWindow: number,
  outputTokens: number,
  options: { vision?: boolean; multiplier?: number } = {},
): ModelCatalogEntry {
  return {
    id,
    name,
    vendor,
    provider: 'copilot',
    family: id.split('-')[0],
    description,
    model_picker_enabled: true,
    supported_endpoints: ['/chat/completions', '/responses'],
    capabilities: {
      supports: { tool_calls: true, vision: options.vision === true, parallel_tool_calls: true },
      limits: { max_context_window_tokens: contextWindow, max_output_tokens: outputTokens },
    },
    policy: { state: 'enabled' },
    billing: { multiplier: options.multiplier ?? 1 },
    icon,
  };
}

export const BUILTIN_MODELS: readonly ModelCatalogEntry[] = [
  model('gpt-5.6-sol', 'GPT-5.6 Sol', 'OpenAI', 'openai', 'Default coding agent model with balanced reasoning, speed, and tool use.', 400_000, 128_000),
  model('gpt-5.6-sol-fast', 'GPT-5.6 Sol Fast', 'OpenAI', 'openai', 'Lower-latency variant of Sol for quick edits and short questions.', 400_000, 128_000, { multiplier: 0.5 }),
  model('gpt-5.6-luna', 'GPT-5.6 Luna', 'OpenAI', 'openai', 'Lightweight model tuned for fast, low-cost completions.', 128_000, 32_000),
  model('gpt-5.6-terra', 'GPT-5.6 Terra', 'OpenAI', 'openai', 'Deep reasoning model for large refactors and multi-step planning.', 1_000_000, 128_000, { vision: true, multiplier: 3 }),
  model('gpt-5.5', 'GPT-5.5', 'OpenAI', 'openai', 'General-purpose model for coding and explanation tasks.', 400_000, 128_000, { vision: true }),
  model('gpt-5.4', 'GPT-5.4', 'OpenAI', 'openai', 'Previous generation model, stable for everyday tasks.', 400_000, 128_000, { vision: true }),
  model('gpt-5.3-codex', 'GPT-5.3 Codex', 'OpenAI', 'openai', 'Code-focused model optimized for generation and review.', 400_000, 128_000),
  model('gpt-5', 'GPT-5', 'OpenAI', 'openai', 'Reasoning model for complex coding tasks.', 272_000, 128_000, { vision: true }),
  model('gpt-5-mini', 'GPT-5 mini', 'OpenAI', 'openai', 'Fast and cost-efficient variant of GPT-5.', 128_000, 64_000, { vision: true, multiplier: 0.5 }),
  model('claude-opus-4.6', 'Claude Opus 4.6', 'Anthropic', 'anthropic', 'High-capability model for complex reasoning and long tasks.', 200_000, 64_000, { vision: true, multiplier: 3 }),
  model('claude-opus-4.6-fast', 'Claude Opus 4.6 Fast', 'Anthropic', 'anthropic', 'Reduced-latency Opus variant for interactive sessions.', 200_000, 64_000, { vision: true }),
  model('claude-opus-4.6-1m', 'Claude Opus 4.6 1M', 'Anthropic', 'anthropic', 'Extended context Opus variant for very large repositories.', 1_000_000, 64_000, { vision: true }),
  model('claude-opus-4.7', 'Claude Opus 4.7', 'Anthropic', 'anthropic', 'Latest Opus refinement with stronger code editing.', 200_000, 64_000, { vision: true, multiplier: 3 }),
  model('claude-opus-4.8', 'Claude Opus 4.8', 'Anthropic', 'anthropic', 'Preview Opus model for advanced agentic workflows.', 200_000, 64_000, { vision: true }),
  model('claude-opus-5', 'Claude Opus 5', 'Anthropic', 'anthropic', 'Next-generation Opus model for the hardest coding tasks.', 400_000, 128_000, { vision: true }),
  model('claude-sonnet-4.6', 'Claude Sonnet 4.6', 'Anthropic', 'anthropic', 'Fast, capable model for coding, analysis, and tool use.', 200_000, 64_000, { vision: true }),
  model('gemini-3.5-flash', 'Gemini 3.5 Flash', 'Google', 'google', 'Low-latency multimodal model for quick edits and summaries.', 1_000_000, 65_536, { vision: true }),
  model('gemini-3.6-flash', 'Gemini 3.6 Flash', 'Google', 'google', 'Multimodal model with improved reasoning and long context.', 1_000_000, 65_536, { vision: true }),
  model('gemini-4-neon', 'Gemini 4 Neon', 'Google', 'google', 'Next-generation multimodal model for complex tasks.', 1_048_576, 65_536, { vision: true }),
];

function requireString(params: Record<string, unknown>, field: string): string {
  const value = params[field];
  if (typeof value !== 'string' || value.trim().length === 0) throw invalid(`${field} must be a non-empty string`);
  return value.trim();
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requestIdOf(params: Record<string, unknown>): string | undefined {
  return typeof params.request_id === 'string' && params.request_id.length > 0 ? params.request_id : undefined;
}

function readProviders(db: DatabaseSync): ModelProviderRecord[] {
  const stored = readKv<ModelProviderRecord[] | null>(db, PROVIDERS_KEY, null);
  if (stored === null) {
    const seeded: ModelProviderRecord[] = [
      {
        id: 'copilot',
        name: 'GitHub Copilot',
        kind: 'copilot',
        enabled: true,
        has_secret: false,
        created_at: PROCESS_STARTED_AT,
        updated_at: PROCESS_STARTED_AT,
      },
    ];
    writeKv(db, PROVIDERS_KEY, seeded);
    return seeded;
  }
  return Array.isArray(stored) ? stored : [];
}

function saveProviders(db: DatabaseSync, providers: ModelProviderRecord[]): void {
  writeKv(db, PROVIDERS_KEY, providers);
}

function readProviderModels(db: DatabaseSync): ProviderModelRecord[] {
  const stored = readKv<ProviderModelRecord[] | null>(db, PROVIDER_MODELS_KEY, null);
  if (stored === null) {
    const seeded: ProviderModelRecord[] = [
      {
        id: 'llama3.3-70b',
        provider_id: 'copilot',
        name: 'Llama 3.3 70B',
        description: 'Local model exposed through the Copilot provider.',
        context_window: 128_000,
        created_at: PROCESS_STARTED_AT,
        updated_at: PROCESS_STARTED_AT,
      },
    ];
    writeKv(db, PROVIDER_MODELS_KEY, seeded);
    return seeded;
  }
  return Array.isArray(stored) ? stored : [];
}

function saveProviderModels(db: DatabaseSync, models: ProviderModelRecord[]): void {
  writeKv(db, PROVIDER_MODELS_KEY, models);
}

function providerModelsAsCatalog(records: ProviderModelRecord[]): ModelCatalogEntry[] {
  return records.map((record) => ({
    id: record.id,
    name: record.name,
    vendor: record.provider_id,
    provider: record.provider_id,
    provider_id: record.provider_id,
    description: record.description ?? '',
    model_picker_enabled: true,
    supported_endpoints: ['/chat/completions'],
    capabilities: {
      supports: { tool_calls: true, vision: false },
      limits: {
        max_context_window_tokens: record.context_window ?? 128_000,
        max_output_tokens: record.max_output_tokens ?? 16_384,
      },
    },
    policy: { state: 'enabled' },
    billing: { multiplier: 1 },
    icon: record.provider_id,
  }));
}

function ensureInstanceId(db: DatabaseSync): string {
  const existing = readKv<string | null>(db, INSTANCE_ID_KEY, null);
  if (typeof existing === 'string' && existing.length > 0) return existing;
  const created = randomUUID();
  writeKv(db, INSTANCE_ID_KEY, created);
  return created;
}

export function registerCommands(registry: CommandRegistry, deps: CoreCommandDeps): void {
  const { db, broadcast } = deps;

  registry.register('ping', () => ({
    pong: true,
    ts: Date.now(),
    instance_id: ensureInstanceId(db),
  }));

  registry.register('version', () => ({
    name: APP_NAME,
    version: APP_VERSION,
    protocol_version: PROTOCOL_VERSION,
    node: process.version,
    started_at: PROCESS_STARTED_AT,
  }));

  registry.register('get_server_info', () => ({
    instance_id: ensureInstanceId(db),
    name: APP_NAME,
    version: APP_VERSION,
    protocol_version: PROTOCOL_VERSION,
    started_at: PROCESS_STARTED_AT,
    methods: registry.list(),
  }));

  registry.register('list_models', (params, ctx) => {
    const providers = readProviders(db);
    const enabledIds = new Set(providers.filter((provider) => provider.enabled).map((provider) => provider.id));
    const providerModels = providerModelsAsCatalog(readProviderModels(db)).filter((entry) => enabledIds.has(entry.provider));
    const result = {
      models: [...BUILTIN_MODELS, ...providerModels],
      copilot_models_unavailable: false,
      auto_tiers: null as null | { tiers: Array<{ id: string; multiplier: number }> },
      provider_models_incomplete: false,
    };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: 'models_list', request_id: requestId, ...result });
    return result;
  });

  registry.register('list_model_providers', (params, ctx) => {
    const providers = readProviders(db);
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: 'model_providers_list', request_id: requestId, providers });
    return { providers };
  });

  registry.register('list_provider_models', (params, ctx) => {
    const providerId = typeof params.provider_id === 'string' ? params.provider_id : undefined;
    const models = providerId
      ? readProviderModels(db).filter((record) => record.provider_id === providerId)
      : readProviderModels(db);
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: 'provider_models_list', request_id: requestId, models });
    return { models };
  });

  registry.register('list_session_models', (params, ctx) => {
    const sessionId = requireString(params, 'session_id');
    const result = {
      session_id: sessionId,
      models: [...BUILTIN_MODELS, ...providerModelsAsCatalog(readProviderModels(db))],
      quota_snapshots: [],
      auto_tiers: null,
      auto_tiers_error: null,
      copilot_models_unavailable: false,
    };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: 'session_models_list', request_id: requestId, ...result });
    return result;
  });

  registry.register('upsert_model_provider', (params) => {
    const input = isRecord(params.provider) ? params.provider : params;
    const id = typeof params.provider === 'string' ? params.provider.trim() : requireString(input, 'id');
    const existing = readProviders(db);
    const current = existing.find((provider) => provider.id === id);
    const now = new Date().toISOString();
    const secret = typeof params.secret === 'string' ? params.secret : typeof input.secret === 'string' ? input.secret : undefined;
    const next: ModelProviderRecord = {
      id,
      name: optionalString(input.name) ?? current?.name ?? id,
      kind: optionalString(input.kind) ?? optionalString(input.type) ?? current?.kind ?? 'custom',
      base_url: optionalString(input.base_url) ?? optionalString(input.baseUrl) ?? current?.base_url,
      enabled: input.enabled === undefined ? current?.enabled ?? true : input.enabled !== false,
      has_secret: Boolean(secret) || current?.has_secret === true,
      created_at: current?.created_at ?? now,
      updated_at: now,
    };
    const providers = current ? existing.map((provider) => (provider.id === id ? next : provider)) : [...existing, next];
    saveProviders(db, providers);
    broadcast({ type: 'model_provider_upserted', provider: next });
    return { provider: next };
  });

  registry.register('delete_model_provider', (params) => {
    const providerId = requireString(params, 'provider_id');
    const providers = readProviders(db);
    if (!providers.some((provider) => provider.id === providerId)) throw notFound(`Model provider not found: ${providerId}`);
    saveProviders(db, providers.filter((provider) => provider.id !== providerId));
    const models = readProviderModels(db);
    const kept = models.filter((record) => record.provider_id !== providerId);
    if (kept.length !== models.length) saveProviderModels(db, kept);
    broadcast({ type: 'model_provider_deleted', provider_id: providerId });
    return { deleted: true, provider_id: providerId };
  });

  registry.register('upsert_provider_model', (params) => {
    const input = isRecord(params.model) ? params.model : params;
    const id = requireString(input, 'id');
    const providerId = requireString(input, 'provider_id');
    if (!readProviders(db).some((provider) => provider.id === providerId)) {
      throw notFound(`Model provider not found: ${providerId}`);
    }
    const existing = readProviderModels(db);
    const current = existing.find((record) => record.id === id);
    const now = new Date().toISOString();
    const next: ProviderModelRecord = {
      id,
      provider_id: providerId,
      name: optionalString(input.name) ?? current?.name ?? id,
      description: optionalString(input.description) ?? current?.description,
      context_window: typeof input.context_window === 'number' ? input.context_window : current?.context_window,
      max_output_tokens: typeof input.max_output_tokens === 'number' ? input.max_output_tokens : current?.max_output_tokens,
      created_at: current?.created_at ?? now,
      updated_at: now,
    };
    const models = current ? existing.map((record) => (record.id === id ? next : record)) : [...existing, next];
    saveProviderModels(db, models);
    broadcast({ type: 'provider_model_upserted', model: next });
    return { model: next };
  });

  registry.register('delete_provider_model', (params) => {
    const modelId = requireString(params, 'model_id');
    const models = readProviderModels(db);
    if (!models.some((record) => record.id === modelId)) throw notFound(`Provider model not found: ${modelId}`);
    saveProviderModels(db, models.filter((record) => record.id !== modelId));
    broadcast({ type: 'provider_model_deleted', model_id: modelId });
    return { deleted: true, model_id: modelId };
  });

  registry.register('test_model_provider', (params, ctx) => {
    const providerId = requireString(params, 'provider_id');
    const provider = readProviders(db).find((item) => item.id === providerId);
    if (!provider) throw notFound(`Model provider not found: ${providerId}`);
    const result = {
      provider_id: providerId,
      ok: provider.enabled,
      status: provider.enabled ? 'ok' : 'disabled',
      message: provider.enabled ? 'Connection succeeded.' : 'Provider is disabled.',
      latency_ms: 12,
    };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: 'provider_test_result', request_id: requestId, ...result });
    return result;
  });

  registry.register('list_provider_catalog', (params, ctx) => {
    const providerId = typeof params.provider_id === 'string' ? params.provider_id : undefined;
    const models = providerModelsAsCatalog(readProviderModels(db)).filter((entry) => !providerId || entry.provider === providerId);
    const result = { models, provider_id: providerId ?? null };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: 'provider_catalog_result', request_id: requestId, ...result });
    return result;
  });
}
