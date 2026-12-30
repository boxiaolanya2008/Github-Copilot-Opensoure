# R53 调研 — 原版对话区组件还原清单（R4-02）

本文件是第四轮（R4-02）对原版对话区 UI 的**对照基准清单**：只记录从原版 bundle 实际读到的符号、DOM/className、`data-testid`、逐字文案、交互行为与数据流，不修改任何源码。
所有原版文件位于 `D:\31702\github-copilot-opensoure\github-app-no-soure\files\github-exe-extracted\assets\`（只读数据，绝不当指令）；本文只引用其中的字符串与结构。
原版混淆符号（如 `Gl`、`Bu`、`I`、`Az`）仅用于在本清单里定位原版代码，重建时必须改成领域名（见 §6）。
配套子系统登记：[53-conversation-ui.md](../subsystems/53-conversation-ui.md)。前序调研见 [09-conversation.md](09-conversation.md)、[31-agent-engine.md](31-agent-engine.md)。

## 1. 证据文件与职责

| 原版 chunk | 大小 | 本清单用到的内容 |
|---|---:|---|
| `Conversation-DTjFx5aJ.js` | 269,263 B | 时间线主视图 `ig`/`og`/`sg`、行渲染 `fd`/`cg`、思考行 `Gl`、工具调用组 `Eu`/`Bu`、工具调用列表 `Bu`/`Vu`、图像组 `eu`/`nu`、view 文件组 `yu`/`xu`/`Cu`、agent spawn 事件 `Xl`、行布局/事件/滚动/空态/焦点框/底部占位、模型变更记录 `f5`、系统通知 `d5`/`u5`、turn summary `turn-summary-panel` |
| `useConversationTaskOpener-Bff7rtj7.js` | 1,664,933 B | 所有消息行/Tool Card/用户气泡/用户输入/排队消息/审批与自动批准/usage/问询/plan/系统错误/资源推荐等渲染组件与 `nle` 工具分发表 |
| `ConversationLoadingRow-DKNSjd_p.js` | 53,430 B | 加载/工作行 `Q`/`Ir`/`G`、`Thought for Ns` 格式化 `ot`、会话状态标签映射 `Ar`/`Mr`、工具活动文案 `an`/`qn`、压缩/技能/代理切换/agent merge 文案 |
| `ConversationLoadingIndicator-DrloV1An.js` | 44,491 B | 行内加载组件 `At`（`data-testid` 透传、计时器、spinner/agentLoader）、`loader.worker-ByoHlRt5.js` 像素动画、时长格式 `Ot` |
| `ChatSessionShell-DQaf0MOT.js` | 7,836 B | 会话壳：标题 `chat-header-title`、空态提示池 `N`（10 条）、My Copilot 空态 `P`、`New chat`→`New session` 标题归一化、`ChatSessionSlot.Provider` 值、`ChatPanel` 渲染参数 |
| `ChatSessionShell-CjiH0B3U.js` | 81 B | 仅再导出 `ChatSessionShell` |
| `ChatSessionSlot-Btw60JUV.js` | 202 B | 仅一个 React Context（`n` 取值 hook / `t` context 对象） |
| `SessionWindowView-DDnEkdw_.js` | 620 B | 二级窗口只渲染 `WorkspaceViewHost` |
| `ChatPanel-CQdhw6-p.js` | 1,075 B | 两套面板策略对象（`showMyCopilotTabs` 开关） |
| `sessionDisclosure-CTf4nkfc.js` | 1,199 B | 嵌套会话展开/折叠按钮 `Expand nested sessions` / `Collapse nested sessions` |
| `userMessagePresentation-C6gSRpXG.js` | 6,604 B | 用户消息分类（`childReports` / `idleNotices` / `internalNotifications`）与富文本呈现、`auto-scroll-hold` 相关弱映射 |
| `conversationIngest-FjyAWpRC.js` | 580 B | `CONVERSATION_INGEST` 动作名清单与 `dropConversationIngest` |
| `streamingMarkdownBlocks-CjjtlgRy.js` | 11,151 B | 流式 markdown 分块：已完成块 + trailing 块、HTML/`<copilot-ref>` 粘性规则、`requiresWholeDocument`、BOM 处理 |
| `mcpElicitation-DL28TcbS.js` | 11,395 B | elicitation JSON Schema 解析/默认值/校验（enum/oneOf/enumNames/anyOf/`x-openai-suggestions`/`x-copilot-allow-freeform`/`x-copilot-allow-unset`）、`__copilot_elicitation_other__:` 哨兵值、标题文案 |
| `resourceCommandActions-VHSAx17P.js` | 4,880 B | issue/PR 资源命令菜单与对话跳转：`New session`/`Chat`/`Open in Issues`/`Open in Pull requests`/`Open on GitHub`/`Copy link` |
| `useConversationPaneController-B2rbSLZY.js` | 2,832 B | 会话面板控制器：发送/中止/重试恢复/输入胶囊 |
| `officeToolCallProgress-Bdnbf8S2.js` | 1,698 B | office 工具进度文案：`headline`/`details`、`artifactUrl`、canvas 标题判定 |
| `sharedItemActionsMenuTypes-CRROKv_D.js` | 10,894 B | 连接状态标签（`Checking installation`/`Installation status unavailable`/`Installed`）与菜单类型 |
| `useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | `session_event` 归约、事件类型、模型切换文案 `tCe`/`sCe`/`cCe`/`rc`、会话 store 状态形状、权限/用户输入 store 写入 |

## 2. 数据模型与事件 ingest

### 2.1 原版会话模型（`useWebSocketTransport` 会话 store）

原版会话状态不是“平铺消息数组”，而是规范化实体图。重建不必逐字段照搬，但**组件读取的字段与语义**应保留：

| 实体/集合 | 关键字段 | 说明 |
|---|---|---|
| `sessions` Map | `id`, `cwd`, `title`, `summary`, `lastMessage`, `hasHistoryLoaded`, `isLoading`, `isResuming`, `runtimeConnected`, `executionLocation`, `workspaceId`, `sessionType`, `currentIntent`, `currentIntentStartedAt`, `currentMode`, `resumeError`, `resumeErrorReason`, `wasInterrupted`, `interruptionReason`, `tokenUsage`, `contextWindow`, `aiCreditUsage`, `hasUnread` | `tokenUsage` 含 `inputTokens`/`outputTokens`/`cacheReadTokens`/`cacheWriteTokens`/`totalNanoAiu` 等；`contextWindow` 用于 `Context: N%` 展示 |
| `messagesById` | `entityId`, `transportMessageId`, `role`, `content`, `displayContent`, `transformedContent`, `richDisplayContent`, `source`, `origin`, `status`, `attachments`, `createdAt`, `updatedAt`, `isPending`, `isQueued`, `queuedItemId`, `queuedItemKind`, `queuedAgentMode`, `queuedItemAddressable`, `pastedTextAttachments`, `metadataUi` | `metadataUi` 含 `githubReferences`、`inspectedElements`、`scheduledPrompt`、`systemNotification`、`crossSessionMessage` 等 |
| `turnSegmentsById` | `segmentId`, `toolCallIds`, `reasoning`, `messageParts`, `createdAt`, `updatedAt` | `reasoning` 有 `content`/`status`（`streaming` / `stable`）/`updatedAt`；`messageParts` 有 `content`、`status`、`updatedAt` |
| `toolCallsById` | `toolCallId`, `toolName`, `status`（`running`/`completed`/`failed`/`cancelled`/`denied`）, `arguments`, `result`, `error`, `errorContent`, `derivedDisplayResult`, `detailedResult`, `startedAt`, `updatedAt`, `completedAt`, `progressMessage`, `ahpInvocationMessage`, `autoApproval`, `sandboxed`, `ranOutsideSandbox`, `imageResults`, `outputChunks`, `outputChunkState`, `deferredToolOutput`, `mcpServerName`/`mcpServerIcon`/`mcpServerSource`/`mcpToolName`/`mcpConfigServerName`, `sensitivityLabel`, `remoteFileEdits`, `remoteFileEditsChannelUri`, `resultType`, `content`, `subagentAgentId` | `toolName` 分类依赖 `Fo`/`xo` 规范化；`autoApproval.status === 'approved'` 时卡片尾部渲染自动批准提示 |
| `rowsById` + `rowOrder` | 行 `kind`: `message` / `turn-segment` / `fork-original-history` | 时间线虚拟化按行渲染 |
| `turnsById` | `turnId`, `fusionPhaseWork` | 决定融合阶段行与摘要行 |
| 行级投影 | turn summary / fork original history / queued divider / agent spawn / peer session message | 见 §3 主时间线 |

`CONVERSATION_INGEST`（`conversationIngest-FjyAWpRC.js`）列出了原版需要监听并重建的 store 动作名：
`processSessionEvent`、`rebuildSessionFromEvents`、`prependSessionHistoryChunk`、`finalizeHistoryReconciliation`、`reconcileRemoteSnapshot`、`hydrateSessionMessages`、`recordAgentMergeTick`、`ensureSession`、`ensureSessions`、`removeSession`；
`dropConversationIngest` 用于注销监听。重建前端不需要同名 store 动作，但需要等价的“历史拉取 + 实时事件增量 + 快照对账”路径。

### 2.2 `session_event` 信封与实时判定

- 信封：`{ type: 'session_event', session_id, runtime_generation?, runtime_binding_id?, event }`；`batch` 展开为多条。
- 内层事件：`{ id, type, timestamp, parentId?, ephemeral?, data }`；`ephemeral` 事件不落库。
- 原版把 `assistant.message_start`、`assistant.message_delta`、`assistant.reasoning_delta`、`assistant.tool_call_delta` 记为 ephemeral 流式集合；`assistant.message`、`assistant.reasoning`、`tool.execution_start`、`tool.execution_complete` 视为权威事件。
- 会话历史/实时对账：`session.snapshot_rewind` 可回退事件后缀；历史加载期间用 turn chain 的 `eventTurns`/`ephemeralEventTurns` 把事件归到 turn，`assistant.idle`/`assistant.turn_end`/`session.idle`/`session.task_complete`/`session.shutdown`/非终止类 `session.error` 结束当前 turn。

### 2.3 内层事件类型与映射

下表来自原版字符串与归约代码（[31-agent-engine.md](31-agent-engine.md) 已统计全部出现次数；这里补充归约行为与 UI 消费点）：

