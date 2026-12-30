# 95 — 第九轮 B 域子系统登记：对话 / 输入栏 / 工具卡片保真修复（S95 / `r9b-conversation-composer`）

本文档登记 `docs/research/95-r9b-conversation-composer.md` 所列第九轮 B 域改动的模块关系、所有权边界、
测试与验收标准。域号 S95，由 `tools/audit-coverage.mjs` 的 `DOMAINS` 以
`[95, 'r9b-conversation-composer', '第九轮 B 域对话/输入栏保真修复']` 登记（该文件由 R9-A-11 持有，合并后重跑
`node tools/audit-coverage.mjs --write-index` 生成 `docs/INDEX.md` 的 S95 `complete` 行）。

## 模块关系

```
ChatDetailPage.tsx
  ├─ useConversationScroll.ts        滚轮/跟随/回到最新按钮状态
  ├─ ConversationTimeline.tsx        行渲染、唯一复制按钮 + 时间戳
  │    ├─ MessageBubble.tsx / MessageActions.tsx / MarkdownLite.tsx
  │    ├─ ThoughtRow.tsx / ReasoningBlock.tsx / ModelChangeRow.tsx
  │    └─ ToolCallGroup.tsx ── ToolCallRow.tsx ── toolRegistry.tsx
  │         ├─ ToolCardShell.tsx              grid-template-rows 折叠动画
  │         ├─ ViewTool.tsx → DirectoryTree.tsx   目录树渲染
  │         ├─ WriteFileTool.tsx → DiffStat.tsx   Create +N
  │         ├─ DiffToolCard.tsx / FileChangesTool.tsx → DiffStat.tsx
  │         └─ icons.tsx                      图标尺寸常量
  └─ ConversationStatusBar.tsx       A 域所有，B 域只挂载（不修改）

MessageComposer.tsx
  ├─ mentions.ts (findComposerTrigger / applyTriggerSelection)
  ├─ useMentionItems.ts → LibraryMenu.tsx → fileTypeIcons.tsx
  ├─ ComposerFooter.tsx / ComposerModeMenu.tsx / composerStrings.ts / composerIcons.tsx
  └─ ComposerContextMenu.tsx / useComposerModels.ts  A 域所有，不改

features/chats/** + workspaces/{WorkspaceAgentConversationTab,WorkspaceFilesPane}.tsx
  滚动容器与渲染契约核对
```

## 所有权边界

- **本域（B）**：`frontend/src/features/conversation/**`（除 `ConversationStatusBar.tsx`、`UsageSummary.tsx` 与上下文用量弹层）、
  `frontend/src/features/composer/**`（除 `ComposerContextMenu.tsx`、`useComposerModels.ts`）、
  `frontend/src/features/chats/**`、`frontend/src/features/workspaces/WorkspaceAgentConversationTab.tsx` 与
  `WorkspaceFilesPane.tsx`、`frontend/src/features/diff/DiffStat.tsx`、`tests/r9b-*.test.ts`、相关模块 README。
- **A 域（S94）**：登录/设备码、设置、模型提供商对话框、`ConversationStatusBar.tsx`、上下文用量弹层、
  `frontend/src/i18n/catalog.ts` 与 locales。
- **共享登记**：`tools/audit-coverage.mjs`、`docs/INDEX.md`、`docs/COVERAGE.md` 由 R9-A-11 独占；
  `frontend/src/styles/original/**` 不可修改（`css-verify` 基线）。
- **不改动**：后端、桌面壳、`shared/**`。

## 新增/变更文件

| 文件 | 职责 |
|---|---|
| `frontend/src/pages/ChatDetailPage.tsx` | 接入 `useConversationScroll`、滚动到底圆按钮、挂载 A 域 `ConversationStatusBar` |
| `frontend/src/features/conversation/useConversationScroll.ts` | 滚动状态纯函数与滚动跟随即时 hook |
| `frontend/src/features/conversation/DirectoryTree.tsx` | `buildDirectoryTree` 与递归目录树组件 |
| `frontend/src/features/conversation/icons.tsx` | 图标尺寸常量（默认 ≥14px） |
| `frontend/src/features/conversation/ToolCardShell.tsx` / `ToolCallGroup.tsx` / `toolDisclosureStore.ts` | 展开/收起 `grid-template-rows` 动画 |
| `frontend/src/features/conversation/ViewTool.tsx` / `ToolCallRow.tsx` / `WriteFileTool.tsx` | 目录树接入、Create `+N` |
| `frontend/src/features/conversation/DiffToolCard.tsx` / `FileChangesTool.tsx` | `DiffStat` 统计与单一复制控件 |
| `frontend/src/features/composer/mentions.ts` / `types.ts` | `@` 触发与替换修复 |
| `frontend/src/features/composer/fileTypeIcons.tsx` | `resolveFileTypeIcon` 文件类型图标映射 |
| `frontend/src/features/composer/useMentionItems.ts` | 只读加载工作区目录作为 mention 候选 |
| `frontend/src/features/composer/LibraryMenu.tsx` | Library 文件选择弹层 |
| `frontend/src/features/composer/MessageComposer.tsx` / `composerStrings.ts` / `composerIcons.tsx` / `ComposerFooter.tsx` / `ComposerModeMenu.tsx` | Library 集成、chips、按钮、placeholder、底栏状态 |

## 测试与验收

- 单元/契约测试：`tests/r9b-conversation-scroll.test.ts`、`r9b-conversation-rows.test.ts`、
  `r9b-directory-tree.test.ts`、`r9b-tool-disclosure-animation.test.ts`、`r9b-composer-mentions.test.ts`、
  `r9b-composer-ui.test.ts`、`r9b-tool-diff.test.ts`、`r9b-chats-workspaces.test.ts`、
  `r9b-i18n.test.ts`、`r9b-integration.test.ts`、`r9b-conventions.test.ts`。
- 回归测试不回退：`tests/tool-disclosure.test.ts`、`tests/conversation-tools.test.ts`、
  `tests/conversation-components.test.ts`、`tests/composer-menu-v3.test.ts`、`tests/conversation-css.test.ts`、
  `tests/r8-tool-stream-ingest.test.ts`、`tests/line-diff.test.ts`、`tests/r8-sse-smooth.test.ts`。
- 验收：七项用户需求（图 7/10/11/12/13/14/15）各有源码实现与测试断言；`npx tsc --noEmit -p frontend/tsconfig.json`
  通过；`node tools/css-verify.mjs` 通过；S95 的 research/subsystem 文档存在并由 R9-A-11 合并后生成
  `docs/INDEX.md` S95 `complete`。
- 人工验收步骤见 `docs/qa/round9/README.md`。

## 验证命令

```bash
npx vitest run tests/r9b-conventions.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
node tools/css-verify.mjs
```
