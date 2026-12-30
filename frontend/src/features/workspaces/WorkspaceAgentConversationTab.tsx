import type { WorkspaceSummary } from '@shared/domain/workspaces';
import { WorkspaceIcon } from './WorkspaceIcon';

export type AgentView = 'conversation' | 'changes' | 'pr';

export interface WorkspaceAgentConversationTabProps {
  workspace: WorkspaceSummary;
  activeView: AgentView;
  onViewChange: (view: AgentView) => void;
  onGoToFile?: () => void;
}

export function WorkspaceAgentConversationTab({ workspace, activeView, onViewChange, onGoToFile }: WorkspaceAgentConversationTabProps) {
  const pr = workspace.pullRequest;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        className="inline-flex shrink-0 items-center rounded-medium bg-neutral-muted p-0.5"
        role="tablist"
        aria-label="Agent views"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'conversation'}
          onClick={() => onViewChange('conversation')}
          className={`inline-flex h-7 items-center gap-1.5 rounded-small px-2 text-body-ui ${
            activeView === 'conversation' ? 'bg-control-transparent-rest text-default shadow-sm' : 'text-muted hover:text-default'
          }`}
        >
          <WorkspaceIcon name="chat" size={14} />
          Chat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'changes'}
          onClick={() => onViewChange('changes')}
          className={`inline-flex h-7 items-center gap-1.5 rounded-small px-2 text-body-ui ${
            activeView === 'changes' ? 'bg-control-transparent-rest text-default shadow-sm' : 'text-muted hover:text-default'
          }`}
        >
          <WorkspaceIcon name="changes" size={14} />
          Changes
        </button>
        {pr ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'pr'}
            onClick={() => onViewChange('pr')}
            className={`inline-flex h-7 items-center gap-1.5 rounded-small px-2 text-body-ui ${
              activeView === 'pr' ? 'bg-control-transparent-rest text-default shadow-sm' : 'text-muted hover:text-default'
            }`}
          >
            <WorkspaceIcon name="pr" size={14} />
            {typeof pr.number === 'number' ? `PR #${pr.number}` : 'PR'}
          </button>
        ) : null}
      </div>
      {onGoToFile ? (
        <button
          type="button"
          onClick={onGoToFile}
          className="inline-flex h-7 min-w-0 items-center rounded-small px-1.5 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          Go to file
        </button>
      ) : null}
    </div>
  );
}

export default WorkspaceAgentConversationTab;
