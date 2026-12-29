import { useEffect, useState } from 'react';
import { accountDisplayName, accountHandle, classifyHost, type Account } from '@shared/domain/accounts';
import {
  loadAccounts,
  removeAccount,
  setDefaultAccount,
  switchAccount,
  useAccountStore,
} from '@/stores/accountStore';
import { cx } from '@/lib/utils';
import { AccountAvatar } from './AccountAvatar';
import { AccountManagedSettings } from './AccountManagedSettings';
import { AddAccountDialog } from './AddAccountDialog';
import './auth.css';

export interface AccountSettingsViewProps {
  className?: string;
  onAccountRemoved?: (id: string) => void;
}

interface AccountGroup {
  id: string;
  title: string;
  description: string;
  matches: (account: Account) => boolean;
}

const ACCOUNT_GROUPS: AccountGroup[] = [
  {
    id: 'dotcom',
    title: 'GitHub.com',
    description: 'Personal and enterprise accounts',
    matches: (account) => account.provider === 'github' && classifyHost(account.host) === 'dotcom',
  },
  {
    id: 'enterprise-cloud',
    title: 'GitHub Enterprise Cloud',
    description: 'Accounts on your company’s ghe.com domain',
    matches: (account) => account.provider === 'github' && classifyHost(account.host) === 'enterprise-cloud',
  },
  {
    id: 'enterprise-server',
    title: 'GitHub Enterprise Server',
    description: 'Accounts on a self-hosted GitHub instance',
    matches: (account) => account.provider === 'github' && classifyHost(account.host) === 'enterprise-server',
  },
  {
    id: 'microsoft',
    title: 'Microsoft',
    description: 'Work, school or personal account. Azure DevOps and Microsoft Office.',
    matches: (account) => account.provider === 'microsoft',
  },
  {
    id: 'google',
    title: 'Google Workspace',
    description: 'Sign in with Google, Docs, Sheets, Slides and Drive',
    matches: (account) => account.provider === 'google',
  },
];

export function AccountSettingsView({ className, onAccountRemoved }: AccountSettingsViewProps) {
  const accounts = useAccountStore((state) => state.accounts);
  const activeAccountId = useAccountStore((state) => state.activeAccountId);
  const loaded = useAccountStore((state) => state.loaded);
  const loading = useAccountStore((state) => state.loading);
  const switching = useAccountStore((state) => state.switching);
  const error = useAccountStore((state) => state.error);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [refreshAccount, setRefreshAccount] = useState<Account | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  useEffect(() => {
    void loadAccounts();
  }, []);

  const activeAccount =
    accounts.find((account) => account.id === activeAccountId) ??
    accounts.find((account) => account.isDefault) ??
    accounts[0] ??
    null;

  function openAddDialog(): void {
    setRefreshAccount(null);
    setDialogOpen(true);
  }

  function openRefreshDialog(account: Account): void {
    setRefreshAccount(account);
    setDialogOpen(true);
  }

  function closeDialog(): void {
    setDialogOpen(false);
    setRefreshAccount(null);
  }

  async function handleRemove(id: string): Promise<void> {
    const removed = await removeAccount(id);
    if (removed) {
      setConfirmRemoveId(null);
      onAccountRemoved?.(id);
    }
  }

  return (
    <div className={cx('auth-settings', className)}>
      <header className="auth-settings-header">
        <div>
          <h2 className="auth-settings-title">Accounts</h2>
          <p className="auth-settings-subtitle">
            Repositories use the default account unless changed in repository settings. For local sessions, you can
            choose different accounts for GitHub and Copilot in each repository’s settings.
          </p>
        </div>
        <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={openAddDialog}>
          Add account
        </button>
      </header>

      {error && (
        <div className="auth-banner auth-banner--danger" role="alert">
          {error}
        </div>
      )}

      {loading && !loaded && <div className="auth-empty">Loading accounts…</div>}

      {loaded && accounts.length === 0 && (
        <div className="auth-empty">No connected accounts. Use Add account above to connect an account.</div>
      )}

      {ACCOUNT_GROUPS.map((group) => {
        const groupAccounts = accounts.filter(group.matches);
        if (groupAccounts.length === 0) return null;
        return (
          <section className="auth-group" key={group.id} aria-label={group.title}>
            <div>
              <h3 className="auth-group-title">{group.title}</h3>
              <p className="auth-group-description">{group.description}</p>
            </div>
            {groupAccounts.map((account) => {
              const isActive = activeAccount?.id === account.id;
              const confirming = confirmRemoveId === account.id;
              return (
                <article className="auth-account-row" key={account.id}>
                  <div className="auth-account-row-main">
                    <AccountAvatar account={account} size="lg" />
                    <div className="auth-account-row-identity">
                      <div className="auth-account-row-name-line">
                        <span className="auth-account-row-name">{accountDisplayName(account)}</span>
                        {account.isDefault && <span className="auth-badge auth-badge--default">Default</span>}
                        {isActive && <span className="auth-badge auth-badge--active">Active</span>}
                      </div>
                      <span className="auth-account-row-handle">{accountHandle(account)}</span>
                    </div>
                  </div>

                  {confirming ? (
                    <div className="auth-confirm-remove" role="alertdialog" aria-label={`Remove account for ${accountDisplayName(account)}`}>
                      <span>Remove account for {accountDisplayName(account)}? Your sessions for this account will stop.</span>
                      {account.isDefault && accounts.length > 1 && (
                        <span className="auth-account-row-note">
                          The default account will fall back to the next connected account.
                        </span>
                      )}
                      {accounts.length === 1 && (
                        <span className="auth-account-row-note">You’ll be signed out of the app.</span>
                      )}
                      <div className="auth-confirm-remove-actions">
                        <button
                          type="button"
                          className="ui-btn ui-btn--danger ui-btn--sm"
                          onClick={() => void handleRemove(account.id)}
                        >
                          Remove account
                        </button>
                        <button type="button" className="ui-btn ui-btn--sm" onClick={() => setConfirmRemoveId(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="auth-account-row-actions">
                      {!account.isDefault && (
                        <button
                          type="button"
                          className="ui-btn ui-btn--sm"
                          disabled={switching}
                          onClick={() => void setDefaultAccount(account.id)}
                        >
                          Set as default
                        </button>
                      )}
                      {!isActive && (
                        <button
                          type="button"
                          className="ui-btn ui-btn--sm"
                          disabled={switching}
                          onClick={() => void switchAccount(account.id)}
                        >
                          Switch to account
                        </button>
                      )}
                      <button type="button" className="ui-btn ui-btn--sm" onClick={() => openRefreshDialog(account)}>
                        Update authorization
                      </button>
                      <button
                        type="button"
                        className="ui-btn ui-btn--danger ui-btn--sm"
                        onClick={() => setConfirmRemoveId(account.id)}
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {account.isDefault && !confirming && (
                    <span className="auth-account-row-note">Used by default on repositories and sessions</span>
                  )}
                </article>
              );
            })}
          </section>
        );
      })}

      {activeAccount && (
        <section className="auth-group" aria-label="Managed settings">
          <h3 className="auth-group-title">Managed settings</h3>
          <AccountManagedSettings account={activeAccount} />
        </section>
      )}

      <AddAccountDialog open={dialogOpen} onClose={closeDialog} accountToRefresh={refreshAccount} />
    </div>
  );
}
