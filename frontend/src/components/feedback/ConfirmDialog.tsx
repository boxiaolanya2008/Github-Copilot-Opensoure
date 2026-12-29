import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { cx } from '../../lib/utils';
import { AlertDialog, type AlertDialogSize } from './AlertDialog';

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  loading?: boolean;
  showDontAskAgain?: boolean;
  dontAskAgainLabel?: string;
  onDontAskAgainChange?: (checked: boolean) => void;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  size?: AlertDialogSize;
  children?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement>;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'default',
  loading = false,
  showDontAskAgain = false,
  dontAskAgainLabel = "Don't ask again",
  onDontAskAgainChange,
  onConfirm,
  onCancel,
  size = 'small',
  children,
  initialFocusRef,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);
  const [dontAskAgain, setDontAskAgain] = useState(false);

  useEffect(() => {
    if (open) {
      setDontAskAgain(false);
      setPending(false);
    }
  }, [open]);

  const busy = pending || loading;

  const handleConfirm = async () => {
    setPending(true);
    try {
      await Promise.resolve().then(onConfirm);
    } catch {
      // Failures are reported by the caller's own error handling.
    } finally {
      setPending(false);
    }
  };

  const handleCancel = () => {
    if (busy) return;
    onCancel();
  };

  const footer = (
    <>
      <button type="button" className="ui-btn ui-btn--ghost" onClick={handleCancel} disabled={busy}>
        {cancelLabel}
      </button>
      <button
        type="button"
        className={cx('ui-btn', tone === 'danger' ? 'ui-btn--danger' : 'ui-btn--primary')}
        onClick={() => void handleConfirm()}
        disabled={busy}
      >
        {confirmLabel}
      </button>
    </>
  );

  return (
    <AlertDialog
      open={open}
      title={title}
      description={description}
      size={size}
      footer={footer}
      initialFocusRef={initialFocusRef}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleCancel();
      }}
    >
      {children}
      {showDontAskAgain ? (
        <label className="feedback-checkbox">
          <input
            type="checkbox"
            checked={dontAskAgain}
            onChange={(event) => {
              const checked = event.target.checked;
              setDontAskAgain(checked);
              onDontAskAgainChange?.(checked);
            }}
          />
          <span>{dontAskAgainLabel}</span>
        </label>
      ) : null}
    </AlertDialog>
  );
}
