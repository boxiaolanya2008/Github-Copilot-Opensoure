import {
  accountDisplayName,
  accountHandle,
  type Account,
  type OnboardingRepository,
} from '@shared/domain/accounts';
import { AccountAvatar } from '@/features/auth/AccountAvatar';
import { HolographicMona } from './HolographicMona';
import './onboarding.css';

export interface OnboardingCompleteStepProps {
  account: Account | null;
  selectedRepositories: OnboardingRepository[];
  finishing: boolean;
  error: string | null;
  onFinish: () => void;
  onBack: () => void;
}

export function OnboardingCompleteStep({
  account,
  selectedRepositories,
  finishing,
  error,
  onFinish,
  onBack,
}: OnboardingCompleteStepProps) {
  return (
    <div className="onboarding-panel onboarding-complete">
      <div className="onboarding-complete-mark">
        <HolographicMona size="lg" />
      </div>
      <header className="onboarding-panel-header">
        <p className="onboarding-eyebrow">Ready</p>
        <h2 className="onboarding-panel-title">You’re ready to go</h2>
        <p className="onboarding-panel-description">
          Copilot is set up with your account{selectedRepositories.length > 0 ? ' and selected repositories' : ''}.
        </p>
      </header>

      {account && (
        <div className="auth-account-card">
          <AccountAvatar account={account} size="lg" />
          <div className="auth-account-card-body">
            <div className="auth-account-card-name">{accountDisplayName(account)}</div>
            <div className="auth-account-card-handle">{accountHandle(account)}</div>
          </div>
          {account.isDefault && <span className="auth-badge auth-badge--default">Default</span>}
        </div>
      )}

      {selectedRepositories.length > 0 && (
        <div className="onboarding-complete-repos">
          <h3 className="auth-group-title">Repositories</h3>
          <ul className="onboarding-summary-list">
            {selectedRepositories.map((repository) => (
              <li key={repository.id}>{repository.fullName}</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div className="auth-banner auth-banner--danger" role="alert">
          {error}
        </div>
      )}

      <div className="onboarding-form-actions">
        <button type="button" className="ui-btn" disabled={finishing} onClick={onBack}>
          Back
        </button>
        <button type="button" className="ui-btn ui-btn--primary" disabled={finishing} onClick={onFinish}>
          {finishing ? 'Finishing setup…' : 'Start using Copilot'}
        </button>
      </div>
    </div>
  );
}
