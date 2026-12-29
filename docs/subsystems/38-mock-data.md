# 38 — Mock 数据与种子工厂（subsystem）

## 范围

`shared/src/mock/` 下的确定性演示数据工厂，供后端种子、前端离线/演示视图与测试夹具使用。
不依赖任何外部库或运行时状态，不访问网络、时钟或随机数。

| 文件 | 导出工厂 | `SeedBundle` 键 | 数量 |
|---|---|---|---:|
| `types.ts` | 全部 mock 类型与 `SeedBundle` | — | — |
| `accounts.ts` | `createAccountsMock()` | `accounts` | 2 |
| `repositories.ts` | `createRepositoriesMock()` | `repositories` | 3 |
| `workspaces.ts` | `createWorkspacesMock()` | `workspaces` | 4 |
| `sessions.ts` | `createSessionsMock()`、`createSessionMessagesMock()` | `sessions` | 8（含 27 条消息） |
| `pullRequests.ts` | `createPullRequestsMock()` | `pullRequests` | 8 |
| `issues.ts` | `createIssuesMock()` | `issues` | 12 |
| `workItems.ts` | `createWorkItemsMock()`、`createSavedWorkViewsMock()` | `workItems` | 12 |
| `inbox.ts` | `createInboxItemsMock()` | `inboxItems` | 7 |
| `notifications.ts` | `createNotificationsMock()` | `notifications` | 9 |
| `extensions.ts` | `createExtensionsMock()`、`createMcpServersMock()`、`createSkillsMock()`、`createConnectorsMock()`、`createMarketplacesMock()` | `extensions`、`mcpServers`、`skills`、`connectors`、`marketplaces` | 12 / 7 / 5 / 6 / 3 |
| `workflows.ts` | `createWorkflowsMock()`、`createWorkflowRunsMock()` | `workflows`、`workflowRuns` | 8 / 11 |
| `cloudProjects.ts` | `createCloudProjectsMock()` | `cloudProjects` | 3 |
| `spaces.ts` | `createSpacesMock()`、`createCanvasesMock()` | `spaces`、`canvases` | 2 / 8 |
| `flags.ts` | `createFlagsMock()` | `flags` | 12 |
| `templates.ts` | `createTemplatesMock()` | `templates` | 13 |
| `models.ts` | `createModelsMock()` | `models` | 16 |
| `yearInReview.ts` | `createYearInReviewMock()` | `yearInReview` | 1 |
| `activity.ts` | `createActivityFeedMock()` | `activityFeed` | 14 |
| `security.ts` | `createSecurityAlertsMock()` | `securityAlerts` | 9 |
| `gists.ts` | `createGistsMock()` | `gists` | 3 |
| `office.ts` | `createOfficeDocumentsMock()` | `officeDocuments` | 10 |
| `backendRecords.ts` | `createBackendSeedRecords()`、`createPullRequestSeedRows()`、`createIssueSeedRows()`、`createWorkItemSeedRows()`、`createInboxItemSeedRows()`、`createNotificationSeedRows()`、`createExtensionSeedRows()` | 后端 `records` 集合行（`pull_requests` / `issues` / `work_items` / `inbox_items` / `notifications` / `extensions`） | 8 / 12 / 6 / 7 / 9 / 12 |
| `index.ts` | `createSeedBundle()`、`SEED_BUNDLE_VERSION`、`SEED_BUNDLE_GENERATED_AT` | 全部 | — |

## 契约

```ts
import { createSeedBundle, createPullRequestsMock, type SeedBundle } from '@shared/mock/index';
// 或按文件：import { createSessionsMock } from '@shared/mock/sessions';
const bundle: SeedBundle = createSeedBundle();
```

