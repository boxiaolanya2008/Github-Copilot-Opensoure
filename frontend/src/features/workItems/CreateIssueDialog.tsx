import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Issue, IssueRepositoryFacet } from '@shared/domain/workItems';
import { rpcErrorMessage } from '@/lib/transport';
import { createIssue } from './api';
import { splitCommaList } from './format';

export interface CreateIssueDialogProps {
  open: boolean;
  repositories: IssueRepositoryFacet[];
  defaultRepo?: string;
  onClose: () => void;
  onCreated: (issue: Issue, options: { keepOpen: boolean }) => void;
}

interface DraftState {
  repo: string;
  title: string;
  body: string;
  labels: string;
  assignees: string;
}

const emptyDraft: DraftState = { repo: '', title: '', body: '', labels: '', assignees: '' };

function isDirty(draft: DraftState): boolean {
  return draft.title.trim() !== '' || draft.body.trim() !== '' || draft.labels.trim() !== '' || draft.assignees.trim() !== '';
}

export function CreateIssueDialog({ open, repositories, defaultRepo, onClose, onCreated }: CreateIssueDialogProps) {
  const [draft, setDraft] = useState<DraftState>(emptyDraft);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraft({ ...emptyDraft, repo: defaultRepo ?? '' });
    setSubmitting(false);
    setError(null);
    setConfirmDiscard(false);
    const frame = requestAnimationFrame(() => titleRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, defaultRepo]);

  const requestClose = () => {
    if (submitting) return;
    if (isDirty(draft) && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  if (!open) return null;

  const submit = async (keepOpen: boolean) => {
    const repo = defaultRepo ?? draft.repo;
    const title = draft.title.trim();
    if (!repo) {
      setError('Choose a repository to create the issue.');
      return;
    }
    if (!title) {
      setError('Add a title to create the issue.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const issue = await createIssue({
        repo,
        title,
        body: draft.body,
        labels: splitCommaList(draft.labels),
        assignees: splitCommaList(draft.assignees),
      });
      onCreated(issue, { keepOpen });
      if (keepOpen) {
        setDraft({ ...emptyDraft, repo });
        setSubmitting(false);
        titleRef.current?.focus();
      } else {
        onClose();
      }
    } catch (err) {
      setSubmitting(false);
      setError(`Failed to create issue. ${rpcErrorMessage(err)}`);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(false);
  };

  return (
    <div className="ui-dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && requestClose()}>
      <div className="ui-dialog wi-create-dialog" role="dialog" aria-modal="true" aria-labelledby="wi-create-title">
        <div className="ui-dialog-header">
          <span id="wi-create-title">Create new issue</span>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={requestClose} disabled={submitting}>
            Close
          </button>
        </div>

        {confirmDiscard ? (
          <div className="ui-dialog-body wi-discard">
            <h3>Discard unsaved changes?</h3>
            <p className="muted">Your issue draft will be lost.</p>
            <div className="wi-discard-actions">
              <button type="button" className="ui-btn" onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </button>
              <button type="button" className="ui-btn ui-btn--danger" onClick={onClose}>
                Discard
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="ui-dialog-body wi-form">
              {error && (
                <div className="ui-banner ui-banner--danger" role="alert">
                  {error}
                </div>
              )}

              <label className="ui-field">
                <span className="ui-field-label">Repository</span>
                <select
                  className="ui-select"
                  value={defaultRepo ?? draft.repo}
                  disabled={Boolean(defaultRepo) || submitting}
                  onChange={(event) => setDraft({ ...draft, repo: event.target.value })}
                >
                  <option value="">Select a repository</option>
                  {repositories.map((repo) => (
                    <option key={repo.id} value={repo.id}>
                      {repo.id}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ui-field">
                <span className="ui-field-label">Title</span>
                <input
                  ref={titleRef}
                  className="ui-input"
                  type="text"
                  placeholder="Add a title"
                  value={draft.title}
                  disabled={submitting}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                />
              </label>

              <label className="ui-field">
                <span className="ui-field-label">Description</span>
                <textarea
                  className="ui-textarea wi-create-body"
                  placeholder="Type your description here..."
                  value={draft.body}
                  disabled={submitting}
                  onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                />
              </label>

              <div className="wi-form-grid">
                <label className="ui-field">
                  <span className="ui-field-label">Labels</span>
                  <input
                    className="ui-input"
                    type="text"
                    placeholder="bug, ui"
                    value={draft.labels}
                    disabled={submitting}
                    onChange={(event) => setDraft({ ...draft, labels: event.target.value })}
                  />
                  <span className="ui-field-hint">Comma-separated</span>
                </label>
                <label className="ui-field">
                  <span className="ui-field-label">Assignees</span>
                  <input
                    className="ui-input"
                    type="text"
                    placeholder="octocat, monalisa"
                    value={draft.assignees}
                    disabled={submitting}
                    onChange={(event) => setDraft({ ...draft, assignees: event.target.value })}
                  />
                  <span className="ui-field-hint">GitHub logins, comma-separated</span>
                </label>
              </div>
            </div>

            <div className="ui-dialog-footer wi-create-footer">
              <button type="button" className="ui-btn" onClick={requestClose} disabled={submitting}>
                Cancel
              </button>
              <button type="button" className="ui-btn" onClick={() => void submit(true)} disabled={submitting}>
                Create more
              </button>
              <button type="submit" className="ui-btn ui-btn--primary" disabled={submitting}>
                {submitting ? 'Creating…' : 'Create'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
