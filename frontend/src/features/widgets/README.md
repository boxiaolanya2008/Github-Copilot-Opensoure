# features/widgets

Space dashboard widget components. Widget content is real and persisted through `spaces_save` (`records` collection `spaces`); no demo data is rendered.

Exports from `index.tsx`:

- `WidgetBody` — renders:
  - local editable widgets: `notes` (text persisted to `widget.content.text`), `todo` (items persisted to `widget.content.items`), `clock` (live time, timezone + 12/24h settings persisted), `quick-links` (http/https links persisted);
  - `activity` — recent workspaces/sessions from the backend `activity` dataset;
  - record widgets — real GitHub issue/PR search results (`records` dataset) with signed-out, error and empty states;
  - custom widgets — empty state when no data source is connected.
- `WidgetCard` — original card shell (`data-widget-card` / `data-widget-header` / `data-widget-title`) with rename, duplicate, edit layout, move and delete confirmation.
- `WidgetCatalogList` — searchable catalog entries returned by `widgets_catalog`.
- `WidgetPalette` — `Add widget` button and popover hosting `WidgetCatalogList`.
- `WidgetSourceInstallDialog` — `Add {label}` MCP source form backed by `spaces_install_widget_source`.
- `WidgetStateMessage` — original empty/error state block.

Types and helpers come from `@shared/domain/spaces` (`shared/src/domain/spaces.ts`). `pages/SpacesPage.tsx` consumes these exports through `stores/spacesStore.ts`; canvas hosting lives in `features/canvas`. See `docs/subsystems/13-canvas.md`.
