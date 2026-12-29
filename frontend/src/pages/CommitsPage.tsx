import { useParams, useSearchParams } from 'react-router-dom';
import { RepositoryCommitDetailView } from '@/features/repositories/RepositoryCommitDetailView';
import { RepositoryCommitsView } from '@/features/repositories/RepositoryCommitsView';
import { StandaloneRepositoryShell, useStandaloneRepository } from '@/features/repositories/StandaloneRepositoryShell';

export default function CommitsPage() {
  const params = useParams();
  const [search] = useSearchParams();
  const sha = params.sha;
  const state = useStandaloneRepository(search.get('repo'));

  return (
    <StandaloneRepositoryShell state={state} activeItem="code">
      {(repository) =>
        sha ? (
          <RepositoryCommitDetailView repository={repository} sha={sha} />
        ) : (
          <RepositoryCommitsView
            repository={repository}
            reference={search.get('ref') ?? undefined}
            path={search.get('path') ?? ''}
          />
        )
      }
    </StandaloneRepositoryShell>
  );
}
