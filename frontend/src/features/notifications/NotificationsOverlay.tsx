import { ToastHost } from '../../components/feedback';
import { NotificationCenter } from './NotificationCenter';
import './notifications.css';

export function NotificationsOverlay() {
  return (
    <>
      <div className="notifications-overlay-anchor">
        <NotificationCenter />
      </div>
      <ToastHost />
    </>
  );
}

export default NotificationsOverlay;
