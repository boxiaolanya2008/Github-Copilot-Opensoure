import { useEffect, useRef } from 'react';
import { hostLabel, type Account } from '@shared/domain/accounts';
import { DeviceCodeView } from '@/features/auth/DeviceCodeView';
import {
  completeSignIn,
  markSignInAuthorizing,
  markSignInExpired,
  resetSignIn,
  retrySignIn,
  type SignInFlow,
} from '@/stores/accountStore';
import './onboarding.css';

export interface OnboardingSignInStepProps {
  flow: SignInFlow | null;
  onDone: (account: Account) => void;
  onBack: () => void;
}

export function OnboardingSignInStep({ flow, onDone, onBack }: OnboardingSignInStepProps) {
  const confirmTimerRef = useRef<number | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!flow || flow.phase !== 'awaiting-authorization') return;
    const remaining = flow.expiresAt - Date.now();
    if (remaining <= 0) {
      markSignInExpired();
      return;
    }
    const timer = window.setTimeout(() => markSignInExpired(), remaining);
    return () => window.clearTimeout(timer);
  }, [flow]);

  useEffect(() => {
    if (!flow || flow.phase !== 'succeeded' || !flow.account) return;
    const account = flow.account;
    const timer = window.setTimeout(() => onDoneRef.current(account), 700);
    return () => window.clearTimeout(timer);
  }, [flow]);

  function clearConfirmTimer(): void {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  }

  function handleOpenBrowser(): void {
    markSignInAuthorizing();
    clearConfirmTimer();
    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null;
      completeSignIn();
    }, 1800);
  }

  function handleRetry(): void {
    clearConfirmTimer();
    void retrySignIn();
  }

  function handleBack(): void {
    clearConfirmTimer();
    resetSignIn();
    onBack();
  }

  if (!flow) {
    return (
      <div className="onboarding-panel">
        <header className="onboarding-panel-header">
          <p className="onboarding-eyebrow">Sign in</p>
          <h2 className="onboarding-panel-title">Starting sign-in…</h2>
        </header>
        <div className="onboarding-loader" role="status">
          <span className="auth-device-status-dot" aria-hidden="true" />
          Contacting the sign-in service
        </div>
      </div>
    );
  }

  if (flow.phase === 'failed') {
    return (
      <div className="onboarding-panel">
        <header className="onboarding-panel-header">
          <p className="onboarding-eyebrow">Sign in</p>
          <h2 className="onboarding-panel-title">Authorization failed</h2>
        </header>
        <div className="auth-banner auth-banner--danger" role="alert">
          {flow.error || 'An unexpected error occurred. Please try again.'}
        </div>
        <div className="onboarding-form-actions">
          <button type="button" className="ui-btn" onClick={handleBack}>
            Back
          </button>
          <button type="button" className="ui-btn ui-btn--primary" onClick={handleRetry}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="onboarding-panel">
      <header className="onboarding-panel-header">
        <p className="onboarding-eyebrow">Sign in · {hostLabel(flow.host)}</p>
        <h2 className="onboarding-panel-title">Authorize the app in your browser</h2>
        <p className="onboarding-panel-description">
          Sign-in opens your default browser. Authorize the app there, then return here to continue.
        </p>
      </header>

      {flow.phase === 'succeeded' ? (
        <div className="auth-banner auth-banner--success" role="status">
          Authorization complete
        </div>
      ) : (
        <DeviceCodeView
          userCode={flow.userCode}
          loading={flow.phase === 'requesting'}
          verificationUri={flow.verificationUri}
          hostLabel={hostLabel(flow.host)}
          busy={flow.phase === 'authorizing'}
          expired={flow.phase === 'expired'}
          onRetry={handleRetry}
          onOpenBrowser={handleOpenBrowser}
          onConfirm={completeSignIn}
        />
      )}

      <div className="onboarding-form-actions">
        <button type="button" className="ui-btn" onClick={handleBack}>
          Use a different account
        </button>
      </div>
    </div>
  );
}
