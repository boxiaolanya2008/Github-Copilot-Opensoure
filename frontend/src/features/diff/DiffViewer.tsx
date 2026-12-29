import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  buildDiffRowsForFile,
  diffStats,
  maxLineNumber,
  type DiffDocumentFile,
  type DiffDocumentManifest,
  type DiffRow,
  type GitChangeMode,
  type InlineReviewComment,
} from '@shared/domain/git';
import { DiffFileList } from './DiffFileList';
import { DiffSurface } from './DiffSurface';
import {
  getDiffDocumentManifest,
  getDiffDocumentRows,
  getInlineReviewComments,
  getWorkspaceFileDiff,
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
  | { status: 'error' }
  | {
      status: 'ready';
      manifest: DiffDocumentManifest;
      files: DiffDocumentFile[];
      rows: DiffRow[];
      comments: InlineReviewComment[];
    };

const SKELETON_ROWS = 12;

function emptyMessageForMode(mode: GitChangeMode): string {
  if (mode === 'uncommitted') return 'No uncommitted changes.';
  if (mode === 'conflicts') return 'No changes';
  return 'No files changed';
}

export function DiffViewer({
  workspaceId = 'demo',
  path,
  mode = 'branch',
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
    let cancelled = false;
    setState({ status: 'loading' });

    const load = async () => {
      try {
        const manifest = await getDiffDocumentManifest(workspaceId, mode, { commitSha, ignoreWhitespace });
        let documentId = manifest.document_id;
        let files = manifest.files;
        let rows = manifest.initial_rows?.rows ?? [];
        const totalRows = manifest.total_rows;

        if (rows.length < totalRows) {
          const rest = await getDiffDocumentRows(documentId, rows.length, totalRows);
          rows = rows.concat(rest.rows);
        }

        if (path && !files.some((file) => file.path === path || file.old_path === path)) {
          const fileDiff = await getWorkspaceFileDiff({ workspace_id: workspaceId, path, mode, include_contents: true });
          if (fileDiff.error || fileDiff.old_content == null || fileDiff.new_content == null) {
            throw new Error(fileDiff.error ?? 'File not found in workspace changes.');
          }
          const syntheticRows = buildDiffRowsForFile(fileDiff.path, fileDiff.old_content, fileDiff.new_content, {
            contextLines: 3,
            startRowIndex: 0,
          });
          const stats = diffStats(fileDiff.old_content, fileDiff.new_content);
          files = [
            {
              path: fileDiff.path,
              status: fileDiff.status,
              old_path: fileDiff.old_path ?? null,
              row_start: 0,
              row_end: syntheticRows.length,
              additions: stats.additions,
              deletions: stats.deletions,
              max_old_line: maxLineNumber(fileDiff.old_content),
              max_new_line: maxLineNumber(fileDiff.new_content),
            },
          ];
          rows = syntheticRows;
          documentId = `${manifest.document_id}:${fileDiff.path}`;
        }

        const comments = await getInlineReviewComments(workspaceId).catch(() => []);
        if (cancelled) return;
        setState({
          status: 'ready',
          manifest: { ...manifest, document_id: documentId, files, total_rows: rows.length },
          files,
          rows,
          comments,
        });
      } catch {
        if (cancelled) return;
        setState({ status: 'error' });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, mode, commitSha, ignoreWhitespace, path, reloadToken]);

  const handleCommentReply = useCallback(
    async (comment: InlineReviewComment, body: string) => {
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

  const commentCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (state.status !== 'ready') return counts;
    for (const comment of state.comments) {
      counts.set(comment.path, (counts.get(comment.path) ?? 0) + 1 + (comment.replies?.length ?? 0));
    }
    return counts;
  }, [state]);

  const rootClass = ['flex h-full min-h-0 min-w-0 bg-default', className].filter(Boolean).join(' ');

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
      <div className={rootClass} data-testid="diff-viewer" style={style}>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted">
          <span className="text-body-ui">Couldn't load changes.</span>
          <button
            type="button"
            className="inline-flex h-7 cursor-pointer items-center rounded-medium border border-default bg-default px-3 text-body-ui text-default hover:bg-muted"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (state.files.length === 0) {
    return (
      <div className={rootClass} data-testid="diff-viewer" style={style}>
        <div className="m-3 flex flex-1 items-center justify-center rounded-large border border-muted text-muted">
          <span className="text-body-ui">{emptyMessageForMode(mode)}</span>
        </div>
      </div>
    );
  }

  const activePath = path ?? selectedPath ?? state.files[0]?.path ?? null;

  return (
    <div className={rootClass} data-testid="diff-viewer" style={style}>
      {!path && (
        <DiffFileList
          files={state.files}
          selectedPath={activePath}
          onSelect={setSelectedPath}
          commentCounts={commentCounts}
          className="w-64 shrink-0"
        />
      )}
      <div
        className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden text-body-small bg-default"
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
        />
      </div>
    </div>
  );
}
