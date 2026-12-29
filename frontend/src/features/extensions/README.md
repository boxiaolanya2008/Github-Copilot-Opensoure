# Extensions feature (`/extensions`)

Customize page for real local configuration: MCP servers, disk-scanned skills, user-added extension entries, and GitHub-backed extension repository search.

## Entry points

- `ExtensionsView.tsx` — page shell: header with `Customize sections` tabs (`Browse` / `Installed` / `From your organization`), search, `Add` menu, type filter, sections, and dialogs.
- `ExtensionRow.tsx` — installed item row with toggle switch and context menu.
- `McpServerDialog.tsx` — add/edit MCP server form (`Local` / `HTTP` / `SSE`, advanced configuration).
- `ExtensionEntryDialog.tsx` — add/edit local or remote extension entry.
- `ItemDetailsDialog.tsx` — item details and actions.
- `MarketplaceSearch.tsx` — GitHub repository search used by the `Browse` surface.
- `Modal.tsx`, `PopoverMenu.tsx`, `ToggleSwitch.tsx` — shared primitives local to this feature.
- `ExtensionIcon.tsx`, `constants.ts`, `index.ts` — icon glyph, labels and search copy helpers, exports.

State lives in `frontend/src/stores/extensionStore.ts`; the shared types and verbatim bundle copy constants live in `shared/src/domain/extensions.ts`; RPC handlers live in `backend/src/commands/extensions.ts`. See `docs/subsystems/20-extensions.md`.
