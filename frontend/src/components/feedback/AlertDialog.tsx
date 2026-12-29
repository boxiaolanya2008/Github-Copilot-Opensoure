import { useId, type ReactNode } from 'react';
import { cx } from './buttonClasses';
import { DIALOG_PANEL_CLASS, DIALOG_TRANSITION_CLASS, DialogShell } from './dialogShell';

export type AlertDialogWidth = 'small' | 'medium' | 'large' | 'xlarge' | 'xxlarge';

export const ALERT_DIALOG_WIDTH_CLASS: Record<AlertDialogWidth, string> = {
  small: 'w-[384px]',
  medium: 'w-[448px]',
  large: 'w-[512px]',
  xlarge: 'w-[720px]',
  xxlarge: 'w-[1024px]',
};

export interface AlertDialogProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  width?: AlertDialogWidth;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  hideBackdrop?: boolean;
}

export function alertDialogPopupClassName(width: AlertDialogWidth, className?: string): string {
  return cx(
    'fixed pixel-center z-dialog max-w-[calc(100vw-3rem)]',
    DIALOG_PANEL_CLASS,
    DIALOG_TRANSITION_CLASS,
    'p-5 flex flex-col gap-2',
    ALERT_DIALOG_WIDTH_CLASS[width],
    className,
  );
}

export function alertDialogTitleClassName(width: AlertDialogWidth, className?: string): string {
  return cx(width === 'small' ? 'text-body-ui leading-body-ui font-semibold' : 'text-title-small font-semibold', className);
}

export function alertDialogDescriptionClassName(width: AlertDialogWidth, className?: string): string {
  return cx('text-muted', width === 'small' ? 'text-body-ui leading-body-ui' : 'text-body-medium', className);
}

export function AlertDialog({
  open,
  onOpenChange,
  width = 'small',
  title,
  description,
  children,
  footer,
  className,
  hideBackdrop,
}: AlertDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      role="alertdialog"
      windowDialogPosition="center"
      dialogLayer
      hideBackdrop={hideBackdrop}
      className={alertDialogPopupClassName(width, className)}
      labelledBy={title ? titleId : undefined}
      describedBy={description ? descriptionId : undefined}
    >
      {title && (
        <h2 id={titleId} className={alertDialogTitleClassName(width)}>
          {title}
        </h2>
      )}
      {description && (
        <p id={descriptionId} className={alertDialogDescriptionClassName(width)}>
          {description}
        </p>
      )}
      {children}
      {footer && <div className="flex justify-end gap-2 pt-2">{footer}</div>}
    </DialogShell>
  );
}
