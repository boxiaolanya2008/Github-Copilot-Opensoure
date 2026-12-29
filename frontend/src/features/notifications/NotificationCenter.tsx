import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '../../components/feedback';
import { cx } from '../../lib/utils';
import {
  clearNotificationError,
  fetchNotifications,
  markAllNotificationsRead,
  startNotificationSync,
  useNotificationStore,
} from '../../stores/notificationStore';
import { NotificationList } from './NotificationList';
import './notifications.css';

export interface NotificationCenterProps {
  className?: string;
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export function NotificationCenter({ className }: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const notifications = useNotificationStore((state) => state.notifications);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const loading = useNotificationStore((state) => state.loading);
  const error = useNotificationStore((state) => state.error);

  useEffect(() => startNotificationSync(), []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && event.target instanceof Node && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const bellLabel = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';

  return (
    <div ref={containerRef} className={cx('notification-center', className)}>
      <button
        type="button"
        className="notification-bell"
        aria-label={bellLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <BellIcon />
        {unreadCount > 0 ? (
          <span className="notification-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <section className="notification-panel" role="dialog" aria-label="Notifications">
          <header className="notification-panel-header">
            <h2 className="notification-panel-title">Notifications</h2>
            <div className="notification-panel-actions">
              <button
                type="button"
                className="ui-btn ui-btn--ghost ui-btn--sm"
                disabled={unreadCount === 0 || loading}
                onClick={() => void markAllNotificationsRead()}
              >
                Mark all as read
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--ghost ui-btn--sm"
                disabled={loading}
                onClick={() => void fetchNotifications()}
              >
                Refresh
              </button>
            </div>
          </header>
          {error ? (
            <div className="notification-error" role="alert">
              <span>{error}</span>
              <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={clearNotificationError}>
                Dismiss
              </button>
            </div>
          ) : null}
          <div className="notification-panel-body">
            {loading && notifications.length === 0 ? (
              <EmptyState size="small" bordered={false} title="Loading notifications…" />
            ) : notifications.length === 0 ? (
              <EmptyState
                size="small"
                bordered={false}
                title="No notifications"
                description="You're all caught up."
              />
            ) : (
              <NotificationList notifications={notifications} />
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default NotificationCenter;
