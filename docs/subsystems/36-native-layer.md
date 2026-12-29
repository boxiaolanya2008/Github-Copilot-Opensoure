# S36 — Native Desktop Simulation Layer

Browser-compatible simulation of the GitHub Copilot desktop (Tauri) environment: clipboard, external URLs, file
dialogs, window title/zoom/visibility, and desktop UI utility hooks.

## Files

| File | Responsibility |
|---|---|
| `frontend/src/lib/native.ts` | Runtime detection, `invokeTauri` bridge or local simulation, clipboard, external URLs, dialogs, app version, window title, zoom, window activity, resize scheduler, hooks, small utilities |
| `frontend/src/features/window/index.tsx` | Feature barrel; imports `window.css` and exports `TitleBar`, `ZoomControls`, `WindowChrome` |
| `frontend/src/features/window/TitleBar.tsx` | Custom title bar: badge, title, subtitle, zoom controls |
| `frontend/src/features/window/ZoomControls.tsx` | Zoom out / percent-reset / zoom in buttons bound to `useZoom` |
| `frontend/src/features/window/WindowChrome.tsx` | Page chrome wrapper: title bar, title sync via `setWindowTitle`, zoom hotkey installation |
| `frontend/src/features/window/window.css` | Window chrome styles built on shared CSS tokens |
| `frontend/src/features/window/README.md` | Module README |
| `backend/src/commands/native.ts` | RPC commands: `app.getVersion`, `window.setTitle`, `updates.checkMock`, `clipboard.persist` |
| `docs/research/36-native-layer.md` | Source-asset mapping and behaviour extraction report |

## Frontend API (`frontend/src/lib/native.ts`)

### Runtime bridge
- `isDesktopRuntime()` / `isTauri` — true when `window.__TAURI_INTERNALS__` is present.
- `invokeTauri<T>(command, args?)` — calls `window.__TAURI_INTERNALS__.invoke` when present, otherwise the local
  simulation. Unknown commands resolve to `null`.
- `getCurrentWindowLabel()`, `convertFileSrc(path, protocol?)`.

### Clipboard
- `copyText(text, { signal?, isCurrent?, sensitive? })` → `Promise<boolean>`; native → `navigator.clipboard` →
  `execCommand('copy')` fallback.
- `readText()` → `Promise<string | null>`; `readClipboardContent()` → `Promise<{ text, html } | null>`;
  `writeClipboardHtml(html, text)`.
- `copyTextWithToast(text, options)` and `copyLinkWithToast(url, label)` show toasts through `uiStore.pushToast`.
- `useCopyToClipboard(options?)` → `{ copied, copyToClipboard }` (1500 ms reset, screen-reader announcement).

### External URLs
- `isSafeExternalUrl(url)` — http/https only, non-empty host, no control chars/whitespace/`"`, no percent-encoded host.
- `openExternalUrl(url)` → `Promise<boolean>`; `openExternalUrlStrict(url)` throws on unsafe or blocked URLs.

### Dialogs and file manager
- `openFileDialog(options)` — desktop bridge or hidden `<input type="file">`; resolves `NativeDialogFile | null`, or an
  array when `multiple: true`.
- `saveFileDialog(options)` — desktop bridge, `showSaveFilePicker`, or `prompt` fallback.
- `revealInFileManager(path)`, `getFileManagerLabel()`.

### App and window
- `APP_NAME = 'GitHub Copilot'`, `APP_VERSION = '1.8.0'`.
- `getAppVersion()`, `getWindowTitle()`, `setWindowTitle(title)`, `useAppVersion()`, `useWindowTitle(title)`.

### Zoom
- Constants: `ZOOM_STEPS`, `MIN_ZOOM = 0.75`, `MAX_ZOOM = 2`, `DEFAULT_ZOOM = 1`, `ZOOM_CHANGE_EVENT = 'app-zoom-change'`,
  `ZOOM_STORAGE_KEY = 'copilot-rebuild.appearanceZoom'`.
- `getZoom()`, `setZoom(level, { persist?, force? })`, `zoomIn()`, `zoomOut()`, `resetZoom()`,
  `initializeAppZoom()`, `subscribeZoom(listener)`.
