import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { wsInvoke } from '@/protocol/client';
import {
  DEFAULT_VIEWER_LOGIN,
  WORK_ITEM_COMMANDS,
  githubAvatarUrl,
  type IssueCommentResult,
  type IssueDetail,
  type IssueMutationResult,
} from '@shared/domain/workItems';
import { IssueLabelChip } from './IssueLabelChip';
import { toIssueLabel } from './labelColors';
import { errorText, formatRelativeTime, issueStatusLabel, pluralize } from './format';
import { useIssueDetail } from './useIssues';

export interface IssueDetailViewProps {
  owner: string | null;
  repo: string | null;
  number: number | null;
  backPath: string;
}

export function IssueDetailView({ owner, repo, number, backPath }: IssueDetailViewProps) {
  const { status, issue, error, reload, setIssue } = useIssueDetail(owner, repo, number);

  if (!owner || !repo || number === null || !Number.isSafeInteger(number) || number <= 0) {
    return (
      <div className="px-4 py-4 text-center text-caption text-muted">
        Issue details are unavailable.
      </div>
    );
  }

  if (status === 'loading' && !issue) {
    return (
      <div className="flex flex-1 items-center justify-center py-8 text-body-ui text-muted" role="status">
        Loading…
      </div>
    );
  }

  if (status === 'error' || !issue) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
        <p className="text-body-ui font-medium text-default">Couldn&apos;t load this issue. Please try again.</p>
        {error ? <p className="max-w-md text-body-small text-muted">{error}</p> : null}
        <div className="mt-1 flex items-center gap-2">
          <Link
            to={backPath}
            className="inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
          >
            Back to issues
          </Link>
          <button
            type="button"
            className="inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
            onClick={() => void reload()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const applyMutation = (result: IssueMutationResult) => setIssue(result.issue);

  return (
    <IssueDetailBody
      issue={issue}
      backPath={backPath}
      onIssueChange={setIssue}
      onMutation={applyMutation}
    />
  );
}

interface IssueDetailBodyProps {
  issue: IssueDetail;
  backPath: string;
  onIssueChange: (issue: IssueDetail) => void;
  onMutation: (result: IssueMutationResult) => void;
}

function IssueDetailBody({ issue, backPath, onIssueChange, onMutation }: IssueDetailBodyProps) {
  const [commentDraft, setCommentDraft] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setCommentDraft('');
    setActionError(null);
  }, [issue.owner, issue.repo, issue.number]);

  const params = { owner: issue.owner, repo: issue.repo, number: issue.number };
  const closed = issue.state === 'closed';

  const submitComment = async () => {
    const body = commentDraft.trim();
    if (!body || commenting) return;
    setCommenting(true);
    setActionError(null);
    try {
      const result = await wsInvoke<IssueCommentResult>(WORK_ITEM_COMMANDS.createIssueComment, { ...params, body }, { timeoutMs: 8000 });
      setCommentDraft('');
      onIssueChange(result.issue);
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setCommenting(false);
    }
  };

  const toggleState = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const result = await wsInvoke<IssueMutationResult>(
        closed ? WORK_ITEM_COMMANDS.reopenIssue : WORK_ITEM_COMMANDS.closeIssue,
        closed ? params : { ...params, state_reason: 'completed' },
        { timeoutMs: 8000 },
      );
      onMutation(result);
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setActionBusy(false);
    }
  };

  const statusPillClass = closed ? 'bg-danger-muted text-danger' : 'bg-success-muted text-success';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <article className="mx-auto flex w-full max-w-[960px] flex-col gap-4 px-5 py-4">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-caption text-muted">
          <Link to={backPath} className="text-muted hover:underline">
            Issues
          </Link>
          <span aria-hidden="true">/</span>
          <span>{issue.repoFullName}</span>
          <span aria-hidden="true">/</span>
          <span>#{issue.number}</span>
        </nav>
        <header className="flex flex-col gap-2 border-b border-default pb-4">
          <h1 className="text-title-medium font-semibold text-default">
            {issue.title} <span className="font-normal text-muted">#{issue.number}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-body-small text-muted">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-body-small font-semibold ${statusPillClass}`}>
              {issueStatusLabel(issue.state)}
            </span>
            <span>
              <span className="font-medium text-default">{issue.authorLogin}</span> opened this issue {formatRelativeTime(issue.createdAt)} ·{' '}
              {pluralize(issue.comments.length, 'comment', 'comments')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={actionBusy}
              className="inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
              onClick={() => void toggleState()}
            >
              {actionBusy ? (closed ? 'Reopening...' : 'Closing...') : closed ? 'Reopen issue' : 'Close issue'}
            </button>
            {Array.isArray(issue.labels) && issue.labels.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {issue.labels.map((label, index) => (
                  <IssueLabelChip key={`${toIssueLabel(label).name}-${index}`} label={label} />
                ))}
              </div>
            ) : null}
          </div>
          {actionError ? (
            <div role="alert" className="mt-1 rounded-medium border border-default bg-danger-muted px-3 py-2 text-body-ui text-danger">
              {actionError}
            </div>
          ) : null}
        </header>

        <section className="flex flex-col gap-3" aria-label="Conversation">
          <div className="flex gap-3">
            <img
              src={issue.authorAvatarUrl ?? githubAvatarUrl(issue.authorLogin, 40)}
              alt=""
              className="size-7 shrink-0 rounded-full bg-neutral-muted"
            />
            <div className="min-w-0 flex-1 overflow-hidden rounded-large border border-default">
              <div className="flex items-center gap-2 border-b border-muted bg-muted px-3 py-2 text-body-small">
                <span className="font-medium text-default">{issue.authorLogin}</span>
                <span className="text-muted">commented {formatRelativeTime(issue.createdAt)}</span>
              </div>
              <div className="whitespace-pre-wrap break-words px-3 py-2 text-body-ui leading-body-ui text-default">
                {issue.body.trim().length > 0 ? issue.body : 'No description provided.'}
              </div>
            </div>
          </div>

          {issue.assignees.length > 0 || issue.stateReason ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-10 text-caption text-muted">
              {issue.assignees.length > 0 ? (
                <span className="inline-flex items-center gap-1.5">
                  <span>Assignee</span>
                  {issue.assignees.map((login) => (
                    <span key={login} className="inline-flex items-center gap-1 text-default">
                      <img src={githubAvatarUrl(login, 20)} alt="" className="size-4 rounded-full bg-neutral-muted" />
                      {login}
                    </span>
                  ))}
                </span>
              ) : null}
              {issue.stateReason === 'not_planned' ? <span>Closed as not planned</span> : null}
            </div>
          ) : null}

          {issue.comments.length === 0 ? (
            <p className="pl-10 text-body-small text-muted">No comments yet</p>
          ) : (
            issue.comments.map((comment) => (
              <div key={comment.id} className="flex gap-3" data-comment-id={comment.id}>
                <img
                  src={comment.authorAvatarUrl ?? githubAvatarUrl(comment.authorLogin, 40)}
                  alt=""
                  className="size-7 shrink-0 rounded-full bg-neutral-muted"
                />
                <div className="min-w-0 flex-1 overflow-hidden rounded-large border border-default">
                  <div className="flex items-center gap-2 border-b border-muted bg-muted px-3 py-2 text-body-small">
                    <span className="font-medium text-default">{comment.authorLogin}</span>
                    <span className="text-muted">commented {formatRelativeTime(comment.createdAt)}</span>
                  </div>
                  <div className="whitespace-pre-wrap break-words px-3 py-2 text-body-ui leading-body-ui text-default">{comment.body}</div>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="flex gap-3 border-t border-default pt-4" aria-label="Add a comment">
          <img src={githubAvatarUrl(DEFAULT_VIEWER_LOGIN, 40)} alt="" className="size-7 shrink-0 rounded-full bg-neutral-muted" />
          <form
            className="flex min-w-0 flex-1 flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void submitComment();
            }}
          >
            <textarea
              value={commentDraft}
              aria-label="Comment body"
              placeholder="Add a comment"
              rows={4}
              disabled={commenting}
              onChange={(event) => setCommentDraft(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  void submitComment();
                }
              }}
              className="w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default placeholder:text-muted"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={commentDraft.trim().length === 0 || commenting}
                className="inline-flex h-7 items-center rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis aria-disabled:opacity-50"
              >
                {commenting ? 'Commenting...' : 'Comment'}
              </button>
            </div>
          </form>
        </section>
      </article>
    </div>
  );
}
