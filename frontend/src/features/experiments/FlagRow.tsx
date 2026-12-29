import { useEffect, useState } from 'react';
import {
  FEATURE_FLAG_GROUP_LABELS,
  findFeatureFlagDefinition,
  type FeatureFlagRecord,
  type FeatureFlagValue,
} from '@shared/domain/flags';

function clampRollout(raw: string): number {
  const parsed = Math.trunc(Number(raw));
  if (!Number.isFinite(parsed)) return 100;
  return Math.min(100, Math.max(0, parsed));
}

function draftFromValue(value: FeatureFlagValue): string {
  return String(value);
}

function parseValueDraft(draft: string, previous: FeatureFlagValue): FeatureFlagValue {
  if (typeof previous === 'number') {
    const parsed = Number(draft);
    return Number.isFinite(parsed) ? parsed : draft;
  }
  return draft;
}

export interface FlagRowProps {
  flag: FeatureFlagRecord;
  pending: boolean;
  error: string | null;
  onSave: (key: string, value: FeatureFlagValue, rollout: number) => void;
}

export function FlagRow({ flag, pending, error, onSave }: FlagRowProps) {
  const definition = findFeatureFlagDefinition(flag.key);
  const [valueDraft, setValueDraft] = useState(() => draftFromValue(flag.value));
  const [rolloutDraft, setRolloutDraft] = useState(() => String(flag.rollout));

  useEffect(() => {
    setValueDraft(draftFromValue(flag.value));
  }, [flag.value]);

  useEffect(() => {
    setRolloutDraft(String(flag.rollout));
  }, [flag.rollout]);

  const isBoolean = typeof flag.value === 'boolean';
  const isOn = flag.value === true;

  const save = () => {
    const nextValue = isBoolean ? flag.value : parseValueDraft(valueDraft, flag.value);
    onSave(flag.key, nextValue, clampRollout(rolloutDraft));
  };

  return (
    <li className="exp-row">
      <div className="exp-row-main">
        <div className="exp-row-title">
          <span className="exp-row-name">{definition?.name ?? flag.key}</span>
          <span className="ui-badge exp-badge--muted">{definition ? FEATURE_FLAG_GROUP_LABELS[definition.group] : 'Custom'}</span>
          <span className="ui-badge exp-badge--muted">{typeof flag.value}</span>
        </div>
        <div className="exp-row-meta">
          <code className="mono">{flag.key}</code>
        </div>
        {definition ? <p className="exp-row-desc">{definition.description}</p> : null}
        {error ? <p className="exp-row-error" role="alert">{error}</p> : null}
      </div>
      <div className="exp-row-control exp-flag-control">
        {isBoolean ? (
          <button
            type="button"
            className={`ui-switch${isOn ? ' is-on' : ''}`}
            role="switch"
            aria-checked={isOn}
            aria-label={`${definition?.name ?? flag.key}: ${isOn ? 'enabled' : 'disabled'}`}
            disabled={pending}
            onClick={() => onSave(flag.key, !isOn, clampRollout(rolloutDraft))}
          />
        ) : (
          <input
            className="ui-input ui-input--sm exp-flag-value"
            aria-label={`Value for ${flag.key}`}
            value={valueDraft}
            disabled={pending}
            onChange={(event) => setValueDraft(event.target.value)}
          />
        )}
        <label className="exp-rollout-field">
          <span className="exp-rollout-label">Rollout %</span>
          <input
            className="ui-input ui-input--sm exp-rollout-input"
            type="number"
            min={0}
            max={100}
            step={1}
            aria-label={`Rollout percentage for ${flag.key}`}
            value={rolloutDraft}
            disabled={pending}
            onChange={(event) => setRolloutDraft(event.target.value)}
          />
        </label>
        <button type="button" className="ui-btn ui-btn--sm" disabled={pending} onClick={save}>
          Apply
        </button>
      </div>
    </li>
  );
}
