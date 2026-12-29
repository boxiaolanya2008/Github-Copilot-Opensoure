import { useParams } from 'react-router-dom';
import { WorkspaceView } from '@/features/workspaces/WorkspaceView';

export default function WorkspaceDetailPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();

  if (!workspaceId) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center px-4 text-body-ui text-muted">
        This session is no longer available.
      </div>
    );
  }

  return (
    <div className="h-full min-h-0">
      <WorkspaceView workspaceId={workspaceId} />
    </div>
  );
}
