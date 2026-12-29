# CLEANUP — 虚拟/演示数据清理记录

> 依据：`docs/RUNTIME-SPEC.md` 第 6 节「无虚拟数据」。负责人：clean-01。清理日期：2026-12-29。

## 1. 已完成的清理

### 1.1 删除 `shared/src/mock/**` 演示数据工厂

删除 24 个文件，目录仅保留 `index.ts` 与 `README.md`：

| 已删除文件 | 原职责 |
|---|---|
| `accounts.ts` | `createAccountsMock`（octocat / mona） |
| `activity.ts` | `createActivityFeedMock` |
| `backendRecords.ts` | `createBackendSeedRecords` 及各类 `create*SeedRows` |
| `cloudProjects.ts` | `createCloudProjectsMock` |
| `extensions.ts` | 扩展/MCP/技能/连接器/市场 mock |
| `flags.ts` | `createFlagsMock` |
| `gists.ts` | `createGistsMock` |
| `inbox.ts` | `createInboxItemsMock` |
| `issues.ts` | `createIssuesMock` |
| `models.ts` | `createModelsMock` |
| `notifications.ts` | `createNotificationsMock` |
| `office.ts` | `createOfficeDocumentsMock` |
| `pullRequests.ts` | `createPullRequestsMock` |
| `repositories.ts` | `createRepositoriesMock` |
| `security.ts` | `createSecurityAlertsMock` |
| `sessions.ts` | `createSessionsMock`、`createSessionMessagesMock` |
| `spaces.ts` | `createSpacesMock`、`createCanvasesMock` |
| `templates.ts` | `createTemplatesMock` |
| `types.ts` | mock 类型与 `SeedBundle` |
| `workItems.ts` | `createWorkItemsMock`、`createSavedWorkViewsMock` |
| `workflows.ts` | `createWorkflowsMock`、`createWorkflowRunsMock` |
| `workspaces.ts` | `createWorkspacesMock` |
| `yearInReview.ts` | `createYearInReviewMock` |
| `README.md` | 已改写为「已清空」说明 |

保留文件：

- `shared/src/mock/index.ts`：改写为空导出 `export {};`，不再导出 `createSeedBundle`、`SEED_BUNDLE_VERSION`、`SEED_BUNDLE_GENERATED_AT` 或任何 `createXxxMock`。
- `shared/src/mock/README.md`：改写为清理后说明。

### 1.2 清空 `backend/src/seed.ts`

- 删除全部内联 `seedData`（accounts/repositories/workspaces/sessions/session_messages/models/feature_flags/projects/templates/gists/activity）、`createBackendSeedRecords()` 域种子、`LEGACY_V1_RECORDS`/`LEGACY_V2_RECORDS` 迁移逻辑及 `seedAppStateValues`。
- 保留导出契约 `SEED_VERSION`、`SeedSummary`、`seedDatabase(db)`，`seedDatabase` 改为空实现：不写入任何记录或 kv，固定返回 `{ seeded: false, version: SEED_VERSION, inserted: {} }`。
- `backend/src/index.ts` 中 `seedDatabase(db)` 调用与 `if (seed.seeded)` 日志逻辑无需修改，启动时不再输出 `seeded` 行。

## 2. 受影响引用（grep `shared/src/mock` 全仓结果）

grep 范围：全仓 `*.ts`/`*.tsx`/`*.mjs`/`*.js`/`*.json`，排除 `node_modules`、`github-app-no-soure`、`dist`、`.git`、`docs`。

| 引用位置 | 原引用内容 | 状态 |
|---|---|---|
| `backend/src/seed.ts:2` | `createBackendSeedRecords` from `shared/src/mock/backendRecords` | 已随本次清理移除 |
| `backend/src/commands/workItems.ts:29-33` | `createInboxItemSeedRows`、`createIssueSeedRows`、`createWorkItemSeedRows` from `../../../shared/src/mock/backendRecords` | **仍存在，需该文件负责人处理** |
| `tools/audit-coverage.mjs:53` | 仅字符串标签 `'Mock 数据与种子工厂'` | 无需处理 |

### 需要处理 `backend/src/commands/workItems.ts`

该文件属于其他成员，本次未改动。`backend` typecheck 目前唯一报错：

```
backend/src/commands/workItems.ts(33,8): error TS2307: Cannot find module '../../../shared/src/mock/backendRecords'
```

需移除：

- 第 29–33 行的 `shared/src/mock/backendRecords` import；
- 第 274–289 行 `ensureSeeds(db)` 函数；
- 所有 `ensureSeeds(db);` 调用点：第 314、342、365、416、432、447、459、471、485、498、518、529、536、551、557、581、599 行。

前端 `frontend/src`、测试 `tests/`、`shared/src/index.ts` 均无对 `shared/src/mock` 的引用。

## 3. 其他残留演示/种子逻辑（不在本次 files_owned，建议后续处理）

以下为 grep `seed` 发现的内联种子/演示数据，需各文件负责人按第 6 节清理：

- `backend/src/commands/accounts.ts:55-76`：`seedAccount()` 自动写入演示账户。
- `backend/src/commands/core.ts:151-187`：模型提供商与模型列表的内联 `seeded` 数据。
- `backend/src/commands/diagnostics.ts:114-115, 356-406`：`seedEvents` 平台事件演示数据。
- `backend/src/commands/extensions.ts:62-86, 610-614, 702`：`seedMarketplaces()`、`seedItems()`、`seedIfEmpty()`。
- `backend/src/commands/git.ts:406`：`createDemoWorkspace(workspaceId)`。
- `backend/src/commands/notifications.ts:56-100, 146`：`seedNotifications()`。
- `backend/src/commands/pullRequests.ts:512, 976`：`seed: PullRequestDetail[]`。
- `backend/src/commands/repositories.ts:475, 895`：`seedRepositories()`。
- `backend/src/commands/spaces.ts:45, 141`：默认 space 种子（`SEEDED_KV_KEY`）。

> `backend/src/github/demo-data.ts` 在工作区中已被标记删除（`git status` 显示 `D`），非本次操作。

## 4. 后续建议

1. 由 `workItems.ts` 负责人删除 `ensureSeeds` 及其调用，使 `npm run typecheck` 恢复 0 错误；命令层不再做「空库自动补种子」，空库直接返回真实空列表。
2. 已存在的本地 SQLite 数据库里可能残留旧种子记录（`seed:version` / `app_state:values` 及旧 records）；如需彻底干净，删除本地 db 文件后重启，或后续增加一次性迁移清理旧种子 id。
3. 文档层面：`docs/research/38-mock-data.md`、`docs/subsystems/38-mock-data.md` 仍在描述已删除的 mock 工厂，建议由文档负责人改写为「已移除」状态或以真实数据层文档替代。
4. `tools/audit-coverage.mjs:53` 的任务标签 `'Mock 数据与种子工厂'` 可更新为清理说明，避免与新任务目标不符。
