import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui';
import type { PullRequestComment, PullRequestReply } from '@shared/domain/pullRequests';
import { reviewStateLabel } from '@shared/domain/pullRequests';
import {
  addPullRequestComment,
  deletePullRequestComment,
  replyToPullRequestComment,
  resolvePullRequestThread,
  updatePullRequestComment,
} from './api';
import { errorMessage, loadPullRequestDetail, type PullRequestRef } from './store';

interface PullRequestCommentThreadProps {
  pullRequestRef: PullRequestRef;
  comment: PullRequestComment;
  viewerLogin: string;
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function AuthorLine({ comment }: { comment: Pick<PullRequestComment, 'author' | 'createdAt' | 'updatedAt' | 'reviewState'> }) {
  const name = comment.author.name || comment.author.login;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-caption text-muted">
      <span className="font-semibold text-default">{name}</span>
      {comment.reviewState ? (
        <span className="rounded-full border border-muted px-1.5 text-[11px] leading-4">{reviewStateLabel(comment.reviewState)}</span>
      ) : null}
      <span>{formatTimestamp(comment.createdAt)}</span>
      {comment.updatedAt ? <span>edited</span> : null}
    </div>
  );
}

export function PullRequestCommentThread({ pullRequestRef, comment, viewerLogin }: PullRequestCommentThreadProps) {
  const [replying, setReplying] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(comment.body);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOwner = comment.author.login === viewerLogin;
  const isReviewComment = comment.commentType === 'review_comment';

  const refresh = () => loadPullRequestDetail(pullRequestRef);

  const submitReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!replyDraft.trim() || busy) return;
    setBusy('reply');
    setError(null);
    try {
      await replyToPullRequestComment(pullRequestRef, comment.id, replyDraft.trim());
      setReplyDraft('');
      setReplying(false);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const saveEdit = async () => {
    if (!editDraft.trim() || busy) return;
    setBusy('edit');
    setError(null);
    try {
      await updatePullRequestComment(pullRequestRef, comment.id, editDraft.trim());
      setEditing(false);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const removeComment = async () => {
    if (busy) return;
    setBusy('delete');
    setError(null);
    try {
      await deletePullRequestComment(pullRequestRef, comment.id);
      setConfirmDelete(false);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const toggleResolved = async () => {
    if (busy) return;
    setBusy('resolve');
    setError(null);
    try {
      await resolvePullRequestThread(pullRequestRef, comment.id, !comment.resolved);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="rounded-medium border border-muted bg-default">
      <div className="flex items-start gap-2 border-b border-muted px-3 py-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <AuthorLine comment={comment} />
          {isReviewComment && comment.path ? (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-caption text-muted">
              <span className="truncate font-mono text-body-small">
                {comment.path}
                {comment.line !== undefined ? `:${comment.line}` : ''}
              </span>
              {comment.outdated ? (
                <span className="rounded-full border border-muted px-1.5 text-[11px] leading-4 text-attention">Outdated</span>
              ) : null}
              {comment.resolved ? (
                <span className="inline-flex items-center gap-1 text-body-small text-muted">
                  <span className="text-done">✓</span>
                  Resolved
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        {isReviewComment ? (
          <button
            type="button"
            onClick={() => void toggleResolved()}
            disabled={busy !== null}
            className="shrink-0 rounded-medium border border-muted px-2 py-0.5 text-caption text-default hover:bg-muted disabled:opacity-50"
          >
            {comment.resolved ? 'Unresolve' : 'Resolve'}
          </button>
        ) : null}
      </div>

      <div className="px-3 py-2">
        {editing ? (
          <div className="flex flex-col gap-2">
            <textarea
              value={editDraft}
              onChange={(event) => setEditDraft(event.target.value)}
              rows={4}
              className="w-full resize-y rounded-medium border border-muted bg-default px-2 py-1.5 text-body-ui text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setEditDraft(comment.body);
                }}
                className="h-7 rounded-medium border border-muted px-2.5 text-body-small text-default hover:bg-muted"
              >
                Cancel
              </button>
              <Button variant="primary" size="small" onClick={() => void saveEdit()} disabled={busy !== null}>
                Save
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words text-body-ui leading-body-ui text-default" data-selectable="true">
            {comment.body}
          </p>
        )}
      </div>

      {comment.replies && comment.replies.length > 0 ? (
        <div className="ml-4 border-l border-muted pl-3">
          {comment.replies.map((reply: PullRequestReply) => (
            <div key={reply.id} className="border-t border-muted px-3 py-2">
              <AuthorLine comment={{ author: reply.author, createdAt: reply.createdAt }} />
              <p className="mt-1 whitespace-pre-wrap break-words text-body-ui leading-body-ui text-default">{reply.body}</p>
            </div>
          ))}
        </div>
      ) : null}

      {error ? <p className="px-3 pb-2 text-body-small text-danger">{error}</p> : null}

      {replying ? (
        <form onSubmit={submitReply} className="border-t border-muted px-3 py-2">
          <textarea
            value={replyDraft}
            onChange={(event) => setReplyDraft(event.target.value)}
            placeholder="Reply to this thread..."
            aria-label="Reply"
            rows={3}
            autoFocus
            className="w-full resize-y rounded-medium border border-muted bg-default px-2 py-1.5 text-body-ui text-default outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setReplying(false);
                setReplyDraft('');
              }}
              className="h-7 rounded-medium border border-muted px-2.5 text-body-small text-default hover:bg-muted"
            >
              Cancel
            </button>
            <Button variant="primary" size="small" type="submit" disabled={!replyDraft.trim() || busy !== null}>
              Reply
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-1 border-t border-muted px-3 py-1.5">
          <button
            type="button"
            onClick={() => setReplying(true)}
            className="rounded-medium px-2 py-0.5 text-caption text-muted hover:bg-muted hover:text-default"
          >
            Reply
          </button>
          {isOwner ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setEditDraft(comment.body);
                }}
                className="rounded-medium px-2 py-0.5 text-caption text-muted hover:bg-muted hover:text-default"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="rounded-medium px-2 py-0.5 text-caption text-muted hover:bg-muted hover:text-danger"
              >
                Delete
              </button>
            </>
          ) : null}
        </div>
      )}

      {confirmDelete ? (
        <div className="border-t border-muted bg-muted px-3 py-2">
          <p className="text-body-small font-medium text-default">Delete comment?</p>
          <p className="mt-0.5 text-caption text-muted">This comment will be permanently deleted. This can't be undone.</p>
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-7 rounded-medium border border-muted px-2.5 text-body-small text-default hover:bg-default"
            >
              Cancel
            </button>
            <Button variant="danger" size="small" onClick={() => void removeComment()} disabled={busy !== null}>
              Delete
            </Button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function PullRequestCommentComposer({ pullRequestRef }: { pullRequestRef: PullRequestRef }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await addPullRequestComment(pullRequestRef, { body: draft.trim() });
      setDraft('');
      await loadPullRequestDetail(pullRequestRef);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-medium border border-muted bg-default p-3">
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Leave a comment"
        aria-label="Leave a comment"
        rows={3}
        className="w-full resize-y rounded-medium border border-muted bg-default px-2 py-1.5 text-body-ui text-default outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      />
      {error ? <p className="text-body-small text-danger">{error}</p> : null}
      <div className="flex items-center justify-end">
        <Button variant="primary" size="small" type="submit" disabled={!draft.trim() || busy}>
          Comment
        </Button>
      </div>
    </form>
  );
}

export default PullRequestCommentThread;
