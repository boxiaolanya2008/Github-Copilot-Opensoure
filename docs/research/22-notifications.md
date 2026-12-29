# 22 — Notifications, toasts, and global feedback layers (research)

Source: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only bundle data).

## Source slices

| Chunk | Contents observed |
|---|---|
| `toast-BBWLHTGc.js` | Toast context/provider, manager (`add`/`close`/`update`/`promise`), `showToast` entry, `useToastManager`, announcement queue, tone prefixes, durations, detail collapsing, dedupe |
| `toast-BipwHaSX.js` | Re-export `showToast` (`t as showToast`) |
| `notificationSoundStore-DTV_YM9O.js` | Sound preferences (`notifications.sound.enabled`, `.volume`, `.selected`, `.needsInput`), volume clamp `[0,1]`, `parseNotificationSound` (`system:`, `custom:`, `builtin:` → default `builtin:stop`) |
| `notificationSoundKeepAlive-DBf_P0Qw.js` | Keep-alive decision `(enabled !== false) && (selected !== 'none' \|\| needsInput !== 'none')`, Tauri `set_notification_sound_keepalive` |
| `aria-live-BHFRsgns.js` | Screen reader regions `#js-global-screen-reader-notice` / `#js-global-screen-reader-notice-assertive`, `Copied to clipboard`, `Error: `, element text read via `aria-label \|\| innerText` |
| `useAnnounce-Cage9cTm.js` | `useAnnounce(message, { assertive, element, enabled, onceKey })` |
| `useAnnounceFilterCount-TcCndhpb.js` | Debounced result-count announcer (`No X found` / `1 X found` / `N Xs found`, 300ms / 1500ms platform debounce) |
| `alert-dialog-AxaDpZZH.js` | Alert dialog root/popup/title/description/action primitives, width variants |
| `confirmation-dialog-DbKtTZZn.js` | Confirmation dialog (`role="alertdialog"`), title/description/footer/action, `center` and `fullscreen` positions |
| `dialog-backdrop-bKv1Sglq.js` | Dialog root/portal/backdrop/popup/close/title primitives, `#portal-root`, backdrop class |
| `DialogDescription-BLtFDFNd.js` | Description element registering `descriptionElementId` |
| `error-state-C1TrJJCN.js` | `role="alert"` error state layout |
| `empty-state-Dikz8teJ.js` | Empty state cva variants (size/border/roundedTop/roundedBottom + compound `pb`) |
| `PopoverInfoRow-BPcMlHTF.js` | `dl` info row grid (`grid-cols-[6.5rem_1fr]`, compact, responsive, wrap, tone) |
| `DontAskAgainCheckbox-QYwLbL_x.js` | "Don't ask again" checkbox row (`mt-2 text-muted`, checkbox `mt-1`, label `font-normal text-muted`) |
| `useDontAskAgain-iDz7n_4L.js` | Reset `dontAskAgain` state when reset key changes |
| `copyAndToast-CxnxkT-8.js` | `"<type> link copied"` / `"Failed to copy <type> link"` + `"Clipboard access was denied."` |
| `copyTextWithToast-ggvoBAgj.js` | `"Copied"`, `"Copy failed"`, `"Couldn't copy to clipboard."` |
| `voiceToastActions-BQbgaStT.js` | `"Could not open System Settings"`, `"Open Voice settings"`, `"Open System Settings"` |
| `NotificationsSettingsView-BmEJbpnV.js` | Settings view for notification reasons (`assign`, `mention`, `review_requested`, `author`, `comment`, `manual`, `state_change`, `subscribed`, `team_mention`) and permission warnings |
| `App-CadoFbyw.js` (slice around `PU=nte({base`) | Toast stack renderer (`JU`): viewport, toast root classes, icons, action buttons, "View details" button, details dialog strings |
| `button-KaFvIeLA.js` + `tooltip-C0RqIly-.js` | Button class sets (variants/sizes) used by dialog and toast actions |

## Extracted classes (verbatim)

Toast viewport:
`fixed right-4 bottom-4 flex w-[320px] max-w-[90vw] flex-col gap-2 outline-none z-toast-stack`,
with `<ul className="m-0 list-none p-0">`, `aria-live="off"`.

