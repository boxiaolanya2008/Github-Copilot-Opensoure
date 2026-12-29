import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  commitKey,
  ensureCommitDetail,
  loadRepository,
  repoKey,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { CommitDetailPanel } from '@/features/repositories/CommitDetailPanel';
import { RepositoryError, RepositoryLoading } from '@/features/repositories/StateViews';
import { shortSha } from '@/features/repositories/format';
import { repoBaseHref, repoCommitsHref } from '@/features/repositories/paths';
import '@/features/repositories/repositories.css';

export default function RepoCommitDetailPage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const sha = params.sha ?? '';

  const key = owner && repo ? repoKey(owner, repo) : '';
  const detail = useRepositoryStore((state) => (key ? state.details[key] : undefined));
  const selectedRef = useRepositoryStore((state) => (key ? state.selectedRefs[key] : undefined));
  const cacheKey = owner && repo && sha ? commitKey(owner, repo, sha) : '';
  const commit = useRepositoryStore((state) => (cacheKey ? state.commitDetails[cacheKey] : undefined));
  const loading = useRepositoryStore((state) => (cacheKey ? state.commitDetailLoading[cacheKey] ?? false : false));
  const error = useRepositoryStore((state) => (cacheKey ? state.commitDetailErrors[cacheKey] ?? null : null));

  useEffect(() => {
    if (!owner || !repo) return;
    void loadRepository(owner, repo);
  }, [owner, repo]);

  useEffect(() => {
    if (!owner || !repo || !sha) return;
    void ensureCommitDetail(owner, repo, sha, selectedRef || detail?.defaultBranch);
  }, [owner, repo, sha, selectedRef, detail?.defaultBranch]);

  if (!owner || !repo || !sha) {
    return (
      <div className="stack">
        <RepositoryError title="Commit unavailable" description="No commit was specified in the address." />
      </div>
    );
  }

  return (
    <div className="repo-commit-page stack">
      <nav className="repo-crumbs" aria-label="Breadcrumb">
        <Link to={repoBaseHref(owner, repo)}>{owner}</Link>
        <span className="repo-crumb-sep" aria-hidden="true">
          /
        </span>
        <Link to={repoBaseHref(owner, repo)}>{repo}</Link>
        <span className="repo-crumb-sep" aria-hidden="true">
          /
        </span>
        <Link to={repoCommitsHref(owner, repo)}>commits</Link>
        <span className="repo-crumb-sep" aria-hidden="true">
          /
        </span>
        <span className="mono">{shortSha(sha)}</span>
      </nav>

      <header className="repo-section-head">
        <div>
          <h2 className="repo-section-title">Commit {shortSha(sha)}</h2>
          <p className="page-subtitle">Commit details and diff</p>
        </div>
      </header>

      {loading && !commit ? (
        <RepositoryLoading label="Loading commit..." />
      ) : error && !commit ? (
        <RepositoryError
          title="Commit unavailable"
          description={error}
          onRetry={() => void ensureCommitDetail(owner, repo, sha, selectedRef || detail?.defaultBranch, true)}
          action={
            <Link className="ui-btn ui-btn--sm" to={repoCommitsHref(owner, repo)}>
              Back to commits
            </Link>
          }
        />
      ) : commit ? (
        <CommitDetailPanel owner={owner} name={repo} commit={commit} backHref={repoCommitsHref(owner, repo)} />
      ) : (
        <RepositoryLoading label="Loading commit..." />
      )}
    </div>
  );
}
