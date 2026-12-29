import { Link, useParams } from 'react-router-dom';
import { ProjectShellView } from '@/features/workflows/ProjectShellView';

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId?: string }>();
  if (!projectId) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Project not found</span>
        <span className="text-body-small text-muted">This project is no longer available. Choose another project from the sidebar.</span>
        <Link to="/takeoff" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
          Back to Cloud Projects
        </Link>
      </div>
    );
  }
  return <ProjectShellView projectId={projectId} />;
}