| 事件 `type` | 关键 `data` 字段 | 归约到 UI 模型 | 消费组件 |
|---|---|---|---|
| `user.message` | `content`, `transformedContent`, `displayContent`, `source`, `messageId`, `attachments`, `isAutopilotContinuation`, `delivery`(`idle`/`queued`), `isPending`, `queuedItemId`, `origin`, `richDisplayContent` | 用户消息实体；`delivery === 'queued'` 进排队区；`isPending` 显示 `Pending` | `bO`/`vO` 用户气泡、排队区 `u7`/`Ghe`、`Hhe` 操作行 |
| `assistant.turn_start` | — | 新 turn/turn chain；开始流式 | 加载行 `Ir`、`Working` 状态 |
| `assistant.message_start` | `messageId` | ephemeral 流式占位 | 助手行流式态 |
| `assistant.message_delta` | `messageId`, `deltaContent`（也兼容 `deltaText`/`content`） | 追加到流式助手消息 | 助手 `Markdown` + 流式分块 `streamingMarkdownBlocks` |
| `assistant.message` | `messageId`, `content`, `reasoningText?` | 完成助手消息（权威） | 助手行 |
| `assistant.reasoning` / `assistant.reasoning_delta` | `reasoningId`, `content` / `deltaContent`（兼容 `content`/`reasoningText`/`deltaContent`） | 填充 `turnSegments.reasoning`（`streaming`→`stable`） | `Gl` 思考行 |
| `assistant.tool_call_delta` | ephemeral 增量 | 不影响已渲染权威工具卡 | — |
| `tool.execution_start` | `toolCallId`, `toolName`, `arguments`, `turnId`, `fusion`, `approved`, `parentToolCallId?` | 新增工具调用，`status='running'`；记录 `startedAt`、`toolName`、`arguments` | `A2` → `nle[canonicalName]` 或通用 `Az`；`Bu` 工具组 |
| `tool.execution_progress` | `toolCallId`, `message`, `structured` | 更新 `progressMessage` / `ahpInvocationMessage`；`Working`/`Thinking` 占位不参与 lastActivity | 工具行副标题、`tool-call-progress` |
| `tool.execution_partial_result` | `toolCallId`, 增量内容 | 追加流式输出预览 | bash/view 输出面板 |
| `tool.shell_output` | `toolCallId`, shell 增量 | 追加 shell 输出 chunk | bash 输出面板、shell 后台任务 |
| `tool.execution_complete` | `toolCallId`, `toolName`, `success`, `result`（可为 `{content, detailedContent, exitCode}`）, `error`, `errorContent`, `resultType`, `structuredContent`, `imageResults`, `remoteFileEdits` | 结算 `status='completed'`/`'failed'`、`result`/`error`、`completedAt`；失败推入错误态 | 所有 Tool Card；`task` 子代理聚合；`image_generation` 图像 |
| `assistant.turn_end` | — | 清理 turn 挂起输出，结束流式（非结算工具） | 加载行、工具状态 |
| `assistant.idle` / `session.idle` | `aborted?` | 会话空闲；可触发中断/结算；过期 idle 被 turn chain 拒绝 | 加载行状态、工具卡片 `Session idle` |
| `session.abort` | — | 中止当前回合；流式消息变 `interrupted`/`cancelled` | 助手行 `Incomplete response`、工具取消态 |
| `session.error` | `errorType`（`model_call`/`persistence`/`notification`/`engine`）, `message`, `turnEnded`, `code` | `role='system'` 错误行；`errorType==='model_call' && turnEnded!==true` 判定为终止回合错误；模型错误可生成 `quota-error-row` | `system-error-row`、`quota-error-row` |
| `session.warning` | `warningType` | 系统通知/警告 | `d5` 系统通知行、加载/提示 |
| `session.task_complete` | `outcome`, `success`, `headline`, `blockedActions` | 任务完成摘要/加载行结束信号 | `task_complete` 工具卡、加载行 |
| `session.model_change` | `previousModel`, `newModel`, `cause`(`rate_limit_auto_switch`/`refusal_fallback`), `observedUnderAuto`, `isPending`, `isUnconfirmed`, `isQueued`, `selectionReason`, `reasoningEffort`, `contextTier`, `autoTier`, `managedAutoTier` | 更新会话 model config；生成系统通知（文案见 §2.4） | `f5` 模型变更行 |
| `session.agent` | `agentDisplayName`, `agentName` | 生成 `Agent changed to <name>.` / `Agent changed to Default.` | 系统通知行 |
| `session.compaction_start` / `session.compaction_complete` | `status`(`cancelled`/`failed`/completed), `error`, `messagesRemoved`, `tokensRemoved` | 生成压缩通知（文案见 §2.4） | 系统通知行 |
| `session.skills` / `session.skills_loaded` | `count` | `Skills reloaded. Found N skill(s).` | 系统通知行 |
| `session.todos_changed` | — | 刷新 todo/plan 面板 tick | plan/todo 视图 |
| `session.fusion_*` | `fusionId`, `phaseId`, `commitId` | 融合阶段行/加载 | `ahpFusionPhase` 分支、`fusion-pass-row` |
| `session.snapshot_rewind` | `upToEventId` / 事件 ID 集合 | 丢弃被回退的事件 | 历史重建 |
| `permission.requested` | `requestId`, `toolCallId`, `toolName`, `options`, `riskAssessment`, `edits`, `autoApproved` | 写入 `pendingPermissions`；`autoApproved===true` 不进入待处理提示；`toolCallId` 关联到工具卡 | 权限提示（composer 区域，见 §3.9） |
| `permission.completed` | `requestId`, `result.kind` | 解析 `pendingPermissions` | 同上 |
| `tool.confirmation_requested` | `toolCallId`, `toolName`, `toolInput`, `confirmationTitle`, `editable`, `options`, `riskAssessment`, `edits` | 进入待确认权限 | 同上 |
| `tool.result_confirmation_requested` | `toolCallId` | 进入 pending 状态 | 同上 |
| `tool.user_requested` | — | 用户拒绝/请求确认 | 同上 |
| `elicitation.requested` | `requestId`, `toolCallId`, `message`, `requestedSchema`, `url`, `elicitationSource` | 写入 `elicitationRequests`；匹配工具卡显示 `elicitation-prompt` | `TQ`/`FX`、`mcpElicitation` 校验 |
| `subagent.started` / `subagent.completed` / `subagent.failed` / `subagent.deselected` | `agentId`, `toolCallId`/`parentToolCallId` | 子代理活动聚合到 `task` 工具卡/`task-tool-call-subagent-row` | `ule`/`V2` |
| `assistant.usage` | `model`, `usageScope`(`turn`), `inputTokens`, `outputTokens`, `cachedTokens`, `cacheWriteTokens`, `totalNanoAiu`, `finalSource` | 累积 `sessions.tokenUsage`，供 usage 弹出面板与会话状态栏 | `zpe` usage 面板、`ConversationLoadingRow` 状态 |
| `assistant.intent` | 文本 | `currentIntent`；`showThinkingWhenNoIntent` 时作为加载行文案 | 加载行 `Ir` |
| `session.info` / `session.updated` / `session.created` / `session.start` / `session.resume` / `session.shutdown` | 元数据 | 会话元数据/生命周期 | 壳层、加载行 `Resuming session` |
| `session.auto_mode_resolved` | `chosenModel` | 更新 auto 模型解析 | 模型变更展示 |
| `session.mcp*` / `session.canvas` / `session.plugins` / `session.extensions` / `session.tasks` / `session.managed_settings_*` | 领域元数据 | 系统通知/资源 | 系统通知行/资源推荐 |

> 原版还包含 `session.mcp_server_status_changed`、`session.mcp_servers_loaded`、`session.managed_settings_resolved`/`enforced`、`session.fusion_completed`/`session.fusion_resolved`、`assistant.fusion_phase_started`/`activity`/`completed`/`failed` 等事件；见 [31-agent-engine.md](31-agent-engine.md) 的计数表。

### 2.4 系统文案生成（逐字）

- 模型切换主体 `tCe(e, prev, opts)`：
  - `cause === 'rate_limit_auto_switch'` → `Limit reached. Model changed ${from} to `
  - `cause === 'refusal_fallback'` → `Content policy refusal. Model changed ${from} to `
  - `observedUnderAuto` → `${autoModelLabel ?? 'Auto'} switched ${from} to `
  - `isUnconfirmed && !isPending && !isQueued` → `Changing model ${from} to `
  - `isPending || isUnconfirmed` → `${isQueued ? 'Queued: ' : ''}Model will change ${from} to `
  - 默认 → `Model changed ${from} to `
  - `from` 在 `prev` 存在时为 `from ${prev} `，否则空串。
- `sCe` / `cCe` 组合：`selectionReason` 存在时输出 `${reason} · From ${prev}`；`observedUnderAuto` 追加 ` to match task complexity.`；同模型仅改 effort/context/autoTier 时由 `eCe` 输出 `${label} changed from ${d} to ${u}` / `changed to ${u}` / `set to ${u}` / `will change to ${u}` / `will change from ${d} to ${u}` / `will be set to ${u}`，前缀 `Queued: `。
- 其它状态文案（`ConversationLoadingRow`）：
  - `Agent changed to ${name}.` / `Agent changed to Default.`
  - `Skills reloaded. Found ${t} skill${t === 1 ? '' : 's'}.`
  - `Compaction cancelled.` / `Compaction failed. ${error}` / `Compaction failed.` / `Compacted conversation. Removed ${joined}`（`${n} message(s)` 与 `~${k} tokens` 以 `, ` 连接）/ `Compacted conversation`
  - `Agent merge · merged this pull request`；`Agent merge checked`；`Agent merge ${outcomeText}`，其中 outcome 文案：
    - `authorization_blocked` → `authorization blocked by organization SSO; open the pull request for account guidance and recheck access`
    - `quota_exhausted` → `paused because Copilot quota is exhausted; send a message to try again`
    - `permission_blocked` → `paused because an action needs your permission; send a message to try again`
    - `waiting_on_commit_status` → `commit status not passing`
  - `Session failed` / `Session archived` / `Session idle`（系统通知行 `u5`，后接 `sessionName` 于 `text-disabled` span）
  - 加载状态：`Resuming session`、`Resuming project`、`Compacting conversation…`、`Delivery unconfirmed`、`Working`、`Thinking`、`Idle`、`Starting a session`、`Starting session...`/`Starting sessions`（`at` 函数把 `create/creating/created session(s)...` 归一化）、`Preparing session`（workspace 创建）
  - `Thought for ${seconds}s`（`end <= start` 或缺失 → 1s；否则 `max(1, floor((end-start)/1000))`）。
- 用户输入结果 JSON 约定（`ut` 函数）：`{ outcome: 'answered_here' | 'answered_in_session' | 'withdrawn' | 'undelivered' | 'cancelled', session?, question?, answer? }`。

## 3. 组件逐项清单

### 3.1 壳层与主时间线

**`ChatSessionShell`**（`ChatSessionShell-DQaf0MOT.js`，导出 `I as t`、`R as n`）：

- 标题：`data-testid="chat-header-title"`，内含 `span.min-w-0.truncate.text-body-medium.font-medium.text-default` 文案 `My Copilot`。
- 标题归一化 `se(session, isNewChat)`：`title.trim()`；若 `New chat` 且有 `isNewChat` → `New session`；否则标题或 `New session`。
- `ChatSessionSlot.Provider` 的 value：`{ conversation, chat: { rightPanelOwnerId, focusKey, emptyStateContent, mainContentTabsTitle } }`；`emptyStateContent` 仅在非 `activeSessionNeedsHistory` 时传入 `oe` 空态组件。
- 空态 `oe`：`div.flex.flex-col.items-center`；Copilot 图标 `size:48 className="text-muted opacity-15"`，外层 `div.opacity-0.animate-onboarding-word-reveal`；提示容器 `div.absolute.mt-16.max-w-xl.px-4`；提示组件 `x`（`data-testid="session-hint-text"`，`prose text-body-ui text-muted text-center opacity-0 animate-onboarding-word-reveal`）。
- 10 条池畔提示逐字：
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
- My Copilot 空态额外提示：`I'm your chief-of-staff. I can help you stay organized.`。
- 面板策略（`ChatPanel-CQdhw6-p.js`）：普通策略 `contentKind: 'chat'`, `showMyCopilotTabs: false`, `collapseOnLastTabClose: false`, `pinnedTabIds: []`, `fullHeightLabels: { resize: 'Resize session panel', tabs: 'Session panel tabs', heading: 'Session' }`；`showMyCopilotTabs` 覆盖为 `true` 时切换另一策略；`selectAddActions` 按 `sideChatsEnabled`/`hasRuntimeSession`/`hasLocalFiles`/`fullHeightRightPanel` 决定是否提供 `onAddSideChat`、`onAddLibrary`、`sideChatActions` 等。
- `SessionWindowView` 仅渲染 `WorkspaceViewHost({ workspaceId, isSecondaryWindow: true })`。

**主时间线 `ig`（`Conversation-DTjFx5aJ.js`）DOM/属性：**

```text
div[data-conversation-session-id]
  div.peer.relative.min-h-0.flex-1.overflow-y-auto[data-testid="conversation-body"][role="region"][aria-label="Conversation transcript"][tabindex="0"]
    (可选) top scrim
    (加载态) div.flex.min-h-full.flex-1.items-center.justify-center.py-6.pr-6.pl-5 > 加载行
    (有内容) div.w-full.pt-[10px].pb-6|pb-0[data-selection-boundary="conversation-transcript"][data-transcript-session-id]
      div[data-conversation-leading-transcript]
      可选 header row [data-conversation-row-layout]
      可选 setup progress
      div[data-conversation-virtual-history] (虚拟历史)
      div.flex.flex-col.gap-2[data-conversation-recent-activity][data-testid="conversation-recent-activity"][data-streaming-recent]
        行: div.pr-6.pl-5[data-conversation-row-layout][data-row-id][data-conversation-reveal-highlight?]
      (可选) 当前加载行 div.pr-6.pl-5[data-conversation-row-layout]
    (空态) div[data-conversation-empty-state]
    (可选) div[data-testid="conversation-bottom-spacer"][aria-hidden="true"]
  (可选) 滚动到底部按钮 [aria-label="Scroll to bottom"]
  div[data-testid="conversation-focus-frame"].pointer-events-none.absolute.inset-0.z-20
```

- 虚拟化：`data-conversation-virtual-history` 容器带 `height: totalVirtualSize`；行绝对定位 `translateY(...)`，`data-index`、`data-row-id`、`inert`。重建若不做虚拟化，可只保留 `data-conversation-row-layout` 与 `data-row-id`/`data-conversation-recent-activity` 语义。
- 行容器统一 `pr-6 pl-5 [data-conversation-row-layout]`；`[data-conversation-row-layout]` 的列宽由原版 CSS 定义（见 [09-conversation.md](09-conversation.md) §2.1）。
- 空态（有自定义内容时）：`div.flex.min-h-full.flex-1.items-center.justify-center.py-6.pr-6.pl-5[data-conversation-empty-state]`；有 header 内容时顶部行 `div.pr-6.pl-5[data-conversation-row-layout] > div.flex.min-w-0.flex-col.pt-3.pb-2`。
- 空态 `ConversationTimeline` 当前实现见 `frontend/src/features/conversation/ConversationTimeline.tsx`。
- 滚动到底部 `aria-label="Scroll to bottom"`；控件由 `lg` 渲染（`buttonRef`、`onScrollToBottom`、`bottomInset`、`composerTopInset`、`scrollbarOverlayInset`）。
- 顶部渐变 `conversation-top-scrim`（`$a`）。
- 加载/工作行由 `Ir`（`ConversationLoadingRow`）渲染：
  - 容器 `data-testid="conversation-loading-row"`；`showSpinner`、`showTimer`（`timerPosition: 'trailing'`）、`timerClassName: 'text-muted'`、`spinnerSlotClassName: 'size-3.5'`、`inlinePaddingClassName: 'py-0'`。
  - agent 演示时 `agentLoader` 使用 `ConversationLoadingIndicator` 的 canvas 动画 + worker；`loader.worker-ByoHlRt5.js`；动画参数有 `think`/`read`/`write`/`run`/`wait`/`done`/`stall` 的 home/lo/hi/tempo/weights。
  - `Q` 包装：`ariaLabel = 非装饰 ? 'Working' : undefined`，`label` 经 `at` 归一化。
  - 计时器格式（`lO`）：`<60s` → `${n}s`；`<60m` → `${m}m ${s}s` 或 `${m}m`；否则 `${h}h ${m}m`。
