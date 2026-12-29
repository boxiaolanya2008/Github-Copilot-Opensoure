import { useState, type KeyboardEvent } from 'react';
import type { DiffComment } from '@shared/domain/git';
import { cx, timeAgo } from '@/lib/utils';

export interface InlineCommentCardProps {
  comment: DiffComment;
  onResolve?: (commentId: string) => void;
  onDelete?: (commentId: string) => void;
}

export function InlineCommentCard({ comment, onResolve, onDelete }: InlineCommentCardProps) {
  const lineLabel = `${comment.path ? `${comment.path}:` : ''}${comment.side === 'old' ? '-' : '+'}${comment.line}`;
  return (
    <article className={cx('diff-comment-card', comment.resolved && 'is-resolved')} data-comment-id={comment.id}>
      <header className="diff-comment-header">
        <span className="diff-comment-avatar" aria-hidden="true">
          {comment.author.slice(0, 1).toUpperCase()}
        </span>
        <span className="diff-comment-author">{comment.author}</span>
        <span className="diff-comment-location" title={lineLabel}>
          {comment.side === 'old' ? 'old' : 'new'} line {comment.line}
        </span>
        <time className="diff-comment-time" dateTime={comment.createdAt}>
          {timeAgo(comment.createdAt)}
        </time>
        {comment.resolved && <span className="diff-comment-badge">Resolved</span>}
      </header>
      <p className="diff-comment-body">{comment.body}</p>
      {(onResolve || onDelete) && (
        <footer className="diff-comment-actions">
          {onResolve && (
            <button
              type="button"
              className="ui-btn ui-btn--sm ui-btn--ghost"
              onClick={() => onResolve(comment.id)}
            >
              {comment.resolved ? 'Reopen' : 'Resolve'}
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              className="ui-btn ui-btn--sm ui-btn--ghost diff-comment-delete"
              onClick={() => onDelete(comment.id)}
            >
              Delete
            </button>
          )}
        </footer>
      )}
    </article>
  );
}

export interface InlineCommentComposerProps {
  line: number;
  side?: 'old' | 'new';
  path?: string;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmit: (body: string) => void;
  onCancel?: () => void;
}

export function InlineCommentComposer({
  line,
  side = 'new',
  path,
  placeholder = 'Leave a comment on this line',
  autoFocus = true,
  onSubmit,
  onCancel,
}: InlineCommentComposerProps) {
  const [draft, setDraft] = useState('');
  const trimmed = draft.trim();

  const submit = () => {
    if (!trimmed) return;
    onSubmit(trimmed);
    setDraft('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancel?.();
    }
  };

  return (
    <div className="diff-comment-composer" data-side={side} data-line={line}>
      <div className="diff-comment-location">
        {path ? `${path}:` : ''}
        {side === 'old' ? '-' : '+'}
        {line}
      </div>
      <textarea
        className="diff-comment-textarea"
        rows={3}
        value={draft}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        aria-label={`Comment on line ${line}`}
      />
      <div className="diff-comment-composer-actions">
        <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" onClick={() => onCancel?.()}>
          Cancel
        </button>
        <button type="button" className="ui-btn ui-btn--sm ui-btn--primary" disabled={!trimmed} onClick={submit}>
          Comment
        </button>
      </div>
    </div>
  );
}
