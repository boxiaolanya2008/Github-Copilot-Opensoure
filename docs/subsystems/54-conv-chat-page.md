# S54 子系统 — 会话详情页与对话空态（R4-24）

实现文件：

- 页面 `frontend/src/pages/ChatDetailPage.tsx`（默认导出）
- 空态组件 `frontend/src/features/conversation/ConversationEmptyState.tsx`
- 调研依据 `docs/research/54-conv-chat-page.md`

复用但未修改：`features/conversation/ConversationTimeline.tsx`（含 `DEFAULT_EMPTY_HINTS`）、`MessageBubble`、`ToolCallRow`、`ThoughtRow`、`ModelChangeRow`、`icons.tsx`、`features/composer/MessageComposer`、`features/rightPanel`、`stores/sessionStore`。

## 1. 职责

- 会话详情页头部：会话名（空标题兜底 `New session`）、右上角 `Run` 与右侧面板开关。
- 滚动容器与消息区：加载 / 错误 / 空态 / 未找到四态；接近底部自动吸底，离开底部显示 `Scroll to bottom`。
- 空态：copilot mark（48，`text-muted opacity-15`）+ 10 条原版池畔提示，按会话 ID 确定性选择一条。
- 底部覆盖式 composer 区：保持不变（无模型提示、发送错误、模式与模型状态行）。

## 2. ConversationEmptyState 契约

```ts
export interface ConversationEmptyStateProps {
  hints?: readonly ReactNode[]; // 默认 DEFAULT_EMPTY_HINTS（10 条原版提示）
  sessionId?: string;           // 决定显示的提示条：字符码求和 % hints.length
  className?: string;           // 追加到根 div.flex.flex-col.items-center
}
export function ConversationEmptyState(props: ConversationEmptyStateProps): JSX.Element;
export default ConversationEmptyState;
```

- 导出位置：`frontend/src/features/conversation/ConversationEmptyState.tsx`（本轮未改动 `features/conversation/index.ts`，页面按文件路径直接导入）。
- 结构（对齐原版 `oe` + `Gi`）：
  - 根 `div.flex.flex-col.items-center`
  - mark 容器 `div.opacity-0.animate-onboarding-word-reveal`，内含 `CopilotMarkIcon size={48} className="text-muted opacity-15"`
  - 提示容器 `div.absolute.mt-16.max-w-xl.px-4`
  - 提示 `p[data-testid="session-hint-text"]`，class `prose text-body-ui text-muted text-center opacity-0 animate-onboarding-word-reveal [&_code]:rounded-small [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5`，`style.animationDelay = '80ms'`
- 提示选择：`Array.from(sessionId)` 各字符 `charCodeAt(0)` 求和，对 `hints.length` 取模；无 `sessionId` 或空列表时索引为 0；`hints` 为空数组时回退 `DEFAULT_EMPTY_HINTS`。无定时器（原版没有轮换间隔）。
- 动画收尾：mark 与提示文本的 `onAnimationEnd` 移除 `animate-onboarding-word-reveal`，固定 `opacity: 1`、`animation: none`、清空 `animationDelay`。

### 2.1 默认 10 条提示（逐字）

1. `This session is your scratch pad. Try things here.`
2. `Sessions are a good place to think out loud.`
3. `Type <code>/</code> to explore session commands.`
4. `Pick a repository in the composer to reference its files with <code>@</code>.`
5. `Drop a document into a session to get a summary or analysis.`
6. `Need to write something? Describe it and iterate from there.`
7. `Paste your bullet points and turn them into something polished.`
8. `Paste some code to get help debugging, refactoring, or adding tests.`
9. `Paste JSON and get types, a schema, or sample data back.`
10. `Feeling stuck? Describe the problem and work through it together.`

## 3. ChatDetailPage 行为

