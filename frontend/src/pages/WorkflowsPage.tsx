import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Badge, Banner, Button, EmptyState, ErrorState, Input, PageHeader, Select, Spinner, Tabs } from '@/components/ui';
import {
  WORKFLOW_RUN_STATUSES,
  WORKFLOW_RUN_STATUS_LABELS,
  WORKFLOW_STEP_KIND_GLYPHS,
  WORKFLOW_STEP_KIND_LABELS,
  type Workflow,
  type WorkflowRunStatus,
} from '@shared/domain/workflows';
import {
  createWorkflow,
  deleteWorkflow,
  describeError,
  getDreaming,
  getWorkflow,
  listAutomations,
  listWorkflows,
  listWorkflowRuns,
  runWorkflowNow,
  subscribeRunUpdated,
  subscribeWorkflowChanged,
  updateWorkflow,
} from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { ConfirmDialog } from '@/features/workflows/components/ConfirmDialog';
import { DreamingRunList } from '@/features/workflows/components/DreamingRunList';
import { WorkflowEditorDialog, type WorkflowEditorInput } from '@/features/workflows/components/WorkflowEditorDialog';
import { AutomationStatusBadge, RunStatusBadge, TriggerBadge } from '@/features/workflows/components/WorkflowBadges';
import { WorkflowRunsList } from '@/features/workflows/components/WorkflowRunsList';
import { cx, timeAgo } from '@/lib/utils';
import { rpcErrorCode } from '@/lib/transport';
import { useAppStore } from '@/stores/appStore';
import '@/features/workflows/workflows.css';

type ViewTab = 'automations' | 'groups' | 'runs' | 'dreaming';
type SourceFilter = 'all' | 'local' | 'cloud';
type RunStatusFilter = 'all' | WorkflowRunStatus;

const VIEW_TABS: ViewTab[] = ['automations', 'groups', 'runs', 'dreaming'];

function readView(value: string | null): ViewTab {
  return value && (VIEW_TABS as string[]).includes(value) ? (value as ViewTab) : 'automations';
}

