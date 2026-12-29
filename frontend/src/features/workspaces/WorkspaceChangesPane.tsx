import { useState } from 'react';
import {
  WORKSPACE_EMPTY_CHANGES_TEXT,
  WORKSPACE_NO_CHANGES_TEXT,
  type WorkspaceChangesSnapshot,
  type WorkspaceSummary,
} from '@shared/domain/workspaces';
import { WorkspaceDiffViewMenu } from './WorkspaceDiffViewMenu';
import { WorkspaceIcon } from './WorkspaceIcon';

export type ChangesScope = 'all' | 'branch' | 'uncommitted';

export interface WorkspaceChangesPaneProps {
  workspace: WorkspaceSummary;
  changes: WorkspaceChangesSnapshot | undefined;
  isLoading?: boolean;
  onChangeBase?: (baseBranch: string) => void;
  onRefresh?: () => void;
}

const SCOPE_LABELS: Array<{ value: ChangesScope; label: string }> = [
  { value: 'all', label: 'All changes' },
  { value: 'branch', label: 'Branch changes' },
  { value: 'uncommitted', label: 'Uncommitted changes' },
];

export function WorkspaceChangesPane({ workspace, changes, isLoading, onChangeBase, onRefresh }: WorkspaceChangesPaneProps) {
  const [scope, setScope] = useState<ChangesScope>('all');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [isEditingBase, setIsEditingBase] = useState(false);
  const [baseDraft, setBaseDraft] = useState(changes?.baseBranch ?? workspace.baseBranch ?? 'main');

  const files = changes?.files ?? [];
  const selectedFile = files.find((file) => file.path === selectedPath) ?? null;
  const baseBranch = changes?.baseBranch ?? workspace.baseBranch ?? 'main';

  const submitBase = () => {
    const next = baseDraft.trim();
    if (!next) return;
    onChangeBase?.(next);
    setIsEditingBase(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" data-testid="embedded-workspace-changes-surface">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-muted px-3">
        <div className="flex shrink-0 items-center gap-0.5 rounded-medium bg-neutral-muted p-0.5" role="tablist" aria-label="Changes scope">
          {SCOPE_LABELS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={scope === item.value}
              onClick={() => setScope(item.value)}
              className={`h-6 rounded-small px-2 text-body-small ${
                scope === item.value ? 'bg-control-transparent-rest text-default shadow-sm' : 'text-muted hover:text-default'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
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
          <span className="truncate">{workspace.pullRequest ? `origin/${baseBranch}` : baseBranch}</span>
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
            Choose the branch this session's changes are compared against. The checked-out branch, its files, and any pull request stay the same.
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
            <span className="text-body-small font-medium text-default">
              {scope === 'uncommitted' ? 'Changes: Uncommitted' : scope === 'branch' ? 'Changes: Last commit' : 'All files'}
            </span>
            <span className="text-caption tabular-nums text-muted">{files.length}</span>
          </div>
          <div className="min-h-0 flex-1">
            <WorkspaceDiffViewMenu files={files} selectedPath={selectedPath} onSelect={setSelectedPath} />
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {isLoading ? (
            <div className="flex h-full items-center justify-center text-body-ui text-muted">Loading changes...</div>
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
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-4 font-mono text-body-small text-muted" data-selectable="true">
                {selectedFile.status === 'deleted' ? 'File deleted' : selectedFile.status === 'added' ? 'New file' : 'Modified file'}
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
              <div className="text-body-ui text-default">Open a file</div>
              <div className="text-body-small text-muted">Choose a file from the tree.</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default WorkspaceChangesPane;
