# R54 调研 — 会话详情页与对话空态（R4-24）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录第四轮 R4-24 对原版会话详情页 `ChatDetailPage` 与对话空态 `ConversationEmptyState` 的核对依据、逐字文案与重建差异。

## 1. 原版依据

| 原版 chunk | 关键符号 / 片段 | 结论 |
|---|---|---|
| `ChatSessionShell-DQaf0MOT.js` | `N`（10 条池畔提示）、`oe`（memo 空态组件）、`se`（标题兜底）、`I`/`R`（壳层装配） | 空态由 `oe` 渲染，提示列表固定为 `N` 拼接的附加提示；`hintIndex` 由 `Hi(sessionId)` 计算 |
| `renderOpenInMenuPopupSection-DJfA759E.js` | `Hi`（提示索引）、`Gi`（`session-hint-text` 提示组件）、`Ui`/`Wi`（动画结束收尾）、`Ji`/`K`（附加提示，含键盘快捷键与模式提示） | 空态提示渲染结构与 class 逐字来源；提示选择是会话 ID 的确定性函数，**没有定时轮换** |
| `ChatSessionShell-CjiH0B3U.js` | `export{e as ChatSessionShell}` | 壳层入口仅转发 `ChatSessionShell-DQaf0MOT.js` 的导出 |
| `ChatSessionSlot-Btw60JUV.js` | `createContext(null)`、`useContext` | 会话插槽上下文，不含额外 UI |
| `useChatSessionTitleMenu-C8P4-H4-.js` | `_n`（标题头部）、`Gn`（重命名/菜单状态）、`Fn`（会话壳状态） | 头部 `chat-header-title`、`min-w-0 truncate text-body-medium text-default`、`font-medium` 文案来源 |
| `chatTitleStyles-Cwhb2dch.js` | `Oe`（会话主面板骨架）、`dn`/`je`（标题 class）、`Ee`（恢复失败态）、`ye`/`N`（面板开关） | 头部 `header.flex.h-11`、右上角 `absolute top-0 right-0 z-40 flex h-11` 动作锚点、`data-window-header="split"` 来源 |
| `Conversation-DTjFx5aJ.js` | `conversation-body`、`conversation-bottom-spacer`、`Scroll to bottom`、`data-conversation-empty-state` | 滚动容器、底部占位与空态 DOM 位置来源 |
| `ConversationLoadingRow-DKNSjd_p.js` / `ConversationLoadingIndicator-DrloV1An.js` | `Resuming session` 等 | 加载态文案已在 `ConversationTimeline` 中实现，本轮不改 |

## 2. 空态原版结构

`ChatSessionShell-DQaf0MOT.js` 中空态组件 `oe`：

```text
div.flex.flex-col.items-center
  div.opacity-0.animate-onboarding-word-reveal[onAnimationEnd]
    CopilotMarkIcon(size=48, className="text-muted opacity-15")
  div.absolute.mt-16.max-w-xl.px-4
    p[data-testid="session-hint-text"]
      class="prose text-body-ui text-muted text-center opacity-0 animate-onboarding-word-reveal
             [&_code]:rounded-small [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5"
      style="animation-delay: 80ms"
      [onAnimationEnd]
```

- `Conversation-DTjFx5aJ.js` 中空态外层为 `div.w-full.pt-[10px].pb-6[data-conversation-empty-state]` → `div.pr-6.pl-5[data-conversation-row-layout]` → `div.flex.min-w-0.flex-col.pt-3.pb-2`，`oe` 置于其内。
- 动画收尾（原版 `Ui`）：动画结束后移除 `animate-onboarding-word-reveal`，设置 `opacity: 1`、`animation: none`、清空 `animation-delay`，避免重渲染闪烁。
- 提示文本 `onAnimationEnd` 同样执行收尾；原版 `Wi` 用于提示容器内所有动画的 `finish()`（列表切换时），重建不维护动画列表，仅对 mark 与提示文本应用同等收尾。

### 2.1 10 条提示文案（逐字）

来自 `ChatSessionShell-DQaf0MOT.js` 的 `N`：

