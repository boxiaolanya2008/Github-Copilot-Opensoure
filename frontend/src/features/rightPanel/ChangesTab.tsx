import { useEffect, useMemo, useState } from 'react';
import { WORKSPACE_NO_CHANGES_TEXT } from '@shared/domain/workspaces';
import { DiffViewer, getDiffDocumentManifest } from '@/features/diff';
import { RightPanelEmptyState, RIGHT_PANEL_ACTION_CLASS } from './EmptyState';
import { RightPanelIcon } from './icons';
import {
  fetchWorkspaceChanges,
  fetchWorkspaceFileDiff,
  panelErrorMessage,
  type PanelChanges,
  type PanelWorkspace,
} from './rightPanelApi';

export interface ChangesTabProps {
  workspace: PanelWorkspace | null;
  signedIn: boolean;
  contextLoading: boolean;
  contextError: string | null;
  onRetryContext: () => void;
}

const ICON_BUTTON_CLASS =
  'inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default';

function statusBadge(status: string): { letter: string; className: string; label: string } {
  switch (status) {
    case 'added':
      return { letter: 'A', className: 'text-success', label: 'Added' };
    case 'deleted':
      return { letter: 'D', className: 'text-danger', label: 'Deleted' };
    case 'renamed':
      return { letter: 'R', className: 'text-muted', label: 'Renamed' };
    case 'untracked':
      return { letter: 'U', className: 'text-muted', label: 'Untracked' };
    case 'copied':
      return { letter: 'C', className: 'text-muted', label: 'Copied' };
    default:
      return { letter: 'M', className: 'text-default', label: 'Modified' };
  }
}

export function ChangesTab({ workspace, signedIn, contextLoading, contextError, onRetryContext }: ChangesTabProps) {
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
        icon="changes"
        title="Couldn't load workspace"
        description={contextError}
        onRetry={onRetryContext}
      />
    );
  }
  if (!workspace) {
    return (
      <RightPanelEmptyState
        icon="changes"
        title="No workspace selected"
        description="Open a workspace to review its Git changes."
        showOpenWorkspace
        showConnectGitHub={!signedIn}
      />
    );
  }
  return <ChangesTabContent key={workspace.id} workspace={workspace} signedIn={signedIn} />;
}

