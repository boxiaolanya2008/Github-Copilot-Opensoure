import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type {
  PullRequestDetail,
  PullRequestMergeMethod,
  PullRequestReview,
  PullRequestReviewVerdict,
} from '@shared/domain/pullRequests';
import { mergeMethodLabel, mergeStateLabel, reviewVerdictLabel } from '@shared/domain/pullRequests';
import { cx, formatDateTime, timeAgo } from '@/lib/utils';
import { rpcErrorMessage } from '@/lib/transport';
import { PullRequestChecksPanel } from '@/features/pullRequests/PullRequestChecksPanel';
import { PullRequestConversation } from '@/features/pullRequests/PullRequestConversation';
import { PullRequestFiles } from '@/features/pullRequests/PullRequestFiles';
import {
  PullRequestAvatar,
  PullRequestChecksPill,
  PullRequestDiffStat,
  PullRequestReviewBadge,
  PullRequestStateBadge,
} from '@/features/pullRequests/PullRequestStatus';
import type { PullRequestReviewThread } from '@/features/pullRequests/ReviewThreads';
import {
  addPullRequestComment,
  closePullRequest,
  mergePullRequest,
  resolvePullRequestsBasePath,
  submitPullRequestReview,
  updatePullRequest,
  updatePullRequestComment,
} from '@/features/pullRequests/pullRequestsApi';
import { usePullRequestDetail } from '@/features/pullRequests/usePullRequests';
import '@/features/pullRequests/pullRequests.css';

type DetailTab = 'conversation' | 'files' | 'checks';

const DETAIL_TABS: Array<{ id: DetailTab; label: string }> = [
  { id: 'conversation', label: 'Conversation' },
  { id: 'files', label: 'Files changed' },
  { id: 'checks', label: 'Checks' },
];

const MERGE_METHODS: PullRequestMergeMethod[] = ['merge', 'squash', 'rebase'];

function resolveTabFromSplat(splat?: string): DetailTab {
  const first = (splat ?? '').split('/')[0];
  if (first === 'files') return 'files';
  if (first === 'checks') return 'checks';
  return 'conversation';
}

