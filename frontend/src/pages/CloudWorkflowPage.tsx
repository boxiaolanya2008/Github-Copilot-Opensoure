import { Link, useParams } from 'react-router-dom';
import { CloudWorkflowView } from '@/features/workflows/CloudWorkflowView';

export default function CloudWorkflowPage() {
  const { workflowId, runId } = useParams<{ workflowId?: string; runId?: string }>();
  if (!workflowId) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">That automation wasn&apos;t found. Choose another automation from the list.</span>
        <Link to="/workflows" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
          Back to automations
        </Link>
      </div>
    );
  }
  return <CloudWorkflowView workflowId={workflowId} runId={runId} />;
}
