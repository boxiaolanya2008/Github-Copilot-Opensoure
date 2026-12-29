import { useState } from 'react';
import type { WorkspaceSummary } from '@shared/domain/workspaces';
import { workspaceDisplayName, workspacePrBadgeLabel } from '@shared/domain/workspaces';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface WorkspaceHeaderProps {
  workspace: WorkspaceSummary;
  isEditingName: boolean;
  onBeginEditName: () => void;
  onSubmitName: (name: string) => void;
  onCancelEditName: () => void;
  onOpenChanges: () => void;
  onOpenTerminal: () => void;
  onOpenPullRequest: () => void;
  onTogglePanel: () => void;
  isRightPanelOpen: boolean;
  isArchived: boolean;
}

function headerButtonClass(): string {
  return 'inline-flex h-7 min-w-7 shrink-0 items-center justify-center gap-1 rounded-small px-1.5 text-body-ui text-default hover:bg-control-transparent-hover disabled:opacity-60';
}

export function WorkspaceHeader({
  workspace,
  isEditingName,
  onBeginEditName,
  onSubmitName,
  onCancelEditName,
  onOpenChanges,
  onOpenTerminal,
  onOpenPullRequest,
  onTogglePanel,
  isRightPanelOpen,
  isArchived,
}: WorkspaceHeaderProps) {
  const name = workspaceDisplayName(workspace);
  const [draftName, setDraftName] = useState(name);
  const badge = workspacePrBadgeLabel(workspace);
  const prState = workspace.pullRequest?.state ?? 'open';
  const accessibleName = isArchived ? `${name} (Archived)` : name;
  const ariaLabel = workspace.pullRequest
    ? `${accessibleName}, pull request ${badge ?? 'Pull request'}`
    : `${accessibleName}, session actions`;

  const commitName = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== name) onSubmitName(trimmed);
    else onCancelEditName();
  };

  return (
    <header className="flex h-11 shrink-0 items-center" aria-label="Workspace header" data-testid="workspace-header" data-layout="full-height-right-panel">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2 pl-3">
          {workspace.pullRequest && badge ? (
            <button
              type="button"
              data-testid="workspace-pr-badge"
              onClick={onOpenPullRequest}
              aria-label={`${badge} ${prState === 'draft' ? 'draft' : prState} pull request`}
              className={`inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-caption font-medium ${
                prState === 'merged'
                  ? 'bg-done-muted text-done'
                  : prState === 'closed'
                    ? 'bg-closed-muted text-closed'
                    : prState === 'draft'
                      ? 'bg-neutral-muted text-muted'
                      : 'bg-success-muted text-success'
              }`}
            >
              <WorkspaceIcon name="pr" size={12} />
              {badge}
            </button>
          ) : null}
          {isEditingName ? (
            <input
              type="text"
              aria-label="Session name"
              value={draftName}
              autoFocus
              onChange={(event) => setDraftName(event.target.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitName();
                if (event.key === 'Escape') onCancelEditName();
              }}
              className="h-7 min-w-0 flex-1 rounded-small border border-muted bg-control-transparent-rest px-2 text-body-medium text-default outline-none ring-1 ring-inset ring-[color:var(--border-color-accent-emphasis)]"
            />
          ) : (
            <button
              type="button"
              data-testid="workspace-title-trigger"
              aria-label={ariaLabel}
              onClick={onBeginEditName}
              className="flex min-w-0 items-center gap-2 select-none"
            >
              <WorkspaceIcon name="workspace" className="shrink-0 text-muted" />
              <div className="min-w-0 truncate text-body-medium text-default">
                <span className="font-medium">{name}</span>
              </div>
            </button>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 pr-2" data-testid="workspace-header-actions">
        {!isArchived ? (
          <>
            <button type="button" className={headerButtonClass()} aria-label="Open changes" title="Open changes" onClick={onOpenChanges}>
              <WorkspaceIcon name="changes" size={16} />
            </button>
            <button type="button" className={headerButtonClass()} aria-label="Open terminal" title="Open terminal" onClick={onOpenTerminal}>
              <WorkspaceIcon name="terminal" size={16} />
            </button>
          </>
        ) : null}
        <button
          type="button"
          className={headerButtonClass()}
          aria-label="Toggle panel"
          aria-pressed={isRightPanelOpen}
          title="Toggle panel"
          onClick={onTogglePanel}
        >
          <WorkspaceIcon name="panel" size={16} />
        </button>
      </div>
    </header>
  );
}

export default WorkspaceHeader;
