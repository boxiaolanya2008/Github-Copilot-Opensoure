import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_PROVIDER_BASE_URLS,
  LLM_PROVIDER_LABELS,
  MODEL_PROVIDER_COMMANDS,
  MODEL_PROVIDER_EVENTS,
  encodeModelId,
  isLlmProviderKind,
  normalizeBaseUrl,
  normalizeContextWindow,
  normalizeModelName,
  parseCustomHeadersInput,
  parseModelId,
  parseModelListInput,
  type LlmProviderKind,
  type ModelProviderListResult,
  type ModelProviderRecord,
  type ModelListResult,
  type ProviderCatalogResult,
  type ProviderModelsResult,
  type ProviderTestResult,
  type SessionModelListResult,
  type SetActiveModelResult,
} from '../../../shared/src/domain/llm';
import { CommandError, type CommandRegistry } from '../registry';
import {
  buildModelInfo,
  deleteModelProvider,
  fetchProviderModels,
  getActiveModelId,
  getModelProvider,
  listAllModelInfos,
  listModelProviders,
  resolveProviderForModel,
  saveModelProvider,
  setActiveModelId,
  testProviderConnection,
  toModelProviderSummary,
} from '../llm/index';

interface ProviderCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

function badRequest(message: string): CommandError {
  return new CommandError(message, { code: 'bad_request' });
}

