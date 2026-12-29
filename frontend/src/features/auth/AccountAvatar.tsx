import type { Account } from '@shared/domain/accounts';
import { accountDisplayName } from '@shared/domain/accounts';
import { cx } from '@/lib/utils';

export interface AccountAvatarProps {
  account: Pick<Account, 'login' | 'name' | 'avatarUrl'>;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function avatarInitials(account: Pick<Account, 'login' | 'name'>): string {
  const source = accountDisplayName(account).trim() || account.login.trim();
  if (!source) return '?';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function AccountAvatar({ account, size = 'md', className }: AccountAvatarProps) {
  return (
    <span className={cx('auth-avatar', `auth-avatar--${size}`, className)} aria-hidden="true">
      {account.avatarUrl ? (
        <img src={account.avatarUrl} alt="" />
      ) : (
        <span>{avatarInitials(account)}</span>
      )}
    </span>
  );
}
