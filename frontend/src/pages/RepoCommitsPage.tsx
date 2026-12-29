import { useParams, useSearchParams } from 'react-router-dom';
import { useRepository } from '@/stores/repositoryStore';
import { RepositoryCommitsView } from '@/features/repositories/RepositoryCommitsView';

export default function RepoCommitsPage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const [search] = useSearchParams();
  const repository = useRepository(owner, repo);
  if (!repository) return null;
  return (
    <RepositoryCommitsView
      repository={repository}
      reference={search.get('ref') ?? undefined}
      path={search.get('path') ?? ''}
    />
  );
}
