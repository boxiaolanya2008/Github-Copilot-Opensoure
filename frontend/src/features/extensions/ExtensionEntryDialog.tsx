import { useState, type FormEvent } from 'react';
import type { ExtensionEntryKind, ExtensionItem } from '@shared/domain/extensions';
import type { EntryPrefill } from '@/stores/extensionStore';
import { Modal } from './Modal';

interface ExtensionEntryDialogProps {
  item: ExtensionItem | null;
  prefill?: EntryPrefill;
  onSubmit: (params: {
    id?: string;
    name: string;
    kind: ExtensionEntryKind;
    location: string;
    description?: string;
    version?: string;
  }) => Promise<string | null>;
  onClose: () => void;
}

const KIND_OPTIONS: Array<{ id: ExtensionEntryKind; label: string; hint: string }> = [
  { id: 'local', label: 'Local', hint: 'A folder on this computer that contains the extension.' },
  { id: 'remote', label: 'Remote', hint: 'A GitHub or other HTTP(S) repository URL.' },
];

function validateRemote(location: string): boolean {
  try {
    const parsed = new URL(location);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function ExtensionEntryDialog({ item, prefill, onSubmit, onClose }: ExtensionEntryDialogProps) {
  const existing = item?.extension;
  const [name, setName] = useState(item?.name ?? prefill?.name ?? '');
  const [kind, setKind] = useState<ExtensionEntryKind>(existing?.kind ?? prefill?.kind ?? 'local');
  const [location, setLocation] = useState(existing?.location ?? prefill?.location ?? '');
  const [description, setDescription] = useState(item?.description ?? prefill?.description ?? '');
  const [version, setVersion] = useState(item?.version ?? prefill?.version ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    const trimmedLocation = location.trim();
    if (!trimmedName) {
      setFormError('Name is required.');
      return;
    }
    if (trimmedName.length > 100) {
      setFormError('Use a name with at most 100 characters.');
      return;
    }
    if (!trimmedLocation) {
      setFormError('Enter the extension path or URL.');
      return;
    }
    if (kind === 'remote' && !validateRemote(trimmedLocation)) {
      setFormError('Enter a valid HTTP or HTTPS URL for a remote extension.');
      return;
    }
    setSubmitting(true);
    const error = await onSubmit({
      id: item?.id,
      name: trimmedName,
      kind,
      location: trimmedLocation,
      description: description.trim() || undefined,
      version: version.trim() || undefined,
    });
    setSubmitting(false);
    if (error) setFormError(error);
  };

  return (
    <Modal
      title={item ? 'Edit extension' : 'Add extension'}
      onClose={onClose}
      widthClassName="w-[min(560px,calc(100vw-2rem))]"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="extension-entry-form"
            disabled={submitting}
            className="inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover disabled:opacity-60"
          >
            {submitting ? 'Saving…' : item ? 'Save' : 'Add extension'}
          </button>
        </>
      }
    >
      <form id="extension-entry-form" className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="extension-entry-name" className="text-body-ui font-semibold text-default">
            Name
          </label>
          <input
            id="extension-entry-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-required="true"
            placeholder="My extension"
            className="h-8 w-full rounded-medium border border-default bg-default px-2.5 text-body-ui text-default"
          />
        </div>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-body-ui font-semibold text-default">Source</legend>
          <div role="radiogroup" aria-label="Source" className="inline-flex gap-1">
            {KIND_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={kind === option.id}
                onClick={() => setKind(option.id)}
                className={`inline-flex h-8 items-center rounded-medium border px-3 text-body-ui font-medium ${
                  kind === option.id
                    ? 'border-accent-emphasis bg-accent-muted text-default'
                    : 'border-default bg-button-default-rest text-default hover:bg-button-default-hover'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="text-caption text-muted">{KIND_OPTIONS.find((option) => option.id === kind)?.hint}</p>
        </fieldset>

        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="extension-entry-location" className="text-body-ui font-semibold text-default">
            {kind === 'local' ? 'Folder path' : 'Repository URL'}
          </label>
          <input
            id="extension-entry-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-required="true"
            placeholder={kind === 'local' ? 'C:\\path\\to\\extension' : 'https://github.com/owner/repo'}
            className="h-8 w-full rounded-medium border border-default bg-default px-2.5 font-mono text-body-ui text-default"
          />
        </div>

        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="extension-entry-description" className="text-body-ui font-semibold text-default">
            Description
          </label>
          <textarea
            id="extension-entry-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
            placeholder="What this extension provides"
            className="w-full rounded-medium border border-default bg-default px-2.5 py-1.5 text-body-ui text-default"
          />
        </div>

        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="extension-entry-version" className="text-body-ui font-semibold text-default">
            Version
          </label>
          <input
            id="extension-entry-version"
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            autoComplete="off"
            placeholder="Optional"
            className="h-8 w-40 rounded-medium border border-default bg-default px-2.5 text-body-ui text-default"
          />
        </div>

        {formError ? (
          <p role="alert" className="text-body-ui text-danger" data-selectable="true">
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
