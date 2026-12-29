import { useEffect, useId, useState } from 'react';
import type { Account } from '@shared/domain/accounts';
import { AccountAuthFlow, authTargetForAccount, type AuthTarget } from './AccountAuthFlow';
import './auth.css';

export interface AddAccountDialogProps {
  open: boolean;
  onClose: () => void;
  accountToRefresh?: Account | null;
  onAccountReady?: (account: Account) => void;
}

interface ProviderOption {
  target: AuthTarget;
  title: string;
  description: string;
}

const PROVIDER_OPTIONS: ProviderOption[] = [
  { target: 'github', title: 'GitHub.com', description: 'Personal and enterprise accounts' },
  { target: 'enterprise-cloud', title: 'GitHub Enterprise Cloud', description: 'Accounts on your company’s ghe.com domain' },
  { target: 'enterprise-server', title: 'GitHub Enterprise Server', description: 'Accounts on a self-hosted GitHub instance' },
  {
    target: 'microsoft',
    title: 'Sign in with Microsoft',
    description: 'Work, school or personal account. Azure DevOps and Microsoft Office.',
  },
  { target: 'google', title: 'Sign in with Google', description: 'Docs, Sheets, Slides and Drive' },
];

export function AddAccountDialog({ open, onClose, accountToRefresh = null, onAccountReady }: AddAccountDialogProps) {
  const titleId = useId();
  const [selectedTarget, setSelectedTarget] = useState<AuthTarget | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedTarget(accountToRefresh ? authTargetForAccount(accountToRefresh) : null);
  }, [open, accountToRefresh]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isRefresh = accountToRefresh !== null;
  const activeTarget = isRefresh ? authTargetForAccount(accountToRefresh) : selectedTarget;
  const title = isRefresh ? 'Refresh GitHub authorization' : 'Add account';

  return (
    <div
      className="ui-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="ui-dialog auth-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ui-dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="ui-icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="ui-dialog-body auth-dialog-body">
          {isRefresh && (
            <p className="auth-flow-description">Your GitHub authorization has expired, sign in again to continue.</p>
          )}
          {activeTarget ? (
            <AccountAuthFlow
              key={`${activeTarget}-${accountToRefresh?.id ?? 'new'}`}
              target={activeTarget}
              mode={isRefresh ? 'refresh' : 'add'}
              account={accountToRefresh}
              onComplete={(account) => {
                onAccountReady?.(account);
                onClose();
              }}
              onCancel={onClose}
              onBack={isRefresh ? undefined : () => setSelectedTarget(null)}
            />
          ) : (
            <>
              <p className="auth-flow-description">
                Sign in to connect another account. The app opens your default browser to authorize the account.
              </p>
              <div className="auth-provider-list">
                {PROVIDER_OPTIONS.map((option) => (
                  <button
                    key={option.target}
                    type="button"
                    className="auth-provider-option"
                    onClick={() => setSelectedTarget(option.target)}
                  >
                    <span className="auth-provider-option-title">{option.title}</span>
                    <span className="auth-provider-option-desc">{option.description}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <footer className="ui-dialog-footer">
          <button type="button" className="ui-btn" onClick={onClose}>
            Cancel
          </button>
        </footer>
      </div>
    </div>
  );
}
