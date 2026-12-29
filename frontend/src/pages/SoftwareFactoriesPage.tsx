import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Banner,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Tabs,
  Textarea,
} from '@/components/ui';
import {
  FACTORY_AUTONOMY_DESCRIPTIONS,
  FACTORY_AUTONOMY_LABELS,
  FACTORY_AUTONOMY_LEVELS,
  FACTORY_CODE_SHIPPING_LABELS,
  FACTORY_CODE_SHIPPING_LEVELS,
  FACTORY_STAGE_KIND_LABELS,
  type FactoryAutonomyLevel,
  type FactoryCodeShipping,
  type SoftwareFactory,
  type SoftwareFactoryPatch,
} from '@shared/domain/workflows';
import {
  createFactory,
  describeError,
  listAutomations,
  listFactories,
  runWorkflowNow,
  updateFactory,
} from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { AutonomyPicker } from '@/features/softwareFactories/AutonomyPicker';
import { DraftEditor } from '@/features/softwareFactories/DraftEditor';
import { FactoryStageStatusBadge, FactoryStatusBadge } from '@/features/softwareFactories/FactoryBadges';
import { AutomationStatusBadge, TriggerBadge } from '@/features/workflows/components/WorkflowBadges';
import { WorkflowRunsList } from '@/features/workflows/components/WorkflowRunsList';
import { formatTimestamp } from '@/features/workflows/format';
import '@/features/workflows/workflows.css';
import '@/features/softwareFactories/softwareFactories.css';

type FactoryTab = 'factories' | 'groups' | 'drafts';

