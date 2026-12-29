# Canvas feature module

Canvas host and renderers for the desktop reconstruction. See [docs/subsystems/13-canvas.md](../../../../docs/subsystems/13-canvas.md) for the full contract.

## Exports (`index.tsx`)

- `CanvasHost` — renders loading/empty/error states and wraps the selected canvas in `CanvasFrame` with an error boundary.
- `CanvasRegistryList` — searchable canvas type catalog; opens a canvas through `canvasStore.openCanvas`.
- `CanvasFrame` — canvas header (icon, title, type badge, actions) and body.
- `AppCanvasView` — built-in canvas dispatcher.
- `ExtensionCanvasView` — sandboxed iframe host for extension canvases.
- `CanvasIcon`, `CanvasLoadingState`, `CanvasEmptyState`, `CanvasErrorState`.

## Structure

- `builtin/` — per-kind built-in renderers (`DocumentCanvas`, `EditorCanvas`, `OfficeCanvas`, `GistCanvas`, `BrowserCanvas`, `ChartCanvas`, `TerminalCanvas`).
- `useCanvasDraft.ts` — local draft state with 600 ms debounced persistence via `canvasStore.saveCanvasState`.
- `canvas.css` — feature styles built on the shared theme tokens.

## Usage

```tsx
import { CanvasHost, CanvasRegistryList } from '@/features/canvas';
import { selectActiveCanvas, useCanvasStore } from '@/stores/canvasStore';

const canvas = useCanvasStore(selectActiveCanvas);
<CanvasHost canvas={canvas} />
<CanvasRegistryList spaceId={spaceId} />
```

Import components from `@/features/canvas` so `canvas.css` is loaded.
