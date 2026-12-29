import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { wsInvoke } from '@/protocol/client';
import {
  WORK_ITEM_COMMANDS,
  githubAvatarUrl,
  type IssueComment,
  type IssueCommentResult,
  type IssueDetail,
  type IssueLabel,
  type IssueMutationResult,
  type RepoAssignee,
} from '@shared/domain/workItems';
import { useAccountStore } from '@/stores/accountStore';
import { IssueLabelChip } from './IssueLabelChip';
import { SignInPrompt } from './SignInPrompt';
import { toIssueLabel } from './labelColors';
import { errorText, formatRelativeTime, isSignInRequired, issueStatusLabel, pluralize } from './format';
import { useIssueDetail } from './useIssues';

export interface IssueDetailViewProps {
  owner: string | null;
  repo: string | null;
  number: number | null;
  backPath: string;
}

export function IssueDetailView({ owner, repo, number, backPath }: IssueDetailViewProps) {
  const { status, issue, error, errorCode, reload, setIssue } = useIssueDetail(owner, repo, number);

  if (!owner || !repo || number === null || !Number.isSafeInteger(number) || number <= 0) {
    return <div className="px-4 py-4 text-center text-caption text-muted">Issue details are unavailable.</div>;
  }

  if (status === 'loading' && !issue) {
    return (
      <div className="flex flex-1 items-center justify-center py-8 text-body-ui text-muted" role="status">
        Loading…
      </div>
    );
  }

  if (status === 'error' || !issue) {
    if (isSignInRequired(errorCode, error)) {
      return <SignInPrompt onRetry={() => void reload()} description="Connect your GitHub account to view this issue." />;
    }
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
        <p className="text-body-ui font-medium text-default">Couldn&apos;t load this issue. Please try again.</p>
        {error ? <p className="max-w-md break-words text-body-small text-muted">{error}</p> : null}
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

  return <IssueDetailBody issue={issue} backPath={backPath} onIssueChange={setIssue} />;
}

interface IssueDetailBodyProps {
  issue: IssueDetail;
  backPath: string;
  onIssueChange: (issue: IssueDetail) => void;
}

interface ToggleOption {
  login: string;
  name?: string;
  avatarUrl?: string;
}

function IssueDetailBody({ issue, backPath, onIssueChange }: IssueDetailBodyProps) {
  const currentUser = useAccountStore((state) => state.user);
  const [commentDraft, setCommentDraft] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [repoLabels, setRepoLabels] = useState<IssueLabel[] | null>(null);
  const [labelsLoading, setLabelsLoading] = useState(false);
  const [labelsError, setLabelsError] = useState<string | null>(null);
  const [labelBusy, setLabelBusy] = useState(false);
  const [assigneesOpen, setAssigneesOpen] = useState(false);
  const [repoAssignees, setRepoAssignees] = useState<RepoAssignee[] | null>(null);
  const [assigneesLoading, setAssigneesLoading] = useState(false);
  const [assigneesError, setAssigneesError] = useState<string | null>(null);
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [assigneeBusy, setAssigneeBusy] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  useEffect(() => {
    setCommentDraft('');
    setActionError(null);
    setLabelsOpen(false);
    setAssigneesOpen(false);
    setRepoLabels(null);
    setRepoAssignees(null);
    setLabelBusy(false);
    setAssigneeBusy(false);
    setDeletingCommentId(null);
  }, [issue.owner, issue.repo, issue.number]);

  useEffect(() => {
    if (!labelsOpen || repoLabels !== null) return;
    let cancelled = false;
    setLabelsLoading(true);
    setLabelsError(null);
    wsInvoke<IssueLabel[]>(WORK_ITEM_COMMANDS.listRepoLabels, { owner: issue.owner, repo: issue.repo }, { timeoutMs: 15000 })
      .then((list) => {
        if (!cancelled) setRepoLabels(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setLabelsError(errorText(err));
        setRepoLabels([]);
      })
      .finally(() => {
        if (!cancelled) setLabelsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [labelsOpen, repoLabels, issue.owner, issue.repo]);

  useEffect(() => {
    if (!assigneesOpen || repoAssignees !== null) return;
    let cancelled = false;
    setAssigneesLoading(true);
    setAssigneesError(null);
    wsInvoke<RepoAssignee[]>(WORK_ITEM_COMMANDS.getRepoAssignees, { owner: issue.owner, repo: issue.repo }, { timeoutMs: 15000 })
      .then((list) => {
        if (!cancelled) setRepoAssignees(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setAssigneesError(errorText(err));
        setRepoAssignees([]);
      })
      .finally(() => {
        if (!cancelled) setAssigneesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [assigneesOpen, repoAssignees, issue.owner, issue.repo]);

  const params = { owner: issue.owner, repo: issue.repo, number: issue.number };
  const closed = issue.state === 'closed';
  const currentLabels = useMemo(
    () => (Array.isArray(issue.labels) ? issue.labels : []).map(toIssueLabel).filter((label) => label.name.length > 0),
    [issue.labels],
  );
  const currentLabelNames = useMemo(() => currentLabels.map((label) => label.name), [currentLabels]);
  const assigneeOptions = useMemo<ToggleOption[]>(() => {
    const query = assigneeFilter.trim().replace(/^@/, '').toLowerCase();
    const source: ToggleOption[] = repoAssignees ?? [];
    return query
      ? source.filter((user) => user.login.toLowerCase().includes(query) || (user.name ?? '').toLowerCase().includes(query))
      : source;
  }, [repoAssignees, assigneeFilter]);

  const submitComment = async () => {
    const body = commentDraft.trim();
    if (!body || commenting) return;
    setCommenting(true);
    setActionError(null);
    try {
      const result = await wsInvoke<IssueCommentResult>(WORK_ITEM_COMMANDS.createIssueComment, { ...params, body }, { timeoutMs: 15000 });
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
        { timeoutMs: 15000 },
      );
      onIssueChange(result.issue);
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setActionBusy(false);
    }
  };

  const updateLabels = async (names: string[]) => {
    if (labelBusy) return;
    setLabelBusy(true);
    setActionError(null);
    try {
      const result = await wsInvoke<IssueMutationResult>(WORK_ITEM_COMMANDS.setIssueLabels, { ...params, labels: names }, { timeoutMs: 15000 });
      onIssueChange(result.issue);
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setLabelBusy(false);
    }
  };

  const toggleLabel = (name: string) => {
    const next = currentLabelNames.includes(name)
      ? currentLabelNames.filter((entry) => entry !== name)
      : [...currentLabelNames, name];
    void updateLabels(next);
  };

  const updateAssignees = async (logins: string[]) => {
    if (assigneeBusy) return;
    setAssigneeBusy(true);
    setActionError(null);
    try {
      const result = await wsInvoke<IssueMutationResult>(WORK_ITEM_COMMANDS.setIssueAssignees, { ...params, assignees: logins }, { timeoutMs: 15000 });
      onIssueChange(result.issue);
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setAssigneeBusy(false);
    }
  };

  const toggleAssignee = (login: string) => {
    const next = issue.assignees.includes(login)
      ? issue.assignees.filter((entry) => entry !== login)
      : [...issue.assignees, login];
    void updateAssignees(next);
  };

  const deleteComment = async (comment: IssueComment) => {
    if (deletingCommentId) return;
    setDeletingCommentId(comment.id);
    setActionError(null);
    try {
      const result = await wsInvoke<IssueMutationResult>(
        WORK_ITEM_COMMANDS.deleteIssueComment,
        { ...params, comment_id: comment.id },
        { timeoutMs: 15000 },
      );
      onIssueChange(result.issue);
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setDeletingCommentId(null);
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
            <div className="relative">
              {labelsOpen ? <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setLabelsOpen(false)} /> : null}
              <button
                type="button"
                aria-expanded={labelsOpen}
                className="relative z-50 inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
                disabled={labelBusy}
                onClick={() => {
                  setAssigneesOpen(false);
                  setLabelsOpen((open) => !open);
                }}
              >
                {labelBusy ? 'Updating labels...' : 'Labels'}
              </button>
              {labelsOpen ? (
                <div
                  role="dialog"
                  aria-label="Edit labels"
                  className="absolute top-full left-0 z-50 mt-1 max-h-72 w-64 overflow-y-auto rounded-medium border border-default surface-floating py-1 shadow-floating-medium"
                >
                  {labelsLoading ? (
                    <div className="px-2 py-1.5 text-body-ui text-muted">Loading labels...</div>
                  ) : labelsError ? (
                    <div role="alert" className="px-2 py-1.5 text-body-ui text-danger">
                      {labelsError}
                    </div>
                  ) : (repoLabels ?? []).length === 0 ? (
                    <div className="px-2 py-1.5 text-body-ui text-muted">No labels in this repository</div>
                  ) : (
                    (repoLabels ?? []).map((label) => {
                      const selected = currentLabelNames.includes(label.name);
                      return (
                        <button
                          key={label.name}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={selected}
                          disabled={labelBusy}
                          className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                          onClick={() => toggleLabel(label.name)}
                        >
                          <span className="w-4 shrink-0 text-center text-caption" aria-hidden="true">
                            {selected ? '✓' : ''}
                          </span>
                          <IssueLabelChip label={label} />
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}
            </div>
            <div className="relative">
              {assigneesOpen ? <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setAssigneesOpen(false)} /> : null}
              <button
                type="button"
                aria-expanded={assigneesOpen}
                className="relative z-50 inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
                disabled={assigneeBusy}
                onClick={() => {
                  setLabelsOpen(false);
                  setAssigneeFilter('');
                  setAssigneesOpen((open) => !open);
                }}
              >
                {assigneeBusy ? 'Updating assignees...' : 'Assignees'}
              </button>
              {assigneesOpen ? (
                <div
                  role="dialog"
                  aria-label="Edit assignees"
                  className="absolute top-full left-0 z-50 mt-1 w-64 rounded-medium border border-default surface-floating py-1 shadow-floating-medium"
                >
                  <div className="px-2 pb-1">
                    <input
                      value={assigneeFilter}
                      aria-label="Search assignees"
                      placeholder="Search assignees..."
                      onChange={(event) => setAssigneeFilter(event.target.value)}
                      className="h-7 w-full rounded-medium border border-default bg-default px-2 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default placeholder:text-muted"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    {assigneesLoading ? (
                      <div className="px-2 py-1.5 text-body-ui text-muted">Loading assignees...</div>
                    ) : assigneesError ? (
                      <div role="alert" className="px-2 py-1.5 text-body-ui text-danger">
                        {assigneesError}
                      </div>
                    ) : assigneeOptions.length === 0 ? (
                      <div className="px-2 py-1.5 text-body-ui text-muted">No assignees found</div>
                    ) : (
                      assigneeOptions.map((user) => {
                        const selected = issue.assignees.includes(user.login);
                        return (
                          <button
                            key={user.login}
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={selected}
                            disabled={assigneeBusy}
                            className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                            onClick={() => toggleAssignee(user.login)}
                          >
                            <span className="w-4 shrink-0 text-center text-caption" aria-hidden="true">
                              {selected ? '✓' : ''}
                            </span>
                            <img
                              src={user.avatarUrl ?? githubAvatarUrl(user.login, 20)}
                              alt=""
                              className="size-5 shrink-0 rounded-full bg-neutral-muted"
                            />
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate">{user.login}</span>
                              {user.name ? <span className="truncate text-caption text-muted">{user.name}</span> : null}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          {currentLabels.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {currentLabels.map((label) => (
                <span key={label.name} className="inline-flex items-center gap-0.5">
                  <IssueLabelChip label={label} />
                  <button
                    type="button"
                    aria-label={`Remove label ${label.name}`}
                    disabled={labelBusy}
                    className="inline-flex size-5 items-center justify-center rounded-full text-caption text-muted hover:bg-control-transparent-hover hover:text-default disabled:opacity-50"
                    onClick={() => void updateLabels(currentLabelNames.filter((name) => name !== label.name))}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}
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
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span>Assignee</span>
                  {issue.assignees.map((login) => (
                    <span
                      key={login}
                      className="inline-flex items-center gap-1 rounded-full border border-default px-1.5 py-0.5 text-default"
                    >
                      <img src={githubAvatarUrl(login, 20)} alt="" className="size-4 rounded-full bg-neutral-muted" />
                      {login}
                      <button
                        type="button"
                        aria-label={`Unassign ${login}`}
                        disabled={assigneeBusy}
                        className="inline-flex size-4 items-center justify-center rounded-full text-caption text-muted hover:bg-control-transparent-hover hover:text-default disabled:opacity-50"
                        onClick={() => void updateAssignees(issue.assignees.filter((entry) => entry !== login))}
                      >
                        ×
                      </button>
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
                    <button
                      type="button"
                      aria-label={`Delete comment by ${comment.authorLogin}`}
                      disabled={deletingCommentId !== null}
                      className="ml-auto text-caption text-muted hover:text-danger disabled:opacity-50"
                      onClick={() => void deleteComment(comment)}
                    >
                      {deletingCommentId === comment.id ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                  <div className="whitespace-pre-wrap break-words px-3 py-2 text-body-ui leading-body-ui text-default">{comment.body}</div>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="flex gap-3 border-t border-default pt-4" aria-label="Add a comment">
          {currentUser ? (
            <img
              src={currentUser.avatarUrl || githubAvatarUrl(currentUser.login, 40)}
              alt=""
              className="size-7 shrink-0 rounded-full bg-neutral-muted"
            />
          ) : (
            <span className="size-7 shrink-0 rounded-full bg-neutral-muted" aria-hidden="true" />
          )}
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
