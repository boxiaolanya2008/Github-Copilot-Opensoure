import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { RepositorySummary } from '@shared/domain/repositories';
import { createRepository } from '@/stores/repositoryStore';
import { InlineBanner, Button } from '../ui';
import { RepoVisibilityField } from './RepoVisibilityField';

const NAME_PATTERN = /^[a-zA-Z0-9._-]+$/;

export interface CreateRepoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (repository: RepositorySummary) => void;
  accountId?: string;
  owner?: string;
}

export function CreateRepoDialog({ open, onOpenChange, onCreated, accountId, owner }: CreateRepoDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [autoInit, setAutoInit] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const ownerId = useId();
  const nameId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    setError(null);
    const timer = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  const nameError = name && !NAME_PATTERN.test(name)
    ? 'Name can only contain alphanumeric characters, hyphens, underscores, and periods.'
    : null;
  const canSubmit = name.trim().length > 0 && !nameError && !submitting;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await createRepository({
        name: name.trim(),
        description: description.trim() || undefined,
        isPrivate,
        autoInit,
        owner,
        githubAccountId: accountId,
      });
      setName('');
      setDescription('');
      onCreated?.(created);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the repository. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-repository-dialog-title"
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-large border border-default bg-default shadow-xl"
      >
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-muted px-4">
          <h2 id="create-repository-dialog-title" className="text-body-medium font-semibold text-default">
            Create new repository
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onOpenChange(false)}
            className="flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
            </svg>
          </button>
        </header>
        <form onSubmit={(event) => void handleSubmit(event)} className="flex min-h-0 flex-col gap-5 overflow-y-auto p-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ownerId} className="text-body-small font-medium text-default">
              Owner
            </label>
            <div
              id={ownerId}
              className="flex h-8 items-center rounded-medium border border-default bg-default px-2 text-body-small text-default"
            >
              {owner || 'Personal account'}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={nameId} className="text-body-small font-medium text-default">
              Repository name
            </label>
            <input
              id={nameId}
              ref={nameRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="my-project"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              aria-required="true"
              aria-invalid={Boolean(nameError)}
              className="h-8 w-full rounded-medium border border-default bg-default px-2 text-body-small text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
            {nameError ? (
              <span role="alert" className="text-body-small text-danger">
                {nameError}
              </span>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={descriptionId} className="text-body-small font-medium text-default">
              Description <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id={descriptionId}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="A short description of your repository"
              className="h-8 w-full rounded-medium border border-default bg-default px-2 text-body-small text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </div>
          <RepoVisibilityField isPrivate={isPrivate} onChange={setIsPrivate} />
          <div className="flex items-center justify-between gap-4">
            <div className="cursor-default select-none" onClick={() => setAutoInit((value) => !value)}>
              <span className="block text-body-small font-medium text-default">Add a README</span>
              <span className="block text-caption text-muted">Start the repository with an initial README file</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoInit}
              aria-label="Add a README"
              onClick={() => setAutoInit((value) => !value)}
              className={`relative inline-flex h-5 w-8 shrink-0 items-center rounded-full border transition-colors ${
                autoInit ? 'border-accent-emphasis bg-accent-emphasis' : 'border-default bg-neutral-muted'
              }`}
            >
              <span
                className={`inline-block size-3.5 rounded-full bg-default transition-transform ${autoInit ? 'translate-x-3.5' : 'translate-x-0.5'}`}
              />
            </button>
          </div>
          {error ? <InlineBanner tone="error">{error}</InlineBanner> : null}
          <Button type="submit" variant="primary" block disabled={!canSubmit}>
            {submitting ? 'Creating…' : 'Create repository'}
          </Button>
        </form>
      </div>
    </div>
  );
}
