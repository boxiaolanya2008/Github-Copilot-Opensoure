# R20 调研：扩展 / MCP / 技能 / 连接器（Customize）

> 来源：`github-app-no-soure/files/github-exe-extracted/assets/` 下与 Customize 相关的压缩 chunk。
> 所有界面文案、class 名、图标路径均从原版 bundle 逐字抽取；实现位于 `shared/src/domain/extensions.ts`、
> `backend/src/commands/extensions.ts`、`frontend/src/features/extensions/**`、`frontend/src/stores/extensionStore.ts`、
> `frontend/src/pages/ExtensionsPage.tsx`。

## 1. 来源切片

| 源 chunk | 大小 | 作用 |
|---|---:|---|
| `ExtensionsView-Bttbjh8Y.js` | 475 KB | 主视图：Customize 页面、Browse/Installed/From your organization、类型筛选、列表行、菜单、详情、MCP 表单入口、市场管理、安装/启用/配置动作 |
| `McpSettingsView-DrslKCTg.js` | 8 KB | MCP server 状态图标（Connecting… / Connected / Connection failed / Sign in required / Authenticating… / Refreshing…）、Add server 选择器（搜索 `Search MCP servers...`、空态 `No matching MCP servers found`、`Add custom server`） |
| `mcpServerPresentation-B9Jys0_g.js` | 0.3 KB | MCP server 显示名：`displayName || name`，带 connectorName 时追加 `(connectorName)` |
| `useMcpCatalogPolicy-D411cqo4.js` | 221 KB | MCP 配置模型：`local` / `http` / `sse`，命令行 `npx` / `docker` / `dnx` / `uvx`，表单文案与校验，目录服务器预置配置 |
| `mcpActions-JHeM3-7p.js` | 36 KB | 连接器动作与错误码：`connect_connector`、`disconnect_connector`、`check_mcp_reauth`、`refresh_mcp_status`、`remove_mcp_config_server`，连接器状态集合 |
| `extensionHelpers-BaQdscRs.js` | 81 KB | skill/extension 显示辅助：来源标签 `Built-in` / `Personal` / `Plugin` / `Remote` / `Other`、`Marketplace: ...`、`GitHub: ...`、连接器 offer 标识 |
| `extensionsFeatured-CKLzzIF3.js` | 10 KB | Featured 条目数据（MCP / Plugins / Skills / Canvas 共 14 条）与搜索匹配函数、`Editor’s picks` |
| `customizeFeeds-DHpGErLj.js` | 8.8 KB | 组织策略横幅、canvas 加载失败汇总（`Failed to load.` / `Failed to start or stopped unexpectedly.`） |
| `PendingMarketplaceRow-BiKUU5Gw.js` | 10 KB | 移除 marketplace 确认（`Remove <name>?`、`Removing this marketplace will also uninstall:`、`Remove and uninstall`）与 `add/remove_plugin_marketplace`、`authenticate_plugin_marketplace` |
| `pluginMarketplaceCatalog-Cw5Yt-7Y.js` | 0.7 KB | `list_plugin_marketplaces`、`browse_plugin_marketplace` |
| `pluginUpdateSettingsStore-CljMEduc.js` | 0.5 KB | 自动更新开关持久化 `plugin-update-settings` |
| `connectorConnectionStore-8CVlNKEs.js` | 1.4 KB | 连接器操作状态机（idle / connecting / authenticating / disconnecting）、`cancel` / `cancelAll` / `clearAuthorizationErrors` |
| `useConnectorCatalogSync-CmYky5ka.js` | 1.5 KB | 连接/账户变化时刷新 MCP 状态并 `refresh_mcp_status` |
| `accessibleConnector-DUeXT42S.js` | 0.5 KB | 从 `connectorIds` 找到对应 connector plugin 作为可访问入口 |
| `SkillsLoadErrorsBanner-JrUO5tf1.js` | 2.2 KB | 技能加载失败横幅（`Affected repositories: ...` / `Affected repositories include ...`） |
| `globalSkillIdentity-D3TVhEjz.js` | 0.3 KB | skill 身份键 `name + source + projectPath + path` |
| `skills-CNWbsiVA.js` | 0.1 KB | skill 路径切分与末段名称 |
| `extensionGists-CFRk7yNh.js` | 2.7 KB | gist/repo URL 识别、`share_extension_gist`、`install_extension_from_url` |
| `appExtensionCanvases-CC4kgK9n.js` | 0.1 KB | `closeAppExtensionCanvas` |
| `mcpAppConsentStore-CVTiDyXP.js` | 9.2 KB | MCP App 渲染一致性与同意提示遥测（`mcp-app-consent/v2`） |
| `mcp-icons/`、`connector-icons/`、`universe-connectors/`、`featured-assets/` | — | 已复制到 `frontend/public/`，引用保持原路径 |

