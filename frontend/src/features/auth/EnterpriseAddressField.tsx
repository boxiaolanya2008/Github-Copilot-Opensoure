import type { RefObject } from 'react';
import { cx } from '@/lib/utils';

export type EnterpriseTargetKind = 'enterprise-cloud' | 'enterprise-server';

export interface EnterpriseAddressFieldProps {
  kind: EnterpriseTargetKind;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  onSubmit?: () => void;
  error?: string | null;
  disabled?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  idPrefix?: string;
  autoFocus?: boolean;
  size?: 'default' | 'large';
}

export function enterpriseAddressLabel(kind: EnterpriseTargetKind): string {
  return kind === 'enterprise-server' ? 'Enterprise Server address' : 'Enterprise Cloud server address';
}

export function enterpriseAddressExample(kind: EnterpriseTargetKind): string {
  return kind === 'enterprise-server' ? 'https://github.example.com' : 'https://example.ghe.com';
}

export function EnterpriseAddressField({
  kind,
  value,
  onChange,
  onBlur,
  onSubmit,
  error,
  disabled = false,
  inputRef,
  idPrefix = 'enterprise',
  autoFocus = false,
  size = 'default',
}: EnterpriseAddressFieldProps) {
  const inputId = `${idPrefix}-address`;
  const errorId = `${idPrefix}-url-error`;
  const hasError = Boolean(error);
  return (
    <div className="auth-field">
      <label className="auth-field-label" htmlFor={inputId}>
        {enterpriseAddressLabel(kind)}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        className={cx('auth-input', size === 'large' && 'auth-input--large')}
        type="url"
        inputMode="url"
        spellCheck={false}
        autoComplete="url"
        autoFocus={autoFocus}
        placeholder={enterpriseAddressExample(kind)}
        value={value}
        disabled={disabled}
        aria-invalid={hasError}
        aria-describedby={hasError ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && onSubmit) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />
      {hasError && (
        <p id={errorId} className="auth-field-error" role="alert">
          Error: {error}
        </p>
      )}
      {!hasError && (
        <p className="auth-field-hint">
          {kind === 'enterprise-server'
            ? 'Enter the exact HTTPS address of your GitHub Enterprise Server instance.'
            : 'Enter the address of your GitHub Enterprise Cloud instance.'}
        </p>
      )}
    </div>
  );
}
