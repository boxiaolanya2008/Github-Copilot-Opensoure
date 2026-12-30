# 95 — 第九轮 B 域：对话区 / 输入栏 / 工具卡片保真修复调研（R9-B-01..12）

域号 S95，slug `r9b-conversation-composer`。对应第九轮用户截图图 7、图 10、图 11、图 12、图 13、图 14、图 15，
覆盖对话时间线、工具卡片、输入栏、会话/工作区列表与工具 diff；不包含登录/设置/modelProviders 与
`ConversationStatusBar.tsx` / 上下文用量弹层（第九轮 A 域，S94）。

## 原版依据（bundle 仅作数据）

反编译产物位于 `github-app-no-soure/files/github-exe-extracted/assets/`：

| chunk | 证据 |
|---|---|
| `ConversationLoadingRow-DKNSjd_p.js` | 思考行完成文案 `function ot(e,t){return \`Thought for ${e===null||t===null||t<=e?1:Math.max(1,Math.floor((t-e)/1e3))}s\`}`；加载行 `spinnerSlotClassName:\`size-3.5\``、`timerClassName:\`text-muted\`` |
| `Conversation-DTjFx5aJ.js` | 工具行/分组状态图标 `size-3.5`（14px）、`size:14`、`className:\`text-muted\``；chevron `size-3.5 transition-transform duration-150 ease-out`；时间线行 `pointer-events-none absolute top-[3px] left-0 flex size-3.5 ... text-muted`；工具分组 `tool-call-group-status-*` |
| `App-qt0aIhk0.css` | 折叠动画工具类 `.grid-rows-[0fr]{grid-template-rows:0fr}`、`.grid-rows-[1fr]{grid-template-rows:1fr}`、`.data-collapsed:grid-rows-[0fr][data-collapsed]{grid-template-rows:0fr}`、`.data-collapsed:opacity-0[data-collapsed]{opacity:0}`；`size-3.5` / `size-4` 间距变量 |
| `composer-DIv7Hazy.js` | 提交/引导动作 `Steer` / `Queue`、`data-submit-action="steer"`、`showQueueSubmitIcon`、`onAddLibrary:e&&n?i.onAddLibrary:void 0`、`createArtifactsEnabled` 等附件/工件能力开关 |
| `ChatPanel-CQdhw6-p.js` | Library 弹层标题 `Library:` 与 `onAddLibrary` 回调；面板文件选择入口 |
| `composer-CoBxeWEg.css` / `composer-extras-C8inzfFZ.css` | 输入栏容器、菜单、chips、发送按钮与底部状态区样式 |
| `DiffStat-CjerlshW.js` | 文件变更统计 `+insertions` / `-deletions` |
| `DirectoryPickerTree-BA7qbKns.js` | 原版目录树渲染（文件夹/文件缩进层级与折叠） |
| `fileMentionSearch.worker-Ctx7Lk8z.js` / `skill-mentions-DTq9Cg5z.js` | `@` 文件/技能提及检索 worker 与提及项模型 |

用户截图对照（图 7/10/11/12/13/14/15）：图 7 滚轮上滚后消息列表跳回顶部；图 10 思考行/工具行图标过小；
图 11 对话里出现多余复制按钮与多余空行/换行，目录列举需按目录树呈现，Create 卡片需带 `+N` 统计；
图 12 输入栏 Library 弹层缺文件类型图标、`@` 无法选文件；图 13 工具卡片/分组展开收起无动画；
图 14/15 输入栏缺 Background / Artifacts 胶囊、占位 `Steer this session…` 与 steered 文本重叠、发送/麦克风按钮样式、
底部模型·模式状态行与悬浮“滚动到底部”圆按钮。

## 七项需求、实现文件与差异记录

