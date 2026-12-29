import { useParams } from 'react-router-dom';
import { PulseDashboard } from '@/features/pulse/PulseDashboard';

export default function PulsePage() {
  const { owner, repo } = useParams<{ owner?: string; repo?: string }>();
  return <PulseDashboard owner={owner} repo={repo} />;
}
