# Extensions feature

UI building blocks for the `/extensions` page (task T20). The page itself is `frontend/src/pages/ExtensionsPage.tsx` and
state lives in `frontend/src/stores/extensionStore.ts`.

| File | Purpose |
|---|---|
| `ExtensionCatalogPanel.tsx` | List + detail for `extension` and `plugin` kinds with search and selection |
| `ExtensionDetailPanel.tsx` | Detail view with install/uninstall, enable switch, metadata, tags, homepage, JSON config editor |
| `McpServersPanel.tsx` | MCP server list, detail (transport, command/endpoint, headers), enable/edit/remove |
| `McpServerForm.tsx` | Add/edit MCP server form with validation |
| `SkillsPanel.tsx` | Skills list + detail with scope, slash command, enable switch |
| `ConnectorsPanel.tsx` | Connectors list + detail with authorization status, scopes, connect/disconnect |
| `presentation.ts` | Search matching, initial glyphs, timestamp formatting, metadata rows, status tone |
| `extensions.css` | `.ext-*` layout and panel styles built on global tokens and `ui-*` primitives |

All components read state and call async actions from `extensionStore`; no component talks to the transport directly.
