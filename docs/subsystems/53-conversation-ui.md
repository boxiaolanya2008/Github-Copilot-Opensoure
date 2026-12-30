# Subsystem 53 — 对话区组件还原清单（R4-02）

Owner: w4-conv-catalog（R4-02）
Scope: `docs/research/53-conversation-ui.md`、`docs/subsystems/53-conversation-ui.md`。本子系统只交付对照文档，不修改 `frontend/`、`backend/`、`shared/` 源码。

## Purpose

为第四轮 29 个编码 worker 提供原版对话区（S09 会话详情 / S10 composer 联动）的**可执行还原基准**：
逐项列出原版 chunk 符号、DOM/className、`data-testid`、逐字文案、事件 ingest 映射、当前重建差距与建议的组件拆分/props 契约。
调研正文见 [research/53-conversation-ui.md](../research/53-conversation-ui.md)；前序登记见 [09-conversation.md](09-conversation.md)、[31-agent-engine.md](31-agent-engine.md)。

## Artifacts

| Path | Content |
|---|---|
| [docs/research/53-conversation-ui.md](../research/53-conversation-ui.md) | 原版 chunk 证据表、会话模型与 50+ 事件映射、消息/系统/工具/审批/elicitation/user input/queued/usage 逐组件清单、与当前 `frontend/src/features/conversation/` 的 28 项差距表、建议文件拆分与 `ToolCardProps`/`toolRegistry` 契约 |
| [docs/subsystems/53-conversation-ui.md](53-conversation-ui.md) | 本登记文档 |

## Key contracts

- 工具卡统一 props：

```ts
interface ToolCardProps {
  message: ConversationMessage;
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

- 分派单一事实源：`toolRegistry.ts`（规范工具名 → 卡片组件/`data-testid`/`data-a11y-chat-announcement`/图标/标签），对应原版 `nle` 分发表与 `ZD` 图标分发。
- 必须保留的原版 `data-testid` 基线：`conversation-body`、`conversation-message-row`、`user-message-bubble`、`user-message-actions`、`assistant-message-actions`、`assistant-reasoning-progress`/`toggle`/`body`、`tool-call-list`/`tool-call-list-item`/`tool-call-list-show-earlier`、`tool-call-group`、`bash-tool-call`、`view-tool-call`、`edit-tool-call`、`apply-patch-tool-call`、`search-tool-call`、`generic-tool-call`、`task-tool-call`、`task-complete-tool-call`、`read-agent-tool-call`、`github-code-search-tool-call`、`mcp-app-tool-call`、`office-file-card`、`tool-call-output`、`tool-call-progress`、`tool-call-indicator`、`elicitation-prompt`/`elicitation-fields`/`accept-elicitation`/`decline-elicitation`/`cancel-elicitation`/`open-elicitation-url`、`user-input-prompt`/`user-input-answers`、`queued-messages-divider`/`queued-message-actions`/`queued-message-editor`、`model-change-notice`、`system-error-row`、`quota-error-row`、`system-notification-tool-call`、`system-prompt-row`、`conversation-loading-row`、`conversation-empty-state`、`session-hint-text`、`conversation-bottom-spacer`、`conversation-focus-frame`、`conversation-recent-activity`、`conversation-media-grid`。
- 事件 reducer：`applySessionEvent` 需覆盖 `user.message`、`assistant.turn_start/message_start/message_delta/message/turn_end`、`assistant.reasoning(_delta)`、`tool.execution_start/progress/partial_result/shell_output/complete`、`session.idle/abort/error/warning/task_complete/model_change/agent/compaction_*/skills*/todos_changed/snapshot_rewind`、`permission.requested/completed`、`tool.confirmation_requested`、`elicitation.requested`、`subagent.*`、`assistant.usage`；保持幂等与未知事件不破坏流式态。

## Gap summary（详见 research §4）

- P0：工具调用组（`tool-call-group`）缺失；工具分发仅 5 类而非 `nle` 规范分派；事件类型覆盖不足；`ConversationMessage` 类型字段不足。
- P1：bash/view/edit/search 专用卡细节、通用卡（web）、`task_complete`、elicitation、用户气泡变体/媒体/富文本、操作行按钮、思考行快捷键与持久化、流式 markdown 分块、系统通知行、加载行计时器、排队消息。
- P2：虚拟化、MCP App、user input 问答、plan、usage 面板、task/子代理、图像生成、图标/动画。

## Verification

- 已核对 `docs/research/53-conversation-ui.md` 与 `docs/subsystems/53-conversation-ui.md` 的相对链接目标存在。
- 未运行源码构建/测试（本任务不修改源码）；未修改 `docs/ISSUES.md`、`docs/PR.md`、`docs/INDEX.md`。
- 后续由实现 worker 在各自分支完成组件落地与针对性验证。
