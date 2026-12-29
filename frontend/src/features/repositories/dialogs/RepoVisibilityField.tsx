import { useId } from 'react';
import { GlobeIcon, LockIcon } from '../icons';

const VISIBILITY_DESCRIPTIONS = {
  public: 'Anyone can see this repository',
  private: 'Only you can see this repository',
};

export interface RepoVisibilityFieldProps {
  isPrivate: boolean;
  onChange: (isPrivate: boolean) => void;
}

export function RepoVisibilityField({ isPrivate, onChange }: RepoVisibilityFieldProps) {
  const labelId = useId();
  const description = isPrivate ? VISIBILITY_DESCRIPTIONS.private : VISIBILITY_DESCRIPTIONS.public;
  const value = isPrivate ? 'private' : 'public';
  return (
    <div className="flex items-center justify-between">
      <div className="flex flex-col">
        <span id={labelId} className="text-body-small font-medium text-default">
          Visibility
        </span>
        <span className="text-caption text-muted" aria-hidden="true">
          {description}
        </span>
      </div>
      <div role="radiogroup" aria-labelledby={labelId} className="flex items-center gap-1 rounded-medium border border-default p-0.5">
        <button
          type="button"
          role="radio"
          aria-checked={value === 'public'}
          onClick={() => onChange(false)}
          className={`flex cursor-default items-center gap-1.5 rounded-small px-2 py-1 text-body-small ${
            value === 'public' ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-control-transparent-hover'
          }`}
        >
          <GlobeIcon size={14} />
          <span>Public</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={value === 'private'}
          onClick={() => onChange(true)}
          className={`flex cursor-default items-center gap-1.5 rounded-small px-2 py-1 text-body-small ${
            value === 'private' ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-control-transparent-hover'
          }`}
        >
          <LockIcon size={14} />
          <span>Private</span>
        </button>
      </div>
    </div>
  );
}
