# Notifications Feature

UI for server-backed notifications (`notifications.*` RPC) and the notification bell.

- `NotificationCenter.tsx` — bell button with unread badge and popover panel (mark read, dismiss, mark all read, refresh).
- `NotificationList.tsx` — shared notification list rows.
- `NotificationsPage.tsx` — full-page notification list with All/Unread filters.
- `NotificationsOverlay.tsx` — mounts `ToastHost` and the bell anchor; add it inside the app shell to enable toasts and the bell.
- `notifications.css` — feature styles.
- `index.ts` — barrel exporting components and the notification store helpers.

See `docs/subsystems/22-notifications.md` for contracts and shell integration.
