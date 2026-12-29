import { useEffect, useId, useState, type FormEvent } from 'react';
import type { PullRequestDetail } from '@shared/domain/pullRequests';
import { rpcErrorMessage } from '@/lib/transport';
import { createPullRequest } from './pullRequestsApi';

interface CreatePullRequestDialogProps {
  repoScope?: string;
  defaultRepository: string;
  onClose: () => void;
  onCreated: (detail: PullRequestDetail) => void;
}

interface FieldErrors {
  repository?: string;
  title?: string;
  headRef?: string;
  baseRef?: string;
}

export function CreatePullRequestDialog({ repoScope, defaultRepository, onClose, onCreated }: CreatePullRequestDialogProps) {
  const [repository, setRepository] = useState(repoScope ?? defaultRepository);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [headRef, setHeadRef] = useState('');
  const [baseRef, setBaseRef] = useState('main');
  const [draft, setDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const titleId = useId();
  const bodyId = useId();
  const headId = useId();
  const baseId = useId();
  const repoId = useId();
  const draftId = useId();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!repoScope && !repository.trim()) next.repository = 'Repository is required.';
    if (!title.trim()) next.title = 'Title is required.';
    if (!headRef.trim()) next.headRef = 'Source branch is required.';
    if (!baseRef.trim()) next.baseRef = 'Target branch is required.';
    else if (headRef.trim() && headRef.trim() === baseRef.trim()) {
      next.headRef = 'Source and target branch must differ.';
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate();
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await createPullRequest({
        repo: repoScope ?? repository.trim(),
        title: title.trim(),
        body,
        headRef: headRef.trim(),
        baseRef: baseRef.trim(),
        draft,
      });
      onCreated(created);
    } catch (err) {
      setError(rpcErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="ui-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div className="ui-dialog pr-create-dialog" role="dialog" aria-modal="true" aria-labelledby="pr-create-dialog-title">
        <div className="ui-dialog-header">
          <span id="pr-create-dialog-title">New pull request</span>
          <button type="button" className="ui-icon-btn" aria-label="Close" onClick={onClose} disabled={submitting}>
            ✕
          </button>
        </div>
        <form className="pr-create-form" onSubmit={handleSubmit} noValidate>
          <div className="ui-dialog-body">
            <p className="pr-dialog-hint muted">Create a pull request from a branch in your repository.</p>

            <div className="ui-field">
              <label className="ui-field-label" htmlFor={repoId}>
                Repository
              </label>
              {repoScope ? (
                <div className="pr-repo-chip mono">{repoScope}</div>
              ) : (
                <>
                  <input
                    id={repoId}
                    className="ui-input"
                    value={repository}
                    onChange={(event) => setRepository(event.target.value)}
                    placeholder="owner/repo"
                    aria-invalid={Boolean(fieldErrors.repository)}
                  />
                  {fieldErrors.repository && <span className="ui-field-hint pr-field-error">{fieldErrors.repository}</span>}
                </>
              )}
            </div>

            <div className="ui-field">
              <label className="ui-field-label" htmlFor={titleId}>
                Title
              </label>
              <input
                id={titleId}
                className="ui-input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Pull request title"
                aria-invalid={Boolean(fieldErrors.title)}
                autoFocus
              />
              {fieldErrors.title && <span className="ui-field-hint pr-field-error">{fieldErrors.title}</span>}
            </div>

            <div className="ui-field">
              <label className="ui-field-label" htmlFor={bodyId}>
                Description <span className="ui-field-hint">(optional)</span>
              </label>
              <textarea
                id={bodyId}
                className="ui-textarea"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Add a description…"
              />
            </div>

            <div className="pr-form-grid">
              <div className="ui-field">
                <label className="ui-field-label" htmlFor={headId}>
                  Source branch
                </label>
                <input
                  id={headId}
                  className="ui-input mono"
                  value={headRef}
                  onChange={(event) => setHeadRef(event.target.value)}
                  placeholder="feature/my-change"
                  aria-invalid={Boolean(fieldErrors.headRef)}
                />
                {fieldErrors.headRef && <span className="ui-field-hint pr-field-error">{fieldErrors.headRef}</span>}
              </div>
              <div className="ui-field">
                <label className="ui-field-label" htmlFor={baseId}>
                  Target branch
                </label>
                <input
                  id={baseId}
                  className="ui-input mono"
                  value={baseRef}
                  onChange={(event) => setBaseRef(event.target.value)}
                  placeholder="main"
                  aria-invalid={Boolean(fieldErrors.baseRef)}
                />
                {fieldErrors.baseRef && <span className="ui-field-hint pr-field-error">{fieldErrors.baseRef}</span>}
              </div>
            </div>

            <label className="pr-checkbox-row" htmlFor={draftId}>
              <input id={draftId} type="checkbox" checked={draft} onChange={(event) => setDraft(event.target.checked)} />
              <span>Create as draft</span>
            </label>

            {error && (
              <div className="ui-banner ui-banner--danger" role="alert">
                {error}
              </div>
            )}
          </div>
          <div className="ui-dialog-footer">
            <button type="button" className="ui-btn" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="ui-btn ui-btn--primary" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create pull request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
