import { useCallback, useEffect, useMemo, useState } from 'react';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  DEFAULT_PROVIDER_BASE_URLS,
  LLM_PROVIDER_KINDS,
  LLM_PROVIDER_LABELS,
  MODEL_PROVIDER_COMMANDS,
  MODEL_PROVIDER_EVENTS,
  parseModelListInput,
  type LlmModelInfo,
  type LlmProviderKind,
  type ModelProviderListResult,
  type ModelProviderSummary,
  type ModelListResult,
  type ProviderModelsResult,
  type ProviderTestResult,
  type SetActiveModelResult,
} from '@shared/domain/llm';
import { SettingsSection } from '../settings/SettingsSection';
import { SettingsButton, InlineBanner, SettingsSelect, SettingsSwitch, SettingsTextArea, SettingsTextInput } from '../settings/SettingsControls';
import { sectionMeta } from '../settings/meta';

interface ProviderTestState {
  pending: boolean;
  ok?: boolean;
  message?: string;
}

interface ProviderFormState {
  id: string | null;
  name: string;
  kind: LlmProviderKind;
  baseUrl: string;
  apiKey: string;
  modelsText: string;
  enabled: boolean;
}

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function emptyForm(kind: LlmProviderKind = 'openai'): ProviderFormState {
  return {
    id: null,
    name: '',
    kind,
    baseUrl: DEFAULT_PROVIDER_BASE_URLS[kind],
    apiKey: '',
    modelsText: '',
    enabled: true,
  };
}

const REFRESH_EVENTS = new Set<string>([
  MODEL_PROVIDER_EVENTS.providerUpserted,
  MODEL_PROVIDER_EVENTS.providerDeleted,
  MODEL_PROVIDER_EVENTS.activeModelChanged,
]);

function useModelProvidersController() {
  const [providers, setProviders] = useState<ModelProviderSummary[]>([]);
  const [models, setModels] = useState<LlmModelInfo[]>([]);
  const [activeModelId, setActiveModelId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [providerResult, modelResult, activeResult] = await Promise.all([
        wsInvoke<ModelProviderListResult>(MODEL_PROVIDER_COMMANDS.listProviders, {}),
        wsInvoke<ModelListResult>(MODEL_PROVIDER_COMMANDS.listModels, {}),
        wsInvoke<SetActiveModelResult>(MODEL_PROVIDER_COMMANDS.getActiveModel, {}),
      ]);
      setProviders(providerResult.providers ?? []);
      setModels(modelResult.models ?? []);
      setActiveModelId(activeResult.modelId ?? null);
      setLoadError(null);
    } catch (err) {
      setLoadError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    return onServerEvent((event) => {
      if (typeof event.type === 'string' && REFRESH_EVENTS.has(event.type)) void refresh();
    });
  }, [refresh]);

  const setActiveModel = useCallback(
    async (modelId: string | null) => {
      const result = await wsInvoke<SetActiveModelResult>(MODEL_PROVIDER_COMMANDS.setActiveModel, { modelId });
      setActiveModelId(result.modelId ?? null);
      return result;
    },
    [],
  );

  return { providers, models, activeModelId, loading, loadError, refresh, setActiveModel };
}

type Controller = ReturnType<typeof useModelProvidersController>;

