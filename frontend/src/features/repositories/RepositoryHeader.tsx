import { Link, useLocation } from 'react-router-dom';
import type { RepositoryBranch, RepositoryDetail, RepositorySummary } from '@shared/domain/repositories';
import { repositoryKey } from '@shared/domain/repositories';
import { timeAgo } from '@/lib/utils';
import { BranchPicker } from './BranchPicker';
import { formatCompactNumber } from './format';
import { repoBaseHref, repoTabHref } from './paths';

interface RepositoryTabDefinition {
  id: string;
  label: string;
  path: string;
  count?: number;
}

export interface RepositoryHeaderProps {
  repository: RepositoryDetail;
  repositories: RepositorySummary[];
  branches: RepositoryBranch[];
  selectedRef: string;
  branchesLoading: boolean;
  branchesError: string | null;
  onSelectRef: (ref: string) => void;
  onRetryBranches: () => void;
  onSwitchRepository: (owner: string, name: string) => void;
  onNewRepository: () => void;
  onAddRepository: () => void;
}

export function RepositoryHeader({
  repository,
  repositories,
  branches,
  selectedRef,
  branchesLoading,
  branchesError,
  onSelectRef,
  onRetryBranches,
  onSwitchRepository,
  onNewRepository,
  onAddRepository,
}: RepositoryHeaderProps) {
  const location = useLocation();
  const baseHref = repoBaseHref(repository.owner, repository.name);
  const activeKey = repositoryKey(repository.owner, repository.name);
  const relativePath = location.pathname.startsWith(baseHref) ? location.pathname.slice(baseHref.length) : '';
  const section = relativePath.split('/').filter(Boolean)[0] ?? 'code';

  const tabs: RepositoryTabDefinition[] = [
    { id: 'code', label: 'Code', path: '' },
    { id: 'commits', label: 'Commits', path: 'commits' },
    { id: 'pulls', label: 'Pull requests', path: 'pulls', count: repository.openPullRequests },
    { id: 'issues', label: 'Issues', path: 'issues', count: repository.openIssues },
    { id: 'security', label: 'Security', path: 'security' },
    { id: 'pulse', label: 'Pulse', path: 'pulse' },
  ];

  return (
    <header className="repo-header">
      <div className="repo-header-toolbar">
        <label className="repo-switcher">
          <span className="repo-switcher-label">Repository</span>
          <select
            className="ui-select repo-switcher-select"
            aria-label="Switch repository"
            value={activeKey}
            onChange={(event) => {
              const [owner, name] = event.target.value.split('/');
              if (owner && name) onSwitchRepository(owner, name);
            }}
          >
            {repositories.some((item) => repositoryKey(item.owner, item.name) === activeKey) ? null : (
              <option value={activeKey}>{repository.fullName}</option>
            )}
            {repositories.map((item) => (
              <option key={item.id} value={repositoryKey(item.owner, item.name)}>
                {item.owner}/{item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="repo-header-actions">
          <button type="button" className="ui-btn ui-btn--sm" onClick={onAddRepository}>
            Add repository
          </button>
          <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={onNewRepository}>
            New repository
          </button>
        </div>
      </div>

      <div className="repo-title-row">
        <h1 className="repo-title">
          <Link to={baseHref} className="repo-title-owner">
            {repository.owner}
          </Link>
          <span className="repo-title-slash" aria-hidden="true">
            /
          </span>
          <Link to={baseHref} className="repo-title-name">
            {repository.name}
          </Link>
        </h1>
        <span className={`ui-badge repo-visibility-badge${repository.visibility === 'private' ? ' repo-visibility-badge--private' : ''}`}>
          {repository.visibility === 'private' ? 'Private' : 'Public'}
        </span>
      </div>

      {repository.description ? <p className="repo-description">{repository.description}</p> : null}

      <div className="repo-meta-row">
        <span className="repo-meta-item">
          <span className="repo-meta-dot" aria-hidden="true" />
          {repository.language}
        </span>
        <span className="repo-meta-item">{formatCompactNumber(repository.stars)} stars</span>
        <span className="repo-meta-item">{formatCompactNumber(repository.watchers)} watching</span>
        <span className="repo-meta-item">Updated {timeAgo(repository.updatedAt)}</span>
      </div>

      {repository.topics.length > 0 ? (
        <div className="repo-topic-row">
          {repository.topics.map((topic) => (
            <span className="repo-topic" key={topic}>
              {topic}
            </span>
          ))}
        </div>
      ) : null}

      <nav className="repo-tabs" aria-label="Repository sections">
        {tabs.map((tab) => {
          const isActive = section === tab.id;
          return (
            <Link
              key={tab.id}
              to={tab.path ? repoTabHref(repository.owner, repository.name, tab.path) : baseHref}
              className={`repo-tab${isActive ? ' is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 ? <span className="repo-tab-count">{tab.count}</span> : null}
            </Link>
          );
        })}
      </nav>

      <div className="repo-branch-bar">
        <BranchPicker
          branches={branches}
          selectedRef={selectedRef || repository.defaultBranch}
          defaultBranch={repository.defaultBranch}
          loading={branchesLoading}
          error={branchesError}
          onSelect={onSelectRef}
          onRetry={onRetryBranches}
        />
        <span className="subtle">
          {section === 'code' ? 'Browse files at this branch' : section === 'commits' ? 'Commit history for this branch' : `Viewing ${selectedRef || repository.defaultBranch}`}
        </span>
      </div>
    </header>
  );
}
