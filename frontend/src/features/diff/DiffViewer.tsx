import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  type DiffDocumentFile,
  type DiffDocumentManifest,
  type DiffRow,
  type GitChangeMode,
  type InlineReviewComment,
} from '@shared/domain/git';
import { onServerEvent } from '@/protocol/client';
import { DiffFileList } from './DiffFileList';
import { DiffSurface } from './DiffSurface';
import {
  deleteInlineReviewComment,
  getDiffDocumentManifest,
  getDiffDocumentRows,
  getInlineReviewComments,
  saveInlineReviewComment,
} from './gitClient';

export interface DiffViewerProps {
  workspaceId?: string;
  path?: string;
  mode?: GitChangeMode;
  commitSha?: string;
  ignoreWhitespace?: boolean;
  wrapLines?: boolean;
  className?: string;
  style?: CSSProperties;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      manifest: DiffDocumentManifest;
      files: DiffDocumentFile[];
      rows: DiffRow[];
      comments: InlineReviewComment[];
    };

const SKELETON_ROWS = 12;

function emptyMessageForMode(mode: GitChangeMode): string {
  if (mode === 'uncommitted' || mode === 'all') return 'No uncommitted changes.';
  if (mode === 'conflicts') return 'No merge conflicts.';
  return 'No files changed';
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  if (typeof error === 'string' && error.trim().length > 0) return error;
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return String((error as { message: string }).message);
  }
  return "Couldn't load changes.";
}

