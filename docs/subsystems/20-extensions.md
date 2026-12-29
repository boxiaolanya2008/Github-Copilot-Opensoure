# 20 — 扩展 / MCP / 技能 / 连接器（Customize，真实配置管理）

## 1. 职责

`/extensions` 路由（Customize 页面）用于管理本机真实配置：MCP 服务器（本地 stdio / HTTP / SSE）、从磁盘扫描出的技能（SKILL.md）、用户添加的本地/远程扩展条目，以及基于 GitHub 搜索的真实扩展市场查询。连接器无真实数据时只显示空态说明，不伪造列表。页面不再包含任何演示数据、假连接器、假技能、假计数或内置 Featured 推荐。

## 2. 模块与文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/extensions.ts` | 领域类型（`ExtensionItem`、`McpServerConfig`、`McpServerRecord`、`ExtensionEntryRecord`、`MarketplaceRepository`、`ExtensionSurface` 等）、分区/类型标签与空态文案（`EXTENSION_SURFACES`、`EXTENSION_FILTERS`、`EXTENSION_TYPE_LABELS`、`EXTENSION_TYPE_EMPTY_LABELS`、`EXTENSION_TYPE_LEARN_MORE`、`extensionEmptyMessage`、`CONNECTORS_UNAVAILABLE_NOTE`）、MCP 传输常量（`Local` / `HTTP` / `SSE`）、技能扫描目录说明（`SKILL_SCAN_DIRECTORIES`）、命令常量 `EXTENSION_COMMANDS`、纯函数（筛选、搜索、MCP 描述；连接器条目归入 `MCP` 筛选） |
| `backend/src/commands/extensions.ts` | 注册全部扩展相关 RPC；SQLite `records` 集合 `extension_mcp_servers`、`extension_entries` 存真实用户配置，`kv('extensions.skillPrefs')` 存技能启用偏好；技能从磁盘实时扫描；市场查询走 `getGithubClient` 调 GitHub Search API |
| `frontend/src/stores/extensionStore.ts` | `createStore` 状态：`items`（全部真实条目）、`connectorNote`、`surface`（`discover` / `installed` / `organization`，默认 `installed`）、`filter`、`searchQuery`、`dialog`、`pending`、`actionError`、`marketplace`；异步动作（保存/删除/开关 MCP、技能、扩展条目，市场搜索）与服务器事件订阅 `bindExtensionEvents()` |
| `frontend/src/features/extensions/ExtensionsView.tsx` | 主视图：按原版 `category-header-shell` 的 header（`sr-only` `Customize` 标题、`Customize sections` 标签 Browse / Installed / From your organization、响应式搜索、`Add` 菜单）、类型筛选下拉（All types / MCP / Skills / Extensions）、加载/错误/空态（`Nothing installed`、`You don’t have any … installed.`、`Your organization hasn’t shared any plugins.`、`No results`）、各分区列表（含 `Learn more`）、Browse 的 GitHub marketplace 区块与对话框 |
| `frontend/src/features/extensions/ExtensionRow.tsx` | 列表行：图标、名称/版本/来源标签、描述与传输/路径摘要、状态、启用开关、`Edit configuration` / `Remove` / `Details` 菜单 |
| `frontend/src/features/extensions/ExtensionIcon.tsx` | 类型字形图标（M/S/E/C） |
| `frontend/src/features/extensions/ToggleSwitch.tsx` | `role="switch"` 开关 |
| `frontend/src/features/extensions/PopoverMenu.tsx` | 菜单触发器（`role="menu"` / `menuitem`），点击外部与 Esc 关闭 |
| `frontend/src/features/extensions/Modal.tsx` | 通用对话框骨架（`role="dialog"`、`aria-modal`、Esc 关闭） |
| `frontend/src/features/extensions/McpServerDialog.tsx` | Add / Edit MCP server 表单：Name、Type（Local / HTTP / SSE）、Command、Arguments、URL，`Advanced configuration` 折叠区含 Environment variables / Headers / Timeout 与校验（`Error: Command is required.`、`Enter a public HTTPS MCP URL without credentials or a fragment.`） |
| `frontend/src/features/extensions/README.md` | 模块说明 |
| `frontend/src/features/extensions/ExtensionEntryDialog.tsx` | Add / Edit 扩展条目表单：Name、Source（Local / Remote）、Folder path / Repository URL、Description、Version |
| `frontend/src/features/extensions/ItemDetailsDialog.tsx` | 详情对话框：状态、来源、路径/位置、MCP 配置（命令/URL/环境变量键/Headers 键/超时）、启用/禁用、编辑、删除 |
| `frontend/src/features/extensions/MarketplaceSearch.tsx` | GitHub marketplace 搜索区块：搜索框、加载/错误/空态、仓库结果（名称链接、描述、stars、topics）与 “Add extension”（预填 Remote 表单） |
| `frontend/src/features/extensions/constants.ts` | 分区顺序、MCP 状态标签、行 id、搜索 placeholder / aria-label |
| `frontend/src/features/extensions/index.ts` | 模块导出 |
| `frontend/src/pages/ExtensionsPage.tsx` | 默认导出的页面组件，渲染 `ExtensionsView` |

