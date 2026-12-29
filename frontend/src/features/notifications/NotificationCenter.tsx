import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { NotificationRecord } from '@shared/domain/notifications';
import { Button } from '@/components/feedback/Button';
import { EmptyState } from '@/components/feedback/EmptyState';
import { cx } from '@/components/feedback/buttonClasses';
import { openExternalUrl } from '@/lib/native';
import {
  dismissNotification,
  loadNotifications,
  markNotificationsRead,
  setNotificationCenterOpen,
  showToast,
  useNotificationCenterOpen,
  useNotificationUnreadCount,
  useNotifications,
  useNotificationsError,
  useNotificationsLoading,
  useNotificationsSignedIn,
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
  busy: boolean;
  onOpen: (notification: NotificationRecord) => void;
  onDismiss: (id: string) => void;
}

function NotificationRow({ notification, busy, onOpen, onDismiss }: NotificationRowProps) {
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
        role="button"
        tabIndex={0}
        className={cx(
          'flex cursor-pointer items-start gap-2 px-3 py-2',
          !notification.read && 'bg-control-transparent-selected',
          busy && 'opacity-60',
        )}
        data-read={notification.read ? 'true' : 'false'}
        data-type={notification.type}
        data-reason={notification.reason ?? ''}
        data-subject-kind={notification.subjectKind ?? 'other'}
        onClick={() => onOpen(notification)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onOpen(notification);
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
            {notification.actionLabel && notification.actionTarget && (
              <Button
                size="small"
                variant="invisible"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen(notification);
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
          disabled={busy}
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
  const navigate = useNavigate();
  const storeOpen = useNotificationCenterOpen();
  const open = openProp ?? storeOpen;
  const notifications = useNotifications();
  const unreadCount = useNotificationUnreadCount();
  const signedIn = useNotificationsSignedIn();
  const error = useNotificationsError();
  const loading = useNotificationsLoading();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    if (open) void loadNotifications();
  }, [open]);

  if (!open) return null;

  const requestClose = () => {
    if (onClose) onClose();
    else setNotificationCenterOpen(false);
  };

  const openNotification = async (notification: NotificationRecord) => {
    if (busyId) return;
    setBusyId(notification.id);
    try {
      if (!notification.read) {
        const result = await markNotificationsRead({ ids: [notification.id] });
        if (!result || result.error) {
          showToast({
            type: 'error',
            title: "Couldn't mark notification as read",
            description: result?.error ?? 'The GitHub request failed.',
          });
          return;
        }
      }
      if (!notification.actionTarget) return;
      if (notification.actionTarget.startsWith('/')) {
        navigate(notification.actionTarget);
      } else {
        await openExternalUrl(notification.actionTarget);
      }
    } finally {
      setBusyId(null);
    }
  };

  const dismiss = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      const result = await dismissNotification(id);
      if (!result || result.error) {
        showToast({
          type: 'error',
          title: "Couldn't dismiss notification",
          description: result?.error ?? 'The GitHub request failed.',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      const result = await markNotificationsRead({ all: true });
      if (!result || result.error) {
        showToast({
          type: 'error',
          title: "Couldn't mark notifications as read",
          description: result?.error ?? 'The GitHub request failed.',
        });
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const renderBody = () => {
    if (signedIn === false) {
      return (
        <EmptyState
          size="small"
          border={false}
          roundedTop={false}
          roundedBottom={false}
          title="Connect your GitHub account"
          description="Sign in to GitHub to see your notifications."
          actions={
            <Button size="small" variant="primary" onClick={() => navigate('/settings?section=account')}>
              Connect GitHub
            </Button>
          }
        />
      );
    }
    if (error) {
      return (
        <EmptyState
          size="small"
          border={false}
          roundedTop={false}
          roundedBottom={false}
          title="Couldn't load notifications"
          description={error}
          actions={
            <Button size="small" onClick={() => void loadNotifications()}>
              Retry
            </Button>
          }
        />
      );
    }
    if ((loading || signedIn === null) && notifications.length === 0) {
      return (
        <EmptyState
          size="small"
          border={false}
          roundedTop={false}
          roundedBottom={false}
          title="Loading notifications…"
        />
      );
    }
    if (notifications.length === 0) {
      return (
        <EmptyState
          size="small"
          border={false}
          roundedTop={false}
          roundedBottom={false}
          title="No notifications"
          description="You're all caught up."
        />
      );
    }
    return (
      <ul className="m-0 max-h-96 list-none overflow-y-auto p-0">
        {notifications.map((notification) => (
          <NotificationRow
            key={notification.id}
            notification={notification}
            busy={busyId === notification.id}
            onOpen={(entry) => void openNotification(entry)}
            onDismiss={(id) => void dismiss(id)}
          />
        ))}
      </ul>
    );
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
          {signedIn !== false && unreadCount > 0 && (
            <span className="inline-flex items-center rounded-medium bg-accent-muted px-1.5 py-px text-caption font-mono text-accent">
              {unreadCount}
            </span>
          )}
        </h2>
        <div className="flex items-center gap-1">
          {signedIn !== false && unreadCount > 0 && (
            <Button size="small" variant="invisible" disabled={markingAll} onClick={() => void markAllRead()}>
              Mark all as read
            </Button>
          )}
          <button type="button" className={CENTER_CLOSE_BUTTON_CLASS} aria-label="Close" onClick={requestClose}>
            <CenterCloseIcon />
          </button>
        </div>
      </header>
      {renderBody()}
    </div>
  );
}
