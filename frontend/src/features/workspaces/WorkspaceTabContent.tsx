import type { ReactNode } from 'react';
import {
  workspaceTabKindGlyph,
  type Workspace,
  type WorkspaceTab,
} from '@shared/domain/workspaces';
import { GitWorkspacePanel } from '@/features/diff';
import TerminalPane from '@/features/terminal';
import { WorkspaceAgentConversationTab } from './WorkspaceAgentConversationTab';
import {
  WorkspaceBrowserPlaceholder,
  WorkspaceCanvasPlaceholder,
  WorkspaceFilesPlaceholder,
  WorkspaceReferencePlaceholder,
} from './WorkspacePlaceholders';

export interface WorkspaceEmptyPaneProps {
  title: string;
  detail?: string;
}

export function WorkspaceEmptyPane({ title, detail }: WorkspaceEmptyPaneProps) {
  return (
    <div className="ws-empty-panel ws-pane-empty">
      <h4>{title}</h4>
      {detail ? <p>{detail}</p> : null}
    </div>
  );
}

export interface WorkspaceTabContentProps {
  workspace: Workspace;
  tab: WorkspaceTab;
  compact?: boolean;
}

export function WorkspaceTabContent({ workspace, tab, compact = false }: WorkspaceTabContentProps) {
  let body: ReactNode;
  switch (tab.kind) {
    case 'chat':
    case 'agent':
      body = <WorkspaceAgentConversationTab workspace={workspace} tab={tab} compact={compact} />;
      break;
    case 'changes':
      body = <GitWorkspacePanel workspaceId={workspace.id} className="ws-git-panel" />;
      break;
    case 'files':
      body = <WorkspaceFilesPlaceholder workspace={workspace} tab={tab} />;
      break;
    case 'terminal':
      body = (
        <div className="ws-terminal-host">
          <TerminalPane workspaceId={workspace.id} cwd={workspace.path} />
        </div>
      );
      break;
    case 'browser':
      body = <WorkspaceBrowserPlaceholder workspace={workspace} tab={tab} />;
      break;
    case 'canvas':
    case 'artifact':
      body = <WorkspaceCanvasPlaceholder workspace={workspace} tab={tab} />;
      break;
    case 'pullRequest':
      body = (
        <WorkspaceReferencePlaceholder
          glyph={workspaceTabKindGlyph('pullRequest')}
          title={tab.title ?? (tab.referenceNumber ? `PR #${tab.referenceNumber}` : 'Pull request')}
          detail="Pull request details open in the workspace right drawer. Use the PR overview button in the header to inspect checks and merge status."
        />
      );
      break;
    case 'issue':
      body = (
        <WorkspaceReferencePlaceholder
          glyph={workspaceTabKindGlyph('issue')}
          title={tab.title ?? (tab.referenceNumber ? `Issue #${tab.referenceNumber}` : 'Issue')}
          detail="Linked issue context appears here while the agent works on this workspace."
        />
      );
      break;
    case 'insights':
      body = (
        <WorkspaceReferencePlaceholder
          glyph={workspaceTabKindGlyph('insights')}
          title={tab.title ?? 'Insights'}
          detail="Activity will appear here as the agent works and pull request events occur."
        />
      );
      break;
    default:
      body = <WorkspaceEmptyPane title={tab.label} detail="This workspace tab has no content yet." />;
  }

  return (
    <div
      id={`ws-panel-${tab.id}`}
      role="tabpanel"
      aria-labelledby={`ws-tab-${tab.id}`}
      className={`ws-tab-content${compact ? ' is-compact' : ''}`}
      data-tab-kind={tab.kind}
    >
      {body}
    </div>
  );
}
