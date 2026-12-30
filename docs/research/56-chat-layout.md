# R5-09 调研 — 会话页布局：composer 悬浮层与滚动底部留白

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录第五轮 R5-09 对截图 #12（composer 悬浮/吸底遮挡最后一条消息与工具卡片）的原版依据与修复决策。

## 1. 原版依据

| 原版文件 | 关键片段 | 结论 |
|---|---|---|
| `Conversation-DTjFx5aJ.js` | `conversation-body` 滚动容器：`style={{ overflowAnchor:'none', ...(M>0 ? { scrollPaddingBottom: M+64 } : {}) }}` | 滚动区 `scroll-padding-bottom` 等于 composer 实测高度 `M` + 64 |
| `Conversation-DTjFx5aJ.js` | 内容末尾 `div[aria-hidden="true"][data-testid="conversation-bottom-spacer"]` `style={{ height: M+64 }}` | 底部占位不是固定值，而是 `M + 64` |
| `Conversation-DTjFx5aJ.js` | `yg({ sessionId, isTabActive, shouldRenderComposerArea, ... })` → `composerAreaRef`、`composerBottomInset`（`i ? c : 0`）、ResizeObserver 观察 composer 区域元素并用 `offsetHeight` 更新 | `M` = `conversation-composer-area` 的实测 `offsetHeight`，随内容（多行输入、提示条、错误条、状态行）变化 |
| `Conversation-DTjFx5aJ.js` | 空态外层 `w-full pt-[10px] pb-6[data-conversation-empty-state]` 同样在 `M>0` 时追加高度 `M+64` 的 `aria-hidden` 占位 | 空态与时间线共用同一底部留白公式 |
| `useConversationTaskOpener-Bff7rtj7.js` | `$de`：`div.pointer-events-none.absolute.inset-0.z-20[container-type:size]` → `div.pointer-events-none.absolute.bottom-0.left-0[data-testid="conversation-composer-area"]` | composer 区域是绝对定位悬浮层，自身透明、无背景；不参与文档流 |
| `useConversationTaskOpener-Bff7rtj7.js` | `conversation-status-area pointer-events-auto mx-auto w-full max-w-[800px] ... pb-2 pl-5 @container`；composer 输入框本体 `bg-default` | 输入框表面不透明，覆盖于内容之上；内容不被覆盖靠底部占位与 scroll-padding 实现 |
| `Conversation-DTjFx5aJ.js` | 滚动到底部按钮：`button.${fi} pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 scale-90 opacity-0 transition-all duration-250 ease-out data-[visible=true]:pointer-events-auto data-[visible=true]:scale-100 data-[visible=true]:opacity-100`，`aria-label="Scroll to bottom"`，位于 `io`（带 `bottomInset`/`scrollbarOverlayInset` 的浮层）内 | 按钮水平居中，位于 composer 上方 `bottom-4`（16px）处，而非右下角 |
| `Conversation-DTjFx5aJ.js` | 行点击滚动：`$u` 取 `conversation-composer-area` `getBoundingClientRect().top` 作为可视下边界，留 `Yu = 8px` 边距 | composer 顶部即为内容可视下边界 |
| `composer-CoBxeWEg.css` / `App-qt0aIhk0.css` | `.conversation-status-area{max-width:none;margin-inline:0}`；无对 `conversation-composer-area` 额外背景/定位规则 | 原版未给悬浮层加背景；不透明度来自输入框 `bg-default` |
| `ChatSessionShell-CjiH0B3U.js` / `ChatSessionSlot-Btw60JUV.js` | 壳层转发与 `ChatSessionSlotContext` 上下文 | 与底部布局无关 |
| `composer-DIv7Hazy.js` | composer 主体（输入区、菜单、附件），`data-composer-input-region` 被 `yg` 用于 `composerTopInset` | 输入区域高度变化会改变 `M` |

## 2. 原版布局模型

