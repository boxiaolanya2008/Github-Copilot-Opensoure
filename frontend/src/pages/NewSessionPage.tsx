import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DEFAULT_SESSION_MODEL, deriveSessionTitle } from '@shared/domain/sessions';
import { invoke } from '@/lib/transport';
import { createSession, loadModels, sendMessage, useSessionStore } from '@/stores/sessionStore';

interface WorkspaceOption {
  id: string;
  name: string;
}

interface WorkspacesListResult {
  workspaces?: Array<{ id?: string; name?: string; title?: string }>;
}

export default function NewSessionPage() {
  const navigate = useNavigate();
  const storeError = useSessionStore((state) => state.error);
  const models = useSessionStore((state) => state.models);

  const [title, setTitle] = useState('');
  const [model, setModel] = useState(DEFAULT_SESSION_MODEL);
  const [workspaceId, setWorkspaceId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadModels();
    invoke<WorkspacesListResult>('workspaces.list', {})
      .then((result) => {
        if (cancelled) return;
        const items = (result?.workspaces ?? [])
          .filter((item): item is { id: string; name?: string; title?: string } => typeof item?.id === 'string')
          .map((item) => ({ id: item.id, name: item.name || item.title || item.id }));
        setWorkspaces(items);
      })
      .catch(() => {
        if (!cancelled) setWorkspaces([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSubmitting(true);
    try {
      const trimmedTitle = title.trim();
      const trimmedPrompt = prompt.trim();
      const session = await createSession({
        title: trimmedTitle || (trimmedPrompt ? deriveSessionTitle(trimmedPrompt) : undefined),
        model,
        workspaceId: workspaceId || null,
      });
      if (trimmedPrompt) {
        await sendMessage(session.id, trimmedPrompt);
      }
      navigate(`/chats/${session.id}`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : String(error));
    } finally {
      setSubmitting(false);
    }
  };

  const failure = formError ?? storeError;

  return (
    <div className="chats-page">
      <header className="chats-page-header">
        <div>
          <h1>New session</h1>
          <p className="chats-page-subtitle">Pick a model and workspace, then describe what you want to get done.</p>
        </div>
        <Link to="/chats" className="chats-btn">
          Back to sessions
        </Link>
      </header>

      {failure ? (
        <div className="chats-inline-error" role="alert">
          {failure}
        </div>
      ) : null}

      <form className="chats-form" onSubmit={handleSubmit}>
        <label className="chats-form-field">
          <span className="chats-form-label">Title</span>
          <input
            className="chats-form-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Optional — derived from your first prompt"
            maxLength={200}
          />
        </label>

        <label className="chats-form-field">
          <span className="chats-form-label">Model</span>
          <select
            className="chats-form-select"
            value={model}
            onChange={(event) => setModel(event.target.value)}
          >
            {models.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label} — {option.description}
              </option>
            ))}
          </select>
        </label>

        <label className="chats-form-field">
          <span className="chats-form-label">Workspace</span>
          <select
            className="chats-form-select"
            value={workspaceId}
            onChange={(event) => setWorkspaceId(event.target.value)}
          >
            <option value="">No workspace (scratch pad)</option>
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
          <span className="subtle">
            Sessions without a workspace work as a scratch pad for notes and pasted content.
          </span>
        </label>

        <label className="chats-form-field">
          <span className="chats-form-label">First prompt</span>
          <textarea
            className="chats-form-textarea"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe the task, paste code, or ask a question…"
          />
          <span className="subtle">Optional — you can also send it after the session opens.</span>
        </label>

        <div className="chats-form-actions">
          <button
            type="submit"
            className="chats-btn chats-btn--primary"
            disabled={submitting}
          >
            {submitting ? 'Creating…' : 'Create session'}
          </button>
          <Link to="/chats" className="chats-btn chats-btn--ghost">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