- `createSeedBundle()` 无参数，返回 `SeedBundle`（`version: 1`、`generatedAt: '2026-12-29T09:00:00.000Z'` 及上表各集合）。
- 确定性：所有时间戳、ID、数值为字面量；同一进程内两次调用 `JSON.stringify` 结果完全一致。
- 纯净性：每个工厂在调用内新建数组与对象，返回值的修改不会影响后续调用；不同工厂之间没有共享可变引用。
- 无运行时依赖：只 `import type` 自 `./types`；不依赖 `shared/src/domain/*`、`node:*`、DOM 或 npm 包。
- 返回集合的排序稳定：PR/Issue 按仓库与编号，Workflow runs 按时间倒序，Activity 按时间倒序。

### 模块引用说明

`shared/package.json` 的 `exports` 仅包含 `.`、`./protocol`、`./commands`，未添加 `./mock/*`（基线文件禁止改动）。
前端与测试通过 tsconfig/vite 的 `@shared/*` 路径别名引用 `shared/src/mock/<file>`，例如：

- `import { createSeedBundle } from '@shared/mock';`
- `import { createSessionsMock } from '@shared/mock/sessions';`

后端（Node）若无 `@shared` 别名，请使用相对路径 `../../shared/src/mock/index` 或在 `backend/tsconfig.json`
补充 path；不要改 `shared/package.json`。若需要正式子路径导出，由维护 `shared/package.json` 的成员在
`exports` 中追加 `"./mock": "./src/mock/index.ts"` 与 `"./mock/*": "./src/mock/*.ts"`。

### 类型与领域映射

mock 类型定义在 `shared/src/mock/types.ts`，字段对齐同批成员的领域类型，但不通过 `import type` 耦合：

| Mock 类型 | 对齐的领域类型 / 来源 |
|---|---|
| `Account` | `shared/src/domain/accounts.ts` 的 `Account` |
| `Repository` | `shared/src/domain/repositories.ts` 的 `RepositorySummary`（并保留 `github.ts` `Repository` 的 `visibility`/`private`/`topics`/`license` 等字段） |
| `Workspace` | 原版 workspace 字段（`lifecycleStatus`、`archivedAt`、`repositoryName`、`activeSessionId`、`pullRequestNumber`） |
| `Session` / `SessionMessage` | 原版 session + 消息列表（含 `toolName`/`toolStatus`/`reasoning`） |
| `PullRequestDetail` 及附属类型 | `shared/src/domain/pullRequests.ts` 同名类型（逐字段一致） |
| `IssueDetail` / `IssueComment` / `IssueLabel` | `shared/src/domain/workItems.ts` 的 `IssueDetail` 等 |
| `WorkItem` / `SavedWorkView` | My Work 视图与 `SavedWorkView`（`itemType` 扩展为 `issue \| pull_request`） |
| `InboxItem` | `shared/src/domain/workItems.ts` 的 `InboxItem`（`kind`/`kindLabel`/`choices`/`resolution`） |
| `NotificationRecord` | `shared/src/domain/notifications.ts` 的 `NotificationRecord` |
| `ExtensionItem` / `McpServer` / `Skill` / `Connector` / `PluginMarketplace` | `shared/src/domain/extensions.ts` 的对应类型（`McpServer` 展平 `config`/`status`/`tools` 便于直出列表） |
| `Workflow` / `WorkflowRun` | `shared/src/domain/workflows.ts` 同名类型 |
| `CloudProject` 及附属类型 | `shared/src/domain/workflows.ts` 同名类型 |
| `SpaceRecord` 及 widget/layout 类型 | `shared/src/domain/spaces.ts` 同名类型 |
| `CanvasInstance` | `shared/src/domain/canvases.ts` 的 `CanvasInstance` |
| `FeatureFlag` | 原版 `featureFlagStore` 字段（`key`/`enabled`/`defaultValue`/`rolloutPercentage`） |
| `Template` | 工作流模板与 cloud project 模板的统一模板模型 |
| `ModelInfo` | 原版模型选择器字段（`multiplier`/`reasoningEfforts`/`maxContextTokens`/`billing`） |
| `YearInReview` | 原版 `YearInReviewDialog` 的响应形状（保留 snake_case 字段） |
| `ActivityEvent`、`SecurityAlert`、`Gist`、`OfficeDocument` | 活动/安全/脉冲、Gist、Office 画布与原版 mock 文件树 |

