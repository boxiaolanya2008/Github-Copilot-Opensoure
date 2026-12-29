import { useEffect, useId, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export type DialogSize = 'sm' | 'md' | 'lg' | 'xl';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  actions?: ReactNode;
  size?: DialogSize;
  hideClose?: boolean;
  closeLabel?: string;
  className?: string;
  bodyClassName?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  actions,
  size = 'md',
  hideClose = false,
  closeLabel = 'Close dialog',
  className,
  bodyClassName,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const footerContent = footer ?? actions;

  return (
    <div
      className="ui-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title !== undefined ? titleId : undefined}
        aria-describedby={description !== undefined ? descriptionId : undefined}
        className={cx('ui-dialog', `ui-dialog--${size}`, className)}
      >
        {(title !== undefined || !hideClose) && (
          <div className="ui-dialog-header">
            <div className="ui-dialog-heading">
              {title !== undefined && <div id={titleId} className="ui-dialog-title">{title}</div>}
              {description !== undefined && <div id={descriptionId} className="ui-dialog-description">{description}</div>}
            </div>
            {!hideClose && (
              <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-dialog-close" aria-label={closeLabel} onClick={onClose}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            )}
          </div>
        )}
        <div className={cx('ui-dialog-body', bodyClassName)}>{children}</div>
        {footerContent !== undefined && <div className="ui-dialog-footer">{footerContent}</div>}
      </div>
    </div>
  );
}