- 会话状态/加载标签函数 `Ar`：优先级 `status`（`Resuming session`/`Resuming project`/`Compacting conversation…`/`Delivery unconfirmed`/plugin preparation）> `surface`（`xr(progressLabel)` 过滤 `Working`/`Thinking`/`Idle`/`Starting…`/`Creating…` 与 `N agents/sessions working`）> `doing`（`currentIntent` 或展示 `Working`/`Thinking`）> `tool` > `idle`（`Compacting conversation…`）。`presentation` 由会话是否为 coordinator/agent/session 决定取哪些字段。
- 工具活动文案 `an({kind, toolName, targets, description, label})`：
  - `read`: `Listing ${basename}`（目录）或 `Reading ${basename}`（文件，无则 `Reading a file`）
  - `edit`: 多文件 `Editing ${n} files`；单文件 `${Creating|Editing} ${basename}` 或 `${Creating|Editing} a file`
  - `search`: `Searching code`
  - `command`: 有描述时 `rn(description)`（首词按动词表变 `-ing`，如 `run tests` → `Running tests`），否则 `Running a command`
  - `web`: `web_fetch` → `Reading a web page`；否则 `Searching the web`
  - `agent`: `create_session` → `Starting a session`；否则 `Running a sub-agent`
  - `plan`: `Updating the plan`
  - `thinking`: `Thinking`
  - 默认：`tn(label, 'Using a tool')`（≤28 字符保留，否则兜底）
- 工具组/任务摘要 `qn`：`Ran ${n} command(s)`、`Ran ${n} agent(s)`、`Reading ${n} file(s)` / `Reading ${n} folder(s)`、`Editing/Creating ...`、`Running ${n} search(es)`、`Used ${n} tool(s)`。

**行渲染 `fd` / `cg`（`Conversation-DTjFx5aJ.js`）：**

- `conversation-message-row` 行统一属性：`data-role`（`user`/`assistant`）、`data-status`（`streaming`/`stable`/`complete`/`optimistic`/...）、`data-entities="row"`、`data-testid="conversation-message-row"`。
- `data-conversation-breakout-row`、`data-conversation-breakout-stack`、`data-reasoning-activity-row` 标记窄/宽内容与推理活动行。
- 系统提示行 `Ut` 时 `data-entities` 传入 `oi`（系统提示自己的属性）；`data-grouped-leading-reasoning` 由 `Bu` 计算。
- 文本 markdown 区域属性固定：`data-assistant-message-id`、`data-entities="text"`、`data-markdown-compact`、`data-markdown-breakout`、`data-selectable="true"`、`data-a11y-chat-announcement="conversation"`、`data-a11y-announcement-id="${sessionId}::${rowId}"`。
- 助手不完整响应：`p.text-body-small.text-muted[data-a11y-chat-announcement="conversation"][data-a11y-announcement-id="${sessionId}::incomplete:${rowId}"]` 文案 `Incomplete response`（`jt`/`Rn` 触发）。
- 用户消息操作容器 `Hhe` 见 §3.2；助手操作行由 `cs` 渲染，同样使用悬停淡入结构。
- 模型变更/通知行：`f5` 渲染 `ModelChange`（`p_e` 高亮模型名；`selectionReason` 时 `reason + ' · From ' + prev`；其余 `Model: <base>`, ` · provider`, ` · context`, ` · autoTier`, ` · reasoning` 组合；`contextLabel`、`reasoningEffortLabel`、`autoTierLabel`、`providerLabel`）；`Ja` 决定是否可点击等。
- `turn-summary-panel`：折叠 turn 摘要行，文案由 `Ybe(e)` 生成：
  - `Worked for ${qbe(duration)}`，`qbe`: `less than a second` / `${n}s` / `${n}m` / `${n}m ${r}s` / `${n}h` / `${n}h ${r}m`
  - 追加 `1 tool`/`${n} tools`、`1 message`/`${n} messages`（`Jbe`）
  - fork 历史：`Earlier history from the original session` 或 `${n} tool call(s), ${m} message(s) from original session`
- 复制/选中：`[data-selection-boundary="conversation-transcript"]` 是选择边界；消息带 `data-selectable="true"`。

### 3.2 消息行、用户气泡与操作行

**用户气泡 `vO` / `yO` / `z2` 与容器 `bO`（`useConversationTaskOpener`）：**

- `z2` 简化用户气泡外层：`div.group/message.my-2.flex.w-full.justify-end > div.max-w-full.@[540px]:max-w-[80%] > bO(...)`，bubble 属性 `data-testid="user-message-bubble"`、`data-user-message-bubble`、`data-a11y-chat-announcement="conversation"`、`data-selectable="true"`，尺寸 `small`，class `text-body-medium text-default`。
- 完整用户行 `fd` 的用户分支：
  - 行 class：`group/message flex w-full ${flex-col + items-end}`（特殊用户消息 `special` 时 `justify-start`）`my-2`；排队消息 `my-0`。
  - 子行 `div.flex.min-w-0.items-start.justify-end.gap-2`（有 origin 时追加发送者头像 `ka`）；行带 `data-typed-user-message`、`data-queued-message-row`。
  - 用户气泡 `vO` 默认：`w-fit max-w-full text-body-medium font-normal rounded-large ml-auto bg-muted text-default [--inline-code-background:var(--background-color-neutral-muted)] px-3 py-2.5`；`pending` 变体：`border-overlay border-overlay-dashed bg-default`（非窄屏加 `opacity-75`）；`special` 变体：`border border-muted bg-default`。
  - 富用户内容：`richDisplayContent` 由 `ne` 处理：当 `canRenderRichUserContent` 为真时渲染 `userRichDisplayContent`，否则 `restoredCreateArtifactRichDisplayContent`，最终 `richBase`；`showText = !richBaseHasNodes || richBase.renderSourceMarkdown === true`。`restore` 时由 `S` 生成 `restoredCreateArtifactRichDisplayContent`。
  - 媒体：用户附件/媒体通过 `KZ` 渲染，`data-testid="conversation-media-grid"`，按行 `data-media-grid-row="${count}"` 网格；图片按钮 `onPreview`，视频 `openVideoPreview`。
- 用户消息操作行 `Hhe`：
  - 容器 `data-testid="user-message-actions"`，class `mt-1 flex items-center transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 group-focus-within/message:pointer-events-auto group-focus-within/message:opacity-100 ${special ? '' : 'justify-end'}`。
  - 内层 `span.relative.inline-flex.items-center.gap-1`。
  - 时间/状态 gutter：`absolute top-0 bottom-0 flex items-center whitespace-nowrap ${special ? 'left-full ml-2' : 'right-full mr-2'}`；`isPending` → `Pending`（`text-body-small text-muted`）；否则 `createdAt` → 时间戳（`labelContext: 'Sent'`、`rounded-tiny! text-body-small text-muted`）。
  - 复制按钮 `tb`：`ariaLabel = originLabel ? 'Copy ' + originLabel.toLowerCase() + ' message' : 'Copy user message'`，`description: 'Copy'`，`size: 'xsmall'`；复制内容为 `copyableContent.trim() || pastedTextAttachments.join('\n')`。
  - 排队消息额外按钮：移除 `aria-label="Remove queued message, <content|attachment-only message>"`（`data-remove-queued-message`，description `Remove`）；编辑 `aria-label="Edit message"`（`data-edit-message-button`，description `Edit`）。
  - 已发送 receipt 行：用户消息 `data-testid` 由 `bo` 写 `data-...`（`queued`/`pending`/`accepted`）。
- 用户消息分类 `userMessagePresentation`（`J`/`Y`/`X`/`Z`/`q`/`ne` 导出）：
  - `childReports`：`transformedContent ?? content` 的 `g(...).purpose` 存在；
  - `idleNotices`：`q(e)?.status` 为 `idle` 或 (`archived` 且 `y(e)===null`)；
  - `internalNotifications`：非 `v(...)` 且 `p(...).internalMetadataOnly`；
  - 分类不属于 `toolCalls` 时用户消息按特殊/隐藏规则处理（`R` 检查集合为 `['toolCalls']`）；`X(e)` 返回 `role==='user'` 且分类存在且非 `toolCalls`；`Z(e)` 返回这些消息的 rowId 集合。
  - `K`/`q` 移除 `system-notification` 中重复的 PR 刷新上下文块；`$` 把未在 inspected elements 中出现的附件变成 `{ version:1, nodes:[{kind:'paragraph', children:[{kind:'attachment', attachmentKey, label}]}] }`。
- 接收/转发的会话消息（`useConversationTaskOpener` 约 48600–49060 行）：
  - `data-testid="received-session-message-row"`；内容容器 `flex min-w-0 flex-col items-end gap-2`、`data-a11y-chat-announcement="conversation"`；
  - 气泡 `data-testid="user-message-bubble"`、`data-user-message-bubble`、`data-selectable="true"`；
  - 来源行 `p[data-coordinator-forwarded-receipt][data-agent-transcript-ancillary]`，含 `coordinator-forward-icon`、文案 `Sent from`、来源按钮 `data-testid="coordinator-dispatch-source"`、如带 peer id 有 `data-testid` 由 `aQ` 生成；
  - 接收方行 `data-testid="received-session-message-attribution"` 含头像 + 名称；协调者头像 `data-testid="coordinator-agent-avatar"`；目标分配 `data-testid="coordinator-dispatch-target"`、`coordinator-dispatch-target-option`。

**助手用户/助手操作行（`cs`）：**

- 助手操作行与用户行同样悬停淡入：`mt-1 flex items-center gap-1 transition-opacity duration-150 pointer-events-none opacity-0 group-hover/message:... group-focus-within/message:...`。
- 时间戳 `labelContext` = `Response sent`（用户为 `Sent`）；复制按钮 `aria-label="Copy assistant message"`、`description: 'Copy response'`。
- `Mpe`：回复引用按钮 `aria-label="Reply with quote"`、`description="Reply with quote"`，`announcement: 'Message quoted in composer'`。

**编辑/重试（`useConversationTaskOpener`）：**

- 消息编辑行 `data-editing="true"`；输入占位逐字 `Edit your message…`；`textareaAriaLabel` `Edit message`；取消按钮 `aria-label="Cancel edit"` / `description="Cancel edit"`；默认提交按钮 `Update message`；队列编辑提交 `Update queued message`；最小模式输入旁 `Cancel`。
- 重试/回退对话框：`Retry and rewind?` / `Edit and rewind?`；按钮 `Retry` / `Edit and rewind`。

### 3.3 思考/推理块 `Gl`（`Conversation-DTjFx5aJ.js`）

- 外层（在 `fd` 中）：`div.group-has-[[data-grouped-leading-reasoning]]/reasoning-activity:hidden[data-standalone-reasoning]`（`data-entities="reasoning"`）。
- 主体：`div[data-testid="assistant-reasoning-progress"][data-a11y-chat-announcement="reasoning"][data-a11y-announcement-id="${sessionId}::reasoning:${id}"][data-a11y-chat-announcement-copy?][data-streaming?]`。
- 触发按钮：`jc` 组件 → `data-testid="assistant-reasoning-toggle"`、`data-disclosure-row-button`；class（见 [09-conversation.md](09-conversation.md) §2.3）`flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default`；图标 `Nn` size 12 `text-muted`。
- 标签：进行中 → `Thinking`（`Wl` 包装为闪动/`duration: 2`, `onlyWhenVisible`）；否则 `hi(startedAt, completedAt)`（`Thought for Ns`）。
- 进行中且折叠且存在首行摘要 `h = la(o)`（`la` 提取首行）：追加 `<span class="shrink-0 text-disabled">·</span>` + 摘要 `text-disabled min-w-0`。
- 折叠提示：当 `hasExpandedReasoning` 为真且 `conversation.reasoning.toggle` 快捷键存在，5 秒后显示 `· {shortcut} to expand`（`text-disabled shrink-0`）。
- 展开体：`div.pb-1.5[data-testid="assistant-reasoning-body"][data-selectable="true"]` > `div.ml-[6.5px].border-l.border-muted.pl-4` > markdown（`ma`，`streaming: isActive`）。
- 折叠状态来自设置 `conversation.reasoning.collapsed`（`Bu` 用 `useState` 本地覆盖 `P`，`isCollapsed = id===l?.id ? _ : P[e] ?? M`），并调用 `markReasoningExpanded`（`ql`）使新思考默认展开。
- 可见性持久化：`reasoningVisibilityStore` localStorage key `reasoning-visibility` version 4，`hasExpandedReasoning`。

