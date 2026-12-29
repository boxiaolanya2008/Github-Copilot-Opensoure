import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { RepositorySummary, RepositoryTarget } from '@shared/domain/repositories';
import { REPOSITORY_CAPABILITIES } from '@shared/domain/repositories';
import { onServerEvent } from '@/protocol/client';
import {
  applyRepositoryUpdate,
  findRepositoryBySlug,
  isGithubAuthError,
  loadRepositories,
  removeRepositoryLocal,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { RepositoryHeader, type RepositoryActiveItem } from '@/features/repositories/RepositoryHeader';
import { RepositoryEmptyState, RepositoryLoading, SignInRequiredState } from '@/features/repositories/ui';

export interface RepositoryOutletContext {
  repository: RepositorySummary;
  target: RepositoryTarget;
  capabilities: typeof REPOSITORY_CAPABILITIES;
}

function resolveActiveItem(pathname: string, base: string): RepositoryActiveItem {
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  const segment = rest.split('/').filter(Boolean)[0] ?? 'code';
  if (segment === 'code') return 'code';
  if (segment === 'pulls') return 'pr';
  if (segment === 'issues') return 'issue';
  if (segment === 'pulse') return 'pulse';
  if (segment === 'dashboards') return 'dashboard';
  return 'code';
}

export default function RepoLayoutPage() {
  const { owner = '', repo = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const loaded = useRepositoryStore((state) => state.loaded);
  const loading = useRepositoryStore((state) => state.loading);
  const error = useRepositoryStore((state) => state.error);
  const errorCode = useRepositoryStore((state) => state.errorCode);
  const repositories = useRepositoryStore((state) => state.repositories);
  const repository = findRepositoryBySlug(owner, repo, repositories);

  useEffect(() => {
    void loadRepositories();
  }, []);

  useEffect(() => {
    return onServerEvent((event) => {
      if (event.type === 'repository_updated') applyRepositoryUpdate(event.repository);
      if (event.type === 'repository_created') applyRepositoryUpdate(event.repository);
      if (event.type === 'repository_deleted' && typeof event.repository_id === 'string') {
        removeRepositoryLocal(event.repository_id);
      }
    });
  }, []);

  if (!loaded && !error) {
    return (
      <div className="flex h-full items-center justify-center bg-default">
        <RepositoryLoading />
      </div>
    );
  }

  if (error && !repository) {
    if (isGithubAuthError(error, errorCode)) {
      return (
        <div className="flex h-full flex-col bg-default">
          <SignInRequiredState
            onSignIn={() => navigate('/settings?section=account')}
            onRetry={() => void loadRepositories(true)}
          />
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col bg-default">
        <div role="alert" className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <h2 className="text-title-small font-semibold text-default">Repositories couldn't be loaded</h2>
          <p className="mt-1.5 break-words text-body-ui text-muted">{error}</p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-medium border border-button-default-rest bg-button-default-rest px-3 text-body-ui font-semibold text-button-default-rest"
              onClick={() => {
                void loadRepositories(true);
              }}
            >
              {loading ? 'Refreshing…' : 'Retry'}
            </button>
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-medium border border-button-invisible-rest bg-button-invisible-rest px-3 text-body-ui font-semibold text-button-invisible-rest"
              onClick={() => navigate('/')}
            >
              Go home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!repository && loaded && repositories.length === 0) {
    return (
      <div className="flex h-full flex-col bg-default">
        <RepositoryEmptyState
          title="No repositories yet"
          description="Repositories from your connected GitHub account will appear here. Create a repository on GitHub, then refresh."
          actionLabel={loading ? 'Refreshing…' : 'Refresh'}
          onAction={() => void loadRepositories(true)}
        />
      </div>
    );
  }

  if (!repository) {
    return (
      <div className="flex h-full flex-col bg-default">
        <div role="alert" className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <h2 className="text-title-small font-semibold text-default">Repository not found</h2>
          <p className="mt-1.5 break-words text-body-ui text-muted">
            This repository is no longer available. Choose another repository from the sidebar.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-medium border border-button-default-rest bg-button-default-rest px-3 text-body-ui font-semibold text-button-default-rest"
              onClick={() => navigate('/')}
            >
              Go home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const base = `/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`;
  const activeItem = resolveActiveItem(location.pathname, base);
  const context: RepositoryOutletContext = {
    repository,
    target: { owner: repository.owner, repo: repository.name, accountId: repository.githubAccountId },
    capabilities: REPOSITORY_CAPABILITIES,
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-default text-default">
      <RepositoryHeader repository={repository} activeItem={activeItem} onRefreshMetadata={() => void loadRepositories(true)} />
      {loading && !loaded ? <RepositoryLoading /> : <Outlet context={context} />}
    </div>
  );
}
