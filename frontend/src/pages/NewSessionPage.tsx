import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { MODEL_PROVIDER_COMMANDS, NO_MODEL_PROVIDER_MESSAGE } from '@shared/domain/llm';
import type { CreateSessionResponse } from '@shared/domain/sessions';
import { wsInvoke } from '@/protocol/client';
import { MessageComposer, extractActiveModelId } from '@/features/composer';
import type { ComposerAttachment, ComposerMode, ComposerModelOption } from '@/features/composer';
import {
  WorkspacePicker,
  listPickerWorkspaces,
  prepareSettingsTab,
  resolveNewSessionWorkspaceId,
  type PickerWorkspace,
} from '@/features/workspacePicker';
import { refreshWorkspace, useWorkspaceStore } from '@/stores/workspaceStore';

interface CatalogModel {
  id?: string;
  name?: string;
  displayName?: string;
  display_name?: string;
  model?: string;
  providerName?: string;
  provider_name?: string;
  description?: string;
  isDefault?: unknown;
  is_default?: unknown;
  default?: unknown;
}

interface ProviderLike {
  kind?: unknown;
  enabled?: unknown;
  hasApiKey?: unknown;
  apiKeyMasked?: unknown;
  apiKey?: unknown;
  has_secret?: unknown;
}

function makeRequestId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function firstText(...values: Array<unknown>): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
}

function toModelOptions(response: unknown): ComposerModelOption[] {
  if (!response || typeof response !== 'object') return [];
  const models = (response as { models?: unknown }).models;
  if (!Array.isArray(models)) return [];
  const options: ComposerModelOption[] = [];
  const seen = new Set<string>();
  for (const entry of models as CatalogModel[]) {
    if (!entry || typeof entry.id !== 'string' || entry.id.length === 0) continue;
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const label = firstText(entry.displayName, entry.display_name, entry.name, entry.model) ?? entry.id;
    const provider = firstText(entry.providerName, entry.provider_name);
    const description = provider ?? firstText(entry.description);
    const isDefault = entry.isDefault === true || entry.is_default === true || entry.default === true;
    options.push({
      id: entry.id,
      label,
      description: description && description !== label ? description : undefined,
      ...(isDefault ? { isDefault: true } : {}),
    });
  }
  return options;
}

function parseProviderList(response: unknown): ProviderLike[] | null {
  if (!response || typeof response !== 'object') return null;
  const providers = (response as { providers?: unknown }).providers;
  if (!Array.isArray(providers)) return null;
  return providers.filter((entry): entry is ProviderLike => Boolean(entry) && typeof entry === 'object');
}

function hasConfiguredProvider(providers: ProviderLike[]): boolean {
  return providers.some((provider) => {
    if (provider.kind !== 'openai' && provider.kind !== 'anthropic') return false;
    if (provider.enabled === false) return false;
    if (typeof provider.apiKey === 'string' && provider.apiKey.trim().length > 0) return true;
    if (typeof provider.apiKeyMasked === 'string' && provider.apiKeyMasked.trim().length > 0) return true;
    return provider.hasApiKey === true || provider.has_secret === true;
  });
}

