import { useEffect, useState, type FormEvent } from 'react';
import {
  AUTONOMY_OPTIONS,
  CLOUD_PROJECT_DEFAULT_AGENT,
  CLOUD_PROJECT_GOAL_TEXT_DEFAULT,
  cloudProjectId,
  createDefaultGoals,
  validateGoalText,
  type CloudProject,
  type CloudProjectAutonomy,
} from '@shared/domain/cloudProjects';

const REPO_PATTERN = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)?$/;
const AGENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/;

export interface CloudProjectCreateDialogProps {
  busy: boolean;
  existingIds: string[];
  onSubmit: (input: {
    repo: string;
    agent: string;
    goals: { text: string };
    settings: { name?: string; autonomy: CloudProjectAutonomy };
  }) => Promise<CloudProject | null>;
  onCreated: (project: CloudProject) => void;
  onClose: () => void;
}

export function CloudProjectCreateDialog({ busy, existingIds, onSubmit, onCreated, onClose }: CloudProjectCreateDialogProps) {
  const [repo, setRepo] = useState('');
  const [agent, setAgent] = useState(CLOUD_PROJECT_DEFAULT_AGENT);
  const [name, setName] = useState('');
  const [goalText, setGoalText] = useState(CLOUD_PROJECT_GOAL_TEXT_DEFAULT);
  const [autonomy, setAutonomy] = useState<CloudProjectAutonomy>('propose');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedRepo = repo.trim();
    const trimmedAgent = agent.trim() || CLOUD_PROJECT_DEFAULT_AGENT;
    if (!trimmedRepo || !REPO_PATTERN.test(trimmedRepo)) {
      setFormError('Enter a repository like owner/name.');
      return;
    }
    if (!AGENT_PATTERN.test(trimmedAgent)) {
      setFormError('Agent names use letters, digits, ".", "_" or "-" and start with a letter or digit.');
      return;
    }
    const id = cloudProjectId(trimmedRepo, trimmedAgent);
    if (existingIds.includes(id)) {
      setFormError(`A cloud project for ${trimmedRepo} with agent ${trimmedAgent} already exists.`);
      return;
    }
    const goalProblem = validateGoalText(goalText, createDefaultGoals().maxBytes);
    if (goalProblem) {
      setFormError(goalProblem);
      return;
    }
    setFormError(null);
    const created = await onSubmit({
      repo: trimmedRepo,
      agent: trimmedAgent,
      goals: { text: goalText },
      settings: { ...(name.trim() ? { name: name.trim() } : {}), autonomy },
    });
    if (created) onCreated(created);
  };

  return (
    <div
      className="ui-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form className="ui-dialog" role="dialog" aria-modal="true" aria-labelledby="cloud-project-create-title" onSubmit={handleSubmit}>
        <div className="ui-dialog-header">
          <span id="cloud-project-create-title">New cloud project</span>
          <button type="button" className="ui-icon-btn" aria-label="Close" onClick={onClose} disabled={busy}>
            ×
          </button>
        </div>
        <div className="ui-dialog-body cloud-projects-dialog-form">
          <label className="ui-field">
            <span className="ui-field-label">Project name</span>
            <input
              className="ui-input"
              value={name}
              maxLength={80}
              placeholder="Defaults to the repository name"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <div className="cloud-projects-dialog-row">
            <label className="ui-field">
              <span className="ui-field-label">Repository</span>
              <input
                className="ui-input"
                value={repo}
                placeholder="owner/name"
                autoFocus
                required
                onChange={(event) => setRepo(event.target.value)}
              />
              <span className="ui-field-hint">The cloud project works in this repository.</span>
            </label>
            <label className="ui-field">
              <span className="ui-field-label">Agent</span>
              <input
                className="ui-input"
                value={agent}
                placeholder={CLOUD_PROJECT_DEFAULT_AGENT}
                required
                onChange={(event) => setAgent(event.target.value)}
              />
              <span className="ui-field-hint">Sessions for this project run as this agent.</span>
            </label>
          </div>
          <label className="ui-field">
            <span className="ui-field-label">Autonomy</span>
            <select className="ui-select" value={autonomy} onChange={(event) => setAutonomy(event.target.value as CloudProjectAutonomy)}>
              {AUTONOMY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="ui-field-hint">{AUTONOMY_OPTIONS.find((option) => option.value === autonomy)?.description}</span>
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Goal</span>
            <textarea
              className="ui-textarea"
              value={goalText}
              rows={4}
              placeholder="e.g., Make checkout reliable: no failed payouts and p95 checkout under 2s."
              onChange={(event) => setGoalText(event.target.value)}
            />
            <span className="ui-field-hint">What should this project work toward? You can refine it later.</span>
          </label>
          {formError ? (
            <div className="ui-banner ui-banner--danger" role="alert">
              {formError}
            </div>
          ) : null}
        </div>
        <div className="ui-dialog-footer">
          <button type="button" className="ui-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="ui-btn ui-btn--primary" disabled={busy}>
            {busy ? 'Creating…' : 'Create project'}
          </button>
        </div>
      </form>
    </div>
  );
}
