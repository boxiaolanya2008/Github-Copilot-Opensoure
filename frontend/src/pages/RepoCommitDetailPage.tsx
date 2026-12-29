import { useParams } from 'react-router-dom';
import { useRepository } from '@/stores/repositoryStore';
import { RepositoryCommitDetailView } from '@/features/repositories/RepositoryCommitDetailView';

export default function RepoCommitDetailPage() {
  const params = useParams();
  const owner = params.owner ?? '';
  const repo = params.repo ?? '';
  const sha = params.sha ?? '';
  const repository = useRepository(owner, repo);
  if (!repository) return null;
  return <RepositoryCommitDetailView repository={repository} sha={sha} />;
}
