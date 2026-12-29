import { useParams } from 'react-router-dom';
import { TakeoffProjectView } from '@/features/workflows/TakeoffProjectView';

export default function TakeoffPage() {
  const { projectId } = useParams<{ projectId?: string }>();
  return <TakeoffProjectView projectId={projectId} />;
}
