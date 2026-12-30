# R54 调研 — 思考过程 / 推理块（Thought / Reasoning）

源切片目录：`github-app-no-soure/files/github-exe-extracted/assets/`（只读数据）。
本文件记录原版思考行（`Gl` 组件）的 DOM、class、逐字文案、状态流、摘要/耗时算法、Markdown 归一化、
可见性存储语义，以及重建实现与原版的差异。

## 1. 来源切片

| 源文件 | 依据 |
|---|---|
| `Conversation-DTjFx5aJ.js` | 思考行 `Gl = memo(...)`（`data-testid="assistant-reasoning-progress"`）、独立思考行包装（`group-has-[[data-grouped-leading-reasoning]]/reasoning-activity:hidden` + `data-standalone-reasoning`）、`Kl`/`ql` store 选择器、`rn` 声明处读取 `conversation.reasoning.collapsed` 设置 |
| `ConversationLoadingRow-DKNSjd_p.js` | `ot(e,t)` → `Thought for ${e===null||t===null||t<=e?1:Math.max(1,Math.floor((t-e)/1e3))}s`（导出为 `hi`），`Thinking` 进行中文案 |
| `reasoningVisibilityStore-B0G3N629.js` | 持久化 key `reasoning-visibility`、`version: 4`、`partialize` 仅存 `{isVisible:true, hasExpandedReasoning}`、`migrate`/`merge` 用 `o(e)` 判定 `hasExpandedReasoning===true` |
| `reasoningVisibilityStore-CdvfuiZ8.js` | `installReasoningExpandedTracking`：监听设置 `conversation.reasoning.collapsed`，由 `true → false` 时调用 `markReasoningExpanded()` |
| `StartupPermissionPrompt-B3VSX06M.js` | 披露行按钮 `un`（`data-disclosure-row-button`、`aria-expanded`、展开时 `data-panel-open`）、折叠动画容器 `Jt` |
| `useConversationTaskOpener-Bff7rtj7.js` | 推理摘要 `u3`（导出 `Er`）、Markdown 归一化 `ype`（导出 `Wn`）、推理正文渲染 `dpe`（导出 `Gn`）、句子边界 `WS`（`run-DkIZtJt9.js`）、行内 Markdown 清理 `Gfe`（`useWebSocketTransport-B_zITPWP.js`） |
| `useWebSocketTransport-B_zITPWP.js` | 时间戳转毫秒 `a3`（导出 `Wi`）用于 `Thought for Ns` |
| `store-BUnuLOjE.js` | 设置项 `conversation.reasoning.collapsed`（boolean，默认 `true`）；命令 `conversation.reasoning.toggle`（“Collapse or expand thinking” / “Expand thinking” / “Collapse thinking”），默认键位 `mod+alt+r`（`ctrl+t` 于特定平台） |
| `ActivityTicker-gwpex6Wx.js` | 摘要高亮文本 `kr`（仅做逐字/滑动展示，摘要文本本身已由 `u3` 产出） |

## 2. 原版组件结构（`Gl`）

```js
Gl = memo(({ announcementId, isActive, isCollapsed, onCollapsedChange, reasoningText, completedAt, startedAt }) => {
  const hasText = !!reasoningText?.trim();
  const normalized = hasText ? normalize(reasoningText) : null;        // Wn / ype
  const summary = isActive && isCollapsed ? summarize(reasoningText) : null; // Er / u3
  const expandedEver = useStore(hasExpandedReasoning);                  // Fc(Kl)
  const markExpanded = useStore(markReasoningExpanded);                 // Fc(ql)
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (!isActive || !isCollapsed || !hasText || expandedEver) { setHint(false); return; }
    const t = setTimeout(() => setHint(true), 5000);
    return () => clearTimeout(t);
  }, [isActive, isCollapsed, hasText, expandedEver]);
  const shortcut = keybindingLabel('conversation.reasoning.toggle');
  if (!hasText) return null;
  const label = isActive ? 'Thinking' : `Thought for ${...}s`;
  // expanded = !isCollapsed; onToggle = () => { if (isCollapsed) markExpanded(); onCollapsedChange?.(!isCollapsed); }
  return (
    <div data-testid="assistant-reasoning-progress"
         data-a11y-chat-announcement="reasoning"
         data-a11y-announcement-id={announcementId}
         data-a11y-chat-announcement-copy
         data-streaming={isActive || undefined}>
      <button type="button" data-disclosure-row-button data-testid="assistant-reasoning-toggle"
              aria-expanded={!isCollapsed} data-panel-open={!isCollapsed ? '' : undefined}
              className="group flex w-full cursor-pointer items-center gap-2 rounded-small text-left
                         text-body-ui leading-body-ui text-muted hover:text-default
                         focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
              onClick={toggle}>
        <span className="inline-flex size-3.5 items-center justify-center">
          <ThoughtBalloonIcon size={12} className="text-muted" />
        </span>
        <span className={isActive ? 'shrink-0' : 'min-w-0 truncate'}>{label}</span>
        {summary && <><span className="shrink-0 text-disabled">·</span>
                     <span className="min-w-0 truncate text-disabled">{summary}</span></>}
        {hint && <><span className="shrink-0 text-disabled">·</span>
                  <span className="shrink-0 text-disabled">{shortcut} to expand</span></>}
      </button>
      {!isCollapsed && normalized && (
        <div className="pb-1.5" data-testid="assistant-reasoning-body" data-selectable="true">
          <div className="ml-[6.5px] border-l border-muted pl-4">
            <Markdown text={normalized} streaming={isActive}
              className="pt-1.5 text-body-ui italic leading-body-ui
                         [&_code]:not-italic [&_pre]:not-italic [&_em]:not-italic
                         [&_pre]:p-2 [&_pre]:max-h-48 [&_pre]:overflow-auto [&_pre]:text-[0.85em] [&_pre_code]:text-inherit" />
          </div>
        </div>
      )}
    </div>
  );
});
```

