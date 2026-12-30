# Subsystem 56 — MCP / 计划 / 审批 / 提问卡片（R5-08）

第五轮 R5-08 对会话时间线内四类卡片按原版 bundle 核对与修正。原版依据、逐项文案与差异见
`docs/research/56-mcp-plan-cards.md`。

## 文件

| 路径 | 作用 |
|---|---|
| `frontend/src/features/conversation/McpToolCard.tsx` | MCP 工具调用折叠行与详情面板（server/tool 标题、运行进度、参数、输出/错误） |
| `frontend/src/features/conversation/PlanToolCard.tsx` | `update_plan`/`update_todo` 进度行（状态图标、`N/M done` 摘要、展开任务清单） |
| `frontend/src/features/conversation/ToolApprovalCard.tsx` | 工具审批卡片（`Approval needed` / `Approved` / `Denied`，`Approve` / `Deny`） |
| `frontend/src/features/conversation/QuestionToolCard.tsx` | `ask_user` 提问卡片（交互作答、摘要、答案行） |
| `docs/research/56-mcp-plan-cards.md` | 原版依据与差异 |
| `docs/subsystems/56-mcp-plan-cards.md` | 本文档 |

## 接口

四个组件均保持原有导出契约不变：

```ts
export function McpToolCard(props: { message: ConversationMessage; className?: string }): JSX.Element | null;
export function PlanToolCard(props: { message: ConversationMessage; className?: string }): JSX.Element;
export function ToolApprovalCard(props: {
  message: ConversationMessage;
  className?: string;
  onApprove?: () => void;
  onDeny?: () => void;
}): JSX.Element;
export function QuestionToolCard(props: {
  message: ConversationMessage;
  className?: string;
  onAnswer?: (answer: string | string[] | Record<string, unknown>) => void;
}): JSX.Element;
```

新增辅助导出：`McpToolCard.tsx` 的 `parseMcpProgress(text)`，`PlanToolCard.tsx` 的
`countPlanProgress(source)`。

## 行为要点

- **McpToolCard**：标题 `server · tool`（Office 内置标签、`toolTitle` 与 `takeoff` 例外按原版 `B7`）；
  运行中从 `progressMessage`/`ahpInvocationMessage`/`progress` 解析 `headline`+`details`，有 `details` 时行标题显示
  `details`；失败错误优先 `message.error`，剥离 `MCP server '<name>':` / `MCP request failed:` 前缀，折叠时作为
  行内 `text-disabled` 上下文（`tool-call-error-preview`）；展开面板为原版 `rounded-medium border border-muted`
  结构，`dl` 行显示 `Progress`/`Arguments`，输出区 `data-testid="tool-call-output"`，空态
  `Running...`/`No error details`/`No output`。
- **PlanToolCard**：进度摘要取自 `arguments`（文本清单正则逐行计数 / 数组有效条目），`N/M done`；失败隐藏摘要并显示
  `text-danger` 图标，`status === 'completed'` 显示 `text-success` 图标；标题 `Updating todo list` / `Updated todo list`。
- **ToolApprovalCard**：按工具名归类原版 `hi()` 文案，新增 MCP 分支 `Use this MCP tool` / `Don’t use this MCP tool`；
  按钮 `Approve` / `Deny`，提交中禁用 + spinner + `Sending your response…`。
- **QuestionToolCard**：折叠行与图标对齐原版 `un`/`Dm`/`Ah`；选项支持 `(recommended)` 后缀渲染；选项单字母快捷键
  `a`–`z`、多问题 `ArrowLeft`/`ArrowRight` 步骤切换与底部 `N of M` / `Review` 导航；答案行结构对齐原版 `RQ`。

## 验证

```bash
npx tsc --noEmit -p frontend/tsconfig.json
```

四个文件无类型错误；`toolRegistry.tsx` 对 `McpElicitationDialogProps` 的既有报错由对应 owner 处理。

## R6-03 更新

`McpToolCard` 已移除状态胶囊（`tool-call-status`）、时间戳、chevron、展开面板的 `Arguments` 原始 JSON 块（`tool-call-arguments`）与失败自动展开；折叠行只显示图标 + `server · tool` 标签 + 参数/错误上下文，展开只显示 `Progress`（运行中）与结果输出/空态。详见 `docs/research/56-mcp-plan-cards.md` §4。