已删除的演示模块：`FeaturedSection.tsx`、`MarketplaceDialogs.tsx`（假市场/假插件安装）。

## 3. RPC 契约

所有命令走 flat WS envelope：请求 `{ type, request_id, ...params }`，成功 `{ request_id, data }`，失败 `{ request_id, error, error_code, data: null }`。
错误码：`invalid_request`、`not_found`、`already_exists`、`forbidden`、`not_configured`、`authorization_required`，以及 GitHub 客户端错误码（`github_error`、`github_rate_limited` 等）。

| 命令 | 参数 | 返回 |
|---|---|---|
| `extensions_list` | 可选 `type` / `enabled` | `{ items }`：MCP 服务器 + 磁盘技能 + 扩展条目聚合 |
| `mcp_list_servers` | — | `{ servers }`（真实持久化的 MCP 服务器） |
| `mcp_save_server` | `{ id? \| old_name?, name, config, description?, enabled? }` | `{ server, item }`；无 `id`/`old_name` 时新增（同名拒绝 `already_exists`），否则按 `id`/`old_name` 更新。校验名称必填 ≤100；local 需 command（`args` 数组、`env` 键值）；http/sse 需无凭据/无 fragment 的 HTTPS URL 或 localhost HTTP URL（可带 `headers`）；可选 `timeout > 0` |
| `mcp_remove_server` | `{ id? \| name? }` | `{ ok, id, name }` |
| `mcp_toggle_server` | `{ id? \| name?, enabled }` | `{ server, item }`（`status` 为 `configured` / `disabled`） |
| `skills_list` | — | `{ skills }`：扫描 `~/.copilot/skills`、`~/.agents/skills`、`~/.claude/skills` 与项目根（含 `.git` 的祖先目录及 cwd）下 `.github/skills`、`.claude/skills`、`.agents/skills`，解析 `SKILL.md` frontmatter 的 `name`/`description`/`argument-hint` |
| `skills_set_enabled` | `{ id? \| name?, enabled }` | `{ skill, item }`（偏好存 `kv('extensions.skillPrefs')`） |
| `extensions_entries_list` | — | `{ entries }`（用户添加的本地/远程扩展条目） |
| `extensions_entry_save` | `{ id?, name, kind, location, description?, version?, enabled? }` | `{ entry, item }`；local 要求路径存在，remote 要求合法 HTTP(S) URL；同名拒绝 `already_exists` |
| `extensions_entry_remove` | `{ id? \| name? }` | `{ ok, id }` |
| `extensions_entry_set_enabled` | `{ id? \| name?, enabled }` | `{ entry, item }` |
| `extensions_marketplace_search` | `{ query? }` | `{ items: MarketplaceRepository[] }`：`GET /search/repositories?q=topic:github-copilot-extension <query>&sort=stars&per_page=20`，需要已登录 GitHub 账户；未登录抛 `authorization_required`（“Sign in to GitHub to search the marketplace.”） |
| `connectors_list` | — | `{ connectors: [], plugins: [], note }`（空列表 + 说明文案 `CONNECTORS_UNAVAILABLE_NOTE`） |
| `connectors_connect` / `connectors_disconnect` | — | 抛 `not_configured` 并带说明文案 |
| `refresh_mcp_status` | — | `{ servers }` 并广播 `mcp_status` |
| `subscribe_mcp_status` / `unsubscribe_mcp_status` | — | 订阅时向当前连接发送 `mcp_status` 事件 |

兼容别名（映射到真实行为）：
- MCP：`list_mcp_config_servers`、`add_mcp_config_server`（强制新增）、`update_mcp_config_server`（要求已存在）、`remove_mcp_config_server`、`mcp_set_servers_enabled`、`enable_mcp_config_servers`、`disable_mcp_config_servers`、`check_mcp_reauth`（固定 `reauthRequired:false`）。
- 技能：`list_skills`、`list_global_skills`（仅 personal）、`set_skill_disabled`、`skills_delete`（恒抛 `forbidden`，提示从磁盘删除目录）。
- 扩展条目：`list_agent_extensions`、`plugins_list`、`list_plugins`、`plugins_install` / `install_plugin`（`source` 作为 location，自动推断 local/remote）、`plugins_uninstall` / `uninstall_plugin`、`plugins_set_enabled`、`enable_plugins`、`disable_plugins`。
- 通用：`extensions_install` / `extensions_set_enabled`（按 id/name 启用）、`extensions_uninstall`（MCP/条目删除；技能拒绝）、`list_connector_plugins`（返回空列表并发送 `connector_plugins` 事件）。

