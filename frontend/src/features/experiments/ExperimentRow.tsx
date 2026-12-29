import { EXPERIMENT_GROUP_LABELS, type ExperimentView } from '@shared/domain/flags';
import { ExperimentBadge } from './ExperimentBadge';

export type ExperimentOverrideChoice = 'default' | 'on' | 'off';

const OVERRIDE_OPTIONS: Array<{ value: ExperimentOverrideChoice; label: string }> = [
  { value: 'default', label: 'Default' },
  { value: 'on', label: 'Force on' },
  { value: 'off', label: 'Force off' },
];

function overrideChoice(experiment: ExperimentView): ExperimentOverrideChoice {
  if (experiment.override === null) return 'default';
  return experiment.override ? 'on' : 'off';
}

function choiceToOverride(choice: ExperimentOverrideChoice): boolean | null {
  if (choice === 'on') return true;
  if (choice === 'off') return false;
  return null;
}

export interface ExperimentRowProps {
  experiment: ExperimentView;
  pending: boolean;
  error: string | null;
  onOverride: (id: string, value: boolean | null) => void;
}

export function ExperimentRow({ experiment, pending, error, onOverride }: ExperimentRowProps) {
  const choice = overrideChoice(experiment);
  const disabled = pending || !experiment.userConfigurable;
  const blockedByParent = experiment.parentId !== null && !experiment.enabled && experiment.override !== false;

  return (
    <li className="exp-row">
      <div className="exp-row-main">
        <div className="exp-row-title">
          <span className="exp-row-name">{experiment.name}</span>
          <ExperimentBadge audience={experiment.audience} />
          {experiment.privatePreview ? <span className="ui-badge exp-badge--muted">Private preview</span> : null}
          {experiment.requiresRestart ? <span className="ui-badge exp-badge--muted">Requires restart</span> : null}
          {!experiment.userConfigurable ? <span className="ui-badge exp-badge--muted">Read only</span> : null}
        </div>
        <div className="exp-row-meta">
          <code className="mono">{experiment.id}</code>
          <span aria-hidden="true">·</span>
          <span>{EXPERIMENT_GROUP_LABELS[experiment.group]}</span>
          <span aria-hidden="true">·</span>
          <span>Default {experiment.defaultEnabled ? 'on' : 'off'}</span>
        </div>
        <p className="exp-row-desc">{experiment.description}</p>
        {blockedByParent ? (
          <p className="exp-row-note">Disabled until its parent experiment is enabled.</p>
        ) : null}
        {error ? <p className="exp-row-error" role="alert">{error}</p> : null}
      </div>
      <div className="exp-row-control">
        <span className={`exp-state ${experiment.enabled ? 'is-on' : ''}`}>
          {experiment.enabled ? 'Enabled' : 'Disabled'}
        </span>
        <label className="exp-select-field">
          <span className="ui-visually-hidden">Experiment override for {experiment.name}</span>
          <select
            className="ui-select ui-select--sm exp-override-select"
            value={choice}
            disabled={disabled}
            onChange={(event) => onOverride(experiment.id, choiceToOverride(event.target.value as ExperimentOverrideChoice))}
          >
            {OVERRIDE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </li>
  );
}
