import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { PullRequestDetail, PullRequestReviewVerdict } from '@shared/domain/pullRequests';
import { reviewVerdictLabel } from '@shared/domain/pullRequests';
import { cx, timeAgo } from '@/lib/utils';
import { PullRequestAvatar } from './PullRequestStatus';
import { ReviewThreadCard, groupReviewThreads, type PullRequestReviewThread } from './ReviewThreads';

interface PullRequestConversationProps {
  detail: PullRequestDetail;
  busy: string | null;
  onSaveDescription: (body: string) => Promise<boolean>;
  onAddComment: (body: string) => Promise<boolean>;
  onSubmitReview: (verdict: PullRequestReviewVerdict, body: string) => Promise<boolean>;
  onSetThreadResolved: (thread: PullRequestReviewThread, resolved: boolean) => Promise<boolean>;
  onReplyThread: (thread: PullRequestReviewThread, body: string) => Promise<boolean>;
}

interface TimelineEntry {
  key: string;
  kind: 'review' | 'comment';
  author: string;
  timestamp: string;
  body: string;
  verdict?: PullRequestReviewVerdict;
}

const VERDICT_OPTIONS: Array<{ value: PullRequestReviewVerdict; label: string; hint: string }> = [
  { value: 'approve', label: 'Approve', hint: 'Submit feedback and approve merging these changes.' },
  { value: 'request_changes', label: 'Request changes', hint: 'Submit feedback that must be addressed before merging.' },
  { value: 'comment', label: 'Comment', hint: 'Submit general feedback without explicit approval.' },
];

