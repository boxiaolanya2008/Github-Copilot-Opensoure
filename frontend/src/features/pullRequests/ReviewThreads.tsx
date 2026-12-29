import { useState, type FormEvent } from 'react';
import type { PullRequestComment } from '@shared/domain/pullRequests';
import { cx, timeAgo } from '@/lib/utils';
import { PullRequestAvatar } from './PullRequestStatus';

export interface PullRequestReviewThread {
  key: string;
  path: string;
  line: number | null;
  comments: PullRequestComment[];
  resolved: boolean;
}

export function groupReviewThreads(comments: PullRequestComment[]): PullRequestReviewThread[] {
  const threads = new Map<string, PullRequestReviewThread>();
  for (const comment of comments) {
    if (!comment.path) continue;
    const key = `${comment.path}:${comment.line ?? 'file'}`;
    let thread = threads.get(key);
    if (!thread) {
      thread = { key, path: comment.path, line: comment.line, comments: [], resolved: true };
      threads.set(key, thread);
    }
    thread.comments.push(comment);
    if (!comment.resolved) thread.resolved = false;
  }
  return [...threads.values()];
}

interface ReviewThreadCardProps {
  thread: PullRequestReviewThread;
  onSetResolved: (thread: PullRequestReviewThread, resolved: boolean) => Promise<boolean>;
  onReply: (thread: PullRequestReviewThread, body: string) => Promise<boolean>;
}

export function ReviewThreadCard({ thread, onSetResolved, onReply }: ReviewThreadCardProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [pending, setPending] = useState<'resolve' | 'reply' | null>(null);

  const handleToggleResolved = async () => {
    setPending('resolve');
    await onSetResolved(thread, !thread.resolved);
    setPending(null);
  };

  const handleSubmitReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!replyBody.trim()) {
      setReplyError('Reply cannot be empty.');
      return;
    }
    setReplyError(null);
    setPending('reply');
    const ok = await onReply(thread, replyBody.trim());
    setPending(null);
    if (ok) {
      setReplyBody('');
      setReplyOpen(false);
    }
  };

  return (
    <article className={cx('pr-thread', thread.resolved && 'is-resolved')}>
      <header className="pr-thread__header">
        <span className="pr-thread__location mono">
          {thread.path}
          {thread.line !== null ? `:${thread.line}` : ''}
        </span>
        <span className={cx('pr-thread__status', thread.resolved ? 'is-resolved' : 'is-unresolved')}>
          {thread.resolved ? 'Resolved' : 'Unresolved'}
        </span>
        <div className="pr-thread__actions">
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            onClick={() => void handleToggleResolved()}
            disabled={pending !== null}
          >
            {pending === 'resolve' ? 'Saving…' : thread.resolved ? 'Unresolve' : 'Resolve'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--sm ui-btn--ghost"
            onClick={() => setReplyOpen((open) => !open)}
            aria-expanded={replyOpen}
          >
            Reply
          </button>
        </div>
      </header>
      <div className="pr-thread__comments">
        {thread.comments.map((comment) => (
          <div className="pr-thread__comment" key={comment.id}>
            <div className="pr-comment-meta">
              <PullRequestAvatar login={comment.author} size={20} />
              <strong>{comment.author}</strong>
              <span>commented {timeAgo(comment.createdAt)}</span>
              {comment.resolved && <span className="pr-thread__resolved-tag">Resolved</span>}
            </div>
            <p className="pr-comment-body">{comment.body}</p>
          </div>
        ))}
      </div>
      {replyOpen && (
        <form className="pr-thread__reply" onSubmit={handleSubmitReply}>
          <textarea
            className="ui-textarea"
            value={replyBody}
            onChange={(event) => setReplyBody(event.target.value)}
            placeholder="Reply to this thread…"
            aria-label="Reply to thread"
          />
          {replyError && <div className="ui-banner ui-banner--danger">{replyError}</div>}
          <div className="pr-form-actions">
            <button type="button" className="ui-btn" onClick={() => setReplyOpen(false)} disabled={pending === 'reply'}>
              Cancel
            </button>
            <button
              type="submit"
              className="ui-btn ui-btn--primary"
              disabled={pending === 'reply' || !replyBody.trim()}
            >
              {pending === 'reply' ? 'Posting…' : 'Reply'}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
