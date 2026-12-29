import { useId, type ReactNode } from 'react';
import { Button } from './Button';
import { cx } from './buttonClasses';
import { DIALOG_PANEL_CLASS, DIALOG_TRANSITION_CLASS, DialogShell } from './dialogShell';

export type ConfirmDialogSize = 'small' | 'medium';
export type ConfirmDialogPosition = 'center' | 'fullscreen';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  size?: ConfirmDialogSize;
  position?: ConfirmDialogPosition;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void | Promise<void>;
  footer?: ReactNode;
  className?: string;
  hideBackdrop?: boolean;
}

export function confirmDialogPopupClassName(
  position: ConfirmDialogPosition,
  className?: string,
): string {
  const base =
    position === 'fullscreen'
      ? 'fixed inset-0 z-dialog'
      : 'fixed pixel-center z-dialog w-[400px] max-w-[calc(100vw-3rem)] p-5';
  return cx(
    position === 'center' && DIALOG_PANEL_CLASS,
    DIALOG_TRANSITION_CLASS,
    'flex flex-col',
    base,
    className,
  );
}

export function confirmDialogTitleClassName(size: ConfirmDialogSize, className?: string): string {
  return cx(size === 'small' ? 'text-body-ui leading-body-ui font-semibold' : 'text-title-small font-semibold', className);
}

export function confirmDialogDescriptionClassName(size: ConfirmDialogSize, className?: string): string {
  return cx(
    'mt-2 text-muted [overflow-wrap:anywhere]',
    size === 'small' ? 'text-body-ui leading-body-ui' : 'text-body-medium',
    className,
  );
}

export function confirmDialogFooterClassName(size: ConfirmDialogSize, className?: string): string {
  return cx('mt-4 flex justify-end', size === 'small' ? 'gap-2' : 'gap-3', className);
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  size = 'medium',
  position = 'center',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  footer,
  className,
  hideBackdrop,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const close = () => onOpenChange?.(false);
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      role="alertdialog"
      windowDialogPosition={position}
      dialogLayer
      hideBackdrop={hideBackdrop}
      className={confirmDialogPopupClassName(position, className)}
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
    >
      <h2 id={titleId} className={confirmDialogTitleClassName(size)}>
        {title}
      </h2>
      {description && (
        <p id={descriptionId} className={confirmDialogDescriptionClassName(size)}>
          {description}
        </p>
      )}
      {children}
      {footer ?? (
        <div className={confirmDialogFooterClassName(size)}>
          <Button variant="default" size={size === 'small' ? 'small' : 'medium'} onClick={close}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            size={size === 'small' ? 'small' : 'medium'}
            onClick={() => {
              void onConfirm?.();
              close();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      )}
    </DialogShell>
  );
}
