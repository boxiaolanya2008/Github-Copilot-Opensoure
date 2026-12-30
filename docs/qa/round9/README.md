# docs/qa/round9 — 第九轮 B 域（对话 / 输入栏 / 工具卡片 / 会话树 / 工具 diff）验收清单

本清单对应任务 R9-B-12（worker-r9b-qa），覆盖第九轮 B 域用户需求（用户图 7、10、11、12、13、14、15）以及
与第八轮流式工具卡片能力的衔接。自动化契约测试位于 `tests/r9b-integration.test.ts`；本文件给出逐项人工验收步骤、
预期截图要点与验证命令。

B 域与 A 域的边界：`ConversationStatusBar.tsx`、`UsageSummary.tsx`、`ComposerContextMenu.tsx`、
`useComposerModels.ts`、`frontend/src/features/modelProviders/**` 归 A 域（R9-A-09 / R9-A-07 等）。本清单只在
“底部状态栏由 ChatDetailPage 接入 A 域组件”这一点上做衔接核对，不验收其内部实现。A/C 域的视觉 QA 分别见
`docs/qa/round9-auth/`（R9-A-12）与 R9-D-04 产出。

## 自动化契约覆盖（tests/r9b-integration.test.ts）

| 需求 | 用户图 | 契约测试分组 | 主要实现归属 | 断言要点 |
|---|---|---|---|---|
| 1 滚轮滚动不回顶 | 图 7 | `requirement 1` | R9-B-01 `useConversationScroll.ts`、`ChatDetailPage.tsx` | 阈值 48、`canAutoFollow` 守卫、`deltaY < 0` 记录离底、`ResizeObserver`；页面使用 hook + `handleWheel`、`overflowAnchor: 'none'`、`Scroll to bottom` 按钮，且不再直接 `scrollTop = scrollHeight` |
| 2 唯一复制按钮 / 换行空行 / 图标尺寸 | 图 10、图 11 | `requirement 2` | R9-B-02 `MessageBubble.tsx`、`MarkdownLite.tsx`、`ThoughtRow.tsx`、`icons.tsx` | 对话目录内 `Copy assistant message` 仅 1 处、`ConversationTimeline.tsx` 不含复制/操作行；`MarkdownLite` 用 `<br>` 保留单换行且无 `&nbsp;`；`Thought for` 文案；`icons.tsx` 所有默认 `size >= 14` |
| 3 目录树渲染 | 图 11 | `requirement 3` | R9-B-03 `DirectoryTree.tsx`、`ViewTool.tsx`、`ToolCallRow.tsx` | `buildDirectoryTree` / `DirectoryTree` 导出；`directory-listing`、`directory-tree` testid；`ViewTool`、`ToolCallRow` 走目录树；标题保留 `List dir` |
| 4 Library / @ 选择文件 / 文件类型图标 | 图 12 | `requirement 4` | R9-B-05 `fileTypeIcons.tsx`、`useMentionItems.ts`、`LibraryMenu.tsx`、`mentions.ts`；R9-B-06 `MessageComposer.tsx` | 图标覆盖 image/json/.../folder/default 全部类型；`LibraryMenu` 含 `Library`、`role="option"`、`aria-selected`、`custom-scrollbar-thumb`；`useMentionItems` 调 `listWorkspaceDirectory`；`MessageComposer` 接入两者；`findComposerTrigger` 对行首/空白后 `@` 与选区替换行为 |
| 5 折叠展开动画 | 图 13 | `requirement 5` | R9-B-04 `ToolCardShell.tsx`、`ToolCallGroup.tsx` | 两个组件均有 `transition-[grid-template-rows]`、`motion-reduce:transition-none`、`gridTemplateRows` 1fr/0fr、`min-h-0 overflow-hidden`、chevron `transition-transform` |
| 6 输入栏 chips / 发送按钮 / placeholder | 图 14、图 15 | `requirement 6` | R9-B-06 `MessageComposer.tsx`、`composerStrings.ts`、`composerIcons.tsx` | `Background`、`Artifacts` 胶囊文案；`Steer this session…`；placeholder 仅在空值时渲染；黑色圆形发送按钮（`bg-emphasis` + `size-6` 内圆/`size-7` 外环 + `ArrowUpIcon` + Send/Stop aria-label）；`@` 按钮与麦克风控件 |
| 7 第八轮衔接 | — | `requirement 7` | R8-23/R8-24/R8-76/R8-88 | `formatStartedTimestamp` / `formatDurationMs`、`Started` + `Duration` 元数据、`write-copy-button` 唯一复制；运行组自动展开（`disclosureState.get(stateKey) ?? groupRunning` 与 `setOpen(true)`）；`useSmoothStream` 被 `MessageBubble` 使用；`computeLineDiff` / `computeStreamingDiff` 行为 |

