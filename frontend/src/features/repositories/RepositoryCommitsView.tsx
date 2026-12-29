import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { RepositoryCommit, RepositorySummary } from '@shared/domain/repositories';
import { showToast } from '@/stores/notificationStore';
import { fetchRepositoryCommits, type RepositoryCommitsResult } from './api';
import { BranchPicker } from './BranchPicker';
import { CommitAuthors } from './CommitAuthors';
import { CommitMessage } from './CommitMessage';
import { codePath, commitPath, commitsPath, formatDateHeading, formatRelativeTime, shortSha } from './format';
import { CommitIcon, CopyIcon, RepoIcon } from './icons';
import { Button, InlineBanner, Label, Spinner } from './ui';

type CommitsState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; data: RepositoryCommitsResult };

export interface RepositoryCommitsViewProps {
  repository: RepositorySummary;
  reference?: string;
  path?: string;
}

interface CommitGroup {
  key: string;
  label: string;
  commits: RepositoryCommit[];
}

function groupCommitsByDate(commits: RepositoryCommit[]): CommitGroup[] {
  const groups = new Map<string, CommitGroup>();
  for (const commit of commits) {
    const date = new Date(commit.committedAt);
    const key = date.toDateString();
    const existing = groups.get(key);
    if (existing) {
      existing.commits.push(commit);
    } else {
      groups.set(key, { key, label: formatDateHeading(commit.committedAt), commits: [commit] });
    }
  }
  return [...groups.values()];
}

function copyText(text: string): void {
  void navigator.clipboard.writeText(text).catch(() => undefined);
}

function CommitRow({ commit, repository }: { commit: RepositoryCommit; repository: RepositorySummary }) {
  const navigate = useNavigate();
  const short = shortSha(commit.sha);
  const title = commit.message.trim() || `View commit ${short}`;
  const handleClick = (event: MouseEvent<HTMLLIElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.detail === 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('a, button')) return;
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    navigate(commitPath(repository.owner, repository.name, commit.sha));
  };
  const target = commitPath(repository.owner, repository.name, commit.sha);
  return (
    <li
      className="relative flex cursor-default flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-muted px-4 py-3 last:border-b-0 hover:bg-control-transparent-hover"
      onClick={handleClick}
    >
      <Link
        to={target}
        aria-label={title}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) event.preventDefault();
        }}
        className="absolute inset-0 rounded-small focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      />
      <div className="relative min-w-0 flex-[1_1_24rem]" data-selectable="true">
        <CommitMessage
          message={commit.message}
          owner={repository.owner}
          repo={repository.name}
          pullRequestNumber={commit.pullRequestNumber}
          htmlUrl={repository.htmlUrl}
        />
        <div className="mt-1 flex flex-wrap items-baseline gap-x-1 gap-y-1 text-body-small text-muted">
          <CommitAuthors author={commit.author} coauthors={commit.coauthors} />
          <span>committed</span>
          <time dateTime={commit.committedAt} title={new Date(commit.committedAt).toLocaleString()}>
            {formatRelativeTime(commit.committedAt)}
          </time>
        </div>
      </div>
      <div className="relative ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
        {commit.signature?.state === 'VALID' ? (
          <Label variant="success" className="mr-2 bg-default font-normal">
            Verified
          </Label>
        ) : null}
        <div className="flex items-center gap-2">
          <code className="text-body-small text-muted" data-selectable="true">
            {short}
          </code>
          <button
            type="button"
            aria-label={`Copy commit hash ${short}`}
            title="Copy full commit hash"
            onClick={() => copyText(commit.sha)}
            className="flex size-7 items-center justify-center rounded-medium text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          >
            <CopyIcon size={16} />
          </button>
          <Link
            to={codePath(repository.owner, repository.name, '', commit.sha)}
            aria-label={`Browse files at ${short}`}
            title="Browse files at this commit"
            className="flex size-7 items-center justify-center rounded-medium text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          >
            <RepoIcon size={16} />
          </Link>
        </div>
      </div>
    </li>
  );
}