function ProvidersPane({ controller }: { controller: Controller }) {
  const { providers, loading, loadError, refresh } = controller;
  const [form, setForm] = useState<ProviderFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formInfo, setFormInfo] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerInfo, setBannerInfo] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestState>>({});

  const editingProvider = useMemo(
    () => (form?.id ? providers.find((provider) => provider.id === form.id) ?? null : null),
    [form?.id, providers],
  );

  const openCreate = () => {
    setFormError(null);
    setFormInfo(null);
    setForm(emptyForm());
  };

  const openEdit = (provider: ModelProviderSummary) => {
    setFormError(null);
    setFormInfo(null);
    setForm({
      id: provider.id,
      name: provider.name,
      kind: provider.kind,
      baseUrl: provider.baseUrl,
      apiKey: '',
      modelsText: provider.models.join('\n'),
      enabled: provider.enabled,
    });
  };

  const updateForm = (patch: Partial<ProviderFormState>) => {
    setForm((current) => (current ? { ...current, ...patch } : current));
  };

  const changeKind = (kind: LlmProviderKind) => {
    setForm((current) => {
      if (!current) return current;
      const isDefaultBaseUrl = current.baseUrl === '' || Object.values(DEFAULT_PROVIDER_BASE_URLS).includes(current.baseUrl);
      return {
        ...current,
        kind,
        baseUrl: isDefaultBaseUrl ? DEFAULT_PROVIDER_BASE_URLS[kind] : current.baseUrl,
      };
    });
  };

  const handleFetchModels = async () => {
    if (!form) return;
    const baseUrl = form.baseUrl.trim();
    if (!baseUrl) {
      setFormError('Base URL is required before fetching models.');
      return;
    }
    setFetching(true);
    setFormError(null);
    setFormInfo(null);
    try {
      const params: Record<string, unknown> = { kind: form.kind, baseUrl };
      if (form.id) params.id = form.id;
      if (form.apiKey.trim()) params.apiKey = form.apiKey.trim();
      const result = await wsInvoke<ProviderModelsResult>(MODEL_PROVIDER_COMMANDS.listProviderModels, params, { timeoutMs: 30_000 });
      updateForm({ modelsText: (result.models ?? []).join('\n') });
      if (result.error) {
        setFormError(`Could not fetch models: ${result.error}`);
      } else {
        setFormInfo(`Fetched ${result.models.length} model${result.models.length === 1 ? '' : 's'}. Review the list and save to keep it.`);
      }
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setFetching(false);
    }
  };

  const handleSave = async () => {
    if (!form) return;
    const name = form.name.trim();
    const baseUrl = form.baseUrl.trim();
    if (!name) {
      setFormError('Name is required.');
      return;
    }
    if (!baseUrl) {
      setFormError('Base URL is required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload: Record<string, unknown> = {
        name,
        kind: form.kind,
        baseUrl,
        models: parseModelListInput(form.modelsText),
        enabled: form.enabled,
      };
      if (form.id) payload.id = form.id;
      if (form.apiKey.trim()) payload.apiKey = form.apiKey.trim();
      const response = await wsInvoke<{ provider: ModelProviderSummary }>(MODEL_PROVIDER_COMMANDS.upsertProvider, payload);
      setForm(null);
      setBannerError(null);
      setBannerInfo(`Saved provider "${response.provider.name}".`);
      await refresh();
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider: ModelProviderSummary) => {
    setTestResults((current) => ({ ...current, [provider.id]: { pending: true } }));
    try {
      const result = await wsInvoke<ProviderTestResult>(
        MODEL_PROVIDER_COMMANDS.testProvider,
        { id: provider.id },
        { timeoutMs: 30_000 },
      );
      setTestResults((current) => ({
        ...current,
        [provider.id]: { pending: false, ok: result.ok, message: `${result.message} (${result.latency_ms} ms)` },
      }));
    } catch (err) {
      setTestResults((current) => ({
        ...current,
        [provider.id]: { pending: false, ok: false, message: errorText(err) },
      }));
    }
  };

  const handleDelete = async (provider: ModelProviderSummary) => {
    const confirmed = typeof window !== 'undefined' && window.confirm(`Delete model provider "${provider.name}"?`);
    if (!confirmed) return;
    setBannerError(null);
    setBannerInfo(null);
    try {
      await wsInvoke(MODEL_PROVIDER_COMMANDS.deleteProvider, { id: provider.id });
      if (form?.id === provider.id) setForm(null);
      setBannerInfo(`Deleted provider "${provider.name}".`);
      await refresh();
    } catch (err) {
      setBannerError(errorText(err));
    }
  };

  const handleToggleEnabled = async (provider: ModelProviderSummary, enabled: boolean) => {
    setBannerError(null);
    setBannerInfo(null);
    try {
      await wsInvoke(MODEL_PROVIDER_COMMANDS.upsertProvider, { id: provider.id, enabled });
      await refresh();
    } catch (err) {
      setBannerError(errorText(err));
    }
  };

  if (loading) {
    return <p className="mt-4 text-body-ui text-muted">Loading model providers…</p>;
  }

  return (
    <div className="mt-4 space-y-4">
      {loadError && (
        <InlineBanner tone="error">
          Could not load model providers: {loadError}{' '}
          <SettingsButton variant="invisible" onClick={() => void refresh()}>
            Retry
          </SettingsButton>
        </InlineBanner>
      )}
      {bannerError && <InlineBanner tone="error">{bannerError}</InlineBanner>}
      {bannerInfo && <InlineBanner tone="info">{bannerInfo}</InlineBanner>}

      {providers.length === 0 && !form && !loadError && (
        <InlineBanner tone="info">
          No model providers configured. Add a provider with its API key to start using models.
        </InlineBanner>
      )}

      {providers.length > 0 && (
        <ul className="space-y-2" data-testid="model-provider-list">
          {providers.map((provider) => {
            const test = testResults[provider.id];
            return (
              <li
                key={provider.id}
                className="rounded-medium border border-muted bg-default px-3 py-2.5"
                data-testid={`model-provider-${provider.id}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body-ui font-semibold text-default">{provider.name}</span>
                      <span className="rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">
                        {LLM_PROVIDER_LABELS[provider.kind]}
                      </span>
                      {!provider.enabled && (
                        <span className="rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">Disabled</span>
                      )}
                    </div>
                    <p className="mt-0.5 break-all text-body-small text-muted">{provider.baseUrl}</p>
                    <p className="mt-0.5 text-body-small text-muted">
                      {provider.models.length} model{provider.models.length === 1 ? '' : 's'}
                      {' · '}
                      {provider.hasApiKey ? `API key ${provider.apiKeyMasked}` : 'No API key'}
                    </p>
                    {test && (
                      <p
                        className={`mt-1 text-body-small ${test.pending ? 'text-muted' : test.ok ? 'text-default' : 'text-default'}`}
                        role="status"
                      >
                        {test.pending ? 'Testing connection…' : test.ok ? `✓ ${test.message}` : `✗ ${test.message}`}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <SettingsSwitch
                      label={`Enable ${provider.name}`}
                      checked={provider.enabled}
                      onCheckedChange={(checked) => void handleToggleEnabled(provider, checked)}
                    />
                    <SettingsButton onClick={() => void handleTest(provider)} disabled={test?.pending === true}>
                      Test connection
                    </SettingsButton>
                    <SettingsButton onClick={() => openEdit(provider)}>Edit</SettingsButton>
                    <SettingsButton onClick={() => void handleDelete(provider)}>Delete</SettingsButton>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form ? (
        <form
          className="space-y-3 rounded-medium border border-muted bg-default p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
          data-testid="model-provider-form"
        >
          <h3 className="text-body-ui font-semibold text-default">
            {form.id ? `Edit ${editingProvider?.name ?? 'provider'}` : 'Add model provider'}
          </h3>
          {formError && <InlineBanner tone="error">{formError}</InlineBanner>}
          {formInfo && <InlineBanner tone="info">{formInfo}</InlineBanner>}
          <div className="grid gap-3 @md:grid-cols-2">
            <SettingsTextInput label="Name" value={form.name} onValueChange={(value) => updateForm({ name: value })} placeholder="OpenAI" />
            <div className="flex flex-col gap-1">
              <label htmlFor="model-provider-kind" className="text-body-small font-medium text-default">
                Provider type
              </label>
              <SettingsSelect
                id="model-provider-kind"
                label="Provider type"
                value={form.kind}
                options={LLM_PROVIDER_KINDS.map((kind) => ({ value: kind, label: LLM_PROVIDER_LABELS[kind] }))}
                onChange={(value) => {
                  if (value === 'openai' || value === 'anthropic') changeKind(value);
                }}
              />
            </div>
          </div>
          <SettingsTextInput
            label="Base URL"
            value={form.baseUrl}
            onValueChange={(value) => updateForm({ baseUrl: value })}
            placeholder={DEFAULT_PROVIDER_BASE_URLS[form.kind]}
            hint={
              form.kind === 'openai'
                ? 'OpenAI-compatible endpoint, e.g. https://api.openai.com/v1 or a local server ending in /v1.'
                : 'Anthropic API base URL. /v1/messages and /v1/models are appended automatically.'
            }
          />
          <SettingsTextInput
            label="API key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={form.apiKey}
            onValueChange={(value) => updateForm({ apiKey: value })}
            placeholder={
              editingProvider?.hasApiKey
                ? `Saved key ${editingProvider.apiKeyMasked} — leave blank to keep`
                : form.kind === 'anthropic'
                  ? 'sk-ant-…'
                  : 'sk-…'
            }
            hint="Stored locally in SQLite and never shown again in full."
          />
          <div className="space-y-1">
            <SettingsTextArea
              label="Models"
              rows={4}
              value={form.modelsText}
              onValueChange={(value) => updateForm({ modelsText: value })}
              placeholder={'One model per line, e.g.\ngpt-4o-mini\nclaude-sonnet-4-5'}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-small text-muted">One model id per line, or comma separated.</span>
              <SettingsButton onClick={() => void handleFetchModels()} disabled={fetching}>
                {fetching ? 'Fetching…' : 'Fetch models'}
              </SettingsButton>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SettingsSwitch label="Enabled" checked={form.enabled} onCheckedChange={(checked) => updateForm({ enabled: checked })} />
            <span className="text-body-ui text-default">Enabled</span>
          </div>
          <div className="flex items-center gap-2">
            <SettingsButton type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save provider'}
            </SettingsButton>
            <SettingsButton
              variant="invisible"
              onClick={() => {
                setForm(null);
                setFormError(null);
                setFormInfo(null);
              }}
            >
              Cancel
            </SettingsButton>
          </div>
        </form>
      ) : (
        <div>
          <SettingsButton variant="primary" onClick={openCreate}>
            Add provider
          </SettingsButton>
        </div>
      )}
    </div>
  );
}

function ModelsPane({ controller }: { controller: Controller }) {
  const { providers, models, activeModelId, loading, loadError, setActiveModel } = controller;
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = useMemo(() => {
    const list: Array<{ value: string; label: string }> = [{ value: '', label: 'Auto (first available model)' }];
    for (const model of models) list.push({ value: model.id, label: `${model.providerName} / ${model.model}` });
    if (activeModelId && !models.some((model) => model.id === activeModelId)) {
      list.push({ value: activeModelId, label: `${activeModelId} (unavailable)` });
    }
    return list;
  }, [models, activeModelId]);

  const handleChange = async (value: string) => {
    setSaving(true);
    setError(null);
    setInfo(null);
    try {
      const result = await setActiveModel(value === '' ? null : value);
      setInfo(result.modelId ? `Active model set to ${result.modelId}.` : 'Active model set to Auto.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="mt-4 text-body-ui text-muted">Loading models…</p>;
  }

  if (loadError && providers.length === 0 && models.length === 0) {
    return <p className="mt-4 text-body-ui text-muted">Models are unavailable until the backend connection is restored.</p>;
  }

  const hasEnabledModels = models.length > 0;
  const enabledProviders = providers.filter((provider) => provider.enabled).length;

  return (
    <div className="mt-4 space-y-3">
      {error && <InlineBanner tone="error">{error}</InlineBanner>}
      {info && <InlineBanner tone="info">{info}</InlineBanner>}
      {!hasEnabledModels && (
        <InlineBanner tone="info">
          {providers.length === 0
            ? 'No models available. Add a model provider in the Providers section first.'
            : enabledProviders === 0
              ? 'No models available. Enable at least one provider.'
              : 'No models available. Add model ids to an enabled provider or use Fetch models.'}
        </InlineBanner>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="active-model-select" className="text-body-small font-medium text-default">
          Active model
        </label>
        <SettingsSelect
          id="active-model-select"
          label="Active model"
          value={activeModelId ?? ''}
          options={options}
          onChange={(value) => void handleChange(value)}
          disabled={saving}
        />
        <p className="text-body-small text-muted">
          Used for new chats and agent sessions. Auto picks the first model of the first enabled provider.
        </p>
      </div>
      {hasEnabledModels && (
        <ul className="space-y-1 text-body-small text-muted">
          {models.map((model) => (
            <li key={model.id}>
              {model.providerName} / {model.model}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ModelProvidersContent({ includeSections }: { includeSections: boolean }) {
  const controller = useModelProvidersController();
  if (!includeSections) {
    return (
      <div className="space-y-9" data-testid="model-providers-panel">
        <ProvidersPane controller={controller} />
        <ModelsPane controller={controller} />
      </div>
    );
  }
  return (
    <div className="space-y-9" data-testid="model-providers-settings">
      <SettingsSection meta={sectionMeta('model-providers-providers')}>
        <ProvidersPane controller={controller} />
      </SettingsSection>
      <SettingsSection meta={sectionMeta('model-providers-models')}>
        <ModelsPane controller={controller} />
      </SettingsSection>
    </div>
  );
}

export function ModelProvidersSettings() {
  return <ModelProvidersContent includeSections />;
}

export function ModelProvidersSettingsPanel() {
  return <ModelProvidersContent includeSections={false} />;
}

export type { ModelProviderSummary, LlmModelInfo };
