import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DiffComment, DiffHunk, DiffLine } from '@shared/domain/git';
import { cx } from '@/lib/utils';
import { InlineCommentCard, InlineCommentComposer } from './InlineCommentCard';

const CONTEXT_FOLD_THRESHOLD = 3;

export interface DiffHunkViewProps {
  hunk: DiffHunk;
  hunkIndex?: number;
  path?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  comments?: DiffComment[];
  wrapLines?: boolean;
  foldContext?: boolean;
  onAddComment?: (line: number, side: 'old' | 'new', body: string) => void;
  onResolveComment?: (commentId: string) => void;
  onDeleteComment?: (commentId: string) => void;
}

interface ContextLayout {
  leading: number;
  trailingStart: number;
  hasChange: boolean;
}

interface ActiveCommentTarget {
  side: 'old' | 'new';
  line: number;
}

function analyzeContext(lines: DiffLine[]): ContextLayout {
  const firstChange = lines.findIndex((line) => line.type !== 'ctx');
  if (firstChange === -1) return { leading: 0, trailingStart: lines.length, hasChange: false };
  let lastChange = lines.length - 1;
  while (lastChange > firstChange && lines[lastChange].type === 'ctx') lastChange -= 1;
  return { leading: firstChange, trailingStart: lastChange + 1, hasChange: true };
}

function commentAnchor(line: DiffLine): ActiveCommentTarget | null {
  if (line.type === 'del' && line.oldNumber !== undefined) return { side: 'old', line: line.oldNumber };
  if (line.newNumber !== undefined) return { side: 'new', line: line.newNumber };
  if (line.oldNumber !== undefined) return { side: 'old', line: line.oldNumber };
  return null;
}

function signFor(line: DiffLine): string {
  if (line.type === 'add') return '+';
  if (line.type === 'del') return '-';
  return ' ';
}

export function DiffHunkView({
  hunk,
  hunkIndex,
  path,
  collapsed,
  onToggleCollapse,
  comments,
  wrapLines = false,
  foldContext = true,
  onAddComment,
  onResolveComment,
  onDeleteComment,
}: DiffHunkViewProps) {
  const [innerCollapsed, setInnerCollapsed] = useState(false);
  const [leadingExpanded, setLeadingExpanded] = useState(false);
  const [trailingExpanded, setTrailingExpanded] = useState(false);
  const [activeTarget, setActiveTarget] = useState<ActiveCommentTarget | null>(null);

  const isCollapsed = collapsed ?? innerCollapsed;
  const lines = hunk.lines;

  useEffect(() => {
    setLeadingExpanded(false);
    setTrailingExpanded(false);
    setActiveTarget(null);
  }, [hunk]);

  const layout = useMemo(() => analyzeContext(lines), [lines]);

  const commentsByAnchor = useMemo(() => {
    const map = new Map<string, DiffComment[]>();
    for (const comment of comments ?? []) {
      const key = `${comment.side}:${comment.line}`;
      const bucket = map.get(key);
      if (bucket) bucket.push(comment);
      else map.set(key, [comment]);
    }
    return map;
  }, [comments]);

  const leadingCount = layout.leading;
  const trailingCount = lines.length - layout.trailingStart;
  const foldLeading = foldContext && layout.hasChange && leadingCount > CONTEXT_FOLD_THRESHOLD && !leadingExpanded;
  const foldTrailing = foldContext && layout.hasChange && trailingCount > CONTEXT_FOLD_THRESHOLD && !trailingExpanded;

  const toggle = () => {
    if (onToggleCollapse) onToggleCollapse();
    else setInnerCollapsed((value) => !value);
  };

  const rows: ReactNode[] = [];

  if (!isCollapsed) {
    for (let index = 0; index < lines.length; index += 1) {
      if (foldLeading && index === 0) {
        rows.push(
          <div className="diff-row diff-row-hunk-notice" key={`fold-leading-${hunkIndex ?? 0}`}>
            <button type="button" className="diff-fold-button" onClick={() => setLeadingExpanded(true)}>
              ⋯ {leadingCount} unmodified lines — click to expand
            </button>
          </div>,
        );
        index = layout.leading - 1;
        continue;
      }
      if (foldTrailing && index === layout.trailingStart) {
        rows.push(
          <div className="diff-row diff-row-hunk-notice" key={`fold-trailing-${hunkIndex ?? 0}`}>
            <button type="button" className="diff-fold-button" onClick={() => setTrailingExpanded(true)}>
              ⋯ {trailingCount} unmodified lines — click to expand
            </button>
          </div>,
        );
        break;
      }

      const line = lines[index];
      const anchor = commentAnchor(line);
      const anchorKey = anchor ? `${anchor.side}:${anchor.line}` : null;
      const lineComments = anchorKey ? commentsByAnchor.get(anchorKey) ?? [] : [];
      const isActive = Boolean(anchor && activeTarget && anchor.side === activeTarget.side && anchor.line === activeTarget.line);
      const oldNumber = line.oldNumber ?? '';
      const newNumber = line.newNumber ?? '';
      const preserveSpace = line.text.length === 0;

      rows.push(
        <div
          key={`line-${index}`}
          className={cx('diff-row', `diff-row-${line.type}`, wrapLines && 'diff-row-wrapped', isActive && 'diff-row-selected')}
          data-side={anchor?.side}
          data-line={anchor?.line}
        >
          <span className="diff-cell diff-cell-old">{oldNumber}</span>
          <span className="diff-cell diff-cell-new">{newNumber}</span>
          <span className="diff-cell diff-cell-sign" aria-hidden="true">
            {signFor(line)}
          </span>
          <span className="diff-cell diff-cell-text">
            <span className="diff-line-text">{preserveSpace ? '\u00a0' : line.text}</span>
            {anchor && onAddComment && (
              <button
                type="button"
                className="diff-line-comment-button"
                title={`Add comment on ${anchor.side === 'old' ? 'old' : 'new'} line ${anchor.line}`}
                aria-label={`Add comment on ${anchor.side === 'old' ? 'old' : 'new'} line ${anchor.line}`}
                onClick={() => setActiveTarget(isActive ? null : anchor)}
              >
                +
              </button>
            )}
          </span>
        </div>,
      );

      if (lineComments.length > 0) {
        rows.push(
          <div className="diff-comment-row" key={`comments-${index}`}>
            {lineComments.map((comment) => (
              <InlineCommentCard
                key={comment.id}
                comment={comment}
                onResolve={onResolveComment}
                onDelete={onDeleteComment}
              />
            ))}
          </div>,
        );
      }

      if (isActive && anchor && onAddComment) {
        rows.push(
          <div className="diff-comment-row" key={`composer-${index}`}>
            <InlineCommentComposer
              line={anchor.line}
              side={anchor.side}
              path={path}
              onSubmit={(body) => {
                onAddComment(anchor.line, anchor.side, body);
                setActiveTarget(null);
              }}
              onCancel={() => setActiveTarget(null)}
            />
          </div>,
        );
      }
    }
  }

  return (
    <section className="diff-hunk" data-hunk-index={hunkIndex} aria-label={hunk.header}>
      <div className="diff-row diff-row-hunk">
        <button
          type="button"
          className="diff-hunk-toggle"
          onClick={toggle}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? `Expand ${hunk.header}` : `Collapse ${hunk.header}`}
        >
          {isCollapsed ? '▸' : '▾'}
        </button>
        <span className="diff-cell diff-cell-hunk">{hunk.header}</span>
        {isCollapsed && <span className="diff-hunk-collapsed-hint">{lines.length} lines hidden</span>}
      </div>
      {rows}
    </section>
  );
}
