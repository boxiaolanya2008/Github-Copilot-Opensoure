# Subsystem 05 — State layer (`frontend/src/lib/store.ts`, stores)

Status: implemented. Owner slice: worker-05 (T05). Research: [../research/05-state.md](../research/05-state.md).

## Files

| File | Responsibility |
|---|---|
| `frontend/src/lib/store.ts` | Framework-light store primitives: `createStore` (plain state or actions initializer), `useStore` / `createStoreHook` (React binding with selector cache and equality), `shallowEqual`, `persist` middleware (`PERSIST_KEY_PREFIX = 'copilot-rebuild.'`, versioned envelope, partialize/merge/migrate, cross-window `storage` sync), async helpers (`runAsyncTask`, `errorMessage`, `AsyncSnapshot`, `idleAsyncSnapshot`). |
| `frontend/src/lib/utils.ts` | Shared pure helpers: `cx`, `uid`, `formatBytes`, `timeAgo`, `formatDate`, `formatDateTime`, `truncate`, `pluralize`, `debounce`, `clamp`, `formatDuration`, `formatNumber`, `sleep`, `isEditableTarget`, `hasModifierKey`. |
| `frontend/src/stores/appStore.ts` | Application runtime store: transport connection status, bootstrap data and load lifecycle, theme preference and resolved theme, sidebar collapse. Publishes DOM `data-theme` and `darkModeListeners`. |
| `frontend/src/stores/uiStore.ts` | Transient shell/UI store: command palette, quick open, right panel (open/tab/width), mobile sidebar drawer, active dialog, toast queue. |
| `frontend/src/stores/(future)` | Feature stores (chats, workspaces, PRs, ...) are owned by their subsystem workers; they build on `createStore` / `createStoreHook` / `useStore` from `lib/store.ts`. |

## `createStore`

```ts
const counterStore = createStore<CounterState>(
  (set, get) => ({
    count: 0,
    increment: () => set({ count: get().count + 1 }),
    setCount: (count: number) => set({ count }),
    reset: () => set({ count: 0 }),
  }),
  {
    name: 'CounterStore',
    persist: {
      key: 'counter',
      version: 1,
      partialize: (state) => ({ count: state.count }),
      migrate: (persisted) => persisted as Partial<CounterState>,
    },
  },
);
```

- `createStore(initialObject?, options?)` or `createStore(initializer, options?)`; an object initializer keeps the
  baseline `createStore<AppState>(initial)` call shape.
- `Store<T>` API: `getState()`, `getInitialState()`, `setState(patch, replace?)`, `subscribe(listener)` returning
  an unsubscribe function, `reset()` (restores the pre-hydration initial snapshot).
- `setState` accepts a partial or an updater `(state) => partial | state`; returning the same state object skips
  notification and persistence.
- Listeners receive `(state, previous)` and run after persistence for the current change.

### Persist options

- `key`: stored under `copilot-rebuild.<key>` (an already prefixed key is used as-is).
- `version` + `migrate(payload, oldVersion)`: a payload with another version is migrated; if `migrate` is missing
  the payload is discarded and defaults are kept.
- `partialize(state)`: durable subset; must exclude functions and transient flags. Without it the whole state is
  serialized (functions are dropped by JSON).
- `merge(persisted, current)`: defaults to `{ ...current, ...persisted }` so actions from `current` survive.
- `storage`: injectable `StorageAdapter`; defaults to `window.localStorage`, silently disabled when unavailable.
- `syncAcrossWindows`: defaults `true`; listens to `window` `storage` events for the key, merges externally
  written state without echoing a write back.
- Corrupt JSON never throws; the store falls back to defaults.

## `useStore` and selectors

```tsx
const count = useStore(counterStore, (state) => state.count);
const { count, label } = useStore(counterStore, (state) => ({ count: state.count, label: state.label }), shallowEqual);
```

- The selected value is cached per state reference and by `equalityFn` (default `Object.is`), preventing
  `useSyncExternalStore` snapshot churn.
- `createStoreHook(store)` produces a typed hook (`useAppStore`, `useUiStore`).
- Always pass `shallowEqual` when a selector builds a new object/array; prefer primitive selectors otherwise.
- `shallowEqual` compares primitives with `Object.is`, arrays by length and entries, objects by own enumerable keys.