## 2. 原版页面结构与文案

### 2.1 标题、分区标签、类型筛选

- 标题：`Customize`（分类标签存在时为 `sr-only` 的 `h1`，位于 header 内）
- 顶部 header 来自 `category-header-shell-B6tDPWBo.js`：`header` 含 `data-customize-category-header-row`、`data-customize-category-drag-region`，搜索框宽度 `w-64 @max-[34rem]:w-48 @[48rem]:w-80 @[64rem]:w-96`
- 顶部分区标签（`aria-label="Customize sections"`，`data-customize-category-tabs-root`）：`Browse`（`discover`）、`Installed`（`installed`）、`From your organization`（`organization`）
- 类型筛选（`All types`，触发器 `aria-label="Filter by type: <label>"`、`data-testid="customize-type-filter-trigger"`）：`All types` / `MCP` / `Plugins` / `Skills` / `Extensions` / `Canvas`
- 连接器不单独作为筛选项，`connector` 条目在 `MCP` 筛选中显示（原版 `Dl`：`e===connector ? t===mcp : e===t`）
- 类型描述：
  - MCP：`External tools and data for agents.`
  - Plugins：`Preconfigured Copilot capabilities.`
  - Skills：`Resources for specialized tasks.`
  - Extensions：`Extensions from plugins or direct installs.`
  - Canvas：`Agent-driven workflow interfaces.`
  - Connectors：`External context and actions.`
- 搜索框 placeholder（原版规则）：
  - organization：`Search your organization’s plugins…`
  - installed all：`Search installed…`；installed + 类型：`Search installed <searchLabel>…`
  - discover all：`Search MCP servers, plugins, skills and more…`；discover + 类型：`Search <searchLabel>…`
- 清空按钮：`Clear search`
- 空搜索：`No results`

### 2.2 Header 动作菜单

- 添加按钮：`Add`（`aria-label="Add extension"`，`data-testid="extensions-add-menu-trigger"`）
  - `MCP Server…`（`data-testid="extensions-add-menu-mcp"`）
  - `Plugin…`（`data-testid="extensions-add-menu-plugin"`）
  - `Skill` → `Install…` / `Create…`（`extensions-add-menu-skill` / `extensions-add-menu-install-skill` / `extensions-add-menu-skills`）
  - `Canvas from URL…`（`data-testid="extensions-add-menu-canvas"`）
- 头部溢出菜单：`Install plugin…`、`Manage marketplaces…`

### 2.3 列表区（Installed）

- 分区标题（`Sg` 定义）：`MCP Servers` / `Plugins` / `Skills` / `Extensions` / `Canvas` / `Connectors`
- 分区标题行包含描述与 `Learn more`（`aria-label="Learn more. Opens in a new browser tab."`，链接 github docs）、数量、操作按钮
- 空态：`You don’t have any <emptyLabel> installed.`（`MCP servers` / `plugins` / `skills` / `extensions` / `canvas extensions` / `connectors`）
- 搜索无结果（`pf` 组件）：标题 `No results`，正文 `No <resourceLabel> match "<query>".`，按钮 `Clear search`（原版使用直引号）
- 整页空态：`Nothing installed` / `Browse the catalog to find MCP servers, plugins, skills, extensions, and canvases.` / `Browse catalog`
- 组织空态：`Your organization hasn’t shared any plugins.`
- 失败态：`Couldn’t load extensions`、`Couldn’t load MCP servers`、`Couldn’t load canvas extensions`、`Couldn’t load connectors.`、`Loading plugins…`、`Loading extensions…`、`Retry`
- 提示：`Extensions are turned off in Copilot settings.`

### 2.4 行项与动作

