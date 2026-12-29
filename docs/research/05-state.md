# Research 05 — State layer and global stores

Source scope: `github-app-no-soure/files/github-exe-extracted/assets/`

- `stores-core-B9-ANKEp.js` (55 KB)
- `store-BUnuLOjE.js` (421 KB)
- `store-CSRdhg3H.js`, `immer-DVzSOhz4.js`, `schemas-MgEdzpKQ.js`
- `core-CuZVhgoJ.js`, `core-BIgeUJ1q.js`, `event-bT9ixKH3.js`, `event-D4ipcCYP.js`, `window-B-jN6thU.js`, `window-B7MBnk5J.js`
- all 45 `*Store-*.js` chunks plus the named stores embedded in `useWebSocketTransport-B_zITPWP.js`

All files were treated as read-only data.

## 1. Chunk contents

### `stores-core-B9-ANKEp.js`

Contains, in order:

1. A React 19 bundle (`react.transitional.element`, `useSyncExternalStore`, `useActionState`).
2. A zustand-5-style store core (`createStore`/`create`): state is a plain object, `setState(partial | updater)`,
   `getState`, `getInitialState`, `subscribe` returning an unsubscribe thunk, and React binding
   `useStore(api, selector)` built on `useSyncExternalStore` with `getServerSnapshot = getInitialState`.
3. Three zustand middlewares:
   - `devtools` (Redux DevTools bridge, tracks action names via `api.setState` call stack).
   - `subscribeWithSelector` (adds `subscribe(selector, listener, { equalityFn, fireImmediately })`).
   - `persist` (JSON storage adapter, `{ state, version }` envelope, `name`, `version`, `partialize`, `merge`,
     `migrate`, `onRehydrateStorage`, `skipHydration`, `rehydrate()`, `hasHydrated()`).
4. A performance watchdog/telemetry sampler: RAF frame-gap sampling, event-loop lag via `setInterval`,
   `PerformanceObserver` long tasks, WebSocket byte/type counters, React Profiler timings, store-action counters
   keyed by action label. Example stored metric: `{ receivedCount, receivedEstimatedBytes, topReceivedTypes, ... }`.
5. Browser-preview launch config: sessionStorage keys `copilot:browser-websocket-port`,
   `copilot:browser-websocket-token`, `copilot:browser-websocket-url`, opt-in flag
   `copilot:browser-preview-explicit-opt-in`, query params `ws_port`, `ws_token`, `ws_url`,
   `copilot_browser_preview=1`, `copilot_onboarding=complete`. Tauri environment detection
   (`window.__TAURI_INTERNALS__`) disables browser preview by default.
6. PR storage snapshot validators: schema-versioned snapshots fenced by `backendInstanceId`,
   `storeBackendIncarnation`, `frontendStorageSessionId`, launch-gate fields and `prIdentityFenceToken`.
   Malformed snapshots throw `ChecksStorageBootstrapError` rather than hydrating.

### `store-BUnuLOjE.js`

The settings persistence engine:

- Settings are addressed by dotted names (`appearance.theme.mode`, `appearance.theme.name`, `appearance.theme.image`,
  `appearance.theme.highContrast`, `appearance.theme.colorVisionProfile`, `accessibility.pointerOnHover`, ...).
- The durable localStorage record is a revisioned map (`{ revision, updatedAt, rows }`) with per-setting rows
  carrying schema validation, defaults and scopes.
- Writes are validated (name regex, 64 KB max serialized value, UTC millisecond `updatedAt`, revision check) and
  drained in batches; `store-CSRdhg3H.js` re-exports the drain entry point as `drainSettingsWrites`.
- Older single-value localStorage keys are migrated with versioned decoders (`minVersion`, `fallbackKey`).
- Sync patches (`{ kind, set, unset, replace }`) from other windows are applied sorted by revision. Cross-window
  coordination relies on localStorage + `navigator.locks` where available.
- Various zod schemas (from `schemas-MgEdzpKQ.js`) validate app settings such as reasoning visibility flags,
  keep-awake durations (`5s`..`30m` + `Indefinite`), sound preferences, terminal fonts, etc.

### Supporting chunks

| Chunk | Role |
|---|---|
| `immer-DVzSOhz4.js` | immer `produce`/`setAutoFreeze` for nested immutable updates in large feature stores. |
| `schemas-MgEdzpKQ.js` | zod schema library + domain schemas. |
| `event-bT9ixKH3.js`, `event-D4ipcCYP.js` | Tauri v2 event plugin wrapper (`listen`, `once`, `emit`, `emitTo`, `TauriEvent`). |
| `window-B-jN6thU.js`, `window-B7MBnk5J.js` | Tauri v2 window API (`logical/physical position & size`, `Window`, `currentMonitor`, `getAllWindows`). |
| `core-CuZVhgoJ.js`, `core-BIgeUJ1q.js` | Tauri invoke/channel/plugin-listener/convertFileSrc bridge. |

