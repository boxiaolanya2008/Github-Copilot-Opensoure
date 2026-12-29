import { useState, type FormEvent } from 'react';
import { Button, Dialog } from '@/components/ui';
import {
  pullRequestMergeBlockers,
  type PullRequestDetail,
  type PullRequestMergeMethod,
} from '@shared/domain/pullRequests';
import { mergePullRequest } from './api';
import { cacheDetail, errorMessage, loadPullRequestDetail, usePullRequestsState } from './store';

interface MergeDialogProps {
  pullRequest: PullRequestDetail;
  onClose: () => void;
}

const MERGE_METHODS: Array<{ value: PullRequestMergeMethod; label: string }> = [
  { value: 'merge', label: 'Create a merge commit' },
  { value: 'squash', label: 'Squash and merge' },
  { value: 'rebase', label: 'Rebase and merge' },
];

const BLOCKER_MESSAGES: Record<string, string> = {
  merge_conflicts: 'This branch has conflicts that must be resolved.',
  required_checks_failed: 'Some required checks are failing.',
  required_checks_pending: 'Checks are running.',
  changes_requested: 'Changes were requested in review.',
  missing_approvals: 'More approvals are required.',
  unresolved_review_comments: 'Some review comments are unresolved.',
  draft: 'Draft pull requests cannot be merged.',
};

export function MergeDialog({ pullRequest, onClose }: MergeDialogProps) {
  const state = usePullRequestsState();
  const [method, setMethod] = useState<PullRequestMergeMethod>('merge');
  const [commitTitle, setCommitTitle] = useState(`${pullRequest.title} (#${pullRequest.number})`);
  const [commitMessage, setCommitMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blockers = pullRequestMergeBlockers(pullRequest);
  const pending = busy || state.pendingAction === 'merge';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || blockers.length > 0) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await mergePullRequest(
        { owner: pullRequest.owner, repo: pullRequest.repo, number: pullRequest.number },
        { method, commitTitle: commitTitle.trim() || undefined, commitMessage: commitMessage.trim() || undefined },
      );
      cacheDetail(updated);
      await loadPullRequestDetail({ owner: pullRequest.owner, repo: pullRequest.repo, number: pullRequest.number });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      title="Merge pull request"
      width="large"
      footer={
        <>
          <Button variant="default" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="merge-pull-request-form" disabled={pending || blockers.length > 0}>
            {pending ? 'Merging…' : 'Merge pull request'}
          </Button>
        </>
      }
    >
      <form id="merge-pull-request-form" onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-body-small text-muted">
          {pullRequest.title} <span className="tabular-nums">#{pullRequest.number}</span> → {pullRequest.baseRef}
        </p>
        {blockers.length > 0 ? (
          <ul className="flex flex-col gap-1 rounded-medium border border-muted bg-muted px-3 py-2 text-body-small text-muted">
            {blockers.map((blocker) => (
              <li key={blocker} className="flex items-start gap-2">
                <span className="mt-0.5 text-danger">•</span>
                <span>{BLOCKER_MESSAGES[blocker] ?? blocker}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-body-small font-medium text-default">Merge method</legend>
          {MERGE_METHODS.map((option) => (
            <label key={option.value} className="flex items-center gap-2 text-body-ui text-default">
              <input type="radio" name="merge-method" value={option.value} checked={method === option.value} onChange={() => setMethod(option.value)} />
              {option.label}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-body-small text-default">
            <span className="font-medium">Commit title</span>
            <input
              value={commitTitle}
              onChange={(event) => setCommitTitle(event.target.value)}
              className="h-8 rounded-medium border border-muted bg-default px-2 text-body-ui outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </label>
          <label className="flex flex-col gap-1 text-body-small text-default">
            <span className="font-medium">Commit message</span>
            <textarea
              value={commitMessage}
              onChange={(event) => setCommitMessage(event.target.value)}
              rows={3}
              className="resize-y rounded-medium border border-muted bg-default px-2 py-1.5 text-body-ui outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </label>
        </div>
        {error ? <p className="rounded-medium border border-muted bg-danger-muted px-2 py-1.5 text-body-small text-danger">{error}</p> : null}
      </form>
    </Dialog>
  );
}

export default MergeDialog;
