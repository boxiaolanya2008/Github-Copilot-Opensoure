import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { DiffDocumentFile, DiffRow, InlineReviewComment } from '@shared/domain/git';
import { DiffFileHeader } from './DiffFileHeader';
import { DiffHunkView } from './DiffHunkView';
import { DiffHorizontalScrollbar } from './DiffHorizontalScrollbar';
import { InlineCommentCard } from './InlineCommentCard';

interface HunkBlock {
  header: DiffRow;
  lines: DiffRow[];
}

function sliceFileRows(rows: DiffRow[], file: DiffDocumentFile): DiffRow[] {
  return rows.filter((row) => row.row_index >= file.row_start && row.row_index < file.row_end);
}

function groupHunks(fileRows: DiffRow[]): HunkBlock[] {
  const blocks: HunkBlock[] = [];
  let current: HunkBlock | null = null;
  for (const row of fileRows) {
    if (row.kind === 'hunk_header' || current == null) {
      current = { header: row, lines: [] };
      blocks.push(current);
    } else {
      current.lines.push(row);
    }
  }
  return blocks;
}

function commentMatchesRow(comment: InlineReviewComment, row: DiffRow): boolean {
  if (row.kind !== 'code_line') return false;
  if (comment.side === 'old') return row.old_line != null && row.old_line === comment.line && row.sign !== '+';
  return row.new_line != null && row.new_line === comment.line && row.sign !== '-';
}

export interface DiffSurfaceProps {
  files: DiffDocumentFile[];
  rows: DiffRow[];
  comments?: InlineReviewComment[];
  onlyPath?: string | null;
  scrollToPath?: string | null;
  wrapLines?: boolean;
  spacedFileBlocks?: boolean;
  reviewedPaths?: Set<string>;
  onToggleReviewed?: (path: string, reviewed: boolean) => void;
  onCommentReply?: (comment: InlineReviewComment, body: string) => void;
  onCommentResolveToggle?: (comment: InlineReviewComment, resolved: boolean) => void;
  onCommentDelete?: (comment: InlineReviewComment) => void;
}