说明：R9-B-05/06 的细粒度行为测试分别在各自分支的 `tests/r9b-composer-mentions.test.ts`、`tests/r9b-composer-ui.test.ts`；
本集成套件只验证跨模块的源码契约与最小纯函数行为，避免重复覆盖。

### 编写时的实际状态（如实记录）

`docs/qa/round9/README.md` 与 `tests/r9b-integration.test.ts` 编写于分支 `feat/r9b-12-qa`，rebase 到当时最新
`origin/master` `b902db9`（已合并 R9-B-04 折叠动画、R9-B-11 文档、R9-B-10 i18n 校验、R9-D-02 回归清单等；R9-B-01 PR #395、
R9-B-03 PR 已推送待合并；R9-B-02、R9-B-05、R9-B-06 当时仍在并行开发/尚未合并）。在该基线运行
`npx vitest run tests/r9b-integration.test.ts` 的结果为 **6 通过 / 10 失败**：

- 通过（3+3）：需求 4 的 `@` 触发/替换纯函数行为（`mentions.ts` 基线已支持）；需求 5 折叠动画（R9-B-04 已合并，共享常量在 `toolDisclosureStore.ts` 的 `DISCLOSURE_PANEL_CLASS`/`disclosurePanelStyle`）；需求 6 的 placeholder 仅在空值渲染与黑色圆形发送按钮基线；需求 7 全部 3 项（R8 衔接）。
- 失败且失败消息明确标注归属：需求 1（缺 `useConversationScroll.ts`，R9-B-01 PR #395 未合并）；需求 3（缺 `DirectoryTree.tsx`，R9-B-03 分支未合并；已核对分支导出 `buildDirectoryTree`/`DirectoryTree` 与 `ViewTool`/`ToolCallRow` 接入，合并后应通过）；需求 4（缺 `fileTypeIcons.tsx`/`useMentionItems.ts`/`LibraryMenu.tsx`，R9-B-05 未合并）；需求 2 断言失败（`Copy assistant message` 仍出现 2 处、`MarkdownLite` 无 `<br>`、`ThoughtRow` 无 `Thought for`，待 R9-B-02）；需求 6（无 `Background`/`Artifacts`/`@` 按钮/麦克风，待 R9-B-06）。

`tests/r9b-integration.test.ts` 缺失实现文件时使用 `expect(missing, '<任务> (worker) not merged yet: missing <文件>')` 清晰报错；
各实现分支合并后该套件应全部通过，若某实现命名与契约不一致需在该分支或本套件按实际契约同步修正。

## 逐项人工验收步骤

启动方式（参考仓库既有脚本）：`npm run dev`（或分别启动 `backend` 与 `frontend`）。登录若受 OAuth 限制，可在验收环境配置
真实设备码/OAuth，或复用 R8 QA 的临时 SQLite 种子方式（`docs/qa/round8/seed-round8.mjs` 仅为第八轮样本，第九轮可按需
复制其结构新增会话/工具消息）。以下每项记录截图（建议 1600×1000，明暗主题各一张）与偏差说明。

### 1. 滚轮滚动不回顶（图 7）

1. 打开一个消息较多（超过一屏）的会话 `/chats/<sessionId>`，等待渲染完成后滚动到底部。
2. 将鼠标放在消息列表上向上滚动滚轮（以及拖动滚动条）到中段，停止输入，等待 3 秒并触发一次流式回复或让助手继续输出。
3. 预期：滚动位置停留在用户停止的位置，不会被重置到顶部或底部；只有用户本就在底部时新消息到达才自动跟随到底部。
4. 向上滚动后列表右下方出现圆形“Scroll to bottom”按钮（32px，居中底部）；点击后平滑滚到底部并隐藏按钮。
5. 切换会话后应一次性定位到新会话底部；向上滚动过程中流式追加内容不应把视图拉回。
6. 截图要点：距底部中段静止截图（滚动条位置保持）、出现滚动到底圆按钮的截图、点击到底后按钮消失的截图；记录 `data-viewport-at-bottom` 在离底/到底时的值。

