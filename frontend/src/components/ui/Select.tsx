import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';

export type SelectSize = 'small' | 'medium' | 'large';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
  leadingVisual?: ReactNode;
}

export interface SelectProps<T extends string = string> {
  value?: T | null;
  onChange?: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  size?: SelectSize;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

const SELECT_TRIGGER_BASE =
  'rounded-medium flex min-w-36 items-center justify-between gap-2 border edge-full select-none transition-colors bg-default border-control-rest hover:bg-control-hover hover:border-control-rest active:bg-control-active data-popup-open:bg-control-selected-rest aria-expanded:bg-control-selected-rest data-disabled:bg-control-disabled data-disabled:border-control-disabled data-disabled:text-control-disabled data-disabled:cursor-not-allowed focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1';

const SELECT_SIZES: Record<SelectSize, string> = {
  small: 'h-7 pl-2 pr-1.5 text-body-small',
  medium: 'h-8 pl-3 pr-2.5 text-body-medium',
  large: 'h-10 pl-4 pr-3.5 text-body-medium',
};

const SELECT_POPUP =
  'group absolute top-full left-0 z-context-menu mt-1 min-w-(--anchor-width) max-h-[min(20rem,var(--available-height))] overflow-y-auto overscroll-contain rounded-large surface-floating bg-clip-padding px-1 py-2 shadow-[var(--shadow-floating-border-medium)]';

const SELECT_ITEM =
  'relative grid grid-cols-[0.875rem_1fr] items-center gap-x-2 rounded-medium min-h-7 px-2 py-1 text-body-ui leading-body-ui cursor-default outline-none select-none data-[selected=true]:bg-control-transparent-selected hover:bg-control-transparent-hover data-disabled:text-control-disabled data-disabled:font-normal';

export function Select<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  size = 'medium',
  disabled = false,
  className,
  ...aria
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative inline-block', className)}>
      <button
        type="button"
        role="combobox"
        aria-label={aria['aria-label']}
        aria-expanded={open}
        aria-haspopup="listbox"
        data-size={size}
        data-popup-open={open ? '' : undefined}
        data-disabled={disabled ? '' : undefined}
        disabled={disabled}
        className={cn(SELECT_TRIGGER_BASE, SELECT_SIZES[size])}
        onClick={() => !disabled && setOpen(!open)}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {selected ? selected.label : <span className="text-control-placeholder">{placeholder}</span>}
        </span>
        <span
          className={cn(
            'flex items-center text-muted transition-[rotate] duration-150 ease-out data-popup-open:rotate-180',
          )}
          data-popup-open={open ? '' : undefined}
          aria-hidden="true"
        >
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      {open ? (
        <div role="listbox" className={SELECT_POPUP}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              data-selected={option.value === value ? 'true' : undefined}
              data-disabled={option.disabled ? '' : undefined}
              disabled={option.disabled}
              className={SELECT_ITEM}
              onClick={() => {
                onChange?.(option.value);
                setOpen(false);
              }}
            >
              <span className="col-start-1 flex size-3.5 items-center justify-center self-start mt-[3px] text-muted">
                {option.value === value ? (
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M3.5 8.5l3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : option.leadingVisual ? (
                  option.leadingVisual
                ) : null}
              </span>
              <span className="col-start-2 min-w-0">
                <span className="block truncate">{option.label}</span>
                {option.description ? (
                  <span className="block text-body-ui leading-body-ui font-normal text-muted">{option.description}</span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
