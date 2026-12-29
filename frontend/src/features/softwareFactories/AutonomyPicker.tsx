import { useId } from 'react';
import {
  FACTORY_AUTONOMY_DESCRIPTIONS,
  FACTORY_AUTONOMY_LABELS,
  FACTORY_AUTONOMY_LEVELS,
  type FactoryAutonomyLevel,
} from '@shared/domain/workflows';

export interface AutonomyPickerProps {
  value: FactoryAutonomyLevel | null;
  onChange: (value: FactoryAutonomyLevel | null) => void;
  allowInherit?: boolean;
  inheritedValue?: FactoryAutonomyLevel;
  inheritedLabel?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function AutonomyPicker({
  value,
  onChange,
  allowInherit = false,
  inheritedValue,
  inheritedLabel = 'inherited level',
  disabled = false,
  ariaLabel = 'Autonomy level',
}: AutonomyPickerProps) {
  const groupName = useId();
  return (
    <div className="sf-autonomy-picker" role="radiogroup" aria-label={ariaLabel}>
      {allowInherit ? (
        <label className={`sf-autonomy-option${value === null ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}>
          <input
            type="radio"
            name={groupName}
            checked={value === null}
            disabled={disabled}
            onChange={() => onChange(null)}
          />
          <span className="sf-autonomy-body">
            <span className="sf-autonomy-label">
              Use {inheritedLabel}
              {inheritedValue ? ` (${FACTORY_AUTONOMY_LABELS[inheritedValue]})` : ''}
            </span>
            <span className="sf-autonomy-description">Inherits the level set above this repository.</span>
          </span>
        </label>
      ) : null}
      {FACTORY_AUTONOMY_LEVELS.map((level) => (
        <label
          key={level}
          className={`sf-autonomy-option${value === level ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
        >
          <input
            type="radio"
            name={groupName}
            checked={value === level}
            disabled={disabled}
            onChange={() => onChange(level)}
          />
          <span className="sf-autonomy-body">
            <span className="sf-autonomy-label">{FACTORY_AUTONOMY_LABELS[level]}</span>
            <span className="sf-autonomy-description">{FACTORY_AUTONOMY_DESCRIPTIONS[level]}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