export default function PullDetailPage() {
  const params = useParams<{ number?: string; owner?: string; repo?: string; '*': string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const repoScope = params.owner && params.repo ? `${params.owner}/${params.repo}` : undefined;
  const basePath = resolvePullRequestsBasePath(location.pathname);
  const rawNumber = params.number ?? '';
  const number = /^\d+$/.test(rawNumber) ? Number(rawNumber) : null;
  const activeTab = resolveTabFromSplat(params['*']);

  const { detail, loading, error, reload, applyDetail } = usePullRequestDetail(number, repoScope);

  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mergeMethod, setMergeMethod] = useState<PullRequestMergeMethod>('merge');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  useEffect(() => {
    setBusy(null);
    setActionError(null);
    setEditingTitle(false);
    setMergeMethod('merge');
  }, [number, repoScope]);

  const runAction = useCallback(
    async (label: string, action: () => Promise<PullRequestDetail>): Promise<boolean> => {
      setBusy(label);
      setActionError(null);
      try {
        const next = await action();
        applyDetail(next);
        return true;
      } catch (err) {
        setActionError(rpcErrorMessage(err));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [applyDetail],
  );

  const reviewerSummaries = useMemo<PullRequestReview[]>(() => {
    if (!detail) return [];
    const latest = new Map<string, PullRequestReview>();
    for (const review of detail.reviews) latest.set(review.author, review);
    return [...latest.values()];
  }, [detail]);

  if (loading && !detail) {
    return (
      <div className="page" aria-busy="true">
        <div className="pr-detail-header">
          <Link className="pr-back-link" to={basePath}>
            ← Pull requests
          </Link>
        </div>
        <div className="pr-skeleton-block">
          <span className="ui-skeleton" style={{ width: '60%', height: 28 }} />
          <span className="ui-skeleton" style={{ width: '35%', height: 16 }} />
          <div className="pr-detail-layout">
            <div className="stack">
              <span className="ui-skeleton" style={{ height: 140 }} />
              <span className="ui-skeleton" style={{ height: 200 }} />
            </div>
            <div className="stack">
              <span className="ui-skeleton" style={{ height: 120 }} />
              <span className="ui-skeleton" style={{ height: 120 }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="page">
        <div className="pr-detail-header">
          <Link className="pr-back-link" to={basePath}>
            ← Pull requests
          </Link>
        </div>
        <div className="ui-error" role="alert">
          <div>{error ?? 'Pull request details are unavailable.'}</div>
          <div className="row">
            <button type="button" className="ui-btn" onClick={reload}>
              Retry
            </button>
            <Link className="ui-btn" to={basePath}>
              Back to pull requests
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const pullRequest = detail;
  const isBusy = busy !== null;

  const tabHref = (tab: DetailTab): string => `${basePath}/${pullRequest.number}${tab === 'conversation' ? '' : `/${tab}`}`;
  const tabLabel = (tab: DetailTab): string => {
    if (tab === 'files') return `Files changed (${pullRequest.files.length})`;
    if (tab === 'checks') return `Checks (${pullRequest.checks.length})`;
    return 'Conversation';
  };

  const handleSaveTitle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = titleDraft.trim();
    if (!title) {
      setActionError('Title cannot be empty.');
      return;
    }
    const ok = await runAction('title', () => updatePullRequest(pullRequest.number, { title }, pullRequest.repoId));
    if (ok) setEditingTitle(false);
  };

  const handleSaveDescription = (body: string) =>
    runAction('description', () => updatePullRequest(pullRequest.number, { body }, pullRequest.repoId));

  const handleAddComment = (body: string) =>
    runAction('comment', () => addPullRequestComment(pullRequest.number, body, { repo: pullRequest.repoId }));

  const handleSubmitReview = (verdict: PullRequestReviewVerdict, body: string) =>
    runAction('review', () => submitPullRequestReview(pullRequest.number, verdict, body, pullRequest.repoId));

  const handleSetThreadResolved = (thread: PullRequestReviewThread, resolved: boolean) => {
    const anchor = thread.comments[thread.comments.length - 1];
    if (!anchor) return Promise.resolve(false);
    return runAction('thread', () => updatePullRequestComment(pullRequest.number, anchor.id, { resolved }, pullRequest.repoId));
  };

  const handleReplyThread = (thread: PullRequestReviewThread, body: string) =>
    runAction('reply', () =>
      addPullRequestComment(pullRequest.number, body, { repo: pullRequest.repoId, path: thread.path, line: thread.line }),
    );

  const handleAddFileComment = (path: string, line: number, body: string) =>
    runAction('file-comment', () =>
      addPullRequestComment(pullRequest.number, body, { repo: pullRequest.repoId, path, line }),
    );

  const handleMerge = () => runAction('merge', () => mergePullRequest(pullRequest.number, mergeMethod, pullRequest.repoId));

  const handleClose = () => runAction('close', () => closePullRequest(pullRequest.number, pullRequest.repoId));

  const handleReopen = () =>
    runAction('reopen', () => updatePullRequest(pullRequest.number, { state: 'open' }, pullRequest.repoId));

  const handleToggleDraft = (draft: boolean) =>
    runAction(draft ? 'draft' : 'ready', () => updatePullRequest(pullRequest.number, { draft }, pullRequest.repoId));

  return (
    <div className="page">
      <div className="pr-detail-header">
        <Link className="pr-back-link" to={basePath}>
          ← Pull requests
        </Link>
        <div className="pr-detail-title-row">
          {editingTitle ? (
            <form className="pr-title-editor" onSubmit={(event) => void handleSaveTitle(event)}>
              <input
                className="ui-input"
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
                aria-label="Pull request title"
                autoFocus
              />
              <button type="submit" className="ui-btn ui-btn--primary" disabled={isBusy || !titleDraft.trim()}>
                {busy === 'title' ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                className="ui-btn"
                onClick={() => {
                  setEditingTitle(false);
                  setTitleDraft(pullRequest.title);
                }}
                disabled={isBusy}
              >
                Cancel
              </button>
            </form>
          ) : (
            <>
              <h1 className="pr-detail-title">
                {pullRequest.title} <span className="pr-detail-number">#{pullRequest.number}</span>
              </h1>
              <button
                type="button"
                className="ui-btn ui-btn--sm"
                onClick={() => {
                  setTitleDraft(pullRequest.title);
                  setEditingTitle(true);
                }}
                disabled={isBusy}
              >
                Edit title
              </button>
            </>
          )}
        </div>
        <div className="pr-detail-meta">
          <PullRequestStateBadge state={pullRequest.state} draft={pullRequest.draft} />
          <span>
            <strong>{pullRequest.author}</strong> wants to merge
          </span>
          <span className="pr-branch">
            {pullRequest.headRef} → {pullRequest.baseRef}
          </span>
          <span>
            into <strong>{pullRequest.repository.fullName}</strong>
          </span>
          <PullRequestDiffStat additions={pullRequest.additions} deletions={pullRequest.deletions} />
          <span>
            {pullRequest.changedFiles} {pullRequest.changedFiles === 1 ? 'file' : 'files'}
          </span>
          <span>updated {timeAgo(pullRequest.updatedAt)}</span>
        </div>
      </div>

      {actionError && (
        <div className="ui-banner ui-banner--danger pr-action-error" role="alert">
          <span className="grow">{actionError}</span>
          <button type="button" className="ui-icon-btn" aria-label="Dismiss error" onClick={() => setActionError(null)}>
            ✕
          </button>
        </div>
      )}

      <div className="ui-tabs pr-detail-tabs" role="tablist" aria-label="Pull request sections">
        {DETAIL_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={cx('ui-tab', activeTab === tab.id && 'is-active')}
            onClick={() => navigate(tabHref(tab.id))}
          >
            {tabLabel(tab.id)}
          </button>
        ))}
      </div>

      <div className="pr-detail-layout">
        <div className="pr-detail-main">
          {activeTab === 'conversation' && (
            <PullRequestConversation
              detail={pullRequest}
              busy={busy}
              onSaveDescription={handleSaveDescription}
              onAddComment={handleAddComment}
              onSubmitReview={handleSubmitReview}
              onSetThreadResolved={handleSetThreadResolved}
              onReplyThread={handleReplyThread}
            />
          )}
          {activeTab === 'files' && (
            <PullRequestFiles detail={pullRequest} busy={busy} onAddFileComment={handleAddFileComment} />
          )}
          {activeTab === 'checks' && <PullRequestChecksPanel detail={pullRequest} />}
        </div>

        <aside className="pr-detail-aside" aria-label="Pull request details sidebar">
          <section className="pr-panel">
            <header className="pr-panel__header">
              <span>Merge</span>
              <span className={cx('pr-merge-status', `pr-merge-status--${pullRequest.mergeStateStatus}`)}>
                {mergeStateLabel(pullRequest.mergeStateStatus)}
              </span>
            </header>
            <div className="pr-panel__body stack">
              {pullRequest.state === 'open' ? (
                <>
                  {pullRequest.mergeBlockers.length > 0 && (
                    <ul className="pr-blockers">
                      {pullRequest.mergeBlockers.map((blocker) => (
                        <li key={blocker}>{blocker}</li>
                      ))}
                    </ul>
                  )}
                  <div className="ui-field">
                    <label className="ui-field-label" htmlFor="pr-merge-method">
                      Merge method
                    </label>
                    <select
                      id="pr-merge-method"
                      className="ui-select"
                      value={mergeMethod}
                      onChange={(event) => setMergeMethod(event.target.value as PullRequestMergeMethod)}
                      disabled={isBusy}
                    >
                      {MERGE_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {mergeMethodLabel(method)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="pr-sidebar-actions">
                    <button
                      type="button"
                      className="ui-btn ui-btn--primary"
                      onClick={() => void handleMerge()}
                      disabled={isBusy || !pullRequest.canMerge}
                    >
                      {busy === 'merge' ? 'Merging…' : 'Merge pull request'}
                    </button>
                    <button
                      type="button"
                      className="ui-btn"
                      onClick={() => void handleToggleDraft(!pullRequest.draft)}
                      disabled={isBusy}
                    >
                      {busy === 'ready'
                        ? 'Marking ready…'
                        : busy === 'draft'
                          ? 'Converting…'
                          : pullRequest.draft
                            ? 'Mark ready for review'
                            : 'Convert to draft'}
                    </button>
                    <button type="button" className="ui-btn ui-btn--danger" onClick={() => void handleClose()} disabled={isBusy}>
                      {busy === 'close' ? 'Closing…' : 'Close pull request'}
                    </button>
                  </div>
                </>
              ) : pullRequest.state === 'closed' ? (
                <>
                  <p className="muted pr-merge-note">This pull request is closed.</p>
                  <div className="pr-sidebar-actions">
                    <button
                      type="button"
                      className="ui-btn ui-btn--primary"
                      onClick={() => void handleReopen()}
                      disabled={isBusy}
                    >
                      {busy === 'reopen' ? 'Reopening…' : 'Reopen pull request'}
                    </button>
                  </div>
                </>
              ) : (
                <p className="muted pr-merge-note">This pull request has been merged {timeAgo(pullRequest.updatedAt)}.</p>
              )}
            </div>
          </section>

          <section className="pr-panel">
            <header className="pr-panel__header">
              <span>Reviewers</span>
              <PullRequestReviewBadge decision={pullRequest.reviewDecision} />
            </header>
            <div className="pr-panel__body">
              {reviewerSummaries.length === 0 ? (
                <p className="muted">No reviews yet.</p>
              ) : (
                <ul className="pr-reviewer-list">
                  {reviewerSummaries.map((review) => (
                    <li className="pr-reviewer-row" key={review.author}>
                      <span className="row">
                        <PullRequestAvatar login={review.author} size={20} />
                        {review.author}
                      </span>
                      <span className={cx('ui-badge', `pr-verdict-badge pr-verdict-badge--${review.verdict}`)}>
                        {reviewVerdictLabel(review.verdict)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="pr-panel">
            <header className="pr-panel__header">
              <span>Checks</span>
              <PullRequestChecksPill summary={pullRequest.checkSummary} />
            </header>
            <div className="pr-panel__body stack">
              {pullRequest.checkSummary.total > 0 ? (
                <p className="pr-checks-summary">
                  {pullRequest.checkSummary.success} of {pullRequest.checkSummary.total} checks passed, skipped, or neutral.
                </p>
              ) : (
                <p className="muted">No checks have run yet.</p>
              )}
              <button type="button" className="ui-btn ui-btn--sm" onClick={() => navigate(tabHref('checks'))}>
                View checks
              </button>
            </div>
          </section>

          <section className="pr-panel">
            <header className="pr-panel__header">
              <span>Details</span>
            </header>
            <div className="pr-panel__body">
              <dl className="pr-meta-list">
                <dt>Author</dt>
                <dd>{pullRequest.author}</dd>
                <dt>Repository</dt>
                <dd>{pullRequest.repository.fullName}</dd>
                <dt>Source branch</dt>
                <dd className="mono">{pullRequest.headRef}</dd>
                <dt>Target branch</dt>
                <dd className="mono">{pullRequest.baseRef}</dd>
                <dt>Created</dt>
                <dd>{formatDateTime(pullRequest.createdAt)}</dd>
                <dt>Updated</dt>
                <dd>{timeAgo(pullRequest.updatedAt)}</dd>
                <dt>Diff</dt>
                <dd>
                  <PullRequestDiffStat additions={pullRequest.additions} deletions={pullRequest.deletions} />
                </dd>
                <dt>Comments</dt>
                <dd>
                  {pullRequest.commentCount}
                  {pullRequest.unresolvedCommentCount > 0 ? ` (${pullRequest.unresolvedCommentCount} unresolved)` : ''}
                </dd>
              </dl>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