### 2. 对话行：唯一复制按钮、换行空行、Thought for、图标尺寸（图 10 / 图 11）

1. 打开含 Thought、List dir、助手文本、Create 卡片的会话（可用 R8 种子会话或自建）。
2. 预期：每条助手文本消息只出现一个复制按钮和一个时间戳，位于消息末尾下方同一行（悬停或聚焦可见）；消息气泡/时间线外层没有第二个复制按钮或重复时间。
3. 用户消息悬停时仍保留原版操作（复制 + 时间）。
4. Markdown 单换行渲染为换行（`<br>`），不出现 `&nbsp;` 空白填充、额外空 `<p>` 或大段空行；连续空行折叠为一个段落间距。
5. 思考行完成态显示 `Thought for Ns`（N 为向下取整且至少 1），进行中仍为 Thinking 动效。
6. 图标尺寸：思考行/工具行左侧气泡、工具、操作图标不小于 14px，与文字基线对齐。
7. 截图要点：助手消息悬停态局部截图（唯一 copy + 时间同排）、含单换行与多段落的助手文本、Thought for 与工具行图标对比 14px 基准。

### 3. List dir / 文件列表渲染为目录树（图 11）

1. 触发/查看 `list_dir`（以及 `list_files`、`ls`、`tree` 等列表工具）结果，参数路径为工作区根与子目录 `src` 各一次。
2. 预期：工具标题为 `List dir: <dir 或 workspace root>`；输出以目录树呈现，文件夹带可折叠 chevron，文件按文件类型显示图标，层级缩进正确；超过 18 行时出现 `Show more` / `Show less`。
3. 扁平文件名、带 `/` 或 `\` 的相对路径、嵌套结构均能正确归入树节点；空名被忽略。
4. Create/Write 卡片头部显示 `Create <basename>` 与 `+N` 行数统计，且只有卡片头一个复制按钮，Started/Duration 元数据保留。
5. 截图要点：`directory-listing` 根容器内展开根目录与展开 `src` 子目录各一张、折叠子目录一张、Show more 一张；Create 卡片头 `+N` 截图。

### 4. Library 弹层、@ 选择文件与文件类型图标（图 12）

1. 在输入栏键入 `@`（行首、空格后、换行后各试一次），预期立即出现 Library 弹层（不要求再输入空格）。
2. 弹层标题为 `Library`；列表加载当前工作区文件/文件夹（如 `image.png`、`assets_list.json`、`demo.html`、`metadata`、`settings.dat` 等），每行 16px 文件类型图标 + 名称 + 次级路径；`@` 后继续输入路径片段可过滤。
3. 键盘 `↑`/`↓` 移动高亮（`aria-selected`），`Enter`/`Tab` 选中并把 `@query` 替换为 `@path `（光标位于其后），`Esc` 关闭；弹层内可滚动并显示自定义滚动条 `custom-scrollbar-thumb`。
4. 图标覆盖：image、json、html、css、js、ts、md、py、rs、go、java、kt、c、cpp、cs、rb、php、sh、yml、toml、xml、sql、txt、csv、lock、env、dat、exe、zip、pdf、folder、default；颜色只用现有主题 token。
5. 选择后在输入框内成为普通文本/mention，发送后消息内容包含 `@path`。
6. 截图要点：空 `@` 弹层、输入 `@assets` 过滤后弹层、高亮选中行、按 Esc 关闭后的输入框、至少 4 类不同文件图标的列表局部。

### 5. 工具卡片与分组折叠/展开动画（图 13）

1. 点击已完成的工具分组头（如 `Edit app.ts and 2 other tool calls +3 -2`）展开与收起，观察面板高度过渡（约 200ms grid-template-rows 0fr↔1fr）。
2. 点击单个工具卡片头（ToolCardShell）展开/收起同理；chevron 旋转带约 150ms 过渡。
3. 预期：无突兀跳变；收起动画结束后面板卸载；系统开启 `prefers-reduced-motion: reduce` 时无过渡动画。
4. 运行中的工具分组（新建/流式会话）默认自动展开，不因刷新或重新渲染被强制收起；用户手动收起后保持用户选择。
5. 截图要点：动画中间帧（高度介于 0 与全高之间）截图或录屏说明、reduced-motion 下无过渡的执行记录。

### 6. 输入栏视觉（图 14 / 图 15）

1. 打开会话详情输入栏与首页/新建会话输入栏，对照原版截图逐项核对。
2. 预期结构：左侧 `+` 按钮（aria-label `Add context & more`）与 `@` 按钮（打开 Library/mention）、可选 `Background` / `Artifacts <count>` 胶囊（按原版规则显示/隐藏）、中间 textarea、右侧麦克风按钮与黑色圆形发送按钮（`size-6` 内圆 `bg-emphasis` + 白色 `ArrowUpIcon`，`size-7` 外环；禁用态半透明；进行中为停止方点）。
3. Placeholder 仅在输入框为空时显示；输入内容后 placeholder 消失，steered（运行中追加消息）场景显示 `Steer this session…`，不与状态文本重叠。
4. 底部状态行显示模型名/推理等级与模式（Interactive / Plan / Autopilot）及状态圆点；会话详情底栏由 A 域 ConversationStatusBar 渲染（不显示原始会话 UUID 或 `"/No model"`）。
5. 斜杠命令菜单 `/`、`&` 会话、`#` issue 触发与原有 portal 定位不回退。
6. 截图要点：空输入栏、有文字输入栏（placeholder 消失）、运行中 Steer 状态输入栏、Background/Artifacts 胶囊出现时、发送按钮悬停/禁用/停止三态、底栏模型·模式。

