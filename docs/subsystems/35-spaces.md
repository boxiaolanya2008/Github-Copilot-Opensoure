# S35 — Spaces & Widgets

Status: implemented (reconstructed)

## Scope

Spaces are user-defined dashboard canvases made of widget columns. This subsystem covers the shared domain contract, SQLite-backed RPC commands, the `/spaces/:spaceId?` route, the spaces sidebar, the column canvas with drag/button reordering, built-in widget bodies, and the widget source install dialog.

## Module map

| Path | Responsibility |
|---|---|
| `shared/src/domain/spaces.ts` | Constants (`SPACE_RPC`, `SPACE_EVENT_NAMES`, column limits 1–5, default 2), `Space`/`SpaceLayout`/`SpaceWidget` models, `SPACE_WIDGET_CATALOG` (10 catalog entries with `kind/title/description/icon/size`), RPC param/result/event types, config types per widget, normalization helpers (`normalizeSpaceName`, `normalizeSpaceDescription`, `normalizeSpaceColumns`, `normalizeSpaceLayout`, `normalizeSpaceWidgetConfig`, `normalizeSpaceWidgets`, `createSpaceWidget`, `defaultSpaceWidgetConfig`). |
| `backend/src/commands/spaces.ts` | Registers `spaces.list`, `spaces.get`, `spaces.create`, `spaces.update`, `spaces.delete`, `spaces.save`, `widgets.catalog`. Persists to `spaces(id, name, layout, widgets)`; layout JSON also carries `description`, `createdAt`, `updatedAt` because the table has no dedicated columns. Seeds a demo space ("My space", 2 columns, 5 widgets) when the table is empty. Broadcasts `spaces.updated` / `spaces.deleted`. |
| `frontend/src/features/spaces/spacesStore.ts` | Store (`spaces`, `catalog`, `listStatus`, `listError`, `actionError`, creating/saving/deleting/refreshing id sets, `savedAtBySpace`), actions (`loadSpaces`, `loadCatalog`, `refreshSpace`, `createSpace`, `updateSpace`, `renameSpace`, `updateSpaceDescription`, `deleteSpace`, `saveSpace`, `addWidget`, `removeWidget`, `dropWidget`, `moveWidget`, `updateWidgetConfig`, `setSpaceColumns`, `clearSpacesError`), event subscriptions, reconnect reload. Config edits are debounced (350 ms); structural edits save immediately. |
| `frontend/src/features/spaces/SpaceList.tsx` | Left sidebar: title, "New space" inline composer (name + optional description), search box, active-highlighted list with widget counts, loading skeleton and empty states. |
| `frontend/src/features/spaces/SpaceCanvas.tsx` | Column grid using `layout.columns`, HTML5 drag/drop between columns and within a column, drop indicators, per-column empty drop zone and "+ Add widget", "Build your space" empty state, hosts the install dialog. |
| `frontend/src/features/spaces/SpaceWidgetCard.tsx` | Widget card header (drag handle, icon, title), move up/down/left/right and remove buttons with aria labels, renders `SpaceWidgetBody`. |
| `frontend/src/features/spaces/SpaceWidgetBody.tsx` | Built-in widget bodies: notes textarea, todo list with add/toggle/remove, live clock with timezone picker, bar chart with metric picker and total/delta, activity feed with "Log update", shortcuts with URL validation and add/remove, contribution heat-map placeholder, and connect-to-load placeholders for deployments / CI speed / code scanning. |
| `frontend/src/features/spaces/SpaceWidgetSourceInstallDialog.tsx` | Modal widget source picker (`role="dialog"`, Escape/backdrop close, listbox of catalog entries, column picker, Cancel / Add widget). |
| `frontend/src/features/spaces/spaces.css` | Scoped styles using design tokens; responsive single-column collapse under 860px. |
| `frontend/src/pages/SpacesPage.tsx` | Route `/spaces/:spaceId?`: loads spaces + catalog, auto-selects the first space when no id, inline name/description editing, column stepper, save status, refresh, delete confirmation, loading/error/empty/not-found states, error banner. |

Route: `/spaces/:spaceId?` → `SpacesPage` (registered in `frontend/src/router/routes.tsx`; sidebar entry `/spaces` in `frontend/src/router/nav.ts`).

## Data model