export function DiffSurface({
  files,
  rows,
  comments,
  onlyPath,
  scrollToPath,
  wrapLines = false,
  spacedFileBlocks = false,
  reviewedPaths,
  onToggleReviewed,
  onCommentReply,
  onCommentResolveToggle,
  onCommentDelete,
}: DiffSurfaceProps) {
  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(() => new Set());
  const [collapsedHunks, setCollapsedHunks] = useState<Set<string>>(() => new Set());
  const [internalReviewed, setInternalReviewed] = useState<Set<string>>(() => new Set());
  const [scrollLeft, setScrollLeft] = useState(0);
  const [maxScrollPx, setMaxScrollPx] = useState(0);
  const [trackWidthPx, setTrackWidthPx] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef(new Map<string, HTMLDivElement>());
  const lastScrolledPath = useRef<string | null>(null);

  const reviewedSet = reviewedPaths ?? internalReviewed;

  const visibleFiles = useMemo(() => {
    if (!onlyPath) return files;
    return files.filter((file) => file.path === onlyPath || file.old_path === onlyPath);
  }, [files, onlyPath]);

  const sections = useMemo(
    () => visibleFiles.map((file) => ({ file, fileRows: sliceFileRows(rows, file), blocks: groupHunks(sliceFileRows(rows, file)) })),
    [visibleFiles, rows],
  );

  const commentsByFile = useMemo(() => {
    const map = new Map<string, InlineReviewComment[]>();
    for (const comment of comments ?? []) {
      const list = map.get(comment.path);
      if (list) list.push(comment);
      else map.set(comment.path, [comment]);
    }
    return map;
  }, [comments]);

  const toggleFile = useCallback((path: string) => {
    setCollapsedFiles((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const toggleHunk = useCallback((key: string) => {
    setCollapsedHunks((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleReviewed = useCallback(
    (path: string, reviewed: boolean) => {
      if (!reviewedPaths) {
        setInternalReviewed((previous) => {
          const next = new Set(previous);
          if (reviewed) next.add(path);
          else next.delete(path);
          return next;
        });
      }
      onToggleReviewed?.(path, reviewed);
    },
    [onToggleReviewed, reviewedPaths],
  );

  const measure = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    if (wrapLines) {
      setMaxScrollPx(0);
      setTrackWidthPx(body.clientWidth);
      setScrollLeft(0);
      return;
    }
    let maxExtra = 0;
    const cells = body.querySelectorAll<HTMLElement>('[data-diff-text-cell]');
    cells.forEach((cell) => {
      const extra = cell.scrollWidth - cell.clientWidth;
      if (extra > maxExtra) maxExtra = extra;
    });
    const nextMax = Math.ceil(maxExtra);
    setMaxScrollPx(nextMax);
    setTrackWidthPx(body.clientWidth);
    setScrollLeft((previous) => {
      const clamped = Math.max(0, Math.min(nextMax, previous));
      return clamped === previous ? previous : clamped;
    });
  }, [wrapLines]);

  useLayoutEffect(() => {
    measure();
  }, [measure, sections, collapsedFiles, collapsedHunks]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(body);
    return () => observer.disconnect();
  }, [measure]);

  useEffect(() => {
    if (!scrollToPath || onlyPath) return;
    if (lastScrolledPath.current === scrollToPath) return;
    lastScrolledPath.current = scrollToPath;
    const node = sectionRefs.current.get(scrollToPath);
    if (node) node.scrollIntoView({ block: 'start' });
  }, [scrollToPath, onlyPath, sections]);

  const contentStyle = { '--diff-file-scroll-left': `${scrollLeft}px` } as CSSProperties;
  let displayIndex = 0;

  return (
    <div
      className={`relative flex h-full min-w-0 flex-col overflow-hidden text-body-small ${spacedFileBlocks ? 'bg-default' : 'bg-muted'}`}
      data-testid="diff-surface-v4"
      data-selection-boundary="diff-content"
      data-selectable="true"
      data-select-all-scope=""
      data-text-selection-mode="custom"
      data-wrap={wrapLines ? 'on' : 'off'}
      tabIndex={-1}
    >
      <div
        ref={bodyRef}
        className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
        data-testid="diff-viewport-proxy"
      >
        <div className="diff-viewport-content-layer" data-testid="diff-viewport-content-layer" style={contentStyle}>
          {sections.length === 0 && (
            <div className="px-3 py-4 text-muted" data-testid="diff-no-file-changes">
              No files changed
            </div>
          )}
          {sections.map(({ file, fileRows, blocks }) => {
            const fileCollapsed = collapsedFiles.has(file.path);
            const fileComments = commentsByFile.get(file.path) ?? [];
            const tailComments = fileComments.filter((comment) => !fileRows.some((row) => commentMatchesRow(comment, row)));
            return (
              <div
                key={file.path}
                data-file-path={file.path}
                ref={(node) => {
                  if (node) sectionRefs.current.set(file.path, node);
                  else sectionRefs.current.delete(file.path);
                }}
              >
                <div
                  className="diff-sticky-file-header"
                  data-testid="diff-sticky-file-header"
                  data-file-path={file.path}
                  style={{ position: 'sticky', top: 0, zIndex: 20 }}
                >
                  <div
                    className={
                      fileCollapsed
                        ? 'relative flex items-center border border-muted border-t-transparent bg-muted overflow-hidden'
                        : 'border-b border-b-[color:var(--border-color-muted)] bg-default'
                    }
                  >
                    <DiffFileHeader
                      file={file}
                      collapsed={fileCollapsed}
                      onToggleCollapsed={() => toggleFile(file.path)}
                      reviewed={reviewedSet.has(file.path)}
                      onReviewedChange={(checked) => toggleReviewed(file.path, checked)}
                    />
                  </div>
                </div>
                {!fileCollapsed && (
                  <div className="diff-content">
                    {blocks.length === 0 ? (
                      <div className="px-3 py-2 text-body-ui leading-body-ui text-muted">No diff content.</div>
                    ) : (
                      blocks.map((block, blockIndex) => {
                        const hunkKey = `${file.path}:${block.header.row_index}`;
                        const hunkCollapsed = collapsedHunks.has(hunkKey);
                        const blockStart = displayIndex;
                        displayIndex += 1 + (hunkCollapsed ? 0 : block.lines.length);
                        const renderAfterRow = (row: DiffRow): ReactNode => {
                          if (row.kind !== 'code_line') return null;
                          const matched = fileComments.filter((comment) => commentMatchesRow(comment, row));
                          if (matched.length === 0) return null;
                          return (
                            <div className="px-3 py-2">
                              {matched.map((comment) => (
                                <InlineCommentCard
                                  key={comment.id}
                                  comment={comment}
                                  onReply={onCommentReply}
                                  onResolveToggle={onCommentResolveToggle}
                                  onDelete={onCommentDelete}
                                />
                              ))}
                            </div>
                          );
                        };
                        return (
                          <DiffHunkView
                            key={hunkKey}
                            header={block.header.text}
                            headerRowIndex={block.header.row_index}
                            rows={block.lines}
                            filePath={file.path}
                            collapsed={hunkCollapsed}
                            onToggleCollapse={() => toggleHunk(hunkKey)}
                            displayIndexStart={blockStart}
                            isLastDisplayItem={blockIndex === blocks.length - 1}
                            renderAfterRow={renderAfterRow}
                          />
                        );
                      })
                    )}
                    {tailComments.length > 0 && (
                      <div className="px-3 py-2">
                        {tailComments.map((comment) => (
                          <InlineCommentCard
                            key={comment.id}
                            comment={comment}
                            onReply={onCommentReply}
                            onResolveToggle={onCommentResolveToggle}
                            onDelete={onCommentDelete}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {!wrapLines && maxScrollPx > 0 && (
        <DiffHorizontalScrollbar
          visible={maxScrollPx > 0 && trackWidthPx > 0}
          maxScrollPx={maxScrollPx}
          trackWidthPx={trackWidthPx}
          scrollLeftPx={scrollLeft}
          label={`Scroll ${scrollToPath ?? visibleFiles[0]?.path ?? 'diff'} horizontally`}
          onScrollLeftChange={setScrollLeft}
        />
      )}
    </div>
  );
}