1. `This session is your scratch pad. Try things here.`
2. `Sessions are a good place to think out loud.`
3. `Type ` + `<code>/</code>` + ` to explore session commands.`
4. `Pick a repository in the composer to reference its files with ` + `<code>@</code>` + `.`
5. `Drop a document into a session to get a summary or analysis.`
6. `Need to write something? Describe it and iterate from there.`
7. `Paste your bullet points and turn them into something polished.`
8. `Paste some code to get help debugging, refactoring, or adding tests.`
9. `Paste JSON and get types, a schema, or sample data back.`
10. `Feeling stuck? Describe the problem and work through it together.`

原版 `renderOpenInMenuPopupSection` 另有附加提示（`Ji`：模式切换 `Shift+Tab`、Plan/Autopilot 说明、粘贴图片等；`C()` 来自外部注入的 connector 提示），`ChatSessionShell` 中 `oe` 传给 `Gi` 的列表是 `[...N, ...a]`。重建没有 connector 提示注入源，空态默认仅使用上述 10 条（与 `DEFAULT_EMPTY_HINTS` 一致），可由 `hints` prop 追加或替换。

### 2.2 提示索引与“轮换”

原版 `renderOpenInMenuPopupSection` 的 `Hi(e)`：

```js
function Hi(e){return e?Array.from(e).reduce((e,t)=>e+t.charCodeAt(0),0):0}
```

`Gi` 以 `hints[hintIndex % hints.length]` 渲染；`ChatSessionShell` 传入 `hintIndex: Hi(sessionId)`。
因此原版**没有定时轮换间隔**：同一会话始终显示同一条提示，不同会话按会话 ID 字符码之和取模选条。

重建决策：`ConversationEmptyState` 完整复刻 `Hi` 的确定性索引（`Array.from(sessionId)` 逐字符 `charCodeAt(0)` 求和后对提示数取模）；未加入定时轮换。既有 `ConversationTimeline`（不在本轮 files_owned）保留其 6 秒轮换实现，`ConversationEmptyState` 不被其约束。

## 3. 会话详情页原版结构

### 3.1 标题头部

- 原版 `_n`（`useChatSessionTitleMenu` 导出 `i`，被 `ChatSessionShell` 作为 `re` 传入）：
  - 外层 `Gt`（view-header）`border: false`、`className="@container group/header"`；
  - 标题区 `Wt.min-w-0` → `div.flex.min-w-0.items-center` → `div.flex.min-w-0.items-center.gap-2.select-none[data-testid="chat-header-title"]` → `span.min-w-0.truncate.text-body-medium.text-default` → `span.font-medium` 显示标题；
  - 左侧可带执行位置指示 `Xt`（`executionLocation`）与 `leadingActions`（工作流）。
- 原版 `ChatSessionShell` 标题兜底 `se(e,t)`：`e?.title?.trim()`，空时返回 `New session`（home 且标题为 `New chat` 也返回 `New session`）。重建用 `formatSessionTitle(session?.title)`，空标题显示 `New session`。
- 原版 `chatTitleStyles` 的 `Oe` 主面板：
  - 根 `div.relative.flex.h-full.flex-col[data-window-header="split"]`；
  - `<header className="flex h-11 shrink-0 items-center">`；
  - 标题容器 `div.min-w-0.flex-1`；
  - 头部动作锚点 `div.absolute.top-0.right-0.z-40.flex.h-11.items-center.gap-1.pr-2[data-testid="chat-header-actions-anchor"][data-window-caption-anchor]`（原版 `Run` 按钮由 `headerActions` 传入，面板开关见 `ye` 的 `Toggle panel`）。
- 重建映射：`chat-header-title` 结构逐字对齐；动作锚点保留既有 `data-testid="conversation-header-actions"` 以兼容页面测试，同时带 `data-window-caption-anchor` 与 `@container` 无关的绝对定位 class；`Run` 与 `RightPanelToggle` 行为保持现状。

### 3.2 标题/模型/分支信息

- 原版头部不显示模型名与分支名；模型在 composer 状态行与模型选择器，分支属于会话列表的可选详情字段（`SessionRecord` 无分支字段）。
- 重建页面：composer 底部状态行继续显示 `${sessionId}/${modelLabel}`、`MODE_LABELS[mode]` 与运行圆点；外层 `[data-conversation-session-id]` 增加 `data-session-status` 透出会话状态（不改动原版 DOM）。

### 3.3 滚动容器与流式吸底