The Tauri chunks represent the desktop shell IPC; the web reconstruction replaces them with browser APIs and the
WebSocket RPC transport, so they are not ported into the state layer.

## 2. Store patterns observed

### Pattern A — named global store with colocated actions

Stores in the main bundle and the `*Store-*.js` chunks are created with a zustand `create` wrapper that accepts a
debug name, e.g. `create('ShellUiStore')((set, get) => ({ ...state, actions }))`. Actions live on the state object and
call `set(partial)` or `set((state) => ({ ... }))`. No-op updates return `{}` or the previous state so subscribers are
not notified.

Representative stores:

| Store | Key state |
|---|---|
| `ShellUiStore` | `isSidebarCollapsed` (init from `?sidebar=collapsed`), `isPanelPresentMode`, `isFullscreen`, `isAppWindowActive`, `viewHeaderTone`, `showQuickOpen` and quick-open intent fields (`quickOpenIntent`, `quickOpenInitialValue`, `quickOpenFileRepository`, `quickOpenCanvasTarget`, ...), `showKeyboardShortcuts`, `showAbout`, `showCredits`, `showLicenseNotices`, `showPerformanceReport`, `showSessionUsage`, `keyboardShortcutsContexts`, `paletteIntents`. Side effects: `data-fullscreen` attribute on `<html>`, `data-visual-refresh` feature attribute. |
| `SidebarStore` | persisted: `workspaceViewMode`, `workspaceSortMode`, `statusFilters`, `pullRequestFilters`, `environmentFilters`, `sourceFilters`, `detailFields`, `expandedRepositoryGroups`, `collapsedExplicitGroupIds`, `quickChatsAnchor`, `collapsedSidebarSectionIds`, `hiddenNavItems`, `showCanvasesSection`, `pinnedWorkspaceIds`, `agentOrder`, `primaryProjectId`, `canvasOrder`, `cliSessionDaysToShow`. Versioned (`version` up to 32) with full `migrate`, `merge` and `onRehydrateStorage` reconciliation against server pin state. |
| `RightPanelStore` | per-workspace maps: `openByWorkspace`, `tabByWorkspace`, `previewTabByWorkspace`, `previewPreviousTabByWorkspace`, `splitRatio`, `splitConfigByWorkspace`, `openFileTabsByWorkspace`, plus navigation overrides for project overview/automation. |
| `ThemeStore` | `activeTone`, `activeTerminalTone`, `previewingTheme`, `previewImage`, `recentThemes` (cap 3), `codeFontScale`, `uiFontScale`, `cssResolveTick`. Writes through the settings store (`appearance.theme.*`), not its own localStorage key. |
| `NavigationStore` | `history` (cap 50), `cursor`, `isNavigatingHistory`, `browserHistoryIndex`; `push`, `replace`, `goBack`, `goForward`, `goToIndex`, `navigationComplete`, `recordBrowserHistoryIndex`. |
| `OnboardingStore` (`onboardingStore-D0c5WrQK.js`) | persisted key `copilot-onboarding`, `version: 2`, `hasCompletedOnboarding`, `completeOnboarding`, `resetOnboarding`, migrate resets older versions. |
| `RecentItemsStore` (`recentItemsStore-Bsp4cucf.js`) | persisted key `recent-items`, `version: 1`, `entries` keyed `${kind}:${key}` capped at 50, `recordOpen`, `remove`, `clear(kind?)`. |
| `WindowOverlayStore` (`windowOverlayStore-vm98mNk4.js`) | `backdropCount` ref-counted by `useLayoutEffect`, drives overlay styling. |
| `SessionInboxStore` (`sessionInboxStore-34lQR2Z5.js`) | transient presentation queue keyed by session (`presentations`, `resolvedItems`, `reportedRunIds`). |
| `FeatureFlagStore` chunk (`featureFlagStore-Bfx7NE1N.js`) | exposes `useOnboardingStore`-like GitHub store slice: repos/orgs caches, request-id guards, lookup generations, search state (`startRepoRequest`, `setRepoResults` ignoring stale request ids, `failRepoRequest`, ...). |
| `KeybindingsStore` (`keybindingsStore-CNX6V6q-.js`) | reads/writes overrides through the settings engine (`write('keybindings', { set, unset })`), selectors derive effective bindings (`getOverrides`, `set`, `steal`, `clear`, `reset`, `resetAll`, `replaceAll`). |

### Pattern B — persistence middleware

`persist` from `stores-core` is configured per store:

```js
create(initializer, {
  name,            // localStorage key
  version,         // integer schema version
  storage,         // JSON storage adapter (localStorage by default)
  partialize,      // pick durable fields (never transient UI flags)
  merge,           // reconcile persisted payload with current defaults
  migrate,         // upgrade older payloads; missing migrate => discard
  onRehydrateStorage, // post-hydration side effects (e.g. reconcileExplicitGroupIds)
})
```

The stored envelope is `{ state, version }`; hydration runs synchronously at store creation unless
`skipHydration` is set. Writes happen inside the wrapped `setState`.

