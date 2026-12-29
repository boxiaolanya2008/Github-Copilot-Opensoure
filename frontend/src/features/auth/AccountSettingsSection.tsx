import { useEffect, useId, useRef, useState } from 'react';
import {
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  requestCancelLogin,
  requestLogoutGithub,
  requestRemoveAccount,
  requestSetDefaultAccount,
  useAccountStore,
} from '@/stores/accountStore';
import {
  accountKindLabel,
  isEnterpriseCloudAccount,
  isEnterpriseServerAccount,
  isGitHubAccount,
  isGoogleAccount,
  isMicrosoftAccount,
  pickDefaultGitHubAccount,
  type Account,
} from '@shared/domain/accounts';
import { AccountAuthFlow, AuthAvatar } from './AccountAuthFlow';
import { Button } from './Button';
import { EnterpriseAccountForm } from './EnterpriseAccountForm';
import { ChevronDownIcon, PlusIcon } from './icons';
import type { HostKind } from './enterpriseUrl';

type SubView =
  | { type: 'list' }
  | { type: 'add'; host?: string }
  | { type: 'enterprise'; kind: HostKind }
  | { type: 'refresh'; account: Account };

export interface AccountSettingsSectionProps {
  onOpenManagedSettings?: (accountId: string) => void;
}

