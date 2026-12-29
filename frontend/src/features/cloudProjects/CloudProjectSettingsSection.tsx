import { useState, type FormEvent } from 'react';
import {
  AUTONOMY_OPTIONS,
  CLOUD_PROJECT_COLORS,
  CLOUD_PROJECT_DESCRIPTION_MAX,
  CLOUD_PROJECT_GOAL_LABEL_MAX,
  CLOUD_PROJECT_ICONS,
  CLOUD_PROJECT_INSTRUCTION_MAX,
  CLOUD_PROJECT_MAX_REPOSITORIES,
  CLOUD_PROJECT_NAME_MAX,
  GOAL_PREVIEW_STATES,
  OVERVIEW_PREVIEW_STATES,
  RECOVERY_NOTICES,
  TAB_PREVIEW_STATES,
  validateWorkerLimit,
  type CloudProject,
  type CloudProjectAutonomy,
  type CloudProjectGoalPreviewState,
  type CloudProjectOverviewPreviewState,
  type CloudProjectPatch,
  type CloudProjectRecoveryNotice,
  type CloudProjectTabPreviewState,
} from '@shared/domain/cloudProjects';

const REPO_PATTERN = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)?$/;
const AGENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/;

export interface CloudProjectSettingsSectionProps {
  project: CloudProject;
  busy: boolean;
  onSave: (patch: CloudProjectPatch) => Promise<CloudProject | null>;
  onDelete: () => Promise<void>;
}

interface SettingsDraft {
  name: string;
  description: string;
  repositories: string[];
  newRepository: string;
  agent: string;
  autonomy: CloudProjectAutonomy;
  workerLimit: string;
  instruction: string;
  goalLabel: string;
  icon: string;
  color: string;
  pullRequests: boolean;
  issues: boolean;
  reports: boolean;
  previewGoal: CloudProjectGoalPreviewState;
  previewOverview: CloudProjectOverviewPreviewState;
  previewAutomations: CloudProjectTabPreviewState;
  previewSessions: CloudProjectTabPreviewState;
  recoveryNotice: CloudProjectRecoveryNotice;
}

function draftFromProject(project: CloudProject): SettingsDraft {
  const { settings } = project;
  return {
    name: settings.name,
    description: settings.description,
    repositories: [...settings.repositories],
    newRepository: '',
    agent: project.agent,
    autonomy: settings.autonomy,
    workerLimit: String(settings.workerLimit),
    instruction: settings.instruction,
    goalLabel: settings.goalLabel,
    icon: settings.appearance.icon,
    color: settings.appearance.color,
    pullRequests: settings.output.pullRequests,
    issues: settings.output.issues,
    reports: settings.output.reports,
    previewGoal: settings.previews.goal,
    previewOverview: settings.previews.overview,
    previewAutomations: settings.previews.automations,
    previewSessions: settings.previews.sessions,
    recoveryNotice: settings.previews.recoveryNotice,
  };
}