## 不变量

- PR：`commentsCount === comments.length`、`changedFiles === files.length`、
  `additions/deletions === Σ files.additions/deletions`、`headSha === commits.at(-1).sha`、每条 PR 至少 1 个 check 与 1 条 comment。
- Issue：`commentCount === comments.length`；同一仓库内 Issue 编号与 PR 编号不重叠。
- Session：`messageCount === messages.length`、`lastMessagePreview === messages.at(-1).content`；
  `workspaceId` 存在于 `workspaces`，`model` 存在于 `models`。
- Workspace：`activeSessionId` 存在于 `sessions`，`pullRequestNumber` 指向同仓库 PR。
- WorkItem / Run / Canvas / Space：引用的 Issue、PR、Session、Workflow、Office 文档、Gist 均存在；
  Space 的 `layout.columns` 与 widget 集合互为子集。
- 图标路径只引用 `frontend/public/` 下已存在的资产（`model-icons`、`mcp-icons`、`connector-icons`、`featured-assets`、`canvas-icons`）。

## 后端 records 桥接（`backendRecords.ts`）

`createBackendSeedRecords()` 返回 `Record<collection, Array<{ id: string } & Record<string, unknown>>>`，可直接写入
`records` 表（`upsertRecord(db, collection, row.id, row)` 或按 `item.id` 遍历的 seed 循环），集合名与记录形状
对齐后端领域命令实际读取的列：

| collection | 记录 id | data 形状 | 读取命令 |
|---|---|---|---|
| `pull_requests` | `${owner}/${repo}#${number}` | `PullRequestDetail`（含 `comments/files/requestedReviewers/labels/owner/repo`） | `backend/src/commands/pullRequests.ts` |
| `issues` | `${owner}/${repo}#${number}` | `IssueDetail`（`labels` 为 `{name,color}` 对象） | `backend/src/commands/workItems.ts` |
| `work_items` | 视图 `id` | `SavedWorkView` | `backend/src/commands/workItems.ts` |
| `inbox_items` | 条目 `id` | `InboxItem` | `backend/src/commands/workItems.ts` |
| `notifications` | 通知 `id` | `NotificationRecord` | `backend/src/commands/notifications.ts` |
| `extensions` | 扩展 `id` | `ExtensionItem` | `backend/src/commands/extensions.ts` |

从旧版 `backend/src/seed.ts`（`pr_*` / `issue_*` 旧形状）迁移时：清空这些 collection 的旧行后再写入桥接行
（`pull_requests`、`issues` 至少必须清理，否则 `pulls_list` 会读到缺少 `comments/files/requestedReviewers`
的旧记录），并递增 `SEED_VERSION` 让已有数据库重新执行种子。已在内存 SQLite 上实测：写入桥接行后
`pulls_list` 返回完整 `PullRequestSummary` 列表、`issues_list` 返回 `{name,color}` 标签、`issues_get` 正常、
`notifications_list` / `list_inbox_issues` 正常。

## 验证

- `npx tsc --noEmit -p shared`：`shared/src/mock/**` 零错误。
- 运行时脚本（tsx）检查：确定性一致、全部交叉引用不变量通过（详见 `docs/research/38-mock-data.md` §5）。

## 维护

- 领域字段调整时同步 `shared/src/mock/types.ts` 与对应工厂；新增领域时在同一目录新增 `<domain>.ts`
  并在 `index.ts` 的 `SeedBundle` / `createSeedBundle()` / 再导出列表登记。
- 不要向工厂内引入时钟、随机数或 I/O；需要新示例数据时直接追加字面量并保持编号/外键一致。
- T30（2026-12-29）：v3 已停用种子注入（空库启动），本目录仅作确定性夹具与参考；离线验证改用 `scripts/dev-fakes.mjs`。
