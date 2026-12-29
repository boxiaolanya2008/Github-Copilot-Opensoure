# T36 Research — Native Desktop Simulation Layer

Source material: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data). This report maps the
desktop/Tauri compatibility assets to the reconstructed frontend module `frontend/src/lib/native.ts`, the window
feature components, and the backend native commands.

## Source inventory

| Asset(s) | Original role | Reconstructed as |
|---|---|---|
| `tauri-compat-SrNRcmqA.js`, `tauri-compat-C4PMOC9T.js` | Runtime guard, dynamic Tauri invoke, app version, window title, external URLs, clipboard read/write, Tauri file dialogs, reveal in file manager, app canvas/session windows, app exit preparation | `isDesktopRuntime`, `invokeTauri`, `getAppVersion`, `setWindowTitle`, `openExternalUrl`, `copyText`/`readText`/`readClipboardContent`/`writeClipboardHtml`, `openFileDialog`, `saveFileDialog`, `revealInFileManager`, `convertFileSrc` |
| `window-B-jN6thU.js`, `window-B7MBnk5J.js`, `windowsCustomTitlebar-*.js` | Tauri window wrapper, custom Windows titlebar sync (`set_windows_custom_titlebar` with zoom/colors) | `getCurrentWindowLabel`, `setWindowTitle`, `detectDesktopPlatform`, `WindowChrome`/`TitleBar`; native custom titlebar call omitted in browser simulation |
| `useZoom-*.js` | Zoom state machine, keyboard shortcuts, native zoom sync, macOS traffic-light padding | `ZOOM_STEPS`, `getZoom`/`setZoom`/`zoomIn`/`zoomOut`/`resetZoom`, `initializeAppZoom`, `matchZoomHotkey`, `installZoomHotkeys`, `useZoom`, `useAppZoomHotkeys` |
| `windowFocusAndVisibility-*.js`, `windowResizing-*.js` | `focus`+`visibilitychange` subscription; resize settle scheduler | `subscribeWindowFocusAndVisibility`, `isWindowFocused`, `isDocumentVisible`, `useWindowFocus`, `useWindowVisibility`, `createResizeScheduler` |
| `dpi-CfJI3agM.js`, `tauriDragDrop-*.js` | Logical/Physical size & position classes; drag-drop point conversion | `toLogicalPointerPosition` |
| `copyAndToast-*.js`, `copyTextWithToast-*.js`, `useCopyToClipboard-*.js` | Copy with toast feedback; 1500 ms copied state | `copyTextWithToast`, `copyLinkWithToast`, `useCopyToClipboard` |
| `downloadBlob-*.js` | `<a download>` object-URL download | `downloadBlob` |
| `openExternalUrlFeedback-*.js` | URL validation, GitHub link parsing, toast feedback | `isSafeExternalUrl`, `openExternalUrl`, `openExternalUrlStrict` (GitHub link parsing helpers belong to link/feedback slices) |
| `devInstanceLabel-*.js` | Normalised dev-instance window badge/title and hue colors | Already reconstructed in `frontend/src/app/startup.ts`; not duplicated |
| `developerBuild-*.js` | Embedded `tauri.conf.json` (product name `GitHub Copilot`, version `1.8.0`) | `APP_NAME`, `APP_VERSION`, backend `NATIVE_APP_NAME`/`NATIVE_APP_VERSION` |
| `installProductionContextMenuBlocker-*.js`, `selectAllGuard-*.js`, `silentDragAccessibility-*.js`, `ReadOnlyTextSelectionContextMenu-*.js`, `textSelectionMenuItems-*.js` | Context-menu guard, select-all menu guard, selection/drag a11y menus | Context-menu blocking lives in `frontend/src/app/domGuards.ts`; menu/selection surfaces belong to UI/chat slices |
| `appUpdate-*.js`, `appDistribution-*.js`, `requestMicrosoftStoreUpdate-*.js` (missing asset) | Update provider, store install flag, update action | Backend `updates.checkMock` only; updater runtime not reconstructed |
| `focusAfterRemoval-*.js`, `focusableTarget-*.js`, `focusPrecedingSectionHeading-*.js`, `redirectLandmarkFocus-*.js`, `useFocusedElementRecord-*.js` | Focus recovery helpers and focus-visible record hook | `isFocusableTarget`, `getFocusableElements`, `useFocusedElementRecord`, `useFocusTrap` |
| `isElementVisible-*.js`, `offscreenSkipping-*.js`, `caretRangeFromPoint-*.js`, `virtualizerRange-*.js` | Visibility checks, feature detection, caret range, virtualizer range expansion | `isElementVisible`, `useElementVisibility`, `getCaretRangeFromPoint`, `expandRangeWithIndex`, `combineRangeExpanders` |
| `clamp-*.js`, `useDebouncedValue-*.js`, `useDebounce-*.js`, `useDelayedVisibility-*.js`, `useStableValueBySignature-*.js`, `usePageActive-*.js`, `tauriUnlisten-*.js` | Small utilities and hooks | `clamp`, `debounce`, `useDebouncedValue`/`useDebounceValue`, `useDebounce`, `useDelayedVisibility`, `useStableValueBySignature`/`useStableValue`, `usePageActive`, `releaseListener` |

`requestMicrosoftStoreUpdate-*` was listed in the brief but does not exist in the extracted asset directory.

## Extracted behaviour and contracts

### Runtime and invocation
- The original `isTauri()` checks for a Tauri internals object on `window`. Reconstructed `isDesktopRuntime()` checks
  `window.__TAURI_INTERNALS__` is an object; `isTauri` is kept as an alias.
