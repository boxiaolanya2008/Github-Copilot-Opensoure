import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './buttonClasses';

export const DIALOG_BACKDROP_CLASS = 'fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)] transition-none';
export const DIALOG_TRANSITION_CLASS = 'transition-none outline-none';
export const DIALOG_PANEL_CLASS = 'rounded-large surface-overlay text-default';

let cachedPortalRoot: HTMLElement | null = null;

export function getPortalRoot(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedPortalRoot?.isConnected) return cachedPortalRoot;
  const existing = document.getElementById('portal-root');
  if (existing) {
    cachedPortalRoot = existing;
    return existing;
  }
  const created = document.createElement('div');
  created.id = 'portal-root';
  document.body.appendChild(created);
  cachedPortalRoot = created;
  return created;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface DialogShellProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  role?: 'dialog' | 'alertdialog';
  className?: string;
  labelledBy?: string;
  describedBy?: string;
  windowDialogPosition?: string;
  dialogLayer?: boolean;
  hideBackdrop?: boolean;
  focusTrap?: boolean;
  children: ReactNode;
}

export function DialogShell({
  open,
  onOpenChange,
  role = 'dialog',
  className,
  labelledBy,
  describedBy,
  windowDialogPosition = 'center',
  dialogLayer = false,
  hideBackdrop = false,
  focusTrap = true,
  children,
}: DialogShellProps) {
  const popupRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const popup = popupRef.current;
    if (popup) {
      const focusable = popup.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (focusable ?? popup).focus({ preventScroll: true });
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onOpenChangeRef.current?.(false);
        return;
      }
      if (event.key !== 'Tab' || !focusTrap) return;
      const container = popupRef.current;
      if (!container) return;
      const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true',
      );
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const previous = previousFocusRef.current;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, focusTrap]);

  if (!open) return null;
  const container = getPortalRoot();
  if (!container) return null;

  const content = (
    <>
      {!hideBackdrop && (
        <div
          data-window-backdrop=""
          role="presentation"
          className={DIALOG_BACKDROP_CLASS}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onOpenChange?.(false);
          }}
        />
      )}
      <div
        ref={popupRef}
        role={role}
        tabIndex={-1}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        data-window-dialog-position={windowDialogPosition}
        data-f6-focus-trap={dialogLayer ? undefined : ''}
        className={cx(DIALOG_TRANSITION_CLASS, className)}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </>
  );

  return createPortal(dialogLayer ? <div data-dialog-layer="">{content}</div> : content, container);
}
