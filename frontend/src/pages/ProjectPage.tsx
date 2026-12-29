import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Badge,
  Banner,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Switch,
  Textarea,
} from '@/components/ui';
import {
  FACTORY_AUTONOMY_LABELS,
  FACTORY_CODE_SHIPPING_LABELS,
  FACTORY_CODE_SHIPPING_LEVELS,
  PROJECT_INSTRUCTIONS_BYTE_LIMIT,
  byteLength,
  resolveEffectiveAutonomy,
  resolveEffectiveCodeShipping,
  type FactoryAutonomyLevel,
  type FactoryCodeShipping,
  type ProjectAutonomyOverride,
  type ProjectProfile,
} from '@shared/domain/workflows';
import { rpcErrorCode } from '@/lib/transport';
import {
  describeError,
  getProjectProfile,
  listAutomations,
  updateProjectProfile,
  type ProjectProfilePatch,
} from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { AutonomyPicker } from '@/features/softwareFactories/AutonomyPicker';
import { AutomationStatusBadge, TriggerBadge } from '@/features/workflows/components/WorkflowBadges';
import { formatTimestamp } from '@/features/workflows/format';
import '@/features/workflows/workflows.css';
import '@/features/softwareFactories/softwareFactories.css';

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const state = useRpc(async () => {
    if (!projectId) return null;
    try {
      return await getProjectProfile(projectId);
    } catch (error) {
      if (rpcErrorCode(error) === 'NOT_FOUND') return null;
      throw error;
    }
  }, [projectId]);
  const automationsState = useRpc(() => listAutomations(), []);

  const [profile, setProfile] = useState<ProjectProfile | null>(null);
  const [instructions, setInstructions] = useState('');
  const [instructionsDirty, setInstructionsDirty] = useState(false);
  const [newRepo, setNewRepo] = useState('');
  const [savingField, setSavingField] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [identityOpen, setIdentityOpen] = useState(false);
  const [identityName, setIdentityName] = useState('');
  const [identityDescription, setIdentityDescription] = useState('');
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);

  useEffect(() => {
    if (!state.data) return;
    setProfile(state.data.profile);
    setInstructions(state.data.profile.instructions);
    setInstructionsDirty(false);
  }, [state.data]);

  useEffect(() => {
    if (!savedNotice) return undefined;
    const timer = setTimeout(() => setSavedNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [savedNotice]);

  const accountDefaults = state.data?.accountDefaults ?? { autonomy: 'suggest' as FactoryAutonomyLevel, codeShipping: 'draft-pr' as FactoryCodeShipping };

  const projectAutomations = useMemo(() => {
    const automations = automationsState.data?.automations ?? [];
    return automations.filter((item) => !item.repository || item.repository === profile?.repository);
  }, [automationsState.data, profile?.repository]);

  const instructionBytes = byteLength(instructions);
  const instructionsTooLong = instructionBytes > PROJECT_INSTRUCTIONS_BYTE_LIMIT;

  const savePatch = async (key: string, patch: ProjectProfilePatch, notice: string): Promise<ProjectProfile | null> => {
    if (!projectId) return null;
    setSavingField(key);
    setActionError(null);
    try {
      const saved = await updateProjectProfile(projectId, patch);
      setProfile(saved);
      setSavedNotice(notice);
      return saved;
    } catch (error) {
      setActionError(describeError(error));
      return null;
    } finally {
      setSavingField(null);
    }
  };

  const openIdentity = () => {
    if (!profile) return;
    setIdentityName(profile.name);
    setIdentityDescription(profile.description);
    setIdentityError(null);
    setIdentityOpen(true);
  };

  const handleSaveIdentity = async () => {
    const name = identityName.trim();
    if (!name) {
      setIdentityError('Project name is required.');
      return;
    }
    if (!projectId) return;
    setIdentitySaving(true);
    setIdentityError(null);
    try {
      const saved = await updateProjectProfile(projectId, { name, description: identityDescription });
      setProfile(saved);
      setSavedNotice('Project identity saved.');
      setIdentityOpen(false);
    } catch (error) {
      setIdentityError(describeError(error));
    } finally {
      setIdentitySaving(false);
    }
  };

  const handleMemoryToggle = (checked: boolean) => {
    void savePatch(
      'memory',
      { memoryEnabled: checked },
      checked ? 'Memory enabled. Saved preferences are used again.' : 'Memory disabled. Saved preferences retained.',
    );
  };

  const handleSaveInstructions = async () => {
    if (!profile || instructionsTooLong) return;
    const saved = await savePatch('instructions', { instructions }, 'Instructions saved.');
    if (saved) setInstructionsDirty(false);
  };

  const handleAutonomyChange = (level: FactoryAutonomyLevel | null) => {
    if (!level) return;
    void savePatch('autonomy', { autonomy: level }, `Autonomy saved: ${FACTORY_AUTONOMY_LABELS[level]}.`);
  };

  const handleShippingChange = (level: FactoryCodeShipping) => {
    void savePatch('shipping', { codeShipping: level }, `Code shipping saved: ${FACTORY_CODE_SHIPPING_LABELS[level]}.`);
  };

  const updateOverrides = (next: Record<string, ProjectAutonomyOverride>) => {
    if (!profile) return;
    setProfile({ ...profile, repositoryOverrides: next });
    void savePatch('overrides', { repositoryOverrides: next }, 'Repository overrides saved.');
  };

  const handleOverrideChange = (repo: string, override: ProjectAutonomyOverride) => {
    if (!profile) return;
    updateOverrides({ ...profile.repositoryOverrides, [repo]: override });
  };

  const handleRemoveOverride = (repo: string) => {
    if (!profile) return;
    const next = { ...profile.repositoryOverrides };
    delete next[repo];
    updateOverrides(next);
  };

  const handleAddRepo = () => {
    if (!profile) return;
    const repo = newRepo.trim();
    if (!repo || repo in profile.repositoryOverrides) {
      setNewRepo('');
      return;
    }
    setNewRepo('');
    updateOverrides({ ...profile.repositoryOverrides, [repo]: {} });
  };

  const backLinks = (
    <div className="wf-back">
      <Link to="/cloud-projects">← Projects</Link>
      <Link to="/takeoff">Takeoff</Link>
      <Link to="/workflows">Automations</Link>
    </div>
  );

  if (state.loading && !state.data && !state.error) {
    return (
      <div className="page wf-page">
        {backLinks}
        <div className="wf-card">
          <div className="wf-loading">
            <Spinner size="sm" /> Loading project…
          </div>
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="page wf-page">
        {backLinks}
        <ErrorState title="Couldn't load this project" description={state.error} onRetry={state.reload} />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="page wf-page">
        {backLinks}
        <EmptyState
          title="Project not found"
          description="This project is no longer available. Choose another project from the sidebar."
          action={
            <Link className="ui-btn ui-btn--primary" to="/takeoff">
              Choose a project
            </Link>
          }
        />
      </div>
    );
  }

  const overrides = Object.entries(profile.repositoryOverrides);
  const overridesBusy = savingField === 'overrides';
  const effectiveAutonomy = resolveEffectiveAutonomy(accountDefaults.autonomy, profile.autonomy);
  const effectiveShipping = resolveEffectiveCodeShipping(accountDefaults.codeShipping, profile.codeShipping);

  return (
    <div className="page wf-page">
      {backLinks}
      <PageHeader
        title={profile.name}
        subtitle={profile.repository}
        actions={
          <>
            <Button onClick={openIdentity}>Edit identity</Button>
            <Link className="ui-btn" to={`/takeoff/${encodeURIComponent(profile.projectId)}`}>
              Autonomy settings
            </Link>
          </>
        }
      />

      {actionError ? (
        <Banner tone="danger" title="Couldn't save changes" dismissible onDismiss={() => setActionError(null)}>
          {actionError}
        </Banner>
      ) : null}
      {savedNotice ? (
        <Banner tone="success" dismissible onDismiss={() => setSavedNotice(null)}>
          {savedNotice}
        </Banner>
      ) : null}

      <div className="sf-card">
        <div className="sf-card-head">
          <div>
            <h2 className="sf-card-title">Project profile</h2>
            <p className="sf-muted">{profile.description || 'No description yet.'}</p>
          </div>
          <Button size="sm" onClick={openIdentity}>
            Customize
          </Button>
        </div>
        <div className="sf-kv">
          <div className="sf-kv-item">
            <span className="sf-kv-label">Project id</span>
            <span className="sf-kv-value wf-mono">{profile.projectId}</span>
          </div>
          <div className="sf-kv-item">
            <span className="sf-kv-label">Repository</span>
            <span className="sf-kv-value">{profile.repository}</span>
          </div>
          <div className="sf-kv-item">
            <span className="sf-kv-label">Autonomy</span>
            <span className="sf-kv-value">{FACTORY_AUTONOMY_LABELS[profile.autonomy]}</span>
          </div>
          <div className="sf-kv-item">
            <span className="sf-kv-label">Code shipping</span>
            <span className="sf-kv-value">{FACTORY_CODE_SHIPPING_LABELS[profile.codeShipping]}</span>
          </div>
          <div className="sf-kv-item">
            <span className="sf-kv-label">Updated</span>
            <span className="sf-kv-value">{formatTimestamp(profile.updatedAt)}</span>
          </div>
        </div>
      </div>

      <div className="sf-card">
        <div className="sf-card-head">
          <div>
            <h2 className="sf-card-title">Instructions &amp; memory</h2>
            <p className="sf-muted">Changes apply after current work finishes.</p>
          </div>
          <Switch
            checked={profile.memoryEnabled}
            onChange={handleMemoryToggle}
            disabled={savingField === 'memory'}
            label={profile.memoryEnabled ? 'Memory enabled' : 'Memory disabled'}
          />
        </div>

        {!profile.memoryEnabled ? (
          <Banner tone="info">Memory is off. Saved preferences are kept but not used. Turn it on to edit.</Banner>
        ) : null}

        <Field
          label="Instructions"
          htmlFor="project-instructions"
          hint="Tell agents what to focus on in this project."
          error={
            instructionsTooLong
              ? `This is ${instructionBytes.toLocaleString()} bytes. Shorten it to ${PROJECT_INSTRUCTIONS_BYTE_LIMIT.toLocaleString()} bytes or fewer to save.`
              : undefined
          }
        >
          <Textarea
            id="project-instructions"
            rows={6}
            value={instructions}
            maxLength={6000}
            disabled={!profile.memoryEnabled || savingField === 'instructions'}
            invalid={instructionsTooLong}
            placeholder="e.g., Focus on the github-app repository. Open draft pull requests. Summarize your work in bullet points."
            onChange={(event) => {
              setInstructions(event.target.value);
              setInstructionsDirty(true);
            }}
          />
        </Field>
        <div className="sf-actions">
          <span className={`sf-counter${instructionsTooLong ? ' is-over' : ''}`}>
            {instructionBytes.toLocaleString()} / {PROJECT_INSTRUCTIONS_BYTE_LIMIT.toLocaleString()} bytes
          </span>
          <span className="grow" />
          {savingField === 'instructions' ? <span className="sf-muted">Saving…</span> : null}
          {!instructionsDirty && !savingField ? <span className="sf-inline-success">Saved</span> : null}
          <Button
            variant="primary"
            size="sm"
            loading={savingField === 'instructions'}
            disabled={!profile.memoryEnabled || instructionsTooLong || !instructionsDirty}
            onClick={() => void handleSaveInstructions()}
          >
            Save instructions
          </Button>
        </div>
      </div>

      <div className="sf-card">
        <div className="sf-card-head">
          <div>
            <h2 className="sf-card-title">Autonomy</h2>
            <p className="sf-muted">
              Account default: {FACTORY_AUTONOMY_LABELS[accountDefaults.autonomy]} ·{' '}
              {FACTORY_CODE_SHIPPING_LABELS[accountDefaults.codeShipping]}
            </p>
          </div>
          <Badge tone="neutral">
            Effective: {FACTORY_AUTONOMY_LABELS[effectiveAutonomy]} · {FACTORY_CODE_SHIPPING_LABELS[effectiveShipping]}
          </Badge>
        </div>

        <div className="sf-section">
          <h3 className="sf-section-title">{profile.name} autonomy</h3>
          <p className="sf-muted">Applies to this project's agent and all sessions, ahead of repository settings.</p>
          <AutonomyPicker
            value={profile.autonomy}
            onChange={handleAutonomyChange}
            disabled={savingField === 'autonomy'}
            ariaLabel="Project autonomy level"
          />
        </div>

        <div className="sf-section">
          <Field label="Code shipping" htmlFor="project-code-shipping" hint="How completed changes leave this project.">
            <Select
              id="project-code-shipping"
              value={profile.codeShipping}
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
          <p className="sf-muted">Each repository uses its own level first, then the project level, then the account default.</p>
          {overrides.length === 0 ? (
            <p className="sf-muted">Add a repository to this Project to configure per-repository autonomy.</p>
          ) : (
            overrides.map(([repo, override]) => (
              <div key={repo} className="sf-override-row">
                <div className="sf-card-head">
                  <span className="sf-override-repo">{repo}</span>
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
                    inheritedValue={profile.autonomy}
                    inheritedLabel="project level"
                    disabled={overridesBusy}
                    ariaLabel={`Autonomy for ${repo}`}
                  />
                </div>
                <Field label="Code shipping" htmlFor={`repo-shipping-${repo}`} hint="This repository uses the Project's level, then the account default.">
                  <Select
                    id={`repo-shipping-${repo}`}
                    value={override.codeShipping ?? 'inherit'}
                    disabled={overridesBusy}
                    onChange={(event) =>
                      handleOverrideChange(repo, {
                        ...override,
                        codeShipping: event.target.value === 'inherit' ? undefined : (event.target.value as FactoryCodeShipping),
                      })
                    }
                    options={[
                      { value: 'inherit', label: `Use project level (${FACTORY_CODE_SHIPPING_LABELS[profile.codeShipping]})` },
                      ...FACTORY_CODE_SHIPPING_LEVELS.map((level) => ({
                        value: level,
                        label: FACTORY_CODE_SHIPPING_LABELS[level],
                      })),
                    ]}
                  />
                </Field>
              </div>
            ))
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
            <p className="sf-muted">Automations that run in this project or its repository.</p>
          </div>
          <span className="sf-muted">{projectAutomations.length}</span>
        </div>
        {automationsState.loading && !automationsState.data ? (
          <div className="wf-loading">
            <Spinner size="sm" /> Loading automations…
          </div>
        ) : automationsState.error ? (
          <ErrorState title="Couldn't load automations" description={automationsState.error} onRetry={automationsState.reload} />
        ) : projectAutomations.length === 0 ? (
          <p className="sf-muted">No automations were found for this project.</p>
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

      <Dialog
        open={identityOpen}
        onClose={() => {
          if (!identitySaving) setIdentityOpen(false);
        }}
        title="Project identity"
        description="Customize how this project appears across Copilot."
        size="sm"
        hideClose={identitySaving}
        footer={
          <div className="wf-dialog-actions">
            <Button variant="ghost" onClick={() => setIdentityOpen(false)} disabled={identitySaving}>
              Cancel
            </Button>
            <Button variant="primary" loading={identitySaving} onClick={() => void handleSaveIdentity()}>
              Save
            </Button>
          </div>
        }
      >
        <div className="sf-form">
          {identityError ? (
            <p className="sf-inline-error" role="alert">
              {identityError}
            </p>
          ) : null}
          <Field label="Project name" htmlFor="project-identity-name" required>
            <Input
              id="project-identity-name"
              value={identityName}
              onChange={(event) => setIdentityName(event.target.value)}
              invalid={Boolean(identityError) && !identityName.trim()}
              autoComplete="off"
            />
          </Field>
          <Field label="Description" htmlFor="project-identity-description">
            <Textarea
              id="project-identity-description"
              rows={3}
              value={identityDescription}
              onChange={(event) => setIdentityDescription(event.target.value)}
              placeholder="What does this project build or maintain?"
            />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
