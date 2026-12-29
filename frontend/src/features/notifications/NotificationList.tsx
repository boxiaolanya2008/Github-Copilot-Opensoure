import type { AppNotification } from '@shared/domain/notifications';
import { cx, timeAgo } from '../../lib/utils';
import { dismissNotification, markNotificationRead } from '../../stores/notificationStore';

export interface NotificationListProps {
  notifications: AppNotification[];
}

export function NotificationList({ notifications }: NotificationListProps) {
  return (
    <ul className="notification-list">
      {notifications.map((item) => (
        <li key={item.id} className={cx('notification-item', !item.read && 'is-unread')}>
          <button
            type="button"
            className="notification-item-main"
            onClick={() => {
              if (!item.read) void markNotificationRead(item.id);
            }}
          >
            <span className={cx('notification-item-kind', `notification-item-kind--${item.kind}`)}>
              <span className="notification-item-dot" aria-hidden="true" />
              {item.kind.replace(/_/g, ' ')}
              {!item.read ? <span className="feedback-sr-only"> unread</span> : null}
            </span>
            <span className="notification-item-title">{item.title}</span>
            {item.body ? <span className="notification-item-body">{item.body}</span> : null}
            <span className="notification-item-time">{timeAgo(item.createdAt)}</span>
          </button>
          <button
            type="button"
            className="notification-item-dismiss"
            aria-label={`Dismiss notification: ${item.title}`}
            onClick={() => void dismissNotification(item.id)}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}
