import { useEffect } from 'react';
import { NotificationCenter } from './NotificationCenter';
import { ToastHost, type ToastHostProps } from './ToastHost';
import { installNotificationEvents, loadNotifications } from '@/stores/notificationStore';

export interface NotificationsOverlayProps extends ToastHostProps {
  centerOpen?: boolean;
  showCenter?: boolean;
}

export function NotificationsOverlay({ centerOpen, showCenter = true, ...toastHostProps }: NotificationsOverlayProps) {
  useEffect(() => {
    const uninstall = installNotificationEvents();
    void loadNotifications();
    return uninstall;
  }, []);

  return (
    <>
      <ToastHost {...toastHostProps} />
      {showCenter && <NotificationCenter open={centerOpen} />}
    </>
  );
}

export default NotificationsOverlay;
