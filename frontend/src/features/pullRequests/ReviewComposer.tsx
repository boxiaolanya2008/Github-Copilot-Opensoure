import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui';
import type { PullRequestDetail, PullRequestReviewVerdict } from '@shared/domain/pullRequests';
import { submitPullRequestReview } from './api';
import { cacheDetail, errorMessage, loadPullRequestDetail, usePullRequestsState } from './store';

interface ReviewComposerProps {
  pullRequest: PullRequestDetail;
}

const VERDICT_OPTIONS: Array<{ value: PullRequestReviewVerdict; label: string; description: string }> = [
  { value: 'COMMENT', label: 'Comment', description: 'Submit general feedback without explicit approval.' },
  { value: 'APPROVE', label: 'Approve', description: 'Submit feedback and approve merging these changes.' },
  { value: 'REQUEST_CHANGES', label: 'Request changes', description: 'Submit feedback that must be addressed before merging.' },
];

export function ReviewComposer({ pullRequest }: ReviewComposerProps) {
  const state = usePullRequestsState();
  const [verdict, setVerdict] = useState<PullRequestReviewVerdict>('COMMENT');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pending = state.pendingAction === 'review';

  const closed = pullRequest.state === 'merged' || pullRequest.state === 'closed';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    if (verdict === 'COMMENT' && !body.trim()) {
      setError('Write a comment before submitting.');
      return;
    }
    setError(null);
    try {
      const updated = await submitPullRequestReview(
        { owner: pullRequest.owner, repo: pullRequest.repo, number: pullRequest.number },
        { verdict, body: body.trim() },
      );
      cacheDetail(updated);
      setBody('');
      setVerdict('COMMENT');
      void loadPullRequestDetail({ owner: pullRequest.owner, repo: pullRequest.repo, number: pullRequest.number });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (closed) {
    return (
      <div className="rounded-large border border-muted bg-default px-3 py-2.5 text-body-small text-muted">
        {pullRequest.state === 'merged' ? 'This pull request has been merged.' : 'This pull request is closed.'}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="overflow-hidden rounded-large border border-muted bg-default">
      <div className="p-3">
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Leave a comment on this pull request..."
          aria-label="Review body"
          rows={5}
          className="w-full resize-y rounded-medium border border-muted bg-default px-3 py-2 text-body-ui text-default outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-muted px-3 py-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-body-small text-muted">
          <span className="shrink-0">Review decision</span>
          <select
            value={verdict}
            onChange={(event) => setVerdict(event.target.value as PullRequestReviewVerdict)}
            aria-label="Review decision"
            className="h-7 min-w-0 rounded-medium border border-muted bg-muted px-2 text-body-small text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          >
            {VERDICT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button variant="primary" size="small" type="submit" disabled={pending}>
          Submit review
        </Button>
      </div>
      {error ? <p className="border-t border-muted px-3 py-2 text-body-small text-danger">{error}</p> : null}
    </form>
  );
}

export default ReviewComposer;
