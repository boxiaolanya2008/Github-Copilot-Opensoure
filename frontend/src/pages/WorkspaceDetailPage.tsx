import { Link, useParams } from 'react-router-dom';
import { WorkspaceView } from '@/features/workspaces/WorkspaceView';

export default function WorkspaceDetailPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();

  if (!workspaceId) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2 px-4 text-center">
        <div className="text-body-ui text-muted">Workspace not found.</div>
        <Link to="/workspaces" className="text-body-small text-accent hover:underline">
          Back to workspaces
        </Link>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0">
      <WorkspaceView workspaceId={workspaceId} />
    </div>
  );
}
