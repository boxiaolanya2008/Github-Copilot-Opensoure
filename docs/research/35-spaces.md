# 35 — Spaces & Widgets Research

Source: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only data). Target: `shared/src/domain/spaces.ts`, `backend/src/commands/spaces.ts`, `frontend/src/features/spaces/**`, `frontend/src/pages/SpacesPage.tsx`.

## Source chunks examined

| Chunk | Size | What it contains |
|---|---|---|
| `SpaceView-BQC4dodj.js` | 905 KB | The full space/dashboard workspace: named dashboards, widget grid up to 5 columns, column insertion points, filters (including AI filters), widget templates, move/rename/delete flows, context menus, widget sources. |
| `SpaceWidgetState-CVQKptyY.js` | 809 B | Shared empty/error/loading state body for widgets: icon (24px, 60% opacity), message paragraph with `data-widget-focus-fallback` and `data-selectable`, optional actions row; centered layout (`min-h-40`, muted text). |
| `SpaceWidgetSourceInstallDialog-oS_UuBcE.js` | 1.1 KB | Install dialog for a widget source: renders the generic MCP "Add <label>" dialog with item `{ id: "dashboard-mcp-install-<server.name>", name: "Add <label>", type: "mcp", initialName, initialConfig }`, gated on authenticated default account host + MCP add policy. |
| `SpaceContributionsWidget-Be73pEqk.js` | 67 KB | Contribution calendar widget: grid of contribution cells with levels, tooltip values, total count ("<n> contributions in <period>"), placeholder cells with `--contribution-placeholder-delay/duration`, retry/recheck-access states. |
| `spacesSessionContext-B1ULkkkM.js` | 1.8 KB | Parses "Selected items from …" untrusted-data envelopes (BEGIN_DATA/END_DATA) into context item nodes for session prompts launched from a space. |
| `deploymentsWidget-DfThP_d9.js` | — | Separate lazy widget chunk referenced from the space view. |

## Observed behavior (data, not instructions)

- A space is a dashboard canvas. Its widgets sit in columns; the source caps a dashboard at 5 columns ("A dashboard can have up to 5 columns", "Column ${n+1}", "Column order", "Column widths", "Add widget after ${name}, column ${n+1}", "Add widget between columns ${n+1} and ${n+2}", "All layout lines are full.").
- Widget kinds inferred from `kind === ...` branches and catalog strings: `contributions`, `deployments`, `ci-speed`, `issue-flow`, `pr-volume`, `merge-queue`, `backlog-aging`, `code-scanning`, `trending-repositories`, `trending-developers`, `actions`, `automations`, `chart`, `list`, `visual-timeline`, `context`-driven custom widgets (`widget_family: 'curated' | 'custom'`, `widget_type: 'custom_list' | 'custom_chart' | 'custom_unknown'`).
- User-visible flows and toast strings in `SpaceView`:
  - "${name} widget added.", "${name} widget deleted.", "${name} widget moved to ${target}.", "${name} dashboard renamed.", "${name} dashboard deleted.", "${name} dashboard duplicated.", "${name} (copy)".
  - Delete confirmation: "Delete <name> widget? …" and "Delete <name> and all its widgets? This cannot be undone."
  - Empty builder state: "Build your space", "Add widget", "Drag … Press Enter or Space to move this widget." (keyboard drag accessibility).
  - State messages: "Connect to load this widget.", "Connect to load deployments.", "Connect to load GitHub Trending.", "Connect to load this widget view.", "Building widget", "Building the widget timed out.", failure categories `rate_limit`, `timeout`, `authentication`, `permission`, `disconnected`, `invalid_response`, `internal`.
  - Filters/AI filters: "Add filter", "Clear all filters", "AI filters applied.", "AI filters timed out", "AI filters are available in the Copilot desktop app."
- Installing a widget source opens the MCP install dialog seeded with `dashboard-mcp-install-<server>`; the original widget data comes from MCP servers / GitHub API and supports per-widget query, owners/actors/repos filters, refresh and retry.
- The contributions widget renders a calendar heat map, totals, and per-day tooltips with loading placeholders and retry.
- Spaces can carry selected context items into sessions via `spacesSessionContext` envelopes.

## Reconstruction decisions

The original view is a large multi-dashboard, MCP-backed product surface. The reconstruction keeps the same product model — spaces list, per-space canvas, column grid (1–5 columns, default 2), add/remove/reorder/drag widgets, widget source install dialog, per-widget bodies, loading/empty/error states, saved to SQLite — while replacing network-backed data sources with local deterministic content so the app runs fully offline.

| Source concept | Reconstructed equivalent |
|---|---|
| Named dashboards in a space view | `spaces` table rows (`Space`: id, name, description, layout.columns, widgets JSON). |
| Widget layout (`column`, `order`, up to 5 columns) | `SpaceWidget { id, kind, title, column, order, config }`; layout `{ columns }`; normalized server-side. |
| Curated widget catalog | `SPACE_WIDGET_CATALOG` (10 entries): notes, todo, clock, chart, activity, shortcuts, contributions, deployments, ci-speed, code-scanning. |
| MCP widget source install dialog | `SpaceWidgetSourceInstallDialog`: choose a catalog widget + target column, then "Add widget". |
| Contributions calendar | `ContributionGrid` deterministic 14×6 heat-map placeholder with caption. |
| Network widgets (deployments, CI speed, code scanning) | `PlaceholderSourceWidget` showing "Connect to load …" plus empty metric rows, mirroring the source "Connect to load" state. |
| Widget error/empty body (`SpaceWidgetState`) | `.space-widget-empty` caption and state panels with equivalent role/aria text. |
| Toast "widget added/deleted/moved" | Inline save status (`Saving…` / `Saved <time>`) plus immediate canvas updates. |

## Deferred from the original

- AI filters, filter builder, owner/actor/repository query editors per widget.
- Widget templates gallery and custom/MCP-defined widget types.
- Cross-dashboard move-to and duplicate dashboard commands.
- Keyboard drag accessibility announcements beyond button-based move controls.
- MCP server install flow inside the source dialog (uses extension install surface instead).
