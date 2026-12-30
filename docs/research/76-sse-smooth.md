# 76 — SSE 平滑流式输出调研（R8-04）

## 目标

解决对话流式输出“一帧一帧掉帧”、整块跳变的问题：后端把上游 LLM 的每个 token 增量及时、按序、
无批处理延迟地推给 SSE 订阅者；前端按帧（rAF）合批刷新 UI，但每个增量都必须保留且顺序不变。

## 原版依据

原版反编译产物位于 `github-app-no-soure/files/github-exe-extracted/assets/`：

- `useWebSocketTransport-B_zITPWP.js`
  - 事件模型：`assistant.message_delta` / `assistant.reasoning_delta` 是高频增量事件，数据字段为
    `{ messageId, deltaContent }` / `{ reasoningId, deltaContent, messageId }`；`assistant.message` /
    `assistant.reasoning` 携带完整内容做收尾（见 `Zbe` / `as` / `Qbe`）。
  - 增量合批：存在按 key（`event:<id>`、`progress:<kind>:<toolCallId>`）的待处理队列，同一 key 的
    最新增量覆盖旧值，最终提交不进历史事件表（`Ubt` 在 fork 场景下对 delta 事件做的合并）。
  - 调度：`typeof requestAnimationFrame == 'function' ? requestAnimationFrame(cb) : setTimeout(cb, 0)`、
    `queueMicrotask` 两种调度器在 bundle 中反复出现，用于把同一帧内到达的多条状态更新合并到一次提交。
  - 渲染节奏：同一消息的连续 `message_delta` 在已有 `status` 非 `streaming` 时丢弃，保证收尾消息
    （`assistant.message`）不会被迟到增量覆盖。
- `streamingMarkdownBlocks-CjjtlgRy.js`
  - 流式 Markdown 按块解析：已闭合的块缓存为 `complete[]`，末尾未闭合的块作为 `trailing` 重新解析，
    增量只重算尾部，避免每个 token 都整篇重排。
  - 代码块/HTML/引用定义等需要整文档语义的节点（`requiresWholeDocument`）会回退为整篇解析。
- `conversationIngest-FjyAWpRC.js`
  - `CONVERSATION_INGEST` 集中登记会话事件 ingest 方法（`processSessionEvent`、
    `rebuildSessionFromEvents`、`hydrateSessionMessages` 等），事件先入队再批量 ingest。
- `Conversation-DTjFx5aJ.js`
  - 消息列表虚拟化与滚动跟随使用 `requestAnimationFrame` 调度测量/滚动（`d = () => { cancelAnimationFrame(u); u = requestAnimationFrame(l) }`），
    滚动跟随以帧为单位检查 `scrollHeight - clientHeight - scrollTop`，避免每次 delta 都触发同步布局。
  - 大量 `flushSync` 仅在虚拟化行高测量/滚动锚定时使用，普通流式更新走 React 自动合批。

## 重建项目现状与根因

- 后端 `backend/src/sse.ts`：
  - 响应头已带 `Cache-Control: no-cache, no-transform`、`Connection: keep-alive`、
    `X-Accel-Buffering: no`，`broadcast` 同步逐条 `res.write`，没有定时器合并或 token 缓冲。
  - 但未设置 `socket.setNoDelay(true)`，依赖 Node 默认的 TCP Nagle 算法；在逐 token 小包写入时，
    Nagle 会把小包积攒到对端 ACK 再发，造成可感知的延迟与成块到达。`backend/src/server.ts`
    的 HTTP/WS 服务同样没有显式禁用 Nagle。
- 前端 `frontend/src/protocol/sseClient.ts`：
  - `connectFetch` 已用 `ReadableStream.getReader()` 逐 chunk 解码并喂给 `createSseParser`，没有等整包。
  - `emitFrame` 对每个解析出的帧同步调用全部 `onSseMessage` 订阅者。上游 token 速度高时，一帧内可能
    到达多个 `message_delta`；每次回调都会驱动 sessionStore 的 `applyChatEvent` + `setState`，
    在 rAF 之外（例如网络读取回调）触发同步状态更新，容易造成同一帧内多次 React 提交或跨帧抖动。
- `frontend/src/protocol/client.ts`：
  - `dispatchServerEvent` 通过事件 ID 去重（`seenEventIds`），WS 与 SSE 两条通道共用；逻辑在分发前
    同步完成，只增加一次 Set 查询，不引入定时器或延迟。
  - `onServerEvent` 在 SSE 模式下以 SSE 为唯一事件源（SSE 已开时忽略 WS 广播），避免重复分发。

## 改动

### 后端

- `backend/src/sse.ts`
  - `handleRequest` 在 `writeHead` 后对底层 socket 调用 `setNoDelay(true)`，并在每次 `write` 前再次
    确保（重连/复用连接也生效）。
  - 保持 `res.flushHeaders()` 立即发送响应头；`broadcast` 继续同步逐条 `res.write(formatFrame(record))`，
    不合并、不延迟、按 `nextId` 严格排序；`Last-Event-ID`/`since` 回放逐条写出。
- `backend/src/server.ts`
  - `httpServer.on('connection', socket => socket.setNoDelay(true))` 关闭所有连接（HTTP/SSE/WS 共用
    端口）的 Nagle。
  - `WebSocketServer` 显式 `perMessageDeflate: false`，避免压缩缓冲导致事件批量到达。

### 前端

- `frontend/src/protocol/sseClient.ts`
  - `emitFrame` 同步解析并更新 `lastEventId` / `retry`，然后把消息放入 `pendingMessages` 队列并
    `scheduleFlush()`。
  - 调度器优先 `requestAnimationFrame`（每帧最多一次 UI 通知），无 rAF 的环境退回 `queueMicrotask`，
    再退回 `setTimeout(0)`。
  - 刷新时按入队顺序逐条调用 `onSseMessage` 订阅者，所有 token 增量完整保留；同一帧内的多条增量在
    同一次事件循环 tick 内驱动 store，React 18 自动合批为一次渲染。
  - 追加导出 `flushSseMessages()` 供需要同步排空的场合（测试/关闭前）。
  - 连接超时（`heartbeatTimeoutMs`）、指数退避重连、`retry` 服务端提示、`Last-Event-ID`（同时作为
    query `since` 与请求头发送）、401/403/404/405 禁用、EventSource 回退全部保持不变。
  - `closeInternal` 在关闭前先排空 `pendingMessages`，避免最后几个 token 丢失。

- `frontend/src/protocol/client.ts`
  - 去重逻辑不变：`collectEventIds` + `seenEventIds`（上限 2048）在分发前同步完成；SSE 批量刷新后
    仍按帧内顺序逐个经过 `dispatchServerEvent`，不增加额外延迟，也不改变 WS/SSE 优先级规则。

## 性能预期

- 端到端延迟：消除 Nagle 后每个 token 在 `res.write` 后立即发出（同机/局域网亚毫秒级），不再出现
  数十毫秒级的小包合并等待。
- 渲染：每帧最多一次 SSE 批量通知，N 个 token/帧只触发同一次 React 提交，减少掉帧；增量内容不丢失、
  顺序与上游一致。
- 重连回放、心跳与去重行为无回归。

## 验证

```
npx tsc --noEmit -p backend/tsconfig.json
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run backend/test/sse.test.ts tests/protocol.test.ts tests/r6-tool-cards-clean.test.ts
```