### 7. 第八轮衔接回归

1. 写入/编辑文件工具的逐行实时 diff 仍在流式增量中逐行增长（参考 `tests/r8-streaming-diff.test.ts`）。
2. SSE 逐 token 平滑输出不回退（`useSmoothStream` 在助手消息中生效），`lineDiff` / `computeStreamingDiff` 行为保持（`tests/line-diff.test.ts`）。
3. 工具卡片与分组保留 `Started <时间>` / `Duration` 元数据（由后端提供时长时显示 Duration，否则仅 Started），创建卡片仅一个复制按钮（`write-copy-button`）。
4. 运行组自动展开与用户手动选择持久化保持（`tests/tool-disclosure.test.ts`）。
5. 截图要点：流式写入卡片两帧（行数递增）、含 Started + Duration 的工具卡片、运行组默认展开。

## 验证命令

```bash
# 本任务要求的定向套件
npx vitest run tests/r9b-integration.test.ts tests/r8-tool-stream-ingest.test.ts tests/line-diff.test.ts tests/r8-sse-smooth.test.ts

# 前端类型检查
npx tsc --noEmit -p frontend/tsconfig.json

# 相关 B 域套件（各实现分支合并后建议一并执行）
npx vitest run tests/r9b-conversation-scroll.test.ts tests/r9b-conversation-rows.test.ts \
  tests/r9b-directory-tree.test.ts tests/r9b-tool-disclosure-animation.test.ts \
  tests/r9b-composer-mentions.test.ts tests/r9b-composer-ui.test.ts \
  tests/r9b-tool-diff.test.ts tests/r9b-chats-workspaces.test.ts \
  tests/conversation-components.test.ts tests/conversation-tools.test.ts \
  tests/composer-menu-v3.test.ts tests/slash-menu.test.ts tests/tool-disclosure.test.ts \
  tests/conversation-css.test.ts tests/r8-streaming-diff.test.ts

# 第九轮 B 域文档/i18n 约定（R9-B-10/11 合并后）
npx vitest run tests/r9b-i18n.test.ts tests/r9b-conventions.test.ts

# CSS 合规（不改 styles/original）
node tools/css-verify.mjs
```

注意：本仓库 `tests/*.ts` 需保持 LF；若 worktree 以 `core.autocrlf=true` 检出导致 CRLF，vitest 可能报
`Invalid or unexpected token`（见 `tests/README.md`）。本任务未修改 `frontend/`、`backend/`、`shared/` 源码，也未修改其他
worker 的 files_owned。本文件只定义人工验收步骤与截图要点，未附带实际截图：截图采集由 R9-A-12 / R9-D-04 的视觉 QA
以及合并后的统一采集承担。