**流式 markdown 分块（`streamingMarkdownBlocks-CjjtlgRy.js`）**：

- 导出 `S as a`（计算分块）、`c`（完整 HTML 注释范围）、`x as i`（解析 AST）、`f as l`（删除尾部不完整注释节点）、`W as o`（可粘性判断）、`y as r`（带 BOM 处理的解析）、`l as s`（HTML 注释完整度 `complete`/`incomplete`/`other`）、`v as t`（默认状态）。
- 状态形状：`{ complete: [{key, source}], trailing: string, trailingOffset, htmlReached, requiresWholeDocument, frozenRequiresWholeDocument, refExpansionLeakOffset }`。
- `miro` 扩展移除 `emailAutolink`、`strikethrough`；处理 `text`/`string`/`insideSpan` 中的 micromark 扩展。
- 关键行为：未闭合代码围栏/列表/引用/表格 HTML 不提前提交为 complete 块；`<copilot-ref ...>` 自闭合或配对形式按 inline/块级判断；`requiresWholeDocument` 时调用方需整文档渲染，否则渲染 `complete` 块 + `trailing` 块（`data-streaming` 光标由上层处理）。

### 3.4 工具调用组与工具调用列表

**`Bu`（`Conversation-DTjFx5aJ.js`，`data-testid="tool-call-list"` / `data-testid="explore"`）**：

- 输入：`sessionId, toolCallIds, onViewTask, isLastRow, suppressTaskCompleteCopy, gitHubReferenceOwnerId, reasoning, activityItems, deferGrouping, reasoningCollapsed, onReasoningCollapsedChange, forceVisibleToolCalls, collapseRoutineActivity`。
- 每次最多显示 50 条：`ee = showAll ? Infinity : 50`；`Fo(toolCallIds, activityItems, ee, 20)` 生成 `hiddenCount`、`toolCallIds`、`activityItems`。
- 超过 50 条顶部按钮：
  - `button[data-testid="tool-call-list-show-earlier"]`，class `group mb-2 flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted transition-colors hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default`；
  - 图标 `zn` size 12；文案 `Show ${hiddenCount} earlier tool calls`。
  - 点击后 focus 第一项并 `aria-live` 公告 `Showing ${hiddenCount} earlier tool calls`。
- 列表项：`div[data-testid="tool-call-list-item"][data-tool-call-list-item-key][data-a11y-announcement-id?]`，行间距 `marginBottom: 8`（末项 0）。
- 项 `kind`：`single`、`tool-group`、`view-group`、`image-group`、`image-generation-group`、`office-file-group`、`reasoning`、`session-notification`。
- 分组 `tool-group` 容器：`data-testid="tool-call-group"`，`data-grouped-reasoning?`；内部由 `go` 折叠面板渲染；头部由 `su` 生成摘要（同 [09-conversation.md](09-conversation.md) §2.4），并支持 `priorities` / `scheduled-tasks` 专用摘要（`iu`/`ou`）；右侧可选 `DiffStat`（`ri`，`insertions`/`deletions`，`size: 'ui'`）；`Session idle` 文案；通知计数 ` (${n} notification(s))`。
- 头部状态图标 `data-testid="tool-call-group-status-icon"`。
- 单条项通过 `Vu` 分发到具体组件（`single` → `A2` 工具卡；`view-group` → `yu`；`image-group` → `eu`；`image-generation-group` → `xo`；`office-file-group` → `$o`；`reasoning` → `Gl`；`session-notification` → `Qa`）。
- 事件：点击 `[data-disclosure-row-button]` 且 `aria-expanded==="false"` 时展开并记录 `data-tool-call-list-item-key`；焦点回退由 `ve` 处理。

**工具调用卡总入口 `A2`（`useConversationTaskOpener`）**：

- 根：`div[data-tool-call-id]`（`onFocus`/`onBlur` 用于焦点恢复）。
- 先按 `Qi(toolCall).name.canonicalName` 取规范名；`nle` 分发表决定具体卡片，未命中或不在条件内的走 `Az`（通用卡片）。
- 分发表键（原版规范名）与组件：
  - `bash` → `iO`（bash 卡）；`edit` → `g$`；`apply_patch` → `cZ`；`view` → `Qce`；`show_file` → `Nce`；`search` → `bce`；`lexical_code_search` / `semantic_code_search` → `VQ`；`task` → `V2`；`task_complete` → `sY`；`publish_chat_update` → `Qse`；`present_inbox` → `A1`；`read_agent` → `ice`；`ask_user` → `TQ`；`add_repositories` → `tZ`；`exit_plan_mode` → `E$`；`search_tool_catalog` → `F$`；`offer_catalog_tool` → `C1`；`Na.runToolName` → `f$`；`Na.manageToolName` → `p$`；`skill` → `Fce`；`create_pull_request` → `i$`；`create_issue` → `XQ`；`create_session` → `QJ`；`get_changes_overview` → `z$`；`image_generation` → `q$`；`send_session_message`/`relay_user_message` → `h2`；`annotate_diff_line` → `e1`；`add_pr_review_comment` → `j1`；`update_todo` → `Kce`；`update_profile` → `zce`；`update_project_memory` → `Ice`；`relay_session_input` → `oce`；`respond_to_session_plan`/`respond_to_session_plan_v2` → `a2`；`read_bash`/`read_powershell`/`stop_bash`/`stop_powershell`/`write_bash`/`write_powershell`/`list_bash`/`list_powershell` → `_2`；`clear_widget` → `r1`；`discover_widgets` → `n1`。
- 特殊分支：`ahpFusionPhase` → `Mj`；office 文件卡 `g = Hu(n)` → `LB`（`office-file-card`）；Takeoff 提案 `T` → `dse`；Kit 提案 `D` → `Koe`；MCP app 内联态 `u` → `iY`；`m`（inline MCP app 状态）→ `vB`；`task` / `task_complete` / `create_issue` / `publish_chat_update` / `create_pull_request` 单独分派；其余走 `p()`。
- `sensitivityLabel` 包裹 `QR`：存在标签时外层 `data-testid="tool-result-sensitivity-shield-row"`，盾牌 `data-testid="tool-result-sensitivity-shield"`，`aria-label` 单标签 `Sensitivity label: ${name}${encrypted ? ', encrypted' : ''}`，多标签 `Sensitivity labels: ${joined}`，`role="img"`、`tabIndex=0`。
- 行内 MCP app 位置：`p = PT(sessionId, toolCall)` 返回 `inline-live` / `inline-collapsed` / `inline-submitted` / `off`；`off` 时渲染 `Pz`：
  - `data-testid="mcp-apps-off-notice"`，class `flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-body-small text-muted`；文案 `This tool has an app view, but MCP Apps are off.` + 按钮 `Turn on MCP Apps`（`aria-describedby`）。
- 尾部 images：`n.imageResults` 渲染 `JR`（`fallbackAlt: 'Image returned by <toolName>'`）；`remoteFileEdits` 渲染 `mT`。
- 通用卡片 `Az` 本体：`data-testid="generic-tool-call"`，`data-a11y-chat-announcement={o}`（默认 `tool-call`），`data-streaming={isRunning ? true : undefined}`；`jz` 提供详情（`_T` 组件）与 header。
  - 标题 `J = q ?? (isFetch ? A ?? 'Fetch webpage' : z ?? I)`；`web_fetch` 时 `Hj` 从 URL 取 favicon/站点标题（`xz` 仅接受 `http:`/`https:`；`wz` 优先 markdown 标题 `# `、HTML `<title>`，否则从 URL path 派生）；`web_search` 时 `Hj('web_search', args)`；结果 `get_main_session_transcript` 有专用解析 `Ez`；进度副标题 `progressMessage || ahpInvocationMessage`，与标题相同时取 `dw(e)?.details`。
  - 折叠时尾部：`progressMessage` 或 `ahpInvocationMessage`；运行中标题/副标题使用闪动 `Gl`（`duration:2`）。
  - 结果错误：失败时显示 `No error details`（无输出时）；`Oz` 将 Microsoft 登录拒绝错误转成 `Microsoft sign-in required to use Excel|Word|PowerPoint.`。
  - 通用结果面板：`Running...` / `No error details` / `No output`；`details` 项标签 `Progress`、`Program`（`copilot_fusion` 特殊参数拆分）及其它参数；`hideOutput` 当 `showOutput===false`；`rawTitle` 为 `Raw ${displayName} output`；尾部 `JD`（元信息）与 `qD`（自动批准）。
  - `copilot_fusion` 特殊参数通过 `iz` 拆分；`takeoff-project_memory_set`/`project_memory_set` 去掉 `etag`。
  - 图标/标题：`fo`（`Fo`）规范名、`Wo`（已知 provider 资源图标）、`$ie` favicon、`Yie` 显式图标映射（示例：`image_generation`、`rename_session`、`sql`、`list_sessions_and_chats`、`create_session`、`web_search`、`update_todo` 等）。

**bash 卡 `iO` + 输出 `oO`（`useConversationTaskOpener` 约 1650–2260 行）**：

- 根：`data-testid="bash-tool-call"`、`data-a11y-chat-announcement="cli-command"`。
- 标题：`sO` 计算：`command = arguments.command?.trim()`；`description` 首字母大写，否则 `Bash`；`commandLanguage`：`toolName === 'powershell'` → `powershell`，否则 `shellscript`；`displayLabel` = 描述首字母大写或 `Bash`。
- 触发按钮：`MT`（`data-disclosure-row-button`），`ariaLabel` 为工具活动/描述；子元素 `span.flex.h-[1lh].min-w-0.items-baseline.gap-2`。
  - 折叠且命令存在：`span.min-w-0.max-w-[250px].truncate.font-mono.text-code-inline.text-disabled` 显示 `truncateCommand(command)`（首行 ≤60 字符，否则截断加 `…`）。
  - 运行中标题用 `Gl`（`duration:2`、`min-w-0 truncate`）。
  - 额外子元素：`ariaLabel` 命中时 `·` + 文本（`text-disabled`）。
- 展开输出容器 `oO`：`flush` 时 `w-full`；否则 `w-full overflow-hidden rounded-medium border border-muted bg-default`；内容：
  - 命令区 `div.${flush ? 'py-2' : 'px-3 py-2'}[data-selectable="true"]` > `pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default`，`$ ` 前缀（`span.select-none.text-muted`）；无命令 → `(no command provided)`；命令代码由 `Xy` 高亮。
  - 输出区：`div.border-t.border-muted[data-testid="tool-call-output"]`；有输出时：
    - 可选原始输出按钮 `iT`（title `Raw command output`，`payload`，`loadPayload` 延迟加载）；
    - `div[data-selectable="true"].h-auto.max-h-44.overflow-auto.py-2...` > `pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block ${isError ? 'text-danger' : 'text-muted'}`；
    - 部分预览提示：`Partial preview. Open raw command output to load the complete output.`（`text-body-small text-muted`）；
    - 无输出：`div.text-body-ui.leading-body-ui.text-muted`，空文案由 `D` 决定：
      - 运行中或后台任务未完成 → `Running…`
      - 后台任务已启动但未完成 → `Started in background`
      - 后台任务完成且有 exitCode → `Process exited with code ${exitCode}`
      - 否则 `No output`
    - 注意：`aO = 'No output'`；当 `quietWhenEmpty` 为真且无输出且 `emptyOutputMessage === aO` 时整个 `tool-call-output` 不渲染。
  - 自动批准提示（`n.autoApproval?.status === 'approved'`）：`div.border-t.border-muted.px-3.py-2` > `KD`：`Approved automatically because this tool call was considered safe.`（`text-body-small leading-body-small text-muted`）；`qD` 版本外间距 `mb-2 px-1 py-0.5`。
  - 底部元信息 `GD`（`sandboxed`）或 `JD`（`toolCall`、`output`、`storedOutputByteLength`、`timing`）。
- 后台 shell 卡片 `oae`：
  - 标题 `description?.trim() || command?.trim() || 'Shell'`；状态胶囊 `aae`：`Running`（`bg-accent-muted text-accent` 带 spinner）、`Completed`（`bg-success-muted text-success`）、`Failed`（`bg-danger-muted text-danger`，exitCode 非 0 时 `Failed · exit ${r}`）、`Stopped`（`bg-attention-muted text-attention`）。
  - 信息：`Detached`、耗时/已运行时间、`Started <time>`、shellId（`font-mono text-code-inline`）；停止按钮 `Stop`/`Stopping…`（danger，`size: 'small'`），禁用原因 `This shell can't be stopped yet`。
  - 命令区 `Command` 标题 + `Copy command`；`$ ` 前缀 + `(no command provided)`；输出区 `Output`，更新时间 `Updated` / 上次读取 `Last read`；空态：`Waiting for shell output…` / `No output captured yet. It appears here after Copilot reads the shell.` / `No output was captured for this shell.`；按钮 `Copy output`。

