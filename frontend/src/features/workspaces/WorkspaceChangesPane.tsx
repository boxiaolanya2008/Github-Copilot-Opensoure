import { useEffect, useState } from 'react';
import {
  WORKSPACE_EMPTY_CHANGES_TEXT,
  WORKSPACE_NO_CHANGES_TEXT,
  type WorkspaceChangesSnapshot,
  type WorkspaceSummary,
} from '@shared/domain/workspaces';
import {
  commitWorkspace,
  discardWorkspaceFile,
  loadFileDiff,
  workspaceErrorMessage,
  workspaceStore,
} from '@/stores/workspaceStore';
import { WorkspaceDiffViewMenu } from './WorkspaceDiffViewMenu';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface WorkspaceChangesPaneProps {
  workspace: WorkspaceSummary;
  changes: WorkspaceChangesSnapshot | undefined;
  isGit?: boolean;
  isLoading?: boolean;
  onChangeBase?: (baseBranch: string) => void;
  onRefresh?: () => void;
}

function diffLineClass(line: string): string {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ')) return 'text-muted';
  if (line.startsWith('@@')) return 'text-accent';
  if (line.startsWith('+')) return 'text-success';
  if (line.startsWith('-')) return 'text-danger';
  return 'text-default';
}

export function WorkspaceChangesPane({ workspace, changes, isGit = true, isLoading, onChangeBase, onRefresh }: WorkspaceChangesPaneProps) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [isEditingBase, setIsEditingBase] = useState(false);
  const [baseDraft, setBaseDraft] = useState(changes?.baseBranch ?? workspace.baseBranch ?? 'main');
  const [diff, setDiff] = useState<string | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [isCommitting, setIsCommitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const files = changes?.files ?? [];
  const selectedFile = files.find((file) => file.path === selectedPath) ?? null;
  const baseBranch = changes?.baseBranch ?? workspace.baseBranch ?? 'main';

  useEffect(() => {
    setSelectedPath((current) => (current && files.some((file) => file.path === current) ? current : null));
  }, [files]);

  useEffect(() => {
    if (!selectedFile) {
      setDiff(null);
      setDiffError(null);
      setDiffLoading(false);
      return;
    }
    let cancelled = false;
    setDiffLoading(true);
    setDiffError(null);
    loadFileDiff(workspace.id, selectedFile.path, selectedFile.status)
      .then((result) => {
        if (cancelled) return;
        setDiff(result);
        setDiffLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setDiffError(workspaceErrorMessage(error));
        setDiff(null);
        setDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.id, selectedFile, changes?.updatedAt]);

  const submitBase = () => {
    const next = baseDraft.trim();
    if (!next) return;
    onChangeBase?.(next);
    setIsEditingBase(false);
  };

  const commit = async () => {
    const message = commitMessage.trim();
    if (!message) {
      setActionError('Enter a commit message.');
      return;
    }
    setIsCommitting(true);
    setActionError(null);
    setActionNotice(null);
    const result = await commitWorkspace(workspace.id, message);
    setIsCommitting(false);
    if (!result) {
      setActionError(workspaceStore.getState().error ?? 'Commit failed.');
      return;
    }
    setCommitMessage('');
    setActionNotice(`Committed ${result.hash.slice(0, 7)} ${result.message}`);
    onRefresh?.();
  };

  const discard = async () => {
    if (!selectedFile) return;
    setActionError(null);
    setActionNotice(null);
    const ok = await discardWorkspaceFile(workspace.id, selectedFile.path);
    if (!ok) setActionError(workspaceStore.getState().error ?? 'Discard failed.');
    else onRefresh?.();
  };

  if (!isGit) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center" data-testid="embedded-workspace-changes-surface">
        <WorkspaceIcon name="changes" size={24} className="text-muted" />
        <div className="text-body-ui text-default">Not a Git repository</div>
        <div className="max-w-sm text-body-small text-muted">
          Initialize Git in this folder to track changes, branches, and commits.
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" data-testid="embedded-workspace-changes-surface">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-muted px-3">
        <span className="shrink-0 text-body-small font-medium text-default">Changes</span>
        <button
          type="button"
          className="inline-flex h-6 min-w-0 items-center gap-1 rounded-small px-1.5 font-mono text-body-small text-muted hover:bg-control-transparent-hover"
          title="Change base branch"
          onClick={() => {
            setBaseDraft(baseBranch);
            setIsEditingBase((value) => !value);
          }}
        >
          <WorkspaceIcon name="pr" size={12} />
          <span className="truncate">{baseBranch}</span>
        </button>
        <div className="min-w-0 flex-1" />
        {changes ? (
          <span className="shrink-0 text-body-small tabular-nums text-muted">
            <span className="text-success">+{changes.insertions}</span> <span className="text-danger">−{changes.deletions}</span>
          </span>
        ) : null}
        {onRefresh ? (
          <button
            type="button"
            aria-label="Refresh changes"
            title="Refresh changes"
            onClick={onRefresh}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover"
          >
            <WorkspaceIcon name="restore" size={14} />
          </button>
        ) : null}
        <button
          type="button"
          className="inline-flex h-6 shrink-0 items-center rounded-small px-2 text-body-small text-default hover:bg-control-transparent-hover"
          onClick={() => {
            setBaseDraft(baseBranch);
            setIsEditingBase((value) => !value);
          }}
        >
          Change base
        </button>
      </div>

      {isEditingBase ? (
        <div className="shrink-0 border-b border-muted px-3 py-2">
          <div className="text-body-small text-muted">
            Choose the branch this workspace's changes are compared against.
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="text"
              aria-label="Base branch"
              placeholder="Base branch"
              value={baseDraft}
              onChange={(event) => setBaseDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitBase();
                if (event.key === 'Escape') setIsEditingBase(false);
              }}
              className="h-7 w-56 rounded-small border border-muted bg-control-transparent-rest px-2 font-mono text-body-small text-default outline-none"
            />
            <button
              type="button"
              onClick={submitBase}
              className="inline-flex h-7 shrink-0 items-center rounded-small border border-muted px-2 text-body-small text-default hover:bg-control-transparent-hover"
            >
              Change base
            </button>
            <button
              type="button"
              onClick={() => setIsEditingBase(false)}
              className="inline-flex h-7 shrink-0 items-center px-2 text-body-small text-muted hover:text-default"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[300px] shrink-0 flex-col border-r border-muted">
          <div className="flex h-9 shrink-0 items-center justify-between px-2">
            <span className="text-body-small font-medium text-default">Changed files</span>
            <span className="text-caption tabular-nums text-muted">{files.length}</span>
          </div>
          {files.length > 0 ? (
            <div className="shrink-0 border-b border-muted px-2 pb-2">
              <form
                className="flex items-center gap-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  void commit();
                }}
              >
                <input
                  type="text"
                  aria-label="Commit message"
                  placeholder="Commit message"
                  value={commitMessage}
                  disabled={isCommitting}
                  onChange={(event) => setCommitMessage(event.target.value)}
                  className="h-7 min-w-0 flex-1 rounded-small border border-muted bg-control-transparent-rest px-2 text-body-small text-default outline-none placeholder:text-control-placeholder"
                />
                <button
                  type="submit"
                  disabled={isCommitting}
                  className="inline-flex h-7 shrink-0 items-center rounded-small border border-muted px-2 text-body-small text-default hover:bg-control-transparent-hover disabled:opacity-60"
                >
                  {isCommitting ? 'Committing…' : 'Commit'}
                </button>
              </form>
            </div>
          ) : null}
          <div className="min-h-0 flex-1">
            <WorkspaceDiffViewMenu files={files} selectedPath={selectedPath} onSelect={setSelectedPath} />
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {actionError ? (
            <div className="shrink-0 border-b border-muted px-3 py-1.5 text-body-small text-danger" role="alert">
              {actionError}
            </div>
          ) : null}
          {actionNotice ? (
            <div className="shrink-0 border-b border-muted px-3 py-1.5 text-body-small text-success" role="status">
              {actionNotice}
            </div>
          ) : null}
          {isLoading ? (
            <div className="flex h-full items-center justify-center text-body-ui text-muted">Loading changes…</div>
          ) : files.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
              <WorkspaceIcon name="changes" size={24} className="text-muted" />
              <div className="text-body-ui text-default">{WORKSPACE_NO_CHANGES_TEXT}</div>
              <div className="max-w-sm text-body-small text-muted">{WORKSPACE_EMPTY_CHANGES_TEXT}</div>
            </div>
          ) : selectedFile ? (
            <>
              <div className="flex h-10 shrink-0 items-center gap-2 border-b border-muted px-3">
                <span className="min-w-0 flex-1 truncate font-mono text-body-small text-default">
                  {selectedFile.oldPath ? `${selectedFile.oldPath} -> ${selectedFile.path}` : selectedFile.path}
                </span>
                <span className="shrink-0 text-caption tabular-nums text-success">+{selectedFile.insertions}</span>
                <span className="shrink-0 text-caption tabular-nums text-danger">−{selectedFile.deletions}</span>
                <button
                  type="button"
                  onClick={() => void discard()}
                  title="Discard changes to this file"
                  className="inline-flex h-6 shrink-0 items-center rounded-small px-1.5 text-body-small text-muted hover:bg-danger-muted hover:text-danger"
                >
                  Discard
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-3 font-mono text-body-small" data-selectable="true">
                {diffLoading ? (
                  <div className="text-muted">Loading diff…</div>
                ) : diffError ? (
                  <div className="text-danger">{diffError}</div>
                ) : diff ? (
                  <pre className="m-0 whitespace-pre font-mono">
                    {diff.split('\n').map((line, index) => (
                      <div key={index} className={diffLineClass(line)}>
                        {line.length > 0 ? line : ' '}
                      </div>
                    ))}
                  </pre>
                ) : (
                  <div className="text-muted">
                    {selectedFile.status === 'deleted'
                      ? 'File deleted'
                      : selectedFile.status === 'added' || selectedFile.status === 'untracked'
                        ? 'New file (no diff preview available)'
                        : 'No diff available for this file.'}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
              <div className="text-body-ui text-default">Open a file</div>
              <div className="text-body-small text-muted">Choose a file from the list to view its diff.</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default WorkspaceChangesPane;
