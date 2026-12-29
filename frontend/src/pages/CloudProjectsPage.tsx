import { useParams } from 'react-router-dom';
import { CloudProjectsView } from '@/features/workflows/CloudProjectsView';

export default function CloudProjectsPage() {
  const { repo, agent } = useParams<{ repo?: string; agent?: string }>();
  return <CloudProjectsView repo={repo} agent={agent} />;
}