- 参数：`useParams<{ chatId: string }>()` 取 `sessionId = chatId ?? ''`；无 `sessionId` 时渲染 `chat-detail-empty`（`Select a session to start chatting.`）。
- 会话加载：`sessionId` 变化时重置滚动/未找到状态，调用 `sessionActions.setActiveSession`、`loadSession`（返回 `null` 记 `sessionMissing`）、`loadSessionMessages`、`loadModels`；卸载/切换时忽略过期结果。
- 标题：`formatSessionTitle(session?.title)`，空标题为 `New session`；头部结构：
  - `header.flex.h-11.shrink-0.items-center[aria-label="Utility"][data-testid="conversation-header"]`
  - `div.min-w-0.flex-1[data-testid="chat-header-title"]` → `div.flex.min-w-0.items-center` → `span.min-w-0.truncate.text-body-medium.text-default` → `span.font-medium`
  - `div.absolute.top-0.right-0.z-40.flex.h-11.items-center.gap-1.pr-2[data-testid="conversation-header-actions"][data-window-caption-anchor]`，含 `Run` 按钮（`DEFAULT_SMALL_BUTTON_CLASS` + `PlayIcon`）与 `RightPanelToggle`。
- 根容器：`div.flex.h-full.min-h-0.min-w-0[data-conversation-session-id][data-session-status]`，主列 `div.relative.flex.h-full.min-h-0.min-w-0.flex-1.flex-col[data-window-header="split"]`。
- 四态：
  - 未找到：`!session && sessionMissing && messages.length === 0 && !messagesLoading` → `chat-session-not-found`：`Failed to restore session` / `The previous conversation could not be loaded. Retry to load it again.` / `Retry`（`chat-session-retry`，重新 `loadSession` + 强制 `loadSessionMessages`），不渲染消息区与 composer。
  - 加载：`messages.length === 0 && messagesLoading` → 交给 `ConversationTimeline` 的 `loading`（`Resuming session`）。
  - 错误：`messages.length === 0 && messagesError` → 交给 `ConversationTimeline` 的 `error` 分支（`role="alert"` + `Retry`）。
  - 空态：`messages.length === 0 && !messagesLoading && !messagesError` → `div.w-full.pt-[10px].pb-6[data-conversation-empty-state]` → `div.pr-6.pl-5[data-conversation-row-layout]` → `div.flex.min-w-0.flex-col.pt-3.pb-2` → `ConversationEmptyState sessionId={sessionId}`。
  - 有消息：`ConversationTimeline`（传入 `messages`、`streaming={running}`、`sessionId`、`loading`、`error={messagesError}`、`onRetry={handleRetryLoad}`）。
- 滚动：容器 `div.peer.relative.min-h-0.flex-1.overflow-y-auto[data-testid="conversation-body"][data-viewport-at-bottom]`；`messages` 更新时若 `atBottomRef` 为真则 `scrollTop = scrollHeight`；距底 < 48px 视为在底部，否则显示 `aria-label="Scroll to bottom"` 按钮平滑回底；底部 `conversation-bottom-spacer` 高 184px。
- Composer：`conversation-composer-area` / `conversation-status-area` 保持不变；`Steer this session…`、`showFooter={false}`、`onSend`/`onStop`/`onRetry`、无模型提示与发送错误原样保留。

## 4. 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

预期 0 错误。未运行额外前端测试（仓库当前无该页面的单元测试）。

## 5. 已知限制

- `ConversationTimeline` 内部旧的内联空态仍在（供其它调用方 / 未来统一），`ChatDetailPage` 的无消息分支已改用 `ConversationEmptyState`；两者提示选择策略不同（Timeline 6 秒轮换，EmptyState 按原版会话 ID 确定性选择）。
- 原版空态的 connector 附加提示与快捷键附加提示未接入（可通过 `hints` 传入自定义列表）。
- 未还原原版标题重命名菜单、执行位置指示图标、远端会话不可用/账号引导等恢复分支。
- 底部 spacer 固定 184px，未按 composer 实测高度动态计算。
- 无虚拟化；长会话全量渲染。
