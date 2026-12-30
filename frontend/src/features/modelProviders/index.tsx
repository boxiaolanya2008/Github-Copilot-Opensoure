import { useCallback, useEffect, useMemo, useState } from 'react';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  DEFAULT_PROVIDER_BASE_URLS,
  LLM_PROVIDER_DESCRIPTIONS,
  LLM_PROVIDER_KINDS,
  LLM_PROVIDER_LABELS,
  MODEL_PROVIDER_COMMANDS,
  MODEL_PROVIDER_EVENTS,
  customHeaderEntriesOf,
  parseCustomHeadersInput,
  parseModelListInput,
  type CustomHeaderEntry,
  type LlmModelInfo,
  type LlmProviderKind,
  type ModelProviderListResult,
  type ModelProviderSummary,
  type ModelListResult,
  type ProviderModelsResult,
  type ProviderTestResult,
  type SetActiveModelResult,
} from '@shared/domain/llm';
import { Select } from '@/components/ui/Select';
import { SettingsSection } from '../settings/SettingsSection';
import { SettingsButton, InlineBanner, SettingsSelect, SettingsSwitch, SettingsTextArea, SettingsTextInput } from '../settings/SettingsControls';
import { sectionMeta } from '../settings/meta';
import { ModelCatalogDialog } from './ModelCatalogDialog';
import { applyCatalogSelection } from './catalogSelection';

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
  headers: HeaderRow[];
  enabled: boolean;
}

interface HeaderRow extends CustomHeaderEntry {
  key: string;
}

let headerRowSeq = 0;

