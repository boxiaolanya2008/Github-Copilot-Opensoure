# 84 — 流式输出平滑渲染调研（R8-13）

Owned paths: `frontend/src/features/conversation/useSmoothStream.ts`,
`frontend/src/features/conversation/MessageBubble.tsx`, `docs/research/84-smooth-render.md`,
`docs/subsystems/84-smooth-render.md`。

## 目标

token 流式到达时，助手消息气泡按帧平滑追加显示文本，而不是每个 delta 触发一次整块文本跳变与全量
Markdown 重解析/重排；消息结束、组件卸载或切走时立刻同步完整文本并清理定时器/动画帧。

## 原版依据（只读数据 `github-app-no-soure/files/github-exe-extracted/assets`）

### `streamingMarkdownBlocks-CjjtlgRy.js`

- 导出 `S`（流式 Markdown 分块函数）返回结构 `{complete, trailing, trailingOffset, htmlReached,
  requiresWholeDocument, frozenRequiresWholeDocument, refExpansionLeakOffset, trailingCode}`：把流式
  Markdown 切成**已冻结的完整块**（`complete`）与**末尾未完成片段**（`trailing`）。下次更新只从
  `trailingOffset` 之后重新解析，`complete` 块复用，不再全量 parse。
- `H` 在只剩一个顶层块时把整段文本都归入 `trailing`（`p.length <= 1` 分支），只有出现多个块才冻结前面的块。
- `trailingCode`：未闭合的 fenced code block（`L`/`R`/`ie` 判定）整块留在 trailing，避免在流式过程中
  把正在到来的代码块错误冻结进列表/引用等容器。
- `W`/`oe`/`ce`/`Y`/`X`：对 `html` 节点判定 `none`/`temporary`/`sticky`——行内标签（`<copilot-ref>`、
  `<span>` 等）临时未闭合可以继续渲染，块级 HTML 则视为 `sticky` 并暂停冻结，等闭合后再处理。
- `l`（remark 插件）在解析前丢弃 `l(value) === 'complete'` 的完整 HTML 注释，`a`（`u`/`d`）递归清理
  完整 HTML 节点。

### `markdown-progressive-processing-BqPRP6Ud.js`

- 分块预算解析：`c = 12000` 字符预算，`r = 6000` 单块上限；`j(t)` 走 `O(t, (r, i) => ...)` 按行推进，
  `e(t.slice(r, i))` 每块解析一次，遇到 `p(t, r, i) === null`（非普通段落）或预算耗尽即让出主线程，
  `A` 跳过空行继续下一块。
- 空闲调度 `J`：优先 `window.requestIdleCallback`，`timeout: a = 1000`；`timeRemaining() < o = 10`
  且仍在 `performance.now() + a` 预算内时重新排队，否则退回 `requestAnimationFrame`；返回取消函数。
- 输入优先级 `K`：`navigator.scheduling?.isInputPending?.({includeContinuous: true})` 为真时把延迟
  放大 3 倍（`q`），避免流式解析阻塞用户输入。
- LRU 缓存：`M`/`N`/`P`/`F` 四组 `Map`，上限 `i = 4`，按插入顺序淘汰最旧项；`U`/`H` 用
  `processedLength` 判断缓存是否仍可复用。

### `Conversation-DTjFx5aJ.js`

- 时间线（含虚拟化行与滚动）大量用 `requestAnimationFrame` 合并每帧工作：例如 `flushSync` 放在
  `requestAnimationFrame` 回调内、`scroll` 监听用 `r` 标志每帧最多刷新一次、布局测量用 rAF 节流。
- 过渡动画带 `motion-reduce:animate-none`，尊重 `prefers-reduced-motion`。

### `useWebSocketTransport-B_zITPWP.js`

- `assistant.message_delta` 只接受 `deltaContent` 非空的字符串；文本按 `content + deltaContent` 拼接。
- 高频事件按 `event:<id>` 键做延迟/合并（`I3`/`L3`/`Nj` 等 Map），并有 `deltaContent.length * 2`
  的 delta 权重估算，用于限流调度。

## 重建实现选择

原版的核心是把 Markdown 分成“冻结块 + 尾部”并用 idle/分块预算避免每次 delta 全量重解析。重建项目
的 `MarkdownLite` 目前是纯函数 `parseMarkdown(text)` + `useMemo`，没有原版 remark 的块级位置信息与
冻结缓存。R8-13 在不动 `MarkdownLite` 契约的前提下，采用更轻量的**按帧字符推进**方案：

1. `useSmoothStream(content, streaming)`：
   - streaming 期间用 `requestAnimationFrame` 循环，每帧最多 `setState` 一次，把可见长度推进到目标长度。
   - 指数追平 `advanceSmoothLength`：`step = ceil(backlog * (1 - exp(-elapsed / 90ms)))`，至少 1 字符，
     单帧 elapsed 截断 100ms；积压越多推进越快，尾部逐步收窄，避免整块跳变。
   - 只在完整码点边界截断（`safeBoundary` 不切开 UTF-16 低代理项），避免半个 emoji 的瞬时渲染。
   - `streaming` 变 false 时渲染直接返回完整 `content` 并取消帧循环；`content` 变短/前缀不一致/流式刚开始
     时直接 snap 到完整长度，不重放历史文本。
   - `prefers-reduced-motion: reduce`、无 `requestAnimationFrame` 环境（SSR/Node 测试）直接返回完整文本。
2. `MessageBubble`：在组件顶部无条件调用 `useSmoothStream(content, role === 'assistant' && streaming)`，
   助手消息的 `MarkdownLite` 改用平滑后的文本；`content` 本身仍用于 `Working` 占位、复制、Incomplete
   文案与 `data-status`，因此 props/导出/testid/测试契约不变。
3. 与 `MarkdownLite` 的配合：`MarkdownLite` 的 `source`/`blocks` 是 `useMemo(text)`，所以重解析频率从
   “每个 delta 一次”降为“每帧一次”；流式光标 `data-streaming-cursor` 保持在末尾。

## 与原版差异

- 原版冻结完整 Markdown 块、只重解析尾部；重建版仍每帧重解析当前可见文本，靠帧节流控制成本，未实现
  Markdown AST 块级缓存。
- 原版使用 `requestIdleCallback` / `isInputPending` 做后台分块预算；重建版只用 rAF，没有 idle 让出与
  输入优先级判断（消息体量下每帧一次 parse 已足够）。
- 原版在 `Conversation` 层对虚拟化行/滚动做 rAF 合并；重建版时间线不在本次 files_owned 内，本次只处理
  消息气泡文本的平滑推进。
- 原版没有独立的 streaming 光标节点；`data-streaming-cursor` 是重建项目 `MarkdownLite` 既有约定，保留。
