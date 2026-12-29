import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

export interface SettingsSwitchProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  describedBy?: string;
  size?: 'compact' | 'small' | 'medium';
  id?: string;
}

const SWITCH_TRACK =
  '_track_corq5_1 border-overlay rounded-full data-checked:active:bg-muted relative flex p-0.5 from-[var(--true-color-blue)] to-(--switch-track-off) bg-linear-to-r from-35% to-65% bg-size-[10rem_100%] bg-position-[100%_0%] bg-no-repeat outline-borderColor-rest outline-1 -outline-offset-1 transition-[background-position] duration-125 ease-[cubic-bezier(0.26,0.75,0.38,0.45)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default active:outline-controlTrack-bg-active data-checked:outline-[var(--true-color-blue)] data-checked:bg-position-[0%_0%] appearance-none cursor-default data-disabled:cursor-not-allowed data-disabled:opacity-60';

const SWITCH_SIZE: Record<NonNullable<SettingsSwitchProps['size']>, string> = {
  compact: 'h-4 w-[30px]',
  small: 'h-5 w-10',
  medium: 'h-6 w-12',
};

const THUMB_BASE =
  '_thumb_corq5_2 border-overlay rounded-full h-full bg-light border-control-rest border-1 transition-transform duration-150 data-checked:border-[var(--background-color-light)]';

const THUMB_SIZE: Record<NonNullable<SettingsSwitchProps['size']>, string> = {
  compact: 'w-4 data-checked:translate-x-[10px]',
  small: 'w-6 data-checked:translate-x-[12px]',
  medium: 'w-8 data-checked:translate-x-[12px]',
};

export function SettingsSwitch({
  label,
  checked,
  onCheckedChange,
  disabled = false,
  describedBy,
  size = 'small',
  id,
}: SettingsSwitchProps) {
  return (
    <span className="inline-flex cursor-default items-center gap-2 align-middle select-none">
      <span
        aria-hidden="true"
        data-switch-state-label=""
        className="_stateLabel_corq5_24 w-6 shrink-0 text-right text-body-small font-medium text-default"
      >
        {checked ? 'On' : 'Off'}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={describedBy}
        data-checked={checked ? '' : undefined}
        data-disabled={disabled ? '' : undefined}
        data-size={size}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={`${SWITCH_TRACK} ${SWITCH_SIZE[size]}`}
      >
        <span className="sr-only" role="presentation">
          {label}
        </span>
        <span
          aria-hidden="true"
          data-switch-on-indicator=""
          className="_onIndicator_corq5_22 pointer-events-none absolute top-1/2 z-1 w-0.5 -translate-y-1/2 rounded-full bg-light left-1.5 h-2"
        />
        <span
          aria-hidden="true"
          data-switch-off-indicator=""
          className="_offIndicator_corq5_23 pointer-events-none absolute top-1/2 z-1 w-0.5 -translate-y-1/2 rounded-full bg-light right-1.5 h-2"
        />
        <span data-thumb="" data-checked={checked ? '' : undefined} data-size={size} className={`${THUMB_BASE} ${THUMB_SIZE[size]}`} />
      </button>
    </span>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SettingsSegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange: (value: T) => void;
  describedBy?: string;
  disabled?: boolean;
}

export function SettingsSegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  describedBy,
  disabled = false,
}: SettingsSegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-medium border border-muted bg-muted p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-checked={active ? '' : undefined}
            data-selected={active ? '' : undefined}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`rounded-small px-2.5 py-1 text-body-small font-medium ${active ? 'bg-default text-default' : 'text-muted hover:text-default'} ${FOCUS_RING} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export interface SettingsSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  describedBy?: string;
}

export function SettingsSelect({ label, value, options, onChange, describedBy, className, ...rest }: SettingsSelectProps) {
  return (
    <select
      aria-label={label}
      aria-describedby={describedBy}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`rounded-medium border border-control-rest bg-default px-2.5 py-1 text-body-ui text-default ${FOCUS_RING} ${className ?? ''}`}
      {...rest}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export interface SettingsButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'default' | 'primary' | 'invisible';
  size?: 'small' | 'medium';
}

export function SettingsButton({
  children,
  variant = 'default',
  size = 'small',
  className,
  ...rest
}: SettingsButtonProps) {
  const base = `inline-flex shrink-0 items-center justify-center gap-1.5 rounded-medium font-medium text-body-ui ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-60`;
  const sizeClass = size === 'small' ? 'px-2.5 py-1 text-body-small' : 'px-3 py-1.5';
  const variantClass =
    variant === 'primary'
      ? 'border border-transparent bg-accent-emphasis text-on-emphasis'
      : variant === 'invisible'
        ? 'text-muted hover:bg-control-transparent-hover hover:text-default'
        : 'border border-control-rest bg-control-transparent text-default hover:bg-control-transparent-hover';
  return (
    <button type="button" className={`${base} ${sizeClass} ${variantClass} ${className ?? ''}`} {...rest}>
      {children}
    </button>
  );
}

export interface SettingsTextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  describedBy?: string;
  hint?: string | null;
  invalid?: boolean;
}

export function SettingsTextInput({
  label,
  value,
  onValueChange,
  describedBy,
  hint,
  invalid,
  className,
  id,
  ...rest
}: SettingsTextInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const described = [describedBy, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-body-small font-medium text-default">
        {label}
      </label>
      <input
        id={inputId}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-describedby={described}
        aria-invalid={invalid ? true : undefined}
        className={`w-full rounded-medium border border-control-rest bg-default px-2.5 py-1.5 text-body-ui text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1 ${className ?? ''}`}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="text-body-small text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export interface SettingsTextAreaProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  describedBy?: string;
  rows?: number;
  placeholder?: string;
}

export function SettingsTextArea({ label, value, onValueChange, describedBy, rows = 3, placeholder }: SettingsTextAreaProps) {
  const generatedId = useId();
  return (
    <div className="flex w-full flex-col gap-1">
      <label htmlFor={generatedId} className="text-body-small font-medium text-default">
        {label}
      </label>
      <textarea
        id={generatedId}
        rows={rows}
        value={value}
        placeholder={placeholder}
        aria-describedby={describedBy}
        onChange={(event) => onValueChange(event.target.value)}
        className="mt-2 w-full resize-none overflow-x-hidden overflow-y-auto rounded-medium border-control-rest border bg-default px-3 py-2 text-body-small text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
      />
    </div>
  );
}

export interface SettingsSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
}

export function SettingsSlider({ label, value, min, max, step = 0.05, onChange, formatValue }: SettingsSliderProps) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-40 accent-[var(--true-color-blue)]"
      />
      <span className="min-w-8 text-right text-body-small tabular-nums text-muted">
        {formatValue ? formatValue(value) : `${Math.round(value * 100)}%`}
      </span>
    </div>
  );
}

export interface InlineBannerProps {
  tone?: 'error' | 'warning' | 'info';
  children: ReactNode;
  className?: string;
}

export function InlineBanner({ tone = 'info', children, className }: InlineBannerProps) {
  const toneClass =
    tone === 'error'
      ? 'border-overlay-danger-emphasis bg-danger-muted text-default'
      : tone === 'warning'
        ? 'border-overlay-attention-emphasis bg-attention-muted text-default'
        : 'border-muted bg-muted text-default';
  return (
    <div
      role={tone === 'error' ? 'alert' : tone === 'warning' ? 'status' : undefined}
      className={`flex gap-2 rounded-medium border px-3 py-2 text-body-ui ${toneClass} ${className ?? ''}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
