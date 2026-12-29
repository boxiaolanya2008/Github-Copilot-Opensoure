# frontend/src/lib

Shared frontend utilities and hooks.

- `native.ts` — desktop simulation/bridge layer: Tauri invoke detection, clipboard, external URLs, file dialogs, zoom levels and shortcuts, Windows custom titlebar sync, window handles/resizing, focus trap/outside-click/debounce hooks, keyboard hotkey parsing and zoom state hooks.
- `store.ts` — minimal `createStore` / `useStore` store factory.
- `i18n.ts` — locale lookup helpers (English default).
- `telemetry.ts` — telemetry wrapper (opt-in, local by default).
- `utils.ts` — class name and small formatting helpers.
