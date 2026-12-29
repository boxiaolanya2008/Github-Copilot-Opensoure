# S13 — Canvas Platform

Subsystem owner: worker-13 (task T13). Research notes: [../research/13-canvas.md](../research/13-canvas.md).

## Purpose

A canvas is a workspace surface persisted per space: markdown documents, code editors, office documents (Word, Excel,
PowerPoint), gists, browser previews, charts, terminals, and extension-provided canvases. The slice covers the shared
contract, SQLite-backed RPC commands, a client store, and the host/renderer components.

## Files

| Path | Role |
|---|---|
| `shared/src/domain/canvases.ts` | Types, built-in canvas type catalog, kind normalization, default states, RPC param/result types, `CANVAS_RPC`, `CANVAS_CHANGED_EVENT` |
| `backend/src/commands/canvases.ts` | `registerCommands(registry, deps)` implementing `canvases.*` on the `canvases` table |
| `frontend/src/stores/canvasStore.ts` | Canvas list/registry/active selection, optimistic state saves, event sync |
| `frontend/src/features/canvas/` | `CanvasHost`, `CanvasFrame`, `CanvasRegistryList`, `AppCanvasView`, `ExtensionCanvasView`, state components, built-in renderers |
| `frontend/src/features/canvas/README.md` | Feature module overview |

## Data model

SQLite table (created in `backend/src/db.ts`):

```sql
CREATE TABLE IF NOT EXISTS canvases (id TEXT PRIMARY KEY, space_id TEXT, kind TEXT, title TEXT, state TEXT)
```

`CanvasRecord`:

```ts
interface CanvasRecord {
  id: string;
  spaceId: string | null;
  kind: string;
  title: string;
  state: Record<string, unknown>;
}
```

Built-in kinds in `CANVAS_TYPE_CATALOG` (`kind`, `title`, `icon`, `description`, `source`, optional `defaultTitle`,
`fileExtensions`): `document`, `editor`, `office`, `word`, `excel`, `powerpoint`, `gist`, `browser`, `chart`, `terminal`.
Aliases normalized by `normalizeCanvasKind`: `gists -> gist`, `code -> editor`, `markdown|notes -> document`,
`docx -> word`, `xlsx -> excel`, `pptx -> powerpoint`.

Extension kinds use `extensionCanvasKind(extensionId, canvasId)` -> `extension:<encodeURIComponent(extensionId)>:<encodeURIComponent(canvasId)>`
and are parsed by `parseExtensionCanvasKind`. `describeCanvasKind(kind)` resolves a descriptor, falling back to an
extension descriptor for unknown extension kinds.

Per-kind default state (`createDefaultCanvasState`):

| Kind | State fields |
|---|---|
| `document` | `content`, `format` (`markdown` \| `plain`) |
| `editor` | `path`, `content`, `language` |
| `office` / `word` / `excel` / `powerpoint` | `format`, `fileName`, `path`, `content` |
| `gist` | `gistId`, `files: [{ filename, content, language? }]` |
| `browser` | `url`, `title?` |
| `chart` | `chartType`, `labels`, `series: [{ name, values, color? }]` |
| `terminal` | `cwd`, `lines` |
| extension | `url`, `extensionId?`, `canvasId?`, `sandbox?` |

## RPC contract

All commands are registered through `registerCommands(registry, deps)` where `deps` provides `db: DatabaseSync`.

| Method | Params | Result | Errors |
|---|---|---|---|
| `canvases.list` | `{ spaceId?: string }` | `CanvasRecord[]` (all when `spaceId` omitted) | `BAD_REQUEST` for non-string `spaceId` |
| `canvases.registry` | — | `CanvasTypeDescriptor[]` (built-in catalog) | — |
| `canvases.open` | `{ spaceId?, kind, title?, state? }` | `CanvasRecord` with new `canvas-<uuid>` id | `BAD_REQUEST` unknown kind or invalid fields |
| `canvases.get` | `{ id }` | `CanvasRecord` | `NOT_FOUND` |
| `canvases.close` | `{ id }` | `{ id, closed: true }` | `NOT_FOUND` |
| `canvases.saveState` | `{ id, state }` | updated `CanvasRecord` | `BAD_REQUEST` non-object state, `NOT_FOUND` |

`canvases.open` normalizes the kind, merges `state` over the kind's default state, and defaults the title from the
descriptor. Every mutation broadcasts `canvases.changed` on the event bus with `CanvasChangedEvent`:
`{ action: 'opened' | 'updated', canvasId, canvas }` or `{ action: 'closed', canvasId }`.

## Client store

`frontend/src/stores/canvasStore.ts` uses the shared `createStore` helper.

