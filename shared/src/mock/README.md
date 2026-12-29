# shared/src/mock — 已清空的 Mock 数据目录

按 `docs/RUNTIME-SPEC.md` 第 6 节「无虚拟数据」的要求，本目录下所有演示数据工厂文件（accounts、repositories、workspaces、sessions、pullRequests、issues、workItems、inbox、notifications、extensions、workflows、cloudProjects、spaces、flags、templates、models、yearInReview、activity、security、gists、office、backendRecords、types，共 24 个）已删除。

| 文件 | 现状 |
|---|---|
| `index.ts` | 空导出（`export {}`），不再提供 `createSeedBundle` 或任何 mock 工厂 |
| `README.md` | 本说明 |

真实数据来源：GitHub REST API（`backend/src/github/`）、模型提供商存储与客户端（`backend/src/llm/`、`backend/src/commands/providers.ts`）、本地 SQLite 中的用户操作记录。清理记录与遗留引用见 `docs/CLEANUP.md`。
