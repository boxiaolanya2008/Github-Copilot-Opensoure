import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import type { WorkspacePickDirectoryResult, WorkspaceSummary } from '@shared/domain/workspaces';
import {
  openGithubWorkspace,
  openLocalWorkspace,
  pickDirectory,
  workspaceErrorMessage,
  workspaceStore,
} from '@/stores/workspaceStore';
import { WorkspaceIcon } from './WorkspaceIcon';

function DialogButton({
  children,
  onClick,
  disabled,
  variant = 'default',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'default' | 'primary';
  type?: 'button' | 'submit';
}) {
  const base =
    'inline-flex h-8 items-center justify-center gap-1.5 rounded-medium px-3 text-body-ui disabled:opacity-60';
  const style =
    variant === 'primary'
      ? `${base} bg-[var(--button-color-primary-rest)] text-[var(--button-color-primary-fg)] hover:bg-[var(--button-color-primary-hover)]`
      : `${base} border border-muted text-default hover:bg-control-transparent-hover`;
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={style}>
      {children}
    </button>
  );
}

export interface WorkspaceDialogProps {
  open: boolean;
  onClose: () => void;
  onOpened: (workspace: WorkspaceSummary) => void;
}

function lastStoreError(): string {
  return workspaceStore.getState().error ?? 'Could not open the workspace.';
}

export function OpenFolderDialog({ open, onClose, onOpened }: WorkspaceDialogProps) {
  const [listing, setListing] = useState<WorkspacePickDirectoryResult | null>(null);
  const [pathInput, setPathInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const navigate = useCallback(async (target?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const next = await pickDirectory(target);
      setListing(next);
      setPathInput(next.path);
    } catch (err) {
      setError(workspaceErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setListing(null);
    setPathInput('');
    setIsBusy(false);
    void navigate();
  }, [open, navigate]);

  const openFolder = async () => {
    const target = pathInput.trim() || listing?.path || '';
    if (!target) {
      setError('Enter a folder path.');
      return;
    }
    setIsBusy(true);
    setError(null);
    const workspace = await openLocalWorkspace(target);
    setIsBusy(false);
    if (!workspace) {
      setError(lastStoreError());
      return;
    }
    onOpened(workspace);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Open folder"
      subtitle="Choose a local directory to use as a workspace."
      width="large"
      footer={
        <>
          <DialogButton onClick={onClose} disabled={isBusy}>
            Cancel
          </DialogButton>
          <DialogButton variant="primary" onClick={() => void openFolder()} disabled={isBusy || isLoading}>
            {isBusy ? 'Opening…' : 'Open this folder'}
          </DialogButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void navigate(pathInput.trim() || undefined);
          }}
        >
          <input
            type="text"
            aria-label="Folder path"
            placeholder="Enter a folder path"
            value={pathInput}
            autoFocus
            spellCheck={false}
            onChange={(event) => setPathInput(event.target.value)}
            className="h-8 min-w-0 flex-1 rounded-medium border border-muted bg-control-transparent-rest px-2 font-mono text-body-small text-default outline-none placeholder:text-control-placeholder"
          />
          <DialogButton type="submit" disabled={isLoading}>Go</DialogButton>
        </form>

        {listing && listing.roots.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {listing.roots.map((root) => (
              <button
                key={root.path}
                type="button"
                onClick={() => void navigate(root.path)}
                className="inline-flex h-6 items-center rounded-small border border-muted px-2 font-mono text-caption text-muted hover:bg-control-transparent-hover hover:text-default"
              >
                {root.name}
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex items-center gap-1 text-body-small text-muted">
          <WorkspaceIcon name="workspace" size={14} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate font-mono" title={listing?.path ?? ''}>
            {isLoading ? 'Loading…' : listing?.path ?? ''}
          </span>
          {listing?.parent ? (
            <button
              type="button"
              aria-label="Parent folder"
              title="Parent folder"
              onClick={() => void navigate(listing.parent ?? undefined)}
              disabled={isLoading}
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded-small px-1.5 hover:bg-control-transparent-hover hover:text-default"
            >
              <WorkspaceIcon name="chevron-right" size={12} className="rotate-180" />
              Up
            </button>
          ) : null}
        </div>

        <div className="h-56 overflow-y-auto rounded-medium border border-muted" role="listbox" aria-label="Subfolders">
          {isLoading ? (
            <div className="flex h-full items-center justify-center text-body-small text-muted">Loading folders…</div>
          ) : !listing || listing.directories.length === 0 ? (
            <div className="flex h-full items-center justify-center text-body-small text-muted">No subfolders</div>
          ) : (
            listing.directories.map((directory) => (
              <button
                key={directory.path}
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => void navigate(directory.path)}
                className="flex h-8 w-full min-w-0 items-center gap-2 border-b border-muted px-2 text-left text-body-ui text-default last:border-b-0 hover:bg-control-transparent-hover"
              >
                <WorkspaceIcon name="files" size={14} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate">{directory.name}</span>
                <WorkspaceIcon name="chevron-right" size={12} className="shrink-0 text-muted" />
              </button>
            ))
          )}
        </div>

        {error ? <div className="text-body-small text-danger" role="alert">{error}</div> : null}
      </div>
    </Dialog>
  );
}

export function OpenGithubRepoDialog({ open, onClose, onOpened }: WorkspaceDialogProps) {
  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRepoInput('');
    setBranchInput('');
    setError(null);
    setIsBusy(false);
  }, [open]);

  const submit = async () => {
    const repo = repoInput.trim();
    if (!repo) {
      setError('Enter a repository as owner/name.');
      return;
    }
    setIsBusy(true);
    setError(null);
    const workspace = await openGithubWorkspace(repo, branchInput.trim() || undefined);
    setIsBusy(false);
    if (!workspace) {
      setError(lastStoreError());
      return;
    }
    onOpened(workspace);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Open GitHub repository"
      subtitle="Clones the repository into ~/.copilot-rebuild/workspaces and opens it as a workspace."
      width="large"
      footer={
        <>
          <DialogButton onClick={onClose} disabled={isBusy}>
            Cancel
          </DialogButton>
          <DialogButton variant="primary" onClick={() => void submit()} disabled={isBusy}>
            {isBusy ? 'Cloning…' : 'Clone and open'}
          </DialogButton>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="flex flex-col gap-1 text-body-small text-muted">
          Repository
          <input
            type="text"
            aria-label="Repository"
            placeholder="owner/name"
            value={repoInput}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            disabled={isBusy}
            onChange={(event) => setRepoInput(event.target.value)}
            className="h-8 rounded-medium border border-muted bg-control-transparent-rest px-2 font-mono text-body-ui text-default outline-none placeholder:text-control-placeholder"
          />
        </label>
        <label className="flex flex-col gap-1 text-body-small text-muted">
          Branch (optional)
          <input
            type="text"
            aria-label="Branch"
            placeholder="Default branch"
            value={branchInput}
            spellCheck={false}
            autoComplete="off"
            disabled={isBusy}
            onChange={(event) => setBranchInput(event.target.value)}
            className="h-8 rounded-medium border border-muted bg-control-transparent-rest px-2 font-mono text-body-ui text-default outline-none placeholder:text-control-placeholder"
          />
        </label>
        <div className="text-body-small text-muted">
          {isBusy
            ? 'Cloning the repository. Large repositories can take a while…'
            : 'Uses the active GitHub account token when one is signed in.'}
        </div>
        {error ? <div className="text-body-small text-danger" role="alert">{error}</div> : null}
      </form>
    </Dialog>
  );
}
