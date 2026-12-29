import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { wsInvoke } from '@/protocol/client';
import {
  WORK_ITEM_COMMANDS,
  githubAvatarUrl,
  type CreateIssueResult,
  type RepoAssignee,
} from '@shared/domain/workItems';
import { errorText } from './format';

export interface CreateIssueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  repositories: string[];
  initialRepoFullName?: string;
  onCreated?: (issue: CreateIssueResult['issue'], repository: string) => void;
}

const LAST_REPO_KEY = 'create-issue-last-repo';

function readLastRepo(): string | null {
  try {
    return localStorage.getItem(LAST_REPO_KEY);
  } catch {
    return null;
  }
}

function writeLastRepo(repo: string): void {
  try {
    localStorage.setItem(LAST_REPO_KEY, repo);
  } catch {
    return;
  }
}

export function CreateIssueDialog({ open, onOpenChange, repositories, initialRepoFullName, onCreated }: CreateIssueDialogProps) {
  const [repository, setRepository] = useState(initialRepoFullName ?? repositories[0] ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeQuery, setAssigneeQuery] = useState('');
  const [assignee, setAssignee] = useState<string | null>(null);
  const [assignees, setAssignees] = useState<RepoAssignee[]>([]);
  const [assigneesLoading, setAssigneesLoading] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [createMore, setCreateMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const hasInput = title.trim().length > 0 || description.trim().length > 0 || assigneeQuery.trim().length > 0;

  const repoOptions = useMemo(() => {
    if (initialRepoFullName && !repositories.includes(initialRepoFullName)) return [initialRepoFullName, ...repositories];
    return repositories;
  }, [repositories, initialRepoFullName]);

  useEffect(() => {
    if (!open) return;
    const last = readLastRepo();
    const preferred = initialRepoFullName ?? (last && repoOptions.includes(last) ? last : repoOptions[0]) ?? '';
    setRepository(preferred);
    setTitle('');
    setDescription('');
    setAssigneeQuery('');
    setAssignee(null);
    setError(null);
    setCreateMore(false);
    const frame = requestAnimationFrame(() => titleRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, initialRepoFullName, repoOptions]);

  const [owner = '', repo = ''] = repository.split('/');

  useEffect(() => {
    if (!open || !owner || !repo) return;
    let cancelled = false;
    setAssigneesLoading(true);
    wsInvoke<RepoAssignee[]>(WORK_ITEM_COMMANDS.getRepoAssignees, { owner, repo }, { timeoutMs: 8000 })
      .then((list) => {
        if (!cancelled) setAssignees(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setAssignees([]);
      })
      .finally(() => {
        if (!cancelled) setAssigneesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, owner, repo]);

  const assigneeOptions = useMemo(() => {
    const query = assigneeQuery.trim().replace(/^@/, '').toLowerCase();
    const filtered = query
      ? assignees.filter((user) => user.login.toLowerCase().includes(query) || (user.name ?? '').toLowerCase().includes(query))
      : assignees;
    return filtered.slice(0, 8);
  }, [assignees, assigneeQuery]);

  if (!open) return null;

  const close = () => {
    setDiscardOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (submitting) return;
    if (hasInput) {
      setDiscardOpen(true);
      return;
    }
    close();
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setAssigneeQuery('');
    setAssignee(null);
    setError(null);
    requestAnimationFrame(() => titleRef.current?.focus());
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (submitting || title.trim().length === 0 || !owner || !repo) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await wsInvoke<CreateIssueResult>(WORK_ITEM_COMMANDS.createIssue, {
        owner,
        repo,
        title: title.trim(),
        body: description.trim() || undefined,
        assignees: assignee ? [assignee] : undefined,
      });
      writeLastRepo(repository);
      onCreated?.(result.issue, repository);
      if (createMore) resetForm();
      else close();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      void submit();
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      requestClose();
    }
  };

  const showRepoSelect = repoOptions.length > 1;
  const hasRepository = Boolean(owner && repo);

  return (
    <div className="fixed inset-0 z-dialog flex items-center justify-center">
      <div className="fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)] transition-none" onClick={requestClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-issue-heading"
        data-window-dialog-position=""
        className="fixed pixel-center z-dialog flex max-h-[calc(100dvh-3rem)] w-[720px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-large surface-overlay text-default"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 border-b border-default px-4 py-3">
          <span id="create-issue-heading" className="flex-1 text-body-medium font-semibold text-default">
            Create new issue
            {showRepoSelect || !hasRepository ? '' : ` in ${repository}`}
          </span>
          <button type="button" aria-label="Close" className="inline-flex size-7 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default" onClick={requestClose}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path fill="currentColor" d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
            </svg>
          </button>
        </div>
        <form className="flex flex-col gap-4 overflow-y-auto px-5 py-4" onSubmit={submit}>
          {!hasRepository ? (
            <div role="status" className="rounded-medium border border-default bg-muted px-3 py-2 text-body-small text-muted">
              No repositories available. Connect your GitHub account or create a repository first.
            </div>
          ) : null}
          {showRepoSelect ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="issue-repo" className="text-body-medium font-semibold text-default">
                Repository
              </label>
              <select
                id="issue-repo"
                aria-required="true"
                className="flex h-8 w-full items-center gap-2 rounded-medium border border-default bg-default px-2 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default"
                value={repository}
                disabled={submitting}
                onChange={(event) => setRepository(event.target.value)}
              >
                {repoOptions.map((fullName) => (
                  <option key={fullName} value={fullName}>
                    {fullName}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="issue-title" className="text-body-medium font-semibold text-default">
              Add a title
            </label>
            <input
              id="issue-title"
              ref={titleRef}
              aria-required="true"
              value={title}
              placeholder="Title"
              autoFocus
              disabled={submitting}
              onChange={(event) => setTitle(event.target.value)}
              className="h-8 w-full rounded-medium border border-default bg-default px-2 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default placeholder:text-muted"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label id="issue-description-label" htmlFor="issue-description" className="text-body-medium font-semibold text-default">
              Add a description <span className="font-normal text-muted">(optional)</span>
            </label>
            <textarea
              id="issue-description"
              aria-labelledby="issue-description-label"
              value={description}
              placeholder="Type your description here..."
              rows={10}
              disabled={submitting}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full resize-y rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default placeholder:text-muted"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="issue-assignee" className="flex flex-col gap-1.5 text-body-medium font-semibold text-default">
              <span>
                Assignee <span className="font-normal text-muted">(optional)</span>
              </span>
            </label>
            <div className="relative">
              <input
                id="issue-assignee"
                role="combobox"
                aria-expanded={assigneeOpen}
                aria-controls="issue-assignee-listbox"
                aria-autocomplete="list"
                value={assigneeQuery}
                placeholder="Search assignees..."
                disabled={submitting}
                onFocus={() => setAssigneeOpen(true)}
                onBlur={() => window.setTimeout(() => setAssigneeOpen(false), 120)}
                onChange={(event) => {
                  setAssigneeQuery(event.target.value);
                  setAssignee(null);
                  setAssigneeOpen(true);
                }}
                className="h-8 w-full rounded-medium border border-default bg-default px-2 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default placeholder:text-muted"
              />
              {assigneeOpen ? (
                <div
                  id="issue-assignee-listbox"
                  role="listbox"
                  className="absolute top-full left-0 z-[60] mt-1 max-h-64 w-full overflow-y-auto rounded-medium border border-default surface-floating py-1 shadow-floating-medium"
                >
                  {assigneesLoading ? (
                    <div className="px-2 py-1.5 text-body-ui text-muted">Loading assignees...</div>
                  ) : assigneeOptions.length === 0 ? (
                    <div className="px-2 py-1.5 text-body-ui text-muted">No assignees found</div>
                  ) : (
                    <>
                      {assigneeOptions.map((user) => (
                        <button
                          key={user.login}
                          type="button"
                          role="option"
                          aria-selected={assignee === user.login}
                          className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setAssignee(user.login);
                            setAssigneeQuery(user.login);
                            setAssigneeOpen(false);
                          }}
                        >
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
                      ))}
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </form>
        <div className="border-t border-default px-5 py-3">
          {error ? (
            <div role="alert" className="mb-3 flex items-start gap-2 rounded-medium border border-default bg-danger-muted px-3 py-2 text-body-ui">
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="mt-px shrink-0 text-danger">
                <path fill="currentColor" d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-3.5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4.5Zm0 7.25a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
              </svg>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Failed to create issue</p>
                <p data-selectable="true" className="mt-1 whitespace-pre-wrap break-words text-muted">
                  {error}
                </p>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-end gap-3">
            <label className="flex items-center gap-2 text-body-small font-medium text-default">
              <input
                type="checkbox"
                checked={createMore}
                disabled={submitting}
                className="size-4"
                onChange={(event) => setCreateMore(event.target.checked)}
              />
              Create more
            </label>
            <button
              type="button"
              className="h-7 rounded-medium px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
              disabled={submitting}
              onClick={requestClose}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="create-issue-submit"
              aria-label="Create"
              disabled={title.trim().length === 0 || !repository || submitting}
              onClick={() => void submit()}
              className="inline-flex h-7 items-center gap-1.5 rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis aria-disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create'}
            </button>
          </div>
        </div>
      </div>
      {discardOpen ? (
        <div className="fixed pixel-center z-dialog flex w-[384px] max-w-[calc(100vw-3rem)] flex-col gap-2 rounded-large surface-overlay p-5 text-default">
          <h2 className="text-title-small font-semibold">Discard unsaved changes?</h2>
          <p className="text-body-ui leading-body-ui text-muted">Your issue draft will be lost.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className="h-7 rounded-medium px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
              onClick={() => setDiscardOpen(false)}
            >
              Keep editing
            </button>
            <button
              type="button"
              className="h-7 rounded-medium bg-[var(--background-color-danger-emphasis)] px-2.5 text-body-ui font-medium text-on-emphasis"
              onClick={close}
            >
              Discard
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
