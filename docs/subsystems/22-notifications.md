# Subsystem 22: Notifications, Toasts & Feedback Overlays

## Scope

- Shared domain contracts for notifications, toasts, and notification sound preferences.
- Backend RPC commands backed by SQLite table `notifications`.
- Frontend notification store, toast API, notification bell/panel, notifications page, and reusable feedback components (alert dialog, confirm dialog, empty/error states, error boundary, screen-reader announcements).

## File map

| Area | Files |
|---|---|
| Shared types | `shared/src/domain/notifications.ts` |
| Backend commands | `backend/src/commands/notifications.ts` (auto-loaded by `backend/src/index.ts`) |
| Frontend store | `frontend/src/stores/notificationStore.ts` |
| Notifications feature | `frontend/src/features/notifications/NotificationCenter.tsx`, `NotificationList.tsx`, `NotificationsPage.tsx`, `NotificationsOverlay.tsx`, `notifications.css`, `index.ts` |
| Feedback components | `frontend/src/components/feedback/AlertDialog.tsx`, `ConfirmDialog.tsx`, `ErrorBoundary.tsx`, `ErrorState.tsx`, `EmptyState.tsx`, `ToastHost.tsx`, `announcer.ts`, `useAnnounce.ts`, `feedback.css`, `index.ts` |
| Research | `docs/research/22-notifications.md` |

## Data model

Table `notifications` (created in `backend/src/db.ts`):

```sql
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  kind TEXT,
  title TEXT,
  body TEXT,
  read INTEGER DEFAULT 0,
  created_at TEXT
)
```

API shape `AppNotification`: `{ id, kind, title, body, read: boolean, createdAt: string }`.

Allowed kinds: `info`, `success`, `warning`, `error`, `mention`, `assignment`, `review_requested`, `comment`, `system`.

When the table is empty, the command module inserts three demo notifications (two unread, one read) so the UI has content on first run.

## RPC contract

All commands are registered through `registerCommands(registry, { db })` in `backend/src/commands/notifications.ts`.

| Method | Params | Result | Notes |
|---|---|---|---|
| `notifications.list` | `{ unreadOnly?: boolean }` | `{ items: AppNotification[], unreadCount: number }` | Sorted newest first (`created_at DESC, rowid DESC`) |
| `notifications.push` | `{ kind?: NotificationKind, title: string, body?: string }` | `AppNotification` | Empty title → `BAD_REQUEST`; invalid kind → `BAD_REQUEST`; broadcasts `notifications.created` with the created item |
| `notifications.markRead` | `{ id: string }` | `AppNotification` | Missing id → `NOT_FOUND`; idempotent for already-read items |
| `notifications.markAllRead` | none | `{ updated: number, unreadCount: number }` | Marks every unread row read |
| `notifications.dismiss` | `{ id: string }` | `{ dismissed: true, unreadCount: number }` | Missing id → `NOT_FOUND` |

Event `notifications.created` carries the full `AppNotification` payload.

## Frontend store

`frontend/src/stores/notificationStore.ts` exports:

- `notificationStore` / `useNotificationStore(selector)` — state `{ toasts, notifications, unreadCount, loading, error, sound }`.
- `toast` and `useToast()` — callable toast API:
  - `toast({ title, description?, tone?, timeout?, action?, onClose?, announce?, id? })`
  - `toast.success(title, options)`, `toast.error(...)`, `toast.info(...)`, `toast.warning(...)`, `toast.loading(...)`
  - `toast.promise(promise, { loading, success, error })`
  - `toast.update(id, updates)`, `toast.dismiss(id?)`, `toast.clear()`
