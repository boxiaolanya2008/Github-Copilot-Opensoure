# Research 22: Notifications, Toasts & Global Overlays

Source of truth: `github-app-no-soure/files/github-exe-extracted/assets/` (minified data only).

## Source chunks inspected

| Chunk | Raw bytes | Role |
|---|---:|---|
| `toast-BBWLHTGc.js` | 5290 | Toast store (`addToast`/`closeToast`/`updateToast`/`promiseToast`), toast React context/hooks, promise-safe toast dispatcher, toast de-duplication, auto-dismiss duration rules, screen-reader announcement queue, toast duration/level prefixes, error "Copy error" action |
| `toast-BipwHaSX.js` | 63 | Re-export of `showToast` |
| `notificationSoundStore-DTV_YM9O.js` | 1302 | Settings-backed sound preference store for keys `notifications.sound.enabled`, `.volume`, `.selected`, `.needsInput`; sound id parser (`builtin:` / `system:` / `custom:`) |
| `notificationSoundKeepAlive-DBf_P0Qw.js` | 962 | Desktop keep-alive bridge (`set_notification_sound_keepalive`) enabled when sound preferences are audible |
| `NotificationsSettingsView-BmEJbpnV.js` | — | Desktop notification reason toggles: assign, mention, review_requested, author, comment, manual, state_change, subscribed, team_mention; permission states `denied` / `not_determined` / `unsupported` |
| `aria-live-BHFRsgns.js` | 670 | Screen-reader live region writer targeting `#js-global-screen-reader-notice` (polite) and `#js-global-screen-reader-notice-assertive`; reads `aria-label` / `innerText`; duplicates append NBSP to force re-announcement |
| `useAnnounce-Cage9cTm.js` | 567 | `useAnnounce(message, { assertive, element, enabled, onceKey })` hook |
| `useAnnounceFilterCount-TcCndhpb.js` | 2116 | Debounced filter count announcements (`No X found` / `1 X found` / `N X found`), 300 ms platform / 1500 ms screen-reader delay |
| `alert-dialog-AxaDpZZH.js` | 3431 | Centered alert dialog, width variants small 384 / medium 448 / large 512 / xlarge 720 / xxlarge 1024, title/description/actions slots |
| `confirmation-dialog-DbKtTZZn.js` | 4004 | Confirmation dialog built on alert dialog, `role="alertdialog"`, center or fullscreen positioning, title/description/actions |
| `DialogDescription-BLtFDFNd.js` | 409 | Description element registered on the dialog context for `aria-describedby` |
| `DontAskAgainCheckbox-QYwLbL_x.js`, `useDontAskAgain-iDz7n_4L.js` | 776 / 300 | "Don't ask again" checkbox state; resets when dialog reopens |
| `PopoverInfoRow-BPcMlHTF.js` | 2205 | Definition-list info rows (`label`/`children`) for popovers |
| `error-state-C1TrJJCN.js` | 1221 | `role="alert"` centered error state with title, description, action button, optional children |
| `empty-state-Dikz8teJ.js` | 3186 | Empty state with small/medium sizes, border/rounded variants, icon, title, description slots |
| `copyAndToast-CxnxkT-8.js`, `copyTextWithToast-ggvoBAgj.js`, `voiceToastActions-BQbgaStT.js` | — | Call sites showing toast usage patterns (copy confirmation, voice feedback) |
| `App-CadoFbyw.js` | — | Global toast provider/live region wiring and `Mark all as read` / notification settings tab entry |

## Behavioral contracts recovered

### Toast queue
- Toast shape: `{ id, type, title, description, data, timeout, onClose, actionProps }`.
- Types and announcement prefixes: `error` → `Error: ` (assertive), `success` → `Success: `, `attention` → `Warning: `, default → none.
- Default durations: loading 5000 ms; error uses accessibility error duration (implemented default 8000 ms); other toasts use announcement duration (implemented default 5000 ms). `0` and `Infinity` mean persistent.
- Identical active toast (`type` + `title` + `description`) is de-duplicated by returning the existing id.
- Error toasts with a copyable flag and no explicit action get an automatic `Copy error` action that copies title, description, details and diagnostics joined by newlines.
- Updating a toast keeps its id and re-renders in place; `promise` toasts start as `loading`, switch to `success` or `error` when settled.
- Toast close button is labelled `Close toast`.
- Clearing all toasts announces `All notifications cleared.` when at least two announced toasts were removed.

### Screen-reader announcements
- Two queues (polite / assertive) with a minimum 1200 ms, maximum 8000 ms, 300 ms-per-word speaking duration.
- Entries whose attached element is disconnected are skipped.
- Announcement writes to the global region; identical consecutive text gets `\u00a0` appended so assistive tech re-announces it.

### Notification sound preferences
- Sound id grammar: `builtin:<name>` (fallback `stop`), `system:<name>`, `custom:<path>`, otherwise treated as `builtin:stop`; `none` disables playback.
- Preferences: enabled boolean, volume clamped to 0..1, selected sound, needs-input sound.

### Dialogs & states
- Alert/confirm dialogs render through a portal, centered (`z-dialog`), `role="alertdialog"`, and divide title / description / body / footer action row.
- Dialog sizes: small 384 px, medium 448 px, large 512 px, xlarge 720 px (source also defines xxlarge 1024 px).
- "Don't ask again" state resets whenever the dialog's open state toggles true.
- Empty state supports small/medium sizes and bordered/flat variants; error state uses `role="alert"` with a primary action.

## Mapping to reconstructed modules

| Source behavior | Reconstructed location |
|---|---|
| Toast store, promise/update/close, dedupe, announcement prefixes | `frontend/src/stores/notificationStore.ts` (`toast`, `useToast`, `addToast`, `updateToast`, `dismissToast`) |
| Live region writer + queue | `frontend/src/components/feedback/announcer.ts`, `useAnnounce.ts` |
| Toast UI with polite/assertive regions | `frontend/src/components/feedback/ToastHost.tsx` |
| Alert dialog / confirmation dialog / don't-ask-again | `frontend/src/components/feedback/AlertDialog.tsx`, `ConfirmDialog.tsx` |
| Error/empty states and error boundary | `frontend/src/components/feedback/ErrorState.tsx`, `EmptyState.tsx`, `ErrorBoundary.tsx` |
| Notification center, page, overlay, list | `frontend/src/features/notifications/NotificationCenter.tsx`, `NotificationsPage.tsx`, `NotificationsOverlay.tsx`, `NotificationList.tsx` |
| Notification RPC + persistence | `backend/src/commands/notifications.ts`, `shared/src/domain/notifications.ts` |
| Sound preference types/helpers | `shared/src/domain/notifications.ts` (`parseNotificationSoundId`, `shouldPlayNotificationSound`, `clampNotificationVolume`) and `notifications.sound.*` keys |

Desktop-only features (native keep-alive invoke, OS notification permission prompt, audio playback) are not reproduced because the reconstructed frontend runs as a browser app; their preference model and parsing rules are preserved for future wiring.
