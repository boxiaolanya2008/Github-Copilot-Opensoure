import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  requestLogoutGithub,
  useAccountStore,
} from '@/stores/accountStore';
import { cloudStore, useCloudStore } from '@/stores/cloudStore';
import { pickDefaultGitHubAccount } from '@shared/domain/accounts';
import { AuthAvatar } from '@/features/auth/AccountAuthFlow';
import { CautionIcon, CheckIcon, ChevronDownIcon, SpinnerIcon } from '@/features/auth/icons';

export interface AccountMenuProps {
  align?: 'start' | 'end';
  className?: string;
  onNavigate?: (path: string) => void;
}

const MENU_SURFACE =
  'absolute top-full z-context-menu mt-1 flex w-[300px] flex-col rounded-large surface-floating bg-clip-padding p-1 shadow-[var(--shadow-floating-border-medium)]';
const MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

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
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  useEffect(() => {
    if (cloudStore.getState().status === 'unknown') {
      void Promise.resolve(cloudStore.getState().refreshStatus()).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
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
    void Promise.resolve(cloudStore.getState().logout())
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
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={signedIn ? `Account menu for @${githubLogin}` : 'Account menu'}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex w-full cursor-pointer items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
      >
        {signedIn ? (
          <>
            <AuthAvatar src={githubAvatar ?? undefined} fullName={githubName || githubLogin || 'Account'} size={24} />
            <span className="min-w-0 flex-1 truncate">@{githubLogin}</span>
          </>
        ) : (
          <span className="min-w-0 flex-1 truncate">Sign in</span>
        )}
        <ChevronDownIcon size={14} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account menu"
          data-testid="account-menu"
          className={`${MENU_SURFACE} ${align === 'start' ? 'left-0' : 'right-0'}`}
        >
          {signedIn && (
            <div className="flex items-center gap-2.5 px-2 py-2" data-testid="account-menu-github">
              <AuthAvatar src={githubAvatar ?? undefined} fullName={githubName || githubLogin || 'Account'} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body-ui font-semibold text-default">{githubName || githubLogin}</span>
                <span className="block truncate text-body-small text-muted">
                  @{githubLogin}
                  {defaultAccount?.host ? ` · ${defaultAccount.host}` : ''}
                </span>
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
                <MenuItem onSelect={signOutCloud}>Sign out</MenuItem>
              ) : (
                <MenuItem onSelect={() => go('/sign-in')}>Sign in with GitHub in browser</MenuItem>
              )}
            </>
          )}

          {signedIn && (
            <div className="my-1 border-t border-muted" />
          )}

          {!signedIn && (
            <MenuItem onSelect={() => go('/sign-in')}>Sign in</MenuItem>
          )}
          <MenuItem onSelect={() => go('/onboarding')}>Set up Copilot</MenuItem>
          <MenuItem onSelect={() => go('/get-started')}>Get started</MenuItem>
          {signedIn && (
            <MenuItem onSelect={() => go('/settings?section=account')}>Manage accounts</MenuItem>
          )}
          {signedIn && (
            <MenuItem danger onSelect={signOutGithub}>
              Sign out of GitHub
            </MenuItem>
          )}
        </div>
      )}
    </div>
  );
}

export default AccountMenu;
