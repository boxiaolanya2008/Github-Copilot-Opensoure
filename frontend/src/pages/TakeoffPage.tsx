import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Banner, Button, EmptyState, ErrorState, Field, Input, PageHeader, Select, Spinner } from '@/components/ui';
import {
  FACTORY_AUTONOMY_LABELS,
  FACTORY_AUTONOMY_DESCRIPTIONS,
  FACTORY_CODE_SHIPPING_LABELS,
  FACTORY_CODE_SHIPPING_LEVELS,
  resolveEffectiveAutonomy,
  resolveEffectiveCodeShipping,
  type AccountAutonomyDefaults,
  type FactoryAutonomyLevel,
  type FactoryCodeShipping,
  type ProjectAutonomyOverride,
  type ProjectProfile,
} from '@shared/domain/workflows';
import {
  describeError,
  listAutomations,
  listProjectProfiles,
  updateProjectProfile,
  type ProjectProfilePatch,
} from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { AutonomyPicker } from '@/features/softwareFactories/AutonomyPicker';
import { AutomationStatusBadge, TriggerBadge } from '@/features/workflows/components/WorkflowBadges';
import { formatTimestamp } from '@/features/workflows/format';
import '@/features/workflows/workflows.css';
import '@/features/softwareFactories/softwareFactories.css';

