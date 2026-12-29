import { useState } from 'react';
import { MarkdownView } from './MarkdownView';

export interface CommentAuthor {
  login: string;
  name?: string | null;
  avatarUrl?: string | null;
}

export interface ThreadComment {
  id: string;
  author: CommentAuthor;
  body: string;
  createdAt?: string;
}

export interface CommentThreadProps {
  id: string;
  comments: ThreadComment[];
  resolved?: boolean;
  title?: string;
  anchorText?: string;
  className?: string;
  onResolve?: (id: string) => void;
  onReopen?: (id: string) => void;
  onDelete?: (commentId: string) => void;
  onReply?: (id: string, body: string) => void | Promise<void>;
}

function Avatar({ author, size = 20 }: { author: CommentAuthor; size?: number }) {
  const label = author.name ?? author.login;
  if (author.avatarUrl) {
    return (
      <img
        src={author.avatarUrl}
        alt={label}
        width={size}
        height={size}
        className="shrink-0 rounded-full"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-muted text-caption text-muted"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {label.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function CommentThread({
  id,
  comments,
  resolved = false,
  title,
  anchorText,
  className,
  onResolve,
  onReopen,
  onDelete,
  onReply,
}: CommentThreadProps) {
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastComment = comments[comments.length - 1];

  const submitReply = async () => {
    const body = replyText.trim();
    if (!body || submitting || !onReply) return;
    setSubmitting(true);
    try {
      await onReply(id, body);
      setReplyText('');
      setReplying(false);
    } finally {
      setSubmitting(false);
    }
  };

  const actionClass =
    'inline-flex items-center justify-center rounded-small px-2 py-1 text-caption text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

  return (
    <div
      className={`rounded-large border border-muted bg-default ${className ?? ''}`}
      data-review-thread=""
      data-review-comment-id={id}
      data-markdown-comment-id={id}
    >
      <div className="flex items-center gap-2 border-b border-muted px-4 py-2">
        <span className="text-body-small font-semibold text-default">{resolved ? 'Resolved' : title ?? 'Thread'}</span>
        {anchorText ? <span className="min-w-0 truncate text-caption text-muted">{anchorText}</span> : null}
        <span className="flex-1" />
        {onReply ? (
          <button type="button" className={actionClass} aria-expanded={replying} onClick={() => setReplying((value) => !value)}>
            {replying ? 'Hide reply' : 'Reply'}
          </button>
        ) : null}
        {!resolved && onResolve ? (
          <button type="button" className={actionClass} onClick={() => onResolve(id)}>
            Mark as resolved
          </button>
        ) : null}
        {resolved && onReopen ? (
          <button type="button" className={actionClass} onClick={() => onReopen(id)}>
            Re-open
          </button>
        ) : null}
        {onDelete && lastComment ? (
          <div className="relative">
            <button
              type="button"
              aria-label="Comment options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className={actionClass}
              onClick={() => setMenuOpen((value) => !value)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <circle cx="3" cy="8" r="1.3" />
                <circle cx="8" cy="8" r="1.3" />
                <circle cx="13" cy="8" r="1.3" />
              </svg>
            </button>
            {menuOpen ? (
              <div role="menu" className="absolute right-0 z-overlay mt-1 min-w-32 rounded-medium border border-muted bg-default p-1 shadow-md">
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center rounded-small px-2 py-1.5 text-left text-body-small text-danger hover:bg-danger-muted"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(lastComment.id);
                  }}
                >
                  Delete
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div>
        {comments.map((comment, index) => (
          <div
            key={comment.id}
            data-comment-row=""
            className={`flex items-start gap-2 px-4 py-3${index > 0 ? ' border-t border-muted' : ''}`}
          >
            <div className="mt-0.5">
              <Avatar author={comment.author} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-body-small font-semibold text-default">{comment.author.name ?? comment.author.login}</span>
                {comment.createdAt ? <span className="text-caption text-muted">{comment.createdAt}</span> : null}
              </div>
              <MarkdownView content={comment.body} size="small" compact />
            </div>
          </div>
        ))}
      </div>

      {replying ? (
        <div className="shrink-0 rounded-b-large border-t border-muted bg-muted px-4 py-3" data-command-context="comment-composer">
          <div className="flex items-start gap-2">
            {lastComment ? <Avatar author={lastComment.author} size={18} /> : null}
            <div className="min-w-0 flex-1">
              <textarea
                value={replyText}
                onChange={(event) => setReplyText(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    event.preventDefault();
                    void submitReply();
                  }
                  if (event.key === 'Escape') setReplying(false);
                }}
                autoFocus
                rows={4}
                placeholder="Reply to this thread..."
                aria-label="Reply body"
                className="block w-full resize-none rounded-medium border border-default bg-default px-3 py-2 text-body-medium text-default outline-none focus-visible:border-accent-emphasis"
              />
              <div className="mt-2 flex items-center justify-end gap-1">
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => {
                    setReplyText('');
                    setReplying(false);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={replyText.trim().length === 0 || submitting}
                  onClick={() => void submitReply()}
                  className="inline-flex items-center justify-center rounded-small border border-muted bg-button-default-rest px-2.5 py-1 text-caption font-medium text-default hover:bg-button-default-hover disabled:pointer-events-none disabled:opacity-50"
                >
                  Reply
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default CommentThread;
