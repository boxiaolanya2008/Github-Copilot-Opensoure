import type { WorkspaceSummary } from '@shared/domain/workspaces';
import { WORKSPACE_PR_STATE_LABELS } from '@shared/domain/workspaces';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface WorkspacePrOverviewContentProps {
  workspace: WorkspaceSummary;
  onOpenPullRequest?: (url: string) => void;
}

function prStateTextColor(state: NonNullable<WorkspaceSummary['pullRequest']>['state']): string {
  if (state === 'merged') return 'text-done';
  if (state === 'closed') return 'text-closed';
  if (state === 'draft') return 'text-muted';
  return 'text-success';
}

export function WorkspacePrOverviewContent({ workspace, onOpenPullRequest }: WorkspacePrOverviewContentProps) {
  const pr = workspace.pullRequest;

  if (!pr) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2 px-6 text-center">
        <WorkspaceIcon name="pr" size={24} className="text-muted" />
        <div className="text-body-medium font-medium text-default">Pull request</div>
        <div className="max-w-sm text-body-small text-muted">
          Pull request details, discussion, and checks will appear here once the workspace is linked to a PR.
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 items-start gap-2">
          <span className={`mt-0.5 inline-flex shrink-0 items-center gap-1 text-body-small font-medium ${prStateTextColor(pr.state)}`}>
            <WorkspaceIcon name="pr" size={14} />
            {WORKSPACE_PR_STATE_LABELS[pr.state]}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-body-medium font-medium break-words text-default">
              #{pr.number} {pr.title}
            </div>
            <div className="mt-0.5 truncate text-body-small text-muted">
              {pr.repositoryFullName ?? workspace.repositoryFullName ?? workspace.name}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex h-7 items-center gap-1.5 rounded-small border border-muted px-2.5 text-body-ui text-default hover:bg-control-transparent-hover"
            onClick={() => onOpenPullRequest?.(pr.url)}
          >
            <WorkspaceIcon name="pr" size={14} />
            Open pull request
          </button>
          {workspace.agentMergeEnabled ? (
            <span className="inline-flex h-7 items-center rounded-small bg-neutral-muted px-2 text-body-small text-muted">Agent merge</span>
          ) : null}
        </div>
      </div>
      <dl className="m-0 grid shrink-0 grid-cols-2 gap-px border-b border-muted bg-border-muted">
        <div className="bg-default px-4 py-2.5">
          <dt className="text-caption text-muted">Checks</dt>
          <dd className="m-0 mt-0.5 text-body-ui text-default">
            {pr.checksStatus === 'success'
              ? 'Passed'
              : pr.checksStatus === 'failure'
                ? 'Failed'
                : pr.checksStatus === 'pending'
                  ? 'Pending'
                  : 'Status unavailable'}
          </dd>
        </div>
        <div className="bg-default px-4 py-2.5">
          <dt className="text-caption text-muted">Changes</dt>
          <dd className="m-0 mt-0.5 flex items-baseline gap-2 text-body-ui text-default">
            {typeof pr.filesChanged === 'number' ? (
              <span>
                {pr.filesChanged} {pr.filesChanged === 1 ? 'file' : 'files'}
              </span>
            ) : (
              <span>—</span>
            )}
            {typeof pr.insertions === 'number' && typeof pr.deletions === 'number' ? (
              <span className="text-body-small tabular-nums text-muted">
                <span className="text-success">+{pr.insertions}</span> <span className="text-danger">−{pr.deletions}</span>
              </span>
            ) : null}
          </dd>
        </div>
      </dl>
      <div className="min-h-0 flex-1 px-4 py-3 text-body-small text-muted">
        {pr.state === 'merged'
          ? 'Merged'
          : pr.state === 'closed'
            ? 'Closed'
            : workspace.agentMergeEnabled
              ? 'Auto-merge is enabled: This pull request will be completed when its requirements pass.'
              : 'Checking merge status.'}
      </div>
    </div>
  );
}

export default WorkspacePrOverviewContent;
