import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export type ToastTone = 'info' | 'success' | 'warning' | 'error' | 'danger';

export interface ToastProps {
  id?: string;
  tone?: ToastTone;
  title?: ReactNode;
  message?: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  duration?: number;
  className?: string;
}

export function Toast({ tone = 'info', title, message, action, onClose, closeLabel = 'Dismiss notification', duration = 5000, className }: ToastProps) {
  const normalizedTone = tone === 'danger' ? 'error' : tone;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!closeRef.current || duration <= 0) return undefined;
    const timer = setTimeout(() => closeRef.current?.(), duration);
    return () => clearTimeout(timer);
  }, [duration]);

  return (
    <div role={normalizedTone === 'error' ? 'alert' : 'status'} className={cx('ui-toast', `ui-toast--${normalizedTone}`, className)}>
      <div className="ui-toast-content">
        {title !== undefined && <div className="ui-toast-title">{title}</div>}
        {message !== undefined && <div className="ui-toast-message">{message}</div>}
      </div>
      {action !== undefined && <div className="ui-toast-action">{action}</div>}
      {onClose && (
        <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-toast-close" aria-label={closeLabel} onClick={onClose}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}

export interface ToastItem extends Omit<ToastProps, 'id' | 'onClose'> {
  id: string;
}

export interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  className?: string;
}

export function ToastStack({ toasts, onDismiss, className }: ToastStackProps) {
  return (
    <div className={cx('ui-toast-stack', className)} aria-live="polite" aria-atomic="false">
      {toasts.map((item) => (
        <Toast key={item.id} {...item} onClose={() => onDismiss(item.id)} />
      ))}
    </div>
  );
}