- 行项属性：`data-customize-item-id`（`mcp-<name>` / `plugin-<id>` / `skill-<key>` / `connector-<name>` / `canvas-…`）、`data-customize-list-item-key`
- 开关：`role="switch"`，禁用原因如 `Disabled in config`
- MCP 状态：`Connecting…`、`Connected`、`Connection failed`、`Sign in required`、`Authenticating…`、`Refreshing…`
- 连接器状态：`Connected`、`Connect`、`Reconnect`、`Disconnecting…`、`Awaiting consent`、`Unavailable`、`Checking connector…`
- 行操作菜单：`Edit configuration`、`Enable` / `Disable`、`Sign in`、`Remove`、`Uninstall`、`Uninstall plugin`、`Enable plugin` / `Disable plugin`、`Copy path`、`Details`
- 插件详情文案：`Added plugins are turned on for new chats. You can turn it off or remove it from Plugins.`
- 技能删除提示：`This will remove the personal skill and its files. You can add it back later.`
- 自定义连接器：`Custom connector`、`Delete connector?`、`Disconnect connector?`、`Disconnect, then connect again to repair this connector.`

### 2.5 主题（Featured）

- 区块标题：`Editor’s picks`，描述 `Standout ways to customize Copilot.`
- 分类标题与描述：
  - `MCP` / `Featured MCP servers.` / `Popular MCP servers to help you get started.`
  - `Plugins` / `Featured plugins.` / `Plugins that add useful tools and expertise.`
  - `Skills` / `Featured skills.` / `Skills that expand how Copilot works.`
  - `Canvas` / `Featured canvas extensions.` / `Interactive surfaces for focused workflows.`
- 搜索辅助：`Search `<searchLabel>`…`；`Catalog layout`：`Cards` / `Rows`

### 2.6 MCP 表单（Add / Edit server）

- 标题：外层 `Add MCP server`，表单标题 `Edit server` / `Add server`；提交按钮 `Add server` / `Save`，取消 `Cancel`
- 字段与文案（`useMcpCatalogPolicy-D411cqo4.js`）：
  - `Name`；错误 `Use a name with at most 100 characters.`
  - `Type`：`Local` / `HTTP` / `SSE`（`Ki = {local:'Local', http:'HTTP', sse:'SSE'}`）
  - Local：`Command`（placeholder `npx`）；错误 `Error: Command is required.`；`Arguments`（optional，placeholder `/tmp`，说明 `Separate arguments with spaces, or enter a JSON array if an argument contains spaces or is empty.`）
  - HTTP / SSE：`URL`（placeholder `https://api.example.com/mcp/`；说明 `Enter a public HTTPS MCP URL without credentials or a fragment.`；错误前缀 `Error: `）
  - `Advanced configuration`（折叠区，可选字段）：`Environment variables`（optional，`API_KEY` / `your-api-key`，说明 `Set environment variables for the server process.`）、`Headers`（optional，`X-Example` / `value`，说明 `Send additional headers with each request.`）、`Timeout`（optional，`Seconds`）、`Authentication type`（`No authentication` / `OAuth`）、`Availability`（`This computer` / `All environments`；非 OAuth 说明 `Only OAuth servers can be available in all environments.`，已添加后 `Availability can't be changed after adding a server.`）
- Add server 选择器（McpSettingsView）：`Add server`、`Search MCP servers...`、`No matching MCP servers found`、`Add custom server`、`Add MCP server`
- 原版目录预置配置：
  - `microsoft/markitdown`：local，`uvx markitdown-mcp`
  - `io.github.upstash/context7`：local，`npx -y @upstash/context7-mcp@1.0.31`
  - `io.github.ChromeDevTools/chrome-devtools-mcp`：local，`npx -y chrome-devtools-mcp@1.7.0`
  - `microsoft/playwright-mcp`：local，`npx -y @playwright/mcp@latest`
  - `io.github.github/github-mcp-server`：local，`docker run -i --rm -p 127.0.0.1:8085:8085 -e GITHUB_OAUTH_CALLBACK_PORT=8085 ghcr.io/github/github-mcp-server:1.10.1`
  - `oraios/serena`：local，`uvx --from git+https://github.com/oraios/serena serena start-mcp-server --context ide-assistant`
  - `io.github.netdata/mcp-server`：http `https://app.netdata.cloud/api/v1/mcp`
  - `makenotion/notion-mcp-server`：sse `https://mcp.notion.com/sse`
  - `com.microsoft/azure`：local，`dnx Azure.Mcp@3.0.0-beta.37 server start`

### 2.7 Marketplace 与 Plugin

