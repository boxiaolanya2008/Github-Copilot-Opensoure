# Research 20 — Extensions, MCP, Skills, Connectors & Plugins

Source slice: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only, treated as data). This report records
what the minified chunks contain, what behavior was reconstructed, and what was intentionally left out.

## Source assets

| Asset | Bytes | Role |
|---|---:|---|
| `ExtensionsView-Bttbjh8Y.js` | 475,389 | Main Extensions page: tabs, marketplace catalog, installed list, skills import/review, plugin update flow |
| `McpSettingsView-DrslKCTg.js` | 7,958 | "Add server" picker: custom server, catalog MCP servers, connectors, search + grouping |
| `mcpServerPresentation-B9Jys0_g.js` | 327 | Display name helper; falls back to `name (connectorName)` when a connector name differs |
| `useMcpCatalogPolicy-D411cqo4.js` | 221,166 | MCP catalog policy, server config form strings, auth availability, readiness checks |
| `extensionHelpers-BaQdscRs.js` | 80,894 | Large MCP registry catalog (names + descriptions) used for server search |
| `extensionGists-CFRk7yNh.js` | 2,751 | Gist/repo URL classification and share/install extension telemetry helpers |
| `extensionCanvasBudget-DXMXal9Q.js` | 2,517 | Canvas extension resource budgets: 1 GiB memory, 0.5 CPU cores over 60 s, 10 s sampling, 10 min report interval |
| `extensionsFeatured-CKLzzIF3.js` | 10,161 | Featured catalog entries for MCP (Azure DevOps, Figma, Playwright, Power BI), plugins (Azure, WorkIQ), skills (Impeccable Design, Grill Me, Web Design Guidelines), canvas extensions |
| `appExtensionCanvases-CC4kgK9n.js` | 94 | Canvas id list constant |
| `PendingMarketplaceRow-BiKUU5Gw.js` | 10,420 | Marketplace removal confirmation with dependent plugin list |
| `accessibleConnector-DUeXT42S.js` | 525 | Resolves a connector's backing plugin from `connectorIds` |
| `connectorConnectionStore-8CVlNKEs.js` | 1,389 | Per-connector operation state machine: phases, generation guard, cancel/cancelAll, authorization errors |
| `useConnectorCatalogSync-CmYky5ka.js` | 1,536 | Refreshes MCP status on WebSocket connect/account change; 30 s catalog max age |
| `skillLoadErrorRepository-Bs8Cwby3.js` | 767 | Maps skill files to `.github/skills/`, `.agents/skills/`, `.claude/skills/` roots and picks the owning repo/path |
| `SkillsLoadErrorsBanner-JrUO5tf1.js` | 2,207 | Banner for skills that failed to load |
| `globalSkillIdentity-D3TVhEjz.js` | 345 | Stable identity key: `name + source + projectPath + path` |
| `pluginUpdateSettingsStore-CljMEduc.js` | 560 | Persisted `plugin-update-settings` store with single `autoUpdateEnabled` flag |
| `projectPluginInventoryDemand-D3kc4Pt3.js` | 6,760 | Tracks which projects currently demand plugin inventory |
| `customizeFeeds-DHpGErLj.js` | 8,818 | Customize feed cards (plugins, MCP, skills, canvas) |
| `customizeRegistryRuntimeProvider-C_h92oSr.js` | 4,897 | Runtime provider for customize registry/catalog |
| `useCustomizeCanvasInventory-BxZRaiAZ.js` | 3,031 | Canvas inventory hook for customize page |
| `useCatalogueAccount-DdUpCT_y.js` | 3,450 | Catalogue install/open helpers, built-in canvases (`browser`, `terminal`, `gists`) |

## Extracted behavior

### Catalog kinds
The product exposes five related capability surfaces, all persisted here in one `extensions` table discriminated by
`kind`:

