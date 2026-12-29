import type { WorkspaceSummary } from '@shared/domain/workspaces';
import { WORKSPACE_TYPE_LABELS, workspaceDisplayName } from '@shared/domain/workspaces';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface WorkspaceHoverPreviewCardProps {
  workspace: WorkspaceSummary;
  onResume?: (workspaceId: string) => void;
}

function agentStateLabel(workspace: WorkspaceSummary): string {
  if (workspace.worktreeMissing) return 'Missing worktree';
  if (workspace.needsInput) return 'Needs input';
  if (workspace.unread) return 'Unread result';
  if (workspace.lifecycleStatus === 'creating' || workspace.lifecycleStatus === 'loading') return 'Connecting';
  if (workspace.lifecycleStatus === 'failed') return 'Error';
  if (workspace.lifecycleStatus === 'archived') return 'Archived';
  return 'Online';
}

export function WorkspaceHoverPreviewCard({ workspace, onResume }: WorkspaceHoverPreviewCardProps) {
  const pr = workspace.pullRequest;
  const changesCount = typeof pr?.filesChanged === 'number' ? pr.filesChanged : null;

  return (
    <div className="w-[300px] rounded-large surface-overlay p-3 text-default shadow-[var(--shadow-floating-border-medium)]">
      <div className="flex min-w-0 items-center gap-2">
        <WorkspaceIcon name="workspace" size={16} className="shrink-0 text-muted" />
        <div className="min-w-0 flex-1 truncate text-body-ui font-medium">{workspaceDisplayName(workspace)}</div>
        <span className="shrink-0 text-caption text-muted">{WORKSPACE_TYPE_LABELS[workspace.workspaceType]}</span>
      </div>
      <div className="mt-2 space-y-1 text-body-small text-muted">
        <div>Session: {workspace.displayPath}</div>
        {pr ? (
          <div>
            Pull request: #{pr.number} {pr.title}
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <WorkspaceIcon name="pr" size={12} />
            PR
          </div>
        )}
        <div>Agent state: {agentStateLabel(workspace)}</div>
        {pr && changesCount !== null ? (
          <div>
            {changesCount} {changesCount === 1 ? 'file' : 'files'} changed
          </div>
        ) : null}
      </div>
      <div className="mt-3 flex items-center justify-end">
        <button
          type="button"
          className="inline-flex h-6 items-center gap-1 rounded-small border border-muted px-2 text-body-small text-default hover:bg-control-transparent-hover"
          onClick={() => onResume?.(workspace.id)}
        >
          Resume session
        </button>
      </div>
    </div>
  );
}

export default WorkspaceHoverPreviewCard;
