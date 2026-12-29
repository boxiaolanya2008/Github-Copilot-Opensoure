# T13 — Canvas Platform Research

Source: `github-app-no-soure/files/github-exe-extracted/` (minified data only). Scope: canvas registry, host lifecycle,
built-in renderers, extension canvas surface, loading/empty/error behavior.

## Source assets reviewed

| Chunk | Size | Role |
|---|---|---|
| `assets/AppCanvasView-C3Dswi1S.js` | 39.8 KB | Route/window canvas host (`AppCanvasView`, `AppCanvasSurface`, `AppCanvasWindowView`), handoff, loading overlay, window lifecycle |
| `assets/AppCanvasView-Deb3P5Hc.js` | 136 B | Re-export shim for the three exports above |
| `assets/AppBuiltinCanvasView-BTpuAKjk.js` | 31.4 KB | Built-in canvas instance renderer, per-kind switch, attention/seen reporting, title menu wiring |
| `assets/AppCanvasTitleMenu-DFEwTtuL.js` | 1.4 KB | Canvas header: drag region, title, icon, dropdown menu |
| `assets/appBuiltinCanvases-Dyg6obXP.js` | 10.4 KB | `AppBuiltinCanvasStore`, built-in kind list, file dialog + open/close orchestration, attention report validation |
| `assets/appCanvasPaths-Dz5gpmJ8.js` | 30.6 KB | Route path/params helpers for canvas route and `/canvas-window/:instanceId` |
| `assets/appExtensionCanvases-CC4kgK9n.js` | 94 B | Re-export shim for extension canvas catalog helpers |
| `assets/ExtensionCanvas-ChWfhXU5.js` | 34.2 KB | Native extension canvas webview host, URL allow check, office recovery states, budget/cleanup hooks |
| `assets/ExtensionCanvas-DxJWbKIV.js` | 79 B | Re-export shim |
| `assets/extensionCanvasBudget-DXMXal9Q.js` | 2.5 KB | Resource budget sampling (`4gb+`, `2-4gb`, `1-2gb`, `200%+`, `100-200%`, `50-100%`, `canvas_extension.budget_exceeded`) |
| `assets/extensionCanvasWebviewCleanup-DBtMQeyG.js` | 1.9 KB | Webview cleanup on unload/visibility changes |
| `assets/WidgetCanvasSurface-DTs6jA8J.js` | 3.1 KB | Widget canvas error boundary (`Failed to render`, `Unknown widget`, `No data for this widget yet.`) |
| `assets/canvasLoadingLabel-DbmIjuEQ.js` | 2.5 KB | Deferred loading overlay (180 ms hide delay, `data-canvas-loading-overlay="loading"`, `bg-default`/`bg-muted`) |
| `assets/canvasSessionHandoff-D1KC1rYl.js` | 839 B | Cross-window handoff (`canvas-session-handoff`, entry `{ canvasId, extensionId }`, options) |
| `assets/PreviewCardHandle-Dbt5WVl3.js` | 332 B | Popup controller for preview cards (not canvas-specific) |
| `assets/UniverWorkbookCanvas-*`, `DocxEditableCanvas-*`, `PptxSlideCanvas-*`, `OfficeCanvas-*`, `GistsCanvas-*`, `McpAppCanvas-*`, `McpAppLaunchCanvas-*`, `CloudComputerCanvas-*` | — | Per-type renderers and launch surfaces |
| `assets/store-BUnuLOjE.js` | — | Built-in canvas icon map and canvas command IDs |
| `canvas-icons/` | 7 files | `browser.png`, `editor.png`, `excel.svg`, `gists.png`, `powerpoint.svg`, `terminal.png`, `word.svg` |

## Extracted registry and kind schema

The bundle defines a fixed built-in canvas id list:

`browser`, `terminal`, `gists`, `editor`, `word`, `excel`, `powerpoint`

- File-backed office kinds (`editor`, `word`, `excel`, `powerpoint`) carry a `path`; the rest do not. Validation
  rejects a `path` on non-file kinds and a missing `path` on file kinds.
- Office file dialog metadata: `word -> Word document (.docx)`, `excel -> Excel workbook (.xlsx)`,
  `powerpoint -> PowerPoint presentation (.pptx)`.
- Built-in instance record: `{ instanceId, canvasId, name, title, path?, openedAt, inWindow? }`.
  Instances are de-duplicated by `(canvasId, path)` and persisted (`partialize` keeps only `instances`), validated on
  rehydrate, and dropped when the canvas kind is unknown.
- Generated instance keys: `app:builtin` scope, `app-builtin-<canvasId>-<instanceId>`,
  `app-builtin-<canvasId>-<userId>-<instanceId>` for terminal/browser.
- Route state is serialized in the query string as `builtin={"canvasId","name","path?"}`; a window route is
  `/canvas-window/:instanceId` and parses the same query payload.
- Icon map:
  - `editor -> /canvas-icons/editor.png` (full-bleed)
  - `browser -> /canvas-icons/browser.png` (full-bleed)
  - `terminal -> /canvas-icons/terminal.png` (full-bleed)
  - `gists -> /canvas-icons/gists.png` (full-bleed)
  - `word -> /canvas-icons/word.svg` (contained)
  - `excel -> /canvas-icons/excel.svg` (contained)
  - `powerpoint -> /canvas-icons/powerpoint.svg` (contained)
