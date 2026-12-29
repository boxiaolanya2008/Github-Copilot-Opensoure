import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Banner, Button, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import type { Workflow, WorkflowRun } from '@shared/domain/workflows';
import { rpcErrorCode } from '@/lib/transport';
import {
  deleteWorkflow,
  describeError,
  getWorkflow,
  listAutomations,
  runWorkflowNow,
  subscribeRunUpdated,
  subscribeWorkflowChanged,
  updateWorkflow,
} from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { ConfirmDialog } from '@/features/workflows/components/ConfirmDialog';
import { RunTimeline } from '@/features/workflows/components/RunTimeline';
import { RunStatusBadge, RunTriggerBadge, TriggerBadge } from '@/features/workflows/components/WorkflowBadges';
import { WorkflowRunsList } from '@/features/workflows/components/WorkflowRunsList';
import { formatDuration, formatTimestamp } from '@/features/workflows/format';
import '@/features/workflows/workflows.css';

interface CloudWorkflowData {
  workflow: Workflow;
  runs: WorkflowRun[];
}

export default function CloudWorkflowPage() {
  const { workflowId, runId } = useParams<{ workflowId: string; runId?: string }>();
  const navigate = useNavigate();

  const state = useRpc<CloudWorkflowData | null>(async () => {
    if (!workflowId) return null;
    try {
      const detail = await getWorkflow(workflowId);
      return { workflow: detail.workflow, runs: detail.runs };
    } catch (error) {
      if (rpcErrorCode(error) === 'NOT_FOUND') return null;
      throw error;
    }
  }, [workflowId]);
  const automationsState = useRpc(() => listAutomations(), []);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const reload = state.reload;
  useEffect(() => {
    if (!workflowId) return undefined;
    const offRun = subscribeRunUpdated((event) => {
      if (event.workflowId === workflowId) reload();
    });
    const offChanged = subscribeWorkflowChanged((event) => {
      if (event.workflowId === workflowId) reload();
    });
    return () => {
      offRun();
      offChanged();
    };
  }, [workflowId, reload]);

  const handleRun = async (workflow: Workflow) => {
    setBusyAction('run');
    setActionError(null);
    try {
      const result = await runWorkflowNow(workflow.id);
      reload();
      navigate(`/cloud/${workflow.id}/${result.run.id}`);
    } catch (error) {
      setActionError(describeError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggle = async (workflow: Workflow) => {
    setBusyAction('toggle');
    setActionError(null);
    try {
      await updateWorkflow(workflow.id, { enabled: !workflow.enabled });
      reload();
    } catch (error) {
      setActionError(describeError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      setActionError(describeError(error));
    }
  };

  const handleDelete = async () => {
    if (!workflowId) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteWorkflow(workflowId);
      setDeleteOpen(false);
      navigate('/workflows');
    } catch (error) {
      setDeleteError(describeError(error));
    } finally {
      setDeleting(false);
    }
  };

  const backLink = (
    <div className="wf-back">
      <Link to="/workflows">← Back to automations</Link>
    </div>
  );

  if (state.loading && !state.data && !state.error) {
    return (
      <div className="page wf-page">
        {backLink}
        <div className="wf-card">
          <div className="wf-loading">
            <Spinner size="sm" /> Loading cloud automation…
          </div>
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="page wf-page">
        {backLink}
        <ErrorState title="Couldn't load cloud automation details" description={state.error} onRetry={reload} />
      </div>
    );
  }

  if (!state.data) {
    return (
      <div className="page wf-page">
        {backLink}
        <EmptyState
          title="Cloud automation not found"
          description="This cloud automation may have been deleted or may not be available from one of your GitHub repositories."
          action={<Button onClick={() => navigate('/workflows')}>Back to automations</Button>}
        />
      </div>
    );
  }

  const { workflow, runs } = state.data;
  const summary = automationsState.data?.automations.find((item) => item.workflow.id === workflow.id) ?? null;
  const repository = summary?.repository ?? 'octocat/copilot-desktop';
  const ownership = summary?.ownership === 'personal' ? 'Personal (user-owned)' : 'Shared (repository-owned)';
  const requestedRun = runId ? runs.find((run) => run.id === runId) ?? null : null;
  const runMissing = Boolean(runId) && !requestedRun;
  const selectedRun = requestedRun ?? runs[0] ?? null;

  return (
    <div className="page wf-page">
      {backLink}
      {actionError ? (
        <Banner tone="danger" title="Action failed" dismissible onDismiss={() => setActionError(null)}>
          {actionError}
        </Banner>
      ) : null}

      <PageHeader
        title={workflow.name}
        subtitle="Cloud automation"
        actions={
          <>
            <Button
              variant="primary"
              onClick={() => void handleRun(workflow)}
              loading={busyAction === 'run'}
              disabled={!workflow.enabled}
              title={!workflow.enabled ? 'Enable this automation before running it.' : undefined}
            >
              Run automation
            </Button>
            <Button onClick={reload} disabled={state.loading}>
              {state.loading ? 'Refreshing…' : 'Refresh runs'}
            </Button>
            <Button onClick={() => void handleToggle(workflow)} loading={busyAction === 'toggle'}>
              {workflow.enabled ? 'Disable' : 'Enable'}
            </Button>
            <Button variant="ghost" onClick={() => void handleCopyLink()}>
              {copied ? 'Link copied' : 'Copy link'}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              Delete
            </Button>
          </>
        }
      />

      <div className="wf-card">
        <div className="wf-badges">
          <Badge tone="accent">Cloud</Badge>
          <TriggerBadge trigger={workflow.trigger} />
          {workflow.enabled ? (
            <Badge tone="success" dot>
              Enabled
            </Badge>
          ) : (
            <Badge tone="neutral" dot>
              Disabled
            </Badge>
          )}
        </div>
        <p className="wf-detail-desc">{workflow.description || 'No description yet.'}</p>
        <div className="wf-kv">
          <div className="wf-kv-item">
            <span className="wf-kv-label">Repository</span>
            <span className="wf-kv-value">{repository}</span>
          </div>
          <div className="wf-kv-item">
            <span className="wf-kv-label">Ownership</span>
            <span className="wf-kv-value">{ownership}</span>
          </div>
          <div className="wf-kv-item">
            <span className="wf-kv-label">Runs on</span>
            <span className="wf-kv-value">GitHub</span>
          </div>
          <div className="wf-kv-item">
            <span className="wf-kv-label">Last run</span>
            <span className="wf-kv-value">{formatTimestamp(workflow.lastRunAt ?? runs[0]?.startedAt ?? null)}</span>
          </div>
        </div>
      </div>

      <div className="wf-layout">
        <div className="wf-card">
          <div className="wf-card-header">
            <h2 className="wf-card-title">Cloud runs</h2>
            <span className="wf-muted">{runs.length} recorded</span>
          </div>
          <WorkflowRunsList
            runs={runs}
            activeRunId={selectedRun?.id ?? null}
            getHref={(run) => `/cloud/${workflow.id}/${run.id}`}
            emptyMessage="This cloud automation hasn't run yet."
          />
        </div>

        <div className="wf-detail">
          {runMissing ? (
            <Banner tone="warning" title="Run not found">
              That automation run wasn't found. Showing this automation's available runs instead.
            </Banner>
          ) : null}
          {!selectedRun ? (
            <EmptyState
              title="This cloud automation hasn't run yet"
              description="Run automation to see its latest status and conversation timeline here."
              action={
                <Button variant="primary" onClick={() => void handleRun(workflow)} disabled={!workflow.enabled} loading={busyAction === 'run'}>
                  Run automation
                </Button>
              }
            />
          ) : (
            <>
              <div className="wf-card">
                <div className="wf-card-header">
                  <h2 className="wf-card-title">Cloud run</h2>
                  <div className="wf-badges">
                    <RunStatusBadge status={selectedRun.status} />
                    <RunTriggerBadge trigger={selectedRun.trigger} />
                  </div>
                </div>
                <div className="wf-kv">
                  <div className="wf-kv-item">
                    <span className="wf-kv-label">Started</span>
                    <span className="wf-kv-value">{formatTimestamp(selectedRun.startedAt)}</span>
                  </div>
                  <div className="wf-kv-item">
                    <span className="wf-kv-label">Finished</span>
                    <span className="wf-kv-value">{formatTimestamp(selectedRun.finishedAt)}</span>
                  </div>
                  <div className="wf-kv-item">
                    <span className="wf-kv-label">Duration</span>
                    <span className="wf-kv-value">
                      {selectedRun.durationMs !== null ? formatDuration(selectedRun.durationMs) : 'Not recorded'}
                    </span>
                  </div>
                  <div className="wf-kv-item">
                    <span className="wf-kv-label">Run page</span>
                    <span className="wf-kv-value">
                      <Link to={`/workflow-runs/${selectedRun.id}?workflowId=${encodeURIComponent(workflow.id)}`}>
                        Open run
                      </Link>
                    </span>
                  </div>
                </div>
                {selectedRun.summary ? <p className="wf-detail-desc">{selectedRun.summary}</p> : null}
                {selectedRun.error ? (
                  <Banner tone="danger" title="Run failed">
                    {selectedRun.error}
                  </Banner>
                ) : null}
              </div>
              <div className="wf-card">
                <div className="wf-card-header">
                  <h2 className="wf-card-title">Cloud run timeline</h2>
                  <span className="wf-muted">{selectedRun.log.length} entries</span>
                </div>
                <RunTimeline run={selectedRun} />
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete automation ${workflow.name}?`}
        description="Permanently deletes this cloud automation and its recorded runs. This action cannot be undone."
        confirmLabel="Delete automation"
        busy={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteOpen(false);
          setDeleteError(null);
        }}
        onConfirm={() => {
          void handleDelete();
        }}
      />
    </div>
  );
}