```text
div.relative.flex.h-full.min-h-0.flex-col (会话主面板)
├─ header.h-11.shrink-0
├─ div[data-testid="conversation-body"].peer.relative.min-h-0.flex-1.overflow-y-auto
│    style: scroll-padding-bottom = M + 64
│  ├─ 时间线 (w-full pt-[10px] pb-6 / 空态)
│  └─ div[aria-hidden][data-testid="conversation-bottom-spacer"] height = M + 64
├─ 滚动到底部按钮 (居中, bottom = M 上方 16px)
└─ div.pointer-events-none.absolute.inset-0.z-20
   └─ div[data-testid="conversation-composer-area"].pointer-events-none.absolute.bottom-0
      └─ div.conversation-status-area.pointer-events-auto ... pb-2
         ├─ 状态提示条（不透明）
         ├─ composer（bg-default 不透明）
         └─ 状态行
```

关键点：
1. composer 是绝对悬浮层，不从 flex 流中占位；内容的可视下边界由 `M` 决定。
2. 底部留白必须随 `M` 实测变化（`M + 64`），而不是固定像素；多行输入、无模型提示、发送错误条都会加大 `M`。
3. 原版同时设置 `scrollPaddingBottom`，保证键盘聚焦/`scrollIntoView` 时不落进 composer 区域。
4. `M` 变化时若原本吸底，需要重新贴底（原版 `syncComposerInsetsBeforeScroll` / `forceScrollToBottom`）。

## 3. 重建现状与缺陷

修复前 `frontend/src/pages/ChatDetailPage.tsx`：
- `conversation-bottom-spacer` 高度写死 `184`，不随 composer 高度变化；当 composer 因多行输入、`ModelProviderNotice`、发送错误条或状态行变高时，最后一条消息/工具卡片底部被输入框覆盖（截图 #12）。
- 滚动区未设置 `scrollPaddingBottom`。
- 滚动到底部按钮固定 `right: 24, bottom: 196`，与 composer 高度无关，位置与原版（居中、位于 composer 上方）不符。
- composer 高度变化不会触发吸底重算，只有 `messages` 变化时才贴底。

`frontend/src/features/conversation/ConversationTimeline.tsx`：根节点 `w-full pt-[10px] pb-6` 与原版 `w-full pt-[10px] ${ae>0 ? 'pb-0' : 'pb-6'}` 一致，本任务不改其结构、props 与行为。

## 4. 修复决策

`frontend/src/pages/ChatDetailPage.tsx`：
- 给 `[data-testid="conversation-composer-area"]` 挂 `composerAreaRef`，`useLayoutEffect` 中读取 `offsetHeight` 并用 `ResizeObserver`（无该 API 时回退 `window.resize`）更新 `composerHeight` 状态（差值 < 0.5px 不触发重渲染，对齐原版 `Math.abs(t-e)<=.5`）。
- 底部占位高度与滚动区 `scrollPaddingBottom` 均改为 `composerHeight + 64`（常量 `COMPOSER_BOTTOM_GAP = 64`），与原版 `M + 64` 一致。
- 消息或 `composerHeight` 变化时，若 `atBottomRef.current` 为真则重新贴底，避免 composer 变高后最后一条消息被覆盖。
- 滚动到底部按钮改为水平居中（`left-1/2 -translate-x-1/2`），`bottom = composerHeight + 16`（`COMPOSER_BUTTON_GAP = 16`，对应原版 `bottom-4` 且位于 composer 上方），保留 `aria-label`/`title`/`data-testid` 相关行为以外的既有样式。
- composer 输入框本体保持 `bg-default` 不透明、`conversation-composer-area` 悬浮层保持与原版一致的透明无背景；不在悬浮层添加非原版背景。

`ConversationTimelineProps` 与时间线内部逻辑（加载/错误/空态/提示/工具调用显隐）保持不变。

## 5. R5-23：展开工具卡片后的自动跟随（修复 QA #12 遮挡）

原版依据（`Conversation-DTjFx5aJ.js`、`useConversationTaskOpener-Bff7rtj7.js`）：

- 滚动容器内联 `overflowAnchor: 'none'`，不使用浏览器 scroll anchoring，而由自定义跟随逻辑控制（`isFollowingBottom` / `forceScrollToBottom` / `Wt` 与 transcript content 高度变化同步）。
- 跟随底部时，内容（消息、工具卡片展开、流式输出）增高会保持贴底；用户向上滚动离开底部后不再强制跟随。
- composer 仍是底部绝对悬浮层，内容不被覆盖依赖 `M + 64` 的底部占位与 `scroll-padding-bottom`；`M` 为 composer 区域实测高度。