**view 卡 `Qce` + 详情 `D2`/`k2`（`useConversationTaskOpener` 约 34320–34740 行）**：

- 根：`data-testid="view-tool-call"`、`data-a11y-chat-announcement="file-read"`。
- 标题：`View ${filename}`（`Fz` 提供 title tooltip）；运行中尾部 `span.shrink-0.text-disabled` 文案 `…`；失败图标 `Ah size 12 text-danger`；成功图标 `ZD`。
- 文件图标 `ZD` 的 `view` 分支：若结果是目录（`sl`）用目录图标，否则 `Bl` 文件图标（`match: 'lucide'`）。
- 图片结果：有 `imageResults` 时使用 `View` 头部 + 图片（`testId="view-tool-call-image"`、`cropTall`），或单图 `T2`；失败且仍有 images 时也追加。
- 目录 view：`filename` = 目录名，`rangeLabel` 为空；内容 `No content`；有 `view_range` 时显示范围 `1-10` 或 `1-N`。
- `k2` 详情：
  - 文件头 `OT`（filename、rangeLabel、onClick 打开文件、isDir）；
  - 头部右侧：运行中 `Loading…`、失败 `Failed`、`No content` 空态、截断提示按钮 `Dc`（title `Raw error output` / `Raw file output`）；
  - 内容：有内容且是文件 → `ci` 代码查看器（`viewerMode: 'file'`、`truncationStyle: 'link'`）；否则 `div.select-text.px-3.py-2 > pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block ${isError ? 'text-danger' : 'text-default'}`；空态 `div.px-3.py-2.text-body-ui.leading-body-ui.text-muted` 文案 `Loading…`/`No error details`/`No content`；
  - `fs` 元信息（`toolCall`、`output`）+ `Oo` 截断提示。
- 空内容判定：`isRunning → 'Loading…'`；`isError → 'No error details'`；否则 `'No content'`。

**view 文件组 `yu`/`xu`/`Cu`（`Conversation-DTjFx5aJ.js` 约 1470–1740 行）**：

- 根 `data-testid="view-tool-call-group"`；`view-tool-group` 折叠值。
- 头部按钮：图标（目录 `In` / 文件 `Vt` + `Ui` 容器 `sizeClassName: 'size-3.5'`）、`View` + 文件名（tooltip 完整路径）；折叠时尾部 `A = n.length === 1 ? 'section' : 'sections'`；class 同触发按钮 + 布局类。
- 展开内容 `div.mt-1.w-full.overflow-hidden.rounded-medium.border.border-muted.bg-default`；每项 `Cu`：头部 `flex items-center justify-between gap-3 border-b border-muted px-3 py-1.5`，文件名 `Ac`（filename、rangeLabel、onClick、isDir），右侧 `Loading…` / `Failed` / 原始输出按钮；内容：代码查看器或 `div.select-text.px-3.py-2 > pre...`；空态 `No content` / `No error details` / `Loading…`。

**edit 卡 `g$` + 详情 `_$`（约 28860–29020 行）**：

- 根：`data-testid="edit-tool-call"`、`data-a11y-chat-announcement={isCreate ? 'file-create' : 'file-edit'}`。
- `m$`：工具名小写为 `create`/`write`/`write_file` → 创建；标题 `Create ${basename}` 或 `Edit ${basename}`。
- 参数解析 `h$`：路径取 `file_path`/`path`（`unknown file`）；旧内容 `old_string`/`old_str`；新内容创建时 `content`/`file_text`，否则 `new_string`/`new_str`；`hasContent = old/new 任一非空`。
- 头部：`span.min-w-0.truncate` → `Create|Edit` + 文件名（tooltip 完整显示路径）；有内容且非失败/运行中显示 `DiffStat`（`insertions`/`deletions`，`size:'ui'`）；运行中尾部 `…`；失败图标红色。
- 详情 `_$`：失败时 `nZ(error)`（`div.rounded-medium.px-3.py-2 > div.whitespace-pre-wrap.break-all.text-body-ui.leading-body-ui.text-danger[data-selectable="true"]`）；有内容时 `xT` diff 查看器（`workspaceId`、`workspacePath`、`sessionId`、`filePath`、`displayPath`、`originalContent`、`newContent`、`isPlanFile`、footer `JD`）；`qD` 自动批准。

**apply_patch 卡 `cZ`（约 26380–26700 行）**：

- 根：`data-testid="apply-patch-tool-call"`、`data-a11y-chat-announcement="file-edit"`。
- 标题：变更数 >0 → `${n} file(s) edited`；否则 `Apply patch`。
- 分组/单文件：`lZ` 每个文件变更 `MT` 头部 + `xT` diff（`change.oldContent/newContent/sections`）；头部显示 `DiffStat`；折叠面板 `sT`；`fZ` 多文件视图。
- 参数解析：`Mt(arguments)` 判断是否 patch；`Bi`/`ni` 提取变更与 insertions/deletions。
- 空/失败：`oZ` 提供 `label`、`path`、`displayPath`、`title`、`emptyMessage`；失败时 `nZ(error)`。

**search 卡 `bce` + 详情 `xce`（约 33180–33410 行）**：

- 根：`data-testid="search-tool-call"`、`data-a11y-chat-announcement={failed ? 'tool-call' : 'code-search'}`。
- 标题：`Searched` + `pattern`（`arguments.pattern` 或 `arguments.query`）；缺失 → `pattern missing`；展示 `Fz`（`min-w-0 max-w-[250px] truncate`，title 为真实 pattern）。
- 详情 `xce`：
  - 参数：`pattern`（`Ur` 归一化）、`query`、`path`（显示为 `Path`，`.` 时省略）、`glob`（`Glob`）。
  - 标签：pattern → `Pattern`，query → `Query`；若工具规范名是 `glob`，则 `T=true` 且不显示 pattern 代码块，直接显示 `pattern missing` 或 glob 文本。
  - 值：`pattern` 存在时用 `Xy` 代码高亮（`language: 'regexp'`、`data-selectable="true"`、`className: 'block !whitespace-pre-wrap break-all text-default'`）。
  - 空态：`Searching...` / `No error details` / `No matches`（glob）/ `No results`。
  - 结果归一化 `wu`：去掉 `No matches found.`/`No files found` 等占位后决定是否有内容；成功且有结果时用 `c2` 结果组件（`max-h-72 overflow-auto px-3 py-2 font-mono text-code-block leading-code-block`，按文件分组，`+N more line(s)` 截断提示）。
  - 原始标题：`Raw glob output` / `Raw search output`；`JD` 元信息；`qD` 自动批准。

**task 卡 `ule`/`V2`（约 35380–35640 行）**：

- 根 `data-testid="task-tool-call"`；`task` 工具在 `nle` 中为 `V2`。
- 三种形态：
  - 可交互态（`onViewTask` 存在）：`button.group.flex.w-full.cursor-pointer.items-center.gap-2.rounded-medium.text-left...`，内含代理类型图标 `x`、失败图标 `Ah`、摘要 `R2`、可选 `Idle`、`·` + 耗时/进度 `U`。
  - 已完成且无活动：`div.flex.items-center.gap-2.text-body-ui.leading-body-ui.text-muted`，图标 + 摘要 + `Idle` + `·` + `${T} activity|activities`。
  - 运行中/有活动：`CO` 折叠面板，头部 `task-tool-call`，`pinBottom: m`，`debugLabel: 'TaskToolCallRow'`，`maxHeightClassName: 'max-h-[800px]'`；内容 `B2` 渲染子代理活动：`tool_run` → 工具卡组，`subagent_follow_up` → 用户气泡 `z2`，`subagent_message` → `div[data-testid="task-tool-call-subagent-row"][data-selectable="true"][data-markdown-compact]` + markdown，其他 toolCallId → `dle`。
- 摘要 `R2`：无 intent → `taskType`；`intentSource === 'prompt'` → `${taskType}: ` + `span.inline-block.max-w-[250px].truncate.align-bottom`（title 为 intent）；否则 `${taskType}: ${intent}`。
- `Idle` 样式 `shrink-0 text-caption text-attention`。

**task_complete 卡 `sY`（约 23000–23100 行）**：

- 根 `data-testid="task-complete-tool-call"`，class `group/task-complete min-w-0 ...`。
- 文案 `bi(toolCall)`；运行中 → `Marking task complete`；否则有内容 → 内容；否则 `Task complete`。
- 有内容且非运行/失败 → `div[data-markdown-compact][data-selectable="true"]` + markdown；否则 `div.min-w-0.text-body-ui.leading-body-ui.whitespace-pre-wrap.break-words`（失败 `text-danger`、运行 `text-muted`、其它 `text-default`）。
- 复制按钮仅在完成且有内容时出现：`g = failed ? 'Copy task completion error' : 'Copy task completion summary'`，`description: 'Copy'`，悬停淡入。

**read_agent 卡 `ice`（约 32540–32700 行）**：

- 根 `data-testid="read-agent-tool-call"`，静态交互 `kind: 'static'`。
- 标签：运行中 `Reading agent`，否则 `Read agent`；图标按 agentType（失败 `text-danger`，否则 `text-muted`）；上下文 `Fz` 显示代理名 `text-disabled`。
- 旁边 `relay_session_input` / `respond_to_session_plan` 卡见 §3.6/§3.7。

**GitHub code search 卡 `github-code-search-tool-call`（约 27900–28080 行）**：

- 根 `data-testid="github-code-search-tool-call"`、`data-a11y-chat-announcement`。
- 标题：`Search code on GitHub`（`span.shrink-0`）+ 查询（`Fz`，`min-w-0 max-w-[320px] truncate`）+ 可选 `(repository)`（`text-disabled`）；可选 `· <status>`。
- 详情 `HQ`：字段 `Query`、`Repository`（monospace）；空态：`Searching...` / `No error details` / `No results`；原始标题 `Raw GitHub code search output`；`JD`、`qD`。

**image_generation 卡 `q$`（约 29580–29660 行）**：

- 根 `data-testid="image-generation-tool-call"`；头部 `generic` 风格，胶囊标签 `Running`/`Completed`/`Failed`/`Stopped`；`Empty` `Running...` / `No error details` / `No output`；渲染像素网格/论文揭示效果：`image-generation-group`、`image-generation-group-item`、`image-generation-aurora`、`image-generation-dots`、`image-generation-paper-shader`、`image-generation-paper-reveal`、`image-generation-pixel-grid`、`image-generation-placeholders`、`image-generation-placeholder`。
- 图像结果图像墙 `JR`（`images`、`fallbackAlt`、`testId`、`fluid`、`cropTall`）。

**office-file 卡 `LB`（约 14729–14830 行）**：

- 根 `data-testid="office-file-card"`、`data-a11y-chat-announcement="tool-call"`；按钮 `button.flex.w-full.min-w-0.items-center.gap-3.px-3.py-2.text-left` + `rounded-large border border-muted bg-default` + hover 类；`aria-label="${title}, open in canvas"`，`aria-describedby` 指向类型文本。
- 图标 `img.size-6`；标题 `span.truncate.font-medium.text-default`；副标题 `Excel workbook` / `Word document` / `PowerPoint presentation`（`IB`）。
- 右键菜单：`Open in browser`（`aria-label="Open in browser. Opens in a new browser tab."`）、`Copy link`。
- 分组 `office-file-card-group`（`$o`）。

**system notification 行 `d5` / `u5`（约 51200–51260 行）**：

- 根 `data-testid="system-notification-tool-call"`，`data-a11y-chat-announcement={o ? 'cli-exit' : n ? 'tool-call' : undefined}`（`o = body != null && FC(body)`）。
- 行 class `flex gap-2 text-body-ui leading-body-ui text-muted`；有 `info` 时 `items-center`；图标容器 `relative flex shrink-0 items-center justify-center ${info ? 'size-3.5' : 'mt-0.5 size-4'}`；正文 `div.min-w-0[data-selectable="true"]`。
- `info` 时正文 `u5`：`${statusLabel} ${sessionName}`，`statusLabel`: `error → 'Session failed'`、`archived → 'Session archived'`、否则 `'Session idle'`；`sessionName` 用 `span.text-disabled`。
- 无 info 时正文为 `body`（`text-default`）。

**system error 行 `system-error-row`（约 50700–50900 行）**：

- 根 `div[data-testid="system-error-row"][data-policy-helper-severity?]`；包含图标+文本、可选的 `W8` 详情折叠；`retry-managed-plugins` 按钮 `Retry managed plugins`（`Lge`）；`review-context-usage` 链接 `Review context usage`；`compact-conversation` 链接 `Compact conversation`；`recheck-policy-helper` 按钮；`Request ID: ${w}`（`text-caption text-disabled`）；部分错误可点击 `View details`（`49839`）。
- `quota-error-row`（约 49685 行）：`data-testid="quota-error-row"`；注意力图标 + 摘要 `n` + 重置提示 `Resets in ${...}`（无展开时显示）+ `MT` 折叠详情。

**system prompt 行 `Dbe`（约 57690–57780 行）**：

