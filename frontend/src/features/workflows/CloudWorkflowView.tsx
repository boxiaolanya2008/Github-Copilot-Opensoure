import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CLOUD_RUN_ATTENTION_LABELS,
  repositoryFullName,
  workflowRunStatusLabel,
  type CloudRunMessage,
  type CloudWorkflow,
  type CloudWorkflowRun,
} from '@shared/domain/workflows';
import { cx, formatDate, timeAgo } from '@/lib/utils';
import { WorkflowDialog } from './WorkflowDialog';
import { getCloudRunConversation, getCloudWorkflow } from './workflowApi';
import { removeCloudWorkflow, runCloudWorkflow, stopRun, toggleCloudWorkflowEnabled } from './workflowStore';

interface CloudWorkflowViewProps {
  workflowId: string;
  runId?: string;
}

function statusTone(status: string): string {
  if (status === 'running' || status === 'pending' || status === 'queued') return 'text-attention';
  if (status === 'succeeded') return 'text-success';
  if (status === 'failed') return 'text-danger';
  return 'text-muted';
}

export function CloudWorkflowView({ workflowId, runId }: CloudWorkflowViewProps) {
  const navigate = useNavigate();
  const [workflow, setWorkflow] = useState<CloudWorkflow | null>(null);
  const [runs, setRuns] = useState<CloudWorkflowRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [conversation, setConversation] = useState<CloudRunMessage[] | null>(null);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadWorkflow = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await getCloudWorkflow(workflowId);
      setWorkflow(result.workflow);
      setRuns(result.runs);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const refreshRuns = async () => {
    setRunsLoading(true);
    setRunsError(null);
    try {
      const result = await getCloudWorkflow(workflowId);
      setWorkflow(result.workflow);
      setRuns(result.runs);
    } catch (err) {
      setRunsError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunsLoading(false);
    }
  };

  useEffect(() => {
    void loadWorkflow();
  }, [workflowId]);

  const activeRun = useMemo(() => runs.find((run) => run.id === runId) ?? runs[0], [runs, runId]);
  const runNotFound = Boolean(runId && !runs.some((run) => run.id === runId) && !runsLoading && !loading);

  useEffect(() => {
    if (!activeRun) {
      setConversation(null);
      return;
    }
    let cancelled = false;
    setConversationLoading(true);
    setConversation(null);
    getCloudRunConversation(activeRun.id)
      .then((result) => {
        if (!cancelled) setConversation(result?.messages ?? null);
      })
      .catch(() => {
        if (!cancelled) setConversation(null);
      })
      .finally(() => {
        if (!cancelled) setConversationLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeRun?.id]);

  const withAction = async (action: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !workflow) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-body-ui text-muted">
        <span>Loading cloud automation…</span>
      </div>
    );
  }

  if (loadError && !workflow) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Couldn&apos;t load cloud automation details: </span>
        <span className="text-body-small text-muted">{loadError}</span>
        <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default" onClick={() => void loadWorkflow()}>
          Retry
        </button>
      </div>
    );
  }

  if (!workflow) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Cloud automation not found</span>
        <span className="max-w-sm text-body-small text-muted">
          This cloud automation may have been deleted or may not be available from one of your GitHub repositories.
        </span>
        <Link to="/workflows" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
          Back to automations
        </Link>
      </div>
    );
  }

  const canStop = activeRun && (activeRun.status === 'running' || activeRun.status === 'queued' || activeRun.status === 'pending');

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link to="/workflows" className="text-body-small text-muted hover:underline">
            Automations
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">{workflow.name}</h1>
            <span className="shrink-0 rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">Cloud</span>
          </div>
          <span className="text-body-small text-muted">
            {repositoryFullName(workflow.repository)} · Updated {timeAgo(workflow.updatedAt)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canStop && activeRun ? (
            <button
              type="button"
              className="rounded-medium bg-button-danger-rest px-3 py-1.5 text-body-ui font-medium text-default"
              onClick={() => void withAction(() => stopRun(activeRun.id, workflow.id, true).then(refreshRuns))}
              disabled={busy}
            >
              Stop
            </button>
          ) : (
            <button
              type="button"
              className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default disabled:opacity-50"
              onClick={() =>
                void withAction(async () => {
                  await runCloudWorkflow(workflow.id);
                  await refreshRuns();
                })
              }
              disabled={busy || workflow.disabled}
            >
              Run automation
            </button>
          )}
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => setDialogOpen(true)} disabled={busy}>
            Edit...
          </button>
          <button
            type="button"
            className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted"
            onClick={() =>
              void withAction(async () => {
                await toggleCloudWorkflowEnabled(workflow.id);
                await refreshRuns();
              })
            }
            disabled={busy}
          >
            {workflow.disabled ? 'Enable' : 'Disable'}
          </button>
          <button
            type="button"
            className="rounded-medium px-3 py-1.5 text-body-ui text-danger hover:bg-muted"
            onClick={() =>
              void withAction(async () => {
                await removeCloudWorkflow(workflow.id);
                navigate('/workflows');
              })
            }
            disabled={busy}
          >
            Delete
          </button>
        </div>
      </header>
      {actionError ? (
        <div className="border-b border-muted px-4 py-2 text-body-small text-danger">{actionError}</div>
      ) : null}
      {workflow.disabled ? <div className="border-b border-muted px-4 py-2 text-body-small text-muted">Enable this automation before starting a run.</div> : null}

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-72 shrink-0 flex-col overflow-y-auto border-r border-muted">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <h2 className="text-body-ui font-semibold text-default">Runs</h2>
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-muted hover:bg-muted" onClick={() => void refreshRuns()} disabled={runsLoading}>
              {runsLoading ? 'Loading cloud runs' : 'Refresh runs'}
            </button>
          </div>
          {runsError ? (
            <div className="flex flex-col gap-2 px-4 py-2">
              <span className="text-body-small text-danger">Couldn&apos;t load cloud automation runs: {runsError}</span>
              <button type="button" className="w-fit rounded-medium border border-default px-2 py-1 text-body-small text-default" onClick={() => void refreshRuns()}>
                Retry
              </button>
            </div>
          ) : null}
          {runs.length === 0 && !runsLoading ? (
            <div className="flex flex-col items-start gap-2 px-4 py-2">
              <p className="text-body-ui text-muted">This cloud automation hasn&apos;t run yet</p>
              <p className="text-body-small text-muted">When {workflow.name} runs on GitHub, its latest status will appear here.</p>
              <button
                type="button"
                className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default disabled:opacity-50"
                onClick={() =>
                  void withAction(async () => {
                    await runCloudWorkflow(workflow.id);
                    await refreshRuns();
                  })
                }
                disabled={busy || workflow.disabled}
              >
                Run automation
              </button>
            </div>
          ) : (
            <ul className="flex min-w-0 flex-col gap-1 px-2 pb-2">
              {runs.map((run) => (
                <li key={run.id}>
                  <Link
                    to={`/cloud/${encodeURIComponent(workflow.id)}/${encodeURIComponent(run.id)}`}
                    className={cx(
                      'flex min-w-0 flex-col gap-1 rounded-medium px-3 py-2 text-body-ui hover:bg-muted',
                      activeRun?.id === run.id ? 'bg-control-transparent-selected' : '',
                    )}
                  >
                    <span className={cx('text-body-small font-medium', statusTone(run.status))}>{workflowRunStatusLabel(run.status)}</span>
                    <span className="min-w-0 truncate text-body-small text-muted">
                      {workflowRunStatusLabel(run.status)} · {timeAgo(run.startedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-6">
          {runNotFound ? (
            <p className="rounded-medium border border-muted bg-muted px-3 py-2 text-body-small text-default">
              That automation run wasn&apos;t found. Showing this automation&apos;s available runs instead.
            </p>
          ) : null}
          {!activeRun ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
              <span className="text-body-large font-semibold text-default">This cloud automation hasn&apos;t run yet</span>
              <span className="max-w-sm text-body-small text-muted">When {workflow.name} runs on GitHub, its latest status will appear here.</span>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cx('text-body-ui font-medium', statusTone(activeRun.status))}>{workflowRunStatusLabel(activeRun.status)}</span>
                  <span className="text-body-small text-muted">{activeRun.startedAt ? formatDate(activeRun.startedAt) : 'Unknown'}</span>
                </div>
                <span className="text-body-small text-muted">Automation revision: {workflow.currentRevisionId}</span>
              </div>
              {activeRun.attention ? (
                <div className="flex min-w-0 flex-col gap-2 rounded-medium border border-danger-muted bg-danger-muted p-3">
                  <span className="text-body-ui font-medium text-default">
                    {CLOUD_RUN_ATTENTION_LABELS[activeRun.attention.severity]} · This automation needs attention
                  </span>
                  <span className="text-body-small text-default">{activeRun.attention.message}</span>
                  {activeRun.attention.suggested_fix ? (
                    <span className="text-body-small text-muted">Suggested fix: {activeRun.attention.suggested_fix}</span>
                  ) : null}
                </div>
              ) : null}
              {activeRun.error ? (
                <div className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted bg-muted px-3 py-2">
                  <span className="text-body-small text-danger">{activeRun.error}</span>
                </div>
              ) : null}
              {activeRun.summary ? <p className="whitespace-pre-wrap break-words text-body-ui text-default">{activeRun.summary}</p> : null}
              <section className="flex min-w-0 flex-col gap-2">
                <h2 className="text-body-ui font-semibold text-default">Cloud automation run timeline</h2>
                {conversationLoading ? (
                  <p className="text-body-small text-muted">Loading cloud run conversation</p>
                ) : conversation && conversation.length > 0 ? (
                  <div className="flex min-w-0 flex-col gap-2">
                    {conversation.map((message) => (
                      <div key={message.id} className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted px-3 py-2">
                        <span className="text-body-small text-muted">{message.role === 'user' ? 'You' : message.role === 'assistant' ? 'Copilot' : 'Tool'}</span>
                        <p className="whitespace-pre-wrap break-words text-body-ui text-default">{message.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-body-ui text-muted">The conversation for this cloud run is no longer accessible.</p>
                )}
              </section>
            </div>
          )}
        </main>
      </div>

      <WorkflowDialog
        open={dialogOpen}
        editing={workflow}
        onClose={() => setDialogOpen(false)}
        onDeleted={() => navigate('/workflows')}
      />
    </div>
  );
}
