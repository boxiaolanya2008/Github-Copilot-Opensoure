# S97 子系统 — R9-D-01 模型提供商与状态栏行为核对

调研记录：`docs/research/97-r9d-verification.md`
测试：`tests/r9d-provider-checks.test.ts`
被核对实现：`frontend/src/features/modelProviders/{catalogSelection.ts,ModelCatalogDialog.tsx,index.tsx}`、`frontend/src/features/conversation/{ConversationStatusBar.tsx,index.ts}`、`frontend/src/features/composer/useComposerModels.ts`（均不归属本任务，只读核对，未修改）。

## 1. 职责

- 为 R9-A-07（Refresh catalog 选模型对话框）与 R9-A-09（会话状态栏上下文圆环 / 模型切换 / 文案清洗 / 模型目录事件刷新）提供独立的行为契约测试与验收记录。
- 发现实现偏差时通过 board 通知原 worker，不越界修改源码。

## 2. 验收入口

| 契约块 | 断言内容 |
|---|---|
| catalog selection 纯函数 | `filterCatalogModels` 大小写/空白；`selectAllModels` 默认全选去重；`toggleModelSelection` 增删不改入参；`applyCatalogSelection` 按 catalog 顺序去重写回 |
| Refresh catalog 对话框 | 打开重置并默认全选；搜索/全选/全不选/单项勾选/计数/空筛选文案；Cancel 不确认不改 Models；Confirm 传回 selected；父组件只在确认时用 `applyCatalogSelection` 写回 `modelsText`，表单取消清空对话框状态 |
| 状态栏结构 | props 契约；状态点、模式、模型按钮、`role=menu` / `menuitemradio` / `aria-checked`、空态 `Open Settings → Model providers`；`status-context-ring` 仅在有 `sessionId` 时渲染，`status-context-popover` `role=dialog` + `Context usage unavailable` + `Retry`，Esc/外点关闭 |
| 文案清洗 | `isPlaceholderModelText` 过滤 UUID / `No model` / sessionId 文本；源码无 `"/No model"` 与 `/${...}` 拼接 |
| 模型目录刷新 | `useComposerModels` 新增 `resolveModelOption` / `describeModelLabel` / `MODEL_CATALOG_CHANGE_EVENTS`，`onServerEvent` 触发 `reload` 且返回清理函数；纯函数 fallback：`Loading models…` -> `No models configured` -> 选中项 -> 默认项 -> `Auto` |
| 文档登记 | `docs/research/97-r9d-verification.md` 与 `docs/subsystems/97-r9d-verification.md` 存在并记录关键符号 |

## 3. 行为边界

- 本任务分支可能早于 R9-A-07/R9-A-09 合并；测试用 `describe.skipIf` 检测实现文件与关键符号是否存在，未合并时契约块跳过而非误报通过，合并后自动执行。
- `docs/INDEX.md`、`tools/audit-coverage.mjs` 的 S94/S95/S96 登记由 R9-A-11 负责，本任务不修改。

## 4. 验证命令

- `npx vitest run tests/r9d-provider-checks.test.ts`
- 在含 R9-A-07/R9-A-09 实现的 origin/master 副本上运行：17 条全部通过。