- State: `canvases`, `registry`, `activeCanvasId`, `listLoading`, `registryLoading`, `opening`, `savingCanvasIds`,
  `error`, `registryError`.
- Actions: `loadCanvases(spaceId?)`, `loadCanvasRegistry()`, `openCanvas(params)`, `closeCanvas(id)`,
  `refreshCanvas(id)`, `saveCanvasState(id, state)`, `selectCanvas(id)`, `clearCanvasError()`.
- Selectors/helpers: `useCanvasStore(selector)`, `selectActiveCanvas(state)`.
- A module-level subscription to `canvases.changed` keeps the list in sync across clients (upsert on opened/updated,
  remove and re-pick active on closed).
- `saveCanvasState` updates optimistically, restores the previous record on failure, and tracks `savingCanvasIds`.
- The default canvas save path is autosave in `useCanvasDraft` (600 ms debounce) plus immediate save on demand.

## Frontend components

`frontend/src/features/canvas/index.tsx` exports:

- `CanvasHost({ canvas, loading?, error?, onClose?, onRetry?, bare?, className? })` — the main host. Shows
  `CanvasLoadingState` when loading without a canvas, `CanvasErrorState` on error without a canvas, `CanvasEmptyState`
  when no canvas is selected; otherwise wraps the view in `CanvasFrame` with a close button, saving status and an inline
  error banner. Uses `CanvasRenderBoundary` (error boundary with retry) keyed by canvas id; falls back to `closeCanvas`
  from the store when `onClose` is omitted.
- `CanvasFrame` — header (icon, title, type badge, optional status/meta/actions, optional error banner) and scroll body.
- `CanvasRegistryList({ spaceId?, onOpened?, className? })` — type catalog with search, refresh, loading/empty/error
  states, and cards that call `openCanvas({ spaceId, kind })`.
- `AppCanvasView({ canvas })` — dispatches built-in kinds to `builtin/` renderers:
  `DocumentCanvas`, `EditorCanvas`, `OfficeCanvas` (Word textarea, Excel CSV/TSV table preview, PowerPoint slide cards
  split on `---`), `GistCanvas` (multi-file sidebar), `BrowserCanvas` (http/https URL validation + sandboxed iframe),
  `ChartCanvas` (SVG bar/line/area/scatter/pie + chart type selector), `TerminalCanvas` (transcript log + command line).
  Unknown built-in kinds render `CanvasErrorState`.
- `ExtensionCanvasView({ canvas })` — parses extension identity from state/kind. Empty URL shows a placeholder with
  extension/canvas badges; non-http(s) URL shows "This extension canvas URL is not allowed."; valid URL renders a
  sandboxed iframe (`allow-scripts allow-forms allow-popups allow-modals allow-downloads`, no `allow-same-origin`) with
  loading overlay, reload, and external open link.
- `CanvasIcon`, `CanvasEmptyState`, `CanvasErrorState`, `CanvasLoadingState`.

Styles live in `frontend/src/features/canvas/canvas.css` and use the shared theme variables (`--bg`, `--border`,
`--accent`, `--text-*`, `--space-*`).

## Integration points

- Worker-34 (office canvas) can replace the office renderer by exporting a renderer accepting `{ canvas }` and swapping
  it in `AppCanvasView`; the host/frame/state contract stays unchanged.
- Worker-35 (spaces) can render `CanvasRegistryList` and `CanvasHost` inside a space panel and pass `spaceId` when opening.
- Other modules should import from `@/features/canvas` (index) so `canvas.css` is loaded, and use `canvasStore`
  actions/props for selection state.

## Security notes

- Extension and browser previews are always sandboxed iframes; only `http:`/`https:` URLs are allowed.
- Server validates kind, id and state shape; no SQL concatenation.
- No desktop native webview, OS file dialogs, or cross-window attention/budget machinery is implemented.

## Verification

- Typecheck: `npx tsc --noEmit -p shared`, `npx tsc --noEmit -p backend`, `npx tsc --noEmit -p frontend` (owned files
  clean; pre-existing errors in unrelated modules are tracked by their owners).
- Command smoke test: in-memory `openDatabase(':memory:')` + `CommandRegistry` + `registerCommands`, exercising
  `canvases.registry`, `open`, `list`, `saveState`, `get`, `close`, `NOT_FOUND`, `BAD_REQUEST`, and event emission.

## Known limitations

- Office, gist, browser, chart and terminal renderers are state-backed reconstructions, not real document engines or
  live sessions.
- Extension canvases require a URL; extension manifest/catalog resolution and installation dialogs belong to the
  extensions slice.
- Canvas customization (name/icon/color), multi-window `canvas-window` routing, and attention reporting are not built.
