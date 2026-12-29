import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  describeWorkflowRunTrigger,
  describeWorkflowTriggerSummary,
  repositoryFullName,
  workflowRunStatusLabel,
  type Workflow,
  type WorkflowRun,
} from '@shared/domain/workflows';
import { cx, formatDate, timeAgo } from '@/lib/utils';
import { WorkflowDialog } from './WorkflowDialog';
import { loadRuns, removeWorkflow, runWorkflow, stopRun, toggleWorkflowEnabled, useWorkflowDomain, loadWorkflows } from './workflowStore';

interface WorkflowRunViewProps {
  workflowId: string;
  runId?: string;
}

function statusTone(status: string): string {
  if (status === 'running' || status === 'pending' || status === 'queued') return 'text-attention';
  if (status === 'succeeded') return 'text-success';
  if (status === 'failed') return 'text-danger';
  return 'text-muted';
}

function RunDetail({ run, workflow }: { run: WorkflowRun; workflow: Workflow }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-6">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cx('text-body-ui font-medium', statusTone(run.status))}>{workflowRunStatusLabel(run.status)}</span>
          <span className="text-body-small text-muted">{describeWorkflowRunTrigger(run.trigger)}</span>
          {run.startedAt ? <span className="text-body-small text-muted">{formatDate(run.startedAt)}</span> : null}
        </div>
        {run.summary ? <p className="whitespace-pre-wrap break-words text-body-ui text-default">{run.summary}</p> : null}
        {run.error ? (
          <div className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted bg-muted px-3 py-2">
            <span className="text-body-small text-danger">{run.error}</span>
            <button
              type="button"
              className="w-fit rounded-medium border border-default px-2 py-1 text-body-small text-default hover:bg-default"
              onClick={() => void navigator.clipboard?.writeText(run.error ?? '')}
            >
              Copy error
            </button>
          </div>
        ) : null}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-body-small">
          <dt className="text-muted">Trigger</dt>
          <dd className="text-default">{describeWorkflowRunTrigger(run.trigger)}</dd>
          <dt className="text-muted">Requested</dt>
          <dd className="text-default">{run.startedAt ? formatDate(run.startedAt) : 'Not recorded'}</dd>
          <dt className="text-muted">Started</dt>
          <dd className="text-default">{run.startedAt ? formatDate(run.startedAt) : 'Not recorded'}</dd>
          {run.status === 'failed' ? (
            <>
              <dt className="text-muted">Blocked</dt>
              <dd className="text-default">{run.blockedActions ? `${run.blockedActions} blocked actions` : 'Not recorded'}</dd>
              <dt className="text-muted">Marked failed</dt>
              <dd className="text-default">{run.finishedAt ? formatDate(run.finishedAt) : 'Not recorded'}</dd>
            </>
          ) : null}
          <dt className="text-muted">Repository</dt>
          <dd className="text-default">{workflow.repository ? repositoryFullName(workflow.repository) : 'No repository'}</dd>
        </dl>
        {!run.sessionId ? (
          <p className="text-body-ui text-muted">This run does not have an associated chat session.</p>
        ) : run.status === 'failed' ? (
          <p className="text-body-ui text-muted">No chat session was recorded for this run.</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {run.sessionId ? (
            <>
              <Link to={`/chats/${encodeURIComponent(run.sessionId)}`} className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
                Open as chat
              </Link>
              {run.workspaceId ? (
                <Link to={`/workspaces/${encodeURIComponent(run.workspaceId)}`} className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
                  Open as session
                </Link>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function WorkflowRunView({ workflowId, runId }: WorkflowRunViewProps) {
  const navigate = useNavigate();
  const workflows = useWorkflowDomain((s) => s.workflows);
  const runsByWorkflow = useWorkflowDomain((s) => s.runs);
  const isLoading = useWorkflowDomain((s) => s.isLoading);
  const hasLoaded = useWorkflowDomain((s) => s.hasLoaded);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingRuns, setLoadingRuns] = useState(false);

  const workflow = useMemo(() => workflows.find((item) => item.id === workflowId), [workflows, workflowId]);
  const runs = runsByWorkflow[workflowId] ?? [];
  const activeRun = runs.find((run) => run.id === runId) ?? runs[0];

  useEffect(() => {
    if (!hasLoaded) void loadWorkflows();
  }, [hasLoaded]);

  useEffect(() => {
    if (!workflowId) return;
    setLoadingRuns(true);
    void loadRuns(workflowId).finally(() => setLoadingRuns(false));
  }, [workflowId]);

  const withAction = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (!hasLoaded && isLoading) {
    return <div className="flex h-full items-center justify-center text-body-ui text-muted">Loading automation…</div>;
  }

  if (!workflow) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Automation not found</span>
        <span className="text-body-small text-muted">That automation wasn&apos;t found. Choose another automation from the list.</span>
        <Link to="/workflows" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
          Back to automations
        </Link>
      </div>
    );
  }

  const isRunning = activeRun && (activeRun.status === 'running' || activeRun.status === 'queued' || activeRun.status === 'pending');

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link to="/workflows" className="text-body-small text-muted hover:underline">
            Automations
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">{workflow.name}</h1>
            <span className="shrink-0 rounded-full border border-muted px-2 py-0.5 text-body-small text-muted">
              {describeWorkflowTriggerSummary(workflow.triggers)}
            </span>
          </div>
          <span className="text-body-small text-muted">
            {workflow.repository ? repositoryFullName(workflow.repository) : 'No repository'}
            {workflow.disabled ? ' · Disabled' : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isRunning && activeRun ? (
            <button
              type="button"
              className="rounded-medium bg-button-danger-rest px-3 py-1.5 text-body-ui font-medium text-default"
              data-testid="scheduled-run-stop"
              onClick={() => void withAction(() => stopRun(activeRun.id, workflow.id))}
              disabled={busy}
            >
              Stop automation
            </button>
          ) : (
            <button
              type="button"
              className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default disabled:opacity-50"
              onClick={() => void withAction(() => runWorkflow(workflow.id).then(() => {}))}
              disabled={busy || workflow.disabled}
            >
              Run automation
            </button>
          )}
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted" data-testid="scheduled-task-edit" onClick={() => setDialogOpen(true)} disabled={busy}>
            Edit...
          </button>
          <button
            type="button"
            className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted"
            onClick={() => void withAction(() => toggleWorkflowEnabled(workflow.id))}
            disabled={busy}
          >
            {workflow.disabled ? 'Enable' : 'Disable'}
          </button>
          <button
            type="button"
            className="rounded-medium px-3 py-1.5 text-body-ui text-danger hover:bg-muted"
            onClick={() => void withAction(() => removeWorkflow(workflow.id).then(() => navigate('/workflows')))}
            disabled={busy}
          >
            Delete
          </button>
        </div>
      </header>

      {error ? (
        <div className="flex items-center justify-between gap-3 border-b border-muted px-4 py-2">
          <span className="text-body-small text-danger">{error}</span>
        </div>
      ) : null}
      {workflow.disabled ? (
        <div className="border-b border-muted px-4 py-2 text-body-small text-muted">Enable this automation before starting a run.</div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-72 shrink-0 flex-col overflow-y-auto border-r border-muted">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <h2 className="text-body-ui font-semibold text-default">Runs</h2>
            <button
              type="button"
              className="rounded-medium px-2 py-1 text-body-small text-muted hover:bg-muted"
              onClick={() => {
                setLoadingRuns(true);
                void loadRuns(workflowId).finally(() => setLoadingRuns(false));
              }}
            >
              Retry
            </button>
          </div>
          {loadingRuns && runs.length === 0 ? <p className="px-4 py-2 text-body-small text-muted">Loading runs…</p> : null}
          {!loadingRuns && runs.length === 0 ? (
            <div className="flex flex-col items-start gap-2 px-4 py-2">
              <p className="text-body-ui text-muted">This automation hasn&apos;t run yet</p>
              <p className="text-body-small text-muted">Start a run to see its output and conversation history here.</p>
              <button
                type="button"
                className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default disabled:opacity-50"
                onClick={() => void withAction(() => runWorkflow(workflow.id).then(() => {}))}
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
                    to={`/workflows/${encodeURIComponent(workflow.id)}/runs/${encodeURIComponent(run.id)}`}
                    data-testid="workflow-run-row"
                    className={cx(
                      'flex min-w-0 flex-col gap-1 rounded-medium px-3 py-2 text-body-ui hover:bg-muted',
                      activeRun?.id === run.id ? 'bg-control-transparent-selected' : '',
                    )}
                  >
                    <span className={cx('text-body-small font-medium', statusTone(run.status))}>{workflowRunStatusLabel(run.status)}</span>
                    <span className="min-w-0 truncate text-body-small text-muted">
                      {describeWorkflowRunTrigger(run.trigger)} · {timeAgo(run.startedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {activeRun ? (
            <RunDetail run={activeRun} workflow={workflow} />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="text-body-large font-semibold text-default">This automation hasn&apos;t run yet</span>
              <span className="text-body-small text-muted">Start a run to see its output and conversation history here.</span>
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
      <span className="sr-only">{workflow.id}</span>
    </div>
  );
}
