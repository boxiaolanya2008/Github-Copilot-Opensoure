import { FolderIcon } from '../icons';
import { Button } from '../ui';

export interface RepoInitDialogProps {
  open: boolean;
  path?: string;
  onClose: () => void;
  onKeepLocal: (path: string) => void;
  onPublishToGithub: (path: string) => void;
  onOpenWithoutGit: (path: string) => void;
}

export function RepoInitDialog({ open, path, onClose, onKeepLocal, onPublishToGithub, onOpenWithoutGit }: RepoInitDialogProps) {
  if (!open) return null;
  const folderName = path?.split(/[\\/]/).pop() ?? '';
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="repo-init-dialog-title"
        className="flex w-full max-w-lg flex-col overflow-hidden rounded-large border border-default bg-default shadow-xl"
      >
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-muted px-4">
          <h2 id="repo-init-dialog-title" className="text-body-medium font-semibold text-default">
            This folder is not a git repository
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
            </svg>
          </button>
        </header>
        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-col gap-3">
            <p className="mb-3 text-body-small text-muted">
              You can continue without git, or initialize a git repository to enable branching, diffs, and pull requests.
            </p>
            <p className="flex items-center gap-1.5 rounded-medium border border-muted bg-muted px-3 py-2 text-body-small font-medium text-default">
              <FolderIcon size={16} className="shrink-0 text-muted" />
              {folderName}
            </p>
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button onClick={() => path && onOpenWithoutGit(path)}>Continue without git</Button>
            <div className="flex items-stretch">
              <Button variant="primary" onClick={() => path && onKeepLocal(path)}>
                Initialize git
              </Button>
              <Button
                variant="primary"
                aria-label="Initialize git options"
                title="Initialize and publish to GitHub"
                onClick={() => path && onPublishToGithub(path)}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <path d="M6 9.5 1.5 5h9Z" />
                </svg>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
