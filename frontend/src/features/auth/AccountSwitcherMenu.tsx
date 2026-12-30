import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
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

const SWITCHER_MENU_WIDTH = 280;
const SWITCHER_MENU_GAP = 4;
const SWITCHER_VIEWPORT_MARGIN = 8;

interface SwitcherPosition {
  left: number;
  top?: number;
  bottom?: number;
}

export function AccountSwitcherMenu({ onManageAccounts, align = 'start' }: AccountSwitcherMenuProps) {
  const navigate = useNavigate();
  const accounts = useAccountStore((state) => state.accounts);
  const [open, setOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [position, setPosition] = useState<SwitcherPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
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

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const place = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const height = menuRef.current?.offsetHeight ?? 0;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const anchorLeft = align === 'start' ? rect.left : rect.right - SWITCHER_MENU_WIDTH;
      const left = Math.max(
        SWITCHER_VIEWPORT_MARGIN,
        Math.min(anchorLeft, viewportWidth - SWITCHER_MENU_WIDTH - SWITCHER_VIEWPORT_MARGIN),
      );
      const spaceAbove = rect.top - SWITCHER_MENU_GAP;
      const spaceBelow = viewportHeight - rect.bottom - SWITCHER_MENU_GAP;
      if (height > 0 && spaceAbove < height && spaceBelow >= height) {
        setPosition({ left, top: rect.bottom + SWITCHER_MENU_GAP });
      } else {
        setPosition({ left, bottom: viewportHeight - rect.top + SWITCHER_MENU_GAP });
      }
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, align]);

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
    <div className="relative" ref={rootRef}>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {defaultAccount ? (
        <button
          ref={triggerRef}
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

      {open &&
        defaultAccount &&
        typeof document !== 'undefined' &&
        createPortal(
        <div
          ref={menuRef}
          role="menu"
          data-side="top"
          data-align={align}
          className="fixed z-raised flex w-[280px] flex-col rounded-large surface-overlay text-default p-1 shadow-large"
          style={
            position
              ? ({ left: position.left, top: position.top, bottom: position.bottom } as CSSProperties)
              : { left: 0, top: 0, visibility: 'hidden' }
          }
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
        </div>,
        document.body,
      )}

      <AddAccountDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
