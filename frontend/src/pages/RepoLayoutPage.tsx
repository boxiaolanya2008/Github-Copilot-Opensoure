import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { RepositoryBranch, RepositoryDetail } from '@shared/domain/repositories';
import {
  loadBranches,
  loadRepositories,
  loadRepository,
  repoKey,
  selectRef,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { RepositoryHeader } from '@/features/repositories/RepositoryHeader';
import { AddRepositoryDialog, CreateRepositoryDialog } from '@/features/repositories/RepositoryDialogs';
import { RepositoryError, RepositoryLoading } from '@/features/repositories/StateViews';
import '@/features/repositories/repositories.css';

export interface RepositoryOutletContext {
  owner: string;
  name: string;
  defaultBranch: string;
  selectedRef: string;
  branches: RepositoryBranch[];
  repository: RepositoryDetail;
}

export default function RepoLayoutPage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const appliedQueryRef = useRef<string | undefined>(undefined);
  const [createOpen, setCreateOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const key = owner && repo ? repoKey(owner, repo) : '';
  const repositories = useRepositoryStore((state) => state.list);
  const repository = useRepositoryStore((state) => (key ? state.details[key] : undefined));
  const loading = useRepositoryStore((state) => (key ? state.detailLoading[key] ?? false : false));
  const error = useRepositoryStore((state) => (key ? state.detailErrors[key] ?? null : null));
  const branches = useRepositoryStore((state) => (key ? state.branches[key] : undefined)) ?? [];
  const branchesLoading = useRepositoryStore((state) => (key ? state.branchesLoading[key] ?? false : false));
  const branchesError = useRepositoryStore((state) => (key ? state.branchesErrors[key] ?? null : null));
  const selectedRef = useRepositoryStore((state) => (key ? state.selectedRefs[key] : undefined)) ?? '';
  const queryRef = searchParams.get('ref')?.trim() || undefined;

  useEffect(() => {
    void loadRepositories();
  }, []);

  useEffect(() => {
    if (!owner || !repo) return;
    void loadRepository(owner, repo);
    void loadBranches(owner, repo);
  }, [owner, repo]);

  useEffect(() => {
    if (!queryRef) {
      appliedQueryRef.current = undefined;
      return;
    }
    if (!owner || !repo || appliedQueryRef.current === queryRef) return;
    appliedQueryRef.current = queryRef;
    selectRef(owner, repo, queryRef);
  }, [owner, repo, queryRef]);

  const effectiveRef = queryRef || selectedRef || repository?.defaultBranch || 'main';

  const handleSelectRef = (ref: string) => {
    if (!owner || !repo) return;
    selectRef(owner, repo, ref);
    if (searchParams.has('ref')) {
      const next = new URLSearchParams(searchParams);
      next.delete('ref');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSwitchRepository = (nextOwner: string, nextRepo: string) => {
    navigate(`/${nextOwner}/${nextRepo}`);
  };

  if (!owner || !repo) {
    return (
      <div className="page">
        <RepositoryError title="Repository not found" description="The repository address is incomplete." />
      </div>
    );
  }

  if (error && !repository) {
    return (
      <div className="page">
        <RepositoryError
          title="Repository not found"
          description={error}
          onRetry={() => {
            void loadRepository(owner, repo, true);
            void loadBranches(owner, repo, true);
          }}
          action={
            <Link className="ui-btn ui-btn--sm" to="/">
              Go home
            </Link>
          }
        />
      </div>
    );
  }

  if (!repository) {
    return (
      <div className="page">
        <RepositoryLoading label={loading ? 'Loading repository...' : 'Repository details are loading.'} />
      </div>
    );
  }

  const context: RepositoryOutletContext = {
    owner,
    name: repo,
    defaultBranch: repository.defaultBranch,
    selectedRef: effectiveRef,
    branches,
    repository,
  };

  return (
    <div className="page repo-page">
      <RepositoryHeader
        repository={repository}
        repositories={repositories}
        branches={branches}
        selectedRef={effectiveRef}
        branchesLoading={branchesLoading}
        branchesError={branchesError}
        onSelectRef={handleSelectRef}
        onRetryBranches={() => void loadBranches(owner, repo, true)}
        onSwitchRepository={handleSwitchRepository}
        onNewRepository={() => setCreateOpen(true)}
        onAddRepository={() => setAddOpen(true)}
      />
      <div className="repo-outlet">
        <Outlet context={context} />
      </div>
      <CreateRepositoryDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setCreateOpen(false);
          navigate(`/${created.owner}/${created.name}`);
        }}
      />
      <AddRepositoryDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={(added) => {
          setAddOpen(false);
          navigate(`/${added.owner}/${added.name}`);
        }}
      />
    </div>
  );
}