## 4. 数据持久化

- `records(collection='extension_mcp_servers', id, data, updated_at)`：`McpServerRecord = { id: 'mcp-<slug>', name, rawName, description, config, enabled, createdAt, updatedAt }`。
- `records(collection='extension_entries', id, data, updated_at)`：`ExtensionEntryRecord = { id: 'ext-<slug>', name, rawName, kind: 'local'|'remote', location, description, version?, enabled, createdAt, updatedAt }`。
- `kv('extensions.skillPrefs')`：`{ [skillId]: boolean }`，技能 id 为 `skill-<source>-<slug>-<pathHash8>`。
- 无任何初始播种；全新数据库上 `extensions_list`、`mcp_list_servers`、`extensions_entries_list` 均为空，`skills_list` 在磁盘上无 `SKILL.md` 时为空，`connectors_list` 恒为空并带说明。
- MCP 服务器仅作为配置持久化（`status: 'configured' | 'disabled'`），不声称已建立连接。
- 变更后广播事件：`extensions_changed`、`mcp_status`、`mcp_server_changed`、`skills_changed`。

## 5. 前端数据流

1. 挂载 `ExtensionsView` → `bindExtensionEvents()` + 首次 `loadExtensions()`（并行调用 `extensions_list` 与 `connectors_list`）。
2. 分区（`surface`）、类型筛选、搜索为前端本地状态（`extensionStore.surface` / `filter` / `searchQuery`）；`Installed` 分区列表由 `items` 按 `type` 分组，`MCP` 筛选同时包含 `connector` 条目。
3. 添加/编辑 MCP 服务器 → `McpServerDialog` → `saveMcpServer` → 成功把返回条目 upsert 进 store 并关闭对话框；失败信息同时显示在表单与页头下方 `role="alert"`。
4. 添加/编辑扩展条目 → `ExtensionEntryDialog` → `saveExtensionEntry`；市场结果的 “Add extension” 打开预填 Remote 表单。
5. 启用/禁用 → `toggleItem`（MCP / 技能 / 扩展条目分别调用对应命令）；删除 → `removeMcpServer` / `removeExtensionEntry`，挂起时行内显示 `Removing…`。
6. 市场搜索 → `searchMarketplace` → 独立 `marketplace` 状态显示 idle/loading/loaded/error 与结果列表，仅在 `Browse` 分区展示。
7. `From your organization` 分区固定显示 `Your organization hasn’t shared any plugins.`；页面无 footer。
8. 连接器分区无条目，显示 `You don’t have any connectors installed.` 并附带后端返回的 `note`。

## 6. 视觉与文案约束

- 复用 `frontend/src/styles/original/*.css` 的原版 utility class（`text-body-ui`、`text-body-small`、`text-caption`、`text-title-small`、`text-title-medium`、`rounded-medium`、`border-muted`、`bg-neutral-muted`、`bg-accent-muted`、`bg-button-*`、`shadow-floating-*` 等）。
- 界面文案为英文；空态、错误、加载态均基于真实数据状态，不出现演示条目或假计数。
- 不再引用 `featured-assets` / `mcp-icons` / `universe-connectors` 等原版演示图标资源。

## 7. 验证

```bash
npx tsc --noEmit -p shared/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
```

- 后端冒烟（`CommandRegistry` 直接分发，内存 SQLite）：
  - 空库：`extensions_list` / `mcp_list_servers` / `extensions_entries_list` 为空；`connectors_list` 返回空列表与说明；未登录时 `extensions_marketplace_search` 抛 `authorization_required`。
  - `mcp_save_server` 新增本地 stdio 与 HTTP 服务器、同名拒绝、非 localhost HTTP 拒绝、编辑保留 id、`mcp_toggle_server` 持久化、`mcp_remove_server` 删除。
  - `extensions_entry_save` 新增本地目录与远程 URL 条目、缺失本地路径拒绝、开关与删除生效。
  - 在临时项目目录创建 `.github/skills/demo-skill/SKILL.md` 后 `skills_list` 返回该技能（名称/描述/frontmatter 解析），`skills_set_enabled` 偏好持久化，`skills_delete` 拒绝。
  - `connectors_connect` 抛 `not_configured`；带模拟账户与 fake fetch 时 `extensions_marketplace_search` 正确解析仓库结果。
- 前端类型检查仅关注 `frontend/src/features/extensions/**`、`frontend/src/stores/extensionStore.ts`、`frontend/src/pages/ExtensionsPage.tsx` 与 `shared/src/domain/extensions.ts`（0 错误）。
