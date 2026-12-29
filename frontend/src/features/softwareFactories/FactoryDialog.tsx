import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Spinner } from '@/components/ui';

export interface FactoryFormValues {
  name: string;
  owner: string;
  repository: string;
  description: string;
}

interface FactoryDialogProps {
  open: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: FactoryFormValues) => void | Promise<void>;
}

const EMPTY_VALUES: FactoryFormValues = { name: '', owner: '', repository: '', description: '' };

export function FactoryDialog({ open, saving, error, onClose, onSubmit }: FactoryDialogProps) {
  const titleId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<FactoryFormValues>(EMPTY_VALUES);
  const [validation, setValidation] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setValues(EMPTY_VALUES);
      setValidation(null);
      return;
    }
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const update = (patch: Partial<FactoryFormValues>) => setValues((current) => ({ ...current, ...patch }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const name = values.name.trim();
    const owner = values.owner.trim();
    const repository = values.repository.trim();
    if (!name) {
      setValidation('Enter a name for this factory.');
      return;
    }
    if (!owner || !repository) {
      setValidation('Enter the repository owner and name.');
      return;
    }
    setValidation(null);
    void onSubmit({ name, owner, repository, description: values.description.trim() });
  };

  const message = validation ?? error;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[85vh] w-full max-w-lg min-w-0 flex-col overflow-hidden rounded-large border border-default bg-default shadow-floating-large"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-muted px-4 py-3">
          <h2 id={titleId} className="text-title-medium font-semibold text-default">New software factory</h2>
          <button
            type="button"
            className="rounded-medium px-2 py-1 text-body-ui text-muted hover:bg-muted disabled:opacity-50"
            onClick={onClose}
            disabled={saving}
          >
            Close
          </button>
        </div>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit} noValidate>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="text-body-ui font-medium text-default">Name</span>
              <input
                ref={nameInputRef}
                className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                placeholder="e.g., Dependency upgrades"
                value={values.name}
                onChange={(event) => update({ name: event.target.value })}
                disabled={saving}
              />
            </label>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-body-ui font-medium text-default">Repository owner</span>
                <input
                  className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                  placeholder="octocat"
                  value={values.owner}
                  onChange={(event) => update({ owner: event.target.value })}
                  disabled={saving}
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-body-ui font-medium text-default">Repository name</span>
                <input
                  className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                  placeholder="hello-world"
                  value={values.repository}
                  onChange={(event) => update({ repository: event.target.value })}
                  disabled={saving}
                />
              </label>
            </div>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="text-body-ui font-medium text-default">Description</span>
              <textarea
                className="min-h-24 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                placeholder="What should this factory improve?"
                value={values.description}
                onChange={(event) => update({ description: event.target.value })}
                disabled={saving}
              />
            </label>
            {message ? (
              <p role="alert" className="text-body-small text-danger">{message}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-muted px-4 py-3">
            <button
              type="button"
              className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted disabled:opacity-50"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-medium border border-transparent bg-emphasis px-3 py-1.5 text-body-ui font-medium text-on-emphasis disabled:opacity-50"
              disabled={saving}
            >
              {saving ? <Spinner size="small" srText={null} /> : null}
              {saving ? 'Creating…' : 'Create factory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
