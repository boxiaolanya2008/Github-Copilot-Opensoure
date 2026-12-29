import { useState, type FormEvent } from 'react';
import type { PluginMarketplace } from '@shared/domain/extensions';
import { Modal } from './Modal';

interface AddMarketplaceDialogProps {
  onAdd: (source: string) => Promise<boolean>;
  onClose: () => void;
}

export function AddMarketplaceDialog({ onAdd, onClose }: AddMarketplaceDialogProps) {
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!source.trim()) {
      setError('Couldn’t add marketplace. Marketplace source is required.');
      return;
    }
    setBusy(true);
    setError(null);
    const ok = await onAdd(source.trim());
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      title="Add marketplace"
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
            form="add-marketplace-form"
            disabled={busy || !source.trim()}
            className="inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover disabled:opacity-60"
          >
            {busy ? 'Adding marketplace…' : 'Add'}
          </button>
        </>
      }
    >
      <p className="text-body-ui text-default">Add a marketplace to browse and install plugins.</p>
      <form id="add-marketplace-form" className="mt-2 flex flex-col gap-2" onSubmit={submit} noValidate aria-busy={busy}>
        <input
          value={source}
          onChange={(event) => {
            setSource(event.target.value);
            if (error) setError(null);
          }}
          placeholder="owner/repo, Git URL, or local path"
          aria-label="Marketplace source"
          aria-required="true"
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          readOnly={busy}
          className="h-8 min-w-0 flex-1 rounded-medium border border-default bg-default px-2.5 text-body-ui text-default"
        />
        <p className="text-caption text-muted">Only add marketplaces you trust.</p>
        {error ? (
          <p role="alert" className="text-body-ui text-danger" data-selectable="true">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

interface ManageMarketplacesDialogProps {
  marketplaces: PluginMarketplace[];
  onRemove: (name: string) => void;
  onAdd: () => void;
  onClose: () => void;
}

export function ManageMarketplacesDialog({ marketplaces, onRemove, onAdd, onClose }: ManageMarketplacesDialogProps) {
  return (
    <Modal
      title="Manage marketplaces"
      onClose={onClose}
      widthClassName="w-[min(560px,calc(100vw-2rem))]"
      footer={
        <>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
          >
            Add marketplace
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover"
          >
            Done
          </button>
        </>
      }
    >
      {marketplaces.length === 0 ? (
        <p className="text-body-ui text-muted">No marketplaces added.</p>
      ) : (
        <ul role="list" className="divide-y divide-muted rounded-medium border border-muted">
          {marketplaces.map((marketplace) => (
            <li key={marketplace.name} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-ui font-semibold text-default">{marketplace.name}</p>
                <p className="truncate text-body-small text-muted" data-selectable="true">
                  {marketplace.source}
                </p>
                {marketplace.managed ? <p className="mt-0.5 text-caption text-muted">Managed by your organization.</p> : null}
              </div>
              {marketplace.available === false ? <span className="text-caption text-attention">Awaiting consent</span> : null}
              {marketplace.managed || marketplace.team || marketplace.isDefault ? (
                <span className="text-caption text-muted">Managed</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onRemove(marketplace.name)}
                  className="inline-flex h-7 items-center rounded-medium border border-default px-2.5 text-body-small font-medium text-danger"
                >
                  Remove marketplace
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

interface InstallPluginDialogProps {
  onInstall: (spec: string) => Promise<boolean>;
  onClose: () => void;
}

export function InstallPluginDialog({ onInstall, onClose }: InstallPluginDialogProps) {
  const [spec, setSpec] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!spec.trim()) {
      setError('Use format plugin@marketplace.');
      return;
    }
    setBusy(true);
    setError(null);
    const ok = await onInstall(spec.trim());
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      title="Install plugin"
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
            form="install-plugin-form"
            disabled={busy || !spec.trim()}
            className="inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover disabled:opacity-60"
          >
            {busy ? 'Installing…' : 'Install'}
          </button>
        </>
      }
    >
      <p className="text-body-ui text-default">
        Use format plugin@marketplace. Plugins can add skills, agents, MCP servers, and hooks. Only install plugins from sources you trust.
      </p>
      <form id="install-plugin-form" className="mt-3 flex flex-col gap-2" onSubmit={submit} noValidate>
        <input
          value={spec}
          onChange={(event) => {
            setSpec(event.target.value);
            if (error) setError(null);
          }}
          placeholder="plugin@marketplace"
          aria-label="Plugin"
          aria-required="true"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="h-8 w-full rounded-medium border border-default bg-default px-2.5 text-body-ui text-default"
        />
        {error ? (
          <p role="alert" className="text-body-ui text-danger" data-selectable="true">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