## Async helpers

```ts
let loading = false;
const data = await runAsyncTask(() => invoke<TaskList>('tasks.list'), {
  onStart: () => { loading = true; },
  onSuccess: (list) => applyTasks(list),
  onError: (message) => pushToast({ tone: 'error', message }),
});
```

- `runAsyncTask` never rejects; returns `T | null`, surfaces `errorMessage(error)` to `onError`.
- `AsyncSnapshot<T>` = `{ status: 'idle' | 'loading' | 'ready' | 'error', data, error, updatedAt }`, with
  `idleAsyncSnapshot<T>()` factory for feature stores that want a uniform loading/error shape.
- Request-guard pattern (from the source `*RequestId` fields): compare the request id before applying async
  results in feature stores.

## `appStore`

Module: `frontend/src/stores/appStore.ts`. Hook: `useAppStore`. Store instance: `appStore`.

| Field / action | Type | Notes |
|---|---|---|
| `connection` | `'connecting' \| 'online' \| 'offline'` | Mirrors `subscribeTransportStatus` from `lib/transport`. |
| `bootstrap` | `BootstrapData \| null` | Result of RPC `app.bootstrap`. |
| `loading` / `error` | `boolean` / `string \| null` | Set by `loadBootstrap`. |
| `bootstrapUpdatedAt` | `number \| null` | Epoch ms of last successful bootstrap. |
| `theme` | `'system' \| 'light' \| 'dark'` | Persisted as raw string under `copilot-rebuild.theme` for baseline `App.tsx` compatibility. |
| `resolvedTheme` | `'light' \| 'dark'` | Effective theme applied to `document.documentElement.dataset.theme` and `colorScheme`. |
| `sidebarCollapsed` | `boolean` | Persisted in `copilot-rebuild.app` (`{ sidebarCollapsed }`, version 1). |
| `loadBootstrap()` | `() => Promise<void>` | Dedupes concurrent calls; invokes `app.bootstrap`; on success stores bootstrap, mirrors `onboarding.completed` to `copilot-rebuild.onboarded`, adopts `settings['appearance.theme.mode']` if no explicit local theme exists. |
| `applyBootstrap(data)` | `(data: BootstrapData) => void` | Synchronous apply used by event-driven updates. |
| `clearError()` | `() => void` | Clears the bootstrap error banner state. |
| `setTheme(theme)` / `toggleTheme()` | actions | Writes `copilot-rebuild.theme`, updates `resolvedTheme`, applies DOM attribute, notifies `darkModeListeners`. `toggleTheme` flips between explicit light/dark based on the resolved theme. |
| `setSidebarCollapsed(collapsed)` / `toggleSidebar()` | actions | Persisted layout state. |

Additional exports:

- `darkModeListeners: Set<(dark: boolean) => void>` — notified whenever `resolvedTheme` changes (including system
  color-scheme changes while `theme === 'system'`).
- `selectThemePreference`, `selectResolvedTheme`, `selectSidebarCollapsed`, `selectBootstrapReady`.
- Free functions `loadBootstrap()`, `setAppTheme(theme)`, `setSidebarCollapsed(collapsed)`.
- `appStore` also has `loadBootstrap` attached via `Object.assign` for legacy call patterns.

System theme changes are observed with `matchMedia('(prefers-color-scheme: dark)')`; cross-window theme changes
are observed through `storage` events on `copilot-rebuild.theme`.

## `uiStore`

Module: `frontend/src/stores/uiStore.ts`. Hook: `useUiStore`. Store instance: `uiStore`.

State:

| Field | Default | Persisted |
|---|---|---|
| `commandPaletteOpen` | `false` | no |
| `quickOpenOpen` | `false` | no |
| `rightPanelOpen` | `false` | no |
| `rightPanelTab` | `'changes'` (`changes \| terminal \| browser \| preview \| context \| string`) | yes (`copilot-rebuild.ui`) |
| `rightPanelWidth` | `420`, clamped `280..900` | yes (`copilot-rebuild.ui`) |
| `mobileSidebarOpen` | `false` | no |
| `activeDialog` | `null` (`string \| null`) | no |
| `toasts` | `[]` | no |