```ts
interface Space { id: string; name: string; description: string; layout: { columns: number }; widgets: SpaceWidget[]; createdAt: string; updatedAt: string; }
interface SpaceWidget { id: string; kind: SpaceWidgetKind; title: string; column: number; order: number; config: Record<string, unknown>; }
```

Widget kinds: `notes`, `todo`, `clock`, `chart`, `activity`, `shortcuts`, `contributions`, `deployments`, `ci-speed`, `code-scanning`.

Storage: `spaces(id TEXT PK, name TEXT, layout TEXT JSON, widgets TEXT JSON)`. Layout JSON: `{ columns, description, createdAt, updatedAt }`. Widgets JSON: `SpaceWidget[]`; server re-normalizes on every read/write (unknown kinds dropped, ids deduplicated, columns clamped to `0..columns-1`, orders re-indexed per column, config sanitized per kind).

## RPC contract

| Method | Params | Result |
|---|---|---|
| `spaces.list` | `{ query? }` | `{ spaces: Space[] }` |
| `spaces.get` | `{ id }` | `{ space: Space }`; `NOT_FOUND` when missing |
| `spaces.create` | `{ name, description? }` | `{ space: Space }` (2 columns, no widgets); `BAD_REQUEST` for blank name |
| `spaces.update` | `{ id, patch: { name?, description?, layout? } }` | `{ space: Space }`; re-normalizes widgets when columns change |
| `spaces.delete` | `{ id }` | `{ id, deleted: true }` |
| `spaces.save` | `{ id, layout?, widgets? }` | `{ space: Space }` |
| `widgets.catalog` | — | `SpaceWidgetCatalogEntry[]` (`{ kind, title, description, icon, size }`) |

Events (broadcast): `spaces.updated` → `{ space }`; `spaces.deleted` → `{ id }`.

Seed: empty `spaces` table receives one demo space ("My space", 2 columns, widgets: notes, todo, clock, activity, shortcuts).

## UI flows

1. Opening `/spaces` loads the list and redirects to `/spaces/<firstId>`. Deep links to an unknown id show "Space not found" with a button to open the first space.
2. "New space" creates a space and navigates to it. Delete asks for confirmation inline ("Delete “name” and all its widgets? This cannot be undone.") and navigates to the next remaining space or `/spaces`.
3. Column stepper changes `layout.columns` between 1 and 5; widgets in removed columns clamp into the last remaining column via shared normalization.
4. Adding: empty canvas CTA, per-column "+ Add widget" opens the install dialog preselected to that column. Installing appends the widget to the chosen column and saves.
5. Reordering: drag a widget card over another card (before/after indicator) or a column (append to end), or use ↑ ↓ ← → buttons. Each move re-indexes orders and saves.
6. Editing notes/todo/activity/shortcuts/clock/chart config updates local state immediately and saves (debounced for free text, immediate for toggles/selects/add-remove).
7. Save state shows `Saving…` while `spaces.save` is in flight, then `Saved <time>`. RPC failures surface in a dismissible error banner.

## States

- Loading: sidebar skeleton + centered spinner ("Loading spaces…") on first load.
- Empty: sidebar message ("No spaces yet…"), canvas "No spaces yet" panel, and "Build your space" when a space has no widgets; per-column empty dropzone.
- Error: list failure panel with Retry; action failures in a dismissible alert banner.

## Verification

- `npx tsc -p shared/tsconfig.json --noEmit` — clean.
- `npx tsc -p backend/tsconfig.json --noEmit` — no diagnostics in `backend/src/commands/spaces.ts`.
- `npx tsc -p frontend/tsconfig.json --noEmit` — no diagnostics in `features/spaces/**` or `pages/SpacesPage.tsx`.
- Backend smoke test against `openDatabase(':memory:')`: demo seed on empty table, catalog returns 10 entries, create/update/save (unknown kind dropped, column clamped, orders re-indexed)/get/delete, `spaces.get` on a missing id returns `NOT_FOUND`.

## Related subsystems

- S13 Canvas (`docs/subsystems/13-canvas.md`) — shared canvas surface conventions.
- S05 Transport & RPC protocol (`docs/subsystems/04-transport.md`).
- S04 State stores (`docs/subsystems/05-state.md`).
- Research report: `docs/research/35-spaces.md`.
