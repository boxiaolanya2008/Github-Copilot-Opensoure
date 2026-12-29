import { TerminalPane } from '@/features/terminal';
import { RightPanelEmptyState } from './EmptyState';
import type { PanelWorkspace } from './rightPanelApi';

export interface TerminalTabProps {
  workspace: PanelWorkspace | null;
  isActive: boolean;
  signedIn: boolean;
  contextLoading: boolean;
  contextError: string | null;
  onRetryContext: () => void;
}

export function TerminalTab({ workspace, isActive, signedIn, contextLoading, contextError, onRetryContext }: TerminalTabProps) {
  if (contextLoading && !workspace) {
    return (
      <div className="flex h-full items-center justify-center text-body-ui text-muted" role="status">
        Loading workspace…
      </div>
    );
  }
  if (contextError && !workspace) {
    return (
      <RightPanelEmptyState
        icon="terminal"
        title="Couldn't load workspace"
        description={contextError}
        onRetry={onRetryContext}
      />
    );
  }
  if (!workspace) {
    return (
      <RightPanelEmptyState
        icon="terminal"
        title="No workspace selected"
        description="Open a workspace to start a terminal in its folder."
        showOpenWorkspace
        showConnectGitHub={!signedIn}
      />
    );
  }
  return (
    <div className="h-full min-h-0" data-testid="right-panel-terminal">
      <TerminalPane
        key={workspace.id}
        workspaceId={workspace.id}
        cwd={workspace.path ?? workspace.displayPath ?? undefined}
        isActive={isActive}
        shouldAutoFocus={isActive}
      />
    </div>
  );
}

export default TerminalTab;
