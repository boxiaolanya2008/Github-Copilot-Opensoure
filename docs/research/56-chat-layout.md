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