- `Add marketplace`：说明 `Add a marketplace to browse and install plugins.`；placeholder `owner/repo, Git URL, or local path`；按钮 `Add` / `Adding marketplace…`；提示 `Only add marketplaces you trust.`；错误 `Couldn’t add marketplace. Marketplace source is required.`
- `Manage marketplaces`：`Add marketplace`、`Done`、空态 `No marketplaces added.`、`Managed by your organization.`
- 移除确认：`Remove <name>?`、`Removing this marketplace will also uninstall:`、`Cancel`、`Remove and uninstall`
- `Install plugin`：说明 `Use format plugin@marketplace. Plugins can add skills, agents, MCP servers, and hooks. Only install plugins from sources you trust.`；placeholder `plugin@marketplace`
- 列表状态：`All plugins from this marketplace are installed.`、`No plugins from this marketplace match your search.`、`Expand a marketplace to browse its plugins.`、`Refresh catalog`、`Checking for updates…`

### 2.8 技能来源分组与分类

- 分组标签：`Installed from catalog`、`Other`、`Built-in`、`Personal`、`Plugin`、`Repository`、`Custom skill directories`
- 个人目录：`~/.copilot/skills`、`~/.agents/skills`、`~/.claude/skills`
- 技能分类（`SKILL_GROUP_CATEGORIES`）：`All`、`Plan`、`Build`、`Review`、`Test`、`Ship`、`Monitor`、`Design`、`Knowledge`、`Data`、`Communication`
- 徽章：`GitHub verified`
- 安装技能文案：`Check what this Skill adds, then add it.`；`Only install skills from sources you trust.`；`Drop a skill folder or ZIP`；`Choose a skill folder` / `Choose a skill ZIP`

## 3. RPC 命令（从原版字符串抽取）

在 `ExtensionsView-*`、`mcpActions-*`、`PendingMarketplaceRow-*`、`pluginMarketplaceCatalog-*`、`useMcpCatalogPolicy-*`、
`useWebSocketTransport-*` 等 chunk 中出现过的原始命令：

| 命令 | 说明 |
|---|---|
| `list_mcp_config_servers` | 列出 MCP server 配置 |
| `add_mcp_config_server` | 新增 MCP server（`name`、`config`） |
| `update_mcp_config_server` | 更新 MCP server（`old_name`、`name`、`config`） |
| `remove_mcp_config_server` | 删除 MCP server |
| `enable_mcp_config_servers` / `disable_mcp_config_servers` | 批量启用/禁用（`names`） |
| `refresh_mcp_status` | 刷新 MCP 状态 |
| `subscribe_mcp_status` / `unsubscribe_mcp_status` | 订阅/取消 MCP 状态（可带 `include_connectors`、`connector_account_id`） |
| `check_mcp_reauth` | 检查 MCP 重新授权 |
| `list_connector_plugins` | 列出连接器（`connector_account_id`） |
| `connect_connector` / `disconnect_connector` | 连接/断开连接器 |
| `list_global_skills` / `list_skills` | 列出技能 |
| `set_skill_disabled` | 启用/禁用技能（`name`、`disabled`） |
| `delete_personal_skill` | 删除个人技能（`name`、`expected_hash`） |
| `install_personal_skill_bundle` / `save_personal_skill` | 安装/保存个人技能 |
| `list_plugins` | 列出插件 |
| `install_plugin` | 安装插件（`source`、`marketplace_source`） |
| `uninstall_plugin` | 卸载插件（`name`、`direct_source_id`） |
| `enable_plugins` / `disable_plugins` | 批量启用/禁用插件（`names`） |
| `update_plugin` / `update_all_plugins` | 更新插件 |
| `list_plugin_marketplaces` | 列出市场 |
| `add_plugin_marketplace` / `remove_plugin_marketplace` | 添加/移除市场 |
| `browse_plugin_marketplace` | 浏览市场插件 |
| `authenticate_plugin_marketplace` | 市场认证 |
| `get_plugin_artwork` | 获取插件美术资源 |
| `list_agent_extensions` / `set_agent_extension_enabled` | 列出/启用扩展（`extension_id`、`enabled`） |
| `list_canvas_catalog` | 列出 canvas 扩展 |
| `share_extension_gist` / `install_extension_from_url` | 分享/从 URL 安装扩展 |

## 4. 数据与状态模型