外层（独立思考行）：

```text
div.group-has-[[data-grouped-leading-reasoning]]/reasoning-activity:hidden[data-standalone-reasoning][data-entities="reasoning"]
  └─ Gl（announcementId = `${sessionId}::reasoning:${segmentId}`，
         isActive = 当前流式推理 || 推理状态 === 'streaming'，
         reasoningText = 推理内容，startedAt = 行 createdAt，
         completedAt = 推理状态 === 'stable' 时的 updatedAt）
```

要点：

- 原版 `Gl` 在文本为空时直接 `return null`（无内容的流式推理不渲染思考行；“Thinking”加载行由 `ConversationLoadingRow` 的画布加载行承担）。
- 折叠状态：`Y = 用户覆盖值 ?? 设置(conversation.reasoning.collapsed)`；设置默认 `true`（折叠）。
- 展开操作会调用 `markReasoningExpanded()`，之后提示文字消失。
- 无复制按钮；展开体通过 `data-selectable="true"` 支持文本选择。
- 正文是斜体 muted markdown（原版 dpe 的 class 即上表 `pt-1.5 ... italic ...`）。
- 进行中折叠时摘要前有 `·`；摘要为空（如纯代码/列表/无句号）时只剩标题。
- 提示 `· <shortcut> to expand` 仅在“进行中 + 折叠 + 有正文 + 从未展开过 + 5 秒后”出现。

## 3. 摘要算法（`u3` / `Er`）

```text
1. 空文本 → null。
2. 统一 \r\n → \n，移除 ``` 围栏代码块（/```[\s\S]*?```/g）。
3. 按 /\n\n+/ 切段，逐段 trim 并过滤空段。
4. 从最后一段向前：
   a. 段落本身是单行且形如标题（/^#{1,6}\s+\S/）或整体加粗（/^(\*\*|__)(?!\s).*\S\1$/）→ 跳过。
   b. 取段落第一行；为空或是列表/表格行（`- `、`* `（非 `**`）、`| `、`^\d+\.\s`）→ null（该段失败，继续向前）。
   c. 依次剥离 Markdown 块前缀（`#`、`>`、列表序号）、行内标记（图片/链接/行内代码/粗体/斜体/删除线/转义）并与空白折叠为单空格。
   d. 从下标 10 开始在纯文本中找第一个句末标点 `[.!?](?=\s|$)`（跳过 `e.g./i.e./cf/vs/fig/mr/mrs/prof/dr.` 缩写结尾，以及 `etc.` 后非空且非大写开头的写法）；找不到 → null。
   e. 取到该标点为止（含标点）；长度 ≤ 80 直接返回；否则截到 80 字符，在最后一个空格处截断（空格位置需 > 20，否则保留 80 字符），末尾加 `…`。