export function AccountSettingsSection({ onOpenManagedSettings }: AccountSettingsSectionProps) {
  const accounts = useAccountStore((state) => state.accounts);
  const accountsLoaded = useAccountStore((state) => state.accountsLoaded);
  const [subView, setSubView] = useState<SubView>({ type: 'list' });
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const headingId = useId();

  useEffect(() => {
    const unbind = bindAccountEvents();
    if (!accountStore.getState().accountsLoaded) void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  const githubAccounts = accounts.filter(isGitHubAccount);
  const githubCount = githubAccounts.length;
  const defaultAccount = pickDefaultGitHubAccount(accounts);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  const removeAccount = async (account: Account) => {
    if (removingId) return;
    const signsOut = isGitHubAccount(account) && githubCount <= 1;
    setRemovingId(account.id);
    setConfirmRemoveId(null);
    setAnnouncement('Removing account…');
    try {
      if (signsOut) {
        await requestLogoutGithub();
      } else {
        await requestRemoveAccount(account.id);
      }
      setAnnouncement('Account removed.');
      accountStore.getState().clearAuthFlow();
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : String(error));
    } finally {
      setRemovingId(null);
    }
  };

  const makeDefault = async (account: Account) => {
    try {
      await requestSetDefaultAccount(account.id);
      setAnnouncement(`@${account.login} is now the default account.`);
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : String(error));
    }
  };

  const signOut = async () => {
    try {
      await requestLogoutGithub();
      setAnnouncement('Signed out of GitHub.');
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : String(error));
    }
  };

  if (subView.type === 'enterprise') {
    return (
      <EnterpriseAccountForm
        kind={subView.kind}
        onBack={() => setSubView({ type: 'list' })}
        onAuthorizing={(host) => setSubView({ type: 'add', host })}
      />
    );
  }

  if (subView.type === 'add') {
    return (
      <AccountAuthFlow
        mode="add"
        host={subView.host}
        onBack={() => {
          void requestCancelLogin().catch(() => {});
          accountStore.getState().clearAuthFlow();
          setSubView({ type: 'list' });
        }}
      />
    );
  }

  if (subView.type === 'refresh') {
    return (
      <AccountAuthFlow
        mode="refresh"
        accountToRefresh={subView.account}
        onBack={() => {
          void requestCancelLogin().catch(() => {});
          accountStore.getState().clearAuthFlow();
          setSubView({ type: 'list' });
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      <div className="flex flex-col gap-2">
        <h2 id={headingId} className="text-body-ui leading-body-ui font-semibold text-default">
          Connected accounts
        </h2>
        <p className="text-body-ui text-muted">
          {defaultAccount
            ? `Signed in as @${defaultAccount.login} on ${defaultAccount.host}. Repositories use the default account unless changed in repository settings.`
            : 'You are not signed in. Connect a GitHub account to load repositories, pull requests, issues, and notifications.'}
        </p>
        <div className="relative flex items-center gap-2">
          <div ref={menuRef}>
            <Button
              size="small"
              leadingVisual={<PlusIcon size={16} />}
              trailingVisual={<ChevronDownIcon size={16} />}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              Add account
            </Button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full z-raised mt-1 w-max max-w-[min(360px,var(--available-width))] rounded-large surface-overlay text-default p-1 shadow-large"
              >
                <AccountMenuOption
                  title="GitHub.com"
                  description="Sign in with a device code or personal access token"
                  ariaLabel="GitHub.com, Sign in with a device code or personal access token"
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'add' });
                  }}
                />
                <AccountMenuOption
                  title="GitHub Enterprise Cloud"
                  description="Accounts on your company’s ghe.com domain"
                  ariaLabel="GitHub Enterprise Cloud, Accounts on your company’s ghe.com domain"
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'enterprise', kind: 'cloud' });
                  }}
                />
                <AccountMenuOption
                  title="GitHub Enterprise Server"
                  description="Accounts on a self-hosted GitHub instance"
                  ariaLabel="GitHub Enterprise Server, Accounts on a self-hosted GitHub instance"
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'enterprise', kind: 'server' });
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {accountsLoaded && accounts.length === 0 && (
        <div className="flex flex-col gap-3 rounded-medium border border-muted p-4">
          <p className="text-body-ui font-medium text-default">Not signed in</p>
          <p className="text-body-ui text-muted">
            Connect your GitHub account to use Copilot. You can sign in with a device code in your browser or with a personal access token.
          </p>
          <div>
            <Button variant="primary" size="small" onClick={() => setSubView({ type: 'add' })}>
              Sign in to GitHub
            </Button>
          </div>
        </div>
      )}

      {accounts.length > 0 && (
        <ul role="list" aria-labelledby={headingId} className="space-y-2">
          {accounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              removing={removingId === account.id}
              confirming={confirmRemoveId === account.id}
              githubCount={githubCount}
              onConfirmRemove={() => setConfirmRemoveId(account.id)}
              onCancelRemove={() => setConfirmRemoveId(null)}
              onRemove={() => void removeAccount(account)}
              onMakeDefault={() => void makeDefault(account)}
              onUpdateAuthorization={() => setSubView({ type: 'refresh', account })}
              onOpenManagedSettings={onOpenManagedSettings}
            />
          ))}
        </ul>
      )}

      {accounts.length > 0 && (
        <div>
          <Button variant="danger" size="small" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      )}
    </div>
  );
}

function AccountMenuOption({
  title,
  description,
  ariaLabel,
  onSelect,
}: {
  title: string;
  description: string;
  ariaLabel: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-label={ariaLabel}
      onClick={onSelect}
      className="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-medium px-2 py-1.5 text-left hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
    >
      <span className="text-body-ui font-medium text-default">{title}</span>
      <span className="text-body-small text-muted">{description}</span>
    </button>
  );
}

interface AccountRowProps {
  account: Account;
  removing: boolean;
  confirming: boolean;
  githubCount: number;
  onConfirmRemove: () => void;
  onCancelRemove: () => void;
  onRemove: () => void;
  onMakeDefault: () => void;
  onUpdateAuthorization: () => void;
  onOpenManagedSettings?: (accountId: string) => void;
}

