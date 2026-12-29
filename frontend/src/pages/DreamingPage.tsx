import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { DreamRun } from '@shared/domain/workflows';
import { DreamRunView } from '@/features/workflows/DreamRunView';
import { listDreamSummaries } from '@/features/workflows/workflowApi';

export default function DreamingPage() {
  const { accountId, scope, runId } = useParams<{ accountId?: string; scope?: string; runId?: string }>();
  const [defaultRun, setDefaultRun] = useState<DreamRun | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (accountId && scope && runId) return;
    setLoading(true);
    listDreamSummaries({ accountId, scope })
      .then((runs) => setDefaultRun(runs[0] ?? null))
      .catch(() => setDefaultRun(null))
      .finally(() => setLoading(false));
  }, [accountId, scope, runId]);

  if (accountId && scope && runId) {
    return <DreamRunView accountId={accountId} scope={scope} runId={runId} />;
  }

  if (loading) {
    return <div className="flex h-full items-center justify-center text-body-ui text-muted">Loading dreaming activity</div>;
  }

  if (defaultRun) {
    return <DreamRunView accountId={defaultRun.accountId} scope={defaultRun.scope} runId={defaultRun.id} />;
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="text-body-large font-semibold text-default">Dreaming run unavailable</span>
      <span className="max-w-sm text-body-small text-muted">When dreaming is on, recent runs for your account and for repositories you&apos;ve added appear here.</span>
      <Link to="/workflows" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
        Back to Automations
      </Link>
    </div>
  );
}
