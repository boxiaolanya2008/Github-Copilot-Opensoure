import { useEffect, useRef, useState } from 'react';
import { ChevronDownIcon } from './SecurityIcons';

export interface FilterSelectOption<T extends string = string> {
  value: T;
  label: string;
}

export interface FilterSelectProps<T extends string = string> {
  label: string;
  value: T;
  options: ReadonlyArray<FilterSelectOption<T>>;
  onChange: (value: T) => void;
}

function CheckMark() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.2 8.4l3.1 3.1 6.5-7" />
    </svg>
  );
}

export function FilterSelect<T extends string>({ label, value, options, onChange }: FilterSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${selected?.label ?? ''}`}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-7 items-center gap-1.5 rounded-medium border border-default bg-default px-2 text-body-small text-default transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      >
        <span className="text-muted">{label}</span>
        <span className="max-w-[10rem] truncate">{selected?.label}</span>
        <ChevronDownIcon size={12} className="shrink-0 text-muted" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={label}
          className="shadow-floating-small absolute top-full left-0 z-50 mt-1 min-w-44 rounded-medium border border-default bg-default p-1"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={option.value === value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-small text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
            >
              <span className="flex size-4 shrink-0 items-center justify-center text-muted">{option.value === value ? <CheckMark /> : null}</span>
              <span className="truncate">{option.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
