import { useLocation, useParams } from 'react-router-dom';
import { WorkflowRunView } from '@/features/workflows/WorkflowRunView';
import { WorkflowsGallery } from '@/features/workflows/WorkflowsGallery';

export default function WorkflowsPage() {
  const params = useParams<{ workflowId?: string; runId?: string; groupId?: string }>();
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  if (params.workflowId) {
    return <WorkflowRunView workflowId={params.workflowId} runId={params.runId} />;
  }

  if (segments[1] === 'groups' && segments.length < 4) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">The group link is incomplete.</span>
      </div>
    );
  }

  return <WorkflowsGallery />;
}