export default function SoftwareFactoriesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ automationId?: string; draftId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const pathname = location.pathname;
  const isNew = pathname.startsWith('/software-factories/new');
  const isDraftRoute = pathname.startsWith('/software-factories/drafts/');
  const isAutomationRoute = Boolean(params.automationId) && !isNew && !isDraftRoute;

  const factoriesState = useRpc(() => listFactories(), []);
  const automationsState = useRpc(() => listAutomations(), []);

  const factories = factoriesState.data?.factories ?? [];
  const drafts = factoriesState.data?.drafts ?? [];
  const automationsData = automationsState.data ?? null;

  const [tab, setTab] = useState<FactoryTab>(isDraftRoute ? 'drafts' : 'factories');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [createName, setCreateName] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createGoal, setCreateGoal] = useState('');
  const [createRepository, setCreateRepository] = useState('octocat/copilot-desktop');
  const [createAutonomy, setCreateAutonomy] = useState<FactoryAutonomyLevel>('manual');
  const [createShipping, setCreateShipping] = useState<FactoryCodeShipping>('draft-pr');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (isDraftRoute) setTab('drafts');
  }, [isDraftRoute]);

  const factoryParam = searchParams.get('factory');
  const selectedFactory = factories.find((factory) => factory.id === factoryParam) ?? factories[0] ?? null;

  const selectFactory = (id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('factory', id);
    setSearchParams(next, { replace: true });
  };

  const refreshAll = () => {
    factoriesState.reload();
    automationsState.reload();
  };

  const handleUpdateFactory = async (
    id: string,
    patch: SoftwareFactoryPatch,
    key: string,
  ): Promise<SoftwareFactory | null> => {
    setBusyAction(key);
    setActionError(null);
    try {
      const saved = await updateFactory(id, patch);
      factoriesState.reload();
      return saved;
    } catch (error) {
      setActionError(describeError(error));
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = createName.trim();
    if (!name) {
      setCreateError('Factory name is required.');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createFactory({
        name,
        description: createDescription.trim(),
        goal: createGoal.trim(),
        repository: createRepository.trim() || undefined,
        autonomy: createAutonomy,
        codeShipping: createShipping,
      });
      setCreateName('');
      setCreateDescription('');
      setCreateGoal('');
      factoriesState.reload();
      navigate(`/software-factories?factory=${encodeURIComponent(created.id)}`);
    } catch (error) {
      setCreateError(describeError(error));
    } finally {
      setCreating(false);
    }
  };

  const handleRunAutomation = async (workflowId: string) => {
    setBusyAction(`run-${workflowId}`);
    setActionError(null);
    try {
      const result = await runWorkflowNow(workflowId);
      navigate(`/workflow-runs/${result.run.id}?workflowId=${encodeURIComponent(workflowId)}`);
    } catch (error) {
      setActionError(describeError(error));
    } finally {
      setBusyAction(null);
    }
  };

  const heading = (
    <PageHeader
      title="Software factories"
      description="Use agents to handle recurring work on a cadence you choose. Factories coordinate automations, drafts, and autonomy."
      actions={
        <>
          <Button onClick={refreshAll} disabled={factoriesState.loading}>
            {factoriesState.loading ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Button variant="primary" onClick={() => navigate('/software-factories/new')}>
            New factory
          </Button>
        </>
      }
    />
  );

  const banners = (
    <>
      {actionError ? (
        <Banner tone="danger" title="Action failed" dismissible onDismiss={() => setActionError(null)}>
          {actionError}
        </Banner>
      ) : null}
    </>
  );

  if (isNew) {
    return (
      <div className="page sf-page">
        {heading}
        <div className="wf-back">
          <Link to="/software-factories">← Back to factories</Link>
        </div>
        <div className="sf-card">
          <div className="sf-card-head">
            <div>
              <h2 className="sf-card-title">New factory</h2>
              <p className="sf-muted">
                Describe the recurring outcome. You can refine stages and autonomy after creating it.
              </p>
            </div>
          </div>
          <form className="sf-form" onSubmit={handleCreate} noValidate>
            {createError ? (
              <p className="sf-inline-error" role="alert">
                {createError}
              </p>
            ) : null}
            <div className="sf-form-row">
              <Field label="Factory name" htmlFor="sf-create-name" required>
                <Input
                  id="sf-create-name"
                  value={createName}
                  onChange={(event) => setCreateName(event.target.value)}
                  placeholder="e.g. Release train"
                  invalid={Boolean(createError) && !createName.trim()}
                  autoComplete="off"
                />
              </Field>
              <Field label="Repository" htmlFor="sf-create-repo" hint="Repository this factory works in.">
                <Input
                  id="sf-create-repo"
                  value={createRepository}
                  onChange={(event) => setCreateRepository(event.target.value)}
                  placeholder="octocat/copilot-desktop"
                  autoComplete="off"
                />
              </Field>
            </div>
            <Field label="Goal" htmlFor="sf-create-goal" hint="What should the factory ship on a recurring basis?">
              <Textarea
                id="sf-create-goal"
                rows={3}
                value={createGoal}
                onChange={(event) => setCreateGoal(event.target.value)}
                placeholder="e.g. Cut a release every Thursday, run verification, and open the release pull request."
              />
            </Field>
            <Field label="Description" htmlFor="sf-create-desc">
              <Textarea
                id="sf-create-desc"
                rows={2}
                value={createDescription}
                onChange={(event) => setCreateDescription(event.target.value)}
                placeholder="Short summary shown in the factory list."
              />
            </Field>
            <div className="sf-form-row">
              <Field label="Autonomy" htmlFor="sf-create-autonomy" hint={FACTORY_AUTONOMY_DESCRIPTIONS[createAutonomy]}>
                <Select
                  id="sf-create-autonomy"
                  value={createAutonomy}
                  onChange={(event) => setCreateAutonomy(event.target.value as FactoryAutonomyLevel)}
                  options={FACTORY_AUTONOMY_LEVELS.map((level) => ({ value: level, label: FACTORY_AUTONOMY_LABELS[level] }))}
                />
              </Field>
              <Field label="Code shipping" htmlFor="sf-create-shipping" hint="How completed changes leave the factory.">
                <Select
                  id="sf-create-shipping"
                  value={createShipping}
                  onChange={(event) => setCreateShipping(event.target.value as FactoryCodeShipping)}
                  options={FACTORY_CODE_SHIPPING_LEVELS.map((level) => ({
                    value: level,
                    label: FACTORY_CODE_SHIPPING_LABELS[level],
                  }))}
                />
              </Field>
            </div>
            <div className="sf-form-actions">
              <Button type="button" onClick={() => navigate('/software-factories')} disabled={creating}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={creating}>
                Create factory
              </Button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (isDraftRoute) {
    const draftId = params.draftId ?? '';
    const draft = drafts.find((item) => item.id === draftId || item.factoryId === draftId) ?? null;
    return (
      <div className="page sf-page">
        {heading}
        {banners}
        {factoriesState.loading && !factoriesState.data ? (
          <div className="sf-card">
            <div className="wf-loading">
              <Spinner size="sm" /> Loading draft…
            </div>
          </div>
        ) : factoriesState.error ? (
          <ErrorState title="Couldn't load drafts" description={factoriesState.error} onRetry={factoriesState.reload} />
        ) : !draft ? (
          <EmptyState
            title="Draft not found"
            description="This draft is no longer available. It may have been started or deleted."
            action={<Button onClick={() => navigate('/software-factories')}>Back to factories</Button>}
          />
        ) : (
          <DraftEditor
            draft={draft}
            busy={busyAction === 'draft'}
            error={null}
            onBack={() => navigate('/software-factories')}
            onSubmit={(patch, activate) => {
              void handleUpdateFactory(draft.factoryId, activate ? { ...patch, status: 'active' } : patch, 'draft').then(
                (saved) => {
                  if (saved && activate) navigate(`/software-factories?factory=${encodeURIComponent(saved.id)}`);
                },
              );
            }}
          />
        )}
      </div>
    );
  }

  if (isAutomationRoute) {
    const automationId = params.automationId ?? '';
    const summary = automationsData?.automations.find((item) => item.workflow.id === automationId) ?? null;
    const group = automationsData?.groups.find((item) => item.id === automationId) ?? null;

    return (
      <div className="page sf-page">
        {heading}
        {banners}
        <div className="wf-back">
          <Link to="/software-factories">← Back to factories</Link>
          <Link to="/workflows">Automations</Link>
        </div>
        {automationsState.loading && !automationsData ? (
          <div className="sf-card">
            <div className="wf-loading">
              <Spinner size="sm" /> Loading automation…
            </div>
          </div>
        ) : automationsState.error ? (
          <ErrorState
            title="Couldn't load automations"
            description={automationsState.error}
            onRetry={automationsState.reload}
          />
        ) : summary ? (
          <>
            <div className="sf-card">
              <div className="sf-detail-head">
                <div className="wf-badges">
                  <Badge tone={summary.source === 'cloud' ? 'accent' : 'neutral'}>
                    {summary.source === 'cloud' ? 'Cloud' : 'Local'}
                  </Badge>
                  <Badge tone={summary.ownership === 'shared' ? 'accent' : 'neutral'}>
                    {summary.ownership === 'shared' ? 'Shared' : 'Personal'}
                  </Badge>
                  <TriggerBadge trigger={summary.workflow.trigger} />
                  <AutomationStatusBadge status={summary.status} />
                </div>
                <h2 className="sf-detail-title">{summary.workflow.name}</h2>
                <p className="sf-detail-desc">{summary.workflow.description || 'No description yet.'}</p>
              </div>
              <div className="sf-kv">
                <div className="sf-kv-item">
                  <span className="sf-kv-label">Repository</span>
                  <span className="sf-kv-value">{summary.repository ?? 'No repository'}</span>
                </div>
                <div className="sf-kv-item">
                  <span className="sf-kv-label">Last run</span>
                  <span className="sf-kv-value">{formatTimestamp(summary.latestRun?.startedAt ?? null)}</span>
                </div>
                <div className="sf-kv-item">
                  <span className="sf-kv-label">Pending improvements</span>
                  <span className="sf-kv-value">{summary.pendingImprovements}</span>
                </div>
                <div className="sf-kv-item">
                  <span className="sf-kv-label">Group</span>
                  <span className="sf-kv-value">
                    {summary.groupId ? (
                      <Link to={`/software-factories/${summary.groupId}`}>{summary.groupId}</Link>
                    ) : (
                      'Ungrouped'
                    )}
                  </span>
                </div>
              </div>
              <div className="sf-actions">
                <Button
                  variant="primary"
                  onClick={() => void handleRunAutomation(summary.workflow.id)}
                  loading={busyAction === `run-${summary.workflow.id}`}
                  disabled={!summary.workflow.enabled}
                  title={!summary.workflow.enabled ? 'Enable this automation before running it.' : undefined}
                >
                  Run now
                </Button>
                <Link className="ui-btn" to={`/workflows/${summary.workflow.id}`}>
                  Open in automations
                </Link>
              </div>
            </div>
            <div className="sf-card">
              <div className="sf-card-head">
                <h2 className="sf-card-title">Recent runs</h2>
                <span className="sf-muted">{summary.recentRuns.length}</span>
              </div>
              <WorkflowRunsList runs={summary.recentRuns} emptyMessage="This automation hasn't run yet." />
            </div>
          </>
        ) : group ? (
          <div className="sf-card">
            <div className="sf-detail-head">
              <div className="wf-badges">
                <Badge tone={group.ownerType === 'shared' ? 'accent' : 'neutral'}>
                  {group.ownerType === 'shared' ? 'Shared group' : 'Personal group'}
                </Badge>
                <Badge tone={group.status === 'attention' ? 'warning' : 'success'} dot>
                  {group.status === 'attention' ? 'Needs attention' : 'Ready'}
                </Badge>
              </div>
              <h2 className="sf-detail-title">{group.name}</h2>
              <p className="sf-detail-desc">{group.description}</p>
            </div>
            <div className="sf-kv">
              <div className="sf-kv-item">
                <span className="sf-kv-label">Repository</span>
                <span className="sf-kv-value">{group.repository ?? 'No repository'}</span>
              </div>
              <div className="sf-kv-item">
                <span className="sf-kv-label">Members</span>
                <span className="sf-kv-value">{group.memberIds.length}</span>
              </div>
            </div>
            <ul className="sf-member-list">
              {group.memberIds.map((id) => {
                const member = automationsData?.automations.find((item) => item.workflow.id === id);
                if (!member) return null;
                return (
                  <li key={id}>
                    <Link to={`/workflows/${id}`} className="sf-member-link">
                      <span>{member.workflow.name}</span>
                      <span className="wf-badges">
                        <TriggerBadge trigger={member.workflow.trigger} compact />
                        <AutomationStatusBadge status={member.status} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <EmptyState
            title="Automation not found"
            description="This automation or group is no longer available."
            action={<Button onClick={() => navigate('/workflows')}>Open automations</Button>}
          />
        )}
      </div>
    );
  }

  const tabItems = [
    { id: 'factories', label: 'Factories', count: factories.length },
    { id: 'groups', label: 'Automation groups', count: automationsData?.groups.length ?? 0 },
    { id: 'drafts', label: 'Drafts', count: drafts.length },
  ];

  return (
    <div className="page sf-page">
      {heading}
      {banners}
      <Tabs items={tabItems} value={tab} onChange={(id) => setTab(id as FactoryTab)} ariaLabel="Software factory views" />

      {tab === 'factories' ? (
        factoriesState.loading && !factoriesState.data ? (
          <div className="sf-card">
            <div className="wf-loading">
              <Spinner size="sm" /> Loading factories…
            </div>
          </div>
        ) : factoriesState.error ? (
          <ErrorState title="Couldn't load factories" description={factoriesState.error} onRetry={factoriesState.reload} />
        ) : factories.length === 0 ? (
          <EmptyState
            title="No factories yet"
            description="Create a factory to group automations, drafts, and autonomy under one recurring goal."
            action={
              <Link className="ui-btn ui-btn--primary" to="/software-factories/new">
                New factory
              </Link>
            }
          />
        ) : (
          <div className="sf-layout">
            <div className="sf-card">
              <div className="sf-card-head">
                <h2 className="sf-card-title">Factories</h2>
                <span className="sf-muted">{factories.length}</span>
              </div>
              <div className="wf-list">
                {factories.map((factory) => (
                  <button
                    key={factory.id}
                    type="button"
                    className={`sf-factory-card${selectedFactory?.id === factory.id ? ' is-selected' : ''}`}
                    aria-pressed={selectedFactory?.id === factory.id}
                    onClick={() => selectFactory(factory.id)}
                  >
                    <span className="wf-item-top">
                      <span className="sf-factory-name">{factory.name}</span>
                      <FactoryStatusBadge status={factory.status} />
                    </span>
                    <span className="sf-factory-desc">{factory.description || 'No description yet.'}</span>
                    <span className="sf-meta">
                      <span>{factory.repository}</span>
                      <span>{FACTORY_AUTONOMY_LABELS[factory.autonomy]}</span>
                      <span>
                        {factory.stages.filter((stage) => stage.status === 'succeeded').length}/{factory.stages.length} stages
                        done
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="sf-detail">
              {!selectedFactory ? (
                <EmptyState title="Select a factory" description="Choose a factory to see its stages and autonomy." />
              ) : (
                <>
                  <div className="sf-card">
                    <div className="sf-detail-head">
                      <div className="wf-badges">
                        <FactoryStatusBadge status={selectedFactory.status} />
                        <Badge tone="neutral">{FACTORY_AUTONOMY_LABELS[selectedFactory.autonomy]}</Badge>
                        <Badge tone="neutral">{FACTORY_CODE_SHIPPING_LABELS[selectedFactory.codeShipping]}</Badge>
                      </div>
                      <h2 className="sf-detail-title">{selectedFactory.name}</h2>
                      <p className="sf-detail-desc">{selectedFactory.description || 'No description yet.'}</p>
                    </div>
                    <div className="sf-kv">
                      <div className="sf-kv-item">
                        <span className="sf-kv-label">Repository</span>
                        <span className="sf-kv-value">{selectedFactory.repository}</span>
                      </div>
                      <div className="sf-kv-item">
                        <span className="sf-kv-label">Autonomy</span>
                        <span className="sf-kv-value">{FACTORY_AUTONOMY_LABELS[selectedFactory.autonomy]}</span>
                      </div>
                      <div className="sf-kv-item">
                        <span className="sf-kv-label">Code shipping</span>
                        <span className="sf-kv-value">{FACTORY_CODE_SHIPPING_LABELS[selectedFactory.codeShipping]}</span>
                      </div>
                      <div className="sf-kv-item">
                        <span className="sf-kv-label">Updated</span>
                        <span className="sf-kv-value">{formatTimestamp(selectedFactory.updatedAt)}</span>
                      </div>
                    </div>
                    <p className="sf-muted">
                      <strong>Goal:</strong> {selectedFactory.goal || 'No goal set yet.'}
                    </p>
                    <div className="sf-actions">
                      {selectedFactory.status === 'active' ? (
                        <Button
                          onClick={() =>
                            void handleUpdateFactory(selectedFactory.id, { status: 'paused' }, `status-${selectedFactory.id}`)
                          }
                          loading={busyAction === `status-${selectedFactory.id}`}
                        >
                          Pause factory
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          onClick={() =>
                            void handleUpdateFactory(selectedFactory.id, { status: 'active' }, `status-${selectedFactory.id}`)
                          }
                          loading={busyAction === `status-${selectedFactory.id}`}
                        >
                          Activate factory
                        </Button>
                      )}
                      <Button
                        disabled={selectedFactory.status === 'draft' || busyAction !== null}
                        onClick={() =>
                          void handleUpdateFactory(
                            selectedFactory.id,
                            {
                              status: 'draft',
                              draftTitle: selectedFactory.draftTitle ?? selectedFactory.name,
                              draftPrompt: selectedFactory.draftPrompt ?? selectedFactory.goal,
                            },
                            `status-${selectedFactory.id}`,
                          )
                        }
                      >
                        Move to draft
                      </Button>
                      <Link className="ui-btn" to="/takeoff">
                        Autonomy settings
                      </Link>
                    </div>
                  </div>

                  <div className="sf-card">
                    <div className="sf-card-head">
                      <div>
                        <h2 className="sf-card-title">Autonomy</h2>
                        <p className="sf-muted">Applies to this factory's agent and all sessions it starts.</p>
                      </div>
                    </div>
                    <AutonomyPicker
                      value={selectedFactory.autonomy}
                      onChange={(level) => {
                        if (!level) return;
                        void handleUpdateFactory(
                          selectedFactory.id,
                          { autonomy: level },
                          `autonomy-${selectedFactory.id}`,
                        );
                      }}
                      disabled={busyAction === `autonomy-${selectedFactory.id}`}
                      ariaLabel={`Autonomy for ${selectedFactory.name}`}
                    />
                    <Field
                      label="Code shipping"
                      htmlFor={`factory-shipping-${selectedFactory.id}`}
                      hint="How completed changes leave this factory."
                    >
                      <Select
                        id={`factory-shipping-${selectedFactory.id}`}
                        value={selectedFactory.codeShipping}
                        disabled={busyAction === `shipping-${selectedFactory.id}`}
                        onChange={(event) =>
                          void handleUpdateFactory(
                            selectedFactory.id,
                            { codeShipping: event.target.value as FactoryCodeShipping },
                            `shipping-${selectedFactory.id}`,
                          )
                        }
                        options={FACTORY_CODE_SHIPPING_LEVELS.map((level) => ({
                          value: level,
                          label: FACTORY_CODE_SHIPPING_LABELS[level],
                        }))}
                      />
                    </Field>
                  </div>

                  <div className="sf-card">
                    <div className="sf-card-head">
                      <h2 className="sf-card-title">Stages</h2>
                      <span className="sf-muted">{selectedFactory.stages.length}</span>
                    </div>
                    {selectedFactory.stages.length === 0 ? (
                      <p className="sf-muted">No stages configured for this factory yet.</p>
                    ) : (
                      <ol className="sf-stages">
                        {selectedFactory.stages.map((stage, index) => (
                          <li key={stage.id} className="sf-stage">
                            <span className="sf-stage-index" aria-hidden="true">
                              {index + 1}
                            </span>
                            <div>
                              <div className="sf-stage-name">
                                {stage.name} <span className="wf-muted">· {FACTORY_STAGE_KIND_LABELS[stage.kind]}</span>
                              </div>
                              <p className="sf-stage-detail">{stage.detail || 'No details for this stage.'}</p>
                            </div>
                            <FactoryStageStatusBadge status={stage.status} />
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )
      ) : null}

      {tab === 'groups' ? (
        automationsState.loading && !automationsData ? (
          <div className="sf-card">
            <div className="wf-loading">
              <Spinner size="sm" /> Loading automation groups…
            </div>
          </div>
        ) : automationsState.error ? (
          <ErrorState
            title="Couldn't load automation groups"
            description={automationsState.error}
            onRetry={automationsState.reload}
          />
        ) : (automationsData?.groups.length ?? 0) === 0 ? (
          <EmptyState
            title="No automation groups yet"
            description="Groups appear when automations share a trigger or run in the cloud."
          />
        ) : (
          <div className="sf-grid">
            {automationsData?.groups.map((group) => (
              <div key={group.id} className="sf-card">
                <div className="sf-card-head">
                  <div>
                    <h3 className="sf-card-title">{group.name}</h3>
                    <p className="sf-muted">{group.description}</p>
                  </div>
                  <Badge tone={group.status === 'attention' ? 'warning' : 'success'} dot>
                    {group.status === 'attention' ? 'Needs attention' : 'Ready'}
                  </Badge>
                </div>
                <div className="sf-meta">
                  <Badge tone={group.ownerType === 'shared' ? 'accent' : 'neutral'}>
                    {group.ownerType === 'shared' ? 'Shared' : 'Personal'}
                  </Badge>
                  <span>{group.repository ?? 'No repository'}</span>
                  <span>
                    {group.memberIds.length} {group.memberIds.length === 1 ? 'automation' : 'automations'}
                  </span>
                </div>
                <ul className="sf-member-list">
                  {group.memberIds.map((id) => {
                    const member = automationsData?.automations.find((item) => item.workflow.id === id);
                    if (!member) return null;
                    return (
                      <li key={id}>
                        <Link to={`/workflows/${id}`} className="sf-member-link">
                          <span>{member.workflow.name}</span>
                          <span className="wf-badges">
                            <TriggerBadge trigger={member.workflow.trigger} compact />
                            <AutomationStatusBadge status={member.status} />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <div className="sf-actions">
                  <Link className="ui-btn ui-btn--sm" to={`/software-factories/${group.id}`}>
                    Open group
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === 'drafts' ? (
        factoriesState.loading && !factoriesState.data ? (
          <div className="sf-card">
            <div className="wf-loading">
              <Spinner size="sm" /> Loading drafts…
            </div>
          </div>
        ) : factoriesState.error ? (
          <ErrorState title="Couldn't load drafts" description={factoriesState.error} onRetry={factoriesState.reload} />
        ) : drafts.length === 0 ? (
          <EmptyState
            title="No drafts yet"
            description="Factories moved to draft or created with unfinished details appear here."
            action={
              <Link className="ui-btn ui-btn--primary" to="/software-factories/new">
                New factory
              </Link>
            }
          />
        ) : (
          <div className="sf-grid">
            {drafts.map((draft) => (
              <div key={draft.id} className="sf-card">
                <div className="sf-card-head">
                  <div>
                    <h3 className="sf-card-title">{draft.title}</h3>
                    <p className="sf-muted">{draft.prompt || 'No prompt yet.'}</p>
                  </div>
                  <Badge tone="warning">Draft</Badge>
                </div>
                <div className="sf-meta">
                  <span>{draft.repository}</span>
                  <span>{FACTORY_AUTONOMY_LABELS[draft.autonomy]}</span>
                  <span>Updated {formatTimestamp(draft.updatedAt)}</span>
                </div>
                <div className="sf-actions">
                  <Link className="ui-btn ui-btn--primary ui-btn--sm" to={`/software-factories/drafts/${encodeURIComponent(draft.id)}`}>
                    Open draft
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