- `invokeTauri(command, args)` uses `window.__TAURI_INTERNALS__.invoke` when present. In browser mode it routes to a
  local simulation that handles clipboard text, app version (`plugin:app|version` / `get_app_version`), window title
  (`plugin:window|set_title` / `set_window_title`), external URLs, primary selection, and no-op commands
  (`set_windows_custom_titlebar`, `reveal_item_in_dir`). Unknown commands resolve to `null`.
- Embedded Tauri config: `productName: "GitHub Copilot"`, `version: "1.8.0"`.

### External URLs
- Only `http:`/`https:` URLs are accepted. Validation rejects empty hostnames, ASCII control characters, whitespace,
  `"`, and percent-encoded hostnames (mirrors original `h()`/`ne()`).
- `openExternalUrl` logs and returns `false` for invalid URLs (does not throw); backend rejection messages beginning
  with `Refusing to open ` are swallowed and return `false`.
- `openExternalUrlStrict` throws on invalid URLs and when the browser blocks `window.open`.

### Clipboard
- `copyText(text, options)` order: native `write_clipboard_text` (desktop only) → `navigator.clipboard.writeText` →
  hidden textarea + `document.execCommand('copy')`. Supports `signal`/`isCurrent` cancellation like the original.
- `readText()` order: native `read_clipboard_text` (desktop) → `navigator.clipboard.readText()` → last text written in
  this session.
- `readClipboardContent()` reads `text/plain` and `text/html` via `navigator.clipboard.read()` when available.
- `writeClipboardHtml(html, text)` tries native, then `ClipboardItem`, then plain-text `copyText`.
- `copyTextWithToast` refuses empty text unless `allowEmpty`, pushes success/error toasts through `uiStore.pushToast`,
  and optionally announces via `components/feedback/announcer`.
- `useCopyToClipboard` exposes `{ copied, copyToClipboard }`, resets `copied` after 1500 ms.

### Dialogs and file manager
- In the original, Tauri `open`/`save` return `null` when the user cancels (matched by message
  `operation was cancel(?:ed|led) by the user` or `os error 1223`). Reconstructed desktop paths invoke
  `plugin:dialog|open` / `plugin:dialog|save`.
- Browser simulation of `openFileDialog` uses a hidden `<input type="file">` and returns `NativeDialogFile`
  (`{ path, name, size, type, lastModified, file? }`) or `null`; with `multiple: true` it returns an array.
  `path` prefers Electron-style `File.path`, then `webkitRelativePath`, then `name`.
- Browser `saveFileDialog` prefers `showSaveFilePicker`, otherwise prompts for a file name and returns
  `{ path, name, ... }` or `null`.
- `revealInFileManager` invokes the opener plugin on desktop; in browser mode it shows an informational toast and
  returns `false`.

### Zoom
- Step levels from the original settings store: `[0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]`; clamped to `0.75..2`,
  snapped to the nearest step.
- Original hotkey rules: primary modifier is Cmd on macOS and Ctrl elsewhere; the secondary modifier and Alt are
  rejected; `0` resets to 100%, `+`/`=`/NumpadAdd zooms in, `-`/`_`/NumpadSubtract zooms out. Implemented in
  `matchZoomHotkey`.
- Applied as CSS custom property `--zoom-level` plus CSS `zoom` on `<html>`; on macOS `--traffic-light-padding` is
  `round(86 / zoom)`. Dispatches `app-zoom-change`. Persisted under `copilot-rebuild.appearanceZoom`
  (original settings key: `appearance.zoom`).
- `initializeAppZoom()` restores the stored level and runs automatically on module import in the browser.

### Activity, focus, and hooks
- `windowFocusAndVisibility` listens to `focus` and document `visibilitychange`; the reconstruction also listens to
  `blur` so focus state stays accurate.
- `usePageActive(callback, intervalMs, { enabled, requireFocus = true })`: active when visible and (optionally)
  focused; invokes the callback on inactive→active transition and on an interval while active (matching the original
  ref-initialised `wasActive` semantics: no immediate call on initial mount when already active).
- `isElementVisible` uses `checkVisibility({ checkVisibilityCSS: true })` when available, otherwise computed
  `visibility` and `getClientRects().length`.
- `isFocusableTarget` rejects disabled, `aria-disabled="true"`, and elements inside `[inert]`, `[aria-hidden="true"]`,
  `[hidden]`.
- `useDebounce(callback, waitMs, { leading, trailing, maxWaitMs, onChangeBehavior = 'flush' })` mirrors the source
  debounce hook; `debounced.cancel()`/`debounced.flush()` are available.
- `useDelayedVisibility` supports show delay and minimum visible duration (tooltip-style behaviour).
- `getCaretRangeFromPoint` uses `caretRangeFromPoint` then `caretPositionFromPoint` fallback.
- `releaseListener` prevents double unlisten and swallows rejected unlisten promises (from `tauriUnlisten`).
- `expandRangeWithIndex`/`combineRangeExpanders` mirror `virtualizerRange` range enrichment.

## Gaps and boundaries
- The Tauri WebView/Window class wrappers, multi-window app canvas/session windows, app exit preparation handshake, and
  native Windows custom titlebar color sync are not reimplemented; browser simulation has no real multi-window support.
- The updater state machine (`appUpdate-*`) and Microsoft Store update path are replaced by `updates.checkMock`.
- Clipboard image writes and primary-selection writes are not reconstructed (text and HTML only).
- Context-menu blocking and dev-instance labels already exist in `frontend/src/app/domGuards.ts` and
  `frontend/src/app/startup.ts`; this slice deliberately does not duplicate them.
- Duplicate `debounce` exports exist in `lib/utils.ts` (simple version) and `lib/native.ts` (cancel/flush version);
  they are separate modules and do not conflict.
