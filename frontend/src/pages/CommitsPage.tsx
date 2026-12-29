import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { RepositoryCommit } from '@shared/domain/repositories';
import { timeAgo } from '@/lib/utils';
import {
  commitKey,
  commitsKey,
  ensureCommitDetail,
  ensureCommits,
  loadRepositories,
  repoKey,
  repositoryStore,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { CommitDetailPanel } from '@/features/repositories/CommitDetailPanel';
import { RepositoryEmpty, RepositoryError, RepositoryLoading } from '@/features/repositories/StateViews';
import { authorInitial, commitSubject, shortSha } from '@/features/repositories/format';
import { repoBaseHref, repoCommitHref, repoCommitsHref } from '@/features/repositories/paths';
import '@/features/repositories/repositories.css';

const FEED_LIMIT = 12;
const ALL_REPOSITORIES = 'all';

interface FeedEntry {
  commit: RepositoryCommit;
  owner: string;
  name: string;
}

export default function CommitsPage() {
  const params = useParams();
  const sha = params.sha ?? '';
  if (sha) return <GlobalCommitDetail sha={sha} />;
  return <GlobalCommitFeed />;
}

function GlobalCommitFeed() {
  const [scope, setScope] = useState(ALL_REPOSITORIES);
  const [refreshing, setRefreshing] = useState(false);

  const repositories = useRepositoryStore((state) => state.list);
  const listLoading = useRepositoryStore((state) => state.listLoading);
  const listError = useRepositoryStore((state) => state.listError);
  const commits = useRepositoryStore((state) => state.commits);
  const commitsLoading = useRepositoryStore((state) => state.commitsLoading);
  const commitsErrors = useRepositoryStore((state) => state.commitsErrors);

  useEffect(() => {
    void loadRepositories();
  }, []);

  const targetRepositories = useMemo(
    () => (scope === ALL_REPOSITORIES ? repositories : repositories.filter((item) => repoKey(item.owner, item.name) === scope)),
    [repositories, scope],
  );

  useEffect(() => {
    for (const item of targetRepositories) {
      void ensureCommits(item.owner, item.name, item.defaultBranch || 'main', FEED_LIMIT);
    }
  }, [targetRepositories]);

  const entries = useMemo(() => {
    const list: FeedEntry[] = [];
    for (const item of targetRepositories) {
      const result = commits[commitsKey(item.owner, item.name, item.defaultBranch || 'main', FEED_LIMIT)];
      if (!result) continue;
      for (const commit of result.commits) list.push({ commit, owner: item.owner, name: item.name });
    }
    list.sort((left, right) => new Date(right.commit.committedAt).getTime() - new Date(left.commit.committedAt).getTime());
    return list;
  }, [commits, targetRepositories]);

  const loading = targetRepositories.some((item) => {
    const key = commitsKey(item.owner, item.name, item.defaultBranch || 'main', FEED_LIMIT);
    return Boolean(commitsLoading[key]) && !commits[key];
  });
  const errors = targetRepositories
    .map((item) => commitsErrors[commitsKey(item.owner, item.name, item.defaultBranch || 'main', FEED_LIMIT)])
    .filter((message): message is string => Boolean(message));

  const refresh = async () => {
    setRefreshing(true);
    await loadRepositories(true);
    const latest = repositoryStore.getState().list;
    const scoped = scope === ALL_REPOSITORIES ? latest : latest.filter((item) => repoKey(item.owner, item.name) === scope);
    await Promise.all(scoped.map((item) => ensureCommits(item.owner, item.name, item.defaultBranch || 'main', FEED_LIMIT, true)));
    setRefreshing(false);
  };

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; entries: FeedEntry[] }>();
    for (const entry of entries) {
      const date = new Date(entry.commit.committedAt);
      const key = Number.isNaN(date.getTime()) ? 'unknown' : date.toDateString();
      let group = map.get(key);
      if (!group) {
        const label = Number.isNaN(date.getTime())
          ? 'Unknown date'
          : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        group = { key, label, entries: [] };
        map.set(key, group);
      }
      group.entries.push(entry);
    }
    return [...map.values()];
  }, [entries]);

  return (
    <div className="page stack repo-commits-global">
      <header className="page-header">
        <div>
          <h1>Commits</h1>
          <p className="page-subtitle">Recent commit activity across repositories in the workspace.</p>
        </div>
        <div className="row">
          <select
            className="ui-select repo-scope-select"
            aria-label="Filter commits by repository"
            value={scope}
            onChange={(event) => setScope(event.target.value)}
          >
            <option value={ALL_REPOSITORIES}>All repositories</option>
            {repositories.map((item) => {
              const value = repoKey(item.owner, item.name);
              return (
                <option key={item.id} value={value}>
                  {item.owner}/{item.name}
                </option>
              );
            })}
          </select>
          <button type="button" className="ui-btn" disabled={refreshing} onClick={() => void refresh()}>
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </header>

      {listError && repositories.length === 0 ? (
        <RepositoryError title="Repositories could not be loaded" description={listError} onRetry={() => void loadRepositories(true)} />
      ) : listLoading && repositories.length === 0 ? (
        <RepositoryLoading label="Loading commits..." />
      ) : repositories.length === 0 ? (
        <RepositoryEmpty
          title="No repositories yet"
          description="Add or create a repository to see its commit history here."
          action={
            <Link className="ui-btn ui-btn--sm" to="/code">
              Browse code
            </Link>
          }
        />
      ) : loading && entries.length === 0 ? (
        <RepositoryLoading label="Loading commits..." />
      ) : errors.length > 0 && entries.length === 0 ? (
        <RepositoryError
          title="Commit history could not be loaded"
          description={errors[0]}
          onRetry={() => void refresh()}
        />
      ) : entries.length === 0 ? (
        <RepositoryEmpty title="No commits found" description="No commits were found for the selected repositories." />
      ) : (
        <div className="repo-commit-timeline">
          {groups.map((group) => (
            <section className="repo-commit-day" key={group.key}>
              <h2 className="repo-commit-day-label">{group.label}</h2>
              <ul className="repo-commit-list">
                {group.entries.map(({ commit, owner, name }) => (
                  <li className="repo-commit-row" key={`${owner}/${name}:${commit.sha}`}>
                    <span className="repo-commit-avatar" aria-hidden="true">
                      {authorInitial(commit.author.login, commit.author.name)}
                    </span>
                    <div className="repo-commit-main">
                      <Link className="repo-commit-subject" to={repoCommitHref(owner, name, commit.sha)}>
                        {commitSubject(commit.message)}
                      </Link>
                      <div className="repo-commit-meta">
                        <span>{commit.author.name}</span>
                        <span className="subtle">committed {timeAgo(commit.committedAt)}</span>
                        <Link className="ui-badge" to={repoBaseHref(owner, name)}>
                          {owner}/{name}
                        </Link>
                      </div>
                    </div>
                    <div className="repo-commit-side">
                      <span className="repo-diff-add">+{commit.additions}</span>
                      <span className="repo-diff-del">-{commit.deletions}</span>
                      <Link className="repo-commit-sha mono" to={repoCommitHref(owner, name, commit.sha)} title={commit.sha}>
                        {shortSha(commit.sha)}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

interface LocatedCommit {
  owner: string;
  name: string;
  sha: string;
}

function GlobalCommitDetail({ sha }: { sha: string }) {
  const [status, setStatus] = useState<'searching' | 'found' | 'not-found' | 'error'>('searching');
  const [located, setLocated] = useState<LocatedCommit | null>(null);
  const commitMap = useRepositoryStore((state) => state.commitDetails);
  const commitErrors = useRepositoryStore((state) => state.commitDetailErrors);

  useEffect(() => {
    let cancelled = false;
    async function locate() {
      setStatus('searching');
      setLocated(null);
      await loadRepositories();
      const repositories = repositoryStore.getState().list;
      if (repositoryStore.getState().listError && repositories.length === 0) {
        if (!cancelled) setStatus('error');
        return;
      }
      const wanted = sha.toLowerCase();
      for (const item of repositories) {
        if (cancelled) return;
        const result = await ensureCommits(item.owner, item.name, item.defaultBranch || 'main', 50);
        const match = result?.commits.find((commit) => commit.sha.startsWith(wanted));
        if (match) {
          await ensureCommitDetail(item.owner, item.name, match.sha);
          if (cancelled) return;
          setLocated({ owner: item.owner, name: item.name, sha: match.sha });
          setStatus('found');
          return;
        }
      }
      if (!cancelled) setStatus('not-found');
    }
    void locate();
    return () => {
      cancelled = true;
    };
  }, [sha]);

  if (status === 'searching') {
    return (
      <div className="page stack">
        <RepositoryLoading label="Locating commit..." />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="page stack">
        <RepositoryError
          title="Commit could not be loaded"
          description={repositoryStore.getState().listError ?? 'Repositories are unavailable.'}
          onRetry={() => void loadRepositories(true)}
        />
      </div>
    );
  }

  if (status === 'not-found' || !located) {
    return (
      <div className="page stack">
        <RepositoryEmpty
          title="Commit unavailable"
          description={`No repository in the workspace contains commit ${shortSha(sha)}.`}
          action={
            <Link className="ui-btn ui-btn--sm" to="/commits">
              Back to commits
            </Link>
          }
        />
      </div>
    );
  }

  const cacheKey = commitKey(located.owner, located.name, located.sha);
  const commit = commitMap[cacheKey];
  const error = commitErrors[cacheKey] ?? null;

  return (
    <div className="page stack repo-commit-page">
      <nav className="repo-crumbs" aria-label="Breadcrumb">
        <Link to="/commits">commits</Link>
        <span className="repo-crumb-sep" aria-hidden="true">
          /
        </span>
        <Link to={repoBaseHref(located.owner, located.name)}>
          {located.owner}/{located.name}
        </Link>
        <span className="repo-crumb-sep" aria-hidden="true">
          /
        </span>
        <span className="mono">{shortSha(located.sha)}</span>
      </nav>

      <header className="repo-section-head">
        <div>
          <h2 className="repo-section-title">Commit {shortSha(located.sha)}</h2>
          <p className="page-subtitle">
            In{' '}
            <Link to={repoCommitsHref(located.owner, located.name)}>
              {located.owner}/{located.name}
            </Link>
          </p>
        </div>
      </header>

      {!commit && error ? (
        <RepositoryError
          title="Commit unavailable"
          description={error}
          onRetry={() => void ensureCommitDetail(located.owner, located.name, located.sha, undefined, true)}
        />
      ) : !commit ? (
        <RepositoryLoading label="Loading commit..." />
      ) : (
        <CommitDetailPanel
          owner={located.owner}
          name={located.name}
          commit={commit}
          backHref="/commits"
          backLabel="Back to all commits"
        />
      )}
    </div>
  );
}
