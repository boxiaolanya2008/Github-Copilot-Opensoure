interface ToggleSwitchProps {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onToggle: (next: boolean) => void;
}

export function ToggleSwitch({ checked, label, disabled, onToggle }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onToggle(!checked)}
      className={`relative inline-flex h-5 w-8 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default ${
        checked ? 'border-accent-emphasis bg-accent-emphasis' : 'border-muted bg-neutral-muted'
      } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <span
        aria-hidden="true"
        className="inline-block size-3.5 rounded-full bg-white shadow-sm transition-transform"
        style={{ transform: checked ? 'translateX(15px)' : 'translateX(3px)' }}
      />
    </button>
  );
}