Toast root base (`PU`):
`[--gap:0.75rem] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))] absolute right-0 bottom-0 left-auto z-[calc(var(--z-index-toast-stack)-var(--toast-index))] mr-0 w-full origin-bottom transform-[...] rounded-large surface-floating bg-clip-padding p-3 text-body-ui leading-body-ui select-none shadow-[var(--shadow-floating-border-medium)] focus-visible:outline-accent-emphasis focus-visible:outline-2 focus-visible:-outline-offset-1 after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-[''] data-ending-style:opacity-0 data-expanded:transform-[...] data-limited:opacity-0 data-starting-style:transform-[translateY(150%)] ... h-(--height) data-expanded:h-(--toast-height) [transition:transform_0.5s_cubic-bezier(0.22,1,0.36,1),opacity_0.5s,height_0.15s]`

Toast variants (by `data-type`):
- success: `data-[type=success]:text-success`
- error: `data-[type=error]:text-danger`
- attention: `data-[type=attention]:text-attention`
- loading: `data-[type=loading]:opacity-80`

Toast parts:
- title: `m-0 line-clamp-2 break-words pr-6 text-body-ui leading-body-ui font-semibold`
- description: `mt-0.5 break-words text-body-ui leading-body-ui text-muted` + `line-clamp-1..6|none`
- close button: `absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-medium border-none bg-transparent cursor-pointer text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-borderColor-accent-emphasis`
- inner wrapper: `transition-opacity duration-250 data-behind:pointer-events-none data-behind:opacity-0 data-expanded:pointer-events-auto data-expanded:opacity-100`
- body row: `flex items-start gap-2`, content `min-w-0 flex-1`, actions `mt-2 flex flex-wrap gap-1.5`, badge `ml-1 inline-flex items-center rounded-medium bg-accent-muted px-1.5 py-px text-caption font-mono text-accent`
- details block: `line-clamp-2 whitespace-pre-wrap break-words text-body-ui leading-body-ui text-muted`

Alert dialog popup:
`fixed pixel-center z-dialog max-w-[calc(100vw-3rem)] rounded-large surface-overlay text-default transition-none outline-none p-5 flex flex-col gap-2` + width
`w-[384px]` (small, default) / `w-[448px]` (medium) / `w-[512px]` (large) / `w-[720px]` (xlarge) / `w-[1024px]` (xxlarge).
Title: `text-body-ui leading-body-ui font-semibold` for small else `text-title-small font-semibold`.
Description: `text-muted` + `text-body-ui leading-body-ui` (small) or `text-body-medium`.
Footer: `flex justify-end gap-2 pt-2`.

Confirmation dialog popup:
center: `fixed pixel-center z-dialog w-[400px] max-w-[calc(100vw-3rem)] p-5` + `rounded-large surface-overlay text-default` + `transition-none outline-none` + `flex flex-col`;
fullscreen: `fixed inset-0 z-dialog`.
Title: `text-title-small font-semibold` (small: `text-body-ui leading-body-ui font-semibold`).
Description: `mt-2 text-muted [overflow-wrap:anywhere]` + body classes.
Footer: `mt-4 flex justify-end` + `gap-2` (small) / `gap-3`.

Backdrop: `fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)] transition-none` with `data-window-backdrop=""`.
Portal root id: `portal-root`.

Error state:
`div[role=alert].flex flex-1 flex-col items-center overflow-y-auto w-full` >
`div.flex flex-1 flex-col items-center justify-center px-8 text-center w-full min-w-0` >
`div.flex max-w-2xl w-full min-w-0 flex-col items-center overflow-x-hidden` >
`h2.font-semibold text-default text-title-small`,
`p.mt-1.5 text-body-ui text-muted break-words`,
children `div.mt-4 w-full min-w-0`,
action `div.mt-4 flex gap-2`.

