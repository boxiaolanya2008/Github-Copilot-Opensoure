import { REPOSITORY_COLOR_LABELS, REPOSITORY_COLORS, type RepositoryColor } from '@shared/domain/repositories';
import { CheckIcon } from '../icons';
import { groupMenuBackgroundColor } from '../repositoryGroupColors';

export interface RepositoryColorPickerProps {
  value: RepositoryColor;
  onChange: (color: RepositoryColor) => void;
  ariaLabel?: string;
}

const OPTION_CLASS =
  'flex size-7 items-center justify-center rounded-full border border-transparent hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default aria-pressed:border-accent-emphasis';

export function RepositoryColorPicker({ value, onChange, ariaLabel = 'Repository color' }: RepositoryColorPickerProps) {
  return (
    <fieldset className="m-0 flex min-w-0 items-center gap-1 border-0 p-0" aria-label={ariaLabel}>
      {REPOSITORY_COLORS.map((color) => {
        const label = REPOSITORY_COLOR_LABELS[color];
        const pressed = value === color;
        return (
          <button
            key={color}
            type="button"
            aria-label={`Use ${label} ${ariaLabel.toLowerCase()}`}
            title={label}
            aria-pressed={pressed}
            className={OPTION_CLASS}
            onClick={() => onChange(color)}
          >
            <span
              className={`inline-flex size-3.5 items-center justify-center rounded-full transition-transform duration-100 ease-in-out ${groupMenuBackgroundColor(color)}`}
            >
              <span className={pressed ? 'flex items-center justify-center drop-shadow-sm' : 'hidden'}>
                <CheckIcon size={12} className="text-on-emphasis" />
              </span>
            </span>
          </button>
        );
      })}
    </fieldset>
  );
}