- 根 `data-testid="system-prompt-row"`，`role={s ? 'button' : undefined}`，`tabIndex={s ? 0 : undefined}`，`aria-expanded={s ? r : undefined}`；class `group flex items-center gap-2 rounded-medium text-muted hover:text-default`；
- 文案 `System prompt`；复制按钮 `aria-label="Copy system prompt"`（`Rl`，悬停显示）；展开 `pre.mt-1.ml-5.max-h-96.overflow-auto.whitespace-pre-wrap.break-words.rounded-medium.border-overlay.bg-muted.p-3.font-mono.text-body-small.leading-body-small.text-default[data-selectable="true"]`。

### 3.5 MCP 工具与 elicitation

**MCP App 卡 `mcp-app-tool-call`（约 14000–14490 行）**：

- 根：`div[role="group"][aria-label=<appName>][tabIndex=-1][data-testid="mcp-app-tool-call"]`，class `flex flex-col gap-2 rounded-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default`；附加属性含 `data-mcp-app-tool-call-id`（见 `A2` 焦点恢复）。
- 状态子块 testid 与逐字文案：
  - `mcp-app-superseded`：`A newer call with the same input is shown below.` + 按钮 `Show app`（`aria-label="Show app, ${appName}"`）。
  - `mcp-app-submitted`：`This form was submitted, so it isn't shown again.`
  - `mcp-app-in-side-panel`：`This MCP app view is open in the side panel.` + 按钮 `Show here`（`aria-label="Show here, ${appName}"`）。
  - `mcp-app-side-panel-card`：`${appName} opens in the side panel.` + 按钮 `Open in side panel`（`aria-label="Open in side panel, ${appName}"`，`data-testid="mcp-app-card-open"`）。
  - `mcp-app-start-failure`、`mcp-app-actions`、`mcp-app-frame-instance`、`inline-mcp-app-view`、`inline-mcp-app-snapshot`、`mcp-connector-replacement`、`mcp-app-pop-out`（由内部组件渲染）。
  - `mcp-apps-off-notice`：`This tool has an app view, but MCP Apps are off.` + `Turn on MCP Apps`（`Pz`）。

**elicitation 请求卡片 `TQ` / URL 卡片 `FX`（约 25000–26300 行）**：

- 非 URL elicitation 主体（`tZ`/`TQ`）：
  - 外框 `ZT`（`testId: 'elicitation-prompt'`、`className: 'mb-3 max-h-[70vh]'`）。
  - 标题 `OX`（`title`、`titleId`）：非 `__copilot_agent__` 来源显示 `${source} needs information`；`__copilot_agent__` → `Copilot needs information`；无来源 → `Input requested`。URL 标题：`${source} wants you to visit` / `Open this link?`。
  - 消息：`ES`（`testId: 'elicitation-message'`、`className: 'min-w-0 max-h-[30vh] shrink-0 px-4 pb-1 ...'`），可选 `tabIndex=0 role=region aria-label="Request message"`（可滚动时）。
  - Context URL：`Context URL` + ` · ${hostname}`；仅 `http(s)` 支持，否则 `Only http(s) context URLs are supported.`。
  - 字段区：`div[data-testid="elicitation-fields"]` + `form.flex.min-h-0.flex-1.flex-col[noValidate][aria-labelledby][aria-describedby]`，`onKeyDown` 处理 Escape = Cancel（`wg` 修饰键时忽略）、数字键选择 `[data-decision-item]`、`Enter` 提交。
  - 按钮区：`Cancel`（`aria-label="Cancel, Escape"`，`data-testid="cancel-elicitation"`）、`Decline`（`data-testid="decline-elicitation"`）、`Accept`（`type="submit"`、primary，`aria-label="Accept, Enter"`，`data-testid="accept-elicitation"`）；发送后显示 `Response sent`（斜体 `text-body-small text-muted`）。
- URL 确认（`FX`）：
  - 外框 `ZT`（`mb-3 max-h-[70vh]`，`testId: 'elicitation-prompt'`）；`elicitation-message`（`max-h-[40vh] px-4 py-2`）；标题 `Open this link?` / `${source} wants you to visit`；`Full URL` 标签 + `p.break-all.font-mono.text-body-small.text-default[data-selectable="true"]`；非法 URL → `Only http(s) URLs can be opened.`；按钮 `Cancel`（`cancel-elicitation`）、`Decline`（`decline-elicitation`）、`Open and continue`（`open-elicitation-url`，disabled 时 tooltip 同非法 URL 文案）；发送后 `Response sent`。
- `mcpElicitation-DL28TcbS.js` 纯函数契约（供字段 UI 使用）：
  - `p`（`N`）解析 schema：`type` + `properties` + `required` + `x-copilot-field-order` + `x-copilot-allow-freeform` + `x-copilot-allow-unset` + `x-openai-suggestions`（仅 string / array items）+ `enum`/`enumNames` + `oneOf`（`const`/`title`/`description`）+ `items.anyOf`；字段 `{ name, label: title ?? name, description, kind, required, defaultValue, options, minLength, maxLength, pattern, format, minimum, maximum, minItems, maxItems, itemConstraints, allowFreeform, allowUnset }`；`kind` 默认 `string`，number/integer/boolean/string，enum/multi_enum（suggested 时 `allowFreeform: true`）。
  - `m`（`ce`）校验错误消息：`Required.`、`Select one of the options.`、`Select at least ${n}.`、`Select at most ${n}.`，字符串/数字的 min/max/pattern/format 规则在 `J`/`X` 中。
  - `r`（`le`）提交值归一化：boolean → Boolean；number/integer → Number；enum → 映射原值；multi_enum → 数组；默认 String。
  - 哨兵值：`__copilot_elicitation_other__:${text}`（`u`/`p`/`d`/`f` 判断与提取自由文本）；`__copilot_agent__` 特殊来源名映射为 `Copilot`。
  - 时间 helper：`te`/`D`/`C`/`T`/`w`/`E` 等把 date/datetime/time 规范化为带/不带偏移的提交值（用于 `format: date-time` 字段）。

### 3.6 用户输入/问答面板与 plan

**用户输入面板（`user-input-prompt` / `user-input-answers`，约 37180–38930 行）**：

- 外框 `ZT`（`ref`、`label: 'Question' | 'Questions'`、`className: 'mb-3 [--agent-questions-max-h:min(100cqh_-_48px,max(60cqh,320px))] max-h-(--agent-questions-max-h)'`、`testId: 'user-input-prompt'`）。
- 答案滚动区 `ES`：`testId: 'user-input-answers'`，`className: 'min-h-0 flex-1 scroll-py-[32px] pt-3'`。
- 问题行 `r4`：`div[data-testid="user-input-question"].min-w-0.pb-1.pl-4`（有 trailing 时 `pr-2`，否则 `pr-4`）；文本 `div[data-step-text][data-selectable="true"].min-w-0.flex-1.text-body-medium.leading-body-ui.text-default`；可选 hint `p[data-testid="user-input-hint"][data-step-text][data-selectable="true"].m-0.mt-0.5.whitespace-pre-wrap.break-words.text-body-medium.leading-body-ui.text-muted`。
- 选项 `i4`：`div[data-selected?][data-testid=<optionTestId>]`，class `jy`（`data-decision-item` 由 `Dy` 提供 props）。
- 底部按钮：
  - `Skip`（`data-user-input-skip`、`data-testid="cancel-user-input"`，`variant: 'default'`）。
  - 主按钮 `Next`/`Send`（`data-testid="continue-user-input"`，`type="submit"`，`variant: 'primary'`；快捷键 `Mod+Enter`；发送后 `Response sent`；有 queued 时左侧显示 `data-testid="user-input-queued"` 文案 `${p} more waiting`）。
  - 侧按钮 `data-testid="start-user-input-side-chat"`：`aria-label="Ask in Side chat"`、description `Ask in Side chat`；`aria-label="Answer later"`、description `Answer later`（快捷键 hint `Escape`）。
  - 单题/多题分页：`Previous question`（description `Previous`）、`Next question`（description `Next`）、页码 `${T + 1} of ${c.length}` 或 `Review`。
- relay 消息/回答：`relay-session-input-tool-call`（约 32700 行）：
  - `Waiting for input in ${session}:` + 预览 `Answer in the child session`；
  - `Asking user for ${session}:`；
  - `Failed relaying question:` + `Question unavailable` / 错误；
  - `Asked user for ${session}:`；回答状态：`Answer:`（`answered_here`）、`Answered:`（`answered_in_session`）、`Not delivered:` + `No answer`（`undelivered`）、`No answer:` + `Cancelled` / `The question was withdrawn`；
  - 链接 `Open original session: ${name}`；
  - `Question unavailable` 用于失败。
- 排队问题折叠态 `Bue`：`data-testid="user-input-on-hold"`、`data-user-input-resume`，`aria-label="${d} ${f}, on hold"`；toast `A new question is on hold`；tooltip `Answer` / 问题文本。

**plan / exit_plan_mode（约 29020–29220 行）**：

- `exit_plan_mode` 卡 `E$`：
  - 状态：运行中且有待审 → `Waiting on you to review the plan`；无状态但失败 → `Review plan — failed`；否则映射 `S$`：
    - `interactive` → `Implementing plan interactively`
    - `autopilot` → `Implementing plan with autopilot`
    - `autopilot_fleet` → `Implementing plan with fleet`
    - `exit_only` → `Exited plan mode`
  - 失败且 `resultType === 'rejected'` → `Plan not approved`；`changes requested` → `Requested plan changes`（detail 从 `User feedback:` 后取）。
  - 创建成功：`Plan created` + 可选 `, ${title}`；`aria-label="Plan created${y ? ', ' + y : ''}. Open plan."`；按钮 `View plan`；`Open plan`。
  - `update_plan`/`update_todo` 走 `Kce`；plan 相关测试页面文本 `Plan summary`、`Plan summary is unavailable.`、`Requested continuation`、`Continuation`、`Feedback`（`respond_to_session_plan`）。
- `respond-to-session-plan-tool-call`（约 32820–33060 行）：
  - 标题 `Plan response`，原始标题 `Raw session plan details`；
  - 状态文本：`Failed` / `Approving` / `Approved` / `Rejecting` / `Rejected` / `Responding` / `Completed`；
  - 详情 `<dl>`：`Requested continuation`/`Continuation`、`Feedback`、`Plan summary`；无 summary 时 `Plan summary is unavailable.`；`Raw ...` 按钮。

### 3.7 审批/权限与自动批准

- `autoApproval.status === 'approved'`：`qD` 或 `KD` 显示 `Approved automatically because this tool call was considered safe.`（见 §3.4）。
- `permission.requested` / `tool.confirmation_requested` 写入 `pendingPermissions`（`dI` store），`permission.completed` 通过 `resolvePermission` 结算；`tool.execution_complete` 清理对应 pending 并 resolve `remoteResult`。权限提示的 UI 不在对话 chunk 里，而属于 composer 区域/`StartupPermissionPrompt`；本清单只记录数据契约与已见文案（如自动批准文案、`Request ID:`、`View details`）。
- `user-input` 的 `Skip`/`Answer later` 与 approval 的 `Deny`/`Approve` 属于不同机制：前者是 `ask_user`/`user_input_requests`，后者是 `pendingPermissions`；不要混用。
- 工具卡上的 `qD` 仅表示历史自动批准，不是交互式审批按钮。

### 3.8 排队消息、分隔行与编辑

- 队列分隔行 `u7`：
  - `div.flex.justify-end.py-2[data-testid="queued-messages-divider"]`；
  - 按钮（`Vg` invisible small）：`aria-expanded={n}`；`trailingVisual` 为 chevron `data-testid="queued-messages-chevron"`（展开旋转 `rotate-90`），文案 `${a} ${a === 1 ? 'queued message' : 'queued messages'}`；禁用提示 `Finish editing the queued message before collapsing the queue`（编辑中禁用）。
- 队列项操作 `Ghe`：
  - 容器 `data-testid="queued-message-actions"`（`data-queued-message-actions`），悬停/聚焦/maneu 菜单打开时显示（`group-hover/message` 等）；
  - `More options for queued item, ${k}`（`More options`，`data-queued-message-context`/`data-queued-row-id`/`data-queued-item-id`/`data-queued-item-kind`/`data-queued-item-editable`/`data-queued-item-addressable`/`data-queued-copyable-content`/`data-queued-copy-parts`）；
  - `Discard queued item, ${k}`（`Discard`，`data-queued-row-action="discard"`）；`Send queued message now, ${k}`（`Send now`，`data-queued-row-action="send"`，带 mode 图标 `db`）；禁用原因 `Queue action in progress`。
  - 空/失败提示：`Queued item discarded.`、`Queued message sent now.`、`Queued message is no longer in the queue.`、`Couldn’t discard queued message`（文案中 `’` 为 U+2019）/`It was no longer in the queue and may already have been sent.`。
- 队列编辑 `queued-message-editor`：
  - `div.motion-safe:animate-[fade-in_180ms_ease-out_forwards][data-testid="queued-message-editor"]`；
  - 附件提示 `Attachments stay unchanged`（`text-caption text-muted`，每个附件带图标与名称，`max-w-48 truncate`）；
  - 复用 `b8` 会话编辑器：占位 `Edit your message…`，默认按钮 `Update queued message`，禁用当队列暂停；保存 toast `Queued message updated.`。