- `ExtensionsView` 统一把 MCP、Plugins、Skills、Extensions、Canvas、Connectors 映射为 `ExtensionItem`（`type` 区分）。
- 类型到筛选映射：`mcp-servers → mcp`、`plugins → plugin`、`skills → skill`、`agent → agent-extension`、`canvas → canvas`；`connector` 在 `MCP` 筛选中显示（`Dl` 函数）。
- MCP 传输：`local` / `http` / `sse`；`local` 命令行为 `npx` / `docker` / `dnx` / `uvx`。
- 连接器操作状态（`connectorConnectionStore`）：`operations[connectorName] = { phase: idle|connecting|authenticating|disconnecting, error }`，`connectionRevision` 递增。
- 技能身份（`globalSkillIdentity`）：`{ name, source, projectPath, path }`，排序键 `JSON.stringify([name, source, projectPath ?? '', path ?? ''])`。
- 技能来源目录与显示名（`extensionHelpers`）：`builtin → Built-in`、`personal → Personal`、`project → Project: <project>`、`plugin → Plugin: <pluginName>`、`remote → Remote`、默认 `Other`。
- 插件来源文案：`Marketplace: <marketplace>`、`GitHub: <owner/repo>`、`Built-in`。
- Featured 数据（`extensionsFeatured`：4 MCP、2 Plugins、2 Skills、6 Canvas）在原版 bundle 中存在，当前实现不加载演示推荐数据。

## 5. 与计划的差异 / 缺口

- 原版 `ExtensionsView` 包含完整目录搜索（GitHub 目录分页、限流倒计时、技能安装审核、canvas 安装、MCP 同意弹窗、插件操作进度浮层）。本切片实现了核心的 `Installed` 列表与 `Browse`/`From your organization` 分区、类型筛选、搜索、列表行、安装/卸载/启用/配置/连接器说明/MCP 表单与 GitHub 仓库搜索；插件市场化、Skills 安装审核、Canvas 安装、Featured 推荐和目录远程分页未还原，`Browse` 仅提供真实 GitHub 仓库搜索，`From your organization` 固定显示空态 `Your organization hasn’t shared any plugins.`。
- 原版 `McpSettingsView` 用在设置页（R06）；本切片的 `McpServerDialog` 复刻了它的表单字段、标题与校验文案（`Local`/`HTTP`/`SSE`、`Advanced configuration`、`Enter a public HTTPS MCP URL without credentials or a fragment.`），但未实现 Add server 选择器（目录预置项）以及 `Authentication type` / `Availability` 字段（当前配置契约不持久化这两个属性，避免假 UI）。
- 原版类型筛选含 `Plugins` 与 `Canvas`；本切片数据模型只有 MCP / Skills / Extensions / Connectors，筛选器相应为 `All types` / `MCP` / `Skills` / `Extensions`，连接器条目归入 `MCP` 筛选。
- 原版 `Add` 菜单含 `Plugin…`、`Skill` 子菜单与 `Canvas from URL…`；本切片仅提供 `MCP Server…` 与 `Extension…`（真实可保存的配置），其余菜单项与头部 `Manage marketplaces…` 未实现。
- 契约要求的通用命令（`extensions_list` / `extensions_install` / `extensions_uninstall` / `extensions_set_enabled` / `mcp_list_servers` / `mcp_save_server` / `connectors_list` / `skills_list`）与上述原版命令在 `backend/src/commands/extensions.ts` 同时注册，原版命令名作为别名。

## 6. 实现对齐记录（2026-12-29）

- Header 按 `category-header-shell` 重构：`sr-only` 标题 `Customize`、`role="tablist" aria-label="Customize sections"` 的 `Browse` / `Installed` / `From your organization` 标签、`data-customize-category-header-row` / `data-customize-category-drag-region` / `data-customize-category-tabs-root`、响应式搜索宽度 class。
- 搜索 placeholder / aria-label 按原版 `Or`/`jr` 规则随 surface 与 filter 变化；类型筛选用 Popover 下拉，`aria-label="Filter by type: <label>"` 与 `data-testid="customize-type-filter-trigger"`。
- 分区标题改为 `MCP Servers` / `Skills` / `Extensions` / `Connectors`，含原版描述与 `Learn more`（新标签页链接 docs.github.com）；空态为 `You don’t have any <label> installed.`；整页空态为 `Nothing installed` + `Browse catalog` 按钮；组织空态为 `Your organization hasn’t shared any plugins.`；搜索无结果文案 `No <label> match "<query>".`。
- 删除原版不存在的自造底部计数 footer；`Add` 按钮补齐 `aria-label="Add extension"` 与 `data-testid="extensions-add-menu-trigger"`。
- `ExtensionRow` 菜单 `Edit` 改为原版 `Edit configuration`。
- `McpServerDialog`：传输类型标签改为 `Local`/`HTTP`/`SSE`；编辑标题 `Edit server`；URL placeholder / 提示 / `Error:` 前缀、Arguments placeholder `/tmp`、Advanced configuration 折叠区与字段说明均按原版逐字对齐。
