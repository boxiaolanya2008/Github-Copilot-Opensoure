import { useEffect, useState } from 'react';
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

type NotificationFilter = 'all' | 'unread';

export interface NotificationsPageProps {
  initialFilter?: NotificationFilter;
}

export function NotificationsPage({ initialFilter = 'all' }: NotificationsPageProps) {
  const [filter, setFilter] = useState<NotificationFilter>(initialFilter);
  const notifications = useNotificationStore((state) => state.notifications);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const loading = useNotificationStore((state) => state.loading);
  const error = useNotificationStore((state) => state.error);

  useEffect(() => startNotificationSync(), []);

  const visibleNotifications =
    filter === 'unread' ? notifications.filter((notification) => !notification.read) : notifications;

  return (
    <div className="notifications-page">
      <header className="notifications-page-header">
        <h1 className="notifications-page-title">Notifications</h1>
        <span className="ui-badge ui-badge--accent">{unreadCount} unread</span>
      </header>
      <div className="notifications-page-toolbar">
        <div className="notifications-page-filters" role="tablist" aria-label="Notification filters">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={cx('notifications-page-filter', filter === 'all' && 'is-active')}
            onClick={() => setFilter('all')}
          >
            All
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'unread'}
            className={cx('notifications-page-filter', filter === 'unread' && 'is-active')}
            onClick={() => setFilter('unread')}
          >
            Unread
          </button>
        </div>
        <div className="notifications-page-actions">
          <button
            type="button"
            className="ui-btn ui-btn--ghost ui-btn--sm"
            disabled={loading}
            onClick={() => void fetchNotifications()}
          >
            Refresh
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--primary ui-btn--sm"
            disabled={unreadCount === 0 || loading}
            onClick={() => void markAllNotificationsRead()}
          >
            Mark all as read
          </button>
        </div>
      </div>
      {error ? (
        <div className="notification-error" role="alert">
          <span>{error}</span>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={clearNotificationError}>
            Dismiss
          </button>
        </div>
      ) : null}
      <div className="notifications-page-card">
        {loading && notifications.length === 0 ? (
          <EmptyState title="Loading notifications…" bordered={false} />
        ) : visibleNotifications.length === 0 ? (
          <EmptyState
            title={filter === 'unread' ? 'No unread notifications' : 'No notifications'}
            description={filter === 'unread' ? 'You have read everything here.' : "You're all caught up."}
            bordered={false}
          />
        ) : (
          <NotificationList notifications={visibleNotifications} />
        )}
      </div>
    </div>
  );
}

export default NotificationsPage;
