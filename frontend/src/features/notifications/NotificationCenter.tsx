import { useEffect } from 'react';
import type { NotificationRecord } from '@shared/domain/notifications';
import { Button } from '@/components/feedback/Button';
import { EmptyState } from '@/components/feedback/EmptyState';
import { cx } from '@/components/feedback/buttonClasses';
import {
  dismissNotification,
  loadNotifications,
  markNotificationsRead,
  setNotificationCenterOpen,
  useNotificationCenterOpen,
  useNotificationUnreadCount,
  useNotifications,
} from '@/stores/notificationStore';

export interface NotificationCenterProps {
  open?: boolean;
  onClose?: () => void;
  className?: string;
}

const CENTER_CLOSE_BUTTON_CLASS = [
  'flex size-5 items-center justify-center rounded-medium border-none bg-transparent',
  'cursor-pointer text-muted hover:bg-control-transparent-hover hover:text-default',
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-borderColor-accent-emphasis',
].join(' ');

function formatNotificationTime(createdAt: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString();
}

function CenterCloseIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

interface NotificationRowProps {
  notification: NotificationRecord;
  onMarkRead: (ids: string[]) => void;
  onDismiss: (id: string) => void;
}

function NotificationRow({ notification, onMarkRead, onDismiss }: NotificationRowProps) {
  const toneClass =
    notification.type === 'error'
      ? 'text-danger'
      : notification.type === 'attention'
        ? 'text-attention'
        : notification.type === 'success'
          ? 'text-success'
          : 'text-default';
  return (
    <li className="border-b border-default last:border-b-0">
      <div
        className={cx('flex items-start gap-2 px-3 py-2', !notification.read && 'bg-control-transparent-selected')}
        data-read={notification.read ? 'true' : 'false'}
        data-type={notification.type}
        onClick={() => {
          if (!notification.read) onMarkRead([notification.id]);
        }}
      >
        <span
          className={cx('mt-1.5 size-2 shrink-0 rounded-full', notification.read ? 'bg-transparent' : 'bg-accent')}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 text-left">
          <div className={cx('break-words text-body-ui leading-body-ui font-semibold', toneClass)}>
            {notification.title}
          </div>
          {notification.description && (
            <div className="mt-0.5 break-words text-body-small text-muted">{notification.description}</div>
          )}
          <div className="mt-1 flex items-center gap-2">
            <time className="text-caption text-muted" dateTime={notification.createdAt}>
              {formatNotificationTime(notification.createdAt)}
            </time>
            {notification.actionLabel && (
              <Button
                size="small"
                variant="invisible"
                onClick={(event) => {
                  event.stopPropagation();
                  onMarkRead([notification.id]);
                  if (notification.actionTarget) window.location.assign(notification.actionTarget);
                }}
              >
                {notification.actionLabel}
              </Button>
            )}
          </div>
        </div>
        <button
          type="button"
          className={CENTER_CLOSE_BUTTON_CLASS}
          aria-label="Dismiss notification"
          onClick={(event) => {
            event.stopPropagation();
            onDismiss(notification.id);
          }}
        >
          <CenterCloseIcon />
        </button>
      </div>
    </li>
  );
}

export function NotificationCenter({ open: openProp, onClose, className }: NotificationCenterProps) {
  const storeOpen = useNotificationCenterOpen();
  const open = openProp ?? storeOpen;
  const notifications = useNotifications();
  const unreadCount = useNotificationUnreadCount();

  useEffect(() => {
    if (open) void loadNotifications();
  }, [open]);

  if (!open) return null;

  const requestClose = () => {
    if (onClose) onClose();
    else setNotificationCenterOpen(false);
  };

  return (
    <div
      className={cx(
        'fixed right-4 top-4 z-dialog flex w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-large surface-overlay text-default',
        className,
      )}
      data-notification-center=""
    >
      <header className="flex items-center justify-between gap-2 border-b border-default px-3 py-2">
        <h2 className="m-0 flex items-center gap-2 text-title-small font-semibold text-default">
          Notifications
          {unreadCount > 0 && (
            <span className="inline-flex items-center rounded-medium bg-accent-muted px-1.5 py-px text-caption font-mono text-accent">
              {unreadCount}
            </span>
          )}
        </h2>
        <div className="flex items-center gap-1">
          {unreadCount > 0 && (
            <Button size="small" variant="invisible" onClick={() => void markNotificationsRead({ all: true })}>
              Mark all as read
            </Button>
          )}
          <button type="button" className={CENTER_CLOSE_BUTTON_CLASS} aria-label="Close" onClick={requestClose}>
            <CenterCloseIcon />
          </button>
        </div>
      </header>
      {notifications.length === 0 ? (
        <EmptyState
          size="small"
          border={false}
          roundedTop={false}
          roundedBottom={false}
          title="No notifications"
          description="You're all caught up."
        />
      ) : (
        <ul className="m-0 max-h-96 list-none overflow-y-auto p-0">
          {notifications.map((notification) => (
            <NotificationRow
              key={notification.id}
              notification={notification}
              onMarkRead={(ids) => void markNotificationsRead({ ids })}
              onDismiss={(id) => void dismissNotification(id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
