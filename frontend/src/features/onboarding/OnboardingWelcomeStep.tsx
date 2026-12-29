import type { Account } from '@shared/domain/accounts';
import { cx } from '@/lib/utils';
import './onboarding.css';

export type WelcomeSignInTarget = 'github' | 'enterprise-cloud' | 'enterprise-server';

export interface OnboardingWelcomeStepProps {
  activeAccount: Account | null;
  busy: boolean;
  error: string | null;
  onContinueAs: (account: Account) => void;
  onSignIn: (target: WelcomeSignInTarget) => void;
}

export function OnboardingWelcomeStep({ activeAccount, busy, error, onContinueAs, onSignIn }: OnboardingWelcomeStepProps) {
  return (
    <div className="onboarding-panel">
      <header className="onboarding-panel-header">
        <p className="onboarding-eyebrow">Welcome</p>
        <h2 className="onboarding-panel-title">Get started with GitHub Copilot</h2>
        <p className="onboarding-panel-description">
          Connect your GitHub account to start sessions, browse repositories, and keep your work moving.
        </p>
      </header>

      {error && (
        <div className="auth-banner auth-banner--danger" role="alert">
          {error}
        </div>
      )}

      {activeAccount && (
        <button
          type="button"
          className="ui-btn ui-btn--primary onboarding-cta"
          disabled={busy}
          onClick={() => onContinueAs(activeAccount)}
        >
          Continue as @{activeAccount.login}
        </button>
      )}

      <div className="onboarding-signin-options">
        <button
          type="button"
          className={cx('ui-btn', !activeAccount && 'ui-btn--primary', 'onboarding-cta')}
          disabled={busy}
          onClick={() => onSignIn('github')}
        >
          Sign in to GitHub
        </button>
        <button
          type="button"
          className="ui-btn onboarding-cta"
          disabled={busy}
          onClick={() => onSignIn('enterprise-cloud')}
        >
          Sign in to GitHub Enterprise Cloud (*.ghe.com)
        </button>
        <button
          type="button"
          className="ui-btn onboarding-cta"
          disabled={busy}
          onClick={() => onSignIn('enterprise-server')}
        >
          Sign in to GitHub Enterprise Server
        </button>
      </div>

      <p className="onboarding-note">Sign-in opens your default browser. Authorize the app there, then return here to continue.</p>
      <p className="onboarding-note">You can connect more accounts later from the account switcher.</p>
    </div>
  );
}
