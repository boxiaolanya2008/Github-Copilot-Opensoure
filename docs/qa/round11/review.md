# R11-05 评审与视觉验证（第十一轮：图23 五项需求）

评审角色：`r11-review`（只读源码，只写 `docs/qa/round11/**`）。
验证方式：源码审查（各 worker 分支 diff）+ headless Edge 1600×1000 实测（`docs/qa/round11/capture-round11.mjs` → `report.json` + `screens/*.png`）。
被测基线：初测 master `52b8180`（已合并 R11-01 `117f38e`、R11-02 `e68e7d5`、R11-03 `2d88608`/ea3685d、R11-04 `6fdde2b`）；R11-03 返修 PR #491 合并后最终复测 master `6ba89fb`（含 `19e1a33`）。`report.json` 与 `screens/` 为 `6ba89fb` 上的最终数据。

## 结论总览

| # | 用户原话（图23） | 归属 | 结论 | 证据 |
|---|---|---|---|---|
| 1 | 别把工具调用后的正文当成新消息创建 | r11-turn-message (R11-01) | 通过 | 假 OpenAI SSE 真跑一轮「正文 → read_file 工具 → 正文」：`realTurn.live` 与 `realTurn.afterReload` 均只有 1 条 assistant 正文（`Let me read the README first.\n\nThe README describes the sample workspace.`），`actionsCount=1`、`timeCount=1`；`screens/real-turn-live.png` / `real-turn-reloaded.png` 一致；`tests/round11-turn-message.test.ts` 6 passed |
| 2 | 流式结束前不要挂复制栏 | r11-layout (R11-02) | 通过 | `streaming.events.out`：`duringStreamPhase1` / `afterTool` / `afterSameIdDelta` 阶段新 assistant 行 `rowsWithActions` 不增加（4 条已完成行有操作栏，streaming 行无）；`afterComplete` 后 `actionsCount` 4→5；中断 `interruptedAfterAbort` 显示 Incomplete response 且操作栏出现；`screens/streaming-after-events.png` |
| 3 | 样式上取消相邻块之间的额外间距 | r11-layout (R11-02) | 通过 | `layout.rowGaps`：user→Thought→assistant→tool→assistant→user 相邻行间距全部 8px（容器 `gap-2` 单层控制，`rowGap: 8px`）；已移除 assistant `py-2`、`ToolCardShell` 内联 `marginBottom: 8`、show-earlier `mb-2`、WriteFileTool `mb-2`；`screens/chat-layout.png` |
| 4 | 输入栏背景改成白色且支持高斯模糊/毛玻璃，而不是现在那样透明 | r11-composer-bg (R11-03) | 首轮未通过 → 返修 #327 后通过（master `6ba89fb`） | 首轮：根/内层均 `rgb(255,255,255)` alpha=1，blur 无效。返修后 `checks.layout.composer.boxStyle` / `homeComposer.composer.boxStyle`：内层 `[data-prompt-composer-v2][data-composer-surface]` 为 `color(srgb 1 1 1 / 0.78)`（半透明白 alpha 0.78）+ `backdropFilter: blur(24px) saturate(1.5)`，根容器不再叠加背景/圆角/阴影，单一毛玻璃卡片；`screens/chat-layout.png`、`home-composer.png` |
| 5 | `@` 不会列出当前工作区所有文件 | r11-mentions-all (R11-04) | 通过 | `mentions.after`：点 `@` 后 Library 列出 21 项（目录+文件），含 `deep.ts src/a/b/c/d/e`、`mid.ts src/a/b/c/d`、`note.md docs/nested/x/y/z` 等 6 层以上路径；排除 `node_modules`/`.git`，保留 `dist`/`build`；`scrollHeight=672 > clientHeight=280` 可滚动；点击 `deep.ts` 后 `textareaValue="@src/a/b/c/d/e/deep.ts "`、Library 关闭（`mentions.selectDeepAfter`）；`screens/composer-mentions.png` |

三阶段（layout/streaming/mentions/home/realTurn）console error 均为 0（`report.json consoleErrors`）。

## 逐项审查详情

### 1) R11-01 工具调用后的正文不再新建消息 — 通过

