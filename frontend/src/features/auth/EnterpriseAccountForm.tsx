import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { requestAccountLogin } from '@/stores/accountStore';
import { Button } from './Button';
import { SpinnerIcon } from './icons';
import {
  InvalidProtocolError,
  InvalidUrlError,
  enterpriseHost,
  normalizeEnterpriseUrl,
  validateEnterpriseCloudUrl,
  type HostKind,
} from './enterpriseUrl';

export interface EnterpriseAccountFormProps {
  kind: HostKind;
  onBack?: () => void;
  onAuthorizing?: (host: string) => void;
}

export function EnterpriseAccountForm({ kind, onBack, onAuthorizing }: EnterpriseAccountFormProps) {
  const errorId = useId();
  const announcerRef = useRef<HTMLDivElement>(null);
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [blurredEmpty, setBlurredEmpty] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const isServer = kind === 'server';
  const title = isServer ? 'Add GitHub Enterprise Server account' : 'Add Enterprise Cloud account';
  const description = isServer
    ? 'Enter the exact HTTPS address of your GitHub Enterprise Server instance.'
    : 'Enter the address of your GitHub Enterprise Cloud instance.';
  const fieldLabel = isServer ? 'Enterprise Server address' : 'Enterprise Cloud server address';
  const placeholder = isServer ? 'https://github.example.com' : 'https://example.ghe.com';

  const validate = (value: string): string | null => {
    try {
      if (isServer) {
        normalizeEnterpriseUrl(value, 'server');
      } else {
        validateEnterpriseCloudUrl(value);
      }
      return null;
    } catch (caught) {
      if (caught instanceof InvalidUrlError || caught instanceof InvalidProtocolError) return caught.message;
      return caught instanceof Error ? caught.message : String(caught);
    }
  };

  const onChange = (value: string) => {
    setAddress(value);
    if (error) setError(validate(value));
    if (blurredEmpty && value.trim().length > 0) setBlurredEmpty(false);
  };

  const onBlur = () => {
    if (address.trim().length === 0) {
      setBlurredEmpty(true);
      return;
    }
    setError(validate(address));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const validationError = validate(address);
    if (validationError) {
      setError(validationError);
      return;
    }
    const normalized = isServer ? normalizeEnterpriseUrl(address, 'server') : validateEnterpriseCloudUrl(address);
    const host = enterpriseHost(normalized);
    setConnecting(true);
    try {
      await requestAccountLogin(isServer ? 'github_enterprise_server' : 'github', host);
      onAuthorizing?.(host);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setError(message);
      if (announcerRef.current) announcerRef.current.textContent = `Authorization error: ${message}`;
    } finally {
      setConnecting(false);
    }
  };

  const invalid = Boolean(error) || blurredEmpty;

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h2 className="text-body-ui leading-body-ui font-semibold text-default">{title}</h2>
        <p className="mt-0.5 text-body-ui text-muted">{description}</p>
      </div>
      <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-3">
        <div className="space-y-2">
          <label htmlFor="enterprise-server-address" className="block text-body-small font-medium text-default">
            {fieldLabel}
          </label>
          <input
            id="enterprise-server-address"
            type="url"
            value={address}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onBlur}
            placeholder={placeholder}
            disabled={connecting}
            autoFocus
            aria-required="true"
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            className="w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          />
          {error && (
            <p id={errorId} className="text-body-small text-danger">
              Error: {error}
            </p>
          )}
          {blurredEmpty && !error && (
            <output id="onboarding-enterprise-url-blur-error" className="text-body-small text-danger" aria-live="polite" aria-atomic="true">
              Error: Please enter a server address
            </output>
          )}
          <div ref={announcerRef} aria-live="assertive" className="sr-only" data-testid="enterprise-url-announcer" />
        </div>
        <div className="flex items-center gap-2">
          {onBack && (
            <Button variant="default" size="small" onClick={onBack}>
              Cancel
            </Button>
          )}
          <Button type="submit" variant="primary" size="small" aria-disabled={connecting || undefined}>
            {connecting ? (
              <span className="flex items-center gap-2">
                <SpinnerIcon size={16} className="shrink-0" />
                <span className="ml-2">Connecting…</span>
              </span>
            ) : (
              'Continue'
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