export function PullRequestConversation({
  detail,
  busy,
  onSaveDescription,
  onAddComment,
  onSubmitReview,
  onSetThreadResolved,
  onReplyThread,
}: PullRequestConversationProps) {
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState(detail.body);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [reviewVerdict, setReviewVerdict] = useState<PullRequestReviewVerdict>('comment');
  const [reviewBody, setReviewBody] = useState('');

  useEffect(() => {
    if (!editingDescription) setDescriptionDraft(detail.body);
  }, [detail.body, editingDescription]);

  const timeline = useMemo<TimelineEntry[]>(() => {
    const entries: TimelineEntry[] = [
      ...detail.reviews.map((review) => ({
        key: review.id,
        kind: 'review' as const,
        author: review.author,
        timestamp: review.submittedAt,
        body: review.body,
        verdict: review.verdict,
      })),
      ...detail.comments
        .filter((comment) => comment.path === null)
        .map((comment) => ({
          key: comment.id,
          kind: 'comment' as const,
          author: comment.author,
          timestamp: comment.createdAt,
          body: comment.body,
        })),
    ];
    return entries.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }, [detail.reviews, detail.comments]);

  const threads = useMemo(() => groupReviewThreads(detail.comments), [detail.comments]);
  const unresolvedThreads = threads.filter((thread) => !thread.resolved).length;
  const isBusy = busy !== null;
  const selectedVerdict = VERDICT_OPTIONS.find((option) => option.value === reviewVerdict) ?? VERDICT_OPTIONS[2];

  const handleSaveDescription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await onSaveDescription(descriptionDraft);
    if (ok) setEditingDescription(false);
  };

  const handleSubmitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!commentDraft.trim()) {
      setCommentError('Comment body cannot be empty.');
      return;
    }
    setCommentError(null);
    const ok = await onAddComment(commentDraft.trim());
    if (ok) setCommentDraft('');
  };

  const handleSubmitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await onSubmitReview(reviewVerdict, reviewBody.trim());
    if (ok) {
      setReviewBody('');
      setReviewVerdict('comment');
    }
  };

  return (
    <div className="stack">
      <section className="pr-panel">
        <header className="pr-panel__header">
          <span>Description</span>
          {!editingDescription && (
            <button
              type="button"
              className="ui-btn ui-btn--sm"
              onClick={() => setEditingDescription(true)}
              disabled={isBusy}
            >
              Edit description
            </button>
          )}
        </header>
        <div className="pr-panel__body">
          {editingDescription ? (
            <form className="ui-field" onSubmit={handleSaveDescription}>
              <textarea
                className="ui-textarea"
                value={descriptionDraft}
                onChange={(event) => setDescriptionDraft(event.target.value)}
                placeholder="Add a description…"
                aria-label="Pull request description"
              />
              <div className="pr-form-actions">
                <button
                  type="button"
                  className="ui-btn"
                  onClick={() => {
                    setDescriptionDraft(detail.body);
                    setEditingDescription(false);
                  }}
                  disabled={isBusy}
                >
                  Cancel
                </button>
                <button type="submit" className="ui-btn ui-btn--primary" disabled={isBusy}>
                  {busy === 'description' ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          ) : detail.body.trim() ? (
            <p className="pr-description">{detail.body}</p>
          ) : (
            <p className="muted">No description provided.</p>
          )}
        </div>
      </section>

      <section className="pr-panel">
        <header className="pr-panel__header">
          <span>
            Conversation <span className="pr-panel__count">{timeline.length}</span>
          </span>
        </header>
        <div className="pr-panel__body stack">
          {timeline.length === 0 ? (
            <p className="muted">No activity yet.</p>
          ) : (
            <ol className="pr-timeline">
              {timeline.map((entry) => (
                <li className="pr-timeline-item" key={`${entry.kind}-${entry.key}`}>
                  <PullRequestAvatar login={entry.author} size={28} />
                  <div className="pr-timeline-body">
                    <div className="pr-timeline-head">
                      <strong>{entry.author}</strong>
                      {entry.kind === 'review' && entry.verdict && (
                        <span className={cx('ui-badge', `pr-verdict-badge pr-verdict-badge--${entry.verdict}`)}>
                          {reviewVerdictLabel(entry.verdict)}
                        </span>
                      )}
                      <span>
                        {entry.kind === 'review' ? 'reviewed' : 'commented'} {timeAgo(entry.timestamp)}
                      </span>
                    </div>
                    <div className="pr-timeline-content">
                      {entry.body.trim() ? entry.body : <span className="muted">No comment provided.</span>}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <form className="pr-composer" onSubmit={handleSubmitComment}>
            <textarea
              className="ui-textarea"
              value={commentDraft}
              onChange={(event) => setCommentDraft(event.target.value)}
              placeholder="Leave a comment…"
              aria-label="Comment body"
            />
            {commentError && (
              <div className="ui-banner ui-banner--danger" role="alert">
                {commentError}
              </div>
            )}
            <div className="pr-form-actions">
              <button type="submit" className="ui-btn ui-btn--primary" disabled={isBusy || !commentDraft.trim()}>
                {busy === 'comment' ? 'Posting…' : 'Comment'}
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="pr-panel">
        <header className="pr-panel__header">
          <span>Review threads</span>
          <span className="pr-panel__count">
            {unresolvedThreads > 0 ? `${unresolvedThreads} unresolved` : 'Nothing unresolved'}
          </span>
        </header>
        <div className="pr-panel__body stack">
          {threads.length === 0 ? (
            <p className="muted">No review comments yet.</p>
          ) : (
            threads.map((thread) => (
              <ReviewThreadCard
                key={thread.key}
                thread={thread}
                onSetResolved={onSetThreadResolved}
                onReply={onReplyThread}
              />
            ))
          )}
        </div>
      </section>

      {detail.state === 'open' && (
        <section className="pr-panel">
          <header className="pr-panel__header">
            <span>Submit review</span>
          </header>
          <div className="pr-panel__body">
            <form className="pr-composer" onSubmit={handleSubmitReview}>
              <div className="pr-verdict-group" role="group" aria-label="Review verdict">
                {VERDICT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={cx('pr-verdict-option', reviewVerdict === option.value && 'is-selected')}
                    aria-pressed={reviewVerdict === option.value}
                    onClick={() => setReviewVerdict(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="ui-field-hint">{selectedVerdict.hint}</p>
              <textarea
                className="ui-textarea"
                value={reviewBody}
                onChange={(event) => setReviewBody(event.target.value)}
                placeholder="Leave a review…"
                aria-label="Review body"
              />
              <div className="pr-form-actions">
                <button type="submit" className="ui-btn ui-btn--primary" disabled={isBusy}>
                  {busy === 'review' ? 'Submitting…' : 'Submit review'}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
