import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui';
import {
  pullRequestMergeBlockers,
  pullRequestStateLabel,
  reviewStateLabel,
  summarizePullRequestChecks,
  type PullRequestCheck,
  type PullRequestDetail,
} from '@shared/domain/pullRequests';
import { ChecksPill } from './ChecksPill';
import { MergeDialog } from './MergeDialog';
import { PullRequestCommentComposer, PullRequestCommentThread } from './PullRequestCommentThread';
import { PullRequestFiles } from './PullRequestFiles';
import { PullRequestSidebar } from './PullRequestSidebar';
import { PullRequestStatusIcon } from './PullRequestStatusIcon';
import { ReviewComposer } from './ReviewComposer';
import { SignInPrompt } from './SignInPrompt';
import {
  closePullRequest,
  convertPullRequestToDraft,
  markPullRequestReady,
  reopenPullRequest,
  updatePullRequestBody,
  updatePullRequestTitle,
} from './api';
import { BranchIcon, CheckCircleIcon, DotCircleIcon, XCircleIcon } from './icons';
import {
  cacheDetail,
  detailKey,
  errorMessage,
  loadPullRequestDetail,
  loadPullRequests,
  usePullRequestsState,
  type PullRequestRef,
} from './store';

type DetailTab = 'conversation' | 'files' | 'tour';

const BLOCKER_MESSAGES: Record<string, string> = {
  merge_conflicts: 'Resolve conflicts',
  required_checks_failed: 'Some required checks are failing.',
  required_checks_pending: 'Checks are running.',
  changes_requested: 'Changes were requested in review.',
  missing_approvals: 'More approvals are required.',
  unresolved_review_comments: 'Some review comments are unresolved.',
  draft: 'Draft pull requests cannot be merged.',
};

const CHECK_LABELS: Record<string, string> = {
  SUCCESS: 'Passed',
  FAILURE: 'Failed',
  ERROR: 'Failed',
  PENDING: 'Running',
  EXPECTED: 'Running',
  ACTION_REQUIRED: 'Action required',
  NEUTRAL: 'Check skipped',
  SKIPPED: 'Check skipped',
  CANCELLED: 'Check skipped',
  UNAVAILABLE: 'Checks unavailable',
};

function checkTone(state: string): string {
  const upper = state.toUpperCase();
  if (upper === 'FAILURE' || upper === 'ERROR') return 'text-danger';
  if (upper === 'PENDING' || upper === 'EXPECTED' || upper === 'ACTION_REQUIRED') return 'text-attention';
  return 'text-success';
}

function CheckRow({ check }: { check: PullRequestCheck }) {
  const upper = check.state.toUpperCase();
  const failed = upper === 'FAILURE' || upper === 'ERROR';
  const pending = upper === 'PENDING' || upper === 'EXPECTED' || upper === 'ACTION_REQUIRED';
  const Icon = failed ? XCircleIcon : pending ? DotCircleIcon : CheckCircleIcon;
  return (
    <div className="flex min-w-0 items-start gap-2 border-b border-muted px-3 py-2 last:border-b-0">
      <span className={`mt-0.5 flex shrink-0 ${checkTone(check.state)}`}>
        <Icon size={14} className={pending ? 'animate-spin' : undefined} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body-ui font-medium text-default">{check.name}</span>
        {check.description ? <span className="truncate text-caption text-muted">{check.description}</span> : null}
      </div>
      <span className={`shrink-0 text-caption ${checkTone(check.state)}`}>{CHECK_LABELS[upper] ?? check.state}</span>
    </div>
  );
}