Empty state:
`group flex flex-col items-center justify-center w-full col-span-full text-center text-muted`
+ size small `min-h-40 py-6 px-4` / medium `min-h-60 py-8 px-8`
+ border `border border-default` + compound `pb-8` (small) / `pb-10` (medium)
+ roundedTop `rounded-t-large` + roundedBottom `rounded-b-large`; `data-size={size}`.
Icon: `mb-3 text-muted group-data-[size=small]:mb-2`, icon `size-6 group-data-[size=small]:size-5`.
Heading: `font-semibold text-default text-title-small group-data-[size=small]:text-body-medium`.
Description: `mt-1.5 text-muted group-data-[size=small]:mt-1 text-body-ui group-data-[size=small]:text-body-small`.
Actions: `mt-4 flex gap-2 group-data-[size=small]:mt-3 group-data-[size=small]:[&_button]:h-7 group-data-[size=small]:[&_button]:px-2 group-data-[size=small]:[&_button]:text-body-small`.

## Extracted product strings

- Tone announcement prefixes: error `Error: `, success `Success: `, attention `Warning: `, default empty.
- Announcement pacing: 1200ms min, 300ms per word, 8000ms max.
- `All notifications cleared.`
- Toast close: `Close notification: <title>` / `Close`.
- Details dialog: `Error details`, `Notification details`,
  `Complete diagnostic output for error: <title>`, `Complete details for notification: <title>`,
  `Complete diagnostic output.`, `Complete notification details.`,
  `No diagnostic output was captured.`, `No notification details are available.`,
  `Copy error`, `Copy details`, `Copied`, `View details`.
- Toast copy strings: `Copy error`, `Could not open System Settings`,
  `Open your system microphone settings manually and allow GitHub to access your microphone.`,
  `Open Voice settings`, `Open System Settings`.
- Clipboard strings: `Copied`, `Copy failed`, `Couldn't copy to clipboard.`,
  `<type> link copied`, `Failed to copy <type> link`, `Clipboard access was denied.`
- Empty state default strings are provided by callers; the component has no built-in copy.

## Toast provider behavior observed

- Toast ids: `${prefix}-<random4>-<counter>`.
- Default limit 3 visible toasts; default timeout 5s (provider prop), loading default 5s.
- Error toast duration from accessibility preference (`accessibility.errorToastDurationMs`) falling back to announcement duration
  (`accessibility.announcementToastDurationMs`); explicit `timeout` combined with `Math.max` unless `0`/`Infinity` forces `0`.
- New toasts are prepended. Timers pause while hovered/focused/expanded and resume on leave.
- `type === 'loading'` toasts get no auto-dismiss timer.
- Default dedupe: an existing toast with the same `title` and `type` is reused (no duplicate added).
- Announcements: non-error toasts are suppressed before onboarding completion; error toasts always announce (unless `announce: false`).
- Error toasts with a `details`/`details` source expose "View details"; errors with copyable diagnostic and no action get a `Copy error` action.
- Actions close the toast unless `keepOpenOnAction` (or copy action).

## Notes on reconstruction additions

The original desktop bundle has toasts + dialog primitives but no sidebar notification-center surface; the
backend contract for this reconstruction requires persisted notifications with list/push/mark-read/dismiss RPCs.
`NotificationCenter` is therefore built from the original surface/list utility classes (`surface-overlay rounded-large`,
`border-default`, `text-body-ui`, `bg-control-transparent-selected`, `bg-accent-muted`) and reuses `EmptyState`.

## T24 verification

Checked `toast-BBWLHTGc.js`, `notificationSoundStore-DTV_YM9O.js`, `aria-live-BHFRsgns.js`, `useAnnounce-Cage9cTm.js`,
`alert-dialog-AxaDpZZH.js`, `confirmation-dialog-DbKtTZZn.js`, `copyAndToast-CxnxkT-8.js`, `copyTextWithToast-ggvoBAgj.js`,
`NotificationsSettingsView-BmEJbpnV.js`, `voiceToastActions-BQbgaStT.js`, `error-state-C1TrJJCN.js`, `empty-state-Dikz8teJ.js`
and `tooltip-C0RqIly-.js` against `shared/src/domain/notifications.ts`, `stores/notificationStore.ts`,
`features/notifications/**` and `backend/src/commands/notifications.ts`. All product strings and the toast viewport /
root class sets already matched; the only gap was the sound-preference save failure, which now logs
`Failed to save notification sound preference` like the bundle. Tooltip chunk classes are consumed by
`components/feedback/**` (owned by T30) and were not touched.