R5-09 已实现 `M + 64` 动态占位与 `scroll-padding-bottom`，但只在 `messages` / `composerHeight` 变化时贴底；展开工具卡片只改变 DOM 高度、不改变这两个依赖，因此在底部点击展开 `Create index.html` 后 `scrollTop` 不变，卡片长到 composer 覆盖区下方（QA 测得重叠 127px）。

R5-23 修改 `frontend/src/pages/ChatDetailPage.tsx`：

- 给时间线/空态内容包一层 `transcriptRef` 容器；`ResizeObserver` 观察它，内容高度变化且 `atBottomRef` 为真时把 `conversation-body` 贴到底部。
- 同时用 `MutationObserver`（`childList`/`subtree`/`characterData`）触发同一贴底逻辑，保证展开/折叠等 DOM 变更在下一微任务即可贴底，不依赖渲染帧调度（headless 等空闲场景下 ResizeObserver 回调可能延迟到下一帧）。
- 滚动容器内联 `overflowAnchor: 'none'`，与原始跟随逻辑一致，避免浏览器 scroll anchoring 与自定义贴底冲突。
- 未在底部（用户上滚阅读）时不强制滚动；动态 spacer 与 `scroll-padding-bottom` 保持不变，内容始终可完整滚到 composer 上方。

## 6. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：本任务涉及的 `ChatDetailPage.tsx`、`ConversationTimeline.tsx` 无错误；仓库当前另有 6 条 `frontend/src/features/conversation/toolRegistry.tsx` 的既有类型错误（非本任务文件，基线已存在）。
- `npx vitest run tests/conversation-components.test.ts`：6 条失败均为 `ConversationEmptyState` 的既有断言（期望 `setInterval` 等，与本任务无关），其余通过；`tests/conversation-tools.test.ts` 通过。
- R5-23 复测（`docs/qa/round5/seed-round5.mjs` + 临时后端 7806 + `vite` 5186 + `capture-round5.mjs`，输出写临时目录不覆盖仓库截图）：
  - `npx tsc --noEmit -p frontend/tsconfig.json`：0 错误。
  - 底部折叠态：末卡 y=680..700，composer 区域顶 873，无重叠。
  - 展开 `View .`：卡片 y=468..660，`scrollTop` 439→611（自动贴底），与 composer 重叠 0px。
  - 展开 `Create index.html`（不手动滚动）：卡片 y=248..700，`scrollTop` 611→1043（自动贴底），与 composer 区域重叠 0px、覆盖区以下 0px（修复前重叠 127px、263px 落在覆盖区以下）。
  - 用户上滚（`scrollTop=100`）后展开卡片：`scrollTop` 保持 100，不被强制拉到底；手动滚到底后卡片完整可见。
  - 控制台错误 0 条。

## 7. R6-14：对照原版收敛对话页整体布局与视觉

任务：R6-14（`feat/r6-14-chat-layout`）。目标按原版 bundle 还原对话页整体布局：内容列最大宽度与居中、工具列表/消息行间距、顶部会话标题与右上操作区（不遮挡标题）、底部 composer 关系，同时保留 R5-09/R5-23 的底部动态 spacer、`scroll-padding-bottom` 与贴底跟随。

### 7.1 原版依据（文件清单）