function ChangesTabContent({ workspace, signedIn }: { workspace: PanelWorkspace; signedIn: boolean }) {
  const [changes, setChanges] = useState<PanelChanges | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [diffToken, setDiffToken] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchWorkspaceChanges(workspace.id)
      .then((snapshot) => {
        if (cancelled) return;
        setChanges(snapshot);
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
  }, [workspace.id, refreshToken]);

  useEffect(() => {
    if (!selectedPath || !changes) return;
    if (!changes.files.some((file) => file.path === selectedPath)) setSelectedPath(null);
  }, [changes, selectedPath]);

  const refresh = () => {
    setRefreshToken((value) => value + 1);
    setDiffToken((value) => value + 1);
  };

  const files = changes?.files ?? [];
  const branch = changes?.branch || workspace.branch || '';
  const selectedFile = files.find((file) => file.path === selectedPath) ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" data-testid="right-panel-changes">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-muted px-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-body-small text-muted">
          <RightPanelIcon name="branch" size={13} className="shrink-0" />
          <span className="truncate font-mono">{branch || 'No branch'}</span>
        </span>
        <div className="min-w-0 flex-1" />
        {changes ? (
          <span className="shrink-0 text-body-small tabular-nums text-muted">
            <span className="text-success">+{changes.insertions}</span>{' '}
            <span className="text-danger">−{changes.deletions}</span>
          </span>
        ) : null}
        <button type="button" aria-label="Refresh changes" title="Refresh changes" onClick={refresh} className={ICON_BUTTON_CLASS}>
          <RightPanelIcon name="refresh" size={14} />
        </button>
      </div>

      {loading && !changes ? (
        <div className="flex min-h-0 flex-1 items-center justify-center text-body-ui text-muted" role="status">
          Loading changes…
        </div>
      ) : error ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
          <span className="text-body-small text-danger">{error}</span>
          <button type="button" onClick={refresh} className={RIGHT_PANEL_ACTION_CLASS}>
            Retry
          </button>
        </div>
      ) : changes && !changes.isGit ? (
        <div className="flex min-h-0 flex-1">
          <RightPanelEmptyState
            icon="changes"
            title="Not a Git repository"
            description="Changes are tracked only for Git workspaces. Open a Git repository or clone one from GitHub."
            showOpenWorkspace
            showConnectGitHub={!signedIn}
          />
        </div>
      ) : files.length === 0 ? (
        <div className="flex min-h-0 flex-1">
          <RightPanelEmptyState
            icon="changes"
            title={WORKSPACE_NO_CHANGES_TEXT}
            description="Edits made in this workspace will appear here."
          >
            <button type="button" onClick={refresh} className={RIGHT_PANEL_ACTION_CLASS}>
              Refresh
            </button>
          </RightPanelEmptyState>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            role="list"
            aria-label="Changed files"
            className={`min-h-0 overflow-y-auto p-1 ${selectedPath ? 'max-h-56 shrink-0 border-b border-muted' : 'flex-1'}`}
          >
            {files.map((file) => {
              const badge = statusBadge(file.status);
              const isSelected = file.path === selectedPath;
              return (
                <button
                  key={file.path}
                  type="button"
                  role="listitem"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => setSelectedPath(isSelected ? null : file.path)}
                  className={`flex w-full min-w-0 items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover ${
                    isSelected ? 'bg-control-transparent-selected' : ''
                  }`}
                >
                  <span
                    className={`w-3.5 shrink-0 text-center font-mono text-caption font-semibold ${badge.className}`}
                    title={badge.label}
                    aria-label={badge.label}
                  >
                    {badge.letter}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-body-small" title={file.path}>
                    {file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
                  </span>
                  <span className="shrink-0 text-caption tabular-nums text-success">+{file.insertions}</span>
                  <span className="shrink-0 text-caption tabular-nums text-danger">−{file.deletions}</span>
                </button>
              );
            })}
          </div>

          {selectedFile ? (
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="File diff">
              <div className="flex h-9 shrink-0 items-center gap-2 border-b border-muted px-3">
                <span className="min-w-0 flex-1 truncate font-mono text-body-small text-default" title={selectedFile.path}>
                  {selectedFile.path}
                </span>
                <button
                  type="button"
                  aria-label="Close diff"
                  title="Close diff"
                  onClick={() => setSelectedPath(null)}
                  className={ICON_BUTTON_CLASS}
                >
                  <RightPanelIcon name="close" size={12} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                <ChangesDiffPane workspaceId={workspace.id} path={selectedFile.path} refreshToken={diffToken} />
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

type DiffPaneMode = 'probing' | 'viewer' | 'simple';

interface ChangesDiffPaneProps {
  workspaceId: string;
  path: string;
  refreshToken: number;
}

function ChangesDiffPane({ workspaceId, path, refreshToken }: ChangesDiffPaneProps) {
  const [mode, setMode] = useState<DiffPaneMode>('probing');

  useEffect(() => {
    let cancelled = false;
    setMode('probing');
    getDiffDocumentManifest(workspaceId, 'uncommitted')
      .then(() => {
        if (!cancelled) setMode('viewer');
      })
      .catch(() => {
        fetchWorkspaceFileDiff(workspaceId, path)
          .then(() => {
            if (!cancelled) setMode('simple');
          })
          .catch(() => {
            if (!cancelled) setMode('viewer');
          });
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, path, refreshToken]);

  if (mode === 'probing') {
    return (
      <div className="flex h-full items-center justify-center text-body-small text-muted" role="status">
        Loading diff…
      </div>
    );
  }
  if (mode === 'simple') {
    return <SimpleUnifiedDiff workspaceId={workspaceId} path={path} refreshToken={refreshToken} />;
  }
  return (
    <DiffViewer
      key={`${workspaceId}:${path}:${refreshToken}`}
      workspaceId={workspaceId}
      path={path}
      mode="uncommitted"
    />
  );
}

function diffLineClass(line: string): string {
  if (line.startsWith('@@')) return 'bg-neutral-muted text-muted';
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff --git') || line.startsWith('index ')) {
    return 'text-muted';
  }
  if (line.startsWith('+')) return 'text-success';
  if (line.startsWith('-')) return 'text-danger';
  return 'text-default';
}

function SimpleUnifiedDiff({ workspaceId, path, refreshToken }: ChangesDiffPaneProps) {
  const [diff, setDiff] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchWorkspaceFileDiff(workspaceId, path)
      .then((value) => {
        if (cancelled) return;
        setDiff(value);
      })
      .catch((err) => {
        if (cancelled) return;
        setDiff(null);
        setError(panelErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, path, refreshToken, token]);

  const lines = useMemo(() => (diff ? diff.split(/\r\n|\r|\n/) : []), [diff]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-body-small text-muted" role="status">
        Loading diff…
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
  if (!diff || diff.trim().length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-body-small text-muted">
        No diff is available for this file.
      </div>
    );
  }
  return (
    <div className="h-full overflow-auto py-1 font-mono text-body-small" data-selectable="true" data-testid="right-panel-simple-diff">
      {lines.map((line, index) => (
        <div key={index} className={`min-w-max whitespace-pre px-3 ${diffLineClass(line)}`}>
          {line.length > 0 ? line : ' '}
        </div>
      ))}
    </div>
  );
}

export default ChangesTab;