export default function NewSessionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const locationState = location.state as { workspaceId?: string; workspacePath?: string } | null;
  const queryWorkspaceId = searchParams.get('workspace');
  const requestedWorkspaceId = queryWorkspaceId || locationState?.workspaceId || null;
  const stateMatchesRequested =
    !locationState?.workspaceId || locationState.workspaceId === requestedWorkspaceId;
  const requestedWorkspacePath = stateMatchesRequested ? locationState?.workspacePath ?? null : null;
  const [models, setModels] = useState<ComposerModelOption[]>([]);
  const [selectedModelId, setSelectedModelId] = useState('');
  const [noModelProvider, setNoModelProvider] = useState(false);
  const [mode, setMode] = useState<ComposerMode>('interactive');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftRestore, setDraftRestore] = useState<{ text: string; seq: number } | null>(null);
  const [workspaceId, setWorkspaceId] = useState<string | null>(requestedWorkspaceId);
  const [workspace, setWorkspace] = useState<PickerWorkspace | null>(null);
  const [presetWorkspacePath, setPresetWorkspacePath] = useState(requestedWorkspacePath ?? '');
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const composerWorkspaceId = resolveNewSessionWorkspaceId({
    selectedWorkspaceId: workspaceId,
    requestedWorkspaceId,
    activeWorkspaceId,
  });

  useEffect(() => {
    if (!requestedWorkspaceId) return;
    let alive = true;
    setWorkspaceId(requestedWorkspaceId);
    setPresetWorkspacePath(requestedWorkspacePath ?? '');
    void listPickerWorkspaces()
      .then((workspaces) => {
        if (!alive) return;
        const found = workspaces.find((entry) => entry.id === requestedWorkspaceId);
        if (found) {
          setWorkspace(found);
          setPresetWorkspacePath(found.path);
        }
      })
      .catch(() => {
        // Keep any path supplied through navigation state when the workspace list cannot be loaded.
      });
    return () => {
      alive = false;
    };
  }, [requestedWorkspaceId, requestedWorkspacePath]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      let options: ComposerModelOption[] = [];
      let loaded = false;
      try {
        const response = await wsInvoke<unknown>(MODEL_PROVIDER_COMMANDS.listModels, {}, { timeoutMs: 5000 });
        if (!alive) return;
        options = toModelOptions(response);
        loaded = true;
      } catch {
        loaded = false;
      }
      let activeId: string | undefined;
      try {
        const activeResponse = await wsInvoke<unknown>(MODEL_PROVIDER_COMMANDS.getActiveModel, {}, { timeoutMs: 5000 });
        if (!alive) return;
        activeId = extractActiveModelId(activeResponse);
      } catch {
        activeId = undefined;
      }
      if (!alive) return;
      const preferred =
        options.length === 0
          ? ''
          : activeId && options.some((option) => option.id === activeId)
            ? activeId
            : options.find((option) => option.isDefault)?.id ?? options[0].id;
      setModels(options);
      if (preferred) setSelectedModelId(preferred);
      let configured: boolean | null = null;
      try {
        const providersResponse = await wsInvoke<unknown>(MODEL_PROVIDER_COMMANDS.listProviders, {}, { timeoutMs: 5000 });
        if (!alive) return;
        const providers = parseProviderList(providersResponse);
        if (providers) configured = hasConfiguredProvider(providers);
      } catch {
        configured = null;
      }
      if (!alive) return;
      if (configured === false) setNoModelProvider(true);
      else if (configured === true) setNoModelProvider(options.length === 0);
      else if (loaded) setNoModelProvider(options.length === 0);
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);

  const handleWorkspaceChange = useCallback((nextId: string | null, nextWorkspace?: PickerWorkspace | null) => {
    setWorkspaceId(nextId);
    setWorkspace(nextId ? nextWorkspace ?? null : null);
    setPresetWorkspacePath(nextId ? nextWorkspace?.path ?? '' : '');
    if (nextId) void refreshWorkspace(nextId);
  }, []);

  const handleModelChange = useCallback((nextModelId: string) => {
    setSelectedModelId(nextModelId);
  }, []);

  const openModelProviderSettings = useCallback(() => {
    prepareSettingsTab('model-providers');
    navigate('/settings');
  }, [navigate]);

  const handleSend = useCallback(
    async (text: string, attachments?: ComposerAttachment[]) => {
      if (submitting) return;
      setSubmitting(true);
      setError(null);
      const requestId = makeRequestId();
      const workspacePath = workspace?.path ?? presetWorkspacePath;
      try {
        const response = await wsInvoke<CreateSessionResponse>(
          'create_session',
          {
            cwd: workspacePath,
            session_type: 'general_chat',
            mode,
            prompt: text,
            request_id: requestId,
            client_request_id: requestId,
            readable_working_directory: true,
            permission_mode: 'manual',
            permission_mode_inherited: true,
            ...(workspaceId ? { workspaceId, workspace_id: workspaceId } : {}),
            ...(workspace?.repoFullName ? { repository_id: workspace.repoFullName } : {}),
            ...(selectedModelId ? { model: selectedModelId, model_id: selectedModelId } : {}),
            ...(attachments && attachments.length > 0
              ? {
                  attachments: attachments.map((attachment) => ({
                    type: attachment.kind,
                    name: attachment.name,
                    path: attachment.path,
                    mime_type: attachment.mimeType,
                    data: attachment.dataUrl,
                  })),
                }
              : {}),
          },
          { timeoutMs: 15000 },
        );
        const sessionId =
          typeof response?.session_id === 'string' && response.session_id.length > 0
            ? response.session_id
            : response?.session?.id;
        if (typeof sessionId === 'string' && sessionId.length > 0) {
          navigate(`/chats/${sessionId}`, {
            state: {
              initialPrompt: text,
              attachments,
              workspaceId: workspaceId ?? undefined,
              workspacePath: workspacePath || undefined,
            },
          });
        } else {
          setError('Session creation returned no session id.');
          setDraftRestore((previous) => ({ text, seq: (previous?.seq ?? 0) + 1 }));
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
        setDraftRestore((previous) => ({ text, seq: (previous?.seq ?? 0) + 1 }));
      } finally {
        setSubmitting(false);
      }
    },
    [mode, navigate, presetWorkspacePath, selectedModelId, submitting, workspace, workspaceId],
  );

  return (
    <div className="relative h-full" data-home-view="">
      <h1 className="sr-only">New</h1>
      <div className="relative flex h-full flex-col overflow-y-auto" data-home-scroll-container="">
        <div className="pointer-events-auto sticky top-0 z-20 h-11 shrink-0" data-tauri-drag-region="" />
        <div className="flex flex-1 flex-col px-8">
          <div
            className="mx-auto flex w-full max-w-4xl flex-col items-center @container pt-[calc(50vh-4.75rem)] has-[[data-home-banner]]:pt-[calc(50vh-6.25rem)]"
            data-home-prompt-container=""
          >
            <div className="pointer-events-auto w-full">
              <section className="relative mx-auto w-full max-w-[766px]">
                <div
                  data-testid="static-invertocat"
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-full left-1/2 mb-12 flex size-16 -translate-x-1/2 items-center justify-center"
                  style={{ color: 'var(--text-color-muted, #606265)' }}
                >
                  <svg width="64" height="64" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
                  </svg>
                </div>
                <MessageComposer
                  key={draftRestore?.seq ?? 0}
                  surface="home"
                  workspaceId={composerWorkspaceId}
                  mode={mode}
                  onModeChange={setMode}
                  models={models.length > 0 ? models : undefined}
                  selectedModelId={selectedModelId || undefined}
                  onModelChange={handleModelChange}
                  initialValue={draftRestore?.text ?? ''}
                  autoFocus
                  minRows={1}
                  disabled={submitting}
                  footerStart={
                    <div className="flex min-w-0 items-center gap-1">
                      <WorkspacePicker
                        value={workspaceId}
                        onChange={handleWorkspaceChange}
                        selectedWorkspace={workspace}
                        placement="top"
                        disabled={submitting}
                      />
                    </div>
                  }
                  onSend={(text, attachments) => {
                    void handleSend(text, attachments);
                  }}
                />
                {noModelProvider ? (
                  <div
                    role="status"
                    className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-medium border border-muted bg-muted px-3 py-2 text-body-small text-default"
                  >
                    <span>{NO_MODEL_PROVIDER_MESSAGE}</span>
                    <button
                      type="button"
                      onClick={openModelProviderSettings}
                      className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-medium border border-muted bg-transparent px-2.5 text-body-small text-default hover:bg-control-transparent-hover"
                    >
                      Open settings
                    </button>
                  </div>
                ) : null}
                {error ? (
                  <p role="alert" className="mt-2 text-body-small text-danger">
                    {error}
                  </p>
                ) : null}
              </section>
            </div>
          </div>
          <div className="mt-auto pt-8">
            <p className="pb-8 text-center text-body-small text-muted">
              <span className="home-glass-footer-line">
                <span className="inline-block">GitHub Copilot uses AI. Check for mistakes.</span>
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
