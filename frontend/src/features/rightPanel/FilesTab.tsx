import { useEffect, useMemo, useState } from 'react';
import type { FileTreeNode } from '@shared/domain/files';
import { MarkdownView } from '@/features/markdown';
import { CodeFileViewer, FileTree } from '@/features/viewers';
import { RightPanelEmptyState, RIGHT_PANEL_ACTION_CLASS } from './EmptyState';
import { RightPanelIcon } from './icons';
import {
  fetchFileContent,
  panelErrorMessage,
  type PanelFileContent,
  type PanelWorkspace,
} from './rightPanelApi';

export interface FilesTabProps {
  workspace: PanelWorkspace | null;
  signedIn: boolean;
  contextLoading: boolean;
  contextError: string | null;
  onRetryContext: () => void;
}

const ICON_BUTTON_CLASS =
  'inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default';

function isMarkdownFile(path: string): boolean {
  return /\.(md|mdx|markdown)$/i.test(path);
}

export function FilesTab({ workspace, signedIn, contextLoading, contextError, onRetryContext }: FilesTabProps) {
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
        icon="workspace"
        title="Couldn't load workspace"
        description={contextError}
        onRetry={onRetryContext}
      />
    );
  }
  if (!workspace) {
    return (
      <RightPanelEmptyState
        icon="files"
        title="No workspace selected"
        description="Open a folder or clone a repository to browse its files."
        showOpenWorkspace
        showConnectGitHub={!signedIn}
      />
    );
  }
  return <FilesTabContent key={workspace.id} workspace={workspace} />;
}

function FilesTabContent({ workspace }: { workspace: PanelWorkspace }) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const handleSelect = (node: FileTreeNode) => {
    if (node.type === 'file') setSelectedPath(node.path);
  };

  const refresh = () => setRefreshToken((value) => value + 1);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" data-testid="right-panel-files">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-muted px-3">
        <RightPanelIcon name="folder" size={13} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate font-mono text-body-small text-muted" title={workspace.path ?? workspace.name}>
          {workspace.path ?? workspace.name}
        </span>
        <button type="button" aria-label="Refresh files" title="Refresh files" onClick={refresh} className={ICON_BUTTON_CLASS}>
          <RightPanelIcon name="refresh" size={14} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className={`flex min-h-0 flex-col overflow-hidden ${selectedPath ? 'h-52 shrink-0 border-b border-muted' : 'flex-1'}`}>
          <FileTree
            key={`${workspace.id}:${refreshToken}`}
            workspaceId={workspace.id}
            selectedPath={selectedPath ?? undefined}
            onSelect={handleSelect}
          />
        </div>

        {selectedPath ? (
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="File preview">
            <div className="flex h-9 shrink-0 items-center gap-2 border-b border-muted px-3">
              <span className="min-w-0 flex-1 truncate font-mono text-body-small text-default" title={selectedPath}>
                {selectedPath}
              </span>
              <button
                type="button"
                aria-label="Close file"
                title="Close file"
                onClick={() => setSelectedPath(null)}
                className={ICON_BUTTON_CLASS}
              >
                <RightPanelIcon name="close" size={12} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {isMarkdownFile(selectedPath) ? (
                <MarkdownFilePreview
                  key={`${workspace.id}:${selectedPath}:${refreshToken}`}
                  workspaceId={workspace.id}
                  path={selectedPath}
                />
              ) : (
                <CodeFileViewer
                  key={`${workspace.id}:${selectedPath}:${refreshToken}`}
                  workspaceId={workspace.id}
                  path={selectedPath}
                />
              )}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function MarkdownFilePreview({ workspaceId, path }: { workspaceId: string; path: string }) {
  const [file, setFile] = useState<PanelFileContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setFile(null);
    fetchFileContent(workspaceId, path)
      .then((content) => {
        if (cancelled) return;
        setFile(content);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(panelErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, path, token]);

  const content = useMemo(() => file?.content ?? '', [file]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-body-small text-muted" role="status">
        Loading file…
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
        <span className="text-body-small text-danger">{error}</span>
        <button type="button" onClick={() => setToken((value) => value + 1)} className={RIGHT_PANEL_ACTION_CLASS}>
          Retry
        </button>
      </div>
    );
  }
  if (!file) return null;
  if (file.binary) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-body-small text-muted">
        Binary file — preview is not available.
      </div>
    );
  }
  return (
    <div className="h-full overflow-auto px-3 py-2" data-selectable="true">
      {file.truncated ? (
        <div className="mb-2 rounded-small border border-muted px-2 py-1 text-caption text-muted">
          File truncated — showing the first part of the file.
        </div>
      ) : null}
      <MarkdownView content={content} size="small" />
    </div>
  );
}

export default FilesTab;