### Pattern C — settings-backed stores

Larger preference stores (theme, keybindings, developer settings, fonts, terminal settings) do not persist with
`persist`; they push patches to the settings store:

- theme: `T.setMany({ set: { 'appearance.theme.name': ..., 'appearance.theme.mode': ..., 'appearance.theme.highContrast': ..., 'appearance.theme.colorVisionProfile': ..., 'appearance.theme.colorMode': ... } })`
- keybindings: `write('keybindings', { set, unset, replace })`
- settings writes are revisioned and synced across windows; oversized or invalid values are rejected.

### Pattern D — selectors and cross-store subscriptions

- React components call `useStore(store, selector)` with primitive or stable selectors; object selections use a
  shallow equality helper.
- Cross-store reactions use `store.subscribe(...)` outside React (`custom` subscription API in
  `NavigationStore` compares selected arrays).
- Request-guard fields (`...RequestId`, `...Generation`, `lookupGenerations`) are common in async slices: a
  response only applies if its request id still matches the latest.
- Derived helpers are plain selector functions (`selectThemePreference`, `isSidebarCollapsed`, ...).

## 3. Mapping to the reconstruction

The reconstruction keeps the same behavioral contracts but uses an explicit, lightweight hand-written layer in
`frontend/src/lib/store.ts` (no runtime dependency on zustand internals, though `zustand` remains declared in
`frontend/package.json` for compatibility):

| Source concept | Reconstruction |
|---|---|
| zustand `createStore` + `useStore` | `createStore(initialOrInitializer, options)` with `getState/getInitialState/setState(patch, replace?)/subscribe/reset`; `useStore` uses `useSyncExternalStore` with a ref-cached selector snapshot and `equalityFn` (default `Object.is`) plus exported `shallowEqual`. |
| colocated actions via `set`/`get` | initializer form `createStore<T>((set, get) => ({ ...state, ...actions }))`; action functions stay on state so selectors like `useAppStore((s) => s.loadBootstrap)` work. |
| `persist` middleware | `options.persist`: key prefix `copilot-rebuild.`, `{ state, version }` envelope, `partialize`, `merge`, `migrate`, skip on corrupt JSON or version mismatch without `migrate`, graceful fallback when localStorage is unavailable. |
| cross-window sync | `window` `storage` event listener on the persisted key (disable via `syncAcrossWindows: false`); theme preference also listened through its raw key. |
| `subscribeWithSelector` | `subscribe(listener)` receives `(state, previous)`; component-side equality via `useStore(store, selector, equalityFn)` and `createStoreHook`. |
| request-id guarded async slices | `runAsyncTask(task, observers)` + `errorMessage(error)` + `AsyncSnapshot<T>` helpers; `appStore.loadBootstrap` dedupes concurrent loads via an in-flight promise. |
| `ShellUiStore` + `ThemeStore` + onboarding | Split into `appStore` (bootstrap, transport connection, theme preference/resolved theme + DOM `data-theme`, sidebar collapse, onboarding flag mirror) and `uiStore` (command palette, quick open, right panel tab/width/open, mobile sidebar drawer, active dialog, toast queue). |
| localStorage keys | `copilot-rebuild.onboarded` (boolean string), `copilot-rebuild.theme` (raw `system|light|dark` for baseline `App.tsx` compatibility), `copilot-rebuild.app` (`{ sidebarCollapsed }`), `copilot-rebuild.ui` (`{ rightPanelTab, rightPanelWidth }`). |
| settings-backed preferences | Bootstrap settings `settings['appearance.theme.mode']` is adopted on first bootstrap when no explicit local theme exists; remaining settings remain owned by the settings subsystem. |

Intentional simplifications:

- No Redux DevTools / watchdog wiring: the reconstruction is a browser dev build; the RPC transport and stores
  stay observable through plain subscriptions.
- Right panel state is global (single panel), not per-workspace maps; workspace-scoped panel state can be layered
  on top by the workspace subsystem if needed.
- Tauri window/event wrappers are not modeled; native window chrome maps to browser document attributes
  (`data-theme`, `data-fullscreen` when added by the shell subsystem).
- The zustand `devtools`/`persist`/`subscribeWithSelector` middlewares are replaced by the single
  `PersistOptions` surface above rather than copied.

## 4. Key source details worth preserving

- Defaults from `ThemeStore`: recent themes capped at 3; mode values `system|light|dark`; color mode derives from
  `mode`, `highContrast`, `colorVisionProfile`.
- `ShellUiStore` initial sidebar collapse comes from `?sidebar=collapsed`; our `appStore` initializes collapsed
  only from persisted state, and the shell subsystem may call `setSidebarCollapsed(true)` when it sees that query
  parameter.
- `OnboardingStore` writes `copilot-rebuild.onboarded` through our `appStore` when bootstrap reports
  `onboarding.completed` or `settings['onboarding.completed']`.
- Toast durations: errors persist longer than informational toasts; `0` means sticky.
