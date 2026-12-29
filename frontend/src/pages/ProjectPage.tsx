import { useParams } from 'react-router-dom';
import { ProjectShellView } from '@/features/workflows/ProjectShellView';

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  return <ProjectShellView key={projectId} />;
}