- `extension` — installable Copilot extensions (canvas extensions, gist sharing, skill import, marketplace browser, budget guard, org catalog). Installed state is toggled independently of enabled state.
- `mcp` — Model Context Protocol servers. Each is a registered server with a transport (`stdio` via command/args, `http`/`sse` via URL), headers, tool count and enabled flag.
- `skill` — `SKILL.md` skills with scope (`builtin`, `user`, `project`, `plugin`), optional slash command + argument hint, version and enabled flag. Source roots scanned in the original: `.github/skills/`, `.agents/skills/`, `.claude/skills/`.
- `connector` — OAuth-style connectors with authorization status (`connected`, `disconnected`, `authorization_required`, `pending`), requested scopes, account and connection timestamp. Original connector ops are guarded by a per-connector generation counter so stale async results are ignored; errors carry an `authorizationAccountId` that gets cleared after re-auth.
- `plugin` — marketplace plugins (`azure@awesome-copilot`, `workiq@copilot-plugins`, `awesome-copilot`, security scanners) with marketplace source, source URL, category and tags. Marketplaces can be added/removed; removal lists dependent plugins.

### Featured entries
`extensionsFeatured` ships curated cards used on the empty/featured state of each tab:

- MCP: Azure DevOps, Figma, Playwright, Power BI.
- Plugins: Azure (`azure@awesome-copilot`, `github/awesome-copilot`), WorkIQ (`workiq@copilot-plugins`, `github/copilot-plugins`).
- Skills: Impeccable Design, Grill Me by Matt Pocock, Web Design Guidelines.
- Canvas extensions: Azure DevOps, Sentry, Jira, Microsoft Foundry, Azure SRE Agent, GitHub Security.

### Search and presentation
- Featured search normalizes case, matches substrings first, then strips non-alphanumeric separators and checks token-boundary prefixes (so "azure devops" matches "Azure DevOps" and punctuation edges are tolerated).
- MCP server display name resolves `displayName ?? name`, and renders `name (connectorName)` when a connector overrides the display name.
- The "Add server" picker groups items as: custom server pinned first, connectors, then popular catalog servers, sorted case-insensitively.

### MCP settings / form semantics
- Fields observed: name, command, arguments, endpoint URL, authentication type, headers, environment availability, auto-invoke allowance, slash command availability.
- Availability cannot be changed after adding a server.
- Failure copy distinguishes: connection failed, needs attention, disabled by policy, disabled in config, catalog unavailable, install/review errors.

### Canvas budgets
- Sampling every 10 s; over-budget when memory footprint ≥ 1 GiB or CPU ≥ 0.5 cores averaged over a 60 s window.
- Report bucket labels: memory `1-2gb` / `2-4gb` / `4gb+`; CPU `50-100%` / `100-200%` / `200%+`; reports throttled to one per 10 minutes per canvas; surface is `session`, `app`, or `native-guest`; visibility tracked for on-screen claim ids.

### Plugin updates
- A single persisted boolean `autoUpdateEnabled` (default false), store version 1 with migration/merge semantics.

## Reconstruction mapping

| Original behavior | Reconstructed implementation |
|---|---|
| Remote catalog + marketplace installs + OAuth flows | Local SQLite-backed catalog seeded with 25 demo records across the five kinds; install/uninstall/enable/config persist to the `extensions` table |
| MCP server add/edit/remove + transport resolution | `mcp.saveServer` / `mcp.removeServer` / `mcp.listServers`, transport inferred from command vs URL (or explicit), URL validated, slug collision handled |
| Connector connection state machine | `connectors.connect` / `connectors.disconnect` update persisted status, account and timestamps; UI reflects authorization-required state |
| Skills list + enable/disable + slash commands | `skills.list` + generic `extensions.setEnabled`; skill scope, slash command and argument hint rendered in detail |
| Featured catalog | Seed data uses the same names/descriptions where compatible (Azure DevOps, Figma, Playwright, Azure, WorkIQ, Awesome Copilot, Context7, etc.) |
| Search normalization | Simplified token-substring search across name, slug, description, publisher, category and tags |

## Not reconstructed
- GitHub marketplace fetching, plugin bundle downloads, signature/verification steps, gist install pipeline.
- OAuth device-code flow; `connect` completes locally and records the default account (`octocat`).
- Canvas webview runtime, canvas extension budget sampling, and telemetry events.
- Remote MCP catalog policy (organization allow/deny lists) and server probing; `toolCount` is seed metadata.
- Skill ZIP/folder drop review and GitHub skill search.