function AccountRow({
  account,
  removing,
  confirming,
  githubCount,
  onConfirmRemove,
  onCancelRemove,
  onRemove,
  onMakeDefault,
  onUpdateAuthorization,
  onOpenManagedSettings,
}: AccountRowProps) {
  const label = `${account.name || account.login} @${account.login} · ${account.host}`;
  const actionsLabel = `Account actions, ${isGitHubAccount(account) ? label : account.secondaryLabel || account.name}`;
  const signsOut = isGitHubAccount(account) && githubCount <= 1;
  const tokenMissing = account.hasToken === false;
  const category = isMicrosoftAccount(account)
    ? 'Microsoft'
    : isGoogleAccount(account)
      ? 'Google'
      : isEnterpriseCloudAccount(account)
        ? 'GitHub Enterprise Cloud'
        : isEnterpriseServerAccount(account)
          ? 'GitHub Enterprise Server'
          : accountKindLabel(account.kind);

  return (
    <li
      data-testid={`github-account-card-${account.id}`}
      className={`flex flex-wrap items-center gap-2.5 rounded-medium border-overlay after:transition-none ${removing ? '' : 'p-3'} ${
        confirming ? 'border-overlay-danger-emphasis bg-default shadow-small' : 'border-overlay-transparent bg-muted'
      }`}
    >
      {removing ? (
        <div className="flex items-center gap-2 p-3 text-body-ui text-muted">
          <p>Removing account…</p>
        </div>
      ) : confirming ? (
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 animate-fade-in" data-owns-escape="">
          <div className="min-w-0">
            <p className="text-body-ui text-default">
              Remove account for <span className="font-medium">{account.name || account.login}</span>
              {isGitHubAccount(account) && ` (@${account.login})`}?
            </p>
            {signsOut && <p className="mt-0.5 text-body-small text-muted">You'll be signed out of the app.</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="invisible" size="small" onClick={onCancelRemove}>
              Cancel
            </Button>
            <Button variant="danger" size="small" onClick={onRemove}>
              Remove account
            </Button>
          </div>
        </div>
      ) : (
        <>
          <AuthAvatar src={account.avatarUrl} fullName={account.name || account.login} size={32} />
          <div className="min-w-0 flex-1">
            <div className="flex min-h-5 flex-wrap items-center gap-1.5">
              <p className="min-w-0 truncate text-body-ui font-medium text-default">{account.name || account.login}</p>
              {account.isDefault && (
                <span
                  title="Used by default on repositories and sessions"
                  className="shrink-0 rounded-medium bg-neutral-muted px-1.5 text-caption text-muted leading-[20px]"
                >
                  Default
                </span>
              )}
              {!tokenMissing && (
                <span
                  title="A token is stored locally for this account"
                  className="shrink-0 rounded-medium bg-neutral-muted px-1.5 text-caption text-muted leading-[20px]"
                >
                  Signed in
                </span>
              )}
              <span className="shrink-0 text-caption text-muted">{category}</span>
            </div>
            <p className="text-body-ui text-muted [overflow-wrap:anywhere]" data-selectable="true">
              {isMicrosoftAccount(account) || isGoogleAccount(account) ? account.secondaryLabel ?? account.login : `@${account.login}`}
              {isGitHubAccount(account) && ` · ${account.host}`}
            </p>
            {tokenMissing && (
              <p className="text-body-small text-danger" role="alert">
                No token is stored for this account. Update authorization to sign in again.
              </p>
            )}
          </div>
          <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
            {isGitHubAccount(account) && !account.isDefault && (
              <Button size="small" variant="invisible" onClick={onMakeDefault}>
                Set as default
              </Button>
            )}
            {isGitHubAccount(account) && (
              <Button size="small" variant="invisible" aria-label={actionsLabel} onClick={onUpdateAuthorization}>
                Update authorization
              </Button>
            )}
            {account.kind === 'github' && onOpenManagedSettings && (
              <Button size="small" variant="invisible" onClick={() => onOpenManagedSettings(account.id)}>
                Managed settings
              </Button>
            )}
            <Button size="small" variant="danger" onClick={onConfirmRemove}>
              Remove account
            </Button>
          </div>
        </>
      )}
    </li>
  );
}
