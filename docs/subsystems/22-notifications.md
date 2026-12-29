# Subsystem 22 — Notifications, toasts, and global feedback layers

## Purpose

Provides the app-wide toast queue, screen-reader live announcements, persisted notifications (RPC + broadcast),
and the shared feedback primitives (alert dialog, confirmation dialog, error state, error boundary, empty state).

## Files

| Path | Role |
|---|---|
| `shared/src/domain/notifications.ts` | Command/event constants (`notifications_list`, `notifications_push`, `notifications_mark_read`, `notifications_dismiss`; `notification_pushed`, `notifications_marked_read`, `notification_dismissed`), tones, timeouts, announcement prefixes, sound preference keys/parsing, notification record and RPC param/result types |
| `backend/src/commands/notifications.ts` | `registerCommands` — SQLite `records` collection `notifications`; seeds 3 demo notifications when empty; list with `includeDismissed`/`limit`; push broadcasts `notification_pushed`; mark-read by `ids`/`all`; dismiss |
| `frontend/src/stores/notificationStore.ts` | `createStore`-based state: toast queue (prepend, dedupe, timers with pause/resume, max limit, loading no-timer), `showToast`/`closeToast`/`updateToast`/`promiseToast`, `useToast`, notification list/unread count, RPC wrappers, server-event subscription, notification center open state, sound preferences persisted to `localStorage` |
| `frontend/src/features/notifications/ToastHost.tsx` | Original toast stack markup and classes; type icons; action/copy/secondary buttons; "View details" diagnostic dialog (`Error details` / `Notification details`); close button `data-toast-close` |
| `frontend/src/features/notifications/NotificationCenter.tsx` | Notification list panel with unread badge, "Mark all as read", per-item mark-read and dismiss; reuses `EmptyState` |
| `frontend/src/features/notifications/NotificationsOverlay.tsx` | Mounts `ToastHost` + `NotificationCenter`; installs server event subscription and loads notifications on mount |
| `frontend/src/features/notifications/ariaLive.ts` | `writeAnnouncement`, `announceElement`, `clearAnnouncement`, `useAnnounce`, custom handler hook; targets `#js-global-screen-reader-notice` and `#js-global-screen-reader-notice-assertive` in `index.html` |
| `frontend/src/features/notifications/index.ts` | Public exports: `NotificationCenter`, `NotificationsOverlay`, `ToastHost`, aria helpers |
| `frontend/src/components/feedback/AlertDialog.tsx` | Alert dialog body (`role="alertdialog"`), widths small–xxlarge, title/description/footer classes |
| `frontend/src/components/feedback/ConfirmDialog.tsx` | Confirmation dialog with `center`/`fullscreen` positions, `size`, `confirmLabel`/`cancelLabel`, optional destructive confirm |
| `frontend/src/components/feedback/ErrorState.tsx`, `ErrorBoundary.tsx` | `role="alert"` error layout and React error boundary with reset |
| `frontend/src/components/feedback/EmptyState.tsx` | Empty state with `size`, `border`, `roundedTop`, `roundedBottom`, icon/heading/description/actions |
| `frontend/src/components/feedback/Button.tsx`, `buttonClasses.ts` | Original button class sets |
| `frontend/src/components/feedback/dialogShell.tsx` | `#portal-root` portal, backdrop, Escape/focus trap/restore |
| `frontend/src/components/feedback/index.ts` | Public exports: `AlertDialog`, `ConfirmDialog`, `ErrorBoundary`, `EmptyState`, `ErrorState`, `Button`, dialog helpers |

## Contracts

### RPC commands

| Command | Params | Result (`data`) |
|---|---|---|
| `notifications_list` | `{ includeDismissed?: boolean, limit?: number }` | `{ notifications: NotificationRecord[], unreadCount: number }` |
| `notifications_push` | `{ title, description?, type?, category?, source?, actionLabel?, actionTarget?, id? }` | `{ notification: NotificationRecord, unreadCount: number }` |
| `notifications_mark_read` | `{ ids?: string[], all?: boolean }` | `{ markedIds: string[], unreadCount: number }` |
| `notifications_dismiss` | `{ id: string }` | `{ dismissedId: string, unreadCount: number }` |

Invalid params throw errors with `code = 'invalid_params'`; dismissing an unknown id throws `code = 'not_found'`.
Pushes and mutations broadcast flat events: `{ type: 'notification_pushed', notification, unreadCount }`,
`{ type: 'notifications_marked_read', ids, unreadCount }`, `{ type: 'notification_dismissed', id, unreadCount }`.

### NotificationRecord

`{ id, title, description?, type: default|success|error|attention|loading, category, source?, actionLabel?, actionTarget?, read, dismissed, createdAt, readAt? }`.
Unread count = records with `!read && !dismissed`.

### Frontend API

- `notificationStore` (`toasts`, `toastLimit`, `notifications`, `unreadCount`, `notificationsLoaded`, `centerOpen`, `sound`).
- `showToast(options)`, `closeToast(id?)`, `updateToast(id, updates)`, `promiseToast(promise, options)`, `useToast()`.
- `loadNotifications`, `pushNotification`, `markNotificationsRead`, `dismissNotification`, `installNotificationEvents`.
- `setNotificationCenterOpen`, `toggleNotificationCenter`, `useNotificationUnreadCount`, `useNotifications`.
- Sound prefs: `setNotificationSoundEnabled`, `setNotificationSoundVolume`, `setNotificationSoundSelected`, `setNotificationSoundNeedsInputSound`, `useNotificationSoundPreferences`.

## Behavior preserved from original

- Toast ids `toast-<rand4>-<seq>`; newest prepended; default visible limit 3; loading toasts never auto-close.
- Duplicate toast (same title, type, description) reuses the existing toast and resets its timeout.
- Timers pause while the stack is hovered or focused and resume on leave/blur.
- Closing transitions through `data-ending-style` before removal.
- Announcements follow tone prefixes and assertive flags (`error` assertive, `success`/`attention` polite).
- Action buttons close the toast unless `keepOpenOnAction`; `View details` pauses the timer (`timeout: 0`) and restores it on close.
- Screen reader regions come from `frontend/index.html` (`js-global-screen-reader-notice`, `js-global-screen-reader-notice-assertive`).

## Verification

- `npx tsc --noEmit -p shared/tsconfig.json` — no errors in `domain/notifications.ts`.
- `npx tsc --noEmit -p backend/tsconfig.json` — no errors in `commands/notifications.ts`.
- `npx tsc --noEmit -p frontend/tsconfig.json` — no errors in `stores/notificationStore.ts`, `features/notifications/**`, `components/feedback/**`.
- CSS utility classes used by the new components were checked against `frontend/src/styles/original/*.css`.
