# Research 01 — Core Bootstrap & App Shell

Source slice sampled from `github-app-no-soure/files/github-exe-extracted/` (read-only data):

| Source asset | Role observed |
|---|---|
| `index.html` | Preloads `first-paint-theme.js` + `first-paint-theme.css` before the module entry, declares `meta[name="copilot-router-preload"]` with a comma-separated route chunk manifest, loads `/assets/index-B8EZvXZE.js` as the module entry. |
| `first-paint-theme.js` | Parser-blocking script; reads `localStorage["copilot.first-paint-theme.v2"]` snapshot `{ themeName, mode, appearance: { source: "github" \| "external" }, backgrounds }`; validates `mode ∈ light/dark/system`; sets `documentElement.style.colorScheme`, `data-theme-tone`, and `--first-paint-background` when the background is a 6-digit hex. Corrupt/blocked storage falls back to OS tone. |
| `first-paint-theme.css` | Full-viewport `html, body, #root`, `.startup-loader` overlay with `.startup-loader-drag-region`, visually hidden `.startup-loader-label`, pulsing `.startup-loader-mark` (`@keyframes startup-mark-pulse`, disabled under reduced motion). |
| `assets/index-B8EZvXZE.js` | `modulepreload` polyfill, `crypto.randomUUID` polyfill, calls theme initializer, sets `document.title` from a dev-instance label helper, then dynamic-imports `main-*.js`; on failure logs `[startup] Failed to load the app module` and reports a startup error. |
| `assets/main-CtEDCGeo.js` | Sets `data-platform` (`macos`/`windows`/`linux`), preloads fonts, installs router preload links from the meta tag, installs logger/input-modality/context-menu blocker/select-all guard/transcript selection boundary, hydrates persisted stores (theme, sidebar, onboarding, keep-awake, permission mode, model, terminal, workflow prefs), applies initial theme (`appearance.theme.name/mode/highContrast/colorVisionProfile`, `data-high-contrast`, `data-color-vision-profile`), wraps root in a provider, renders `<StrictMode>`-conditional React root, schedules idle prefetch, catches startup failures with `[startup] Failed to initialize app`. |
| `assets/frontendStartup-BcPdVRp8.js` | Reload-document id stored on `window.__COPILOT_RELOAD_DOCUMENT__` via `crypto.randomUUID`; tracks ready flag; notifies `frontend_startup_ready` / `report_frontend_startup_error`; serializes errors as `Name: message\nstack`. |
| `assets/devInstanceLabel-*.js` | Sanitizes label (strips control chars <32 and 127, collapses whitespace, trims, 40-char cap), defaults `dev` / `GitHub Copilot`, hue from `hash*31+code` mod 360, badge colors (fixed dark chip for `dev`, HSL pair otherwise). |
| `assets/tauriUnlisten-*.js` | WeakSet-guarded unlisten helper; swallows rejected promises from listener cleanup. |
| `assets/focusedEditable-*.js` | Text input type set, non-entry input type set, focus-keeping selector, deep active element traversal through shadow roots, message composer detection (`aria-label="Message"`), trailing-space helper. |
| `assets/installProductionContextMenuBlocker-*.js` | Suppresses native `contextmenu` unless target is textarea, text-like input, or contenteditable. |
| `assets/selectAllGuard-*.js` | Selectable scopes (`[data-selectable="true"]`, `.select-text`, `[data-select-all-text]`, `[data-select-all-scope]`, `[data-selection-boundary="conversation-transcript"]`) and transcript-boundary clamping. |
| `assets/reactStrictModeDebug-*.js` | Dev-build only toggle for `React.StrictMode` via stored setting `disableStrictMode` / normalized preference, reloads after change. |
| `assets/lazyComponent-*.js` | Subscribes to a lazy markdown library record; renders fallback until `load()` resolves, then default export. |
| `assets/deferredComponent-*.js` | Caches loader promise, resolves component, on rejection logs attempt and shows error state ("Couldn't open this dialog" / "The dialog failed to load. Try again." / Retry increments attempt). Exposes `preload`. |
| `assets/deferredShellViews-*.js` | Deferred loader map for heavy shell views (WorkspaceView etc.). |
| `assets/scheduleIdlePrefetch-*.js` | Idle scheduling of prefetch work with timeout budget. |
| `assets/StartupPermissionPrompt-*.js` | Startup prompt component tied to platform/permission state; imports the shell primitive stack (dialog, button, icon-button, input, tooltip, field, etc.). |
| `assets/App-CadoFbyw.js` | Main app shell: `data-app-shell-banner`, `data-app-shell-main`, topbar composition (`topbarProps`, `topbarEnd`, search input ref, container), sidebar rows with `data-sidebar-row`, bulk selection rows, settings topbar (`data-settings-topbar`), focus restore attributes. |
| `assets/App-DVxaXLQC.css`, `App-qt0aIhk0.css`, `main-DsiH8pLb.css` | Sidebar row radius rules (`[data-sidebar-row]`, bulk-selection grouping) and general app shell utility styles. |

