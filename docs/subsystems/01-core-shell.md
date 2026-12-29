# S01 — Core Bootstrap & App Shell

Status: implemented (reconstructed)

## Scope

Application entry, pre-render theme application, global DOM guards, shell state persistence, error boundary, startup loader, sidebar navigation shell, topbar, connection status banner with retry, right details panel, and deferred view loading.

## Module map

| Path | Responsibility |
|---|---|
| `frontend/src/main.tsx` | Applies stored theme before first render, logs unhandled rejections, mounts `ErrorBoundary` → `BrowserRouter` → `App`, loads `styles/index.css` and `app/shell.css`. |
| `frontend/src/App.tsx` | Connects transport on mount, installs shell guards, emits `copilot:frontend-ready`, triggers `loadBootstrap()` only when transport is `online` and no bootstrap/error is present, renders `AppShell` (or bare routes on `/onboarding`) and the `StartupLoader` while the first bootstrap request is in flight. |
| `frontend/src/app/theme.ts` | Theme types, `THEME_STORAGE_KEY` (`copilot-rebuild.theme`), first-paint snapshot (`copilot.first-paint-theme.v2`), `applyThemeToDocument`, `persistThemeMode`, `subscribeSystemTheme`. |
| `frontend/src/app/shellState.ts` | `shellStore` (`sidebarCollapsed`, `rightPanelOpen`, `themeMode`), persisted under `copilot-rebuild.sidebarCollapsed` / `copilot-rebuild.rightPanelOpen`; actions `toggleSidebar`, `setSidebarCollapsed`, `toggleRightPanel`, `setRightPanelOpen`, `cycleThemeMode`, `setThemeMode`, `syncSystemTheme`; hook `useShellState`. |
| `frontend/src/app/startup.ts` | `getDocumentInstanceId` (`window.__COPILOT_RELOAD_DOCUMENT__`), `describeStartupError`, `reportStartupFailure`, `markFrontendReady`, dev-instance label helpers, `installAppShellGuards`. |
| `frontend/src/app/domGuards.ts` | Text-entry/editable detection, deep active element, `installContextMenuBlocker`, `installTranscriptSelectionBoundary`. |
| `frontend/src/app/prefetch.ts` | `scheduleIdleWork`, `preloadRouterAssets` (expands `meta[name="copilot-router-preload"]`). |
| `frontend/src/app/deferredView.tsx` | `DeferredView` generic loader with fallback and retryable error state. |
| `frontend/src/app/shell.css` | Shell layout, collapsed sidebar, banner, right panel, crash screen, startup loader styles. |
| `frontend/src/components/shell/AppShell.tsx` | Grid composition: `Sidebar` + stage (`ConnectionBanner` + `main[data-app-shell-main]` with `Topbar` and content) + optional `WorkspaceDetailsPanel`. |
| `frontend/src/components/shell/Sidebar.tsx` | Brand, collapse toggle, nav sections from `router/nav.ts` with active state (`is-active`, `aria-current`), connection footer. |
| `frontend/src/components/shell/Topbar.tsx` | Route-derived title, theme cycle button, right panel toggle. |
| `frontend/src/components/shell/ConnectionBanner.tsx` | Subscribes to `appStore.connection`/`error`/`loading`; shows offline/reconnecting/bootstrap-failure banner (`data-app-shell-banner`) with retry. Suppresses the initial 400 ms offline flash before the first connect attempt settles. |
| `frontend/src/components/shell/SidePanel.tsx` | Generic `SidePanel` (left/right) and `WorkspaceDetailsPanel` (account, connection, recent item count from bootstrap). |
| `frontend/src/components/shell/StartupLoader.tsx` | Full-viewport loading overlay matching the source `.startup-loader` structure. |
| `frontend/src/components/shell/ErrorBoundary.tsx` | Render error boundary with message, "Try again" (reset state) and "Reload app" actions. |

## State and storage contracts

| Key | Type | Writer |
|---|---|---|
| `copilot-rebuild.theme` | `'light' \| 'dark' \| 'system'` | `shellState.setThemeMode` |
| `copilot.first-paint-theme.v2` | `{ themeName: 'Default', mode, appearance: { source: 'github' }, backgrounds: { light, dark } }` | `theme.persistThemeMode` |
| `copilot-rebuild.sidebarCollapsed` | `'true' \| 'false'` | `shellState.setSidebarCollapsed` |
| `copilot-rebuild.rightPanelOpen` | `'true' \| 'false'` | `shellState.setRightPanelOpen` |

DOM contract on `<html>`: `data-theme` (`light`/`dark`), `data-theme-tone`, inline `color-scheme`, CSS variable `--first-paint-background`.

## Startup flow

1. `main.tsx` imports theme module (module side effect also applies theme on `shellState` import) and calls `applyThemeToDocument(readStoredThemeMode())` before React renders.
2. `App` mounts: `installAppShellGuards()` (context-menu blocker, transcript selection boundary, system theme subscription, router asset preload), `connectTransport()`, `markFrontendReady()`.
3. When `appStore.connection` becomes `online` and no bootstrap/error is present, `loadBootstrap()` runs once. On failure the `ConnectionBanner` shows the error with a Retry button that calls `loadBootstrap()` again.
4. While `loading && bootstrap === null`, `StartupLoader` overlays the shell. Otherwise `AppShell` renders `AppRoutes`.
5. `ErrorBoundary` wraps the whole router; render errors show a crash card with retry/reload.

## Client events

- `copilot:frontend-ready` — dispatched by `markFrontendReady()` with `{ detail: { documentId } }`.
- `copilot:startup-error` — dispatched by `reportStartupFailure()` with serialized error string detail.

## Verification

- `npx tsc --noEmit -p frontend` — no diagnostics in `App.tsx`, `main.tsx`, `app/**`, or `components/shell/**`.
- Manual: with backend stopped, shell shows offline banner with Retry; starting backend and retrying (or automatic reconnect) loads bootstrap and hides the loader/banner. Theme cycling updates `data-theme` and `color-scheme`; collapse and panel toggles persist across reload.

## Related subsystems

- S02 Routing (`router/nav.ts`, `router/routes.tsx`)
- S03 Design system (`styles/tokens.css`, `styles/base.css`, `styles/components.css`)
- S05 Transport (`lib/transport.ts`, `stores/appStore.ts`)
- S19 Backend (`app.bootstrap` RPC)