function CommitTimeline({ commits, repository }: { commits: RepositoryCommit[]; repository: RepositorySummary }) {
  const groups = useMemo(() => groupCommitsByDate(commits), [commits]);
  return (
    <div className="pt-1 [&_a]:cursor-default [&_button]:cursor-default [&_[data-selectable=true]]:cursor-default!">
      {groups.map((group) => (
        <section key={group.key} className="relative ml-2 border-l border-muted pb-6 pl-6 last:pb-0">
          <span aria-hidden="true" className="absolute -left-2 top-1 flex size-4 items-center justify-center rounded-full bg-default text-muted">
            <CommitIcon size={16} />
          </span>
          <h2 className="mb-3 text-body-ui font-normal text-muted" data-selectable="true">
            {group.label}
          </h2>
          <ul aria-labelledby={group.key} className="overflow-hidden rounded-medium border border-default">
            {group.commits.map((commit) => (
              <CommitRow key={commit.sha} commit={commit} repository={repository} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function RepositoryCommitsView({ repository, reference, path = '' }: RepositoryCommitsViewProps) {
  const navigate = useNavigate();
  const [state, setState] = useState<CommitsState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | undefined>(undefined);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const refreshedRef = useRef(false);
  const target = useMemo(
    () => ({ owner: repository.owner, repo: repository.name, accountId: repository.githubAccountId }),
    [repository.owner, repository.name, repository.githubAccountId],
  );
  const requestReference = reference || 'HEAD';

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setState({ status: 'loading' });
    setLoadingMore(false);
    setLoadMoreError(undefined);
    setNextCursor(null);
    fetchRepositoryCommits({ target, reference: requestReference, path }, controller.signal)
      .then((result) => {
        if (!active) return;
        setState({ status: 'ready', data: result });
        setNextCursor(result.nextCursor ?? null);
        if (refreshedRef.current) {
          refreshedRef.current = false;
          showToast({ title: 'Commit history updated.', type: 'success' });
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({ status: 'error', error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [path, reloadToken, requestReference, repository.fullName, target]);

  const resolvedReference =
    state.status === 'ready' ? state.data.reference ?? state.data.commitSha ?? requestReference : requestReference;

  const loadMore = () => {
    if (state.status !== 'ready' || loadingMore || !nextCursor) return;
    setLoadingMore(true);
    setLoadMoreError(undefined);
    const cursor = nextCursor;
    fetchRepositoryCommits({ target, reference: resolvedReference, path, after: cursor })
      .then((result) => {
        setState((current) => {
          if (current.status !== 'ready') return current;
          const merged = new Map<string, RepositoryCommit>();
          for (const commit of current.data.commits) merged.set(commit.sha, commit);
          for (const commit of result.commits) merged.set(commit.sha, commit);
          return { status: 'ready', data: { ...current.data, commits: [...merged.values()], nextCursor: result.nextCursor ?? null } };
        });
        setNextCursor(result.nextCursor ?? null);
      })
      .catch((error: unknown) => {
        setLoadMoreError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => setLoadingMore(false));
  };

  const retry = () => {
    refreshedRef.current = true;
    setReloadToken((value) => value + 1);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-6 pt-5">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <BranchPicker
            repository={repository}
            reference={reference || (state.status === 'ready' ? state.data.reference : undefined)}
            defaultBranch={repository.defaultBranch}
            onChange={(nextReference) => navigate(commitsPath(repository.owner, repository.name, nextReference, path))}
          />
          {path ? (
            <p className="text-body-small text-muted wrap-anywhere" data-selectable="true">
              History for {path}
            </p>
          ) : null}
        </div>
        <Button size="small" variant="invisible" aria-label="Refresh commits" onClick={retry}>
          Refresh
        </Button>
      </div>

      {state.status === 'loading' ? (
        <div className="flex min-h-40 flex-1 items-center justify-center">
          <span className="flex items-center gap-2 text-body-ui text-muted">
            <Spinner size="small" srText={null} />
            <span>Loading commits…</span>
          </span>
        </div>
      ) : state.status === 'error' ? (
        <div role="alert" className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <h2 className="text-title-small font-semibold text-default">Commits couldn't be loaded</h2>
          <p className="mt-1.5 break-words text-body-ui text-muted">{state.error}</p>
          <div className="mt-4 flex gap-2">
            <Button onClick={retry}>Retry</Button>
          </div>
        </div>
      ) : (
        <>
          {state.data.commits.length === 0 ? (
            <p className="text-body-ui text-muted">No commits found. Choose another branch to view its history.</p>
          ) : (
            <CommitTimeline commits={state.data.commits} repository={repository} />
          )}
          {loadMoreError ? (
            <div className="mt-4">
              <InlineBanner tone="error">
                <span data-selectable="true">
                  Couldn't load more commits: {loadMoreError}. Try Load more again.
                </span>
              </InlineBanner>
            </div>
          ) : null}
          {nextCursor ? (
            <div className="mt-4 px-2 pb-3">
              <Button
                variant="invisible"
                size="small"
                block
                aria-disabled={loadingMore || undefined}
                aria-busy={loadingMore}
                leadingVisual={loadingMore ? <Spinner size="small" srText={null} /> : undefined}
                onClick={loadMore}
              >
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
