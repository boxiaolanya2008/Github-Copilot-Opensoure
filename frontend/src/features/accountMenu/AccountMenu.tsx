import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  requestLogoutGithub,
  useAccountStore,
} from '@/stores/accountStore';
import { cloudStore, logout, refreshStatus, useCloudStore } from '@/stores/cloudStore';
import { pickDefaultGitHubAccount } from '@shared/domain/accounts';
import { AuthAvatar } from '@/features/auth/AccountAuthFlow';
import {
  ArrowUpRightIcon,
  CautionIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  PlusIcon,
  SettingsIcon,
  SpinnerIcon,
} from '@/features/auth/icons';

export interface AccountMenuProps {
  align?: 'start' | 'end';
  className?: string;
  onNavigate?: (path: string) => void;
}

const MENU_WIDTH = 248;
const MENU_GAP = 4;
const VIEWPORT_MARGIN = 8;
const MENU_SURFACE =
  'fixed z-context-menu flex w-[248px] min-w-[248px] max-w-[248px] flex-col rounded-large surface-floating bg-clip-padding p-1 shadow-[var(--shadow-floating-border-medium)]';
const MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

interface MenuPosition {
  left: number;
  top?: number;
  bottom?: number;
}

function MenuItem({
  children,
  onSelect,
  danger,
  leadingVisual,
}: {
  children: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  leadingVisual?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={`${MENU_ITEM}${danger ? ' text-danger' : ''}`}
    >
      {leadingVisual}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </button>
  );
}

function cloudLabel(status: string): string {
  switch (status) {
    case 'signed_in':
      return 'Connected';
    case 'signed_out':
      return 'Not signed in';
    case 'error':
      return 'Connection error';
    default:
      return 'Checking…';
  }
}

