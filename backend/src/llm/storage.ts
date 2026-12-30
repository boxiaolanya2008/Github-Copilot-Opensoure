import type { DatabaseSync } from 'node:sqlite';
import {
  ACTIVE_MODEL_KV_KEY,
  MODEL_PROVIDERS_COLLECTION,
  encodeModelId,
  isLlmProviderKind,
  maskApiKey,
  normalizeBaseUrl,
  normalizeContextWindow,
  normalizeProviderHeaders,
  parseModelId,
  resolveReasoningEffortOptions,
  type LlmModelInfo,
  type LlmProviderKind,
  type ModelProviderRecord,
  type ModelProviderSummary,
} from '../../../shared/src/domain/llm';
import { deleteRecord, getRecord, listRecords, readKv, upsertRecord, writeKv } from '../db';

export function normalizeRecord(raw: ModelProviderRecord): ModelProviderRecord {
  const kind: LlmProviderKind = isLlmProviderKind(raw.kind) ? raw.kind : 'openai';
  const contextWindow = normalizeContextWindow(raw.contextWindow);
  const record: ModelProviderRecord = {
    id: String(raw.id),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : kind === 'anthropic' ? 'Anthropic' : 'OpenAI',
    kind,
    baseUrl: normalizeBaseUrl(kind, raw.baseUrl),
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
    models: Array.isArray(raw.models) ? raw.models.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [],
    enabled: raw.enabled !== false,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
  };
  if (contextWindow !== null) record.contextWindow = contextWindow;
  const headers = normalizeProviderHeaders(raw.headers);
  if (Object.keys(headers).length > 0) record.headers = headers;
  return record;
}

export function listModelProviders(db: DatabaseSync): ModelProviderRecord[] {
  return listRecords<ModelProviderRecord>(db, MODEL_PROVIDERS_COLLECTION).map(normalizeRecord);
}

export function getModelProvider(db: DatabaseSync, id: string): ModelProviderRecord | null {
  const record = getRecord<ModelProviderRecord>(db, MODEL_PROVIDERS_COLLECTION, id);
  return record ? normalizeRecord(record) : null;
}

export function saveModelProvider(db: DatabaseSync, record: ModelProviderRecord): ModelProviderRecord {
  upsertRecord(db, MODEL_PROVIDERS_COLLECTION, record.id, record);
  return record;
}

export function deleteModelProvider(db: DatabaseSync, id: string): boolean {
  return deleteRecord(db, MODEL_PROVIDERS_COLLECTION, id);
}

export function toModelProviderSummary(record: ModelProviderRecord): ModelProviderSummary {
  const summary: ModelProviderSummary = {
    id: record.id,
    name: record.name,
    kind: record.kind,
    baseUrl: record.baseUrl,
    models: [...record.models],
    enabled: record.enabled,
    hasApiKey: record.apiKey.length > 0,
    apiKeyMasked: maskApiKey(record.apiKey),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
  if (record.contextWindow !== undefined) summary.contextWindow = record.contextWindow;
  if (record.headers && Object.keys(record.headers).length > 0) summary.headers = { ...record.headers };
  return summary;
}

export function buildModelInfo(provider: Pick<ModelProviderRecord, 'id' | 'name' | 'kind' | 'contextWindow'>, model: string): LlmModelInfo {
  const info: LlmModelInfo = {
    id: encodeModelId(provider.id, model),
    model,
    providerId: provider.id,
    providerName: provider.name,
    kind: provider.kind,
    displayName: model,
    reasoningEfforts: resolveReasoningEffortOptions(provider.kind, model),
  };
  if (provider.contextWindow !== undefined) info.contextWindow = provider.contextWindow;
  return info;
}

export function listAllModelInfos(db: DatabaseSync): LlmModelInfo[] {
  const models: LlmModelInfo[] = [];
  for (const provider of listModelProviders(db)) {
    if (!provider.enabled) continue;
    for (const model of provider.models) models.push(buildModelInfo(provider, model));
  }
  return models;
}

export function resolveProviderForModel(db: DatabaseSync, modelId?: string | null): { provider: ModelProviderRecord; model: string } | null {
  if (modelId === undefined || modelId === null || modelId.trim().length === 0) {
    const auto = resolveActiveModelTarget(db);
    return auto ? { provider: auto.provider, model: auto.model } : null;
  }
  const trimmed = modelId.trim();
  const parsed = parseModelId(trimmed);
  if (parsed) {
    const provider = getModelProvider(db, parsed.providerId);
    if (!provider || !provider.enabled) return null;
    return { provider, model: parsed.model };
  }
  for (const provider of listModelProviders(db)) {
    if (!provider.enabled) continue;
    if (provider.models.includes(trimmed)) return { provider, model: trimmed };
  }
  return null;
}

export function getActiveModelId(db: DatabaseSync): string | null {
  const stored = readKv<string | null>(db, ACTIVE_MODEL_KV_KEY, null);
  if (typeof stored !== 'string') return null;
  const trimmed = stored.trim();
  if (!trimmed || trimmed === 'auto') return null;
  return trimmed;
}

export function setActiveModelId(db: DatabaseSync, modelId: string | null): void {
  writeKv(db, ACTIVE_MODEL_KV_KEY, modelId && modelId.trim() ? modelId.trim() : null);
}

export interface ResolvedModelTarget {
  provider: ModelProviderRecord;
  model: string;
  modelId: string;
}

export function resolveActiveModelTarget(db: DatabaseSync): ResolvedModelTarget | null {
  const activeId = getActiveModelId(db);
  if (activeId) {
    const target = resolveProviderForModel(db, activeId);
    if (target) return { ...target, modelId: encodeModelId(target.provider.id, target.model) };
  }
  for (const provider of listModelProviders(db)) {
    if (!provider.enabled) continue;
    const model = provider.models[0];
    if (model) return { provider, model, modelId: encodeModelId(provider.id, model) };
  }
  return null;
}