export function DiffViewer({
  workspaceId,
  path,
  mode = 'uncommitted',
  commitSha,
  ignoreWhitespace = false,
  wrapLines = false,
  className,
  style,
}: DiffViewerProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(path ?? null);

  useEffect(() => {
    setSelectedPath(path ?? null);
  }, [path]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    setState({ status: 'loading' });

    const load = async () => {
      try {
        const manifest = await getDiffDocumentManifest(workspaceId, mode, { commitSha, ignoreWhitespace });
        let rows = manifest.initial_rows?.rows ?? [];
        if (rows.length < manifest.total_rows) {
          const rest = await getDiffDocumentRows(manifest.document_id, rows.length, manifest.total_rows);
          rows = rows.concat(rest.rows);
        }
        const comments = await getInlineReviewComments(workspaceId).catch(() => []);
        if (cancelled) return;
        setState({ status: 'ready', manifest, files: manifest.files, rows, comments });
      } catch (error) {
        if (cancelled) return;
        setState({ status: 'error', message: describeError(error) });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, mode, commitSha, ignoreWhitespace, reloadToken]);

  useEffect(() => {
    if (!workspaceId) return;
    return onServerEvent((event) => {
      if (event.type !== 'git_status_result' && event.type !== 'workspace_changed') return;
      const eventWorkspaceId = event.workspace_id ?? event.workspaceId ?? (event.workspace as { id?: unknown } | undefined)?.id;
      if (eventWorkspaceId === workspaceId) setReloadToken((value) => value + 1);
    });
  }, [workspaceId]);

  const refresh = useCallback(() => {
    setReloadToken((value) => value + 1);
  }, []);

  const handleCommentReply = useCallback(
    async (comment: InlineReviewComment, body: string) => {
      if (!workspaceId) return;
      try {
        const saved = await saveInlineReviewComment({ workspace_id: workspaceId, parent_id: comment.id, body, author: 'you' });
        if (!saved) return;
        setState((previous) => {
          if (previous.status !== 'ready') return previous;
          return {
            ...previous,
            comments: previous.comments.map((item) => (item.id === saved.id ? saved : item)),
          };
        });
      } catch {
        // The reply draft stays open when the backend rejects the comment.
      }
    },
    [workspaceId],
  );

  const handleCommentResolveToggle = useCallback(
    async (comment: InlineReviewComment, resolved: boolean) => {
      if (!workspaceId) return;
      try {
        const saved = await saveInlineReviewComment({ workspace_id: workspaceId, id: comment.id, resolved });
        if (!saved) return;
        setState((previous) => {
          if (previous.status !== 'ready') return previous;
          return {
            ...previous,
            comments: previous.comments.map((item) => (item.id === saved.id ? saved : item)),
          };
        });
      } catch {
        // Resolution state stays unchanged when the backend rejects the update.
      }
    },
    [workspaceId],
  );

  const handleCommentDelete = useCallback(
    async (comment: InlineReviewComment) => {
      if (!workspaceId) return;
      try {
        const removed = await deleteInlineReviewComment(workspaceId, comment.id);
        if (!removed) return;
        setState((previous) => {
          if (previous.status !== 'ready') return previous;
          return { ...previous, comments: previous.comments.filter((item) => item.id !== comment.id) };
        });
      } catch {
        // The comment stays visible when the backend rejects the delete.
      }
    },
    [workspaceId],
  );

  const commentCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (state.status !== 'ready') return counts;
    for (const comment of state.comments) {
      counts.set(comment.path, (counts.get(comment.path) ?? 0) + 1 + (comment.replies?.length ?? 0));
    }
    return counts;
  }, [state]);

  const rootClass = ['flex h-full min-h-0 min-w-0 bg-default', className].filter(Boolean).join(' ');

  if (!workspaceId) {
    return (
      <div className={rootClass} data-testid="diff-viewer" data-state="no-workspace" style={style}>
        <div className="m-3 flex flex-1 flex-col items-center justify-center gap-1 rounded-large border border-muted text-muted">
          <span className="text-body-ui text-default">No workspace selected</span>
          <span className="text-body-small">Open a local folder to view Git changes.</span>
        </div>
      </div>
    );
  }

  if (state.status === 'loading') {
    return (
      <div className={rootClass} data-testid="diff-viewer" style={style}>
        <div className="flex flex-1 flex-col gap-2 p-4" role="status" aria-label="Loading">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <div key={index} className="h-5 w-full animate-pulse rounded bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className={rootClass} data-testid="diff-viewer" data-state="error" style={style}>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center text-muted">
          <span className="text-body-ui text-default">Couldn't load changes.</span>
          <span className="max-w-md text-body-small">{state.message}</span>
          <button
            type="button"
            className="inline-flex h-7 cursor-pointer items-center rounded-medium border border-default bg-default px-3 text-body-ui text-default hover:bg-muted"
            onClick={refresh}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (state.files.length === 0) {
    return (
      <div className={rootClass} data-testid="diff-viewer" data-state="empty" style={style}>
        <div className="m-3 flex flex-1 items-center justify-center rounded-large border border-muted text-muted">
          <span className="text-body-ui">{emptyMessageForMode(mode)}</span>
        </div>
      </div>
    );
  }

  const activePath = path ?? selectedPath ?? state.files[0]?.path ?? null;
  const { stats } = state.manifest;
  const summary = `${stats.files_changed} ${stats.files_changed === 1 ? 'file' : 'files'} changed  +${stats.insertions}  -${stats.deletions}`;

  return (
    <div className={rootClass} data-testid="diff-viewer" data-state="ready" style={style}>
      {!path && (
        <DiffFileList
          files={state.files}
          selectedPath={activePath}
          onSelect={setSelectedPath}
          commentCounts={commentCounts}
          className="w-64 shrink-0"
        />
      )}
      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-muted bg-default px-3 text-body-small text-muted">
          <span className="min-w-0 flex-1 truncate" data-testid="diff-summary">
            {summary}
          </span>
          <button
            type="button"
            aria-label="Refresh changes"
            className="inline-flex h-6 shrink-0 items-center rounded-medium border border-default bg-default px-2 text-body-small text-default hover:bg-muted"
            onClick={refresh}
          >
            Refresh
          </button>
        </div>
        <div
          className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden text-body-small bg-default"
          id="changes-view.diff-surface"
        >
          <DiffSurface
            files={state.files}
            rows={state.rows}
            comments={state.comments}
            onlyPath={path ?? null}
            scrollToPath={selectedPath}
            wrapLines={wrapLines}
            onCommentReply={handleCommentReply}
            onCommentResolveToggle={handleCommentResolveToggle}
            onCommentDelete={handleCommentDelete}
          />
        </div>
      </div>
    </div>
  );
}
