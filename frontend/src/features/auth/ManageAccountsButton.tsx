import { useNavigate } from 'react-router-dom';
import { Button } from './Button';

export interface ManageAccountsButtonProps {
  onOpenAccounts?: () => void;
  disabled?: boolean;
}

export function ManageAccountsButton({ onOpenAccounts, disabled = false }: ManageAccountsButtonProps) {
  const navigate = useNavigate();
  const open = () => {
    if (onOpenAccounts) {
      onOpenAccounts();
      return;
    }
    navigate('/settings?section=account');
  };
  return (
    <Button variant="primary" size="small" disabled={disabled} disabledAppearance="muted" focusableWhenDisabled onClick={open}>
      Manage accounts
    </Button>
  );
}
