import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  requestLogoutGithub,
  requestSetDefaultAccount,
  useAccountStore,
} from '@/stores/accountStore';
import { pickDefaultGitHubAccount, type Account } from '@shared/domain/accounts';
import { AddAccountDialog } from './AddAccountDialog';
import { AuthAvatar } from './AccountAuthFlow';
import { CheckIcon, ChevronDownIcon, PlusIcon, SettingsIcon } from './icons';

export interface AccountSwitcherMenuProps {
  onManageAccounts?: () => void;
  align?: 'start' | 'end';
}

export function AccountSwitcherMenu({ onManageAccounts, align = 'start' }: AccountSwitcherMenuProps) {
  const navigate = useNavigate();
  const accounts = useAccountStore((state) => state.accounts);
  const [open, setOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const defaultAccount = pickDefaultGitHubAccount(accounts);

  const switchAccount = async (account: Account) => {
    setOpen(false);
    try {
      await requestSetDefaultAccount(account.id);
      setAnnouncement(`Switched default account to @${account.login}.`);
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : String(error));
    }
  };

  const signOut = async () => {
    setOpen(false);
    try {
      await requestLogoutGithub();
      setAnnouncement('Signed out of GitHub.');
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : String(error));
    }
  };

  const openManage = () => {
    setOpen(false);
    if (onManageAccounts) onManageAccounts();
    else navigate('/settings?section=account');
  };

  return (
    <div className="relative" ref={menuRef}>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {defaultAccount ? (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${defaultAccount.name || defaultAccount.login}, switch GitHub account`}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex w-full cursor-pointer items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          <AuthAvatar src={defaultAccount.avatarUrl} fullName={defaultAccount.name || defaultAccount.login} size={20} />
          <span className="min-w-0 flex-1 truncate">@{defaultAccount.login}</span>
          <ChevronDownIcon size={14} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex w-full cursor-pointer items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          <span className="min-w-0 flex-1 truncate">Sign in to GitHub</span>
        </button>
      )}

      {open && defaultAccount && (
        <div
          role="menu"
          className={`absolute top-full z-raised mt-1 w-[280px] rounded-large surface-overlay text-default p-1 shadow-large ${
            align === 'end' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="px-2 py-1.5 text-caption text-muted">Connected accounts</div>
          {accounts.map((account) => (
            <button
              key={account.id}
              type="button"
              role="menuitemradio"
              aria-checked={account.isDefault === true}
              onClick={() => void switchAccount(account)}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-medium px-2 py-1.5 text-left hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              <AuthAvatar src={account.avatarUrl} fullName={account.name || account.login} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body-ui font-medium text-default">{account.name || account.login}</span>
                <span className="block truncate text-body-small text-muted">
                  @{account.login} · {account.host}
                </span>
              </span>
              {account.isDefault && <CheckIcon size={16} className="shrink-0 text-default" />}
            </button>
          ))}
          <div className="my-1 border-t border-muted" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setAddOpen(true);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            <PlusIcon size={16} />
            Add account
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={openManage}
            className="flex w-full cursor-pointer items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            <SettingsIcon size={16} />
            Manage accounts
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void signOut()}
            className="flex w-full cursor-pointer items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-danger hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            Sign out
          </button>
        </div>
      )}

      <AddAccountDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
