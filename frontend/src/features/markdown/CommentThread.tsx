import { useState, type FormEvent } from 'react';
import type { CommentEntry, CommentThreadProps } from './types';
import { MarkdownView } from './MarkdownView';

function initialsOf(author: string): string {
  const parts = author.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatCommentTime(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function CommentItem({
  comment,
  onReply,
}: {
  comment: CommentEntry;
  onReply?: (commentId: string | null, body: string) => void;
}) {
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState('');

  const submitReply = (event: FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    onReply?.(comment.id, body);
    setDraft('');
    setReplying(false);
  };

  return (
    <div className="md-comment">
      <div className="md-comment-avatar" aria-hidden="true">
        {comment.avatarUrl ? <img src={comment.avatarUrl} alt="" /> : initialsOf(comment.author)}
      </div>
      <div className="md-comment-body">
        <div className="md-comment-header">
          <span className="md-comment-author">{comment.author}</span>
          {comment.createdAt ? (
            <time className="md-comment-time" dateTime={comment.createdAt}>
              {formatCommentTime(comment.createdAt)}
            </time>
          ) : null}
          {comment.resolved ? <span className="md-comment-resolved">Resolved</span> : null}
        </div>
        <div className="md-comment-content">
          <MarkdownView content={comment.body} />
        </div>
        {onReply ? (
          <div className="md-comment-actions">
            <button
              type="button"
              className="md-comment-action"
              onClick={() => setReplying((value) => !value)}
            >
              {replying ? 'Cancel' : 'Reply'}
            </button>
          </div>
        ) : null}
        {replying ? (
          <form className="md-comment-reply-form" onSubmit={submitReply}>
            <textarea
              className="md-comment-reply-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Write a reply…"
              rows={2}
            />
            <button type="submit" className="md-comment-reply-submit" disabled={!draft.trim()}>
              Reply
            </button>
          </form>
        ) : null}
        {comment.replies && comment.replies.length > 0 ? (
          <div className="md-comment-replies">
            {comment.replies.map((reply) => (
              <CommentItem key={reply.id} comment={reply} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CommentThread({ comments, resolved, className, onReply, onResolve }: CommentThreadProps) {
  return (
    <section
      className={className ? `md-comment-thread ${className}` : 'md-comment-thread'}
      aria-label="Comment thread"
      data-resolved={resolved ? 'true' : undefined}
    >
      {onResolve ? (
        <header className="md-comment-thread-header">
          <span className="md-comment-thread-title">
            {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
          </span>
          <button
            type="button"
            className="md-comment-resolve-toggle"
            onClick={() => onResolve(!resolved)}
          >
            {resolved ? 'Reopen thread' : 'Resolve thread'}
          </button>
        </header>
      ) : null}
      {comments.length === 0 ? (
        <p className="md-comment-empty">No comments yet.</p>
      ) : (
        <div className="md-comment-list">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} onReply={onReply} />
          ))}
        </div>
      )}
    </section>
  );
}
