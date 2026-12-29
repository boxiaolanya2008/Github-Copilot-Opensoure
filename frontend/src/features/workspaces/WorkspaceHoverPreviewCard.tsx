import type { WorkspaceSummary } from '@shared/domain/workspaces';
import { workspaceDisplayName } from '@shared/domain/workspaces';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface WorkspaceHoverPreviewCardProps {
  workspace: WorkspaceSummary;
  onResume?: (workspaceId: string) => void;
}

function agentStateLabel(workspace: WorkspaceSummary): string {
  if (workspace.worktreeMissing) return 'Missing worktree';
  if (workspace.unread) return 'Unread result';
  if (workspace.needsInput) return 'Needs input';
  if (workspace.lifecycleStatus === 'creating' || workspace.lifecycleStatus === 'loading') return 'Connecting';
  if (workspace.lifecycleStatus === 'failed') return 'State unavailable';
  if (workspace.lifecycleStatus === 'archived') return 'Archived';
  return 'Online';
}

export function WorkspaceHoverPreviewCard({ workspace, onResume }: WorkspaceHoverPreviewCardProps) {
  const pr = workspace.pullRequest;
  const filesChanged = typeof pr?.filesChanged === 'number' && pr.filesChanged > 0 ? pr.filesChanged : null;
  const stateLabel = agentStateLabel(workspace);
  const statePrefix = stateLabel === 'Missing worktree' ? 'Session: ' : workspace.agentMergeEnabled ? null : 'Agent state: ';
  const repositoryLabel = workspace.repositoryFullName ?? workspace.displayPath;

  return (
    <div
      data-testid="workspace-hover-preview-card"
      className="w-[300px] max-w-full cursor-default px-3 py-2"
    >
      <div className="flex min-w-0 items-center justify-between gap-2 text-body-ui leading-body-ui text-default">
        <span className="flex min-w-0 items-center gap-2">
          <WorkspaceIcon name={workspace.isGit ? 'repo' : 'workspace'} size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 truncate pt-1 text-body-ui leading-body-ui font-medium text-default">
            {workspaceDisplayName(workspace)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {pr ? (
            <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap">
              <WorkspaceIcon name="pr" size={14} className="shrink-0 text-muted" />
              PR #{pr.number}
            </span>
          ) : null}
        </span>
      </div>

      <div className="flex flex-col gap-1.5 pt-1 pb-0.5">
        <div className="flex min-w-0 items-center gap-2 text-body-ui leading-body-ui text-default">
          <WorkspaceIcon name="workspace" size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 truncate">{repositoryLabel}</span>
        </div>
        {pr ? (
          <div className="flex min-w-0 items-center gap-2 text-body-ui leading-body-ui text-default">
            <WorkspaceIcon name="pr" size={16} className="shrink-0 text-muted" />
            <span className="min-w-0 truncate">{pr.title}</span>
          </div>
        ) : null}
        <div className="flex min-w-0 items-center justify-between gap-2 text-body-ui leading-body-ui text-default">
          {statePrefix ? <span className="shrink-0 text-muted">{statePrefix}</span> : null}
          <span className="min-w-0 truncate">{stateLabel}</span>
        </div>
        {filesChanged !== null ? (
          <div className="flex min-w-0 items-center gap-2 text-body-ui leading-body-ui text-default">
            <span className="min-w-0 truncate">
              {filesChanged} {filesChanged === 1 ? 'file' : 'files'} changed
            </span>
          </div>
        ) : null}
      </div>

      {onResume ? (
        <div className="pt-2">
          <button
            type="button"
            aria-label="Resume session"
            data-testid="workspace-hover-preview-resume"
            onClick={(event) => {
              event.stopPropagation();
              onResume(workspace.id);
            }}
            className="inline-flex h-7 w-full min-w-0 cursor-pointer items-center justify-center gap-1 rounded-small border border-muted px-0 text-body-ui text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            Resume
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default WorkspaceHoverPreviewCard;