## Behavior notes

- Startup order in the original: first-paint theme (sync, pre-paint) → modulepreload polyfill → dynamic `main` import → platform detection + font/preload setup + global guards → persisted store hydration + initial theme application → router module import + initial view preload → `createRoot(...).render(...)` → idle prefetch and deferred feature installs.
- Theme state uses `data-theme-tone` and `--first-paint-background` for first paint; resolved theme selectors are restored by the bootstrap module afterwards. The reconstruction keeps a single resolved `data-theme` attribute on `<html>` (consumed by `tokens.css`) and mirrors `data-theme-tone` / `colorScheme` / `--first-paint-background` so both contracts stay compatible.
- The shell's connection state is driven by the WebSocket transport status; the original keeps a persistent topbar/main region (`data-app-shell-main`) and an optional banner slot above it (`data-app-shell-banner`).
- Bootstrap RPC (`app.bootstrap`) must be requested only after the transport reports `online`; calling it while offline rejects immediately with `WsTransportUnavailableError`.

## Reconstruction mapping

| Rebuilt module | Purpose |
|---|---|
| `frontend/src/main.tsx` | Entry: applies persisted theme before render, installs unhandled-rejection logging, mounts `ErrorBoundary` → `BrowserRouter` → `App`, imports shell stylesheet. |
| `frontend/src/App.tsx` | Connects transport, installs shell guards, marks frontend ready, loads bootstrap once online (retryable via banner), renders shell or onboarding route + startup loader overlay while bootstrapping. |
| `frontend/src/app/theme.ts` | Theme mode storage (`copilot-rebuild.theme`), first-paint snapshot writer (`copilot.first-paint-theme.v2`), document attribute application, system theme subscription. |
| `frontend/src/app/shellState.ts` | Persisted shell state store: sidebar collapse, right details panel, theme mode; actions and system-theme sync. |
| `frontend/src/app/startup.ts` | Reload document id, error serialization, startup/ready events, dev-instance label helpers, guard installer bundle. |
| `frontend/src/app/domGuards.ts` | Editable/focus helpers, context-menu blocker, transcript selection boundary clamping. |
| `frontend/src/app/prefetch.ts` | Idle task scheduling and `copilot-router-preload` link expansion. |
| `frontend/src/app/deferredView.tsx` | Deferred component loader with retryable error fallback. |
| `frontend/src/components/shell/*` | `AppShell`, `Sidebar`, `Topbar`, `ConnectionBanner`, `SidePanel`/`WorkspaceDetailsPanel`, `StartupLoader`, `ErrorBoundary`. |

## Gaps and deliberate simplifications

- Tauri-only runtime wiring (custom titlebar, window controls, `frontend_startup_ready` native RPC, orphan cleanup) is reduced to browser-safe equivalents; native commands are not issued.
- The React Strict Mode debug toggle is not exposed (reconstruction always runs `StrictMode`).
- Select-all scope helpers beyond transcript boundary clamping (`[data-selectable]` copying hooks) are not reconstructed; only the boundary clamp used by chat transcripts is kept.
- `StartupPermissionPrompt` UI belongs to the auth/onboarding slice; only its import surface as shell primitive consumer was inspected here.
