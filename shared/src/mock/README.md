# shared/src/mock — 确定性 Mock 数据工厂

纯数据工厂，无外部依赖；对外提供各领域 `createXxxMock()` 与统一入口 `createSeedBundle()`。

| 文件 | 职责 |
|---|---|
| `types.ts` | 全部 mock 数据类型与 `SeedBundle` |
| `accounts.ts` | `createAccountsMock` — octocat / mona |
| `repositories.ts` | `createRepositoriesMock` — octocat/hello-world、octocat/copilot-desktop、github/hub |
| `workspaces.ts` | `createWorkspacesMock` |
| `sessions.ts` | `createSessionsMock`、`createSessionMessagesMock` |
| `pullRequests.ts` | `createPullRequestsMock` — 含 checks / comments / files / commits |
| `issues.ts` | `createIssuesMock` — 含 comments |
| `workItems.ts` | `createWorkItemsMock`、`createSavedWorkViewsMock` |
| `inbox.ts` | `createInboxItemsMock` |
| `notifications.ts` | `createNotificationsMock` |
| `extensions.ts` | `createExtensionsMock`、`createMcpServersMock`、`createSkillsMock`、`createConnectorsMock`、`createMarketplacesMock` |
| `workflows.ts` | `createWorkflowsMock`、`createWorkflowRunsMock` |
| `cloudProjects.ts` | `createCloudProjectsMock` |
| `spaces.ts` | `createSpacesMock`、`createCanvasesMock` |
| `flags.ts` | `createFlagsMock` |
| `templates.ts` | `createTemplatesMock` |
| `models.ts` | `createModelsMock` |
| `yearInReview.ts` | `createYearInReviewMock` |
| `activity.ts` | `createActivityFeedMock` |
| `security.ts` | `createSecurityAlertsMock` |
| `gists.ts` | `createGistsMock` |
| `office.ts` | `createOfficeDocumentsMock` |
| `backendRecords.ts` | `createBackendSeedRecords()` 及 `createPullRequestSeedRows()` / `createIssueSeedRows()` 等：把 mock 转为后端 `records` 集合行（`{ id, ...data }`），字段与 `pull_requests`/`issues`/`work_items`/`inbox_items`/`notifications`/`extensions` 领域命令期望的形状一致 |
| `index.ts` | `createSeedBundle()`、`SEED_BUNDLE_VERSION`、`SEED_BUNDLE_GENERATED_AT` 与全部再导出 |

用法：

```ts
import { createSeedBundle } from '@shared/mock';
import { createPullRequestsMock } from '@shared/mock/pullRequests';
```

`shared/package.json` 未声明 `./mock/*` 子路径导出；前端/测试经 `@shared/*` 别名引用，后端请用相对路径。
字段映射、数据不变量与调研依据见 `docs/research/38-mock-data.md` 与 `docs/subsystems/38-mock-data.md`。
