import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { IconButton } from './Spinner';
import { Button } from './Button';

export type DialogWidth = 'small' | 'medium' | 'large' | 'xlarge' | 'xxlarge';
export type DialogHeight = 'small' | 'medium' | 'large' | 'xlarge' | 'auto';
export type DialogPosition = 'center' | 'left' | 'right' | 'bottom' | 'fullscreen' | 'inset';

const DIALOG_SURFACE =
  'z-dialog transition-none outline-none rounded-large surface-overlay text-default shadow-[var(--shadow-floating-border-medium)] flex flex-col overflow-hidden';

const DIALOG_WIDTHS: Record<DialogWidth, string> = {
  small: 'w-[296px]',
  medium: 'w-[320px]',
  large: 'w-[480px]',
  xlarge: 'w-[640px]',
  xxlarge: 'w-[1024px]',
};

const DIALOG_HEIGHTS: Record<DialogHeight, string> = {
  small: 'h-[296px]',
  medium: 'h-[420px]',
  large: 'h-[480px]',
  xlarge: 'h-[560px]',
  auto: 'h-auto',
};

const DIALOG_POSITIONS: Record<DialogPosition, string> = {
  center: 'fixed pixel-center max-w-[calc(100vw-3rem)] max-h-[calc(100dvh-3rem)]',
  left: 'fixed top-0 left-0 h-full max-w-[calc(100vw-4rem)] w-[320px] rounded-l-none border-y-0! border-l-0!',
  right: 'fixed top-0 right-0 h-full max-w-[calc(100vw-4rem)] w-[320px] rounded-r-none border-y-0! border-r-0!',
  bottom: 'fixed right-0 bottom-0 left-0 max-h-[80vh] max-w-full w-full rounded-t-large rounded-b-none border-x-0! border-b-0!',
  fullscreen: 'fixed inset-0 size-full rounded-none border-0! w-full! h-[calc(100%-var(--window-content-top-inset,0px))]!',
  inset: 'fixed w-auto! h-auto!',
};

const DIALOG_BACKDROP =
  'fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)] transition-none data-starting-style:opacity-0 data-ending-style:opacity-0';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  titleVisuallyHidden?: boolean;
  width?: DialogWidth;
  height?: DialogHeight;
  position?: DialogPosition;
  size?: 'default' | 'small';
  padding?: 'normal' | 'compact' | 'none';
  children?: ReactNode;
  footer?: ReactNode;
  footerAlign?: 'start' | 'end' | 'between';
  showCloseButton?: boolean;
  closeOnBackdrop?: boolean;
  className?: string;
  bodyClassName?: string;
  initialFocusRef?: React.RefObject<HTMLElement>;
  'aria-label'?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  subtitle,
  titleVisuallyHidden = false,
  width = 'large',
  height = 'auto',
  position = 'center',
  size = 'default',
  padding = 'normal',
  children,
  footer,
  footerAlign = 'end',
  showCloseButton = true,
  closeOnBackdrop = true,
  className,
  bodyClassName,
  initialFocusRef,
  ...aria
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onOpenChangeRef.current(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    const focusTarget = initialFocusRef?.current ?? panelRef.current;
    focusTarget?.focus({ preventScroll: true });
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, initialFocusRef]);

  if (!open || typeof document === 'undefined') return null;

  const isSmall = size === 'small';
  const headerClass = cn(
    'shrink-0 border-b border-muted',
    'flex justify-between',
    isSmall ? 'min-h-10 py-1.5 pr-1.5 pl-4' : 'min-h-12 py-2 pr-2 pl-4.5',
    subtitle ? 'items-start' : 'items-center',
  );
  const bodyClass = cn(
    'flex-1 overflow-y-auto',
    padding === 'normal' ? (isSmall ? 'p-4' : 'p-5') : padding === 'compact' ? 'p-2' : '',
    isSmall && 'text-body-ui leading-body-ui',
    bodyClassName,
  );
  const footerClass = cn(
    'flex shrink-0 border-t border-muted',
    isSmall ? 'gap-2 px-3 py-3' : 'gap-3 px-5 py-4',
    footerAlign === 'start' && 'justify-start',
    footerAlign === 'end' && 'justify-end',
    footerAlign === 'between' && 'justify-between',
  );

  return createPortal(
    <div className="fixed inset-0 z-dialog">
      {closeOnBackdrop ? (
        <div
          data-window-backdrop=""
          className={DIALOG_BACKDROP}
          role="presentation"
          onClick={() => onOpenChange(false)}
        />
      ) : null}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={aria['aria-label']}
        tabIndex={-1}
        data-window-dialog-position={position}
        className={cn(DIALOG_SURFACE, DIALOG_POSITIONS[position], DIALOG_WIDTHS[width], DIALOG_HEIGHTS[height], className)}
      >
        {title !== undefined ? (
          <div className={headerClass}>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    isSmall ? 'text-body-ui leading-body-ui font-semibold' : 'text-body-medium font-semibold',
                    titleVisuallyHidden && 'sr-only',
                  )}
                >
                  {title}
                </span>
              </div>
              {subtitle ? <p className="text-body-small text-muted">{subtitle}</p> : null}
            </div>
            {showCloseButton ? (
              <IconButton
                aria-label="Close dialog"
                variant="invisible"
                size={isSmall ? 'small' : 'medium'}
                icon={
                  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                  </svg>
                }
                onClick={() => onOpenChange(false)}
              />
            ) : null}
          </div>
        ) : null}
        <div className={bodyClass}>{children}</div>
        {footer ? (
          <div className={footerClass}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void;
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      width="medium"
      showCloseButton={false}
      footer={
        <>
          <Button variant="default" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            disabled={loading}
            onClick={() => {
              onConfirm?.();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