| 原版文件 | 关键片段 | 结论 |
|---|---|---|
| `Conversation-DTjFx5aJ.js` | `data-testid="conversation-body"` 类含 `bg-[var(--conversation-surface,var(--background-color-default))]`、`role="region"`、`aria-label="Conversation transcript"`；内联 `overflowAnchor:'none'`、`scrollPaddingBottom: M+64` | 滚动区表面色使用 `--conversation-surface` 令牌；滚动行为同 R5-09/R5-23 |
| `Conversation-DTjFx5aJ.js` | 逐行渲染：`div.pr-6.pl-5[data-conversation-row-layout][data-row-id]`，行内容容器 `flex flex-col gap-2`；`data-conversation-recent-activity` = `flex flex-col gap-2` | 每一行（消息/工具/加载/错误）各自带 `pr-6 pl-5` 与 `data-conversation-row-layout`，由 CSS Grid 居中到内容列 |
| `app-base.part8.css:6884–6896` | `[data-conversation-row-layout]{--conversation-row-content-width:45.25rem;--conversation-row-breakout-width:69.25rem;grid-template-columns:... min(100%,45.25rem) ...}`；`[data-conversation-row-layout]>*{grid-column:content-start/content-end;min-width:0}` | 内容列最大宽度 45.25rem（724px）并水平居中；`pr-6 pl-5` 作为外内边距 |
| `Conversation-DTjFx5aJ.js`（`Bu` 工具列表） | 列表容器 `div.flex.flex-col`；工具项 `data-testid="tool-call-list-item"` 非末项 `marginBottom:8`、末项 `0`；"Show N earlier tool calls" 按钮 `mb-2` | 工具行间距 8px，末项无多余下边距 |
| `Conversation-DTjFx5aJ.js`（消息行） | 助手行 `group/message flex w-full justify-start`，其 markdown 容器（DiffViewer 导出 `c` = `ue`）为 `py-2`；用户行 `group/message my-2 flex w-full justify-end`（`useConversationTaskOpener-Bff7rtj7.js`） | 消息行间距与气泡内边距；容器 `gap-2` 提供行间 8px |
| `ChatSessionShell-DQaf0MOT.js` / `useChatSessionTitleMenu-C8P4-H4-.js` | 壳层渲染会话标题：`div.flex.min-w-0.items-center.gap-2.select-none[data-testid="chat-header-title"]`，标题文本 `span.min-w-0.truncate.text-body-medium.text-default > span.font-medium`；`view-header` 头部 `flex h-11 shrink-0 items-center` | 标题结构与字体/间距 |
| `chatTitleStyles-Cwhb2dch.js`（`Oe`） | 动作区锚点 `div.absolute.top-0.right-0.z-40.flex.h-11.items-center.gap-1.pr-2[data-testid="chat-header-actions-anchor"][data-window-caption-anchor]`；`ResizeObserver` 测量锚点 `offsetWidth` 写入 `--chat-header-actions-width`；头部 `paddingRight: var(--chat-header-actions-width)`（`padsHeaderForAnchoredActions && !isCanvasPanelOpen`） | 头部需为绝对定位动作区预留实测宽度，长标题截断而不被按钮覆盖 |
| `ChatPanelResizeHandle-BcqwgMXG.js` | 导出常量 `--chat-header-actions-width` | 动作区宽度 CSS 变量来源 |
| `view-header-BmMCcn4L.js` | 视图标题按钮 `group/view-title flex h-7 min-w-0 cursor-pointer items-center rounded-medium -mx-1 px-1 ...`；头部 `flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)]` | 标题行高 28px、头部 44px |
| `useConversationTaskOpener-Bff7rtj7.js` | `uA` = `conversation-status-area pointer-events-auto mx-auto w-full max-w-[800px] pr-[max(0px,calc(1.5rem-var(--conversation-composer-scrollbar-inset,var(--conversation-scrollbar-overlay-inset,0px))))] pb-2 pl-5 @container` | composer 状态区宽 800px 居中、上 `@container`、右内边距扣除滚动条覆盖宽度 |
| `ChatSessionShell-CjiH0B3U.js` / `ChatSessionSlot-Btw60JUV.js` / `ChatPanel-CQdhw6-p.js` / `useConversationPaneController-B2rbSLZY.js` | 壳层转发、会话槽上下文、`ChatPanel` 渲染会话与 `useConversation`/`useConversationPane` 控制器 | 页面壳层与 composer/时间线组合方式，不改变行/按钮语义 |
| `composer.css`、`app-base.part*.css` | `composer.css` 仅含控件内部尺寸变量；`app-base.part3.css:324` `bg-[var(--conversation-surface,...)]`、`app-base.part3.css:2677` `pr-[max(...)]`、`app-base.part8.css:6904` `conversation-status-area` 仅在 `[data-agent-presentation]` 下改 `max-width:none` | 重建直接加载原版 CSS，类名必须使用原版已生成工具类 |

