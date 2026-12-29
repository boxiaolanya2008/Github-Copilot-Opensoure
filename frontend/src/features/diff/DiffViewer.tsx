import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_GIT_WORKSPACE,
  GIT_METHODS,
  GIT_UPDATED_EVENT,
  type DiffComment,
  type GitDiffResult,
  type GitStatusResult,
} from '@shared/domain/git';
import { invoke, rpcErrorMessage, subscribe } from '@/lib/transport';
import { cx, uid } from '@/lib/utils';
import { DiffFileList } from './DiffFileList';
import { DiffHunkView } from './DiffHunkView';
import { DiffStat } from './DiffStat';
import { GIT_STATUS_GLYPH, GIT_STATUS_LABEL, splitFilePath } from './fileStatus';
import './diff.css';

export interface DiffViewerProps {
  workspaceId?: string;
  path?: string;
  author?: string;
  showFileList?: boolean;
  className?: string;
  onPathChange?: (path: string) => void;
}

function commentStorageKey(workspaceId: string, path: string): string {
  return `copilot-rebuild.diff-comments:${workspaceId}:${path}`;
}

function isStoredComment(value: unknown): value is DiffComment {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<DiffComment>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.path === 'string' &&
    typeof candidate.line === 'number' &&
    (candidate.side === 'old' || candidate.side === 'new') &&
    typeof candidate.author === 'string' &&
    typeof candidate.body === 'string' &&
    typeof candidate.createdAt === 'string'
  );
}

function readStoredComments(key: string): DiffComment[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredComment).map((comment) => ({ ...comment, resolved: Boolean(comment.resolved) }));
  } catch {
    return [];
  }
}

function writeStoredComments(key: string, comments: DiffComment[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(comments));
  } catch {
    // localStorage may be full or blocked; comments stay in memory for this session
  }
}

interface DiffMessageProps {
  tone: 'empty' | 'error';
  title: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}

