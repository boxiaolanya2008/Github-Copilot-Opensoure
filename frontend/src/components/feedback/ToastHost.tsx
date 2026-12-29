import type { ToastItem } from '@shared/domain/notifications';
import { cx } from '../../lib/utils';
import { dismissToast, useNotificationStore } from '../../stores/notificationStore';
import './feedback.css';

const TONE_GLYPH: Record<ToastItem['tone'], string> = {
  info: 'i',
  success: '✓',
  warning: '!',
  error: '✕',
  loading: '…',
};

function ToastCard({ toast }: { toast: ToastItem }) {
  return (
    <div className={cx('toast-item', `toast-item--${toast.tone}`)} role={toast.tone === 'error' ? 'alert' : 'status'}>
      <span className="toast-icon" aria-hidden="true">
        {TONE_GLYPH[toast.tone]}
      </span>
      <div className="toast-content">
        <div className="toast-title">{toast.title}</div>
        {toast.description ? <div className="toast-description">{toast.description}</div> : null}
        {toast.action ? (
          <div className="toast-actions">
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.action?.onClick();
                dismissToast(toast.id);
              }}
            >
              {toast.action.label}
            </button>
          </div>
        ) : null}
      </div>
      <button
        type="button"
        className="toast-close"
        aria-label="Close toast"
        onClick={() => dismissToast(toast.id)}
      >
        ×
      </button>
    </div>
  );
}

export function ToastHost() {
  const toasts = useNotificationStore((state) => state.toasts);
  const assertiveToasts = toasts.filter((toast) => toast.tone === 'error');
  const politeToasts = toasts.filter((toast) => toast.tone !== 'error');

  return (
    <div className="toast-host">
      <div
        className="toast-region toast-region--assertive"
        aria-live="assertive"
        aria-atomic="false"
        aria-relevant="additions text"
        aria-label="Alerts"
      >
        {assertiveToasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} />
        ))}
      </div>
      <div
        className="toast-region toast-region--polite"
        aria-live="polite"
        aria-atomic="false"
        aria-relevant="additions text"
        aria-label="Notifications"
      >
        {politeToasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} />
        ))}
      </div>
    </div>
  );
}

export default ToastHost;
