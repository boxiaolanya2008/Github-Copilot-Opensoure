# 74 流式工具参数前端接入子系统

R8-02：让 write/edit 工具卡片在模型生成参数期间即可逐行显示内容/diff。前端在两条事件归约路径上把参数增量累积到对应的 tool call 消息中。

## 模块

| 文件 | 职责 |
| --- | --- |
| `frontend/src/features/conversation/types.ts` | `ConversationMessage` 增加 `partialArguments?`、`streaming?`、`outputDelta?` |
| `frontend/src/features/chats/chatEvents.ts` | `applyChatEvent` / `normalizeStoredMessages`：WebSocket 实时事件归约（sessionStore 实际路径） |
| `frontend/src/features/conversation/conversationApi.ts` | `applySessionEvent` / `normalizeConversationMessage` / 历史事件折叠 |
| `tests/r8-tool-stream-ingest.test.ts` | fake 事件序列测试（14 项） |
| `docs/research/74-tool-stream-frontend.md` | 原版 bundle 依据、事件契约、字段映射 |

## 支持的事件

- 参数增量：`tool.arguments_delta`（规范）、`tool.parameters_delta`、`assistant.tool_call_delta`，字段 `argumentsDelta` / `partial_json` / `delta` / `content` 等，字符串追加；对象形式 `arguments`/`args`/`input` 整体替换。
- 内嵌分片：`assistant.message_delta` 中 `tool_calls[]` / `tool_use` / `content:[{type:'tool_use'}]`。
- 运行中更新：`tool.execution_update`（参数增量 + 进度 + 输出）、`tool.execution_progress`、`tool.shell_output`、`tool.execution_partial_result`（`outputDelta`）。
- 完成：`tool.execution_complete` / `tool_result` 覆盖最终 `arguments`/`result`，`streaming = false`。

## 消息状态机

```
tool.arguments_delta*  →  { id: 'tool:<toolCallId>', status: 'running', streaming: true,
                            partialArguments: '<累积 JSON>', content/arguments: 同步累积 }
tool.execution_complete →  { status: 'complete'|'failed', streaming: false, partialArguments: undefined,
                            arguments: 最终对象(或解析后的累积值), result/output: 最终结果 }
```

- 按 `toolCallId` 查找既有消息（`tool:<id>`、`message.toolCallId`、`message.id`），增量只更新同一行，不产生重复消息。
- 已 settled 的 tool 消息忽略后续增量（除非完成事件覆盖最终值）。
- 无 toolCallId 时用 `call:<turnId>:<index>`（缺省 index 0）生成稳定键。

## 下游消费

R8-03（WriteFileTool/EditFileTool 流式 diff）读取 `message.streaming || status === 'running'` 与 `message.partialArguments`（容错解析未闭合 JSON 的 `content`/`old_string`/`new_string`）；完成态读取 `message.arguments` 对象与 `message.result`/`output`。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 错误。
- `npx vitest run tests/r8-tool-stream-ingest.test.ts tests/conversation-components.test.ts tests/conversation-tools.test.ts backend/test/conversation-events.test.ts`：54 passed / 17 skipped。
