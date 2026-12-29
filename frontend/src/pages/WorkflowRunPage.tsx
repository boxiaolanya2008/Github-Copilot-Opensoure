import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge, Banner, Button, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import {
  WORKFLOW_STEP_KIND_GLYPHS,
  WORKFLOW_STEP_KIND_LABELS,
  type Workflow,
  type WorkflowRun,
} from '@shared/domain/workflows';
import { describeError, getWorkflow, listWorkflowRuns, runWorkflowNow, subscribeRunUpdated } from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { RunTimeline } from '@/features/workflows/components/RunTimeline';
import { RunStatusBadge, RunTriggerBadge } from '@/features/workflows/components/WorkflowBadges';
import { formatDuration, formatTimestamp } from '@/features/workflows/format';
import '@/features/workflows/workflows.css';

interface RunPageData {
  runId: string | null;
  run: WorkflowRun | null;
  workflow: Workflow | null;
}

function stepOutcome(stepId: string, run: WorkflowRun): 'completed' | 'failed' | 'not-started' {
  const entries = run.log.filter((entry) => entry.stepId === stepId);
  if (entries.length === 0) return 'not-started';
  return entries.some((entry) => entry.level === 'error') ? 'failed' : 'completed';
}

export default function WorkflowRunPage() {
  const { runId } = useParams<{ runId: string }>();
  const [searchParams] = useSearchParams();
  const workflowIdParam = searchParams.get('workflowId');
  const navigate = useNavigate();

  const state = useRpc<RunPageData>(async () => {
    if (!runId) return { runId: null, run: null, workflow: null };
    if (workflowIdParam) {
      const detail = await getWorkflow(workflowIdParam);
      const run =
        detail.runs.find((item) => item.id === runId) ??
        (await listWorkflowRuns({ workflowId: workflowIdParam, limit: 200 })).find((item) => item.id === runId) ??
        null;
      return { runId, run, workflow: detail.workflow };
    }
    const runs = await listWorkflowRuns({ limit: 200 });
    const run = runs.find((item) => item.id === runId) ?? null;
    if (!run) return { runId, run: null, workflow: null };
    try {
      const detail = await getWorkflow(run.workflowId);
      return { runId, run, workflow: detail.workflow };
    } catch {
      return { runId, run, workflow: null };
    }
  }, [runId, workflowIdParam]);

  const settled = Boolean(runId) && state.data?.runId === runId;
  const baseRun = settled ? state.data?.run ?? null : null;
  const workflow = settled ? state.data?.workflow ?? null : null;
  const [liveRun, setLiveRun] = useState<WorkflowRun | null>(null);
  const [rerunBusy, setRerunBusy] = useState(false);
  const [rerunError, setRerunError] = useState<string | null>(null);

  useEffect(() => {
    setLiveRun(null);
  }, [runId]);

  useEffect(() => {
    if (baseRun) setLiveRun(baseRun);
  }, [baseRun]);

  useEffect(() => {
    if (!runId) return undefined;
    return subscribeRunUpdated((event) => {
      if (event.run.id === runId) setLiveRun(event.run);
    });
  }, [runId]);

  const handleRunAgain = async () => {
    if (!workflow) return;
    setRerunBusy(true);
    setRerunError(null);
    try {
      const result = await runWorkflowNow(workflow.id);
      navigate(`/workflow-runs/${result.run.id}?workflowId=${encodeURIComponent(workflow.id)}`);
    } catch (error) {
      setRerunError(describeError(error));
    } finally {
      setRerunBusy(false);
    }
  };

  const run = liveRun ?? baseRun;

  const backLinks = (
    <div className="wf-back">
      <Link to="/workflows">← Automations</Link>
      {run ? <Link to={`/workflows/${run.workflowId}`}>Open automation</Link> : null}
      {workflow ? <Link to={`/workflows/${workflow.id}`}>{workflow.name}</Link> : null}
    </div>
  );

  if (!run && state.error) {
    return (
      <div className="page wf-page">
        {backLinks}
        <ErrorState title="Couldn't load this run" description={state.error} onRetry={state.reload} />
      </div>
    );
  }

  if (!run && !settled) {
    return (
      <div className="page wf-page">
        {backLinks}
        <div className="wf-card">
          <div className="wf-loading">
            <Spinner size="sm" /> Loading run…
          </div>
        </div>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="page wf-page">
        {backLinks}
        <EmptyState
          title="That automation run wasn't found."
          description="It may have been deleted with its automation. Open Automations to choose another run."
          action={<Button onClick={() => navigate('/workflows')}>Open Automations</Button>}
        />
      </div>
    );
  }

  const isCloud = run.workflowId.startsWith('cloud-');
  const steps = workflow?.steps ?? [];

  return (
    <div className="page wf-page">
      {backLinks}
      {rerunError ? (
        <Banner tone="danger" title="Couldn't start the run" dismissible onDismiss={() => setRerunError(null)}>
          {rerunError}
        </Banner>
      ) : null}
      <PageHeader
        title={run.workflowName ?? workflow?.name ?? 'Automation run'}
        subtitle={
          <>
            Run <span className="wf-mono">{run.id}</span>
          </>
        }
        actions={
          <>
            {isCloud ? (
              <Button variant="ghost" onClick={() => navigate(`/cloud/${run.workflowId}/${run.id}`)}>
                Cloud view
              </Button>
            ) : null}
            <Button
              variant="primary"
              onClick={() => void handleRunAgain()}
              loading={rerunBusy}
              disabled={!workflow || !workflow.enabled}
              title={!workflow ? 'Open the automation to run it again.' : !workflow.enabled ? 'This automation is disabled.' : undefined}
            >
              Run automation
            </Button>
          </>
        }
      />

      <div className="wf-card">
        <div className="wf-card-header">
          <h2 className="wf-card-title">Run summary</h2>
          <div className="wf-badges">
            <RunStatusBadge status={run.status} />
            <RunTriggerBadge trigger={run.trigger} />
            {isCloud ? <Badge tone="accent">Cloud</Badge> : null}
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
            <span className="wf-kv-value">{run.durationMs !== null ? `Ran for ${formatDuration(run.durationMs)}` : 'Not recorded'}</span>
          </div>
          <div className="wf-kv-item">
            <span className="wf-kv-label">Automation</span>
            <span className="wf-kv-value">
              <Link to={`/workflows/${run.workflowId}`}>{run.workflowName ?? run.workflowId}</Link>
            </span>
          </div>
        </div>
        {run.summary ? <p className="wf-detail-desc">{run.summary}</p> : null}
        {run.error ? (
          <Banner tone="danger" title="Run failed">
            {run.error}
          </Banner>
        ) : null}
      </div>

      <div className="wf-card">
        <div className="wf-card-header">
          <h2 className="wf-card-title">Run timeline</h2>
          <span className="wf-muted">
            {run.log.length} {run.log.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>
        <RunTimeline run={run} />
      </div>

      {steps.length > 0 ? (
        <div className="wf-card">
          <div className="wf-card-header">
            <h2 className="wf-card-title">Steps</h2>
            <span className="wf-muted">{steps.length} configured</span>
          </div>
          <ol className="wf-steps">
            {steps.map((step) => {
              const outcome = stepOutcome(step.id, run);
              return (
                <li key={step.id} className="wf-step">
                  <span className="wf-step-glyph" aria-hidden="true">
                    {WORKFLOW_STEP_KIND_GLYPHS[step.kind]}
                  </span>
                  <div>
                    <div className="wf-step-title">{step.title}</div>
                    <p className="wf-step-detail">{step.detail || 'No details for this step.'}</p>
                    {step.tool ? <span className="wf-step-tool">tool: {step.tool}</span> : null}
                  </div>
                  <div className="wf-badges">
                    <Badge tone="neutral">{WORKFLOW_STEP_KIND_LABELS[step.kind]}</Badge>
                    {outcome === 'completed' ? (
                      <Badge tone="success">Completed</Badge>
                    ) : outcome === 'failed' ? (
                      <Badge tone="danger">Failed</Badge>
                    ) : (
                      <Badge tone="neutral">Not started</Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
