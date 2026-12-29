import { useParams } from 'react-router-dom';
import { splitRepositorySplat } from '@shared/domain/repositories';
import { RepoCodeExplorer } from '@/features/repositories/RepoCodeExplorer';
import { RepositoryEmpty } from '@/features/repositories/StateViews';
import '@/features/repositories/repositories.css';

export default function RepoCodePage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const path = splitRepositorySplat(params['*']).join('/');

  if (!owner || !repo) {
    return (
      <RepositoryEmpty title="Repository not specified" description="Pick a repository to browse its files." />
    );
  }

  return <RepoCodeExplorer owner={owner} name={repo} path={path} />;
}
