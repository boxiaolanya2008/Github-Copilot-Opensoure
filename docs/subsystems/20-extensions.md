# 20 — 扩展 / MCP / 技能 / 连接器（Customize）

## 1. 职责

还原 GitHub Copilot 桌面端的 Customize 页面（路由 `/extensions`）：浏览与已安装的 MCP servers、Plugins、Skills、Extensions、Canvas extensions、Connectors；
支持安装/卸载、启用/禁用、MCP server 新增/编辑/删除、连接器连接/断开、市场添加/移除/浏览、插件安装，以及组织共享视图。

## 2. 模块与文件

| 文件 | 职责 |
|---|---|
| `shared/src/domain/extensions.ts` | 领域类型（`ExtensionItem`、`McpServerConfig`、`PluginMarketplace`、`FeaturedItem` 等）、原版常量（分区/类型筛选/分类描述/技能分类/来源目录/MCP 传输/Featured 14 条）、命令常量 `EXTENSION_COMMANDS`、纯函数（筛选映射、搜索匹配、技能路径、MCP 显示名） |
| `backend/src/commands/extensions.ts` | 注册全部扩展相关 RPC；SQLite `records` 表 `collection='extensions'` 存 25 条演示数据，`kv` 存市场列表；首次启动自动播种 |
| `frontend/src/stores/extensionStore.ts` | `createStore` 状态：`items` / `mcpServers` / `connectors` / `skills` / `plugins` / `marketplaces`，分区/筛选/搜索/对话框/挂起操作；异步动作与服务器事件订阅 `bindExtensionEvents()` |
| `frontend/src/features/extensions/ExtensionsView.tsx` | 主视图：`Customize` 标题、`Browse` / `Installed` / `From your organization` 分区标签、类型筛选、搜索、Featured、各分区列表、空/错态、对话框接入 |
| `frontend/src/features/extensions/ExtensionRow.tsx` | 列表行：图标、名称/版本/GitHub verified、描述、安装按钮/开关、连接器状态与动作、行操作菜单 |
| `frontend/src/features/extensions/ExtensionIcon.tsx` | 图标加载与回退字形 |
| `frontend/src/features/extensions/ToggleSwitch.tsx` | 原版 `role="switch"` 开关 |
| `frontend/src/features/extensions/PopoverMenu.tsx` | 菜单触发器（`role="menu"` / `menuitem` / `menuitemradio`），点击外部与 Esc 关闭 |
| `frontend/src/features/extensions/Modal.tsx` | 通用对话框骨架（`role="dialog"`、`aria-modal`、Esc 关闭） |
| `frontend/src/features/extensions/McpServerDialog.tsx` | Add / Edit MCP server 表单：Name、Type（Local/HTTP/SSE）、Command、Arguments、URL、Advanced（Environment variables / Headers / Timeout / Authentication type / Availability）与校验 |
| `frontend/src/features/extensions/ItemDetailsDialog.tsx` | 详情对话框：About、Configuration、Adds to、View on GitHub 与操作按钮 |
| `frontend/src/features/extensions/MarketplaceDialogs.tsx` | `AddMarketplaceDialog`、`ManageMarketplacesDialog`、`InstallPluginDialog` |
| `frontend/src/features/extensions/FeaturedSection.tsx` | Featured 卡片区（`Editor’s picks` 与分类 Featured） |
| `frontend/src/features/extensions/constants.ts` | 分区顺序、状态标签、搜索 placeholder / aria-label 规则、行 id |
| `frontend/src/features/extensions/index.ts` | 模块导出 |
| `frontend/src/pages/ExtensionsPage.tsx` | 默认导出页面组件，渲染 `ExtensionsView` |

## 3. RPC 契约

所有命令走 flat WS envelope：请求 `{ type, request_id, ...params }`，成功 `{ request_id, data }`，失败 `{ request_id, error, error_code, data: null }`。
错误码：`invalid_request`、`not_found`、`already_exists`、`forbidden`、`connector_not_found`、`authorization_required`。

| 命令 | 参数 | 返回 |
|---|---|---|
| `extensions_list` | 可选 `type` / `installed` / `surface` | `{ items: ExtensionItem[] }`（播种 25 条） |
| `extensions_install` | `{ id }` 或 `{ name }` | `{ item }`（`installed=true`，`enabled=true`，MCP/连接器状态解禁） |
| `extensions_uninstall` | `{ id }` 或 `{ name }` | `{ item }`（`installed=false`、`enabled=false`；技能与只读项拒绝） |
| `extensions_set_enabled` | `{ id, enabled }` | `{ item }`（MCP 同步 `connected`/`disabled`） |
| `mcp_list_servers` | — | `{ servers: ExtensionItem[] }`（`type=mcp`） |
| `mcp_save_server` | `{ old_name?, name, config }` | `{ server, item }`（无 `old_name`/现有项时新增，否则更新；校验名称 ≤100、local 需 command、http/sse 需无凭据 HTTPS URL） |
| `mcp_remove_server` | `{ name }` | `{ ok, name }`（plugin/connector 来源拒绝） |
| `mcp_set_servers_enabled` | `{ names, enabled }` | `{ servers }` |
| `connectors_list` | — | `{ connectors, plugins }` |
| `connectors_connect` / `connectors_disconnect` | `{ name }` | `{ connector }`（状态 `connected` / `not_connected`，`needs_attention` 连接后修复） |
| `skills_list` | — | `{ skills }` |
| `skills_set_enabled` | `{ name, enabled }` | `{ skill, item }` |
| `skills_delete` | `{ name }` | `{ ok, name }`（`builtIn` 拒绝） |
| `plugins_list` | — | `{ plugins }` |
| `plugins_install` | `{ source, marketplace_source? }` | `{ plugin }`（`plugin@marketplace`，无 `@` 默认 `awesome-copilot`） |
| `plugins_uninstall` | `{ name }` | `{ plugin }` |
| `plugins_set_enabled` | `{ names, enabled }` | `{ plugins }` |
| `marketplaces_list` / `marketplaces_add` / `marketplaces_remove` / `marketplaces_browse` | `{ source?, name? }` | `{ marketplaces }` / `{ marketplace, plugins }` |
| `refresh_mcp_status` | — | `{ servers }` 并广播 `mcp_status` |
| `subscribe_mcp_status` / `unsubscribe_mcp_status` | — | 订阅时向当前连接发送 `mcp_status` 事件 |