- 原版 `Conversation-DTjFx5aJ.js`：`div.peer.relative.min-h-0.flex-1.overflow-y-auto[data-testid="conversation-body"]`；
  末尾 `div[aria-hidden="true"][data-testid="conversation-bottom-spacer"]` 高度为 `M + 64`（`M` 为 composer 实测高度）；空态时外层为 `data-conversation-empty-state`。
- 「Scroll to bottom」按钮原版 class：
  `absolute bottom-4 left-1/2 -translate-x-1/2 scale-90 opacity-0 transition-all duration-250 ease-out data-[visible=true]:pointer-events-auto data-[visible=true]:scale-100 data-[visible=true]:opacity-100`，`aria-label="Scroll to bottom"`，位于 composer 覆盖层之上（`io` 浮层内）。
- 重建保留：`conversation-body` 滚动容器、`data-viewport-at-bottom`、48px 吸底阈值、`messages` 变化时在底部自动 `scrollTop = scrollHeight`、底部 spacer 184px 与右下角滚动按钮；空态时 `data-conversation-empty-state` 位于滚动容器内。

### 3.4 加载 / 错误 / 未找到

- 加载：`messagesLoading && messages.length === 0` 交给 `ConversationTimeline` 的 `loading` 分支（`Resuming session`）。
- 消息错误：`messagesError` 交给 `ConversationTimeline` 的 `error` 分支/横幅与 `Retry`。
- 未找到：原版 `Ee`（`chatTitleStyles`）在会话无法恢复时显示标题 `Failed to restore session`、描述 `The previous conversation could not be loaded. Retry to load it again.` 与 `Retry` 按钮（另有 `Session unavailable` / 账号引导等分支依赖远端可用性，重建无对应数据）。
  重建在 `loadSession(sessionId)` 返回 `null` 且 store 中无该会话、消息为空、非加载时，显示同样的标题/描述/`Retry`（`data-testid="chat-session-not-found"` / `chat-session-retry"`），点击重新 `loadSession` 并强制重载消息；会话出现后自动恢复正文与 composer。

### 3.5 composer 组合

- 原版 `conversation-composer-area` / `conversation-status-area`、`Steer this session…` 占位、无模型提示 `chat-no-provider-notice`、发送错误 `chat-send-error` 与 `Retry`、模型选项与模式状态行均在 T13 / 前几轮完成，本轮保持不变。

## 4. 重建映射与差异

| 项 | 原版 | 重建 | 差异 |
|---|---|---|---|
| 空态组件 | `ChatSessionShell` 的 `oe` + `Gi` | `frontend/src/features/conversation/ConversationEmptyState.tsx` | `ConversationTimeline` 内部仍保留旧的内联空态（不在本轮 files_owned）；`ChatDetailPage` 无消息时改用 `ConversationEmptyState` |
| 提示索引 | `Hi(sessionId)`（字符码求和取模） | `hintIndexForSession` 同算法 | 无差异 |
| 定时轮换 | 无 | 无（`ConversationEmptyState`） | 既有 `ConversationTimeline` 6s 轮换未改动 |
| 附加提示 | `[...N, ...connectorHints, ...keyboardHints]` | 默认仅 10 条 `N` | 无 connector / 快捷键提示数据源，可通过 `hints` 传入 |
| 提示动画收尾 | `Ui` 移除动画类并固定 opacity | `finishReveal` 同逻辑 | 无 `Wi` 批量 finish |
| 标题头部 | `chat-header-title` + `font-medium` + 绝对定位动作锚点 | 同 | 保留既有 testid；未移植重命名菜单/执行位置图标 |
| 标题兜底 | 空标题 `New session` | `formatSessionTitle` → `New session` | 无差异 |
| 未找到 | `Failed to restore session` + 描述 + `Retry` | 同（本地 `sessionMissing` 判定） | 无远端可用性 / 账号引导分支 |
| 底部 spacer | `M + 64`（composer 实测） | 固定 184px | 未实测 composer 高度 |
| 滚动按钮位置 | composer 浮层内居中 `bottom-4` | 右下角 `right:24, bottom:196` | 保持既有实现，避免遮挡 composer |

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 错误。
- 未修改 `ConversationTimeline`、`MessageBubble`、`ToolCallRow`、`ThoughtRow`、`ModelChangeRow`、`types`、`icons`、`index.ts`。