### 7.2 重建现状与差异

- `ChatDetailPage.tsx` 头部标题容器 `min-w-0 flex-1` 没有为绝对定位的 `conversation-header-actions` 预留右内边距；长会话标题会延伸到 Run / 面板开关按钮下方（与 `56-conversation-css.md` §5 第 4 条一致）。
- `ConversationTimeline.tsx` 把 `data-conversation-row-layout` 放在所有行共用的外层容器上；原版是每行各自 `pr-6 pl-5 [data-conversation-row-layout]`，外层只是一列 `flex flex-col gap-2`，且外层无 `pb-4`。
- 工具列表最后一项沿用 `ToolCardShell` 固定的 `marginBottom:8`，与原版末项 `marginBottom:0` 不一致，末尾多出 8px。
- 滚动容器缺少原版 `--conversation-surface` 背景令牌；composer 状态区缺少 `@container` 且右内边距写死 `pr-6`（原版按滚动条覆盖变量计算，默认同为 1.5rem）。
- 提示条/错误条 `text-body-ui` 未配 `leading-body-ui`，多行时行高继承 1.5。

### 7.3 改动

`frontend/src/pages/ChatDetailPage.tsx`：
- 新增 `headerActionsRef` + `headerActionsWidth` 状态：`useLayoutEffect` 中读 `offsetWidth` 并用 `ResizeObserver`（回退 `window.resize`，差值 < 0.5px 不重渲染）跟踪动作区宽度；头部 `paddingRight` 取实测宽度，长标题在按钮左侧截断，不再被覆盖（对应原版 `--chat-header-actions-width`）。
- 标题内层改为原版结构 `flex min-w-0 items-center gap-2 select-none`，文本仍为 `text-body-medium text-default` + `font-medium`。
- 滚动区加 `bg-[var(--conversation-surface,var(--background-color-default))]`。
- composer 状态区类改为原版 `uA`：`conversation-status-area @container ... max-w-[800px] pr-[max(0px,calc(1.5rem-var(--conversation-composer-scrollbar-inset,var(--conversation-scrollbar-overlay-inset,0px))))] pb-2 pl-5`。
- 无模型提示条、发送错误条补 `leading-body-ui`。
- 保留 R5-09/R5-23 的 `composerHeight + 64` spacer/scrollPadding/居中回底按钮/`overflowAnchor:none`/ResizeObserver+MutationObserver 贴底逻辑不变。

`frontend/src/features/conversation/ConversationTimeline.tsx`：
- 去掉外层统一 `pr-6 pb-4 pl-5[data-conversation-row-layout]`；外层改为 `flex min-w-0 flex-col gap-2[data-conversation-recent-activity]`，每个消息行、工具列表、ThoughtRow、ModelChangeRow、流式加载行、错误条各自包一层 `div.pr-6.pl-5[data-conversation-row-layout]`，与原始逐行布局一致（内容列 724px 居中不变）。
- 工具列表容器在存在可见工具项时加 `-mb-2`，抵消 `ToolCardShell` 末项固定的 `marginBottom:8`，使工具列表末尾间距符合原版（末项 0，行间仍为 8px）。
- `ConversationTimelineProps` 及内部状态、空态/加载/错误/工具折叠逻辑不变；未修改 `ToolCallRow`、`ToolCardShell`、`MessageBubble` 等组件内部。

### 7.4 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 错误。
- `npx vitest run tests/conversation-components.test.ts tests/conversation-css.test.ts`：21 通过、2 跳过（共 23）。未引入新的失效工具类；`border-danger` 仍在 `conversation-css.test.ts` 白名单中，未在本任务改动（归 CSS 修复任务）。
- 未做浏览器视觉回归（本 worktree 无运行中的 QA 脚本环境）；容器宽度由原版 `[data-conversation-row-layout]` 规则保证 45.25rem 居中，与 R5 报告实测 724px 一致。
