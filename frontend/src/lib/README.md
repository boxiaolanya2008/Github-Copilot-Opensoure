# frontend/src/lib

General-purpose frontend utilities shared across feature modules.

| File | Purpose |
|---|---|
| `store.ts` | Lightweight store framework: `createStore`, `useStore` (via `useSyncExternalStore`), `shallowEqual`, and `createPersistedStore` (zustand-style `{ state, version }` JSON envelope with `migrate`/`merge`/`partialize`, cross-tab `storage` sync, and `getInitialState`/`rehydrate`/`hasHydrated`/`onHydrate`/`onFinishHydration`). |
| `utils.ts` | `cx`, `uid`, `formatDate`, `timeAgo`, `formatBytes`, `truncate`, `debounce`. `formatDate`/`timeAgo`/`formatBytes` match the original bundle output. |
| `i18n.ts` | Locale and formatting helpers (owned by S27). |
| `telemetry.ts` | Telemetry helpers (owned by S27/S28). |
| `native.ts` | Desktop (Tauri) simulation layer (owned by S30). |

See [docs/subsystems/05-state.md](../../../docs/subsystems/05-state.md) for the store contracts and theme attribute rules.
