# features/canvas

Canvas gallery, hosts and editable surfaces backed by `canvases_*` WS commands (`records` collection `canvases`).

- `CanvasGalleryPage` (`/canvases`) — lists the 9 built-in canvas types (`CanvasRegistryList`) and open canvas instances; opens new canvases and deletes existing ones.
- `CanvasHost` — route (`/app-canvases/:instanceId`, `/app-canvases/builtin/:instanceId`), window (`/canvas-window/:instanceId`) and embedded host.
- `AppCanvasView` — canvas header menu and surface dispatch; loads missing instances through `canvasActions.loadInstance`.
- `CanvasEditors` → `CanvasSurface` — editable, auto-saving editors for `document`, `editor`, `chart`, `gist`, `browser`, `terminal` (real `TerminalPane`), `word`, `excel`, `powerpoint`; state persists via `canvases_save_state`.
- `CanvasRegistryList` — canvas type list from `canvases_registry`, creates an instance and navigates to it.
- `ExtensionCanvasView` / `CanvasLoadingOverlay` — extension iframe host and loading overlay.

See `docs/subsystems/13-canvas.md` and `frontend/src/stores/canvasStore.ts`.