function mergeActionLabel(pr: PullRequestDetail): { label: string; disabled: boolean } | null {
  if (pr.state === 'merged' || pr.state === 'closed') return null;
  if (pr.state === 'draft' || pr.draft) return { label: 'Draft', disabled: true };
  if (pr.state === 'queued') return { label: 'Queued', disabled: true };
  if (pr.autoMergeRequest) return { label: 'Auto-merge', disabled: false };
  const blockers = pullRequestMergeBlockers(pr);
  if (blockers.length === 0) return { label: 'Ready to merge', disabled: false };
  if (blockers.includes('merge_conflicts')) return { label: 'Conflicts', disabled: false };
  if (blockers.includes('required_checks_failed')) return { label: 'Checks failing', disabled: false };
  if (blockers.includes('changes_requested')) return { label: 'Changes requested', disabled: false };
  if (blockers.includes('required_checks_pending')) return { label: 'Checks running', disabled: false };
  if (blockers.includes('missing_approvals')) return { label: 'Review required', disabled: false };
  return { label: 'Merge blocked', disabled: false };
}

function stateToneClass(state: PullRequestDetail['state']): string {
  switch (state) {
    case 'merged':
      return 'text-done';
    case 'closed':
      return 'text-closed';
    case 'draft':
      return 'text-draft';
    case 'queued':
      return 'text-attention';
    default:
      return 'text-open';
  }
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function PullRequestDetailView() {
  const params = useParams<{ number?: string; owner?: string; repo?: string }>();
  const number = Number(params.number);
  const routeOwner = params.owner ?? '';
  const routeRepo = params.repo ?? '';
  const state = usePullRequestsState();

  const [ref, setRef] = useState<PullRequestRef | null>(() =>
    routeOwner && routeRepo && Number.isInteger(number) && number > 0
      ? { owner: routeOwner, repo: routeRepo, number }
      : null,
  );
  const allAttemptedRef = useRef(false);
  const requestedKeyRef = useRef('');
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<DetailTab>('conversation');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingBody, setEditingBody] = useState(false);
  const [bodyDraft, setBodyDraft] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const detail = ref ? findDetail(state.details, state.items, ref) : undefined;

  useEffect(() => {
    setNotFound(false);
    allAttemptedRef.current = false;
    setMergeOpen(false);
    setEditingTitle(false);
    setEditingBody(false);
    setActionError(null);
  }, [number]);

  useEffect(() => {
    if (!Number.isInteger(number) || number <= 0) {
      setNotFound(true);
      return;
    }
    if (routeOwner && routeRepo) {
      setRef({ owner: routeOwner, repo: routeRepo, number });
      return;
    }
    const cached = Object.values(state.details).find((item) => item.number === number);
    if (cached) {
      setRef({ owner: cached.owner, repo: cached.repo, number });
      return;
    }
    const summary = state.items.find((item) => item.number === number);
    if (summary) {
      setRef({ owner: summary.owner, repo: summary.repo, number });
      return;
    }
    if (!state.listLoaded || state.filterState !== 'all') {
      if (allAttemptedRef.current) return;
      allAttemptedRef.current = true;
      void loadPullRequests({ filterState: 'all', query: '', owner: '', repo: '' });
      return;
    }
    if (!state.listLoading) setNotFound(true);
  }, [number, routeOwner, routeRepo, state.details, state.items, state.listLoaded, state.listLoading, state.filterState]);

  useEffect(() => {
    if (!ref) return;
    const key = detailKey(ref.owner, ref.repo, ref.number);
    const existing = state.details[key];
    if (existing && requestedKeyRef.current !== key) {
      requestedKeyRef.current = key;
      return;
    }
    if (!existing && requestedKeyRef.current !== key && !state.detailLoading) {
      requestedKeyRef.current = key;
      void loadPullRequestDetail(ref);
    }
  }, [ref, state.details, state.detailLoading]);

  const sortedComments = useMemo(() => {
    if (!detail) return [];
    return [...detail.comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [detail]);

  const runAction = async (name: string, action: () => Promise<PullRequestDetail>) => {
    if (!ref || busyAction) return;
    setBusyAction(name);
    setActionError(null);
    try {
      const updated = await action();
      cacheDetail(updated);
      await loadPullRequestDetail(ref);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusyAction(null);
    }
  };

  if (!ref || notFound) {
    if (state.listErrorCode === 'github_unauthorized') {
      return <SignInPrompt onRetry={() => void loadPullRequests({ filterState: 'all', query: '', owner: '', repo: '' })} />;
    }
    if (state.listError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
          <p className="max-w-full text-center text-body-small text-muted" data-selectable="true">
            {state.listError}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadPullRequests({ filterState: 'all', query: '', owner: '', repo: '' })}
              className="h-7 rounded-medium border border-muted px-3 text-body-small text-default hover:bg-muted"
            >
              Retry
            </button>
            <Link to="/pulls" className="h-7 rounded-medium border border-muted px-3 text-body-small leading-7 text-default hover:bg-muted">
              Back to inbox
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
        <p className="text-body-medium font-medium text-default">No pull request</p>
        <p className="max-w-full text-center text-body-small text-muted" data-selectable="true">
          Pull request details are unavailable.
        </p>
        <Link to="/pulls" className="h-7 rounded-medium border border-muted px-3 text-body-small leading-7 text-default hover:bg-muted">
          Back to inbox
        </Link>
      </div>
    );
  }

  if (!detail) {
    if (state.detailError) {
      if (state.detailErrorCode === 'github_unauthorized') {
        return <SignInPrompt onRetry={() => void loadPullRequestDetail(ref)} />;
      }
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
          <p className="max-w-full text-center text-body-small text-muted" data-selectable="true">
            {state.detailError}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadPullRequestDetail(ref)}
              className="h-7 rounded-medium border border-muted px-3 text-body-small text-default hover:bg-muted"
            >
              Retry
            </button>
            <Link to="/pulls" className="h-7 rounded-medium border border-muted px-3 text-body-small leading-7 text-default hover:bg-muted">
              Back to inbox
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-caption text-muted">
        Loading…
      </div>
    );
  }

  const mergeInfo = mergeActionLabel(detail);
  const mergeBlockers = pullRequestMergeBlockers(detail);
  const checksSummary = summarizePullRequestChecks(detail.checks);
  const isPending = (name: string) => busyAction === name;
  const closed = detail.state === 'closed';
  const draftState = detail.state === 'draft' || detail.draft;
  const tabRows = (
    <div
      data-testid="pr-detail-tabs-row"
      id="pr-detail-tabs"
      aria-label="Pull request sections"
      className="flex h-9 shrink-0 items-center gap-1 border-b border-muted bg-default px-4"
    >
      <TabButton active={tab === 'conversation'} onClick={() => setTab('conversation')}>
        Overview
      </TabButton>
      <TabButton active={tab === 'files'} onClick={() => setTab('files')}>
        Files
        <span className="ml-2 text-caption tabular-nums text-muted">{detail.files.length}</span>
      </TabButton>
      {detail.tour ? (
        <TabButton active={tab === 'tour'} onClick={() => setTab('tour')}>
          Tour
        </TabButton>
      ) : null}
    </div>
  );

  const startEditTitle = () => {
    setTitleDraft(detail.title);
    setEditingTitle(true);
    setActionError(null);
  };

  const submitTitle = async (event: FormEvent) => {
    event.preventDefault();
    const next = titleDraft.trim();
    if (!next || next === detail.title) {
      setEditingTitle(false);
      return;
    }
    await runAction('title', () => updatePullRequestTitle(ref, next, detail.title));
    setEditingTitle(false);
  };

  const startEditBody = () => {
    setBodyDraft(detail.body);
    setEditingBody(true);
    setActionError(null);
  };

  const submitBody = async () => {
    await runAction('body', () => updatePullRequestBody(ref, bodyDraft));
    setEditingBody(false);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(detail.htmlUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError("Couldn't copy\nTry selecting it and copying manually.");
    }
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-default" data-work-item-header>
      <header className="shrink-0 border-b border-muted bg-default px-4 pb-2 pt-3">
        <div className="flex min-w-0 items-center gap-1.5 text-caption text-muted">
          <Link to="/pulls" className="hover:text-default">
            Pull requests
          </Link>
          <span>/</span>
          <span className="truncate font-mono">{detail.repoFullName}</span>
        </div>
        <div className="mt-1 flex items-start gap-2">
          <span className="mt-1.5 flex shrink-0">
            <PullRequestStatusIcon state={detail.state} size={18} />
          </span>
          <div className="min-w-0 flex-1">
            {editingTitle ? (
              <form onSubmit={submitTitle} className="flex items-center gap-2">
                <input
                  value={titleDraft}
                  onChange={(event) => setTitleDraft(event.target.value)}
                  aria-label="Pull request title"
                  autoFocus
                  className="h-9 min-w-0 flex-1 rounded-medium border border-muted bg-default px-2 text-title-medium font-semibold text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                />
                <Button variant="primary" size="medium" type="submit" disabled={isPending('title')}>
                  Save
                </Button>
                <button type="button" onClick={() => setEditingTitle(false)} className="h-8 rounded-medium border border-muted px-3 text-body-small text-default hover:bg-muted">
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex items-start gap-2">
                <h1 className="min-w-0 select-text wrap-anywhere text-[1.5rem] font-medium leading-[1.3] text-default" data-selectable="true">
                  {detail.title}
                  <span className="ml-1.5 font-normal text-muted">#{detail.number}</span>
                </h1>
                {detail.viewerCanUpdate ? (
                  <button
                    type="button"
                    onClick={startEditTitle}
                    className="mt-1 shrink-0 rounded-medium px-2 py-0.5 text-caption text-muted hover:bg-muted hover:text-default"
                  >
                    Edit
                  </button>
                ) : null}
              </div>
            )}
            <div className="mt-1 flex min-w-0 flex-nowrap items-center gap-1.5 text-body-ui text-muted" data-testid="pr-overview-branches-row">
              <span className={`shrink-0 rounded-full border border-muted px-2 py-0.5 text-caption ${stateToneClass(detail.state)}`}>
                {pullRequestStateLabel(detail.state)}
              </span>
              <span className="truncate text-body-small">opened by {detail.authorLogin}</span>
              <span className="inline-flex min-w-0 items-center gap-1 text-body-small">
                <BranchIcon size={12} className="shrink-0" />
                <span className="truncate font-mono">{detail.headRef}</span>
                <span>→</span>
                <span className="truncate font-mono">{detail.baseRef}</span>
              </span>
              <ChecksPill checks={detail.checks} />
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => void copyLink()}
              className="h-7 rounded-medium border border-muted px-2.5 text-caption text-default hover:bg-muted"
            >
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <a
              href={detail.htmlUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center rounded-medium border border-muted px-2.5 text-caption text-default hover:bg-muted"
            >
              Open on GitHub
            </a>
            {detail.viewerCanUpdate && !closed && detail.state !== 'merged' ? (
              draftState ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runAction('ready', () => markPullRequestReady(ref))}
                  className="h-7 rounded-medium border border-muted px-2.5 text-caption text-default hover:bg-muted disabled:opacity-50"
                >
                  Mark ready for review
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runAction('draft', () => convertPullRequestToDraft(ref))}
                  className="h-7 rounded-medium border border-muted px-2.5 text-caption text-default hover:bg-muted disabled:opacity-50"
                >
                  Convert to draft
                </button>
              )
            ) : null}
            {detail.state !== 'merged' && detail.state !== 'closed' ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('close', () => closePullRequest(ref))}
                className="h-7 rounded-medium border border-muted px-2.5 text-caption text-danger hover:bg-muted disabled:opacity-50"
              >
                Close pull request
              </button>
            ) : null}
            {closed ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('reopen', () => reopenPullRequest(ref))}
                className="h-7 rounded-medium border border-muted px-2.5 text-caption text-default hover:bg-muted disabled:opacity-50"
              >
                Reopen pull request
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {tabRows}

      {actionError ? (
        <p className="border-b border-muted bg-danger-muted px-4 py-2 text-body-small text-danger" role="alert">
          {actionError}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          {tab === 'conversation' ? (
            <div className="mx-auto flex w-full max-w-[56rem] flex-col gap-4 px-4 py-4">
              <section className="rounded-medium border border-muted bg-default">
                <header className="flex items-center justify-between gap-2 border-b border-muted px-3 py-2">
                  <div className="flex min-w-0 items-center gap-1.5 text-caption text-muted">
                    <span className="font-semibold text-default">{detail.authorLogin}</span>
                    <span>opened {formatDate(detail.createdAt)}</span>
                  </div>
                  {detail.viewerCanUpdate && !editingBody ? (
                    <button
                      type="button"
                      onClick={startEditBody}
                      className="shrink-0 rounded-medium px-2 py-0.5 text-caption text-muted hover:bg-muted hover:text-default"
                    >
                      Edit description
                    </button>
                  ) : null}
                </header>
                <div className="px-3 py-2.5">
                  {editingBody ? (
                    <div className="flex flex-col gap-2">
                      <textarea
                        value={bodyDraft}
                        onChange={(event) => setBodyDraft(event.target.value)}
                        rows={8}
                        aria-label="Description"
                        className="w-full resize-y rounded-medium border border-muted bg-default px-2 py-1.5 text-body-ui text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={() => setEditingBody(false)} className="h-7 rounded-medium border border-muted px-2.5 text-body-small text-default hover:bg-muted">
                          Cancel
                        </button>
                        <Button variant="primary" size="small" disabled={isPending('body')} onClick={() => void submitBody()}>
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : detail.body ? (
                    <p className="whitespace-pre-wrap break-words text-body-ui leading-body-ui text-default" data-selectable="true">
                      {detail.body}
                    </p>
                  ) : (
                    <p className="text-body-small text-muted">No description provided.</p>
                  )}
                </div>
              </section>

              {detail.reviews.filter((review) => review.body || review.state === 'APPROVED' || review.state === 'CHANGES_REQUESTED').length > 0 ? (
                <div className="flex flex-col gap-2">
                  {detail.reviews
                    .filter((review) => review.body || review.state === 'APPROVED' || review.state === 'CHANGES_REQUESTED')
                    .map((review) => (
                      <div key={review.id} className="rounded-medium border border-muted bg-default px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-caption text-muted">
                          <span className="font-semibold text-default">{review.author.name || review.author.login}</span>
                          <span className="rounded-full border border-muted px-1.5 text-[11px] leading-4">{reviewStateLabel(review.state)}</span>
                          <span>{formatDate(review.submittedAt)}</span>
                        </div>
                        {review.body ? (
                          <p className="mt-1 whitespace-pre-wrap break-words text-body-ui leading-body-ui text-default">{review.body}</p>
                        ) : null}
                      </div>
                    ))}
                </div>
              ) : null}

              {sortedComments.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {sortedComments.map((comment) => (
                    <PullRequestCommentThread key={comment.id} pullRequestRef={ref} comment={comment} viewerLogin={detail.viewerLogin ?? ''} />
                  ))}
                </div>
              ) : null}

              <section className="overflow-hidden rounded-large border border-muted bg-default" aria-label="Checks">
                <div className="flex items-center justify-between gap-2 border-b border-muted px-3 py-2.5">
                  <h2 className="text-body-medium font-medium text-default">Checks</h2>
                  <ChecksPill checks={detail.checks} />
                </div>
                {detail.checks.length === 0 ? (
                  <p className="px-3 py-4 text-center text-caption text-muted">Checks unavailable</p>
                ) : (
                  <div>
                    {detail.checks.map((check) => (
                      <CheckRow key={check.id} check={check} />
                    ))}
                  </div>
                )}
                {checksSummary.status !== 'unavailable' ? (
                  <div className="border-t border-muted px-3 py-2 text-caption text-muted">
                    {checksSummary.passed} passed · {checksSummary.failed} failed · {checksSummary.pending} running
                  </div>
                ) : null}
              </section>

              {mergeInfo ? (
                <section className="overflow-hidden rounded-large border border-muted bg-default" aria-label="Merge pull request">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h2 className="text-body-medium font-medium text-default">{mergeInfo.label}</h2>
                      {mergeBlockers.length > 0 ? (
                        <p className="text-caption text-muted">
                          {mergeBlockers
                            .map((blocker) => BLOCKER_MESSAGES[blocker] ?? blocker)
                            .filter((message, index, list) => list.indexOf(message) === index)
                            .join(' ')}
                        </p>
                      ) : (
                        <p className="text-caption text-muted">This branch has no conflicts with the base branch.</p>
                      )}
                    </div>
                    <Button
                      variant={mergeInfo.label === 'Ready to merge' ? 'primary' : 'default'}
                      size="small"
                      disabled={mergeInfo.disabled || busyAction !== null}
                      onClick={() => setMergeOpen(true)}
                    >
                      {mergeInfo.label}
                    </Button>
                  </div>
                  {detail.autoMergeRequest ? (
                    <div className="border-t border-muted px-3 py-2 text-caption text-muted">
                      Auto-merge enabled using {detail.autoMergeRequest.mergeMethod} by {detail.autoMergeRequest.enabledBy.login}.
                    </div>
                  ) : null}
                </section>
              ) : detail.state === 'merged' ? (
                <section className="rounded-large border border-muted bg-default px-3 py-2.5 text-body-small text-muted">
                  Merged{detail.mergedBy ? ` by ${detail.mergedBy.login}` : ''} {detail.mergedAt ? `on ${formatDate(detail.mergedAt)}` : ''}.
                </section>
              ) : detail.state === 'closed' ? (
                <section className="rounded-large border border-muted bg-default px-3 py-2.5 text-body-small text-muted">
                  This pull request is closed.
                </section>
              ) : null}

              <ReviewComposer pullRequest={detail} />
              <PullRequestCommentComposer pullRequestRef={ref} />
            </div>
          ) : tab === 'files' ? (
            <PullRequestFiles pullRequest={detail} loading={state.detailLoading && detail.files.length === 0} />
          ) : (
            <div className="flex flex-col gap-3 p-4">
              {detail.tour && detail.tour.sections.length > 0 ? (
                <>
                  {detail.tour.status === 'outdated' ? (
                    <p className="text-caption text-muted">Outdated · Couldn't check freshness</p>
                  ) : null}
                  {detail.tour.sections.map((section) => (
                    <section key={section.id} className="overflow-hidden rounded-large border border-muted bg-default">
                      <header className="border-b border-muted px-3 py-2">
                        <h2 className="text-body-medium font-medium text-default">{section.title}</h2>
                        <p className="mt-0.5 text-body-small text-muted">{section.summary}</p>
                      </header>
                      <div className="flex flex-col gap-1 px-3 py-2">
                        {section.filePaths.map((path) => (
                          <span key={path} className="truncate font-mono text-caption text-muted">
                            {path}
                          </span>
                        ))}
                      </div>
                    </section>
                  ))}
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 py-8 text-caption text-muted">
                  <p>No tour yet</p>
                </div>
              )}
            </div>
          )}
        </main>
        <PullRequestSidebar pullRequest={detail} />
      </div>

      {mergeOpen ? <MergeDialog pullRequest={detail} onClose={() => setMergeOpen(false)} /> : null}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex h-full items-center gap-1 border-b-2 px-2 text-body-ui ${
        active ? 'border-accent-emphasis text-default' : 'border-transparent text-muted hover:text-default'
      }`}
    >
      {children}
    </button>
  );
}

function findDetail(
  details: Record<string, PullRequestDetail>,
  _items: Array<{ number: number; owner: string; repo: string }>,
  ref: PullRequestRef,
): PullRequestDetail | undefined {
  const exact = details[detailKey(ref.owner, ref.repo, ref.number)];
  if (exact) return exact;
  return Object.values(details).find((item) => item.number === ref.number);
}
