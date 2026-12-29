# Subsystem 20 — Extensions, MCP, Skills & Connectors

Owner: worker-20 (T20). Route: `/extensions` → `ExtensionsPage`.

## Files

| Layer | File | Responsibility |
|---|---|---|
| Shared | `shared/src/domain/extensions.ts` | Types, labels, RPC names, event name, `isExtensionKind` guard |
| Backend | `backend/src/commands/extensions.ts` | `registerCommands(registry, deps)` for all extension RPCs, seed data, row mapping, validation |
| Frontend store | `frontend/src/stores/extensionStore.ts` | `createStore`/`useStore` state, loading/error/ready status, async actions |
| Frontend page | `frontend/src/pages/ExtensionsPage.tsx` | Tabs, search, refresh, banners, loading/empty/error states |
| Frontend features | `frontend/src/features/extensions/**` | Panels, MCP form, detail views, presentation helpers, `extensions.css` |

## Data model

All records live in the existing `extensions` table (`id, slug, name, description, publisher, kind, installed, enabled, config`).
Structured metadata (version, category, tags, transport, command, args, url, headers, scopes, scope, slashCommand, argumentHint,
connectionStatus, connectedAt, account, toolCount, marketplaceSource, sourceUrl) is stored as JSON in `config`.

Kinds: `extension`, `mcp`, `skill`, `connector`, `plugin`.

Derived shapes:

- `ExtensionRecord` — base record for `extension` and `plugin`.
- `McpServerRecord` — adds `transport` (`stdio | http | sse`), `command`, `args`, `url`, `toolCount`.
- `SkillRecord` — adds `scope` (`builtin | user | project | plugin`), `version`, `slashCommand`, `argumentHint`.
- `ConnectorRecord` — adds `category`, `status` (`connected | disconnected | authorization_required | pending`), `scopes`, `account`, `connectedAt`.

Seeding runs when the table is empty: 6 extensions (3 installed, one installed-but-disabled), 5 MCP servers, 5 skills,
5 connectors (GitHub connected, Linear authorization-required), 4 plugins — 25 rows total.

## RPC contract

| Method | Params | Result |
|---|---|---|
| `extensions.list` | `{ kind? }` | `{ extensions: ExtensionRecord[] }` |
| `extensions.get` | `{ slug }` | `{ extension }` |
| `extensions.install` | `{ slug }` | `{ extension }` (sets `installed = 1`) |
| `extensions.uninstall` | `{ slug }` | `{ extension }` (sets `installed = 0`) |
| `extensions.setEnabled` | `{ slug, enabled: boolean }` | `{ extension }` |
| `extensions.updateConfig` | `{ slug, config: object }` | `{ extension }` (replaces config JSON) |
| `mcp.listServers` | — | `{ servers: McpServerRecord[] }` |
| `mcp.saveServer` | `{ id?, name, command?, url?, enabled?, transport?, args?, headers? }` | `{ server }` |
| `mcp.removeServer` | `{ id }` | `{ removed: true }` |
| `connectors.list` | — | `{ connectors: ConnectorRecord[] }` |
| `connectors.connect` | `{ id }` | `{ connector }` (status `connected`, sets account + `connectedAt`) |
| `connectors.disconnect` | `{ id }` | `{ connector }` (status `disconnected`, clears `connectedAt`) |
| `skills.list` | — | `{ skills: SkillRecord[] }` |

Rules and validation:

- Unknown kind → `BAD_REQUEST`; missing rows → `NOT_FOUND`; non-boolean `enabled` or non-object config → `BAD_REQUEST`.
- `mcp.saveServer`: name required; at least one of command/URL required; URL must be `http://` or `https://`; transport is explicit or inferred (`url` ending `/sse` → `sse`, other URL → `http`, command only → `stdio`); new servers get a unique slug from the name and `id = mcp-<slug>`; updating with empty `command`/`url` clears that field (and clears `args` when command is removed).
- `mcp.removeServer` and `connectors.*` accept either the row `id` or `slug`.
- Every mutation broadcasts `extensions.changed` with `{ kind, slug }`.
- `extensions.install` / `uninstall` / `setEnabled` / `updateConfig` address rows by slug, so they also toggle skills, MCP servers and connectors when needed.

## Frontend

`extensionStore` state: `activeTab`, `loadStatus` (`idle | loading | ready | error`), `loadError`, lists (`extensions`, `plugins`,
`mcpServers`, `skills`, `connectors`), `selectedByTab`, `query`, `pendingKeys`, `actionError`, `actionNotice`, `mcpEditor`.
Loading fetches all five lists in parallel via `invoke`; a failed refresh keeps existing data and shows a retry banner.

Actions: `loadExtensions({ silent? })`, `setActiveTab`, `setQuery`, `selectItem`, `clearFeedback`, `openMcpEditor`, `closeMcpEditor`,
`installExtension`, `uninstallExtension`, `setExtensionEnabled`, `updateExtensionConfig`, `saveMcpServer`, `removeMcpServer`,
`connectConnector`, `disconnectConnector`.

`ExtensionsPage`:

- Header: title, subtitle, search input, Refresh button.
- Tabs: Extensions / MCP / Skills / Connectors / Plugins.
- Global states: initial spinner, initial error with "Try again" (also auto-retries when transport returns online), stale-data refresh banner, dismissible action error/notice banners (notice auto-dismisses after 5 s).
- Extensions & Plugins: two-pane list + detail (`ExtensionDetailPanel`) with install/uninstall, enable switch, metadata, tags, homepage link, and JSON advanced configuration editor calling `extensions.updateConfig`.
- MCP: server list + detail (transport badge, tool count, command line/endpoint/headers, enable switch, edit, remove with confirm) and `McpServerForm` for add/edit with client-side validation.
- Skills: list + detail with scope badge, slash command, argument hint, enable switch.
- Connectors: list + detail with status dot/badge, authorization-required callout, account, connected-at, scopes, Connect/Authorize and Disconnect.
- Empty states for every list and for empty search results; per-action pending states keyed in `pendingKeys`.

Styles are self-contained in `frontend/src/features/extensions/extensions.css` (`.ext-*` classes) on top of the global tokens and
`ui-*` primitives.

## Verification

- Targeted typecheck (no errors in owned files):
  - `tsc --noEmit -p shared/tsconfig.json` filtered to `domain/extensions.ts`
  - `tsc --noEmit -p backend/tsconfig.json` filtered to `commands/extensions.ts`
  - `tsc --noEmit -p frontend/tsconfig.json` filtered to `features/extensions`, `stores/extensionStore`, `pages/ExtensionsPage`, `domain/extensions`
- Command verification: a temporary `tsx` script against `openDatabase(':memory:')` dispatched all 13 RPCs (seed count, kind filter, install/uninstall, enable validation, config replace, MCP create/edit/remove and validation errors, connector connect/disconnect with authorization-required seed, skills list, SQLite persistence check) — all assertions passed; script removed afterward.

## Limits

- No remote marketplace/catalog fetch, plugin bundle install, OAuth device flow, or MCP server probing.
- `config` editor replaces the whole JSON object; no schema per kind.
- The registry index `docs/INDEX.md` lists extensions as S14; this task's assigned doc is this file (`20-extensions.md`), so the index entry needs updating by the coordinator.