export function CloudProjectSettingsSection({ project, busy, onSave, onDelete }: CloudProjectSettingsSectionProps) {
  const [draft, setDraft] = useState<SettingsDraft>(() => draftFromProject(project));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const update = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setFormError(null);
  };

  const addRepository = () => {
    const candidate = draft.newRepository.trim();
    if (!candidate) return;
    if (!REPO_PATTERN.test(candidate)) {
      setFormError('Enter a repository like owner/name.');
      return;
    }
    if (draft.repositories.some((repo) => repo.toLowerCase() === candidate.toLowerCase())) {
      setFormError(`${candidate} is already in this project.`);
      return;
    }
    if (draft.repositories.length >= CLOUD_PROJECT_MAX_REPOSITORIES) {
      setFormError(`Select at most ${CLOUD_PROJECT_MAX_REPOSITORIES} repositories.`);
      return;
    }
    setDraft((current) => ({ ...current, repositories: [...current.repositories, candidate], newRepository: '' }));
    setFormError(null);
  };

  const removeRepository = (repo: string) => {
    setDraft((current) => ({ ...current, repositories: current.repositories.filter((item) => item !== repo) }));
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setFormError('Project name is required.');
      return;
    }
    if (name.length > CLOUD_PROJECT_NAME_MAX) {
      setFormError(`Project name must be at most ${CLOUD_PROJECT_NAME_MAX} characters.`);
      return;
    }
    if (draft.description.trim().length > CLOUD_PROJECT_DESCRIPTION_MAX) {
      setFormError(`Description must be at most ${CLOUD_PROJECT_DESCRIPTION_MAX} characters.`);
      return;
    }
    const agent = draft.agent.trim();
    if (!AGENT_PATTERN.test(agent)) {
      setFormError('Agent names use letters, digits, ".", "_" or "-" and start with a letter or digit.');
      return;
    }
    const workerLimit = Number(draft.workerLimit);
    const workerProblem = validateWorkerLimit(workerLimit);
    if (workerProblem) {
      setFormError(workerProblem);
      return;
    }
    if (draft.goalLabel.trim().length > CLOUD_PROJECT_GOAL_LABEL_MAX) {
      setFormError(`Goal label must be at most ${CLOUD_PROJECT_GOAL_LABEL_MAX} characters.`);
      return;
    }
    if (draft.instruction.length > CLOUD_PROJECT_INSTRUCTION_MAX) {
      setFormError(`Instructions must be at most ${CLOUD_PROJECT_INSTRUCTION_MAX} characters.`);
      return;
    }
    const patch: CloudProjectPatch = {
      ...(agent !== project.agent ? { agent } : {}),
      settings: {
        name,
        description: draft.description.trim(),
        repositories: draft.repositories,
        autonomy: draft.autonomy,
        instruction: draft.instruction,
        workerLimit,
        goalLabel: draft.goalLabel.trim(),
        appearance: { icon: draft.icon, color: draft.color },
        output: { pullRequests: draft.pullRequests, issues: draft.issues, reports: draft.reports },
        previews: {
          goal: draft.previewGoal,
          overview: draft.previewOverview,
          automations: draft.previewAutomations,
          sessions: draft.previewSessions,
          recoveryNotice: draft.recoveryNotice,
        },
      },
    };
    setFormError(null);
    setSaving(true);
    const saved = await onSave(patch);
    setSaving(false);
    if (saved) setDraft(draftFromProject(saved));
  };

  const handleDelete = async () => {
    setDeleting(true);
    await onDelete();
    setDeleting(false);
  };

  const disabled = busy || saving || deleting;

  return (
    <form className="cloud-projects-section cloud-projects-settings-form" onSubmit={handleSubmit} noValidate>
      <div className="cloud-projects-section-head">
        <h2 className="cloud-projects-section-title">Project settings</h2>
        <span className="ui-field-hint">Changes save to the backend and apply to new sessions.</span>
      </div>

      <div className="cloud-projects-subsection">
        <h3 className="cloud-projects-subsection-title">General</h3>
        <div className="cloud-projects-dialog-row">
          <label className="ui-field">
            <span className="ui-field-label">Project name</span>
            <input
              className="ui-input"
              value={draft.name}
              maxLength={CLOUD_PROJECT_NAME_MAX}
              disabled={disabled}
              onChange={(event) => update('name', event.target.value)}
            />
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Goal label</span>
            <input
              className="ui-input"
              value={draft.goalLabel}
              maxLength={CLOUD_PROJECT_GOAL_LABEL_MAX}
              placeholder="copilot"
              disabled={disabled}
              onChange={(event) => update('goalLabel', event.target.value)}
            />
            <span className="ui-field-hint">Track issues with this label. Empty uses copilot.</span>
          </label>
        </div>
        <label className="ui-field">
          <span className="ui-field-label">Description</span>
          <input
            className="ui-input"
            value={draft.description}
            maxLength={CLOUD_PROJECT_DESCRIPTION_MAX}
            placeholder="What this project is responsible for"
            disabled={disabled}
            onChange={(event) => update('description', event.target.value)}
          />
        </label>
      </div>

      <div className="cloud-projects-subsection">
        <h3 className="cloud-projects-subsection-title">Repositories</h3>
        <span className="ui-field-hint">Sessions can start in any of these repositories. Adding or removing one saves exactly this list for the project.</span>
        {draft.repositories.length === 0 ? (
          <div className="ui-banner ui-banner--warning">Connect a repository to use these instructions.</div>
        ) : (
          <ul className="cloud-projects-repo-list">
            {draft.repositories.map((repo) => (
              <li key={repo} className="cloud-projects-repo-item">
                <span className="cloud-projects-repo-name">{repo}</span>
                {draft.repositories.length === 1 && repo === project.repo ? (
                  <span className="ui-badge">Primary</span>
                ) : null}
                <button
                  type="button"
                  className="ui-btn ui-btn--sm ui-btn--ghost"
                  disabled={disabled}
                  aria-label={`Remove ${repo}`}
                  onClick={() => removeRepository(repo)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="cloud-projects-inline-form">
          <input
            className="ui-input"
            value={draft.newRepository}
            placeholder="owner/name"
            aria-label="Add repository"
            disabled={disabled || draft.repositories.length >= CLOUD_PROJECT_MAX_REPOSITORIES}
            onChange={(event) => update('newRepository', event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addRepository();
              }
            }}
          />
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            disabled={disabled || !draft.newRepository.trim() || draft.repositories.length >= CLOUD_PROJECT_MAX_REPOSITORIES}
            onClick={addRepository}
          >
            Add repository
          </button>
        </div>
      </div>

      <div className="cloud-projects-subsection">
        <h3 className="cloud-projects-subsection-title">Agent</h3>
        <div className="cloud-projects-dialog-row">
          <label className="ui-field">
            <span className="ui-field-label">Agent</span>
            <input
              className="ui-input"
              value={draft.agent}
              disabled={disabled}
              onChange={(event) => update('agent', event.target.value)}
            />
            <span className="ui-field-hint">Sessions for this project run as this agent.</span>
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Session limit</span>
            <input
              className="ui-input"
              type="number"
              min={1}
              max={50}
              step={1}
              value={draft.workerLimit}
              disabled={disabled}
              onChange={(event) => update('workerLimit', event.target.value)}
            />
            <span className="ui-field-hint">How many sessions can run at once.</span>
          </label>
        </div>
        <label className="ui-field">
          <span className="ui-field-label">Autonomy</span>
          <select
            className="ui-select"
            value={draft.autonomy}
            disabled={disabled}
            onChange={(event) => update('autonomy', event.target.value as CloudProjectAutonomy)}
          >
            {AUTONOMY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="ui-field-hint">{AUTONOMY_OPTIONS.find((option) => option.value === draft.autonomy)?.description}</span>
        </label>
        <label className="ui-field">
          <span className="ui-field-label">Instructions</span>
          <textarea
            className="ui-textarea"
            rows={4}
            value={draft.instruction}
            maxLength={CLOUD_PROJECT_INSTRUCTION_MAX}
            placeholder="No preferences saved yet. Add some here, or tell this project how you like to work and it will remember."
            disabled={disabled}
            onChange={(event) => update('instruction', event.target.value)}
          />
          <span className="ui-field-hint">Saved as this project's memory. {draft.instruction.length.toLocaleString()} / {CLOUD_PROJECT_INSTRUCTION_MAX.toLocaleString()} characters.</span>
        </label>
      </div>

      <div className="cloud-projects-subsection">
        <h3 className="cloud-projects-subsection-title">Appearance</h3>
        <div className="cloud-projects-dialog-row">
          <label className="ui-field">
            <span className="ui-field-label">Icon</span>
            <select className="ui-select" value={draft.icon} disabled={disabled} onChange={(event) => update('icon', event.target.value)}>
              {CLOUD_PROJECT_ICONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Color</span>
            <select className="ui-select" value={draft.color} disabled={disabled} onChange={(event) => update('color', event.target.value)}>
              {CLOUD_PROJECT_COLORS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="cloud-projects-subsection">
        <h3 className="cloud-projects-subsection-title">Outputs</h3>
        <div className="cloud-projects-toggle-list">
          <label className="cloud-projects-toggle">
            <input
              type="checkbox"
              checked={draft.pullRequests}
              disabled={disabled}
              onChange={(event) => update('pullRequests', event.target.checked)}
            />
            <span>
              <span className="cloud-projects-toggle-title">Open pull requests</span>
              <span className="ui-field-hint">The agent opens pull requests for changes it ships.</span>
            </span>
          </label>
          <label className="cloud-projects-toggle">
            <input type="checkbox" checked={draft.issues} disabled={disabled} onChange={(event) => update('issues', event.target.checked)} />
            <span>
              <span className="cloud-projects-toggle-title">Track issues</span>
              <span className="ui-field-hint">Link work to issues and update their labels.</span>
            </span>
          </label>
          <label className="cloud-projects-toggle">
            <input type="checkbox" checked={draft.reports} disabled={disabled} onChange={(event) => update('reports', event.target.checked)} />
            <span>
              <span className="cloud-projects-toggle-title">Write reports</span>
              <span className="ui-field-hint">Post a summary when a scheduled run finishes.</span>
            </span>
          </label>
        </div>
      </div>

      <div className="cloud-projects-subsection">
        <h3 className="cloud-projects-subsection-title">State previews</h3>
        <span className="ui-field-hint">Preview how this project's views look in loading, empty, error and recovery states.</span>
        <div className="cloud-projects-previews-grid">
          <label className="ui-field">
            <span className="ui-field-label">Goal section</span>
            <select
              className="ui-select"
              value={draft.previewGoal}
              disabled={disabled}
              onChange={(event) => update('previewGoal', event.target.value as CloudProjectGoalPreviewState)}
            >
              {GOAL_PREVIEW_STATES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Project overview</span>
            <select
              className="ui-select"
              value={draft.previewOverview}
              disabled={disabled}
              onChange={(event) => update('previewOverview', event.target.value as CloudProjectOverviewPreviewState)}
            >
              {OVERVIEW_PREVIEW_STATES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Automations</span>
            <select
              className="ui-select"
              value={draft.previewAutomations}
              disabled={disabled}
              onChange={(event) => update('previewAutomations', event.target.value as CloudProjectTabPreviewState)}
            >
              {TAB_PREVIEW_STATES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Sessions</span>
            <select
              className="ui-select"
              value={draft.previewSessions}
              disabled={disabled}
              onChange={(event) => update('previewSessions', event.target.value as CloudProjectTabPreviewState)}
            >
              {TAB_PREVIEW_STATES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field cloud-projects-previews-wide">
            <span className="ui-field-label">Recovery notice</span>
            <select
              className="ui-select"
              value={draft.recoveryNotice}
              disabled={disabled}
              onChange={(event) => update('recoveryNotice', event.target.value as CloudProjectRecoveryNotice)}
            >
              {RECOVERY_NOTICES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {formError ? (
        <div className="ui-banner ui-banner--danger" role="alert">
          {formError}
        </div>
      ) : null}

      <div className="cloud-projects-actions-row">
        <button type="submit" className="ui-btn ui-btn--primary" disabled={disabled}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
        <button type="button" className="ui-btn" disabled={disabled} onClick={() => setDraft(draftFromProject(project))}>
          Reset
        </button>
      </div>

      <div className="cloud-projects-danger-zone">
        <div>
          <span className="cloud-projects-danger-title">Delete project</span>
          <span className="ui-field-hint">Removes this cloud project and its goals. This can't be undone.</span>
        </div>
        {confirmDelete ? (
          <div className="cloud-projects-actions-row">
            <button type="button" className="ui-btn ui-btn--danger ui-btn--sm" disabled={disabled} onClick={() => void handleDelete()}>
              {deleting ? 'Deleting…' : 'Delete this project'}
            </button>
            <button type="button" className="ui-btn ui-btn--sm" disabled={disabled} onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" className="ui-btn ui-btn--danger ui-btn--sm" disabled={disabled} onClick={() => setConfirmDelete(true)}>
            Delete project
          </button>
        )}
      </div>
    </form>
  );
}
