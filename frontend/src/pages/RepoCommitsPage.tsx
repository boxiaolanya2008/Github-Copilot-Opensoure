import { useEffect, useState } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import type { RepositoryCommitsResult } from '@shared/domain/repositories';
import {
  commitsKey,
  ensureCommits,
  loadBranches,
  loadRepository,
  repoKey,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { CommitList } from '@/features/repositories/CommitList';
import { RepositoryEmpty, RepositoryError, RepositoryLoading } from '@/features/repositories/StateViews';
import { pluralize } from '@/lib/utils';
import '@/features/repositories/repositories.css';

const PAGE_SIZE = 20;

export default function RepoCommitsPage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const [searchParams] = useSearchParams();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [shown, setShown] = useState<RepositoryCommitsResult | null>(null);

  const key = owner && repo ? repoKey(owner, repo) : '';
  const detail = useRepositoryStore((state) => (key ? state.details[key] : undefined));
  const selectedRef = useRepositoryStore((state) => (key ? state.selectedRefs[key] : undefined));
  const queryRef = searchParams.get('ref')?.trim() || undefined;
  const effectiveRef = queryRef || selectedRef || detail?.defaultBranch || '';

  useEffect(() => {
    if (!owner || !repo) return;
    void loadRepository(owner, repo);
    void loadBranches(owner, repo);
    setLimit(PAGE_SIZE);
    setShown(null);
  }, [owner, repo]);

  const cacheKey = effectiveRef ? commitsKey(owner, repo, effectiveRef, limit) : '';
  const result = useRepositoryStore((state) => (cacheKey ? state.commits[cacheKey] : undefined));
  const loading = useRepositoryStore((state) => (cacheKey ? state.commitsLoading[cacheKey] ?? false : false));
  const error = useRepositoryStore((state) => (cacheKey ? state.commitsErrors[cacheKey] ?? null : null));

  useEffect(() => {
    if (!owner || !repo || !effectiveRef) return;
    void ensureCommits(owner, repo, effectiveRef, limit);
  }, [owner, repo, effectiveRef, limit]);

  useEffect(() => {
    if (result) setShown(result);
  }, [result]);

  if (!owner || !repo) {
    return <RepositoryEmpty title="No repository selected" description="Open a repository to inspect its commit history." />;
  }

  const active = result ?? shown;
  const showingInitialLoad = !active && loading;

  return (
    <section className="repo-commits-page stack">
      <header className="repo-section-head">
        <div>
          <h2 className="repo-section-title">Commits</h2>
          <p className="page-subtitle">
            History for <span className="mono">{effectiveRef || '...'}</span>
          </p>
        </div>
        {active ? (
          <span className="subtle">
            Showing {active.commits.length} of {pluralize(active.total, 'commit')}
          </span>
        ) : null}
      </header>

      {showingInitialLoad ? (
        <RepositoryLoading label="Loading commit history..." />
      ) : error && !active ? (
        <RepositoryError
          title="Commit history could not be loaded"
          description={error}
          onRetry={() => void ensureCommits(owner, repo, effectiveRef, limit, true)}
        />
      ) : !active || active.commits.length === 0 ? (
        <RepositoryEmpty
          title="No commits found."
          description="Choose another branch to view its history."
        />
      ) : (
        <>
          <CommitList commits={active.commits} owner={owner} name={repo} />
          {active.hasMore ? (
            <div className="repo-load-more">
              <button
                type="button"
                className="ui-btn"
                disabled={loading}
                onClick={() => setLimit((current) => current + PAGE_SIZE)}
              >
                {loading ? 'Loading...' : 'Load more'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
