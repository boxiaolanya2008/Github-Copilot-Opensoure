import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RepositorySummary } from '@shared/domain/repositories';
import {
  findRepositoryByFullName,
  findRepositoryBySlug,
  isGithubAuthError,
  loadRepositories,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { RepositoryHeader, type RepositoryActiveItem } from './RepositoryHeader';
import { ErrorState, RepositoryEmptyState, RepositoryLoading, SignInRequiredState } from './ui';

export interface StandaloneRepositoryState {
  loading: boolean;
  error: string | null;
  signInRequired: boolean;
  empty: boolean;
  repository?: RepositorySummary;
  retry: () => void;
}

export function useStandaloneRepository(repoQuery: string | null): StandaloneRepositoryState {
  const loaded = useRepositoryStore((state) => state.loaded);
  const loading = useRepositoryStore((state) => state.loading);
  const error = useRepositoryStore((state) => state.error);
  const errorCode = useRepositoryStore((state) => state.errorCode);
  const repositories = useRepositoryStore((state) => state.repositories);

  useEffect(() => {
    void loadRepositories();
  }, []);

  const query = repoQuery?.trim();
  let repository: RepositorySummary | undefined;
  if (query) {
    repository = findRepositoryByFullName(query, repositories);
    if (!repository) {
      const [owner, repo] = query.split('/');
      if (owner && repo) repository = findRepositoryBySlug(owner, repo, repositories);
    }
    if (!repository) {
      repository = repositories.find((item) => item.name.toLowerCase() === query.toLowerCase());
    }
  } else {
    repository = repositories[0];
  }

  return {
    loading: !loaded && !error,
    error,
    signInRequired: !repository && isGithubAuthError(error, errorCode),
    empty: !repository && !error && loaded && repositories.length === 0,
    repository,
    retry: () => {
      void loadRepositories(true);
    },
  };
}

export function StandaloneRepositoryShell({
  state,
  activeItem,
  children,
}: {
  state: StandaloneRepositoryState;
  activeItem: RepositoryActiveItem;
  children: (repository: RepositorySummary) => ReactNode;
}) {
  const navigate = useNavigate();

  if (state.loading) {
    return (
      <div className="flex h-full items-center justify-center bg-default">
        <RepositoryLoading />
      </div>
    );
  }
  if (state.signInRequired) {
    return (
      <div className="flex h-full flex-col bg-default">
        <SignInRequiredState onSignIn={() => navigate('/settings?section=account')} onRetry={state.retry} />
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="flex h-full flex-col bg-default">
        <ErrorState
          title="Repositories couldn't be loaded"
          description={state.error}
          actionLabel="Go home"
          onAction={() => navigate('/')}
        >
          <div className="flex justify-center">
            <button
              type="button"
              onClick={state.retry}
              className="inline-flex h-8 items-center rounded-medium border border-button-default-rest bg-button-default-rest px-3 text-body-ui font-semibold text-button-default-rest"
            >
              Retry
            </button>
          </div>
        </ErrorState>
      </div>
    );
  }
  if (state.empty) {
    return (
      <div className="flex h-full flex-col bg-default">
        <RepositoryEmptyState
          title="No repositories yet"
          description="Repositories from your connected GitHub account will appear here. Create a repository on GitHub, then refresh."
          actionLabel="Refresh"
          onAction={state.retry}
        />
      </div>
    );
  }
  if (!state.repository) {
    return (
      <div className="flex h-full flex-col bg-default">
        <ErrorState
          title="Repository not found"
          description="This repository is no longer available. Choose another repository from the sidebar."
          actionLabel="Go home"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }
  const repository = state.repository;
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-default text-default">
      <RepositoryHeader repository={repository} activeItem={activeItem} onRefreshMetadata={state.retry} />
      {children(repository)}
    </div>
  );
}