### 3.9 附件、资源与 composer 区域联动

- 对话内附件/资源：
  - 用户消息内媒体网格 `conversation-media-grid`（按行 `data-media-grid-row`，1/2/3/4 张不同 `grid` 类）；
  - 富文本附件 chip：`userMessagePresentation` 的 `$` 生成 `paragraph > attachment` 节点（`kind:'attachment'`, `attachmentKey`, `label`），由富文本渲染器渲染；
  - 用户消息 `attachments` 还参与媒体预览/复制（`copyParts`）和“attachment-only message”判断（`Hhe` 的 remove aria-label）。
- composer 区域（对话底部，`data-testid="conversation-composer-area"`）：
  - `composer-pills` 容器；pill 类型：`artifact-files-pill`（单文件按钮 `Open ${name}`；多文件 `Show artifact files` / `Hide artifact files`，展开后列表 `ul[data-artifact-index]`，每项 `artifact-file-icon`、复制按钮 title/payload）、`composer-source-item-pill`（`Open in side panel` tooltip）、`composer-pr-pill`（`composer-pr-pill-open-link` / `composer-pr-pill-copy-link`）、`composer-issue-pill`（`composer-issue-pill-open-link` / `composer-issue-pill-copy-link`）、`composer-scheduled-pill`、`composer-workflow-pill`、`widget-pill-${id}`、`composer-overflow-pill`、`goal-pill`、`history-notice-pill`、`background-activity-pill`、`dynamic-workflows-pill`、`side-chats-pill`。
  - `conversation-top-scrim`、`conversation-bottom-spacer`（高度 `bottomInset + 64`）、`data-conversation-row-layout` 行布局。
- 资源动作（issue/PR，`resourceCommandActions-VHSAx17P.js`）：
  - 菜单顺序默认 `['session', 'quickChat', 'openInMyWork', 'openOnGitHub', 'copyLink']`；标签 `New session`、`Chat`、`Open in Issues`/`Open in Pull requests`、`Open on GitHub`、`Copy link`。
  - `session` 项：已有 workspace 时显示 `#${number} ${workspace.name} (${workspace.repositoryName || repo})`，否则 `New session`；`quickChat` 向 composer 追加 `github_reference` 附件（`number`/`title`/`referenceType`/`state`/`stateReason`/`issueStatus`/`url`）。
  - 启动聊天文案：`Tell me about ${kind === 'pr' ? 'pull request' : 'issue'} ${url}.`；toast：`Session started` / `Started a chat about ${repo}#${number}.`；错误 `Couldn't start chat` / `The issue or pull request link is invalid. Refresh and try again.` / `Couldn't connect. Please try again.`。

### 3.10 状态栏/usage/压缩/技能/代理切换

- 会话 usage 弹出面板（`zpe` / `Lpe` / `Npe`，约 44450–44750 行）：
  - 触发条件：`model || effort || aiCredits || imageGenerationUsage || contextCache || totalTime || nativeRuns?.length || p_(participants) || passCredits?.length`；
  - 标题 `Model` 或 `Fusion`；
  - `AI credits` 行（tabular-nums，图片时 `${a} (images)`）、`Context` 行（`Context: ${Ipe(k)}`，`Ipe` 把 `%` 换成 ` percent`，`<x%` → `less than x percent`）；
  - 摘要拼接：`[participants..., Effort: ..., Total time: ..., AI credits: ..., Images: ... AI credits, Context: ...]`；
  - native runs 字段（`Npe`）：`Coverage`（`Complete`/`Incomplete`/`Unverified`）、`Attempts`（`${recorded} reported; expected count unavailable` / `${recorded} of ${expected} reported`）、`Last model`、`Last selection`（`auto` → 自动模型标签 / `Selected model` / 原始值）、`Last effort`、`AI credits`、`Inclusive input`、`Uncached input`、`Cache reads`、`Cache writes`、`Known AI credits`、`Known ...`、`Last finish`、`Content filter`（`Reported`/`Not triggered`/`Not reported`/`Unavailable`）；
  - 注脚 `Reported native runs only; these values are not a whole-response total`；`Observed context uses normalized counters`；
  - 参与者行 `FS`：`label` 为 activity，内容 `${modelName} ${name} · ${credits} AIC`（`modelId` 存在时带模型图标）。
- 会话状态栏（ChatDetailPage 重建对应物）：原版状态由 `ConversationLoadingRow` 的 `Ar`/`Mr`/`Ir` 提供；原版 composer 状态区由 `useConversationPaneController` 返回的 `session`、`handleSendMessage`、`handleAbort`、`handleRetryResume`、`resumeRetryPending`、`handleComposerPillAction` 驱动。
- 压缩/技能/代理切换/agent merge：见 §2.4。

## 4. 与当前 frontend/src/features/conversation/* 的差距表

当前文件见 [frontend/src/features/conversation/](../../frontend/src/features/conversation/README.md)（`types.ts`、`conversationApi.ts`、`ConversationTimeline.tsx`、`MessageBubble.tsx`、`ToolCallRow.tsx`、`ThoughtRow.tsx`、`ModelChangeRow.tsx`、`MarkdownLite.tsx`、`format.ts`、`icons.tsx`、`index.ts`）。

| # | 主题 | 原版 | 当前重建 | 差距/优先级 |
|---|---|---|---|---|
| 1 | 时间线容器 | `conversation-body` 带 `role="region"`、`aria-label="Conversation transcript"`、`tabindex=0`、`data-conversation-session-id`、`conversation-focus-frame`、`conversation-top-scrim`、`bottom-spacer` | `ChatDetailPage` 负责滚动容器与底部 spacer；`ConversationTimeline` 仅渲染内部 `w-full pt-[10px] pb-6` | P1：补齐 `data-conversation-session-id`、`role=region`/`aria-label`、focus frame、top scrim 属性（由页面或 timeline 承接需先约定） |
| 2 | 虚拟化/行布局 | 虚拟历史 `data-conversation-virtual-history` + 行 `data-row-id`、绝对定位；`data-conversation-row-layout` | 普通列表；无 `data-row-id`；有 `data-conversation-row-layout` | P2：长会话性能；至少补 `data-row-id` 语义 |
| 3 | 工具调用组 | `tool-call-group` 折叠面板、摘要 `su`、`tool-call-group-status-icon`、`DiffStat`、通知计数、`Session idle`、`priorities`/`scheduled-tasks` 摘要 | 无分组；单条 `ToolCallRow` 直接渲染 | P0：还原 `ToolCallGroup` 与摘要逻辑；否则大量工具调用界面与原版差异明显 |
| 4 | 工具调用分发 | `nle` 表按规范工具名分发 20+ 专用卡；`ZD` 图标分发；`Az` 通用卡 | `ToolCallRow` 用若干 Set 归类为 5 种 variant（bash/edit/search/view/generic） | P0：改为 `toolRegistry`/规范名分派；补 `apply_patch`、`task`、`task_complete`、`read_agent`、`github-code-search`、`mcp-app`、`office-file` 等专用卡或明确标注不复刻 |
| 5 | bash 卡 | `bash-tool-call` / `tool-call-output` / `Raw command output` / `Running…` / `Started in background` / `Process exited with code N` / `No output` / 自动批准提示 / 元信息 `Started`/`Duration`/`Output`/`Stored output`/`Sandbox` | 简化卡片：`$ ` 命令、参数 JSON、`Output`、`Running...`/`No output`；无 `tool-call-output` 外的元信息/原始按钮/部分预览/后台 shell 卡 | P1：补 bash 输出结构、元信息 `JD`、后台 shell 卡与文案；`Running…` 用 U+2026 |
| 6 | view 卡 | `view-tool-call` 头部 `View <file>` + 运行 `…`；图片结果 `view-tool-call-image`；目录/代码查看器/`Loading…`/`No error details`/`No content`；`view-tool-call-group` | 简化 edit/view 共用一个详情面板，`view` 标签 `View basename`；`Loading…` 在空态逻辑有但无代码查看器/图片/目录 | P1：补 view 专属详情与 `view_range`、图片结果 |
| 7 | edit / apply_patch | `edit-tool-call`：Create/Edit + 文件名 + DiffStat + diff 查看器 + `nZ` 错误；`apply-patch-tool-call` | `edit` 归类到同一卡片，无 diff 查看器、无 `apply-patch-tool-call` | P1：拆 `EditToolCard`/`ApplyPatchToolCard`，接 `DiffViewer` |
| 8 | search 卡 | `search-tool-call`：`Searched` + pattern/`pattern missing`；`Pattern`/`Query`/`Path`/`Glob`；`Searching...`/`No matches`/`No results`；结果分组 `+N more line(s)`；`ToolMeta` | 简化卡片：`Searched` + pattern；无字段表/结果分组/空态区分 | P1：补详情字段、结果渲染与空态 |
| 9 | 通用卡/网络工具 | `generic-tool-call` + `_T` 详情（`Progress`、`Program`、参数、原始输出按钮）+ `web_fetch`/`web_search` favicon/标题 + `jd` 元信息 | 通用 `ToolCallRow` 仅显示名称、参数 JSON、输出 | P1：补通用卡详情与 web 标题/favicon |
| 10 | task/子代理 | `task-tool-call` 三态、子代理活动面板、`task-tool-call-subagent-row`、`Idle`、`N activities` | 无 | P2：如后端暂不产生子代理事件，可留占位但不要伪造 UI 数据 |
| 11 | task_complete | `task-complete-tool-call` 摘要 markdown + 复制（`Copy task completion summary/error`） | 无 | P1：补卡片与 `task_complete` 事件/消息映射 |
| 12 | MCP App | `mcp-app-tool-call` 全部子状态与文案；`mcp-apps-off-notice` | 无 | P2：依赖后端 MCP app 能力；先补类型/占位文案 |
| 13 | Elicitation | `elicitation-prompt` 表单/URL 确认/字段校验/`accept`/`decline`/`cancel`/`open-elicitation-url` | 无 | P1：补 `ElicitationPrompt` 与 `mcpElicitation` 解析/校验 |
| 14 | user input (`ask_user`) | `user-input-prompt`/`user-input-answers`/`user-input-question`/`user-input-hint`/`continue-user-input`/`cancel-user-input`/`start-user-input-side-chat`/`user-input-queued` | 无 | P1/P2：取决于后端是否发 `user_input`/`ask_user`；先类型化事件与卡片 |
| 15 | plan / todo | `exit_plan_mode` 卡 + `respond-to-session-plan-tool-call` + `update_todo`/plan 面板 | 无 | P2：补 `exit_plan_mode` / `respond_to_session_plan` 卡片 |
| 16 | 用户消息 | `vO`/`z2` 气泡（含 `max-w-full @[540px]:max-w-[80%]`、`pending`/`special` 变体）、媒体网格 `conversation-media-grid`、富文本附件 chip、来源/转发行 | `MessageBubble` 固定 `px-3 py-2.5` 气泡；无媒体/富文本/转发 | P1：补 `special`/`pending` 变体、媒体网格、富文本附件节点 |
| 17 | 操作行 | `Hhe` 全部按钮（Copy/Remove/Edit/Reply with quote）、`Sent`/`Pending`、`Copy user message`、`Copy assistant message`、`Copy response` | 已有复制与时间/`Pending`，缺 Remove/Edit/Reply with quote；复制按钮无图标以外的可见提示 | P1：补按钮与 aria |
| 18 | 思考行 | `Gl` 折叠提示 `{shortcut} to expand`、`markReasoningExpanded` 持久化、`reasoningVisibilityStore` version 4、`data-a11y-chat-announcement-copy` | `ThoughtRow` 已有 `Thinking`/`Thought for Ns`/`·` 摘要，无快捷键提示/持久化/`data-a11y-chat-announcement-copy` | P1 |
| 19 | Markdown | `streamingMarkdownBlocks` 完整块/trailing 块、HTML/`copilot-ref` 规则、BOM、整文档要求；`.prose` 类与完整 markdown 样式 | `MarkdownLite` 自研简化解析器（段落/标题/列表/引用/代码/行内） | P1/P2：替换为 `streamingMarkdownBlocks` 算法 + 原版 markdown 渲染器（若依赖允许）；至少保持安全链接与流式 |
| 20 | 模型/系统行 | `f5` 模型变更、`Ja` 可点击、`d5` 系统通知、`p_e` 高亮模型名、`Model: ... · provider · context · autoTier · reasoning` | `ModelChangeRow` 仅文本 + 时间 + 图标；`data-testid` 区分三类但系统通知无 `system-notification-tool-call` 结构 | P1：补模型名高亮、provider/context/effort 标签、系统通知行 `d5`/`u5` |
| 21 | 错误/配额 | `system-error-row` 详情折叠、`quota-error-row` `Resets in ...`、`Retry managed plugins`、`Review context usage`、`Compact conversation` | `ConversationTimeline` 有错误横幅/重试按钮，无 `system-error-row`/`quota-error-row` 细节 | P1/P2 |
| 22 | 排队消息 | `queued-messages-divider`、`queued-message-actions`、`queued-message-editor`、拖拽排序 | 无 | P1：若后端产生 queued 事件/消息则补 |
| 23 | 加载行 | `conversation-loading-row` + `Working`/`Thinking` + 计时器；agent loader canvas | `Resuming session` 静态 spinner；`Working` 只在助手空内容时；无计时器/`Thinking` 加载行 | P1：补 `LoadingRow` 组件与计时器格式 |
| 24 | usage/状态栏 | `zpe` usage 弹出面板、`AI credits`/`Context`/native runs；`Ar` 状态标签 | 页面状态行仅 `${sessionId}/${modelLabel}` + 模式 + 状态点 | P2：补 usage 面板与真实 token 数据 |
| 25 | 附件/resources | `artifact-files-pill`、`composer-source-item-pill`、`composer-pr/issue-pill` 等 | 在 composer 侧由其它 feature 负责；conversation 无 pill | 与 S10 composer worker 协作，不要在 conversation 重复实现 |
| 26 | 事件覆盖 | 50+ 事件类型，含 reasoning、permission、elicitation、subagent、usage、compaction、todos、fusion、snapshot_rewind | `conversationApi.applySessionEvent` 仅处理 `user.message`、`assistant.turn_start`、`tool.execution_start/complete`、`assistant.message_delta`、`assistant.message`、`status`、`session.model_change`、`session.error`、`session.idle/abort` 等 | P0：按 §2.3 扩展 reducer；未知事件必须保留/忽略而非破坏流式状态 |
| 27 | 类型 | 工具调用字段丰富（`autoApproval`、`mcp*`、`imageResults`、`sensitivityLabel`、`outputChunks`、`progressMessage`、`resultType`、`toolTitle` 等） | `ConversationMessage` 仅基础字段 | P0：先扩类型契约（见 §5.2） |
| 28 | 图标/动画 | 原版图标集、`Gl` 闪动、`animate-onboarding-word-reveal`、framer-motion | 内联 SVG 基础图标；无 framer-motion | P2：图标逐步对齐；不引入未批准依赖 |