function headerRowsFrom(entries: CustomHeaderEntry[]): HeaderRow[] {
  return entries.map((entry) => ({ ...entry, key: `hdr_${++headerRowSeq}` }));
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
    headers: [],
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
  const [catalogModels, setCatalogModels] = useState<string[] | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerInfo, setBannerInfo] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestState>>({});
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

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
      headers: headerRowsFrom(customHeaderEntriesOf(provider.headers)),
      enabled: provider.enabled,
    });
  };

  const updateForm = (patch: Partial<ProviderFormState>) => {
    setForm((current) => (current ? { ...current, ...patch } : current));
  };

  const addHeaderRow = () => {
    setForm((current) =>
      current ? { ...current, headers: [...current.headers, { key: `hdr_${++headerRowSeq}`, name: '', value: '' }] } : current,
    );
  };

  const updateHeaderRow = (key: string, patch: Partial<CustomHeaderEntry>) => {
    setForm((current) =>
      current
        ? { ...current, headers: current.headers.map((row) => (row.key === key ? { ...row, ...patch } : row)) }
        : current,
    );
  };

  const removeHeaderRow = (key: string) => {
    setForm((current) => (current ? { ...current, headers: current.headers.filter((row) => row.key !== key) } : current));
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
      setFormError('Enter a base URL.');
      return;
    }
    setFetching(true);
    setFormError(null);
    setFormInfo(null);
    try {
      const params: Record<string, unknown> = { kind: form.kind, baseUrl };
      if (form.id) params.id = form.id;
      if (form.apiKey.trim()) params.apiKey = form.apiKey.trim();
      if (form.headers.some((row) => row.name.trim().length > 0 && row.value.trim().length > 0)) {
        params.headers = form.headers
          .filter((row) => row.name.trim().length > 0 && row.value.trim().length > 0)
          .map(({ name, value }) => ({ name: name.trim(), value: value.trim() }));
      }
      const result = await wsInvoke<ProviderModelsResult>(MODEL_PROVIDER_COMMANDS.listProviderModels, params, { timeoutMs: 30_000 });
      if (result.error) {
        setFormError(result.error);
      } else {
        setFormError(null);
        setCatalogModels(result.models ?? []);
      }
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setFetching(false);
    }
  };

  const handleCatalogConfirm = (selected: string[]) => {
    if (!catalogModels) return;
    updateForm({ modelsText: applyCatalogSelection(catalogModels, selected) });
    setFormInfo(`Fetched ${catalogModels.length} model${catalogModels.length === 1 ? '' : 's'}.`);
    setCatalogModels(null);
  };

  const handleSave = async () => {
    if (!form) return;
    const name = form.name.trim();
    const baseUrl = form.baseUrl.trim();
    if (!name) {
      setFormError('Enter a display name.');
      return;
    }
    if (!baseUrl) {
      setFormError('Enter a base URL.');
      return;
    }
    try {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('unsupported protocol');
    } catch {
      setFormError('Enter a valid URL starting with http:// or https://.');
      return;
    }
    let headers: Record<string, string>;
    try {
      headers = parseCustomHeadersInput(
        form.headers.filter((row) => row.name.trim().length > 0 || row.value.trim().length > 0).map(({ name, value }) => ({ name, value })),
      );
    } catch (err) {
      setFormError(errorText(err));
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
        headers,
      };
      if (form.id) payload.id = form.id;
      if (form.apiKey.trim()) payload.apiKey = form.apiKey.trim();
      await wsInvoke<{ provider: ModelProviderSummary }>(MODEL_PROVIDER_COMMANDS.upsertProvider, payload);
      setForm(null);
      setBannerError(null);
      setBannerInfo('Model provider added.');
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
    setPendingDeleteId(null);
    setBannerError(null);
    setBannerInfo(null);
    try {
      await wsInvoke(MODEL_PROVIDER_COMMANDS.deleteProvider, { id: provider.id });
      if (form?.id === provider.id) setForm(null);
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
    return (
      <div className="flex items-center justify-center py-8" role="status" aria-label="Loading model providers">
        <span className="inline-block size-5 shrink-0 animate-spin rounded-full border-2 border-muted border-t-default text-muted" aria-hidden="true" />
        <span className="sr-only">Loading model providers</span>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4">
      {loadError && (
        <InlineBanner tone="error">
          {loadError}{' '}
          <SettingsButton variant="invisible" onClick={() => void refresh()}>
            Retry
          </SettingsButton>
        </InlineBanner>
      )}
      {bannerError && <InlineBanner tone="error">{bannerError}</InlineBanner>}
      {bannerInfo && <InlineBanner tone="info">{bannerInfo}</InlineBanner>}

      {providers.length === 0 && !form && !loadError && (
        <InlineBanner tone="info">
          Access models from other providers with your own API keys. Keys stay private and go straight to the provider.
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
                      {provider.models.length === 0
                        ? 'No models configured'
                        : `${provider.models.length} model${provider.models.length === 1 ? '' : 's'}`}
                      {' · '}
                      {provider.hasApiKey ? `API key ${provider.apiKeyMasked}` : 'None'}
                    </p>
                    {test && (
                      <p
                        className={`mt-1 text-body-small ${test.pending ? 'text-muted' : test.ok ? 'text-default' : 'text-danger'}`}
                        role="status"
                      >
                        {test.pending ? 'Testing…' : `${test.ok ? 'Connected' : 'Failed'} · ${test.message}`}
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
                    {pendingDeleteId === provider.id ? (
                      <>
                        <SettingsButton variant="invisible" onClick={() => setPendingDeleteId(null)}>
                          Cancel
                        </SettingsButton>
                        <SettingsButton className="text-danger" onClick={() => void handleDelete(provider)}>
                          Remove
                        </SettingsButton>
                      </>
                    ) : (
                      <>
                        <SettingsButton onClick={() => openEdit(provider)}>Edit</SettingsButton>
                        <SettingsButton onClick={() => setPendingDeleteId(provider.id)}>Delete</SettingsButton>
                      </>
                    )}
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
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 @md:grid-cols-2 @md:items-start">
            <div className="flex min-w-0 flex-col gap-1" data-testid="model-provider-field-name">
              <label htmlFor="model-provider-name" className="flex h-5 items-center text-body-small font-medium text-default">
                Display name
              </label>
              <input
                id="model-provider-name"
                value={form.name}
                onChange={(event) => updateForm({ name: event.target.value })}
                placeholder="OpenAI"
                data-testid="model-provider-name-input"
                className="h-8 w-full rounded-medium border border-control-rest bg-default px-3 text-body-medium text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1" data-testid="model-provider-field-kind">
              <label htmlFor="model-provider-kind" className="flex h-5 items-center text-body-small font-medium text-default">
                Add model provider
              </label>
              <SettingsSelect
                id="model-provider-kind"
                label="Add model provider"
                className="w-full"
                value={form.kind}
                options={LLM_PROVIDER_KINDS.map((kind) => ({ value: kind, label: LLM_PROVIDER_LABELS[kind] }))}
                onChange={(value) => {
                  if (value === 'openai' || value === 'anthropic') changeKind(value);
                }}
              />
            </div>
          </div>
          <p className="text-body-small text-muted" data-testid="model-provider-kind-description">
            {LLM_PROVIDER_DESCRIPTIONS[form.kind]}
          </p>
          <SettingsTextInput
            label="Base URL"
            value={form.baseUrl}
            onValueChange={(value) => updateForm({ baseUrl: value })}
            placeholder={DEFAULT_PROVIDER_BASE_URLS[form.kind]}
            hint={
              form.kind === 'openai'
                ? 'Include the OpenAI-compatible root, e.g. "https://api.openai.com/v1" or "https://api.together.xyz/v1".'
                : 'Anthropic API root, e.g. "https://api.anthropic.com".'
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
                ? `Replace key (${editingProvider.apiKeyMasked})`
                : form.kind === 'anthropic'
                  ? 'sk-ant-…'
                  : 'sk-…'
            }
            hint={
              editingProvider?.hasApiKey
                ? 'Leave blank to keep the existing key. Stored locally in SQLite and never shown again in full.'
                : 'Stored locally in SQLite and never shown again in full.'
            }
          />
          <div className="space-y-1">
            <SettingsTextArea
              label="Models"
              rows={4}
              value={form.modelsText}
              onValueChange={(value) => updateForm({ modelsText: value })}
              placeholder={
                form.kind === 'anthropic' ? 'e.g. claude-sonnet-4-6' : 'e.g. gpt-4o-mini'
              }
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-small text-muted">Sync from the endpoint or add one by ID.</span>
              <SettingsButton onClick={() => void handleFetchModels()} disabled={fetching}>
                {fetching ? 'Refreshing…' : 'Refresh catalog'}
              </SettingsButton>
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-1" data-testid="model-provider-field-headers">
            <span className="flex h-5 items-center text-body-small font-medium text-default">Custom headers</span>
            {form.headers.length > 0 && (
              <ul className="space-y-2">
                {form.headers.map((row, index) => (
                  <li key={row.key} className="flex items-center gap-2" data-testid="model-provider-header-row">
                    <input
                      aria-label={`Header name ${index + 1}`}
                      value={row.name}
                      onChange={(event) => updateHeaderRow(row.key, { name: event.target.value })}
                      placeholder="Name"
                      spellCheck={false}
                      data-testid="model-provider-header-name"
                      className="h-8 min-w-0 flex-1 rounded-medium border border-control-rest bg-default px-3 text-body-medium text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
                    />
                    <input
                      aria-label={`Header value ${index + 1}`}
                      value={row.value}
                      onChange={(event) => updateHeaderRow(row.key, { value: event.target.value })}
                      placeholder="Value"
                      spellCheck={false}
                      data-testid="model-provider-header-value"
                      className="h-8 min-w-0 flex-1 rounded-medium border border-control-rest bg-default px-3 text-body-medium text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
                    />
                    <SettingsButton
                      variant="invisible"
                      onClick={() => removeHeaderRow(row.key)}
                      aria-label={`Remove header ${index + 1}`}
                    >
                      Remove
                    </SettingsButton>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-small text-muted">
                Extra HTTP headers sent with every request to this provider. Content-Type, Authorization and other required headers stay managed automatically.
              </span>
              <SettingsButton onClick={addHeaderRow} data-testid="model-provider-add-header">
                Add header
              </SettingsButton>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SettingsSwitch label="Enabled" checked={form.enabled} onCheckedChange={(checked) => updateForm({ enabled: checked })} />
            <span className="text-body-ui text-default">Enabled</span>
          </div>
          <div className="flex items-center gap-2">
            <SettingsButton type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving provider. Please wait.' : form.id ? 'Save changes' : 'Add provider'}
            </SettingsButton>
            <SettingsButton
              variant="invisible"
              onClick={() => {
                setForm(null);
                setFormError(null);
                setFormInfo(null);
                setCatalogModels(null);
              }}
            >
              Cancel
            </SettingsButton>
          </div>
        </form>
      ) : (
        <div>
          <SettingsButton onClick={openCreate}>Add provider</SettingsButton>
        </div>
      )}
      <ModelCatalogDialog
        open={catalogModels !== null}
        models={catalogModels ?? []}
        onCancel={() => setCatalogModels(null)}
        onConfirm={handleCatalogConfirm}
      />
    </div>
  );
}

function ModelsPane({ controller }: { controller: Controller }) {
  const { providers, models, activeModelId, loading, loadError, setActiveModel } = controller;
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = useMemo(() => {
    const list: Array<{ value: string; label: string }> = [{ value: '', label: 'Auto' }];
    for (const model of models) list.push({ value: model.id, label: `${model.providerName} / ${model.model}` });
    if (activeModelId && !models.some((model) => model.id === activeModelId)) {
      list.push({ value: activeModelId, label: activeModelId });
    }
    return list;
  }, [models, activeModelId]);

  const handleChange = async (value: string) => {
    setSaving(true);
    setError(null);
    setInfo(null);
    try {
      const result = await setActiveModel(value === '' ? null : value);
      setInfo(result.modelId ? result.modelId : 'Auto');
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
    return (
      <p className="mt-4 text-body-ui text-muted" role="alert">
        Couldn&apos;t load models.
      </p>
    );
  }

  const hasEnabledModels = models.length > 0;

  return (
    <div className="mt-4 space-y-3">
      {error && <InlineBanner tone="error">{error}</InlineBanner>}
      {info && <InlineBanner tone="info">{info}</InlineBanner>}
      {!hasEnabledModels && <InlineBanner tone="info">No models configured</InlineBanner>}
      <div className="flex flex-col items-start gap-1">
        <label htmlFor="active-model-select" className="text-body-small font-medium text-default">
          Active model
        </label>
        <Select
          id="active-model-select"
          ariaLabel="Active model"
          describedBy="active-model-description"
          value={activeModelId ?? ''}
          options={options}
          onChange={(value) => void handleChange(value)}
          disabled={saving}
        />
        <p id="active-model-description" className="text-body-small text-muted">
          The model new chats start with. Auto picks the first model of the first enabled provider.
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