- 源码 `backend/src/engine/index.ts`：删除 `roundMessageId` / `ensureRoundMessage`，同一 turn 固定复用 `run.assistantMessageId`，`assistantContent` 累积各轮正文并以 `const ASSISTANT_SEGMENT_SEPARATOR = '\n\n'` 连接；流式 `onDelta` 续写同一 messageId（第二轮首 delta 前补分隔符）；仅最终轮（无 toolCalls）发一次 `message_completed`，中间轮保持 `status: 'streaming'` 持久化；usage 事件 messageId 同步改为 `assistantMessageId`。
- 前端 `chatEvents.ts` / `conversationApi.ts`：同 messageId 的续写 delta 对 assistant 文本行重新进入 streaming 追加，不再因 `status !== 'streaming'` 丢弃。
- 端到端（真跑假模型）：一轮内工具调用前后正文进入同一条 assistant 消息，工具行 `View README.md` 独立保留；刷新后 `afterReload` 与 `live` 完全一致（无第二条复制栏/时间）。
- 已知取舍（非阻塞，记录）：最终持久化顺序按 `createdAt` 排序，单条合并正文位于工具卡片之前（工具卡片在合并正文之后），而非原流式时「正文1 → 工具 → 正文2」的夹心位置；这与 brief 允许的「engine 复用同一 assistant 消息 + 工具消息独立」一致。若后续要求工具卡片穿插在两段正文之间，需要前端按 block 渲染，属于额外改动。
- 轻微风险（非阻塞）：`chatEvents/conversationApi` 放宽后，已完成的 assistant 文本行对任何同 id 的延迟/重放 delta 都会追加；当前引擎只在同 turn 复用 id，第二 turn 使用新 id，无实际冲突。

### 2) R11-02 流式结束前不挂复制栏 — 通过

- `MessageBubble.tsx`：`isStreaming = streaming || effectiveStatus === 'streaming'`；assistant 操作行条件改为 `!isStreaming && hasContent`（不再因 `createdAt` 在空内容时渲染）；`useSmoothStream`、`data-a11y-announcement-id`、"Working" 占位、Incomplete response 均改用 `isStreaming`；user 行未改。
- 实测：流式阶段最后一条 assistant 行 `rowsWithActions` 不增加；`message_completed` 后 `actionsCount` +1；`session.abort` 后行状态 `interrupted`，显示 `Incomplete response` 且操作栏出现。
- 兼容 R11-01：工具往返期间 assistant 行保持 `status=streaming`（非最后一行也不挂操作栏），最终 `message_completed` 后只出现一次。

### 3) R11-02 取消相邻块额外间距 — 通过

- 移除：assistant 文本 div `py-2`（改空 className）、`ToolCardShell` 内联 `style={{ marginBottom: 8 }}`、`ConversationTimeline` show-earlier 按钮 `mb-2`、`WriteFileTool` Create 卡片 `mb-2`。
- 实测 1600×1000：`data-testid="conversation-recent-activity"` 容器 `gap: 8px`，相邻行（user/Thought/assistant/tool/assistant/user）rect 间距全部恰为 8px，无叠加；工具分组内部 `ToolCallGroup` panel 仍有 `flex flex-col gap-2`，工具行之间仍有 8px；折叠动画、竖线、testid 保留。
- 未改动 `styles/original/**`；`tests/round11-layout.test.ts` 13 tests（worker 回报 47 passed / 2 skipped 含回归）。

### 4) R11-03 输入栏白色 + 毛玻璃 — 首轮未通过，返修后通过

首轮实现（master `ea3685d` / `2d88608`，**未通过**）：
- `MessageComposer.tsx` 根容器内联 `COMPOSER_SURFACE_STYLE`：`backgroundColor: 'var(--background-color-default, #ffffff)'`（不透明）、`backdropFilter/WebkitBackdropFilter: 'blur(var(--blur-xl, 24px)) saturate(150%)'`、`borderRadius`、`boxShadow: var(--elevation-composer)`；移除 home 的 `home-glass-surface` 覆盖层；`data-composer-surface` 标记。
- 实测（`52b8180` 上 `checks.layout.composer` / `homeComposer.composer`）：
  - chat：根 `rgb(255,255,255)` alpha=1，`backdropFilter blur(24px) saturate(1.5)`；内层 box `bg-default` → `rgb(255,255,255)` alpha=1。
  - home (`/new`)：同值，白色卡片可见（`screens/home-composer.png`），但同因 alpha=1 无毛玻璃效果。
- 判定：仅满足「白色/不透明」，「高斯模糊/毛玻璃」在视觉上无效（backdrop-filter 背后被两层不透明背景完全遮住）；且根 inline 阴影/圆角与内层 box 自身阴影/边框叠加成双层卡片结构。
- 已发 board #327 给 `@r11-composer-bg`：半透明白 + 去掉内层不透明 `bg-default` + 单层卡片阴影 + 更新测试断言。

