# Spaces Feature

Frontend module for space dashboards: sidebar, column canvas, widget cards, built-in widgets and the widget source install dialog.

- `spacesStore.ts` — state store and RPC actions for spaces, catalog and widget mutations (`@shared/domain/spaces`).
- `SpaceList.tsx` — left sidebar with create composer, search and space navigation.
- `SpaceCanvas.tsx` — column grid with drag/drop and per-column add controls.
- `SpaceWidgetCard.tsx` — widget frame with move/remove controls.
- `SpaceWidgetBody.tsx` — built-in widget renderers (notes, todo, clock, chart, activity, shortcuts, contributions and connect-to-load placeholders).
- `SpaceWidgetSourceInstallDialog.tsx` — modal picker for adding a widget source.
- `spaces.css` — styles built on the shared design tokens.

Entry page: `frontend/src/pages/SpacesPage.tsx` at route `/spaces/:spaceId?`. Backend RPC handlers live in `backend/src/commands/spaces.ts`.