- Pure helpers: `clampZoom`, `snapZoomLevel`, `getNextZoomLevel`, `getPreviousZoomLevel`, `getTrafficLightPadding`.
- Hotkeys: `matchZoomHotkey(event)`, `installZoomHotkeys(target?)`, `useAppZoomHotkeys(enabled?)`.
- React: `useZoom()` → `{ zoom, canZoomIn, canZoomOut, zoomIn, zoomOut, resetZoom, setZoom }`.

### Activity and resize
- `isDocumentVisible()`, `isWindowFocused()`, `subscribeWindowFocusAndVisibility(listener)`, `useWindowFocus()`,
  `useWindowVisibility()`, `usePageActive(callback, intervalMs?, { enabled?, requireFocus? })`.
- `createResizeScheduler(callback, { settleMs? })` → `{ schedule, cancel }`.

### Focus and visibility
- `isElementVisible(element)`, `useElementVisibility(refOrElement, options?)`, `getFocusableElements(container)`,
  `isFocusableTarget(element)`, `useFocusedElementRecord(ref, selector?)`,
  `useFocusTrap(ref, active, { initialFocusRef?, restoreFocus?, onEscape? })`, `useOnClickOutside(ref, handler, enabled?)`.

### Hotkeys and input helpers
- `useHotkey(combo | combo[], handler, { enabled?, preventDefault?, stopPropagation?, target?, allowInEditable? })`.
  Combos support `mod`, `ctrl`, `meta`/`cmd`, `shift`, `alt`, letters, digits, named keys (`escape`, `enter`, `space`,
  arrows), `+`/`minus` and `plus` aliases.

### Utilities and hooks
- `clamp(value, min?, max?)`, `downloadBlob(blob, filename)`, `debounce(callback, waitMs, options?)`
  (`cancel`/`flush`), `useDebounce(callback, waitMs, options?)`, `useDebouncedValue(value, delayMs)` /
  `useDebounceValue`, `useStableValueBySignature(value, signature)`, `useStableValue(value, signature?)`,
  `useDelayedVisibility(visible, { delay?, minDuration? })`.
- `getCaretRangeFromPoint(x, y)`, `toLogicalPointerPosition(position, pixelRatio?, zoomLevel?)`, `releaseListener(fn)`,
  `expandRangeWithIndex(range, index)`, `combineRangeExpanders(expanders)`.

## Backend RPC (`backend/src/commands/native.ts`)

| Method | Params | Result |
|---|---|---|
| `app.getVersion` | none | `{ name, version, platform, arch, runtime: 'node', currentVersion, latestVersion }` |
| `window.setTitle` | `{ title: string }` | `{ title, clientId, updatedAt }`; rejects empty titles with `BAD_REQUEST`; broadcasts `window.titleChanged` |
| `updates.checkMock` | `{ channel?: 'stable' \| 'beta' \| 'nightly' }` | `{ available: false, currentVersion, latestVersion, channel, checkedAt }` |
| `clipboard.persist` | `{ text: string, html?: string \| null }` | `{ saved: true, length, hasHtml, savedAt }`; validates text and 2,000,000-char limit |

The module is auto-registered by `backend/src/index.ts` through the `commands/` directory loader and exports
`registerCommands(registry, deps)`. `deps` is not required.

## UI components

- `ZoomControls`: `role="group"` with zoom-out, percentage/reset, zoom-in buttons. Disabled at 75%/200%.
- `TitleBar`: badge (e.g. dev instance label), title, subtitle, spacer, optional `ZoomControls`.
- `WindowChrome`: wraps children, applies platform class (`window-chrome--macos|windows|linux`), sets document/window
  title from the `title` prop and installs zoom hotkeys while mounted.

## Dependencies and constraints

- Only `react`, existing `stores/uiStore`, `components/feedback/announcer`, and `lib/utils` are imported.
- Does not modify `lib/transport.ts` or stores.
- No external packages added.
- Zoom applies CSS `zoom` and `--zoom-level` to `<html>`; this matches Chromium/WebView behavior and degrades to no-op
  in environments without `document`.
- Native dialogs/windows rely on optional Tauri commands; in a plain browser they use DOM simulations.
