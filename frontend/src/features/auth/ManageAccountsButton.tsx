import { cx } from '@/lib/utils';
import './auth.css';

export interface ManageAccountsButtonProps {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

export function ManageAccountsButton({ onClick, disabled = false, className }: ManageAccountsButtonProps) {
  return (
    <button
      type="button"
      className={cx('ui-btn ui-btn--primary ui-btn--sm', className)}
      disabled={disabled}
      onClick={onClick}
    >
      Manage accounts
    </button>
  );
}
