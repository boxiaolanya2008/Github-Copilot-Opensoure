# frontend

React 18 + Vite + Zustand + React Router single-page reconstruction of the Copilot desktop webview.

```
src/
  main.tsx, App.tsx      entry and shell wiring
  shell/                 window chrome, title bar, sidebar, outlet layout
  router/                routes.tsx and navigation helpers
  protocol/              flat WebSocket client (wsInvoke, onServerEvent, connectSocket)
  lib/                   native desktop bridge, stores framework, i18n, telemetry, utils
  stores/                global Zustand stores
  features/<domain>/     domain views and state (chats, composer, workspaces, ...)
  pages/                 route-level page components (default exports)
  components/ui/         shared UI primitives matching the original bundle class names
  components/feedback/   alert/confirm dialogs, empty/error states
  styles/original/       original CSS copied verbatim from the extracted bundle
public/                  original icons, images and fonts served at the original paths
```

Run `npm run dev -w frontend` (or `npm run dev` from the repo root), `npm run typecheck`, `npm test`, and
`npm run build`. Path aliases: `@` → `frontend/src`, `@shared` → `shared/src`.
