import type { Workspace, WorkspaceTab } from '@shared/domain/workspaces';

export interface WorkspaceFilesPlaceholderProps {
  workspace: Workspace;
  tab: WorkspaceTab;
}

export function WorkspaceFilesPlaceholder({ workspace, tab }: WorkspaceFilesPlaceholderProps) {
  if (tab.filePath) {
    return (
      <section className="ws-placeholder ws-file-preview" aria-label="File preview">
        <header className="ws-placeholder-head ws-file-preview-head">
          <span className="ws-file-path" title={tab.filePath}>
            {tab.filePath}
          </span>
          <span className="ui-badge">Preview</span>
        </header>
        <div className="ws-file-preview-body">
          <p className="ws-muted">File preview for {tab.filePath}</p>
          <p className="ws-muted">
            The workspace file viewer renders this file from <code>{workspace.path}</code>.
          </p>
        </div>
      </section>
    );
  }
  return (
    <section className="ws-placeholder ws-files" aria-label="Files">
      <div className="ws-empty-panel">
        <div className="ws-empty-glyph" aria-hidden="true">
          ▤
        </div>
        <h4>Choose a file from the tree.</h4>
        <p>
          Workspace files for <strong>{workspace.name}</strong> on <code>{workspace.branch}</code> will appear here.
        </p>
      </div>
    </section>
  );
}

export interface WorkspaceBrowserPlaceholderProps {
  workspace: Workspace;
  tab: WorkspaceTab;
}

export function WorkspaceBrowserPlaceholder({ workspace, tab }: WorkspaceBrowserPlaceholderProps) {
  const address = tab.description ?? 'http://localhost:3000';
  const isUrl = /^https?:\/\//.test(address);
  return (
    <section className="ws-placeholder ws-browser" aria-label="Browser preview">
      <header className="ws-placeholder-head ws-browser-bar">
        <div className="ws-browser-address" title={address}>
          <span aria-hidden="true">◎</span>
          <span>{isUrl ? address : 'http://localhost:3000'}</span>
        </div>
        <span className="ui-badge">Preview</span>
      </header>
      <div className="ws-empty-panel">
        <div className="ws-empty-glyph" aria-hidden="true">
          ◎
        </div>
        <h4>Preview your running application</h4>
        <p>
          Configure a run script for <strong>{workspace.name}</strong> to preview changes from <code>{workspace.branch}</code> here.
        </p>
      </div>
    </section>
  );
}

export interface WorkspaceCanvasPlaceholderProps {
  workspace: Workspace;
  tab: WorkspaceTab;
}

export function WorkspaceCanvasPlaceholder({ workspace, tab }: WorkspaceCanvasPlaceholderProps) {
  return (
    <section className="ws-placeholder ws-canvas" aria-label="Canvas">
      <header className="ws-placeholder-head">
        <span>{tab.title ?? tab.label}</span>
        <span className="ui-badge">{tab.kind === 'artifact' ? 'Artifact' : 'Canvas'}</span>
      </header>
      <div className="ws-canvas-frame">
        <div className="ws-empty-panel">
          <div className="ws-empty-glyph" aria-hidden="true">
            {tab.kind === 'artifact' ? '◇' : '▦'}
          </div>
          <h4>{tab.title ?? tab.label}</h4>
          <p>
            {tab.canvasId ? `Canvas ${tab.canvasId}` : 'Canvas artifact'} for <strong>{workspace.name}</strong> opens inside this tab.
          </p>
        </div>
      </div>
    </section>
  );
}

export interface WorkspaceReferencePlaceholderProps {
  glyph: string;
  title: string;
  detail: string;
}

export function WorkspaceReferencePlaceholder({ glyph, title, detail }: WorkspaceReferencePlaceholderProps) {
  return (
    <section className="ws-placeholder ws-reference">
      <div className="ws-empty-panel">
        <div className="ws-empty-glyph" aria-hidden="true">
          {glyph}
        </div>
        <h4>{title}</h4>
        <p>{detail}</p>
      </div>
    </section>
  );
}
