import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { RepositorySummary } from '@shared/domain/repositories';
import { isGithubAuthError, loadRepositories, useRepositoryStore } from '@/stores/repositoryStore';
import { CreateRepoDialog } from '@/features/repositories/dialogs/CreateRepoDialog';
import { RepoPicker, type RepoPickerItem } from '@/features/repositories/dialogs/RepoPicker';
import { RepositoryCodeView } from '@/features/repositories/RepositoryCodeView';
import { RepositoryHeader } from '@/features/repositories/RepositoryHeader';
import {
  ErrorState,
  RepositoryEmptyState,
  RepositoryLoading,
  SignInRequiredState,
} from '@/features/repositories/ui';
import { codePath } from '@/features/repositories/format';

function resolvePreviewRepository(name: string, repositories: RepositorySummary[]): RepositorySummary | undefined {
  let decoded = name;
  try {
    decoded = decodeURIComponent(name);
  } catch {
    decoded = name;
  }
  const lower = decoded.toLowerCase();
  return (
    repositories.find((item) => item.fullName.toLowerCase() === lower) ??
    repositories.find((item) => item.name.toLowerCase() === lower) ??
    repositories.find((item) => item.id.toLowerCase() === lower) ??
    repositories.find((item) => item.fullName.toLowerCase().replace('/', '-') === lower)
  );
}

function toPickerItems(repositories: RepositorySummary[]): RepoPickerItem[] {
  return repositories.map((item) => ({
    key: item.id,
    name: item.name,
    org: item.owner,
    avatarUrl: `https://github.com/${encodeURIComponent(item.owner)}.png?size=32`,
    installed: false,
  }));
}

export default function PreviewRepositoriesPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const loaded = useRepositoryStore((state) => state.loaded);
  const loading = useRepositoryStore((state) => state.loading);
  const error = useRepositoryStore((state) => state.error);
  const errorCode = useRepositoryStore((state) => state.errorCode);
  const repositories = useRepositoryStore((state) => state.repositories);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    void loadRepositories();
  }, []);

  if (!loaded && !error) {
    return (
      <div className="flex h-full items-center justify-center bg-default">
        <RepositoryLoading />
      </div>
    );
  }

  if (error && repositories.length === 0) {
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
        <ErrorState
          title="Repositories couldn't be loaded"
          description={error}
          actionLabel="Retry"
          onAction={() => void loadRepositories(true)}
        />
      </div>
    );
  }

  const repository = resolvePreviewRepository(name, repositories);
  if (repository) {
    return (
      <div className="flex h-full min-h-0 min-w-0 flex-col bg-default text-default">
        <RepositoryHeader repository={repository} activeItem="code" />
        <RepositoryCodeView repository={repository} path="" />
      </div>
    );
  }

  if (loaded && repositories.length === 0) {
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

  const items = toPickerItems(repositories);
  const selectedKeys = new Set<string>();

  return (
    <div className="flex h-full flex-col bg-default">
      <ErrorState
        title="Repository not found"
        description="This repository is no longer available. Choose another repository from the sidebar."
        actionLabel="Go home"
        onAction={() => navigate('/')}
      >
        <div className="flex justify-center">
          <RepoPicker
            repos={items}
            selectedKeys={selectedKeys}
            onToggle={(key) => {
              const item = repositories.find((repo) => repo.id === key);
              setPickerOpen(false);
              if (item) navigate(codePath(item.owner, item.name));
            }}
            multiple={false}
            maxRepos={items.length}
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            inputPlaceholder="Search repositories"
            emptyText="No repositories found"
            popupClassName="w-80"
            onCreateRepo={() => setCreateOpen(true)}
            trigger={<button type="button" className="inline-flex h-8 items-center rounded-medium border border-button-default-rest bg-button-default-rest px-3 text-body-ui font-semibold text-button-default-rest">Choose repository</button>}
          />
        </div>
      </ErrorState>
      <CreateRepoDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => setCreateOpen(false)} />
    </div>
  );
}