- Toast behavior: identical `tone + title + description` toasts are de-duplicated; default timeouts are 8000 ms for errors and 5000 ms for other tones (loading 5000 ms, `timeout: 0`/non-finite is persistent); errors are announced assertively, success/warning politely via the announcer.
- Notification actions: `fetchNotifications(params?)`, `pushNotification(params)`, `markNotificationRead(id)`, `markAllNotificationsRead()`, `dismissNotification(id)`, `receiveNotification(item)`, `clearNotificationError()`.
- Sync: `startNotificationSync()` subscribes to `notifications.created` and refreshes on transport reconnect; returns an idempotent cleanup. Components call it in `useEffect`.
- Sound preferences: `updateNotificationSoundPreferences(patch)`, persisted to `localStorage['copilot-rebuild.notificationSound']`; helpers `parseNotificationSoundId`, `shouldPlayNotificationSound`, `clampNotificationVolume` live in shared.

## Components

### Feedback (`frontend/src/components/feedback`)

- `ToastHost` — renders toasts in fixed bottom-right stack with separate `aria-live="assertive"` (errors) and polite regions, action button, and `Close toast` button.
- `AlertDialog` — portal-rendered modal with `role="alertdialog"`, `aria-modal`, labelled title/description, Escape/backdrop close, focus trap, focus restore, sizes `small | medium | large | xlarge`.
- `ConfirmDialog` — built on `AlertDialog`; props `open`, `title`, `description`, `confirmLabel`, `cancelLabel`, `tone: 'default' | 'danger'`, `loading`, `showDontAskAgain`, `onDontAskAgainChange`, `onConfirm` (sync or async), `onCancel`. Async confirm shows a pending state; checkbox state resets each time the dialog opens.
- `ErrorBoundary` — class boundary with default retry UI or custom `fallback(error, reset)`.
- `EmptyState` — icon, title, description, action slot, `size: 'small' | 'medium'`, `bordered`.
- `ErrorState` — `role="alert"` state with title, description, action button, custom children.
- `announce`, `announceWithKey`, `clearAnnouncements`, `getAnnouncementQueueLength`, `getLastAnnouncement`, `useAnnounce` — accessible live-region queue targeting `#js-global-screen-reader-notice` / `#js-global-screen-reader-notice-assertive`, creating visually hidden regions if the shell does not provide them.

### Notifications feature (`frontend/src/features/notifications`)

- `NotificationCenter` — bell button with unread badge and popover panel (`role="dialog"`); lists notifications, click unread item to mark read, per-item dismiss, `Mark all as read`, `Refresh`, error banner with dismiss. Closes on outside click / Escape.
- `NotificationList` — shared item list renderer with kind dot, title, body, relative time (`timeAgo`), dismiss button.
- `NotificationsPage` — full-page list with All/Unread filter tabs, refresh, mark-all-read, empty and loading states. Not bound to a route by this slice; route integration belongs to the routing owner.
- `NotificationsOverlay` — mounts `<ToastHost />` plus a fixed top-right `<NotificationCenter />` anchor. Exported from `frontend/src/features/notifications/index.ts`.

## App shell integration

`frontend/src/App.tsx` is owned by the shell slice and was not modified. To activate the overlay, the shell owner adds:

```tsx
import { NotificationsOverlay } from './features/notifications';

<div className="shell-root">
  {/* existing sidebar, main */}
  <NotificationsOverlay />
</div>
```

Alternative placements:

- `<ToastHost />` at the shell root for global toasts.
- `<NotificationCenter />` inside `.shell-topbar` for a topbar-aligned bell button (the overlay anchor is positioned fixed under the topbar at `top: 6px; right: 16px`).

`ErrorBoundary` and feedback components are available from `frontend/src/components/feedback/index.ts` for any route or panel.

## Verification

- `shared`: `npx tsc --noEmit` — no errors from `domain/notifications.ts`.
- `backend`: `npx tsc --noEmit` — no errors from `commands/notifications.ts`; runtime smoke test against `openDatabase(':memory:')` verified seeding, list/unreadOnly, push broadcast, markRead, markAllRead, dismiss, `BAD_REQUEST` and `NOT_FOUND` paths.
- `frontend`: `npx tsc --noEmit` — no errors from `stores/notificationStore.ts`, `features/notifications/**`, `components/feedback/**`; store smoke test verified toast add/dedupe/update/dismiss/promise/clear and notification receive dedupe.