同时注册的原版别名：`list_mcp_config_servers`、`add_mcp_config_server`、`update_mcp_config_server`、`remove_mcp_config_server`、
`enable_mcp_config_servers`、`disable_mcp_config_servers`、`check_mcp_reauth`、`list_connector_plugins`、`connect_connector`、
`disconnect_connector`、`list_skills`、`list_global_skills`、`set_skill_disabled`、`delete_personal_skill`、`list_plugins`、
`install_plugin`、`uninstall_plugin`、`enable_plugins`、`disable_plugins`、`update_plugin`、`update_all_plugins`、
`list_plugin_marketplaces`、`add_plugin_marketplace`、`remove_plugin_marketplace`、`browse_plugin_marketplace`、
`authenticate_plugin_marketplace`、`list_agent_extensions`、`set_agent_extension_enabled`、`list_canvas_catalog`、`get_plugin_artwork`。

## 4. 数据持久化

- `records(collection='extensions', id, data, updated_at)`：25 条演示数据，`type` 分布：
  - `mcp` 6（GitHub MCP Server、Playwright、Context7、Figma、Sentry、Azure DevOps）
  - `connector` 4（Slack、Atlassian、Linear、Notion）
  - `plugin` 5（Azure、WorkIQ、GitHub Security、Sentry Triage、Microsoft Foundation）
  - `skill` 5（Impeccable Design、Grill Me、Web Design Guidelines、Code Review、Changelog Writer）
  - `agent-extension` 3（GitHub CLI、Container Tools、Terraform）
  - `canvas` 2（Azure DevOps、GitHub Security）
- `kv('extensions.marketplaces')`：4 个市场（`awesome-copilot`、`copilot-plugins`、`atlassian-copilot-marketplace` 为默认，`contoso-internal` 为组织托管）。
- 首次调用任意命令时若 `records` 中 `extensions` 集合为空则播种；市场列表为空时写入默认值。
- 变更后广播事件：`extensions_changed`、`mcp_status`、`mcp_server_changed`、`connector_status`、`skills_changed`、`plugins_changed`、`marketplaces_changed`；前端 `bindExtensionEvents()` 监听后调用 `loadExtensions()` 刷新。

## 5. 前端数据流

1. 挂载 `ExtensionsView` → `bindExtensionEvents()` + 首次 `loadExtensions()`（并行调用 6 个列表命令）+ `subscribe_mcp_status`。
2. 分区/筛选/搜索为前端本地状态（`extensionStore.surface` / `filter` / `searchQuery`），过滤 `items` 得分区列表；`searchLabelForFilter` 决定 placeholder。
3. 行内动作调用 store 异步动作；挂起操作记录在 `pending[id]`，按钮显示 `Installing…` / `Removing…` / `Uninstalling…` / `Connecting…` / `Disconnecting…`。
4. 错误显示在头部 `role="alert"` 或加载失败空态（带 `Retry`）。
5. 详情/编辑/添加/市场/插件对话框由 `extensionStore.dialog` 驱动；关闭后清空动作错误。

## 6. 视觉与文案约束

- 复用 `frontend/src/styles/original/*.css` 的原版 utility class（`text-body-ui`、`text-body-small`、`text-caption`、`text-title-small`、`text-title-medium`、`rounded-medium`、`border-muted`、`bg-neutral-muted`、`bg-accent-muted`、`bg-button-*`、`shadow-floating-*` 等）。
- 所有用户可见英文文案逐字来自原版 chunk，默认英文；不新增自创文案。
- 图标全部引用 `frontend/public/` 中的原版资源路径（`/featured-assets/*`、`/mcp-icons/*`、`/universe-connectors/*`、`/model-icons/*`）。

## 7. 验证

```bash
npx tsc --noEmit -p shared/tsconfig.json
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
```

- 后端冒烟：`extensions_list` 返回 25 条；`mcp_list_servers` 6 条；`connectors_list` 4 条；`skills_list` 5 条；`plugins_list` 5 条；
  `mcp_save_server` 新增/更新/`remove_mcp_config_server` 删除；`connect_connector` 将 Linear 置为 `connected`；市场新增/列出正常。
- 前端类型检查仅关注 `frontend/src/features/extensions/**`、`frontend/src/stores/extensionStore.ts`、`frontend/src/pages/ExtensionsPage.tsx` 与 `shared/src/domain/extensions.ts`（无错误）。
