import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, useId } from 'react';
import { cx } from '@/lib/utils';

export type ControlSize = 'sm' | 'md' | 'lg';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: ControlSize;
  invalid?: boolean;
  leadingIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { size = 'md', invalid = false, leadingIcon, className, ...rest },
  ref,
) {
  const field = (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cx(
        'ui-input',
        size === 'sm' && 'ui-input--sm',
        size === 'lg' && 'ui-input--lg',
        invalid && 'is-invalid',
        className,
      )}
      {...rest}
    />
  );

  if (!leadingIcon) return field;

  return (
    <span className="ui-input-wrap ui-input-wrap--icon">
      <span className="ui-input-icon" aria-hidden="true">{leadingIcon}</span>
      {field}
    </span>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  mono?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid = false, mono = false, className, rows = 4, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cx('ui-textarea', mono && 'ui-textarea--mono', invalid && 'is-invalid', className)}
      {...rest}
    />
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: ControlSize;
  invalid?: boolean;
  options?: SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { size = 'md', invalid = false, options, placeholder, className, children, ...rest },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cx(
        'ui-select',
        size === 'sm' && 'ui-select--sm',
        size === 'lg' && 'ui-select--lg',
        invalid && 'is-invalid',
        className,
      )}
      {...rest}
    >
      {placeholder !== undefined && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {options?.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
      {children}
    </select>
  );
});

export interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  optional?: boolean;
  optionalLabel?: string;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, required = false, optional = false, optionalLabel = 'Optional', className, children }: FieldProps) {
  return (
    <div className={cx('ui-field', className)}>
      {label !== undefined && (
        <label className="ui-field-label" htmlFor={htmlFor}>
          {label}
          {required && <span className="ui-field-required" aria-hidden="true">*</span>}
          {optional && !required && <span className="ui-field-optional">({optionalLabel})</span>}
        </label>
      )}
      <div className="ui-field-control">{children}</div>
      {error ? (
        <div className="ui-field-error" role="alert">{error}</div>
      ) : (
        hint !== undefined && <div className="ui-field-hint">{hint}</div>
      )}
    </div>
  );
}

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  size?: 'sm' | 'md';
  id?: string;
  className?: string;
  'aria-label'?: string;
}

export function Switch({ checked, onChange, label, disabled = false, size = 'md', id, className, 'aria-label': ariaLabel }: SwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;
  const control = (
    <button
      id={switchId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label === undefined ? ariaLabel : undefined}
      disabled={disabled}
      className={cx('ui-switch', size === 'sm' && 'ui-switch--sm', checked && 'is-on', label === undefined && className)}
      onClick={() => onChange(!checked)}
    >
      <span className="ui-visually-hidden">{checked ? 'On' : 'Off'}</span>
    </button>
  );

  if (label === undefined) return control;

  return (
    <span className={cx('ui-switch-field', disabled && 'is-disabled', className)}>
      {control}
      <label className="ui-switch-label" htmlFor={switchId}>{label}</label>
    </span>
  );
}
