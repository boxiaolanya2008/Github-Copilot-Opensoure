# Subsystem 22 — Notifications, toasts, and global feedback layers

## Purpose

Provides the app-wide toast queue, screen-reader live announcements, live GitHub notification threads (RPC + broadcast,
with local read/dismiss overlay in SQLite kv), and the shared feedback primitives (alert dialog, confirmation dialog,
error state, error boundary, empty state).

## Files

| Path | Role |
|---|---|
| `shared/src/domain/notifications.ts` | Command/event constants (`notifications_list`, `notifications_mark_read`, `notifications_mark_all_read`, `notifications_dismiss`; `notifications_marked_read`, `notification_dismissed`), tones, timeouts, announcement prefixes, sound preference keys/parsing, notification record and RPC param/result types |
| `backend/src/commands/notifications.ts` | `registerCommands` — live GitHub notifications (`getGithubClient` → `GET /notifications?all=true`); no demo seed, no local persistence of records; local `kv['notifications.localState']` tracks read/dismissed thread ids; mark-read calls `PATCH /notifications/threads/{id}` or `PUT /notifications`; dismiss marks read on GitHub and records dismissal locally; broadcasts `notifications_marked_read` / `notification_dismissed` |
| `frontend/src/stores/notificationStore.ts` | `createStore`-based state: toast queue (prepend, dedupe, timers with pause/resume, max limit, loading no-timer), `showToast`/`closeToast`/`updateToast`/`promiseToast`, `useToast`, GitHub notification list/unread count/signedIn/error/loading, RPC wrappers, server-event subscription, notification center open state, sound preferences persisted to `localStorage` |
| `frontend/src/features/notifications/ToastHost.tsx` | Original toast stack markup and classes; type icons; action/copy/secondary buttons; "View details" diagnostic dialog (`Error details` / `Notification details`); close button `data-toast-close` |
| `frontend/src/features/notifications/NotificationCenter.tsx` | Real GitHub notification list panel: unread badge, "Mark all as read", click-to-open (marks read then opens the issue/PR/repo URL externally via `openExternalUrl`), per-item dismiss, error state with Retry, signed-out empty state with "Connect GitHub" (`/settings?section=account`), signed-in empty state "No notifications" |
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
| `notifications_list` | `{ includeDismissed?: boolean, limit?: number, unreadOnly?: boolean }` | `{ notifications: NotificationRecord[], unreadCount: number, signedIn: boolean, error?: string }` |
| `notifications_mark_read` | `{ ids?: string[], all?: boolean }` | `{ markedIds: string[], unreadCount: number, signedIn: boolean, error?: string }` |
| `notifications_mark_all_read` | `{}` | same as `notifications_mark_read` with `all: true` |
| `notifications_dismiss` | `{ id: string }` | `{ dismissedId: string, unreadCount: number, signedIn: boolean, error?: string }` |

`notifications_list` calls GitHub `GET /notifications?all=true&per_page=50` with the active account token.
Without a token/account it returns `{ notifications: [], unreadCount: 0, signedIn: false }` (no error thrown).
GitHub failures (rate limit, network, 5xx) return `signedIn: true` with `error` set and an empty list; a 401 returns
`signedIn: false` plus `error`. Local telemetry-style event records are never mixed into the list.
`notifications_mark_read` calls `PATCH /notifications/threads/{threadId}` per id, or `PUT /notifications` with
`{ last_read_at }` for `all`; read thread ids are also recorded in `kv['notifications.localState']`.
`notifications_dismiss` calls `PATCH /notifications/threads/{threadId}` (404 tolerated) and records the thread id in
the local dismissed map; dismissed threads are hidden unless `includeDismissed: true`.
Invalid params throw errors with `code = 'invalid_params'`; mutating without an active token throws `code = 'github_unauthorized'`.
Mutations broadcast flat events: `{ type: 'notifications_marked_read', ids, unreadCount }`,
`{ type: 'notification_dismissed', id, unreadCount }`.

### NotificationRecord

`{ id: 'github:<threadId>', threadId, title, description?, type: default|success|error|attention|loading, category, source: 'github', repository?, reason?, subjectKind?, actionLabel?, actionTarget?, read, dismissed, createdAt, updatedAt?, readAt? }`.
`description` is `<reason label> · <owner/repo>`; `actionTarget` is the derived GitHub web URL (PR, issue, discussion,
commit, workflow run, or repository). Unread count = records with `!read && !dismissed`.

### Frontend API

- `notificationStore` (`toasts`, `toastLimit`, `notifications`, `unreadCount`, `notificationsLoaded`, `notificationsLoading`, `signedIn`, `error`, `centerOpen`, `sound`).
- `showToast(options)`, `closeToast(id?)`, `updateToast(id, updates)`, `promiseToast(promise, options)`, `useToast()`.
- `loadNotifications`, `markNotificationsRead`, `dismissNotification`, `installNotificationEvents`.
- `setNotificationCenterOpen`, `toggleNotificationCenter`, `useNotificationUnreadCount`, `useNotifications`, `useNotificationsSignedIn`, `useNotificationsError`, `useNotificationsLoading`.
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
- T24: bundle copy / class audit found notifications, toast, announcement, dialog and sound modules aligned; sound
  preference persistence failures now log `Failed to save notification sound preference` (matching
  `notificationSoundStore-DTV_YM9O.js`) instead of being swallowed.
