# features/conversation

Session detail transcript renderer aligned with the original bundle chunks
`assets/Conversation-DTjFx5aJ.js`, `ConversationLoadingRow-DKNSjd_p.js`,
`ConversationLoadingIndicator-DrloV1An.js`, `ChatSessionSlot-Btw60JUV.js`,
`ChatSessionShell-DQaf0MOT.js` and `useConversationTaskOpener-Bff7rtj7.js`,
wired to real `session_event` streaming through `features/chats/chatEvents.ts`.

- `ConversationTimeline.tsx` — transcript list (`w-full pt-[10px] pb-6`, `[data-conversation-row-layout]`,
  `conversation-recent-activity`), loading state (`Resuming session`), error state with `Retry`,
  error banner/retry button when messages exist or the last row failed, empty state with the original
  copilot mark and rotating `session-hint-text` hints (`DEFAULT_EMPTY_HINTS`), and the
  "Show N earlier tool calls" collapse for the earliest tool calls.
- `MessageBubble.tsx` — user bubble (`rounded-large bg-muted px-3 py-2.5`, right aligned) and
  assistant markdown row (`py-2`, `data-assistant-message-id`); hover/focus action rows with
  `Pending` / timestamps and copy buttons (`Copy user message` / `Copy assistant message`);
  `Working` streaming placeholder and `Incomplete response` for interrupted/cancelled responses.
- `ThoughtRow.tsx` — collapsible reasoning row (`Thinking` / `Thought for Ns`, active summary after `·`,
  `assistant-reasoning-toggle` / `assistant-reasoning-body`, `data-disclosure-row-button`).
- `ToolCallRow.tsx` — collapsible tool call card dispatched to the original test ids
  `bash-tool-call`, `view-tool-call`, `edit-tool-call`, `search-tool-call`, `generic-tool-call`;
  labels `Bash`, `View <file>`, `Create/Edit <file>`, `Searched <pattern>`, humanized tool name;
  status chip, `$ ` command or argument JSON, `Output` section with `No output` / `No content` /
  `No error details` / `Running...` placeholders; auto-expands on failure.
- `ModelChangeRow.tsx` — system row (`model-change-notice`, `system-error-row`, `system-notice-row`).
- `conversationApi.ts` — tolerant session/message loading over `wsInvoke` plus `session_event` incremental reducer,
  handling both original event names (`user.message`, `assistant.message_delta`, `tool.execution_start`,
  `tool.execution_complete`, `assistant.message`, `session.error`, `session.idle`, `session.abort`,
  `session.model_change`) and the RUNTIME-SPEC aliases (`message_delta`, `message_completed`, `tool_call`,
  `tool_result`, `status`, `error`), with flat or `data`-wrapped payloads; model change notices follow the
  original `tCe` wording branches.
- `MarkdownLite.tsx` — compact safe markdown renderer used by bubbles and reasoning bodies.
- `format.ts` — timestamp, thought duration and tool label helpers.
- `icons.tsx` — inline icons (copilot mark, thought balloon, terminal, file, search, tool, model, chevron, copy, arrow down).
- `toolRegistry.tsx` — `renderRegisteredTool(message)` / `resolveToolCard(message)`: maps `message.toolName`
  (lowercased, `mcp__` prefix stripped, aliases) and approval / elicitation / question `kind` to the dedicated
  tool cards; returns `null` when nothing matches.

### Tool cards (props `ToolCardProps` from `types.ts`)

- `ReadFileTool.tsx` (`ReadFileTool`) — `read` / `view` / `read_file` / `ls` aliases.
- `WriteFileTool.tsx` (`WriteFileTool`) — `write` / `create` / `write_file`.
- `EditFileTool.tsx` (`EditFileTool`) — `edit` / `replace` / `str_replace_editor`.
- `DeleteFileTool.tsx` (`DeleteFileTool`) — `delete` / `remove_file`.
- `BashTool.tsx` (`BashTool`) — `bash` / `shell` / `terminal` / `run_command`.
- `SearchTools.tsx` (`SearchTool`) — `grep` / `glob` / `search` / `find`.
- `WebTools.tsx` (`WebTool`) — `web_fetch` / `web_search`.
- `McpToolCard.tsx` (`McpToolCard`) — `mcp__*` tools without a more specific alias.
- `DiffToolCard.tsx` (`DiffToolCard`) — `apply_patch` / `patch` / `view_diff`.
- `FileChangesTool.tsx` (`FileChangesTool`) — `file_changes` / `list_changes` / `changed_files`.
- `PlanToolCard.tsx` (`PlanToolCard`) — `update_plan` / `todo` / `plan`.
- `ToolApprovalCard.tsx` (`ToolApprovalCard`) — approval / permission tools and kinds.
- `QuestionToolCard.tsx` (`QuestionToolCard`) — `ask_user` / `question` tools and kinds.
- `SwarmTools.tsx` (`SwarmSpawnToolCard`, `SwarmMessageToolCard`, `SwarmListToolCard`, `SwarmWaitToolCard`, `SwarmCancelToolCard`) — 子代理工具卡片, `spawn_subagent` / `send_agent_message` / `list_agents` / `wait_agent` / `cancel_agent`; built on `ToolCardShell` / `ToolCodeView` with `swarm-tool-card`, `swarm-tool-agent-name`, `swarm-open-agent`; 文案使用子代理语义（Spawn sub-agent / Send message to sub-agent / List sub-agents / Wait for sub-agent / Cancel sub-agent），不含 Swarm 编排措辞；malformed JSON arguments fall back to plain text; 「View sub-agent」按钮（消息目标与列出子代理表格的每行名称同样可点）调用可选 `onOpenAgent(agentId, sessionId)`，未传入时由 `requestOpenSwarmAgent` 派发 `copilot:open-agent` 事件（detail 含 `agentId` 与 `sessionId`，session 从 `metadata.session` / `session=` 文本回退解析），宿主页面直接跳转到对应子代理会话。

