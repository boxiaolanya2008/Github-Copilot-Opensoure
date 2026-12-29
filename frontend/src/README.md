# frontend/src

| Directory | Role |
|---|---|
| `shell/`, `router/` | Window shell (TitleBar, Sidebar, Outlet) and route table |
| `protocol/` | Flat WebSocket client (`wsInvoke`, `onServerEvent`, `connectSocket`) |
| `lib/` | Native desktop bridge, store factory, i18n, telemetry, utilities |
| `stores/` | Global Zustand stores |
| `features/<domain>/` | Domain views, panels and feature state (each has its own README) |
| `pages/` | Route-level default-export page components |
| `components/` | Shared UI primitives (`ui/`) and feedback dialogs (`feedback/`) |
| `styles/original/` | Original CSS imported by `index.css` (do not edit style content) |
| `i18n/locales/` | Locale strings (English default) |