export default function TakeoffPage() {
  const { projectId } = useParams<{ projectId?: string }>();
  const navigate = useNavigate();

  const profilesState = useRpc(() => listProjectProfiles(), []);
  const automationsState = useRpc(() => listAutomations(), []);

  const [profiles, setProfiles] = useState<ProjectProfile[]>([]);
  const [accountDefaults, setAccountDefaults] = useState<AccountAutonomyDefaults>({
    autonomy: 'suggest',
    codeShipping: 'draft-pr',
  });
  const [savingField, setSavingField] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [newRepo, setNewRepo] = useState('');

  useEffect(() => {
    if (!profilesState.data) return;
    setProfiles(profilesState.data.profiles);
    setAccountDefaults(profilesState.data.accountDefaults);
  }, [profilesState.data]);

  useEffect(() => {
    if (!savedNotice) return undefined;
    const timer = setTimeout(() => setSavedNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [savedNotice]);

  const selected = useMemo(() => {
    if (projectId) return profiles.find((profile) => profile.projectId === projectId) ?? null;
    return profiles[0] ?? null;
  }, [profiles, projectId]);
  const projectNotFound = Boolean(projectId) && profiles.length > 0 && selected === null;

  const needsYou = useMemo(
    () => (automationsState.data?.automations ?? []).filter((item) => item.status === 'needs-input'),
    [automationsState.data],
  );
  const projectAutomations = useMemo(
    () => (automationsState.data?.automations ?? []).filter((item) => item.repository === selected?.repository),
    [automationsState.data, selected?.repository],
  );

  const applyProfile = (saved: ProjectProfile) => {
    setProfiles((previous) => previous.map((item) => (item.projectId === saved.projectId ? saved : item)));
  };

  const saveProfile = async (key: string, patch: ProjectProfilePatch, notice: string) => {
    if (!selected) return;
    setSavingField(key);
    setActionError(null);
    try {
      const saved = await updateProjectProfile(selected.projectId, patch);
      applyProfile(saved);
      setSavedNotice(notice);
    } catch (error) {
      setActionError(describeError(error));
    } finally {
      setSavingField(null);
    }
  };

  const handleAutonomyChange = (level: FactoryAutonomyLevel | null) => {
    if (!level) return;
    void saveProfile('autonomy', { autonomy: level }, `Autonomy saved: ${FACTORY_AUTONOMY_LABELS[level]}.`);
  };

  const handleShippingChange = (level: FactoryCodeShipping) => {
    void saveProfile('shipping', { codeShipping: level }, `Code shipping saved: ${FACTORY_CODE_SHIPPING_LABELS[level]}.`);
  };

  const handleOverrideChange = (repo: string, override: ProjectAutonomyOverride) => {
    if (!selected) return;
    const next = { ...selected.repositoryOverrides, [repo]: override };
    void saveProfile('overrides', { repositoryOverrides: next }, 'Repository autonomy settings saved.');
  };

  const handleRemoveOverride = (repo: string) => {
    if (!selected) return;
    const next = { ...selected.repositoryOverrides };
    delete next[repo];
    void saveProfile('overrides', { repositoryOverrides: next }, 'Repository override removed.');
  };

  const handleAddRepo = () => {
    if (!selected) return;
    const repo = newRepo.trim();
    if (!repo || repo in selected.repositoryOverrides) {
      setNewRepo('');
      return;
    }
    setNewRepo('');
    handleOverrideChange(repo, {});
  };

  const overridesBusy = savingField === 'overrides';

  return (
    <div className="page sf-page">
      <PageHeader
        title="Takeoff"
        description="Choose a cloud project and decide how much autonomy its agents have."
        actions={
          <Button
            onClick={() => {
              profilesState.reload();
              automationsState.reload();
            }}
            disabled={profilesState.loading}
          >
            {profilesState.loading ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />

      {actionError ? (
        <Banner tone="danger" title="Couldn't save autonomy" dismissible onDismiss={() => setActionError(null)}>
          {actionError}
        </Banner>
      ) : null}
      {savedNotice ? (
        <Banner tone="success" dismissible onDismiss={() => setSavedNotice(null)}>
          {savedNotice}
        </Banner>
      ) : null}
      {needsYou.length > 0 ? (
        <Banner
          tone="warning"
          title="Needs you"
          actions={
            <Link className="ui-btn ui-btn--sm" to="/workflows">
              Open automations
            </Link>
          }
        >
          {needsYou.map((item) => item.workflow.name).join(', ')}{' '}
          {needsYou.length === 1 ? 'needs' : 'need'} your input before {needsYou.length === 1 ? 'it' : 'they'} can continue.
        </Banner>
      ) : null}

      {profilesState.loading && !profilesState.data ? (
        <div className="sf-card">
          <div className="wf-loading">
            <Spinner size="sm" /> Loading projects…
          </div>
        </div>
      ) : profilesState.error ? (
        <ErrorState title="Couldn't load cloud projects" description={profilesState.error} onRetry={profilesState.reload} />
      ) : projectNotFound ? (
        <EmptyState
          title="Project not found"
          description="This project is no longer available. Choose another project from the sidebar."
          action={<Button onClick={() => navigate('/takeoff')}>Choose a project</Button>}
        />
      ) : (
        <div className="sf-sidebar-layout">
          <aside className="sf-card" aria-label="Projects">
            <div className="sf-card-head">
              <h2 className="sf-card-title">Projects</h2>
              <span className="sf-muted">{profiles.length}</span>
            </div>
            {profiles.length === 0 ? (
              <EmptyState size="sm" title="No projects yet" description="Cloud projects appear here once they are created." />
            ) : (
              <ul className="sf-project-list">
                {profiles.map((profile) => (
                  <li key={profile.projectId}>
                    <Link
                      to={`/takeoff/${encodeURIComponent(profile.projectId)}`}
                      className={`sf-project-link${selected?.projectId === profile.projectId ? ' is-active' : ''}`}
                    >
                      <span className="sf-project-name">{profile.name}</span>
                      <span className="sf-project-repo">{profile.repository || 'No repository'}</span>
                      <span className="sf-meta">
                        <Badge tone="neutral">{FACTORY_AUTONOMY_LABELS[profile.autonomy]}</Badge>
                        {!profile.memoryEnabled ? <Badge tone="neutral">Memory off</Badge> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <div className="sf-detail">
            {!selected ? (
              <EmptyState title="Select a project" description="Choose a project to configure its autonomy settings." />
            ) : (
              <>
                <div className="sf-card">
                  <div className="sf-detail-head">
                    <div className="wf-badges">
                      <Badge tone="accent">{FACTORY_AUTONOMY_LABELS[selected.autonomy]}</Badge>
                      <Badge tone="neutral">{FACTORY_CODE_SHIPPING_LABELS[selected.codeShipping]}</Badge>
                      {!selected.memoryEnabled ? <Badge tone="neutral">Memory off</Badge> : null}
                    </div>
                    <h2 className="sf-detail-title">{selected.name}</h2>
                    <p className="sf-detail-desc">{selected.description || 'No description yet.'}</p>
                  </div>
                  <div className="sf-kv">
                    <div className="sf-kv-item">
                      <span className="sf-kv-label">Repository</span>
                      <span className="sf-kv-value">{selected.repository || 'No repository'}</span>
                    </div>
                    <div className="sf-kv-item">
                      <span className="sf-kv-label">Project autonomy</span>
                      <span className="sf-kv-value">{FACTORY_AUTONOMY_LABELS[selected.autonomy]}</span>
                    </div>
                    <div className="sf-kv-item">
                      <span className="sf-kv-label">Code shipping</span>
                      <span className="sf-kv-value">{FACTORY_CODE_SHIPPING_LABELS[selected.codeShipping]}</span>
                    </div>
                    <div className="sf-kv-item">
                      <span className="sf-kv-label">Updated</span>
                      <span className="sf-kv-value">{formatTimestamp(selected.updatedAt)}</span>
                    </div>
                  </div>
                  <div className="sf-actions">
                    <Link className="ui-btn" to={`/projects/${encodeURIComponent(selected.projectId)}`}>
                      Open project settings
                    </Link>
                  </div>
                </div>

                <div className="sf-card">
                  <div className="sf-card-head">
                    <div>
                      <h2 className="sf-card-title">Autonomy settings</h2>
                      <p className="sf-muted">
                        The project's agent uses your default. Sessions use their repository's level, then your default.
                      </p>
                    </div>
                    {savingField ? <span className="sf-muted">Saving…</span> : null}
                  </div>

                  <div className="sf-section">
                    <h3 className="sf-section-title">Account default</h3>
                    <div className="sf-actions">
                      <Badge tone="neutral">{FACTORY_AUTONOMY_LABELS[accountDefaults.autonomy]}</Badge>
                      <Badge tone="neutral">{FACTORY_CODE_SHIPPING_LABELS[accountDefaults.codeShipping]}</Badge>
                    </div>
                    <p className="sf-muted">Applies to every cloud project and repository without its own level.</p>
                  </div>

                  <div className="sf-section">
                    <h3 className="sf-section-title">{selected.name} level</h3>
                    <p className="sf-muted">Applies to the project's agent and all sessions, ahead of repository settings.</p>
                    <AutonomyPicker
                      value={selected.autonomy}
                      onChange={handleAutonomyChange}
                      disabled={savingField === 'autonomy'}
                      ariaLabel={`Project autonomy for ${selected.name}`}
                    />
                    <p className="sf-muted">{FACTORY_AUTONOMY_DESCRIPTIONS[selected.autonomy]}</p>
                  </div>

                  <div className="sf-section">
                    <Field
                      label="Code shipping"
                      htmlFor="takeoff-code-shipping"
                      hint="How completed changes leave this project's automations."
                    >
                      <Select
                        id="takeoff-code-shipping"
                        value={selected.codeShipping}
                        disabled={savingField === 'shipping'}
                        onChange={(event) => handleShippingChange(event.target.value as FactoryCodeShipping)}
                        options={FACTORY_CODE_SHIPPING_LEVELS.map((level) => ({
                          value: level,
                          label: FACTORY_CODE_SHIPPING_LABELS[level],
                        }))}
                      />
                    </Field>
                  </div>

                  <div className="sf-section">
                    <h3 className="sf-section-title">Repository overrides</h3>
                    <p className="sf-muted">
                      Applies to this repository's sessions after the Project setting and before the account default.
                    </p>
                    {Object.keys(selected.repositoryOverrides).length === 0 ? (
                      <p className="sf-muted">Add a repository to this Project to configure per-repository autonomy.</p>
                    ) : (
                      Object.entries(selected.repositoryOverrides).map(([repo, override]) => {
                        const effectiveAutonomy = resolveEffectiveAutonomy(accountDefaults.autonomy, selected.autonomy, override.autonomy ?? null);
                        const effectiveShipping = resolveEffectiveCodeShipping(
                          accountDefaults.codeShipping,
                          selected.codeShipping,
                          override.codeShipping ?? null,
                        );
                        return (
                          <div key={repo} className="sf-override-row">
                            <div className="sf-card-head">
                              <div>
                                <span className="sf-override-repo">{repo}</span>
                                <div className="sf-muted">
                                  Effective: {FACTORY_AUTONOMY_LABELS[effectiveAutonomy]} ·{' '}
                                  {FACTORY_CODE_SHIPPING_LABELS[effectiveShipping]}
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={overridesBusy}
                                onClick={() => handleRemoveOverride(repo)}
                                aria-label={`Remove override for ${repo}`}
                              >
                                Remove
                              </Button>
                            </div>
                            <div className="sf-section">
                              <span className="ui-field-label">Autonomy for {repo}</span>
                              <AutonomyPicker
                                value={override.autonomy ?? null}
                                onChange={(level) => handleOverrideChange(repo, { ...override, autonomy: level ?? undefined })}
                                allowInherit
                                inheritedValue={selected.autonomy}
                                inheritedLabel="Project level"
                                disabled={overridesBusy}
                                ariaLabel={`Autonomy for ${repo}`}
                              />
                            </div>
                            <Field
                              label="Code shipping"
                              htmlFor={`takeoff-repo-shipping-${repo}`}
                              hint="This repository uses the Project's level, then the account default."
                            >
                              <Select
                                id={`takeoff-repo-shipping-${repo}`}
                                value={override.codeShipping ?? 'inherit'}
                                disabled={overridesBusy}
                                onChange={(event) =>
                                  handleOverrideChange(repo, {
                                    ...override,
                                    codeShipping:
                                      event.target.value === 'inherit'
                                        ? undefined
                                        : (event.target.value as FactoryCodeShipping),
                                  })
                                }
                                options={[
                                  {
                                    value: 'inherit',
                                    label: `Use project level (${FACTORY_CODE_SHIPPING_LABELS[selected.codeShipping]})`,
                                  },
                                  ...FACTORY_CODE_SHIPPING_LEVELS.map((level) => ({
                                    value: level,
                                    label: FACTORY_CODE_SHIPPING_LABELS[level],
                                  })),
                                ]}
                              />
                            </Field>
                          </div>
                        );
                      })
                    )}
                    <div className="sf-actions">
                      <Input
                        className="wf-search"
                        aria-label="Repository to add"
                        placeholder="owner/repository"
                        value={newRepo}
                        onChange={(event) => setNewRepo(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            handleAddRepo();
                          }
                        }}
                      />
                      <Button onClick={handleAddRepo} disabled={overridesBusy || !newRepo.trim()}>
                        Add repository
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="sf-card">
                  <div className="sf-card-head">
                    <div>
                      <h2 className="sf-card-title">Project automations</h2>
                      <p className="sf-muted">
                        Showing automations for <span className="wf-mono">{selected.repository || 'this project'}</span>.
                      </p>
                    </div>
                    <span className="sf-muted">{projectAutomations.length}</span>
                  </div>
                  {automationsState.loading && !automationsState.data ? (
                    <div className="wf-loading">
                      <Spinner size="sm" /> Loading automations…
                    </div>
                  ) : automationsState.error ? (
                    <ErrorState
                      title="Couldn't load automations"
                      description={automationsState.error}
                      onRetry={automationsState.reload}
                    />
                  ) : projectAutomations.length === 0 ? (
                    <p className="sf-muted">No automations were found for this project's repositories.</p>
                  ) : (
                    <ul className="sf-member-list">
                      {projectAutomations.map((item) => (
                        <li key={item.workflow.id}>
                          <Link to={`/workflows/${item.workflow.id}`} className="sf-member-link">
                            <span>{item.workflow.name}</span>
                            <span className="wf-badges">
                              <TriggerBadge trigger={item.workflow.trigger} compact />
                              <AutomationStatusBadge status={item.status} />
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
