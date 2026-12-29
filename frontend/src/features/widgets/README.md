# features/widgets

Space dashboard widget components restored from `SpaceView-*`, `SpaceContributionsWidget-*`, `SpaceWidgetState-*` and `SpaceWidgetSourceInstallDialog-*`.

Exports from `index.tsx`:

- `WidgetBody` — renders record lists, the 13 built-in widget kinds (CI speed, issue flow, backlog aging, PR volume, automations, merge queue, actions, deployments, Changelog, code scanning, trending repositories/developers, contributions) and custom list/chart/stat blocks.
- `WidgetCard` — original card shell (`data-widget-card` / `data-widget-header` / `data-widget-title`) with rename, duplicate, edit layout, move and delete confirmation.
- `WidgetCatalogList` — searchable catalog entries returned by `widgets_catalog`.
- `WidgetPalette` — `Add widget` button and popover hosting `WidgetCatalogList`.
- `WidgetSourceInstallDialog` — `Add {label}` MCP source form backed by `spaces_install_widget_source`.
- `WidgetStateMessage` — original empty/error state block.

Types and helpers come from `@shared/domain/spaces` (`shared/src/domain/spaces.ts`). The canvas host and `pages/SpacesPage.tsx` live in `features/canvas` (redo-18) and consume these exports.