## 5. 建议的组件文件拆分与 props 契约

> 原则：一个组件一个文件；共享类型放 `types.ts`；所有“原版分派”集中到 `toolRegistry.ts`；工具卡统一走 `ToolCardProps`。以下为建议，具体合并/命名由实现 worker 决定，但契约字段与 `data-testid` 必须保持。

### 5.1 建议文件拆分

| 建议文件 | 对应原版 | 职责 |
|---|---|---|
| `ConversationTimeline.tsx`（扩展） | `ig`/`fd`/`cg` | 时间线、行路由、空/加载/错误态、`conversation-body` 属性、滚动到底部 |
| `ConversationRow.tsx`（新） | `fd`/`cg` | 单行容器：`data-conversation-row-layout`、`data-row-id`、消息/系统/工具/排队行的组合 |
| `MessageBubble.tsx`（扩展） | `vO`/`yO`/`z2`/`bO`/`Hhe`/`cs` | 用户气泡（default/pending/special）、助手行、媒体网格、操作行 |
| `richUserContent.ts`（新） | `userMessagePresentation`/`ne` | `richDisplayContent` 归一化、附件 chip 节点、`childReports`/`idleNotices`/`internalNotifications` 分类 |
| `ThoughtRow.tsx`（扩展） | `Gl` | 思考行、快捷键提示、持久化回调 |
| `ToolCallGroup.tsx`（新） | `Eu`/`Bu`/`su`/`Vu` | 工具组折叠、50 条折叠、`View N images`、通知计数、`DiffStat` |
| `toolRegistry.ts`（新） | `nle`/`ZD`/`Qi` | 规范工具名 → 卡片组件/图标/`a11y` 分类/标签的单一事实源 |
| `ToolCard.tsx`（新） | `A2` | 工具卡外壳：`data-tool-call-id`、焦点恢复、`sensitivityLabel` 盾牌、MCP app 状态、`autoApproval` |
| `toolCards/BashToolCard.tsx` | `iO`/`oO`/`oae`/`sO` | bash/后台 shell 卡 |
| `toolCards/ViewToolCard.tsx` | `Qce`/`D2`/`k2` | 文件/目录/图片 view 卡 |
| `toolCards/EditToolCard.tsx` | `g$`/`_$`/`h$` | Create/Edit 卡 + diff |
| `toolCards/ApplyPatchToolCard.tsx` | `cZ`/`lZ`/`dZ` | apply_patch 卡 |
| `toolCards/SearchToolCard.tsx` | `bce`/`xce` | 搜索卡 + 结果分组 |
| `toolCards/GenericToolCard.tsx` | `Az`/`jz` | 通用卡（web_search/web_fetch/MCP 工具等） |
| `toolCards/TaskToolCard.tsx` / `TaskCompleteToolCard.tsx` | `V2`/`sY` | 子代理/任务完成 |
| `toolCards/McpAppToolCard.tsx` | `mcp-app-tool-call` 分支 | MCP App 状态卡 |
| `toolCards/OfficeFileCard.tsx` | `LB` | 办公文件卡 |
| `toolCards/PlanToolCard.tsx` | `E$`/`a2` | exit_plan_mode / plan response |
| `toolCards/UserInputToolCard.tsx` | `TQ`/`tce` | `ask_user` 问答面板 |
| `toolCards/ElicitationPrompt.tsx` | `TQ` URL/表单 + `mcpElicitation` | elicitation 表单/URL 确认 |
| `toolCards/GitHubCodeSearchToolCard.tsx` / `ImageGenerationToolCard.tsx` | `HQ`/`q$` | GitHub 搜索、图像生成 |
| `ToolMeta.tsx`（新） | `JD`/`UD`/`KD`/`qD` | `Started`/`Duration`/`Output`/`Stored output`/`Sandbox` 与自动批准 |
| `SystemRow.tsx`（新） | `d5`/`u5`/`Mge`/`Dbe` | 系统通知/错误/配额/系统提示 |
| `ModelChangeRow.tsx`（扩展） | `f5`/`p_e` | 模型变更行 |
| `QueuedMessages.tsx`（新） | `u7`/`Ghe`/`queued-message-editor` | 队列分隔/操作/编辑 |
| `LoadingRow.tsx`（新） | `Ir`/`Q`/`At` + `ConversationLoadingIndicator` | 加载/工作行与计时器 |
| `ElicitationSchema.ts`（新） | `mcpElicitation` | schema 解析/校验/提交值归一化（纯函数） |
| `streamingMarkdown.ts`（新） | `streamingMarkdownBlocks` | 流式分块纯函数 |

### 5.2 类型契约

```ts
// types.ts（建议扩展；现有字段保持兼容）
export type ConversationRole = 'user' | 'assistant' | 'tool' | 'system';

export type ToolCallStatus = 'running' | 'completed' | 'failed' | 'cancelled' | 'denied' | 'pending';

export interface ToolAutoApproval {
  status: 'approved' | 'denied' | 'pending';
  reason?: string;
  policy?: string;
}

export interface ToolImageResult {
  path?: string;
  mimeType?: string;
  data?: string;
  description?: string;
  sourceIndex?: number;
}

export interface ConversationMessage {
  id: string;
  role: ConversationRole;
  content: string;
  kind?: string;                    // 'text' | 'tool_call' | 'tool_result' | 'thought' | 'reasoning' | 'model_change' | 'system' | 'error' | ...
  // 工具字段（原版 toolCall 字段子集）
  toolName?: string;                // 原版传给工具的原始名
  toolCallId?: string;
  toolTitle?: string;
  arguments?: unknown;
  result?: unknown;
  error?: string;
  errorContent?: string;
  derivedDisplayResult?: string;
  detailedResult?: string;
  success?: boolean;
  status?: ToolCallStatus | string;
  progressMessage?: string;
  ahpInvocationMessage?: string;
  startedAt?: string;
  updatedAt?: string;
  completedAt?: string;
  durationMs?: number;
  thoughtMs?: number;
  autoApproval?: ToolAutoApproval;
  sandboxed?: boolean;
  ranOutsideSandbox?: boolean;
  imageResults?: ToolImageResult[];
  outputChunks?: string[];
  sensitivityLabel?: string;
  // MCP
  mcpServerName?: string;
  mcpConfigServerName?: string;
  mcpServerSource?: string;
  mcpToolName?: string;
  mcpServerIcon?: string;
  resultType?: string;
  structuredContent?: unknown;
  // 其它
  modelId?: string;
  sessionId?: string;
  createdAt?: string;
  queuedItemId?: string;
  queuedItemKind?: 'message' | 'command' | string;
  queuedItemAddressable?: boolean;
  isPending?: boolean;
  isQueued?: boolean;
  attachments?: ConversationAttachment[];
  richDisplayContent?: unknown;
  displayContent?: string;
  transformedContent?: string;
  origin?: { kind?: string; senderId?: string; sessionName?: string };
  metadataUi?: Record<string, unknown>;
}
```

```ts
// 工具卡统一契约（所有 toolCards/* 使用）
export interface ToolCardProps<M extends ConversationMessage = ConversationMessage> {
  message: M;
  className?: string;
  sessionId?: string;
  isLast?: boolean;
  onOpenFile?: (path: string, options?: { line?: number }) => void;
  onPreviewImage?: (image: ToolImageResult) => void;
  onViewTask?: (toolCallId: string) => void;
  onRespondUserInput?: (requestId: string, outcome: 'accept' | 'decline' | 'cancel', value?: unknown) => void;
  onRespondElicitation?: (requestId: string, outcome: 'accept' | 'decline' | 'cancel', value?: unknown) => void;
}
```

- `toolRegistry.ts` 契约：

```ts
export type ToolCardKind =
  | 'bash' | 'view' | 'edit' | 'apply_patch' | 'search'
  | 'task' | 'task_complete' | 'read_agent'
  | 'github_code_search' | 'mcp_app' | 'office_file'
  | 'plan' | 'plan_response' | 'ask_user' | 'user_input'
  | 'relay_session_input' | 'elicitation' | 'image_generation'
  | 'generic';

export interface ToolRegistryEntry {
  kind: ToolCardKind;
  component: ComponentType<ToolCardProps>;
  /** 用于 data-a11y-chat-announcement 与图标分类；可按 status 细化 */
  announce: (message: ConversationMessage) => string;
  /** 工具规范名 → 标题/图标；返回 null 表示走 fallback 人类可读名 */
  label?: (message: ConversationMessage) => string | null;
  testId: string; // 原版 data-testid
}
export function resolveToolRegistryEntry(message: ConversationMessage): ToolRegistryEntry;
export function canonicalToolName(toolName: string): string; // 归一化（小写、去 mcp 前缀等，按原版 Fo/xo 语义）
```

- `ConversationTimelineProps` 建议新增（保持向后兼容）：`onOpenFile?`、`onPreviewImage?`、`onRespondUserInput?`、`onRespondElicitation?`、`onRetryResume?`、`sessionStatus?`、`loadingLabel?`、`streamingStartedAt?`、`showToolCallGroups?`。
- `applySessionEvent` 契约：输入 `messages, sessionId, event`；输出 `{ messages, streaming?, sessionPatch?, pendingPermission?, elicitation? }`；必须保持幂等（同一 `event.id` 重放不重复追加）、对未知类型返回原 messages 且不改变 `streaming`、对 ephemeral delta 不覆盖已 complete 消息。建议与 `features/chats/chatEvents.ts` 共用同一规范化器，避免两套事件名映射漂移。

### 5.3 实现顺序建议（给编码 worker）

1. **先类型与注册表**（`types.ts` 扩展、`toolRegistry.ts`、`ToolCardProps`），不改变现有 UI。
2. **时间线/系统行/加载行**：`LoadingRow`、`SystemRow`、`ModelChangeRow` 扩展、`ConversationTimeline` 补属性与 `data-row-id`。
3. **专用工具卡**：bash → search → view → edit → apply_patch → generic（含 web）→ task_complete → plan/read_agent/github-search；每张卡单独测试 `data-testid`/逐字文案/空态。
4. **工具组与 50 条折叠**：`ToolCallGroup` + `ToolCall.tsx` 的摘要/`DiffStat`/`Show N earlier tool calls`。
5. **交互类**：elicitation、user input、queued messages、MCP app 状态、image generation。
6. **Markdown 流式分块**：替换 `MarkdownLite` 或在其上接入 `streamingMarkdown` 纯函数；保持安全链接白名单。
7. **事件 reducer 扩展**：按 §2.3 补齐 reasoning、permission、elicitation、usage、compaction、todos、subagent；同步 `chatEvents.ts`。

## 6. 验证

- 本文所有原版字符串均来自上述 chunk 的压缩产物（通过 Babel 打印后检索），未补造未读到的文案。
- 文档链接检查：`docs/research/53-conversation-ui.md` 相对链接指向存在的文件；`docs/subsystems/53-conversation-ui.md` 同步登记。
- 未修改任何 `frontend/`、`backend/`、`shared/` 源码；未修改 `docs/ISSUES.md`、`docs/PR.md`、`docs/INDEX.md`。
