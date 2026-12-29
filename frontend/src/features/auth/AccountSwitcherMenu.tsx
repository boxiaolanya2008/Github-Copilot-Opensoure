import { useEffect, useRef, useState } from 'react';
import { accountDisplayName, accountHandle } from '@shared/domain/accounts';
import { switchAccount, useAccountStore } from '@/stores/accountStore';
import { cx } from '@/lib/utils';
import { AccountAvatar } from './AccountAvatar';
import './auth.css';

export interface AccountSwitcherMenuProps {
  onAddAccount?: () => void;
  onManageAccounts?: () => void;
  className?: string;
  align?: 'start' | 'end';
}

export function AccountSwitcherMenu({
  onAddAccount,
  onManageAccounts,
  className,
  align = 'end',
}: AccountSwitcherMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const accounts = useAccountStore((state) => state.accounts);
  const activeAccountId = useAccountStore((state) => state.activeAccountId);
  const switching = useAccountStore((state) => state.switching);
  const error = useAccountStore((state) => state.error);

  const activeAccount =
    accounts.find((account) => account.id === activeAccountId) ??
    accounts.find((account) => account.isDefault) ??
    accounts[0] ??
    null;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent): void {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className={cx('auth-switcher', className)} ref={rootRef}>
      <button
        type="button"
        className="auth-switcher-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {activeAccount ? (
          <AccountAvatar account={activeAccount} size="sm" />
        ) : (
          <span className="auth-avatar auth-avatar--sm" aria-hidden="true">
            ?
          </span>
        )}
        <span className="auth-switcher-login">{activeAccount ? activeAccount.login : 'No account'}</span>
        <span className="auth-switcher-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open && (
        <div className={cx('auth-switcher-menu', align === 'start' && 'is-align-start')} role="menu" aria-label="Accounts">
          <div className="auth-switcher-heading">Accounts</div>
          {accounts.length === 0 && <p className="auth-empty">No connected accounts.</p>}
          {accounts.map((account) => {
            const isActive = activeAccount?.id === account.id;
            return (
              <button
                key={account.id}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                className={cx('auth-switcher-item', isActive && 'is-active')}
                disabled={switching}
                onClick={() => {
                  void switchAccount(account.id);
                  setOpen(false);
                }}
              >
                <AccountAvatar account={account} size="md" />
                <span className="auth-switcher-item-body">
                  <span className="auth-switcher-item-name">{accountDisplayName(account)}</span>
                  <span className="auth-switcher-item-handle">{accountHandle(account)}</span>
                </span>
                {account.isDefault && <span className="auth-badge auth-badge--default">Default</span>}
                {isActive && (
                  <span className="auth-switcher-check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
          {(onManageAccounts || onAddAccount) && <div className="auth-switcher-separator" />}
          {onManageAccounts && (
            <button
              type="button"
              role="menuitem"
              className="auth-switcher-item"
              onClick={() => {
                setOpen(false);
                onManageAccounts();
              }}
            >
              Manage accounts
            </button>
          )}
          {onAddAccount && (
            <button
              type="button"
              role="menuitem"
              className="auth-switcher-item"
              onClick={() => {
                setOpen(false);
                onAddAccount();
              }}
            >
              Add account
            </button>
          )}
          {error && (
            <p className="auth-field-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
