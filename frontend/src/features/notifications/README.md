# features/notifications

Notification and toast surfaces reconstructed from the original bundle:

- `NotificationsOverlay.tsx` — mounts the toast stack (`ToastHost`) and the notification center, subscribes to
  server notification events and loads the notification list.
- `NotificationCenter.tsx` — list of persisted notifications with unread badge, "Mark all as read", per-item
  mark-read and dismissal; empty state via `components/feedback/EmptyState`.
- `ToastHost.tsx` — original Base UI toast stack markup (`fixed right-4 bottom-4 flex w-[320px] max-w-[90vw] flex-col gap-2 outline-none z-toast-stack`),
  toast root classes from `App-*.js` (`rounded-large surface-floating bg-clip-padding p-3 …`), type icons
  (success / error / attention / loading), actions, `View details` diagnostic dialog and close button.
- `ariaLive.ts` — screen reader announcements targeting `#js-global-screen-reader-notice` and
  `#js-global-screen-reader-notice-assertive`, plus `useAnnounce`.

State lives in `frontend/src/stores/notificationStore.ts` (toast queue, timers, notifications, unread count,
sound preferences). Backend commands live in `backend/src/commands/notifications.ts`.
