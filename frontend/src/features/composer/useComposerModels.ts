import { useCallback, useEffect, useState } from 'react';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import type { ComposerModelOption } from './types';

export const MODEL_CATALOG_CHANGE_EVENTS: ReadonlySet<string> = new Set([
  'active_model_changed',
  'model_provider_upserted',
  'model_provider_deleted',
  'provider_upserted',
  'provider_deleted',
]);

export interface ComposerModelLabelState {
  models: ComposerModelOption[];
  loading?: boolean;
  error?: string | null;
  defaultModelId?: string | null;
}

export function resolveModelOption(
  models: ComposerModelOption[],
  modelId: string | null | undefined,
): ComposerModelOption | null {
  const id = typeof modelId === 'string' ? modelId.trim() : '';
  if (!id || !Array.isArray(models)) return null;
  return models.find((option) => option !== null && typeof option === 'object' && option.id === id) ?? null;
}

export function describeModelLabel(state: ComposerModelLabelState, selectedModelId?: string | null): string {
  const models = Array.isArray(state?.models) ? state.models : [];
  if (models.length === 0) {
    return state?.loading ? 'Loading models…' : 'No models configured';
  }
  const selected = resolveModelOption(models, selectedModelId);
  if (selected) return selected.label?.trim() || selected.id;
  const fallback = resolveModelOption(models, state?.defaultModelId);
  if (fallback) return fallback.label?.trim() || fallback.id;
  return 'Auto';
}

interface ModelCatalogState {
  models: ComposerModelOption[];
  defaultModelId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

export function normalizeModelOption(entry: unknown): ComposerModelOption | null {
  if (typeof entry === 'string') {
    const id = entry.trim();
    return id.length > 0 ? { id, label: id } : null;
  }
  if (!isRecord(entry)) return null;
  const id = readString(entry, ['id', 'modelId', 'model_id', 'model', 'name']);
  if (!id) return null;
  const providerName = readString(entry, ['providerName', 'provider_name', 'provider', 'providerId', 'provider_id']);
  const label = readString(entry, ['displayName', 'display_name', 'name', 'label', 'model']) ?? id;
  const description = readString(entry, ['description', 'subtitle']);
  const option: ComposerModelOption = { id, label };
  if (providerName && providerName !== label) option.providerName = providerName;
  if (description && description !== label) option.description = description;
  if (entry.isDefault === true || entry.is_default === true || entry.default === true) option.isDefault = true;
  return option;
}

function extractModelEntries(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];
  for (const key of ['models', 'catalog', 'items']) {
    if (Array.isArray(payload[key])) return payload[key] as unknown[];
  }
  if (isRecord(payload.data) && Array.isArray(payload.data.models)) return payload.data.models;
  return [];
}

export function extractActiveModelId(payload: unknown): string | undefined {
  if (typeof payload === 'string' && payload.trim().length > 0) return payload.trim();
  if (!isRecord(payload)) return undefined;
  const direct = readString(payload, ['modelId', 'model_id', 'activeModelId', 'active_model_id', 'activeModel', 'active_model']);
  if (direct) return direct;
  if (isRecord(payload.model)) return readString(payload.model, ['id', 'modelId', 'model']);
  if (isRecord(payload.data)) return extractActiveModelId(payload.data);
  return undefined;
}

export async function fetchComposerModels(sessionId?: string): Promise<ModelCatalogState> {
  const calls: Array<{ command: string; params: Record<string, unknown> }> = [];
  if (sessionId) calls.push({ command: 'list_session_models', params: { session_id: sessionId } });
  calls.push({ command: 'list_models', params: {} });

  let lastError: unknown = null;
  for (const call of calls) {
    try {
      const response = await wsInvoke<unknown>(call.command, call.params, { timeoutMs: 15000 });
      const entries = extractModelEntries(response);
      const seen = new Set<string>();
      const models: ComposerModelOption[] = [];
      for (const entry of entries) {
        const option = normalizeModelOption(entry);
        if (!option || seen.has(option.id)) continue;
        seen.add(option.id);
        models.push(option);
      }
      let defaultModelId = models.find((option) => option.isDefault)?.id ?? models[0]?.id ?? '';
      try {
        const active = await wsInvoke<unknown>('get_active_model', {}, { timeoutMs: 8000 });
        const activeId = extractActiveModelId(active);
        if (activeId && models.some((option) => option.id === activeId)) defaultModelId = activeId;
      } catch {
        // Active model selection is optional; the first available model is used when it is unavailable.
      }
      return { models, defaultModelId };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Could not load models.');
}

export interface UseComposerModelsResult {
  models: ComposerModelOption[];
  loading: boolean;
  error: string | null;
  defaultModelId: string;
  reload: () => void;
}

export function useComposerModels(options: {
  models?: ComposerModelOption[];
  sessionId?: string;
}): UseComposerModelsResult {
  const { models: providedModels, sessionId } = options;
  const usesProvided = providedModels !== undefined;
  const [fetched, setFetched] = useState<ModelCatalogState>({ models: [], defaultModelId: '' });
  const [activeModelId, setActiveModelId] = useState('');
  const [activeResolved, setActiveResolved] = useState(false);
  const [loading, setLoading] = useState(!usesProvided);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!usesProvided) return;
    let cancelled = false;
    setActiveResolved(false);
    wsInvoke<unknown>('get_active_model', {}, { timeoutMs: 8000 })
      .then((active) => {
        if (cancelled) return;
        setActiveModelId(extractActiveModelId(active) ?? '');
        setActiveResolved(true);
      })
      .catch(() => {
        // Active model selection is optional; callers fall back to isDefault/first option.
        if (!cancelled) setActiveResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, [usesProvided, reloadToken]);

  useEffect(() => {
    if (usesProvided) {
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchComposerModels(sessionId)
      .then((state) => {
        if (cancelled) return;
        setFetched(state);
        setLoading(false);
      })
      .catch((loadError) => {
        if (cancelled) return;
        setFetched({ models: [], defaultModelId: '' });
        setError(loadError instanceof Error && loadError.message.trim().length > 0 ? loadError.message : 'Could not load models.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [usesProvided, sessionId, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(
    () =>
      onServerEvent((event) => {
        if (MODEL_CATALOG_CHANGE_EVENTS.has(event.type)) reload();
      }),
    [reload],
  );

  if (usesProvided) {
    const models = providedModels ?? [];
    const activeMatch = activeModelId && models.some((option) => option.id === activeModelId) ? activeModelId : '';
    const defaultModelId = activeMatch || models.find((option) => option.isDefault)?.id || models[0]?.id || '';
    return { models, loading: !activeResolved, error: null, defaultModelId, reload };
  }
  return { models: fetched.models, loading, error, defaultModelId: fetched.defaultModelId, reload };
}