| # | 用户需求 | 实现文件 | 差异与验证 |
|---|---|---|---|
| 1 | 图 7 滚轮回顶 | `frontend/src/pages/ChatDetailPage.tsx`、`frontend/src/features/conversation/useConversationScroll.ts`（新） | 新增纯函数 `computeConversationScrollState`（阈值 48px）/ `canAutoFollow` 与 `useConversationScroll({ sessionId, contentRef })`；只在 `atBottomRef` 为真时跟随，`sessionId` 变化仅重置一次；保留 `overflow-anchor:none`；悬浮滚动到底按钮 32px 圆形。测试：`tests/r9b-conversation-scroll.test.ts` |
| 2 | 图 11 多余复制按钮/空行/换行、目录树、Create +N | `ConversationTimeline.tsx`、`MessageBubble.tsx`、`MessageActions.tsx`、`ThoughtRow.tsx`、`ReasoningBlock.tsx`、`ModelChangeRow.tsx`、`MarkdownLite.tsx`、`icons.tsx`、`DirectoryTree.tsx`（新）、`ViewTool.tsx`、`ToolCallRow.tsx`、`WriteFileTool.tsx` | 每条 assistant 文本仅一个 `Copy assistant message` 按钮 + 时间戳，位于消息末尾下方；`MarkdownLite` 单换行 `<br>`、连续空行折叠；`DirectoryTree` 导出 `buildDirectoryTree(entries)` 与递归组件，根 `data-testid="directory-listing"` / `directory-tree`，18 行 clamp + Show more/Show less；Create 卡片头 `Create <basename>` + `+N`。测试：`tests/r9b-conversation-rows.test.ts`、`tests/r9b-directory-tree.test.ts` |
| 3 | 图 10 图标过小 | `frontend/src/features/conversation/icons.tsx` 及各行组件 | 图标尺寸常量集中 `icons.tsx`，默认 ≥14px（`size-3.5`），与 `Conversation-DTjFx5aJ.js` 的 `size:14` / `size-3.5` 一致。测试：`tests/r9b-conversation-rows.test.ts` |
| 4 | 图 12 `@` 选文件与 Library 弹层/文件类型图标 | `frontend/src/features/composer/mentions.ts`、`types.ts`、`fileTypeIcons.tsx`（新）、`useMentionItems.ts`（新）、`LibraryMenu.tsx`（新） | `findComposerTrigger` 识别行首/空格/换行后 `@` / `#` / `&`；`useMentionItems` 只读调用 `listWorkspaceDirectory`；`LibraryMenu` 标题 `Library`、每行 16px 文件图标 + 名称 + 路径、`role=option`、↑↓ Enter/Tab Esc、`data-testid="custom-scrollbar-thumb"`；`resolveFileTypeIcon(name)` 覆盖 image/json/html/css/js/ts/md/py/rs/go/java/kt/c/cpp/cs/rb/php/sh/yml/toml/xml/sql/txt/csv/lock/env/dat/exe/zip/pdf/folder/default。测试：`tests/r9b-composer-mentions.test.ts` |
| 5 | 图 13 展开/收起无动画 | `ToolCardShell.tsx`、`ToolCallGroup.tsx`、`toolDisclosureStore.ts` | 外层面板 `grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none` + `gridTemplateRows: open ? '1fr' : '0fr'`，内层 `min-h-0 overflow-hidden`，chevron `transition-transform duration-150 ease-out`；保留 `disclosureState` 持久化与运行组自动展开。测试：`tests/r9b-tool-disclosure-animation.test.ts`、`tests/tool-disclosure.test.ts` |
| 6 | 图 14/15 输入栏完美还原 | `MessageComposer.tsx`、`composerStrings.ts`、`composerIcons.tsx`、`ComposerFooter.tsx`、`ComposerModeMenu.tsx` | 集成 Library `@` 选择并插入 `@path `；`@` 与 `+` 按钮、Background / Artifacts `<count>` 胶囊、`Steer this session…` 仅在空值时展示、麦克风与黑色圆形发送按钮（停止态方点）、`ComposerFooter` 模型名 · 模式 + 状态圆。不改 `ComposerContextMenu.tsx` / `useComposerModels.ts` / `ConversationStatusBar.tsx`。测试：`tests/r9b-composer-ui.test.ts`、`tests/composer-menu-v3.test.ts` |
| 7 | 图 11 工具 diff 卡片与 +N 统计 | `DiffToolCard.tsx`、`FileChangesTool.tsx`、`frontend/src/features/diff/DiffStat.tsx` | 卡片头用 `DiffStat` 展示 `+insertions` / `-deletions`，仅保留一个复制/展开控件；保留 R8 行 diff 与流式写入 diff。测试：`tests/r9b-tool-diff.test.ts` |

### 辅助与边界任务

- **CSS/class 合规（R9-B-07）**：`tests/conversation-css.test.ts` 的 `KNOWN_MISSING_CLASSES` 登记新增非原版 class，
  同步 `docs/research/56-conversation-css.md` / `docs/subsystems/56-conversation-css.md`；`frontend/src/styles/original/**`
  不改动，`node tools/css-verify.mjs` 语义保持一致。
- **chats / workspaces（R9-B-09）**：`frontend/src/features/chats/**`、`WorkspaceAgentConversationTab.tsx`、
  `WorkspaceFilesPane.tsx` 核对滚动容器与渲染契约；测试 `tests/r9b-chats-workspaces.test.ts`。
- **i18n（R9-B-10）**：`tests/r9b-i18n.test.ts` 只读校验 `Library`、`Background`、`Artifacts`、`Steer this session…`、
  `Copy assistant message`、`Thought for`、`List dir:`、`Create`、`Show more`、`Show less` 等文案在 catalog 可检索；
  catalog/locales 由 A 域 `r9a-10-i18n` 独占修改。
- **集成契约与 QA（R9-B-12）**：`tests/r9b-integration.test.ts` 与 `docs/qa/round9/README.md`。

## 所有权的边界

- 本域拥有：`frontend/src/features/conversation/**`（不含 `ConversationStatusBar.tsx`、`UsageSummary.tsx` 与上下文用量弹层）、
  `frontend/src/features/composer/**`（不含 `ComposerContextMenu.tsx`、`useComposerModels.ts`）、
  `frontend/src/features/chats/**`、`frontend/src/features/workspaces/` 会话树与文件面板相关文件、
  `frontend/src/features/diff/DiffStat.tsx`、测试 `tests/r9b-*.test.ts`、各模块 README。
- 依赖 A 域：`ConversationStatusBar.tsx`（由 `ChatDetailPage.tsx` 挂载）、模型目录对话框、i18n catalog 与 locales。
- `tools/audit-coverage.mjs`、`docs/INDEX.md`、`docs/COVERAGE.md` 由 `r9a-11-conventions` 独占；本轮登记由其在合并后重跑
  `node tools/audit-coverage.mjs --write-index` 使 S95 转为 `complete`。

## 验证命令

```bash
npx vitest run tests/r9b-conversation-scroll.test.ts tests/r9b-conversation-rows.test.ts \
  tests/r9b-directory-tree.test.ts tests/r9b-tool-disclosure-animation.test.ts \
  tests/r9b-composer-mentions.test.ts tests/r9b-composer-ui.test.ts \
  tests/r9b-tool-diff.test.ts tests/r9b-chats-workspaces.test.ts \
  tests/r9b-i18n.test.ts tests/r9b-integration.test.ts tests/r9b-conventions.test.ts
npx tsc --noEmit -p frontend/tsconfig.json
node tools/css-verify.mjs
```