5. 全部段落失败 → null。
```

## 4. 推理 Markdown 归一化（`ype` / `Wn`）

```text
1. trim → null 若空；\r\n → \n；\n{3,} → \n\n。
2. 把 ``` 代码块替换为私有区占位符，保护代码内容不参与以下处理。
3. 逐行处理：
   - 若一行形如 `<句子><句末标点或冒号>` 紧跟整体加粗/标题（/^(.*[.!?:])((?:\*\*|__)[^\n]+?(?:\*\*|__))$/）且后半是独立标题行：
     拆成两行并在中间插空行。
   - 独立标题/整体加粗行：前后至少各有一空行（首尾除外）。
   - 其他行原样保留。
   合并后再次把 \n{3,} 折叠为 \n\n。
4. 还原代码块占位符。
5. 若首行是独立标题/整体加粗行且后面还有非空内容，去掉首行；否则保留。
6. 结果为空字符串时返回 null。
```

## 5. 可见性存储（`reasoningVisibilityStore`）

原版为 zustand persist 切片：

```js
persist(
  (set, get) => ({
    isVisible: true,
    hasExpandedReasoning: false,
    markReasoningExpanded: () => { if (!get().hasExpandedReasoning) set({ hasExpandedReasoning: true }); },
  }),
  {
    name: 'reasoning-visibility',
    version: 4,
    partialize: (s) => ({ isVisible: true, hasExpandedReasoning: s.hasExpandedReasoning }),
    migrate: (s) => ({ isVisible: true, hasExpandedReasoning: isObject(s) && s.hasExpandedReasoning === true }),
  },
);
```

- localStorage 值形状：`{"state":{"isVisible":true,"hasExpandedReasoning":false},"version":4}`。
- `isVisible` 恒为 `true`，保留兼容；原版 `Conversation` 只消费 `hasExpandedReasoning`（`Gl` 中用于隐藏“按快捷键展开”提示）。
- `installReasoningExpandedTracking()`：订阅设置 `conversation.reasoning.collapsed`，当值由 `true` 变为 `false`（用户通过设置/命令把思考默认改为展开）时写入 `hasExpandedReasoning: true`。

## 6. 重建实现与原版差异

| 项 | 原版 | 重建 | 理由 |
|---|---|---|---|
| `Gl` 核心 | 单一 memo 组件 | `ReasoningActivityRow`（`ReasoningBlock.tsx` 内导出），`ThoughtRow` 与 `ReasoningBlock` 共用 | 保持 `ThoughtRow` props 兼容，同时新增 `ReasoningBlock({message, className})` |
| 折叠动画 | `Jt`（grid-template-rows 过渡，收起后卸载） | 仅在展开时渲染正文（条件渲染） | 与原版 `open=false` 最终态一致；省略过渡动画 |
| 标题栏文字切换动画 | `Wl`（ActivityTicker，slide + minDisplayMs 1000） | 静态 `<span>` | 无显示差异；省略 ticker 状态机 |
| 摘要高亮 | `kr`（ActivityTicker 渲染） | 静态 `<span className="min-w-0 truncate text-disabled">` | 文本内容一致；省略 ticker 动画 |
| 快捷键提示 | `Er('conversation.reasoning.toggle')`（键位系统解析，平台相关 `mod+alt+r` / `ctrl+t`） | 内置默认 `Ctrl+Alt+R`（Mac 平台 `Ctrl+T`），可用 `shortcutLabel` 覆盖 | 前端暂无键位映射服务；平台判断取 `navigator.platform/userAgent` |
| a11y copy 属性 | 受 a11y 设置控制（`!reducedMentions || undefined`） | 恒为 `data-a11y-chat-announcement-copy="true"` | 重建暂无同类 a11y 公告设置 |
| 流式无内容 | `Gl` 返回 null | 同左（返回 null） | 与原版一致，替代旧 `ThoughtRow` 的“空内容且 active 仍渲染 Thinking”行为 |
| 默认折叠 | 设置 `conversation.reasoning.collapsed`（默认 true） | `defaultCollapsed ?? 设置值`，`ThoughtRow` 显式传 `defaultCollapsed` 时优先 | 兼容 `ThoughtRow` 旧 props |
| `installReasoningExpandedTracking` | 应用启动 hydrate 阶段动态 import 并调用（`main-CtEDCGeo.js`） | 导出 `installReasoningExpandedTracking()` 供应用入口调用（本次未改入口文件）；`markReasoningExpanded()` 的写入语义随时可用 | 不修改 `files_owned` 之外的 `main.tsx`/`App.tsx` |
| 文档更正 | — | 旧 `docs/research/09-conversation.md` 所述“hasExpandedReasoning 为 true 时新思考默认展开”不准确：原版只影响快捷键提示的显隐；默认折叠由设置 `conversation.reasoning.collapsed` 决定 | 以 `Conversation-DTjFx5aJ.js` 中 `Gl` 实际代码为准 |
