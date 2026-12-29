import { useState } from 'react';
import type { InlineReviewComment } from '@shared/domain/git';

export function formatCommentTime(value: string, now = Date.now()): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.floor((now - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

export interface InlineCommentCardProps {
  comment: InlineReviewComment;
  isResolved?: boolean;
  onReply?: (comment: InlineReviewComment, body: string) => void;
  onResolveToggle?: (comment: InlineReviewComment, resolved: boolean) => void;
  onDelete?: (comment: InlineReviewComment) => void;
  className?: string;
}

export function InlineCommentCard({ comment, isResolved, onReply, onResolveToggle, onDelete, className }: InlineCommentCardProps) {
  const resolved = isResolved ?? comment.resolved ?? false;
  const replyCount = comment.replies?.length ?? 0;
  const [replyOpen, setReplyOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const canReply = typeof onReply === 'function';
  const showFooter = canReply || typeof onResolveToggle === 'function' || typeof onDelete === 'function';

  const submitReply = () => {
    const body = draft.trim();
    if (!body) return;
    onReply?.(comment, body);
    setDraft('');
    setReplyOpen(false);
  };

  return (
    <div
      className={['rounded-large border border-default bg-default', className].filter(Boolean).join(' ')}
      data-comment-id={comment.id}
      data-comment-kind="review_comment"
      data-review-comment-id={comment.id}
      data-testid={`comment-thread-review_comment-${comment.id}`}
    >
      <div className="flex items-center gap-2 bg-muted px-4 py-2 rounded-t-large border-b border-muted">
        <span className="min-w-0 flex-1 truncate font-mono text-body-small text-muted">{comment.path || 'Review comment'}</span>
        {comment.outdated && <span className="inline-flex items-center rounded-full px-1.5 text-caption text-muted">Outdated</span>}
        {resolved && (
          <span className="inline-flex items-center gap-1">
            <span className="text-body-small text-muted">Resolved</span>
          </span>
        )}
      </div>
      <div className="group/roothdr px-4 pt-3 pb-3" data-selectable="true">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body-ui font-medium text-default">{comment.author}</span>
          {comment.isBot && <span className="inline-flex items-center rounded-full px-1.5 text-caption text-muted">Bot</span>}
          <span className="text-body-small text-muted">{formatCommentTime(comment.createdAt)}</span>
        </div>
        <div className="mt-1 whitespace-pre-wrap text-body-ui text-default" data-comment-body="true">
          {comment.body}
        </div>
      </div>
      {replyCount > 0 && (
        <div className="border-t border-muted">
          {(comment.replies ?? []).map((reply) => (
            <div key={reply.id} className="border-b border-muted px-4 py-2 last:border-b-0" data-reply-id={reply.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-body-ui font-medium text-default">{reply.author}</span>
                <span className="text-body-small text-muted">{formatCommentTime(reply.createdAt)}</span>
              </div>
              <div className="mt-1 whitespace-pre-wrap text-body-ui text-default">{reply.body}</div>
            </div>
          ))}
        </div>
      )}
      {showFooter && (
        <div className="flex items-center gap-2 border-t border-muted px-4 py-2 rounded-b-large">
          {canReply && (
            <button
              type="button"
              className="inline-flex h-7 items-center rounded-medium px-2 text-body-small text-default hover:bg-control-transparent-hover"
              onClick={() => setReplyOpen((open) => !open)}
            >
              Reply
            </button>
          )}
          <span className="flex-1" />
          {onDelete && (
            <button
              type="button"
              className="inline-flex h-7 items-center rounded-medium px-2 text-body-small text-danger hover:bg-control-transparent-hover"
              onClick={() => onDelete(comment)}
            >
              Delete
            </button>
          )}
          {onResolveToggle && (
            <button
              type="button"
              className="inline-flex h-7 items-center rounded-medium px-2 text-body-small text-default hover:bg-control-transparent-hover"
              onClick={() => onResolveToggle(comment, !resolved)}
            >
              {resolved ? 'Unresolve' : 'Resolve'}
            </button>
          )}
        </div>
      )}
      {replyOpen && canReply && (
        <div className="border-t border-muted px-4 py-2">
          <textarea
            className="min-h-16 w-full resize-y rounded-medium border border-default bg-default px-2 py-1 text-body-ui text-default"
            aria-label={`Reply to ${comment.author}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              className="inline-flex h-7 items-center rounded-medium px-2 text-body-small text-default hover:bg-control-transparent-hover"
              onClick={() => {
                setReplyOpen(false);
                setDraft('');
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="inline-flex h-7 items-center rounded-medium px-2 text-body-small text-default hover:bg-control-transparent-hover"
              disabled={!draft.trim()}
              onClick={submitReply}
            >
              Reply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
