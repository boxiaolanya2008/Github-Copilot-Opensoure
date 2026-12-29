import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { timeAgo } from '@/lib/utils';
import {
  commitsKey,
  ensureCommits,
  loadRepository,
  repoKey,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { buildRepositoryGroupDetails, type RepositoryGroupMember } from '@/features/repositories/groups';
import { CommitList } from '@/features/repositories/CommitList';
import { RepositoryEmpty, RepositoryError, RepositoryLoading } from '@/features/repositories/StateViews';
import { repoBaseHref, repoCommitsHref } from '@/features/repositories/paths';
import '@/features/repositories/repositories.css';

const STATUS_LABEL: Record<RepositoryGroupMember['status'], string> = {
  enabled: 'Enabled',
  paused: 'Paused',
  draft: 'Draft',
};

const STATUS_TONE: Record<RepositoryGroupMember['status'], string> = {
  enabled: 'success',
  paused: 'warning',
  draft: 'neutral',
};

export default function GroupPage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const groupId = params.groupId ?? '';
  const [paused, setPaused] = useState(false);

  const key = owner && repo ? repoKey(owner, repo) : '';
  const detail = useRepositoryStore((state) => (key ? state.details[key] : undefined));
  const loading = useRepositoryStore((state) => (key ? state.detailLoading[key] ?? false : false));
  const error = useRepositoryStore((state) => (key ? state.detailErrors[key] ?? null : null));
  const selectedRef = useRepositoryStore((state) => (key ? state.selectedRefs[key] : undefined));
  const effectiveRef = selectedRef || detail?.defaultBranch || 'main';
  const cacheKey = key ? commitsKey(owner, repo, effectiveRef, 5) : '';
  const commitsResult = useRepositoryStore((state) => (cacheKey ? state.commits[cacheKey] : undefined));
  const commitsLoading = useRepositoryStore((state) => (cacheKey ? state.commitsLoading[cacheKey] ?? false : false));
  const commitsError = useRepositoryStore((state) => (cacheKey ? state.commitsErrors[cacheKey] ?? null : null));

  useEffect(() => {
    if (!owner || !repo) return;
    void loadRepository(owner, repo);
  }, [owner, repo]);

  useEffect(() => {
    setPaused(false);
  }, [groupId]);

  useEffect(() => {
    if (!owner || !repo || !detail) return;
    void ensureCommits(owner, repo, effectiveRef, 5);
  }, [owner, repo, detail, effectiveRef]);

  const group = useMemo(
    () => (owner && repo && groupId ? buildRepositoryGroupDetails(owner, repo, groupId) : null),
    [owner, repo, groupId],
  );

  if (!owner || !repo || !groupId || !group) {
    return (
      <div className="page stack">
        <RepositoryEmpty
          title="The group link is incomplete."
          description="Open a group from its repository automation page."
          action={
            <Link className="ui-btn ui-btn--sm" to="/workflows">
              Open workflows
            </Link>
          }
        />
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="page stack">
        <RepositoryError
          title="Group could not be loaded"
          description={error}
          onRetry={() => void loadRepository(owner, repo, true)}
          action={
            <Link className="ui-btn ui-btn--sm" to="/workflows">
              Open workflows
            </Link>
          }
        />
      </div>
    );
  }

  if (!detail && loading) {
    return (
      <div className="page stack">
        <RepositoryLoading label="Loading group..." />
      </div>
    );
  }

  return (
    <div className="page stack repo-group-page">
      <nav className="repo-crumbs" aria-label="Breadcrumb">
        <Link to={repoBaseHref(owner, repo)}>
          {owner}/{repo}
        </Link>
        <span className="repo-crumb-sep" aria-hidden="true">
          /
        </span>
        <span>groups</span>
        <span className="repo-crumb-sep" aria-hidden="true">
          /
        </span>
        <span>{groupId}</span>
      </nav>

      <header className="ui-card repo-group-header">
        <div className="repo-group-header-main">
          <span className={`repo-group-color repo-group-color--${group.color}`} aria-hidden="true" />
          <div className="grow">
            <h1>{group.title}</h1>
            <p className="page-subtitle">{group.description}</p>
          </div>
          <button type="button" className="ui-btn" onClick={() => setPaused((value) => !value)}>
            {paused ? 'Resume group' : 'Pause group'}
          </button>
        </div>
        {paused ? (
          <div className="ui-banner ui-banner--warning">
            This group is paused. Its automations will not run until you resume it.
          </div>
        ) : null}
      </header>

      <section className="stack">
        <header className="repo-section-head">
          <div>
            <h2 className="repo-section-title">Automations</h2>
            <p className="page-subtitle">
              {group.members.length} automations assigned to this group in {owner}/{repo}
            </p>
          </div>
          <Link className="ui-btn ui-btn--sm" to="/workflows">
            Manage workflows
          </Link>
        </header>
        {group.members.length === 0 ? (
          <RepositoryEmpty title="No automations in this group" description="Add an automation to see it listed here." />
        ) : (
          <table className="ui-table repo-group-table">
            <thead>
              <tr>
                <th>Automation</th>
                <th>Trigger</th>
                <th>Status</th>
                <th>Last run</th>
                <th>Success rate</th>
              </tr>
            </thead>
            <tbody>
              {group.members.map((member) => {
                const memberStatus: RepositoryGroupMember['status'] =
                  paused && member.status === 'enabled' ? 'paused' : member.status;
                return (
                  <tr key={member.id}>
                    <td>
                      <strong>{member.name}</strong>
                      <div className="subtle">{member.description}</div>
                    </td>
                    <td className="subtle">{member.trigger}</td>
                    <td>
                      <span className={`ui-badge ui-badge--${STATUS_TONE[memberStatus]}`}>{STATUS_LABEL[memberStatus]}</span>
                    </td>
                    <td className="subtle">{timeAgo(member.lastRunAt)}</td>
                    <td className="mono">{member.successRate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="stack">
        <header className="repo-section-head">
          <div>
            <h2 className="repo-section-title">Recent repository activity</h2>
            <p className="page-subtitle">Latest commits on {effectiveRef}</p>
          </div>
          <Link className="ui-btn ui-btn--sm" to={repoCommitsHref(owner, repo)}>
            All commits
          </Link>
        </header>
        {commitsLoading && !commitsResult ? (
          <RepositoryLoading label="Loading recent commits..." />
        ) : commitsError && !commitsResult ? (
          <RepositoryError
            title="Recent commits could not be loaded"
            description={commitsError}
            onRetry={() => void ensureCommits(owner, repo, effectiveRef, 5, true)}
          />
        ) : commitsResult && commitsResult.commits.length > 0 ? (
          <CommitList commits={commitsResult.commits} owner={owner} name={repo} />
        ) : (
          <RepositoryEmpty title="No recent commits" description={`Nothing has been committed to ${effectiveRef} yet.`} />
        )}
      </section>
    </div>
  );
}
