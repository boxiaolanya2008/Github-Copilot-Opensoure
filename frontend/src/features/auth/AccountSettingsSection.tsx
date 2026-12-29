import { useEffect, useId, useRef, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import {
  accountStore,
  requestCancelLogin,
  requestRemoveAccount,
  requestSetDefaultAccount,
  useAccountStore,
} from '@/stores/accountStore';
import {
  ACCOUNT_COMMANDS,
  accountKindLabel,
  isEnterpriseCloudAccount,
  isEnterpriseServerAccount,
  isGitHubAccount,
  isGoogleAccount,
  isMicrosoftAccount,
  type Account,
} from '@shared/domain/accounts';
import { AccountAuthFlow, AuthAvatar } from './AccountAuthFlow';
import { Button } from './Button';
import { EnterpriseAccountForm } from './EnterpriseAccountForm';
import { PlusIcon, ChevronDownIcon } from './icons';
import type { HostKind } from './enterpriseUrl';

type SubView =
  | { type: 'list' }
  | { type: 'add-github' }
  | { type: 'add-enterprise'; kind: HostKind }
  | { type: 'refresh'; account: Account };

export interface AccountSettingsSectionProps {
  onOpenManagedSettings?: (accountId: string) => void;
}

export function AccountSettingsSection({ onOpenManagedSettings }: AccountSettingsSectionProps) {
  const accounts = useAccountStore((state) => state.accounts);
  const [subView, setSubView] = useState<SubView>({ type: 'list' });
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const headingId = useId();

  const githubAccounts = accounts.filter(isGitHubAccount);
  const githubCount = githubAccounts.length;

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
        await wsInvoke(ACCOUNT_COMMANDS.logoutGithub, {}, { queueIfDisconnected: false });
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
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : String(error));
    }
  };

  const signOut = async () => {
    try {
      await wsInvoke(ACCOUNT_COMMANDS.logoutGithub, {}, { queueIfDisconnected: false });
      accountStore.getState().reset();
    } catch (error) {
      setAnnouncement(error instanceof Error ? error.message : String(error));
    }
  };

  if (subView.type === 'add-enterprise') {
    return (
      <EnterpriseAccountForm
        kind={subView.kind}
        onBack={() => setSubView({ type: 'list' })}
        onAuthorizing={() => setSubView({ type: 'add-github' })}
      />
    );
  }

  if (subView.type === 'add-github') {
    return (
      <AccountAuthFlow
        mode="add"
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
        <p className="text-body-ui text-muted">Repositories use the default account unless changed in repository settings.</p>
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
                  description="Personal and enterprise accounts"
                  ariaLabel="GitHub.com, Personal and enterprise accounts"
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'add-github' });
                  }}
                />
                <AccountMenuOption
                  title="GitHub Enterprise Cloud"
                  description="Accounts on your company’s ghe.com domain"
                  ariaLabel="GitHub Enterprise Cloud, Accounts on your company’s ghe.com domain"
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'add-enterprise', kind: 'cloud' });
                  }}
                />
                <AccountMenuOption
                  title="GitHub Enterprise Server"
                  description="Accounts on a self-hosted GitHub instance"
                  ariaLabel="GitHub Enterprise Server, Accounts on a self-hosted GitHub instance"
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'add-enterprise', kind: 'server' });
                  }}
                />
                <AccountMenuOption
                  title="Sign in with Google"
                  description="Docs, Sheets, Slides and Drive"
                  ariaLabel="Sign in with Google, Docs, Sheets, Slides and Drive"
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'add-github' });
                  }}
                />
                <AccountMenuOption
                  title="Sign in with Microsoft"
                  description="Work, school or personal account. Azure DevOps and Microsoft Office."
                  ariaLabel="Sign in with Microsoft, Work, school or personal account. Azure DevOps and Microsoft Office."
                  onSelect={() => {
                    setMenuOpen(false);
                    setSubView({ type: 'add-github' });
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {accounts.length === 0 && (
        <p className="text-body-ui text-muted">No connected accounts. Use Add account above to connect an account.</p>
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

      <div>
        <Button variant="danger" size="small" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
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
  const label = `${account.name ?? account.login} @${account.login} · ${account.host}`;
  const actionsLabel = `Account actions, ${isGitHubAccount(account) ? label : account.secondaryLabel || account.name}`;
  const signsOut = isGitHubAccount(account) && githubCount <= 1;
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
              Remove account for <span className="font-medium">{account.name}</span>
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
          <AuthAvatar src={account.avatarUrl} fullName={account.name ?? account.login} size={32} />
          <div className="min-w-0 flex-1">
            <div className="flex min-h-5 flex-wrap items-center gap-1.5">
              <p className="min-w-0 truncate text-body-ui font-medium text-default">{account.name}</p>
              {account.isDefault && (
                <span
                  title="Used by default on repositories and sessions"
                  className="shrink-0 rounded-medium bg-neutral-muted px-1.5 text-caption text-muted leading-[20px]"
                >
                  Default
                </span>
              )}
              <span className="shrink-0 text-caption text-muted">{category}</span>
            </div>
            <p className="text-body-ui text-muted [overflow-wrap:anywhere]" data-selectable="true">
              {isMicrosoftAccount(account) || isGoogleAccount(account) ? account.secondaryLabel ?? account.login : `@${account.login}`}
              {isGitHubAccount(account) && !isEnterpriseCloudAccount(account) && ` · ${account.host}`}
              {isEnterpriseCloudAccount(account) && ` · ${account.host}`}
            </p>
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
