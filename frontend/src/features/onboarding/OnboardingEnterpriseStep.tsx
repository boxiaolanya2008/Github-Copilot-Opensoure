import { useState } from 'react';
import { checkEnterpriseCloudAddress, checkEnterpriseServerAddress } from '@shared/domain/accounts';
import {
  EnterpriseAddressField,
  type EnterpriseTargetKind,
} from '@/features/auth/EnterpriseAddressField';
import { cx } from '@/lib/utils';
import './onboarding.css';

export interface OnboardingEnterpriseStepProps {
  kind: EnterpriseTargetKind;
  busy: boolean;
  serverError: string | null;
  onKindChange: (kind: EnterpriseTargetKind) => void;
  onSubmit: (host: string) => void;
  onBack: () => void;
}

export function OnboardingEnterpriseStep({
  kind,
  busy,
  serverError,
  onKindChange,
  onSubmit,
  onBack,
}: OnboardingEnterpriseStepProps) {
  const [address, setAddress] = useState('');
  const [touched, setTouched] = useState(false);

  const trimmed = address.trim();
  const validation =
    trimmed.length === 0
      ? null
      : kind === 'enterprise-cloud'
        ? checkEnterpriseCloudAddress(address)
        : checkEnterpriseServerAddress(address);
  const validationMessage = validation && !validation.ok ? validation.message : null;
  const shownError = serverError ?? (touched ? validationMessage : null);
  const canSubmit = Boolean(validation && validation.ok) && !busy;

  function handleSubmit(): void {
    setTouched(true);
    if (serverError) return;
    if (!validation || !validation.ok) return;
    onSubmit(validation.host);
  }

  return (
    <div className="onboarding-panel">
      <header className="onboarding-panel-header">
        <p className="onboarding-eyebrow">Enterprise sign in</p>
        <h2 className="onboarding-panel-title">
          {kind === 'enterprise-server' ? 'Sign in to GitHub Enterprise Server' : 'Sign in to GitHub Enterprise Cloud'}
        </h2>
        <p className="onboarding-panel-description">
          {kind === 'enterprise-server'
            ? 'Enter the exact HTTPS address of your GitHub Enterprise Server instance.'
            : 'Enter the address of your GitHub Enterprise Cloud instance.'}
        </p>
      </header>

      <div className="onboarding-enterprise-tabs" role="tablist" aria-label="Enterprise host type">
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'enterprise-cloud'}
          className={cx('onboarding-tab', kind === 'enterprise-cloud' && 'is-active')}
          disabled={busy}
          onClick={() => onKindChange('enterprise-cloud')}
        >
          Enterprise Cloud
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'enterprise-server'}
          className={cx('onboarding-tab', kind === 'enterprise-server' && 'is-active')}
          disabled={busy}
          onClick={() => onKindChange('enterprise-server')}
        >
          Enterprise Server
        </button>
      </div>

      <form
        className="onboarding-enterprise-form"
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        <EnterpriseAddressField
          kind={kind}
          value={address}
          onChange={(next) => setAddress(next)}
          onBlur={() => setTouched(true)}
          onSubmit={handleSubmit}
          error={shownError}
          disabled={busy}
          size="large"
          autoFocus
          idPrefix="onboarding-enterprise"
        />
        <div className="onboarding-form-actions">
          <button type="button" className="ui-btn" disabled={busy} onClick={onBack}>
            Back
          </button>
          <button type="submit" className="ui-btn ui-btn--primary" disabled={!canSubmit}>
            {busy ? 'Connecting…' : 'Continue'}
          </button>
        </div>
      </form>

      <p className="onboarding-note">
        To sign in to GitHub.com, go back and use the regular sign-in flow instead of an enterprise address. Sign-in
        opens your default browser.
      </p>
    </div>
  );
}
