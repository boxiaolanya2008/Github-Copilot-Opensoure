import type { Workspace } from '@shared/domain/workspaces';

export interface WorkspacePrOverviewContentProps {
  workspace: Workspace;
  pullRequestNumber?: number;
  title?: string;
}

export function WorkspacePrOverviewContent({ workspace, pullRequestNumber, title }: WorkspacePrOverviewContentProps) {
  if (!pullRequestNumber) {
    return (
      <div className="ws-pr-overview ws-pr-unavailable">
        <div className="ws-empty-panel">
          <div className="ws-empty-glyph" aria-hidden="true">
            ⇄
          </div>
          <h4>Pull request details are unavailable.</h4>
          <p>Link a pull request to this workspace to see checks, reviews, and merge status here.</p>
        </div>
      </div>
    );
  }

  return (
    <section className="ws-pr-overview" aria-label={`Pull request #${pullRequestNumber}`}>
      <header className="ws-pr-head">
        <span className="ws-pr-number">PR #{pullRequestNumber}</span>
        <h4 className="ws-pr-title">{title ?? workspace.name}</h4>
        <p className="ws-pr-branches">
          <code>{workspace.branch}</code>
          <span aria-hidden="true">→</span>
          <code>base branch</code>
        </p>
      </header>

      <div className="ws-pr-section">
        <h5>Checks</h5>
        <p className="ws-muted">No checks reported yet.</p>
      </div>

      <div className="ws-pr-section">
        <h5>Branch update</h5>
        <p className="ws-muted">
          Keep <code>{workspace.branch}</code> up to date with the base branch before merging.
        </p>
        <button type="button" className="ui-btn ui-btn--sm" disabled>
          Update branch
        </button>
      </div>

      <div className="ws-pr-actions">
        <button type="button" className="ui-btn ui-btn--sm ui-btn--primary" disabled>
          Merge pull request
        </button>
      </div>
    </section>
  );
}