function notFound(message: string): CommandError {
  return new CommandError(message, { code: 'not_found' });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function requestIdOf(params: Record<string, unknown>): string | undefined {
  return typeof params.request_id === 'string' && params.request_id.length > 0 ? params.request_id : undefined;
}

function providerIdOf(params: Record<string, unknown>): string | undefined {
  return (
    optionalString(params.id) ??
    optionalString(params.provider_id) ??
    optionalString(params.providerId) ??
    (typeof params.provider === 'string' ? optionalString(params.provider) : undefined)
  );
}

function validateBaseUrl(kind: LlmProviderKind, raw: string): string {
  const normalized = normalizeBaseUrl(kind, raw);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw badRequest(`Invalid baseUrl: ${raw}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw badRequest(`baseUrl must use http or https: ${raw}`);
  }
  return normalized;
}

function normalizeActiveModelId(db: DatabaseSync, raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') throw badRequest('modelId must be a string or null');
  const value = raw.trim();
  if (!value || value === 'auto') return null;
  const parsed = parseModelId(value);
  if (parsed) {
    const provider = getModelProvider(db, parsed.providerId);
    if (!provider) throw badRequest(`Unknown model provider: ${parsed.providerId}`);
    return encodeModelId(provider.id, normalizeModelName(parsed.model));
  }
  const target = resolveProviderForModel(db, value);
  if (!target) throw badRequest(`Unknown model: ${value}`);
  return encodeModelId(target.provider.id, target.model);
}

export function registerCommands(registry: CommandRegistry, deps: ProviderCommandDeps): void {
  const { db, broadcast } = deps;

  const registerIfMissing = (type: string, handler: (params: Record<string, unknown>, ctx: { send: (payload: unknown) => void }) => unknown): void => {
    if (registry.has(type)) return;
    registry.register(type, handler);
  };

  registerIfMissing(MODEL_PROVIDER_COMMANDS.listProviders, (params, ctx): ModelProviderListResult => {
    const providers = listModelProviders(db).map(toModelProviderSummary);
    const result: ModelProviderListResult = { providers };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: MODEL_PROVIDER_EVENTS.providersListed, request_id: requestId, providers });
    return result;
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.upsertProvider, (params) => {
    const input = isRecord(params.provider) ? params.provider : params;
    const rawId = providerIdOf(params) ?? (isRecord(params.provider) ? optionalString(params.provider.id) : undefined);
    const id = rawId ?? `prov_${randomUUID()}`;
    if (id.includes('::')) throw badRequest('Provider id must not contain "::"');
    const existing = rawId ? getModelProvider(db, id) : null;

    const kindRaw = optionalString(input.kind) ?? optionalString(input.type) ?? existing?.kind ?? 'openai';
    if (!isLlmProviderKind(kindRaw)) throw badRequest(`Unsupported provider kind: ${kindRaw}. Use "openai" or "anthropic".`);
    const kind: LlmProviderKind = kindRaw;

    const name = optionalString(input.name) ?? existing?.name ?? LLM_PROVIDER_LABELS[kind];
    const baseUrlRaw = optionalString(input.baseUrl) ?? optionalString(input.base_url) ?? existing?.baseUrl ?? DEFAULT_PROVIDER_BASE_URLS[kind];
    const baseUrl = validateBaseUrl(kind, baseUrlRaw);

    const secretCandidate =
      typeof input.apiKey === 'string'
        ? input.apiKey
        : typeof input.api_key === 'string'
          ? input.api_key
          : optionalString(params.secret) ?? optionalString(input.secret);
    let apiKey = existing?.apiKey ?? '';
    if (input.clearApiKey === true) apiKey = '';
    else if (secretCandidate !== undefined && secretCandidate.trim().length > 0) apiKey = secretCandidate.trim();

    const models = input.models !== undefined ? parseModelListInput(input.models) : existing?.models ?? [];
    const enabled = typeof input.enabled === 'boolean' ? input.enabled : existing?.enabled ?? true;
    const rawContextWindow = input.contextWindow !== undefined ? input.contextWindow : input.context_window;
    let contextWindow = existing?.contextWindow;
    if (rawContextWindow === null || rawContextWindow === '') contextWindow = undefined;
    else if (rawContextWindow !== undefined) {
      const parsedContextWindow = normalizeContextWindow(rawContextWindow);
      if (parsedContextWindow === null) throw badRequest(`Invalid contextWindow: ${String(rawContextWindow)}`);
      contextWindow = parsedContextWindow;
    }
    const rawHeaders = input.headers !== undefined ? input.headers : input.customHeaders !== undefined ? input.customHeaders : input.custom_headers;
    let headers = existing?.headers;
    if (rawHeaders === null) headers = undefined;
    else if (rawHeaders !== undefined) {
      try {
        const parsedHeaders = parseCustomHeadersInput(rawHeaders);
        headers = Object.keys(parsedHeaders).length > 0 ? parsedHeaders : undefined;
      } catch (err) {
        throw badRequest(err instanceof Error ? err.message : String(err));
      }
    }
    const now = new Date().toISOString();
    const record: ModelProviderRecord = {
      id,
      name,
      kind,
      baseUrl,
      apiKey,
      models,
      enabled,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (contextWindow !== undefined) record.contextWindow = contextWindow;
    if (headers !== undefined) record.headers = headers;
    saveModelProvider(db, record);
    const summary = toModelProviderSummary(record);
    broadcast({ type: MODEL_PROVIDER_EVENTS.providerUpserted, provider: summary });
    return { provider: summary };
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.deleteProvider, (params) => {
    const id = providerIdOf(params);
    if (!id) throw badRequest('A provider id is required.');
    if (!getModelProvider(db, id)) throw notFound(`Model provider not found: ${id}`);
    const activeId = getActiveModelId(db);
    const activeProviderId = activeId ? parseModelId(activeId)?.providerId ?? resolveProviderForModel(db, activeId)?.provider.id ?? null : null;
    deleteModelProvider(db, id);
    if (activeProviderId === id) {
      setActiveModelId(db, null);
      broadcast({ type: MODEL_PROVIDER_EVENTS.activeModelChanged, modelId: null });
    }
    broadcast({ type: MODEL_PROVIDER_EVENTS.providerDeleted, provider_id: id });
    return { deleted: true, provider_id: id };
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.testProvider, async (params, ctx) => {
    const id = providerIdOf(params);
    if (!id) throw badRequest('A provider id is required.');
    const provider = getModelProvider(db, id);
    if (!provider) throw notFound(`Model provider not found: ${id}`);
    const outcome = await testProviderConnection(provider);
    const result: ProviderTestResult = { provider_id: id, ...outcome };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: MODEL_PROVIDER_EVENTS.providerTested, request_id: requestId, ...result });
    return result;
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.listProviderModels, async (params, ctx) => {
    const id = providerIdOf(params);
    const stored = id ? getModelProvider(db, id) : null;
    const baseUrlOverride = optionalString(params.baseUrl) ?? optionalString(params.base_url);
    if (id && !stored && !baseUrlOverride) throw notFound(`Model provider not found: ${id}`);

    const kindRaw = optionalString(params.kind) ?? stored?.kind ?? 'openai';
    if (!isLlmProviderKind(kindRaw)) throw badRequest(`Unsupported provider kind: ${kindRaw}`);
    const kind: LlmProviderKind = kindRaw;
    const baseUrl = validateBaseUrl(kind, baseUrlOverride ?? stored?.baseUrl ?? DEFAULT_PROVIDER_BASE_URLS[kind]);
    const apiKey = optionalString(params.apiKey) ?? optionalString(params.api_key) ?? stored?.apiKey ?? '';
    const rawHeaders = params.headers !== undefined ? params.headers : params.customHeaders !== undefined ? params.customHeaders : params.custom_headers;
    let headers = stored?.headers;
    if (rawHeaders !== undefined && rawHeaders !== null) {
      try {
        headers = parseCustomHeadersInput(rawHeaders);
      } catch (err) {
        throw badRequest(err instanceof Error ? err.message : String(err));
      }
    }
    const config = { kind, baseUrl, apiKey, ...(headers ? { headers } : {}) };

    let result: ProviderModelsResult;
    try {
      const models = await fetchProviderModels(config, { timeoutMs: 15_000 });
      result = { provider_id: id ?? null, models, source: 'remote' };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (stored) {
        result = { provider_id: stored.id, models: [...stored.models], source: 'saved', error: message };
      } else {
        throw new CommandError(message, { code: 'llm_request_failed' });
      }
    }
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: MODEL_PROVIDER_EVENTS.providerModelsListed, request_id: requestId, ...result });
    return result;
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.listModels, (params, ctx): ModelListResult => {
    const result: ModelListResult = {
      models: listAllModelInfos(db),
      copilot_models_unavailable: false,
      auto_tiers: null,
      provider_models_incomplete: false,
    };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: MODEL_PROVIDER_EVENTS.modelsListed, request_id: requestId, ...result });
    return result;
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.listSessionModels, (params, ctx): SessionModelListResult => {
    const sessionId = optionalString(params.session_id) ?? optionalString(params.sessionId) ?? null;
    const result: SessionModelListResult = {
      session_id: sessionId,
      models: listAllModelInfos(db),
      quota_snapshots: [],
      auto_tiers: null,
      auto_tiers_error: null,
      copilot_models_unavailable: false,
    };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: MODEL_PROVIDER_EVENTS.sessionModelsListed, request_id: requestId, ...result });
    return result;
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.listProviderCatalog, (params, ctx): ProviderCatalogResult => {
    const providerId = providerIdOf(params) ?? null;
    const models = listModelProviders(db)
      .filter((provider) => !providerId || provider.id === providerId)
      .flatMap((provider) => provider.models.map((model) => buildModelInfo(provider, model)));
    const result: ProviderCatalogResult = { models, provider_id: providerId };
    const requestId = requestIdOf(params);
    if (requestId) ctx.send({ type: MODEL_PROVIDER_EVENTS.providerCatalog, request_id: requestId, ...result });
    return result;
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.setActiveModel, (params) => {
    const raw = params.modelId !== undefined ? params.modelId : params.model_id;
    const modelId = normalizeActiveModelId(db, raw);
    setActiveModelId(db, modelId);
    broadcast({ type: MODEL_PROVIDER_EVENTS.activeModelChanged, modelId });
    const result: SetActiveModelResult = { modelId, auto: modelId === null };
    return result;
  });

  registerIfMissing(MODEL_PROVIDER_COMMANDS.getActiveModel, (): SetActiveModelResult => {
    const modelId = getActiveModelId(db);
    return { modelId, auto: modelId === null };
  });
}
