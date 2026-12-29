import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Banner, Button, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import { normalizeDreamingScope } from '@shared/domain/workflows';
import { getDreaming } from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { DreamingRunList } from '@/features/workflows/components/DreamingRunList';
import { MemoryChangeList } from '@/features/workflows/components/MemoryChangeList';
import { DreamingStatusBadge } from '@/features/workflows/components/WorkflowBadges';
import { formatClockTime, formatDuration, formatTimestamp } from '@/features/workflows/format';
import '@/features/workflows/workflows.css';

export default function DreamingPage() {
  const { accountId, scope, runId } = useParams<{ accountId: string; scope: string; runId: string }>();
  const navigate = useNavigate();

  const key = `${accountId ?? ''}|${scope ?? ''}|${runId ?? ''}`;
  const state = useRpc(
    async () => {
      if (!accountId || !scope) return null;
      return { key, result: await getDreaming({ accountId, scope, runId }) };
    },
    [key],
  );

  const settled = Boolean(state.data && state.data.key === key);
  const data = settled ? state.data?.result ?? null : null;
  const run = data?.run ?? null;
  const runs = data?.runs ?? [];
  const scopeKind = normalizeDreamingScope(scope ?? 'personal').scope;
  const scopeLabel = scopeKind === 'personal' ? 'Personal' : 'Repository';

  const backLinks = (
    <div className="wf-back">
      <Link to="/workflows?view=dreaming">← Back to dreaming</Link>
      <Link to="/workflows">Back to Automations</Link>
    </div>
  );

  const emptyMemoryDescription =
    run?.status === 'failed'
      ? 'This run failed before it reported memory changes.'
      : run?.status === 'no-changes'
        ? 'This run finished without proposing memory changes.'
        : "This run hasn't reported memory changes yet.";

  return (
    <div className="page wf-page">
      {backLinks}
      <PageHeader
        title="Dreaming run"
        subtitle={run ? `${scopeLabel}${run.repository ? ` · ${run.repository}` : ''} · ${run.id}` : `${scopeLabel} · Dreaming activity`}
        actions={
          <>
            <Button onClick={state.reload} disabled={state.loading}>
              {state.loading ? 'Refreshing…' : 'Refresh'}
            </Button>
            <a className="ui-btn" href="https://github.com/settings/copilot/memory" target="_blank" rel="noreferrer">
              Manage memories
            </a>
          </>
        }
      />

      {!settled && !state.error ? (
        <div className="wf-card">
          <div className="wf-loading">
            <Spinner size="sm" /> Loading dreaming run…
          </div>
        </div>
      ) : state.error ? (
        <ErrorState
          title="Couldn't load this dreaming run"
          description="Check your account and repository access, then refresh."
          onRetry={state.reload}
          action={<Button onClick={() => navigate('/workflows?view=dreaming')}>Back to dreaming</Button>}
        >
          <p className="wf-muted">{state.error}</p>
        </ErrorState>
      ) : (
        <div className="wf-dreaming-layout">
          <div className="wf-detail">
            {!run ? (
              <EmptyState
                title="Dreaming run unavailable"
                description="This run is no longer in recent dreaming activity. Refresh to check for newer runs."
                action={<Button onClick={state.reload}>Refresh</Button>}
              />
            ) : (
              <>
                {run.failureReason ? (
                  <Banner tone="danger" title="Run failed">
                    {run.failureReason}
                    {run.nextStep ? <div>Next step: {run.nextStep}</div> : null}
                  </Banner>
                ) : null}

                <div className="wf-card">
                  <div className="wf-card-header">
                    <h2 className="wf-card-title">Run overview</h2>
                    <div className="wf-badges">
                      <DreamingStatusBadge status={run.status} />
                      <Badge tone="neutral">{scopeLabel}</Badge>
                    </div>
                  </div>
                  <div className="wf-kv">
                    <div className="wf-kv-item">
                      <span className="wf-kv-label">Started</span>
                      <span className="wf-kv-value">{formatTimestamp(run.startedAt)}</span>
                    </div>
                    <div className="wf-kv-item">
                      <span className="wf-kv-label">Finished</span>
                      <span className="wf-kv-value">{formatTimestamp(run.finishedAt)}</span>
                    </div>
                    <div className="wf-kv-item">
                      <span className="wf-kv-label">Duration</span>
                      <span className="wf-kv-value">
                        {run.startedAt && run.finishedAt
                          ? formatDuration(Math.max(0, Date.parse(run.finishedAt) - Date.parse(run.startedAt)))
                          : 'Not recorded'}
                      </span>
                    </div>
                    <div className="wf-kv-item">
                      <span className="wf-kv-label">Changes proposed</span>
                      <span className="wf-kv-value">{run.changesProposed}</span>
                    </div>
                    <div className="wf-kv-item">
                      <span className="wf-kv-label">Pull request</span>
                      <span className="wf-kv-value">
                        {run.pullRequestUrl ? (
                          <a href={run.pullRequestUrl} target="_blank" rel="noreferrer">
                            View pull request{run.pullRequestNumber ? ` #${run.pullRequestNumber}` : ''}
                          </a>
                        ) : (
                          'None'
                        )}
                      </span>
                    </div>
                    <div className="wf-kv-item">
                      <span className="wf-kv-label">Repository</span>
                      <span className="wf-kv-value">{run.repository ?? 'Personal memories'}</span>
                    </div>
                  </div>
                  <p className="wf-detail-desc">{run.summary}</p>
                </div>

                <div className="wf-card">
                  <div className="wf-card-header">
                    <h2 className="wf-card-title">Dreaming run timeline</h2>
                    <span className="wf-muted">{run.timeline.length} events</span>
                  </div>
                  {run.timeline.length === 0 ? (
                    <p className="wf-muted">No timeline events were recorded for this run.</p>
                  ) : (
                    <ol className="wf-timeline" aria-label="Dreaming run timeline">
                      {run.timeline.map((entry, index) => (
                        <li key={`${entry.at}-${index}`} className={`wf-timeline-entry is-${entry.tone}`}>
                          <span className="wf-timeline-dot" aria-hidden="true" />
                          <time className="wf-timeline-time" dateTime={entry.at}>
                            {formatClockTime(entry.at)}
                          </time>
                          <div className="wf-timeline-body">
                            <span className="wf-step-title">{entry.label}</span>
                            <span className="wf-timeline-message">{entry.detail}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <div className="wf-card">
                  <div className="wf-card-header">
                    <h2 className="wf-card-title">Memory changes</h2>
                    <span className="wf-muted">
                      {run.memoryChanges.length} {run.memoryChanges.length === 1 ? 'change' : 'changes'}
                    </span>
                  </div>
                  {data && !data.memoryDetailsAvailable ? (
                    <Banner tone="info" title="Memory details unavailable">
                      Memory details aren't available for this run. They may not have been captured or retained, or access
                      is not enabled.
                    </Banner>
                  ) : run.memoryChanges.length === 0 ? (
                    <EmptyState
                      size="sm"
                      title="No captured memory changes."
                      description={emptyMemoryDescription}
                    />
                  ) : (
                    <>
                      <MemoryChangeList changes={run.memoryChanges} />
                      <p className="wf-muted">Some changes may be missing or incomplete. The list can change as you load more.</p>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          <aside className="wf-card" aria-label="Recent dreaming runs">
            <div className="wf-card-header">
              <h2 className="wf-card-title">Recent dreaming runs</h2>
              <span className="wf-muted">{runs.length}</span>
            </div>
            <DreamingRunList
              runs={runs}
              activeRunId={run?.id ?? null}
              emptyMessage="No dreaming runs for this scope yet."
            />
          </aside>
        </div>
      )}
    </div>
  );
}
