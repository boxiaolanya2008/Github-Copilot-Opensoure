import { useState, type FormEvent } from 'react';
import type { RepositoryDetail } from '@shared/domain/repositories';
import { addRepository, createRepository } from '@/stores/repositoryStore';

interface VisibilityFieldProps {
  isPrivate: boolean;
  onChange: (isPrivate: boolean) => void;
}

function VisibilityField({ isPrivate, onChange }: VisibilityFieldProps) {
  return (
    <div className="ui-field">
      <span className="ui-field-label">Visibility</span>
      <div className="repo-visibility-options" role="radiogroup" aria-label="Visibility">
        <button
          type="button"
          role="radio"
          aria-checked={!isPrivate}
          className={`repo-visibility-option${!isPrivate ? ' is-selected' : ''}`}
          onClick={() => onChange(false)}
        >
          <strong>Public</strong>
          <span className="subtle">Anyone can see this repository</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={isPrivate}
          className={`repo-visibility-option${isPrivate ? ' is-selected' : ''}`}
          onClick={() => onChange(true)}
        >
          <strong>Private</strong>
          <span className="subtle">Only you can see this repository</span>
        </button>
      </div>
    </div>
  );
}

export interface CreateRepositoryDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (repository: RepositoryDetail) => void;
}

export function CreateRepositoryDialog({ open, onClose, onCreated }: CreateRepositoryDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const reset = () => {
    setName('');
    setDescription('');
    setIsPrivate(false);
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Repository name is required.');
      return;
    }
    if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) {
      setError('Repository name may only contain letters, numbers, dots, dashes and underscores.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createRepository({ name: trimmed, description: description.trim(), private: isPrivate });
      reset();
      onCreated(created);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ui-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) handleClose();
    }}>
      <form className="ui-dialog" role="dialog" aria-modal="true" aria-label="Create new repository" onSubmit={(event) => void handleSubmit(event)}>
        <header className="ui-dialog-header">
          <span>Create new repository</span>
          <button type="button" className="ui-icon-btn" aria-label="Close" onClick={handleClose}>
            ✕
          </button>
        </header>
        <div className="ui-dialog-body stack">
          {error ? <div className="ui-banner ui-banner--danger">{error}</div> : null}
          <label className="ui-field">
            <span className="ui-field-label">Repository name</span>
            <input
              className="ui-input"
              value={name}
              autoFocus
              placeholder="my-project"
              onChange={(event) => setName(event.target.value)}
            />
            <span className="ui-field-hint">Great repository names are short and memorable.</span>
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Description</span>
            <textarea
              className="ui-textarea repo-dialog-description"
              value={description}
              placeholder="What is this repository for?"
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <VisibilityField isPrivate={isPrivate} onChange={setIsPrivate} />
        </div>
        <footer className="ui-dialog-footer">
          <button type="button" className="ui-btn" onClick={handleClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="ui-btn ui-btn--primary" disabled={submitting || name.trim().length === 0}>
            {submitting ? 'Creating...' : 'Create repository'}
          </button>
        </footer>
      </form>
    </div>
  );
}

export interface AddRepositoryDialogProps {
  open: boolean;
  onClose: () => void;
  onAdded: (repository: RepositoryDetail) => void;
}

export function AddRepositoryDialog({ open, onClose, onAdded }: AddRepositoryDialogProps) {
  const [owner, setOwner] = useState('');
  const [repoName, setRepoName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const reset = () => {
    setOwner('');
    setRepoName('');
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!owner.trim() || !repoName.trim()) {
      setError('Owner and repository name are required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const added = await addRepository({ owner: owner.trim(), name: repoName.trim() });
      reset();
      onAdded(added);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ui-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) handleClose();
    }}>
      <form className="ui-dialog" role="dialog" aria-modal="true" aria-label="Add repository" onSubmit={(event) => void handleSubmit(event)}>
        <header className="ui-dialog-header">
          <span>Add repository</span>
          <button type="button" className="ui-icon-btn" aria-label="Close" onClick={handleClose}>
            ✕
          </button>
        </header>
        <div className="ui-dialog-body stack">
          {error ? <div className="ui-banner ui-banner--danger">{error}</div> : null}
          <label className="ui-field">
            <span className="ui-field-label">Owner</span>
            <input
              className="ui-input"
              value={owner}
              autoFocus
              placeholder="octocat"
              onChange={(event) => setOwner(event.target.value)}
            />
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Repository name</span>
            <input
              className="ui-input"
              value={repoName}
              placeholder="hello-world"
              onChange={(event) => setRepoName(event.target.value)}
            />
            <span className="ui-field-hint">Adds a repository to the workspace browser. Demo seeds include octocat/hello-world, octocat/Spoon-Knife and 1Titan/1t-code.</span>
          </label>
        </div>
        <footer className="ui-dialog-footer">
          <button type="button" className="ui-btn" onClick={handleClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="ui-btn ui-btn--primary" disabled={submitting || !owner.trim() || !repoName.trim()}>
            {submitting ? 'Adding...' : 'Add repository'}
          </button>
        </footer>
      </form>
    </div>
  );
}