返修（`feat/r11-03-composer-bg-glass` `19e1a33`，PR #491，已合并 master `6ba89fb`，**通过**）：
- `COMPOSER_SURFACE_STYLE` 移到内层 `[data-prompt-composer-v2]`（带 `data-composer-surface`），`backgroundColor: color-mix(in srgb, var(--background-color-default, #ffffff) 78%, transparent)`，保留 blur(24px) saturate(150%) 与 Webkit 前缀；内层去掉 `bg-default`/`bg-control-disabled`，保留 `rounded-large` 与 mode 边框；根容器不再叠加背景/圆角/阴影。
- 最终实测（`report.json`，master `6ba89fb`）：
  - chat：`boxStyle.backgroundColor = color(srgb 1 1 1 / 0.78)`（alpha 0.78），`backdropFilter = blur(24px) saturate(1.5)`，`boxShadow = none`（无聚焦时）；根容器透明、无重复卡片。
  - home (`/new`)：同值 `color(srgb 1 1 1 / 0.78)` + `blur(24px) saturate(1.5)`；`screens/home-composer.png`、`screens/chat-layout.png` 为单一圆角毛玻璃卡片，文本可读。
- 备注：暗色主题未单独截图，背景色由 `--background-color-default` 派生（暗色下为半透明深色 + blur），未发现硬编码白色；`disabled` 态的 `bg-control-disabled` 底色随内层 `bg-default` 一并移除，禁用态输入栏与普通态仅差边框/透明度（非阻塞观察）。

### 5) R11-04 `@` 列出当前工作区所有文件 — 通过

- 后端 `backend/src/commands/workspaces.ts`：`list_files` 新增 `recursive: true` 参数 → `listDirectoryRecursive(root, relPath, { maxDepth: 20, maxEntries: 20000 })`，复用 `listDirectory`（沿用 `LIST_SKIP_NAMES` 跳过 `.git`/`node_modules`），返回 `{ path, entries, truncated }`。
- 前端 `useMentionItems.ts` / `workspaceStore.ts`：`MENTION_MAX_DEPTH=20`、`MENTION_MAX_ITEMS=20000`；默认走一次性递归 RPC（`loadWorkspaceDirectoryRecursive`），自定义 loader 非递归时保留逐层遍历回退；工作区解析 `resolveMentionWorkspaceId`：显式 → session（sessionStore.activeWorkspaceId）→ workspaceStore.activeWorkspaceId → 最近打开（`selectRecentWorkspaceId`，取 `workspaceOrder` 中 `lastOpenedAt` 最新且未归档）；请求态按 `key` 缓存区分加载/错误态。
- `LibraryMenu.tsx`：`LIBRARY_RENDER_BATCH=150` 分批渲染，滚动近底（120px 内）或键盘 activeIndex 超界时追加，避免大目录一次性渲染。
- 实测（master 含 PR #465 的 ChatDetailPage `workspaceId` 传参）：`mentions.after.optionCount=21`，全部 6 层以上路径可见（`deep.ts src/a/b/c/d/e`、`note.md docs/nested/x/y/z`、`mid.ts src/a/b/c/d` 等），无 `node_modules`/`.git` 项，有 `dist`；`scrollHeight 672 / clientHeight 280` 可滚动；选中 `deep.ts` 插入 `@src/a/b/c/d/e/deep.ts ` 并关闭 Library。
- 备注：`selectDeep` 首轮同步读取 textarea 因 React 状态异步为误报，已改为等待 500ms 后读取并在 `report.json` 修正。

## 复验记录与最终状态

- board #327（r11-composer-bg）：已按建议返修（PR #491，`19e1a33`），合并 master `6ba89fb` 后复测通过（chat/home 内层 `color(srgb 1 1 1 / 0.78)` + `blur(24px) saturate(1.5)`，根容器无叠加卡片；console error 0）。全部 5 项需求关闭，无遗留阻塞。
- 其他观察：
  - master 上 `mentions` 受 `MAX_ITEMS=20000` 限制，超大仓库会 `truncated`，属 brief 允许的保护；`LibraryMenu` 只渲染前 150 项，滚动/键盘触发追加，属预期。
  - 采集脚本中 `deep.ts` 选项点击偶发在列表尚未稳定时命中旧节点（首跑空值），已在脚本中加入等待 Library 结束 Loading 的稳定步骤；稳定复跑结果 `@src/a/b/c/d/e/deep.ts `。
  - 未覆盖：暗色主题毛玻璃截图（按变量派生判断，未实测截图）；1024 窄视口；`truncated=true` 的超大仓库场景；真实后端 `read_file` 之外的工具类型（只验证了 read_file 往返）。

## 产物

- `docs/qa/round11/capture-round11.mjs`：可复跑采集脚本（`node docs/qa/round11/capture-round11.mjs --repo <checkout> --out docs/qa/round11`）。
- `docs/qa/round11/report.json`：实测数据（layout / streaming / mentions / homeComposer / realTurn）。
- `docs/qa/round11/screens/`：`chat-layout.png`、`streaming-after-events.png`、`composer-mentions.png`、`home-composer.png`、`real-turn-live.png`、`real-turn-reloaded.png`。
