import { useEffect, useRef, useState } from 'react';
import { cx } from '@/lib/utils';
import type { ComposerModel } from './types';

interface ModelSelectorProps {
  models: ComposerModel[];
  value: string;
  disabled?: boolean;
  onChange: (modelId: string) => void;
}

export function ModelSelector({ models, value, disabled = false, onChange }: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const activeModel = models.find((model) => model.id === value) ?? models[0];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (models.length === 0 || !activeModel) return null;

  return (
    <div className="composer-model" ref={wrapperRef}>
      <button
        type="button"
        className="composer-model-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        title={`Model: ${activeModel.name}`}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="composer-model-trigger-name">{activeModel.name}</span>
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path fill="currentColor" d="M2 4l4 4 4-4z" />
        </svg>
      </button>
      {open && (
        <ul className="composer-model-menu" role="listbox" aria-label="Model">
          {models.map((model) => {
            const selected = model.id === activeModel.id;
            return (
              <li key={model.id} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={cx('composer-model-option', selected && 'is-selected')}
                  onClick={() => {
                    onChange(model.id);
                    setOpen(false);
                  }}
                >
                  <span className="composer-model-option-check" aria-hidden="true">
                    {selected ? '✓' : ''}
                  </span>
                  <span className="composer-model-option-text">
                    <span className="composer-model-option-name">{model.name}</span>
                    {model.description && <span className="composer-model-option-desc">{model.description}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