export default function WorkflowsPage() {
  const params = useParams<{ workflowId?: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const view = readView(searchParams.get('view'));

  const bootstrap = useAppStore((state) => state.bootstrap);
  const accountId = (bootstrap?.account as { id?: string } | null)?.id ?? 'acc-1';

  const workflowsState = useRpc(() => listWorkflows(), []);
  const automationsState = useRpc(() => listAutomations(), []);
  const runsState = useRpc(() => listWorkflowRuns({ limit: 100 }), []);
  const dreamingState = useRpc(() => getDreaming({ accountId, scope: 'personal' }), [accountId]);

  const workflows = useMemo(() => workflowsState.data ?? [], [workflowsState.data]);
  const selectedId = params.workflowId ?? workflows[0]?.id ?? null;
  const detailState = useRpc(
    async () => {
      if (!selectedId) return null;
      try {
        return { id: selectedId, detail: await getWorkflow(selectedId) };
      } catch (error) {
        if (rpcErrorCode(error) === 'NOT_FOUND') return { id: selectedId, detail: null };
        throw error;
      }
    },
    [selectedId],
    { enabled: Boolean(selectedId) },
  );
  const detailSettled = Boolean(selectedId) && detailState.data?.id === selectedId;
  const detail = detailSettled ? detailState.data?.detail ?? null : null;
  const detailPending = Boolean(selectedId) && !detailSettled && !detailState.error;

  const [listQuery, setListQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [runStatusFilter, setRunStatusFilter] = useState<RunStatusFilter>('all');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ mode: 'create' | 'edit'; workflow: Workflow | null } | null>(null);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Workflow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const reloadWorkflows = workflowsState.reload;
  const reloadAutomations = automationsState.reload;
  const reloadRuns = runsState.reload;
  const reloadDreaming = dreamingState.reload;
  const reloadDetail = detailState.reload;

  useEffect(() => {
    const refresh = () => {
      reloadWorkflows();
      reloadAutomations();
      reloadRuns();
      if (selectedId) reloadDetail();
    };
    const offRun = subscribeRunUpdated(refresh);
    const offChanged = subscribeWorkflowChanged(refresh);
    return () => {
      offRun();
      offChanged();
    };
  }, [selectedId, reloadWorkflows, reloadAutomations, reloadRuns, reloadDetail]);

  const sourceById = useMemo(() => {
    const map = new Map<string, 'local' | 'cloud'>();
    for (const automation of automationsState.data?.automations ?? []) map.set(automation.workflow.id, automation.source);
    return map;
  }, [automationsState.data]);
  const isCloud = (id: string): boolean => sourceById.get(id) === 'cloud' || id.startsWith('cloud-');

  const visibleWorkflows = useMemo(() => {
    const needle = listQuery.trim().toLowerCase();
    return workflows.filter((workflow) => {
      const cloud = sourceById.get(workflow.id) === 'cloud' || workflow.id.startsWith('cloud-');
      if (sourceFilter === 'cloud' && !cloud) return false;
      if (sourceFilter === 'local' && cloud) return false;
      if (!needle) return true;
      return (
        workflow.name.toLowerCase().includes(needle) ||
        workflow.description.toLowerCase().includes(needle) ||
        workflow.id.toLowerCase().includes(needle)
      );
    });
  }, [workflows, listQuery, sourceFilter, sourceById]);

  const filteredRuns = useMemo(() => {
    const runs = runsState.data ?? [];
    if (runStatusFilter === 'all') return runs;
    return runs.filter((run) => run.status === runStatusFilter);
  }, [runsState.data, runStatusFilter]);

  const setView = (next: ViewTab) => {
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'automations') nextParams.delete('view');
    else nextParams.set('view', next);
    setSearchParams(nextParams, { replace: true });
  };

  const openCreate = () => {
    setEditorError(null);
    setEditor({ mode: 'create', workflow: null });
  };

  const openEdit = (workflow: Workflow) => {
    setEditorError(null);
    setEditor({ mode: 'edit', workflow });
  };

  const closeEditor = () => {
    if (!editorSaving) setEditor(null);
  };

  const handleSave = async (input: WorkflowEditorInput) => {
    if (!editor) return;
    setEditorSaving(true);
    setEditorError(null);
    try {
      if (editor.mode === 'create') {
        const created = await createWorkflow({
          name: input.name,
          description: input.description,
          trigger: input.trigger,
          steps: input.steps,
        });
        setEditor(null);
        reloadWorkflows();
        reloadAutomations();
        navigate(`/workflows/${created.id}`);
      } else if (editor.workflow) {
        await updateWorkflow(editor.workflow.id, {
          name: input.name,
          description: input.description,
          trigger: input.trigger,
          steps: input.steps,
        });
        setEditor(null);
        reloadWorkflows();
        reloadAutomations();
        reloadRuns();
        reloadDetail();
      }
    } catch (error) {
      setEditorError(describeError(error));
    } finally {
      setEditorSaving(false);
    }
  };

  const handleRun = async (workflow: Workflow) => {
    setBusyAction(`run-${workflow.id}`);
    setActionError(null);
    try {
      const result = await runWorkflowNow(workflow.id);
      reloadWorkflows();
      reloadAutomations();
      reloadRuns();
      if (selectedId === workflow.id) reloadDetail();
      navigate(`/workflow-runs/${result.run.id}?workflowId=${encodeURIComponent(workflow.id)}`);
    } catch (error) {
      setActionError(describeError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggle = async (workflow: Workflow) => {
    setBusyAction(`toggle-${workflow.id}`);
    setActionError(null);
    try {
      await updateWorkflow(workflow.id, { enabled: !workflow.enabled });
      reloadWorkflows();
      reloadAutomations();
      if (selectedId === workflow.id) reloadDetail();
    } catch (error) {
      setActionError(describeError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const deletedId = deleteTarget.id;
      await deleteWorkflow(deletedId);
      setDeleteTarget(null);
      reloadWorkflows();
      reloadAutomations();
      reloadRuns();
      if (selectedId === deletedId) navigate('/workflows');
      else if (selectedId) reloadDetail();
    } catch (error) {
      setDeleteError(describeError(error));
    } finally {
      setDeleting(false);
    }
  };

  const tabItems = [
    { id: 'automations', label: 'Automations', count: workflows.length },
    { id: 'groups', label: 'Groups', count: automationsState.data?.groups.length ?? 0 },
    { id: 'runs', label: 'Runs', count: runsState.data?.length ?? 0 },
    {
      id: 'dreaming',
      label: 'Dreaming',
      count: (dreamingState.data?.runs.length ?? 0) + (dreamingState.data?.repositoryRuns.length ?? 0),
    },
  ];

  return (
    <div className="page wf-page">
      <PageHeader
        title="Automations"
        description="Use agents to handle recurring work on a cadence you choose or triggered by events."
        actions={
          <>
            <Button onClick={() => navigate('/templates')}>Browse templates</Button>
            <Button variant="primary" onClick={openCreate}>
              New automation
            </Button>
          </>
        }
      />

      {actionError ? (
        <Banner tone="danger" title="Action failed" dismissible onDismiss={() => setActionError(null)}>
          {actionError}
        </Banner>
      ) : null}

      <Tabs items={tabItems} value={view} onChange={(id) => setView(readView(id))} ariaLabel="Automations views" />

      {view === 'automations' ? (
        <div className="wf-layout">
          <div className="wf-card">
            <div className="wf-toolbar">
              <Input
                className="wf-search"
                aria-label="Search automations"
                placeholder="Search automations…"
                value={listQuery}
                onChange={(event) => setListQuery(event.target.value)}
              />
              <Select
                className="wf-toolbar-select"
                aria-label="Filter by source"
                value={sourceFilter}
                onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
                options={[
                  { value: 'all', label: 'All sources' },
                  { value: 'local', label: 'Local' },
                  { value: 'cloud', label: 'Cloud' },
                ]}
              />
            </div>

            {workflowsState.loading && workflows.length === 0 ? (
              <div className="wf-loading">
                <Spinner size="sm" /> Loading automations…
              </div>
            ) : workflowsState.error ? (
              <ErrorState
                title="Couldn't load automations"
                description={workflowsState.error}
                onRetry={reloadWorkflows}
              />
            ) : visibleWorkflows.length === 0 ? (
              <EmptyState
                title="No automations found"
                description={
                  workflows.length === 0
                    ? 'Start from scratch or turn an existing agent skill into an automation.'
                    : 'Try a different search or adjust your filters.'
                }
                action={
                  workflows.length === 0 ? (
                    <Button variant="primary" onClick={openCreate}>
                      New automation
                    </Button>
                  ) : (
                    <Button
                      onClick={() => {
                        setListQuery('');
                        setSourceFilter('all');
                      }}
                    >
                      Clear filters
                    </Button>
                  )
                }
              />
            ) : (
              <ul className="wf-list">
                {visibleWorkflows.map((workflow) => {
                  const latest = workflow.latestRun ?? null;
                  return (
                    <li key={workflow.id}>
                      <Link
                        to={`/workflows/${workflow.id}`}
                        className={cx('wf-list-item', selectedId === workflow.id && 'is-selected')}
                      >
                        <div className="wf-item-top">
                          <span className="wf-item-name">{workflow.name}</span>
                          {latest ? <RunStatusBadge status={latest.status} /> : <Badge tone="neutral">No runs yet</Badge>}
                        </div>
                        <p className="wf-item-desc">{workflow.description || 'No description yet.'}</p>
                        <div className="wf-item-meta">
                          <TriggerBadge trigger={workflow.trigger} compact />
                          {isCloud(workflow.id) ? <Badge tone="accent">Cloud</Badge> : null}
                          {!workflow.enabled ? <Badge tone="neutral">Disabled</Badge> : null}
                          <span>{workflow.lastRunAt ? `Last run ${timeAgo(workflow.lastRunAt)}` : 'Never run'}</span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="wf-detail">
            {!selectedId ? (
              <EmptyState
                title="Select an automation"
                description="Choose an automation from the list to see its steps and recent runs."
              />
            ) : detailPending ? (
              <div className="wf-card">
                <div className="wf-loading">
                  <Spinner size="sm" /> Loading automation…
                </div>
              </div>
            ) : detailState.error ? (
              <ErrorState
                title="Couldn't load automation details"
                description={detailState.error}
                onRetry={reloadDetail}
              />
            ) : !detail ? (
              <EmptyState
                title="Automation not found"
                description="This automation may have been deleted. Choose another automation from the list."
                action={<Button onClick={() => navigate('/workflows')}>Back to automations</Button>}
              />
            ) : (
              <>
                <div className="wf-card">
                  <div className="wf-detail-head">
                    <div className="wf-badges">
                      <TriggerBadge trigger={detail.workflow.trigger} />
                      {detail.workflow.enabled ? (
                        <Badge tone="success" dot>
                          Enabled
                        </Badge>
                      ) : (
                        <Badge tone="neutral" dot>
                          Disabled
                        </Badge>
                      )}
                      {isCloud(detail.workflow.id) ? (
                        <Badge tone="accent">Cloud automation</Badge>
                      ) : (
                        <Badge tone="neutral">Local</Badge>
                      )}
                    </div>
                    <h2 className="wf-detail-title">{detail.workflow.name}</h2>
                    <p className="wf-detail-desc">{detail.workflow.description || 'No description yet.'}</p>
                  </div>
                  <div className="wf-actions">
                    <Button
                      variant="primary"
                      onClick={() => void handleRun(detail.workflow)}
                      loading={busyAction === `run-${detail.workflow.id}`}
                      disabled={!detail.workflow.enabled}
                      title={!detail.workflow.enabled ? 'Enable this automation before running it.' : undefined}
                    >
                      Run now
                    </Button>
                    <Button onClick={() => openEdit(detail.workflow)}>Edit</Button>
                    <Button
                      onClick={() => void handleToggle(detail.workflow)}
                      loading={busyAction === `toggle-${detail.workflow.id}`}
                    >
                      {detail.workflow.enabled ? 'Disable' : 'Enable'}
                    </Button>
                    {isCloud(detail.workflow.id) ? (
                      <Button variant="ghost" onClick={() => navigate(`/cloud/${detail.workflow.id}`)}>
                        Cloud view
                      </Button>
                    ) : null}
                    <Button
                      variant="danger"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(detail.workflow);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                {detail.runs[0]?.error ? (
                  <Banner tone="danger" title="Latest run failed">
                    {detail.runs[0].error}{' '}
                    <Link to={`/workflow-runs/${detail.runs[0].id}?workflowId=${encodeURIComponent(detail.workflow.id)}`}>
                      Open run
                    </Link>
                  </Banner>
                ) : null}

                <div className="wf-card">
                  <div className="wf-card-header">
                    <h3 className="wf-card-title">Steps</h3>
                    <span className="wf-muted">{detail.workflow.steps.length} steps</span>
                  </div>
                  {detail.workflow.steps.length === 0 ? (
                    <p className="wf-muted">No steps configured yet. Edit this automation to add steps.</p>
                  ) : (
                    <ol className="wf-steps">
                      {detail.workflow.steps.map((step) => (
                        <li key={step.id} className="wf-step">
                          <span className="wf-step-glyph" aria-hidden="true">
                            {WORKFLOW_STEP_KIND_GLYPHS[step.kind]}
                          </span>
                          <div>
                            <div className="wf-step-title">{step.title}</div>
                            <p className="wf-step-detail">{step.detail || 'No details for this step.'}</p>
                            {step.tool ? <span className="wf-step-tool">tool: {step.tool}</span> : null}
                          </div>
                          <Badge tone="neutral">{WORKFLOW_STEP_KIND_LABELS[step.kind]}</Badge>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <div className="wf-card">
                  <div className="wf-card-header">
                    <h3 className="wf-card-title">Recent runs</h3>
                    <span className="wf-muted">{detail.runs.length} recorded</span>
                  </div>
                  <WorkflowRunsList
                    runs={detail.runs}
                    emptyMessage="This automation hasn't run yet. Start a run to see its output here."
                  />
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {view === 'groups' ? (
        automationsState.loading && !automationsState.data ? (
          <div className="wf-card">
            <div className="wf-loading">
              <Spinner size="sm" /> Loading groups…
            </div>
          </div>
        ) : automationsState.error ? (
          <ErrorState
            title="Couldn't load automations"
            description="Something went wrong loading your automations. Check your connection and try again."
            onRetry={reloadAutomations}
          >
            <p className="wf-muted">{automationsState.error}</p>
          </ErrorState>
        ) : (automationsState.data?.groups.length ?? 0) === 0 ? (
          <EmptyState
            title="No groups yet"
            description="Groups appear when automations share a trigger or run in the cloud."
          />
        ) : (
          <div className="wf-grid">
            {automationsState.data?.groups.map((group) => (
              <div key={group.id} className="wf-card wf-group-card">
                <div className="wf-card-header">
                  <div>
                    <h3 className="wf-card-title">{group.name}</h3>
                    <p className="wf-muted">{group.description}</p>
                  </div>
                  <Badge tone={group.status === 'attention' ? 'warning' : 'success'} dot>
                    {group.status === 'attention' ? 'Needs attention' : 'Ready'}
                  </Badge>
                </div>
                <div className="wf-item-meta">
                  <Badge tone={group.ownerType === 'shared' ? 'accent' : 'neutral'}>
                    {group.ownerType === 'shared' ? 'Shared' : 'Personal'}
                  </Badge>
                  <span>{group.repository ?? 'No repository'}</span>
                  <span>
                    {group.memberIds.length} {group.memberIds.length === 1 ? 'automation' : 'automations'}
                  </span>
                </div>
                <ul className="wf-member-list">
                  {group.memberIds.map((id) => {
                    const summary = automationsState.data?.automations.find((item) => item.workflow.id === id);
                    if (!summary) return null;
                    return (
                      <li key={id}>
                        <Link to={`/workflows/${id}`} className="wf-member-link">
                          <span>{summary.workflow.name}</span>
                          <span className="wf-badges">
                            <TriggerBadge trigger={summary.workflow.trigger} compact />
                            <AutomationStatusBadge status={summary.status} />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )
      ) : null}

      {view === 'runs' ? (
        <div className="wf-card">
          <div className="wf-toolbar">
            <Select
              className="wf-toolbar-select"
              aria-label="Filter runs by status"
              value={runStatusFilter}
              onChange={(event) => setRunStatusFilter(event.target.value as RunStatusFilter)}
              options={[
                { value: 'all', label: 'All statuses' },
                ...WORKFLOW_RUN_STATUSES.map((status) => ({ value: status, label: WORKFLOW_RUN_STATUS_LABELS[status] })),
              ]}
            />
            <Button onClick={reloadRuns} disabled={runsState.loading}>
              {runsState.loading ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
          {runsState.loading && !runsState.data ? (
            <div className="wf-loading">
              <Spinner size="sm" /> Loading runs…
            </div>
          ) : runsState.error ? (
            <ErrorState title="Couldn't load runs" description={runsState.error} onRetry={reloadRuns} />
          ) : (
            <WorkflowRunsList
              runs={filteredRuns}
              showWorkflow
              emptyMessage={
                (runsState.data?.length ?? 0) > 0 ? 'No runs match the current filters.' : 'No recent runs found.'
              }
            />
          )}
        </div>
      ) : null}

      {view === 'dreaming' ? (
        <div className="wf-banner-stack">
          {dreamingState.loading && !dreamingState.data ? (
            <div className="wf-card">
              <div className="wf-loading">
                <Spinner size="sm" /> Loading dreaming activity…
              </div>
            </div>
          ) : dreamingState.error ? (
            <ErrorState
              title="Dreaming activity couldn't be loaded"
              description={dreamingState.error}
              onRetry={reloadDreaming}
            />
          ) : !dreamingState.data ? (
            <EmptyState
              title="No dreaming activity yet"
              description="When dreaming is on, recent runs for your account and for repositories you've added appear here."
            />
          ) : (
            <>
              <div className="wf-card">
                <div className="wf-card-header">
                  <div>
                    <h3 className="wf-card-title">Personal</h3>
                    <p className="wf-muted">Recent activity from your personal dreaming automations.</p>
                  </div>
                  <div className="wf-actions">
                    <a
                      className="ui-btn ui-btn--sm"
                      href="https://github.com/settings/copilot/memory"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Manage memories
                    </a>
                    <Button size="sm" onClick={reloadDreaming} disabled={dreamingState.loading}>
                      Refresh
                    </Button>
                  </div>
                </div>
                <DreamingRunList runs={dreamingState.data.personalRuns} />
              </div>
              <div className="wf-card">
                <div className="wf-card-header">
                  <div>
                    <h3 className="wf-card-title">Repository</h3>
                    <p className="wf-muted">Code review and repository customization memories.</p>
                  </div>
                </div>
                <DreamingRunList runs={dreamingState.data.repositoryRuns} />
              </div>
            </>
          )}
        </div>
      ) : null}

      <WorkflowEditorDialog
        open={editor !== null}
        mode={editor?.mode ?? 'create'}
        initial={editor?.workflow ?? null}
        saving={editorSaving}
        error={editorError}
        onClose={closeEditor}
        onSubmit={(input) => {
          void handleSave(input);
        }}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete automation ${deleteTarget?.name ?? ''}?`}
        description="Permanently deletes this automation and its recorded runs. This action cannot be undone."
        confirmLabel="Delete automation"
        busy={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          void handleDelete();
        }}
      />
    </div>
  );
}
