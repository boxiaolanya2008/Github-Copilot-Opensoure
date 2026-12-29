import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RepositoryCommitDetail, RepositoryCommitFile, RepositorySummary } from '@shared/domain/repositories';
import { fetchRepositoryCommit } from './api';
import { CommitAuthors } from './CommitAuthors';
import { codePath, formatRelativeTime, pullsPath, shortSha } from './format';
import { Button, Spinner } from './ui';

type DetailState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; commit: RepositoryCommitDetail };

export interface RepositoryCommitDetailViewProps {
  repository: RepositorySummary;
  sha: string;
}

const SHA_PATTERN = /^[0-9a-f]{7,64}$/i;

export function DiffStat({ insertions, deletions, size = 'small' }: { insertions: number; deletions: number; size?: 'small' | 'ui' }) {
  if (insertions === 0 && deletions === 0) return null;
  const sizeClass = size === 'ui' ? 'text-body-ui leading-body-ui' : 'text-body-small';
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${sizeClass}`}>
      {insertions > 0 ? <span className="text-success">+{insertions}</span> : null}
      {deletions > 0 ? <span className="text-danger">-{deletions}</span> : null}
    </span>
  );
}

function CommitMessageBlock({ message }: { message: string }) {
  const trimmed = message.trimEnd();
  const newline = trimmed.indexOf('\n');
  const title = newline === -1 ? trimmed : trimmed.slice(0, newline).replace(/\r$/, '');
  const body = newline === -1 ? '' : trimmed.slice(newline + 1).replace(/^(?:\r?\n)+/, '');
  return (
    <div data-commit-message="">
      <h2 className="font-mono text-body-medium font-semibold text-default wrap-anywhere" data-selectable="true">
        {title}
      </h2>
      {body ? (
        <p className="mt-2 whitespace-pre-wrap font-mono text-body-small text-muted wrap-anywhere" data-commit-description="" data-selectable="true">
          {body}
        </p>
      ) : null}
    </div>
  );
}

function statusLabel(status: RepositoryCommitFile['status']): string {
  switch (status) {
    case 'added':
      return 'Added';
    case 'deleted':
      return 'Deleted';
    case 'renamed':
      return 'Renamed';
    case 'copied':
      return 'Copied';
    default:
      return 'Modified';
  }
}

function DiffLines({ patch }: { patch: string }) {
  const lines = patch.split('\n');
  return (
    <div className="overflow-x-auto font-mono text-body-small leading-[20px]">
      {lines.map((line, index) => {
        const kind = line.startsWith('+') ? 'add' : line.startsWith('-') ? 'del' : 'context';
        const rowClass = kind === 'add' ? 'diff-row-add' : kind === 'del' ? 'diff-row-del' : '';
        return (
          <div key={index} className={`flex min-h-5 min-w-0 whitespace-pre ${rowClass}`}>
            <span className="w-8 shrink-0 select-none pr-2 text-right text-muted" aria-hidden="true">
              {kind === 'add' ? '+' : kind === 'del' ? '-' : ' '}
            </span>
            <span className="min-w-0 flex-1 text-default" data-selectable="true">
              {line.replace(/^[+-]/, '') || ' '}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function RepositoryCommitDetailView({ repository, sha }: RepositoryCommitDetailViewProps) {
  const [state, setState] = useState<DetailState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const target = useMemo(
    () => ({ owner: repository.owner, repo: repository.name, accountId: repository.githubAccountId }),
    [repository.owner, repository.name, repository.githubAccountId],
  );
  const validSha = SHA_PATTERN.test(sha);

  useEffect(() => {
    if (!validSha) {
      setState({ status: 'error', error: 'Commit not found' });
      return;
    }
    let active = true;
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetchRepositoryCommit(target, sha, controller.signal)
      .then((commit) => {
        if (!active) return;
        setState({ status: 'ready', commit });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({ status: 'error', error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadToken, repository.fullName, sha, target, validSha]);

  if (state.status === 'loading') {
    return (
      <div className="flex flex-1 items-center justify-center">
        <span className="flex items-center gap-2 text-body-ui text-muted">
          <Spinner size="small" srText={null} />
          <span>Loading commit…</span>
        </span>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div role="alert" className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <h2 className="text-title-small font-semibold text-default">Commit couldn't be loaded</h2>
        <p className="mt-1.5 break-words text-body-ui text-muted">{state.error}</p>
        <div className="mt-4 flex gap-2">
          <Button onClick={() => setReloadToken((value) => value + 1)}>Retry</Button>
        </div>
      </div>
    );
  }

  const commit = state.commit;
  const short = shortSha(commit.sha);
  const files = commit.files ?? [];
  const hasFiles = files.length > 0;
  const activeFile = selectedPath ? files.find((file) => file.path === selectedPath) ?? files[0] : files[0];
  const stats = commit.stats ?? {
    insertions: files.reduce((sum, file) => sum + file.additions, 0),
    deletions: files.reduce((sum, file) => sum + file.deletions, 0),
  };
  const author = {
    name: commit.authorName,
    avatarUrl: commit.authorAvatarUrl,
    user: commit.authorLogin ? { login: commit.authorLogin } : null,
  };

  const header = (
    <section aria-labelledby="repository-commit-heading" className={`py-3 ${hasFiles ? 'w-[var(--diff-viewport-width,100%)]' : 'border-b border-muted px-4'}`}>
      <h1 id="repository-commit-heading" className="sr-only">
        Commit {short}
      </h1>
      <CommitMessageBlock message={commit.message} />
    </section>
  );

  const metaRow = (
    <div className="flex shrink-0 flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-muted px-4 py-2 text-body-ui [&_a]:cursor-default [&_button]:cursor-default [&_[data-selectable=true]]:cursor-default!">
      <CommitAuthors author={author} coauthors={commit.coauthors} />
      <span data-selectable="true">
        <time dateTime={commit.committedAt} title={new Date(commit.committedAt).toLocaleString()} className="text-muted">
          {formatRelativeTime(commit.committedAt)}
        </time>
      </span>
      {commit.pullRequestBaseRef ? (
        <span className="inline-flex items-baseline gap-0.5 border-l border-muted pl-3 text-muted">
          <code className="text-body-small" data-selectable="true">
            {commit.pullRequestBaseRef}
          </code>
        </span>
      ) : null}
      {commit.pullRequestNumber != null ? (
        <Link to={pullsPath(repository.owner, repository.name, commit.pullRequestNumber)} className="inline-flex items-baseline gap-1 text-accent underline-offset-2 hover:underline" data-selectable="true">
          <span>#{commit.pullRequestNumber}</span>
        </Link>
      ) : null}
      {commit.parentCount > 0 ? (
        <span className={`inline-flex shrink-0 items-baseline gap-1 text-muted ${commit.pullRequestNumber == null ? '' : 'border-l border-muted pl-3'}`}>
          <span>
            {commit.parentCount} {commit.parentCount === 1 ? 'parent' : 'parents'}
          </span>
          {commit.parentShas.map((parentSha) => (
            <Link key={parentSha} to={`/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/commits/${parentSha}`} aria-label={`${shortSha(parentSha)}, parent commit`} className="rounded-small px-1 text-muted underline-offset-2 hover:underline">
              <code className="text-body-small">{shortSha(parentSha)}</code>
            </Link>
          ))}
        </span>
      ) : null}
      <span aria-hidden="true" className="min-w-4 flex-1 self-center" />
      <span className="inline-flex items-baseline gap-2 text-muted">
        <code className="text-body-small" data-selectable="true">
          {short}
        </code>
        <DiffStat insertions={stats.insertions} deletions={stats.deletions} />
      </span>
    </div>
  );

  if (!hasFiles) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {metaRow}
        <section aria-labelledby="repository-commit-heading" tabIndex={0} className="min-h-0 min-w-0 flex-1 overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default">
          {header}
          <p className="p-4 text-body-ui text-muted">This commit has no file changes.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {metaRow}
      <div className="relative flex min-h-0 flex-1">
        <aside className="flex h-full w-2/5 max-w-[280px] shrink-0 flex-col border-r border-muted">
          <div className="flex shrink-0 items-center justify-between border-b border-muted px-3 py-2 text-body-small font-medium text-muted">
            <span>Changed files</span>
            <span>{files.length}</span>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto p-1">
            {files.map((file) => {
              const active = activeFile?.path === file.path;
              return (
                <li key={file.path}>
                  <button
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`flex w-full min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-small outline-none hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default ${
                      active ? 'bg-control-transparent-selected text-default' : 'text-default'
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate font-mono" title={file.path}>
                      {file.path}
                    </span>
                    <DiffStat insertions={file.additions} deletions={file.deletions} />
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
        <div className="min-h-0 min-w-0 flex-1 overflow-auto">
          <section aria-labelledby="repository-commit-heading" className="min-w-0">
            {header}
            {activeFile ? (
              <div className="mx-4 mb-4 overflow-hidden rounded-medium border border-default">
                <div className="flex flex-wrap items-center gap-2 border-b border-default bg-muted px-3 py-2 text-body-small">
                  <span className="min-w-0 flex-1 truncate font-mono text-default">{activeFile.path}</span>
                  <span className="shrink-0 text-muted">{statusLabel(activeFile.status)}</span>
                  <DiffStat insertions={activeFile.additions} deletions={activeFile.deletions} />
                  <Link
                    to={codePath(repository.owner, repository.name, activeFile.path, commit.sha)}
                    className="shrink-0 text-accent underline-offset-2 hover:underline"
                  >
                    View file
                  </Link>
                </div>
                {activeFile.patch ? (
                  <DiffLines patch={activeFile.patch} />
                ) : (
                  <p className="p-3 text-body-small text-muted">No diff available for this file.</p>
                )}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
