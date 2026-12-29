import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { wsInvoke } from '@/protocol/client';
import { MessageComposer } from '@/features/composer';
import type { ComposerAttachment, ComposerMode, ComposerModelOption } from '@/features/composer';
import type { CreateSessionResponse } from '@shared/domain/sessions';

const DEFAULT_MODELS: ComposerModelOption[] = [
  { id: 'default', label: 'Default', description: 'Use the default model', isDefault: true },
];

interface CatalogModel {
  id?: string;
  name?: string;
  description?: string;
}

function makeRequestId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toModelOptions(response: unknown): ComposerModelOption[] | null {
  if (!response || typeof response !== 'object') return null;
  const models = (response as { models?: unknown }).models;
  if (!Array.isArray(models)) return null;
  const options: ComposerModelOption[] = [...DEFAULT_MODELS];
  for (const entry of models as CatalogModel[]) {
    if (!entry || typeof entry.id !== 'string' || entry.id.length === 0) continue;
    options.push({
      id: entry.id,
      label: typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : entry.id,
      description: typeof entry.description === 'string' ? entry.description : undefined,
    });
  }
  return options.length > 1 ? options : null;
}

export default function NewSessionPage() {
  const navigate = useNavigate();
  const [models, setModels] = useState<ComposerModelOption[]>(DEFAULT_MODELS);
  const [mode, setMode] = useState<ComposerMode>('interactive');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftRestore, setDraftRestore] = useState<{ text: string; seq: number } | null>(null);

  useEffect(() => {
    let alive = true;
    wsInvoke<unknown>('list_models', {}, { timeoutMs: 5000 })
      .then((response) => {
        if (!alive) return;
        const options = toModelOptions(response);
        if (options) setModels(options);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const handleSend = useCallback(
    async (text: string, attachments?: ComposerAttachment[]) => {
      if (submitting) return;
      setSubmitting(true);
      setError(null);
      const requestId = makeRequestId();
      try {
        const response = await wsInvoke<CreateSessionResponse>(
          'create_session',
          {
            cwd: '/',
            session_type: 'general_chat',
            mode,
            prompt: text,
            request_id: requestId,
            client_request_id: requestId,
            readable_working_directory: true,
            permission_mode: 'manual',
            permission_mode_inherited: true,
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
          navigate(`/chats/${sessionId}`, { state: { initialPrompt: text, attachments } });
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
    [mode, navigate, submitting],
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
                  data-invertocat-anchor=""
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
                  mode={mode}
                  onModeChange={setMode}
                  models={models}
                  initialValue={draftRestore?.text ?? ''}
                  autoFocus
                  minRows={1}
                  disabled={submitting}
                  onSend={(text, attachments) => {
                    void handleSend(text, attachments);
                  }}
                />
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