Actions: `openCommandPalette`, `closeCommandPalette`, `toggleCommandPalette`, `openQuickOpen`, `closeQuickOpen`,
`toggleQuickOpen`, `openRightPanel(tab?)`, `closeRightPanel`, `toggleRightPanel(tab?)`, `setRightPanelTab(tab)`,
`setRightPanelWidth(width)`, `setMobileSidebarOpen(open)`, `toggleMobileSidebar`, `openDialog(id)`,
`closeDialog(id?)`, `pushToast(input)`, `dismissToast(id)`, `clearToasts`.

Behavior details:

- Command palette and quick open are mutually exclusive: opening one closes the other.
- `toggleRightPanel(tab)` closes when the panel is open on the same tab (or when called without a tab); otherwise
  opens it on the requested tab.
- `setRightPanelTab(tab)` also opens the panel.
- `closeDialog(id)` closes only when `id` matches the active dialog (or no id is given).
- Toasts: `pushToast({ tone?, message, detail?, durationMs? })` returns the toast id. Default duration 5000 ms,
  errors 8000 ms, `0` keeps the toast until dismissed. Timers are managed in a module map; `clearToasts` clears all.
- Free helper functions: `pushToast`, `dismissToast`, `openRightPanel`, `closeRightPanel`.
- Selectors: `selectCommandPaletteOpen`, `selectQuickOpenOpen`, `selectRightPanel` (returns a new object — use
  `shallowEqual`), `selectToasts`.

## Persisted keys (prefix `copilot-rebuild.`)

| Key | Shape | Writer |
|---|---|---|
| `copilot-rebuild.onboarded` | `'true' \| 'false'` | `appStore.applyBootstrap` |
| `copilot-rebuild.theme` | `'system' \| 'light' \| 'dark'` | `appStore.setTheme` |
| `copilot-rebuild.app` | `{ state: { sidebarCollapsed }, version: 1 }` | `appStore` persist |
| `copilot-rebuild.ui` | `{ state: { rightPanelTab, rightPanelWidth }, version: 1 }` | `uiStore` persist |
| `copilot-rebuild.wsToken` (transport) | raw token string | `lib/transport.ts` |

## Conventions for feature stores

- Create one store per feature slice under `frontend/src/stores/<domain>Store.ts`, using
  `createStore<State>((set, get) => ({ ...state, ...actions }), options)` and export
  `export const use<Domain>Store = createStoreHook(store);`.
- Keep async request guards inside the slice (`listRequestId`, `loadGeneration`) instead of separate hand-rolled
  booleans; ignore stale responses.
- Persist only preference fields via `partialize`; never persist server data caches or transient dialogs.
- Use `shallowEqual` for object/array selectors; avoid returning fresh objects with the default `Object.is`.
- Do not write to `localStorage` with keys outside the `copilot-rebuild.` namespace (transport token excepted).

## Verification

- Targeted typecheck (owned files): `tsc --noEmit` against a config that includes `frontend/src/lib/store.ts`,
  `frontend/src/lib/utils.ts`, `frontend/src/stores/appStore.ts`, `frontend/src/stores/uiStore.ts` plus the React
  and shared protocol declarations; passes with no errors in this slice.
- Full workspace check once dependencies are installed: `npm run typecheck -w frontend` (baseline root
  `npm run typecheck`).
- Behavioral runtime check of `createStore`: actions initializer, subscribe counts, persist envelope at
  `copilot-rebuild.<key>`, hydration on re-creation, `reset()` restoring pre-hydration defaults, `shallowEqual`
  comparisons, and `runAsyncTask` success/error paths were exercised with a temporary Node harness (not committed).

## Notes / open items

- The subsystem registry (`docs/INDEX.md`) currently lists the state row as `S04` pointing to
  `subsystems/04-state.md`; this slice is registered as `05-state.md` per task T05. The coordinator should
  reconcile the index entry.
- `App.tsx` baseline still reads `copilot-rebuild.theme` directly and manages `data-theme` itself; it is
  compatible with `appStore` because both use the same raw key, and the shell subsystem can switch it to
  `useAppStore(selectResolvedTheme)` without behavior change.
- `frontend/package.json` declares `zustand`; this subsystem intentionally does not import it so the state layer
  has no hidden middleware/version coupling.
