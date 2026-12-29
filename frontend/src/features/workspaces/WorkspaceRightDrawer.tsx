import { useEffect } from 'react';
import type { Workspace, WorkspaceRightDrawerState } from '@shared/domain/workspaces';
import { WorkspacePrOverviewContent } from './WorkspacePrOverviewContent';

export interface WorkspaceRightDrawerProps {
  workspace: Workspace;
  onChange: (next: WorkspaceRightDrawerState) => void;
  onClose: () => void;
}

const DRAWER_TITLES: Record<WorkspaceRightDrawerState['kind'], string> = {
  pullRequest: 'Pull request',
  agentMerge: 'Agent merge',
  changes: 'Changes',
};

export function WorkspaceRightDrawer({ workspace, onChange, onClose }: WorkspaceRightDrawerProps) {
  const drawer = workspace.layout.rightDrawer;
  const heading =
    drawer.kind === 'pullRequest' && drawer.pullRequestNumber
      ? `PR #${drawer.pullRequestNumber}`
      : DRAWER_TITLES[drawer.kind];

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="ws-drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="ws-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="ws-drawer-head">
          <div className="ws-drawer-head-text">
            <h3>{heading}</h3>
            <p className="ws-muted">
              {workspace.name} · <code>{workspace.branch}</code>
            </p>
          </div>
          <button type="button" className="ui-icon-btn" aria-label="Close drawer" onClick={onClose}>
            ×
          </button>
        </header>

        {drawer.kind !== 'changes' ? (
          <div className="ws-drawer-switcher" role="tablist" aria-label="Drawer section">
            <button
              type="button"
              role="tab"
              aria-selected={drawer.kind === 'pullRequest'}
              className={`ws-segment${drawer.kind === 'pullRequest' ? ' is-active' : ''}`}
              onClick={() => onChange({ ...drawer, kind: 'pullRequest' })}
            >
              Pull request
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={drawer.kind === 'agentMerge'}
              className={`ws-segment${drawer.kind === 'agentMerge' ? ' is-active' : ''}`}
              onClick={() => onChange({ ...drawer, kind: 'agentMerge' })}
            >
              Agent merge
            </button>
          </div>
        ) : null}

        <div className="ws-drawer-body">
          {drawer.kind === 'changes' ? (
            <section className="ws-drawer-section">
              <h4>Workspace changes</h4>
              <p className="ws-muted">
                Review uncommitted and branch changes for <code>{workspace.branch}</code> in the Changes tab.
              </p>
            </section>
          ) : null}

          {drawer.kind === 'agentMerge' ? (
            <section className="ws-drawer-section ws-agent-merge">
              <label className="ws-toggle-row">
                <input
                  type="checkbox"
                  checked={drawer.agentMergeEnabled === true}
                  onChange={(event) => onChange({ ...drawer, agentMergeEnabled: event.target.checked })}
                />
                <span className="ws-toggle-text">
                  <strong>Let Copilot help finish this PR</strong>
                  <span className="ws-muted">
                    Copilot resolves conflicts and addresses review comments while Agent merge is enabled.
                  </span>
                </span>
              </label>
            </section>
          ) : null}

          <WorkspacePrOverviewContent
            workspace={workspace}
            pullRequestNumber={drawer.pullRequestNumber}
            title={drawer.title}
          />
        </div>
      </aside>
    </div>
  );
}
