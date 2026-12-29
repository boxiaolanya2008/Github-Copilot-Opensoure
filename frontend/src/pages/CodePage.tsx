import { useParams, useSearchParams } from 'react-router-dom';
import { RepositoryCodeView } from '@/features/repositories/RepositoryCodeView';
import { StandaloneRepositoryShell, useStandaloneRepository } from '@/features/repositories/StandaloneRepositoryShell';

export default function CodePage() {
  const params = useParams();
  const [search] = useSearchParams();
  const splat = params['*'] ?? '';
  const path = splat.replace(/^\/+|\/+$/g, '');
  const reference = search.get('ref') ?? undefined;
  const state = useStandaloneRepository(search.get('repo'));

  return (
    <StandaloneRepositoryShell state={state} activeItem="code">
      {(repository) => <RepositoryCodeView repository={repository} path={path} reference={reference} />}
    </StandaloneRepositoryShell>
  );
}
