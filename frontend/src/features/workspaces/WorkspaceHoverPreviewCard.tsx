import {
  workspaceTabKindGlyph,
  workspaceTabKindLabel,
  type WorkspaceDiffStats,
  type WorkspaceTab,
} from '@shared/domain/workspaces';

export interface WorkspaceHoverPreviewCardProps {
  tab: WorkspaceTab;
  diffStats?: WorkspaceDiffStats;
}

export function WorkspaceHoverPreviewCard({ tab, diffStats }: WorkspaceHoverPreviewCardProps) {
  return (
    <div className="ws-hover-preview" role="tooltip">
      <div className="ws-hover-preview-head">
        <span className="ws-tab-glyph" aria-hidden="true">
          {workspaceTabKindGlyph(tab.kind)}
        </span>
        <span className="ws-hover-preview-title">{tab.title ?? tab.label}</span>
      </div>
      <div className="ws-hover-preview-kind">{workspaceTabKindLabel(tab.kind)}</div>
      {tab.description ? <p className="ws-hover-preview-desc">{tab.description}</p> : null}
      {tab.filePath ? <p className="ws-hover-preview-path">{tab.filePath}</p> : null}
      {diffStats ? (
        <div className="ws-hover-preview-stats">
          <span className="ws-diff-add">+{diffStats.insertions}</span>
          <span className="ws-diff-del">-{diffStats.deletions}</span>
        </div>
      ) : null}
    </div>
  );
}