### Message-level components

- `ReasoningBlock.tsx` (`ReasoningBlock`) — reasoning content block.
- `Attachments.tsx` (`MessageAttachments`) — message attachment list.
- `ResourceChips.tsx` (`ResourceChips`) — resource reference chips.
- `MessageActions.tsx` (`MessageActions`) — per-message action row (copy, timestamps).
- `ConversationFilePreview.tsx` (`ConversationFilePreview`) — inline file preview.
- `ConversationStatusBar.tsx` (`ConversationStatusBar`) — session status bar: status dot, mode label
  (`Interactive`/`Plan`/`Autopilot`), model button with `role="menu"` radio options
  (`useComposerModels` + `describeModelLabel`, empty state opens model settings), and a clickable
  context ring (`status-context-ring`, `useContextUsage` + `UsageSummary`) opening
  `status-context-popover` with loading / `Context usage unavailable` + Retry states; Escape and
  outside click close the popovers. Never renders the raw `sessionId` or `/No model`. See
  `docs/research/94-session-status-bar.md` and `docs/subsystems/94-session-status-bar.md`.
- `UsageSummary.tsx` (`UsageSummary`) — token/usage summary.
- `ConversationErrorRow.tsx` (`ConversationErrorRow`) — error/retry row.
- `ConversationEmptyState.tsx` (`ConversationEmptyState`) — empty transcript state.
- `McpElicitationDialog.tsx` (`McpElicitationDialog`) — MCP elicitation prompt.
- `PermissionPrompt.tsx` (`PermissionPrompt`) — permission prompt.
- `index.ts` — barrel exporting timeline, legacy rows, all tool cards, message-level components, registry and types.

### Round 9 additions (S95)

- `useConversationScroll.ts` — `computeConversationScrollState` / `canAutoFollow` pure helpers and
  `useConversationScroll({ sessionId, contentRef })` (`scrollRef`, `atBottomRef`, `showScrollToBottom`,
  `scrollToBottom`, `handleScroll`, `handleWheel`); auto-follow only when the user is at the bottom and
  resets once per session change. Mounted by `pages/ChatDetailPage.tsx` together with `ConversationStatusBar`.
- `DirectoryTree.tsx` — `buildDirectoryTree(entries)` and the recursive `DirectoryTree` component
  (`directory-listing` / `directory-tree` test ids, collapsible folders, 18-row clamp with Show more/Show less).
  Used by `ViewTool.tsx` for `list_dir` and other listing tools.
- `icons.tsx` — icon size constants, default ≥14px (`size-3.5`) matching the original `Conversation-*` chunk.
- `ToolCardShell.tsx` / `ToolCallGroup.tsx` / `toolDisclosureStore.ts` — `grid-template-rows` 0fr↔1fr expand/collapse
  animation (`transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none`).
- `MessageBubble.tsx` / `MessageActions.tsx` / `MarkdownLite.tsx` — one copy button + timestamp per assistant message,
  single-newline `<br>` and collapsed blank lines.
- `ViewTool.tsx` / `ToolCallRow.tsx` / `WriteFileTool.tsx` — directory tree output and `Create <name>` + `+N` stat.
- `DiffToolCard.tsx` / `FileChangesTool.tsx` — `DiffStat` (`+insertions` / `-deletions`) with a single copy control.
- `ConversationStatusBar.tsx` / `UsageSummary.tsx` belong to round-9 A domain (S94); B domain only mounts them in
  `ChatDetailPage.tsx`.

See `docs/research/09-conversation.md`, `docs/subsystems/09-conversation.md`,
`docs/research/54-conv-registry.md`, `docs/subsystems/54-conv-registry.md`,
`docs/research/95-r9b-conversation-composer.md` and `docs/subsystems/95-r9b-conversation-composer.md`.
