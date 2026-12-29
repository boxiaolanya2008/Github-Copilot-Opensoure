import { useParams, useSearchParams } from 'react-router-dom';
import { useRepository } from '@/stores/repositoryStore';
import { RepositoryCodeView } from '@/features/repositories/RepositoryCodeView';

export default function RepoCodePage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const splat = params['*'] ?? '';
  const [search] = useSearchParams();
  const repository = useRepository(owner, repo);
  const path = splat.replace(/^\/+|\/+$/g, '');
  const reference = search.get('ref') ?? undefined;

  if (!repository) return null;
  return <RepositoryCodeView repository={repository} path={path} reference={reference} />;
}