function DiffMessage({ tone, title, detail, actionLabel, onAction }: DiffMessageProps) {
  return (
    <div className={cx('diff-message', `is-${tone}`)} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="diff-message-glyph" aria-hidden="true">
        {tone === 'error' ? '!' : '∅'}
      </span>
      <div className="diff-message-copy">
        <p className="diff-message-title">{title}</p>
        {detail && <p className="diff-message-detail">{detail}</p>}
        {actionLabel && onAction && (
          <button type="button" className="ui-btn ui-btn--sm" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function DiffLoadingSkeleton() {
  return (
    <div className="diff-skeleton" role="status" aria-label="Loading diff">
      {Array.from({ length: 12 }, (_, index) => (
        <div key={index} className="diff-skeleton-row" style={{ width: `${48 + ((index * 19) % 44)}%` }} />
      ))}
    </div>
  );
}

export function DiffViewer({
  workspaceId: workspaceIdProp,
  path: pathProp,
  author = 'you',
  showFileList,
  className,
  onPathChange,
}: DiffViewerProps) {
  const workspaceId = workspaceIdProp?.trim() || DEFAULT_GIT_WORKSPACE;
  const withFileList = showFileList ?? !pathProp;

  const [status, setStatus] = useState<GitStatusResult | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [selectedPath, setSelectedPath] = useState<string | null>(pathProp ?? null);
  const [diff, setDiff] = useState<GitDiffResult | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);

  const [reloadToken, setReloadToken] = useState(0);
  const [wrapLines, setWrapLines] = useState(false);
  const [collapsedHunks, setCollapsedHunks] = useState<Set<number>>(() => new Set());
  const [comments, setComments] = useState<DiffComment[]>([]);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    if (pathProp) setSelectedPath(pathProp);
  }, [pathProp]);

  useEffect(() => {
    let cancelled = false;
    setStatusLoading(true);
    setStatusError(null);
    invoke<GitStatusResult>(GIT_METHODS.status, { workspaceId })
      .then((result) => {
        if (cancelled) return;
        setStatus(result);
        setStatusError(null);
        setStatusLoading(false);
        setSelectedPath((current) => {
          if (current && result.files.some((file) => file.path === current)) return current;
          return result.files[0]?.path ?? null;
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setStatusError(rpcErrorMessage(error));
        setStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, reloadToken]);

  useEffect(() => {
    if (!selectedPath) {
      setDiff(null);
      setDiffError(null);
      setDiffLoading(false);
      return;
    }
    let cancelled = false;
    setDiffLoading(true);
    setDiffError(null);
    invoke<GitDiffResult>(GIT_METHODS.diff, { workspaceId, path: selectedPath })
      .then((result) => {
        if (cancelled) return;
        setDiff(result);
        setDiffLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setDiff(null);
        setDiffError(rpcErrorMessage(error));
        setDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, selectedPath, reloadToken]);

  useEffect(() => {
    return subscribe(GIT_UPDATED_EVENT, (payload) => {
      const event = payload as { workspaceId?: string } | null;
      if (event?.workspaceId && event.workspaceId !== workspaceId) return;
      setReloadToken((token) => token + 1);
    });
  }, [workspaceId]);

  useEffect(() => {
    setCollapsedHunks(new Set());
  }, [workspaceId, selectedPath]);

  const storageKey = selectedPath ? commentStorageKey(workspaceId, selectedPath) : '';
  useEffect(() => {
    setComments(storageKey ? readStoredComments(storageKey) : []);
  }, [storageKey]);

  const mutateComments = useCallback(
    (updater: (current: DiffComment[]) => DiffComment[]) => {
      setComments((current) => {
        const next = updater(current);
        if (storageKey) writeStoredComments(storageKey, next);
        return next;
      });
    },
    [storageKey],
  );

  const handleAddComment = useCallback(
    (line: number, side: 'old' | 'new', body: string) => {
      if (!selectedPath) return;
      mutateComments((current) => [
        ...current,
        {
          id: uid('diff-comment'),
          path: selectedPath,
          line,
          side,
          author,
          body,
          createdAt: new Date().toISOString(),
          resolved: false,
        },
      ]);
    },
    [author, mutateComments, selectedPath],
  );

  const handleResolveComment = useCallback(
    (commentId: string) => {
      mutateComments((current) =>
        current.map((comment) => (comment.id === commentId ? { ...comment, resolved: !comment.resolved } : comment)),
      );
    },
    [mutateComments],
  );

  const handleDeleteComment = useCallback(
    (commentId: string) => {
      mutateComments((current) => current.filter((comment) => comment.id !== commentId));
    },
    [mutateComments],
  );

  const toggleHunk = useCallback((index: number) => {
    setCollapsedHunks((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const handleSelectPath = useCallback(
    (nextPath: string) => {
      setSelectedPath(nextPath);
      onPathChange?.(nextPath);
    },
    [onPathChange],
  );

  const selectedChange = status?.files.find((file) => file.path === selectedPath) ?? null;
  const statusKind = diff?.status ?? selectedChange?.status ?? null;
  const additions = diff?.additions ?? selectedChange?.additions ?? 0;
  const deletions = diff?.deletions ?? selectedChange?.deletions ?? 0;
  const openCommentCount = useMemo(() => comments.filter((comment) => !comment.resolved).length, [comments]);
  const allCollapsed = Boolean(diff && diff.hunks.length > 0 && diff.hunks.every((_, index) => collapsedHunks.has(index)));

  const toggleAllHunks = () => {
    if (!diff) return;
    setCollapsedHunks(allCollapsed ? new Set() : new Set(diff.hunks.map((_, index) => index)));
  };

  const { directory, fileName } = splitFilePath(selectedPath ?? '');

  let paneBody: ReactNode;
  if (statusError && !status) {
    paneBody = <DiffMessage tone="error" title="Could not load git status" detail={statusError} actionLabel="Retry" onAction={refresh} />;
  } else if (statusLoading && !status) {
    paneBody = <DiffLoadingSkeleton />;
  } else if (status && status.files.length === 0) {
    paneBody = (
      <DiffMessage
        tone="empty"
        title="Working tree clean"
        detail={`No pending changes on branch ${status.branch}.`}
      />
    );
  } else if (!selectedPath) {
    paneBody = <DiffMessage tone="empty" title="No file selected" detail="Choose a changed file to inspect its diff." />;
  } else if (diffError) {
    paneBody = <DiffMessage tone="error" title="Could not load diff" detail={diffError} actionLabel="Retry" onAction={refresh} />;
  } else if (diffLoading || !diff) {
    paneBody = <DiffLoadingSkeleton />;
  } else if (diff.hunks.length === 0) {
    paneBody = (
      <DiffMessage
        tone="empty"
        title={diff.binary ? 'Binary file' : 'No textual changes'}
        detail={diff.binary ? 'Binary files cannot be rendered as a text diff.' : 'This file has no hunks to render.'}
      />
    );
  } else {
    paneBody = (
      <div className={cx('diff-hunks', wrapLines && 'is-wrapped')}>
        {diff.hunks.map((hunk, index) => (
          <DiffHunkView
            key={`${diff.path}:${index}`}
            hunk={hunk}
            hunkIndex={index}
            path={diff.path}
            collapsed={collapsedHunks.has(index)}
            onToggleCollapse={() => toggleHunk(index)}
            comments={comments}
            wrapLines={wrapLines}
            onAddComment={handleAddComment}
            onResolveComment={handleResolveComment}
            onDeleteComment={handleDeleteComment}
          />
        ))}
      </div>
    );
  }

  return (
    <div className={cx('diff-viewer', className)} data-workspace-id={workspaceId}>
      {withFileList && (
        <aside className="diff-viewer-sidebar">
          <DiffFileList
            files={status?.files ?? []}
            selectedPath={selectedPath}
            onSelect={handleSelectPath}
            loading={statusLoading}
            error={statusError}
            onRetry={refresh}
          />
        </aside>
      )}
      <section className="diff-viewer-pane" aria-label="File diff">
        {selectedPath && (
          <header className="diff-pane-header">
            <div className="diff-pane-path" title={selectedPath}>
              {statusKind && (
                <span
                  className={cx('diff-status-badge', `diff-status-${statusKind}`)}
                  aria-label={GIT_STATUS_LABEL[statusKind]}
                  title={GIT_STATUS_LABEL[statusKind]}
                >
                  {GIT_STATUS_GLYPH[statusKind]}
                </span>
              )}
              <span className="diff-file-path">
                {directory && <span className="diff-file-directory">{directory}</span>}
                <span className="diff-file-name">{fileName}</span>
              </span>
            </div>
            <div className="diff-pane-actions">
              <DiffStat additions={additions} deletions={deletions} size="ui" />
              {openCommentCount > 0 && (
                <span className="diff-comment-count" title="Open review comments">
                  {openCommentCount} comment{openCommentCount === 1 ? '' : 's'}
                </span>
              )}
              <button
                type="button"
                className={cx('ui-btn ui-btn--sm ui-btn--ghost', wrapLines && 'is-active')}
                aria-pressed={wrapLines}
                onClick={() => setWrapLines((value) => !value)}
              >
                Wrap lines
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--sm ui-btn--ghost"
                onClick={toggleAllHunks}
                disabled={!diff || diff.hunks.length === 0}
              >
                {allCollapsed ? 'Expand all' : 'Collapse all'}
              </button>
              <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" onClick={refresh}>
                Refresh
              </button>
            </div>
          </header>
        )}
        {diff?.oldPath && (
          <div className="diff-rename-notice">
            Renamed from <code>{diff.oldPath}</code>
          </div>
        )}
        <div className="diff-pane-body">{paneBody}</div>
      </section>
    </div>
  );
}