export function AccountMenu({ align = 'end', className, onNavigate }: AccountMenuProps) {
  const navigate = useNavigate();
  const accounts = useAccountStore((state) => state.accounts);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const user = useAccountStore((state) => state.user);
  const cloudStatus = useCloudStore((state) => state.status);
  const cloudUser = useCloudStore((state) => state.user);
  const cloudError = useCloudStore((state) => state.error);
  const [open, setOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  useEffect(() => {
    if (cloudStore.getState().status === 'unknown') {
      void Promise.resolve(refreshStatus()).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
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
      const anchorLeft = align === 'start' ? rect.left : rect.right - MENU_WIDTH;
      const left = Math.max(VIEWPORT_MARGIN, Math.min(anchorLeft, viewportWidth - MENU_WIDTH - VIEWPORT_MARGIN));
      const spaceAbove = rect.top - MENU_GAP;
      const spaceBelow = viewportHeight - rect.bottom - MENU_GAP;
      if (height > 0 && spaceAbove < height && spaceBelow >= height) {
        setPosition({ left, top: rect.bottom + MENU_GAP });
      } else {
        setPosition({ left, bottom: viewportHeight - rect.top + MENU_GAP });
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
  const githubLogin = defaultAccount?.login ?? user?.login ?? null;
  const githubName = defaultAccount?.name ?? user?.name ?? null;
  const githubAvatar = defaultAccount?.avatarUrl ?? user?.avatarUrl ?? null;
  const signedIn = Boolean(githubLogin) || isAuthenticated;

  const go = (path: string) => {
    setOpen(false);
    if (onNavigate) onNavigate(path);
    else navigate(path);
  };

  const signOutCloud = () => {
    setOpen(false);
    setAnnouncement('Signing out of the cloud…');
    void Promise.resolve(logout())
      .then(() => setAnnouncement('Signed out of the cloud.'))
      .catch((error: unknown) => {
        setAnnouncement(error instanceof Error ? error.message : String(error));
      });
  };

  const signOutGithub = () => {
    setOpen(false);
    setAnnouncement('Signing out of GitHub…');
    void requestLogoutGithub()
      .then(() => setAnnouncement('Signed out of GitHub.'))
      .catch((error: unknown) => {
        setAnnouncement(error instanceof Error ? error.message : String(error));
      });
  };

  const cloudSignedIn = cloudStatus === 'signed_in' && cloudUser !== null;

  return (
    <div ref={rootRef} className={`relative inline-block ${className ?? ''}`.trim()}>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={signedIn ? `@${githubLogin}, open user menu` : 'Account menu'}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 w-full cursor-pointer items-center gap-2 rounded-medium px-1 text-left text-body-ui text-default hover:bg-control-transparent-hover focus-visible:z-raised focus-visible:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      >
        {signedIn ? (
          <>
            <AuthAvatar src={githubAvatar ?? undefined} fullName={githubName || githubLogin || 'Account'} size={20} />
            <span className="min-w-0 flex-1 truncate">@{githubLogin}</span>
          </>
        ) : (
          <span className="min-w-0 flex-1 truncate">Sign in</span>
        )}
        <ChevronDownIcon size={14} />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Account menu"
            data-testid="account-menu"
            data-side="top"
            data-align={align}
            className={MENU_SURFACE}
            style={
              position
                ? ({ left: position.left, top: position.top, bottom: position.bottom } as CSSProperties)
                : { left: 0, top: 0, visibility: 'hidden' }
            }
          >
            {signedIn && (
              <div
                className="flex items-center gap-2.5 px-2 py-1.5"
                data-testid="user-menu-account"
                data-account-menu-github=""
              >
                <AuthAvatar src={githubAvatar ?? undefined} fullName={githubName || githubLogin || 'Account'} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-caption font-semibold text-default">@{githubLogin}</span>
                  {githubName && (
                    <span className="block truncate text-caption text-muted">{githubName}</span>
                  )}
                  {defaultAccount?.host && (
                    <span className="block truncate text-caption text-muted">{defaultAccount.host}</span>
                  )}
                </span>
              </div>
            )}

            {(signedIn || cloudSignedIn || cloudStatus === 'error') && (
              <>
                <div className="my-1 border-t border-muted" />
                <div className="px-2 py-1 text-caption text-muted">Cloud account</div>
                <div className="flex items-start gap-2 px-2 py-1.5" data-testid="account-menu-cloud">
                  {cloudStatus === 'unknown' ? (
                    <SpinnerIcon size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                  ) : cloudSignedIn ? (
                    <CheckIcon size={14} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
                  ) : cloudStatus === 'error' ? (
                    <CautionIcon size={14} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    {cloudSignedIn ? (
                      <>
                        <span className="block truncate text-body-ui text-default">
                          {cloudUser.name || cloudUser.login}
                        </span>
                        <span className="block truncate text-body-small text-muted">
                          {cloudUser.email || (cloudUser.login ? `@${cloudUser.login}` : cloudLabel(cloudStatus))}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="block text-body-ui text-default">{cloudLabel(cloudStatus)}</span>
                        {cloudStatus === 'error' && cloudError && (
                          <span className="block text-body-small text-danger">{cloudError}</span>
                        )}
                      </>
                    )}
                  </span>
                </div>
                {cloudSignedIn ? (
                  <MenuItem leadingVisual={<CloseIcon size={16} className="shrink-0 text-muted" />} onSelect={signOutCloud}>
                    Sign out
                  </MenuItem>
                ) : (
                  <MenuItem
                    leadingVisual={<ArrowUpRightIcon size={16} className="shrink-0 text-muted" />}
                    onSelect={() => go('/sign-in')}
                  >
                    Sign in with GitHub in browser
                  </MenuItem>
                )}
              </>
            )}

            {signedIn && <div className="my-1 border-t border-muted" />}

            {!signedIn && (
              <MenuItem
                leadingVisual={<ArrowUpRightIcon size={16} className="shrink-0 text-muted" />}
                onSelect={() => go('/sign-in')}
              >
                Sign in
              </MenuItem>
            )}
            <MenuItem
              leadingVisual={<PlusIcon size={16} className="shrink-0 text-muted" />}
              onSelect={() => go('/onboarding')}
            >
              Set up Copilot
            </MenuItem>
            <MenuItem
              leadingVisual={<ArrowUpRightIcon size={16} className="shrink-0 text-muted" />}
              onSelect={() => go('/get-started')}
            >
              Get started
            </MenuItem>
            {signedIn && (
              <MenuItem
                leadingVisual={<SettingsIcon size={16} className="shrink-0 text-muted" />}
                onSelect={() => go('/settings?section=account')}
              >
                Manage accounts
              </MenuItem>
            )}
            {signedIn && (
              <div className="my-1 border-t border-muted" />
            )}
            {signedIn && (
              <MenuItem
                danger
                leadingVisual={<CloseIcon size={16} className="shrink-0" />}
                onSelect={signOutGithub}
              >
                Sign out of GitHub
              </MenuItem>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

export default AccountMenu;