- Plugin canvases map to canonical icons: `plugin:excel-agent:excel-canvas -> excel`,
  `plugin:word-agent:word-canvas -> word`, `plugin:powerpoint-agent|powerpoint-copilot:powerpoint-canvas -> powerpoint`.
- Extension canvases are identified by `(extensionId, canvasId)` and expose `displayName`, `description`, `icon`,
  `url`, `scope` (`builtin` | `plugin` | `project` | `__user__`), `projectId`, `reloadRevision`, `officeRecovery`.
- Feature gates: `app_hosted_runtime_canvases` (hosted gists/office canvases), `gists_canvas`, `office_canvas`,
  `multi_window`.
- Attention reports from canvases are validated: `{ key, label }`, key <= 128 bytes, label <= 80 chars and <= 320 bytes,
  no control/bidi characters, no lone surrogates, max 30 reports/hour per kind, 1 s throttle.
- Widget surface renders a per-widget error boundary with messages `Failed to render "<name>".`, `Unknown widget "<name>".`,
  `No data for this widget yet.`

## Host lifecycle observed

1. **Open** (`Me`/`K`): validate desktop runtime, optional OS file dialog for file kinds, de-duplicate by
   `(canvasId, path)`, insert instance in store, navigate to the canvas route (or open a new window), load renderer
   lazily with a loading label fallback.
2. **Focus / attention**: active tab instance binds an attention lease; terminal bell or canvas reports update the
   store (rate-limited), acknowledging when the window is visible and focused.
3. **Window mode**: in-window instances switch to a separate window surface and are skipped by the main-window list;
   missing windows trigger window recovery (close + reopen in main window, `window_recovery_reopened`).
4. **Close** (`Z`): remove from store, for terminal/browser windows close native resources, clear attention, navigate
   back to `/` if the closed instance route is current. Terminal canvases auto-close when the terminal session exits.
5. **Retarget / handoff**: `canvasSessionHandoff` accepts `{ entry: { canvasId, extensionId }, options }`, navigates
   to `/`, and either opens in-window or emits `canvas-session-handoff` to the `main` window after
   `reveal_main_window`.
6. **Customize**: `Customize…` opens canvas name/icon/color dialog (`CanvasAppearanceCustomizationDialog`); menu
   commands include `canvas.close`, `canvas.reload`, `canvas.rename`, `canvas.window.open`, `canvas.window.open-main`,
   `canvas.file.open`, `canvas.session.start`, `canvas.customize`, `canvas.palette.open`, `canvas.install.open`.

## Reconstruction mapping

| Source behavior | Reconstructed slice |
|---|---|
| Fixed built-in canvas id list | `CANVAS_TYPE_CATALOG` in `shared/src/domain/canvases.ts` (`document`, `editor`, `office`, `word`, `excel`, `powerpoint`, `gist`, `browser`, `chart`, `terminal`) with aliases (`gists`, `code`, `markdown`, `docx`, `xlsx`, `pptx`) |
| Extension canvas `(extensionId, canvasId)` identity | `extensionCanvasKind()` / `parseExtensionCanvasKind()` using `extension:<encoded extensionId>:<encoded canvasId>` |
| Store with open/close/instances | SQLite `canvases(id, space_id, kind, title, state)` + `canvases.*` RPC commands + `canvasStore` |
| Query-string state serialization | Canvas `state` JSON column persisted through `canvases.open` / `canvases.saveState` |
| Route + window hosts | `CanvasHost({ canvas })` with `CanvasFrame`, `AppCanvasView`, `ExtensionCanvasView`; route/page wiring is left to the spaces/routing owners |
| Native webview extension host | Sandboxed `<iframe sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads">`, URL protocol allow-list (`http:`/`https:`), blocked-URL error |
| Deferred loading label (180 ms delay, overlay) | `CanvasLoadingState` / `CanvasErrorState` / `CanvasEmptyState` + overlay in `ExtensionCanvasView` |
| Customize canvas / title menu / window attention / budget | Not reconstructed: desktop-only window chrome, telemetry, resource budgets and native webview lifecycle are out of scope for the web reconstruction; title bar and close action are provided by `CanvasFrame` |
| Office/gist/browser/terminal/chart renderers | Lightweight state-backed renderers in `frontend/src/features/canvas/builtin/`; office renderers are placeholders that worker-34 can replace without changing the host contract |
| Widget error boundary | `CanvasRenderBoundary` in `CanvasHost` with retry |

## Research gaps

- `appCanvasPaths-Dz5gpmJ8.js` is shared with markdown helpers; only canvas route/window parsing was extracted.
- `McpAppCanvas-*` / `McpAppLaunchCanvas-*` are covered by the extension/MCP slice (worker owning extensions), not by this
  canvas slice; `ExtensionCanvasView` renders them as generic extension canvases when opened with an extension kind.
- Attention throttling and window recovery are desktop-specific; no server-side equivalent is implemented.
