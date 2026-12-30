# R54 调研 — 对话区/工具区图标集（Conversation Icons）

源切片：`github-app-no-soure/files/github-exe-extracted/assets/icons-BkU4bVZY.js`（约 124 KB，Lucide 图标节点 +
尾部 16px Octicon 风格组件）与 `Conversation-DTjFx5aJ.js`（导入别名见下）。

## 1. 原版来源

`Conversation-DTjFx5aJ.js` 从 `icons-BkU4bVZY.js` 导入的图标别名及解析结果：

| 原版别名 | chunk 内本地名 | 图标名（Lucide） | 对话区用途 |
|---|---|---|---|
| `Et` | `mp` → `Tn` | `clock-3` | 时间/耗时 |
| `T` | `jd` → `De` | `arrow-down` | 滚动到底部 |
| `Ya` | `Gh` → `F` | `message-circle-more` | 思考行开关（`Nn`，size 12） |
| `ar` | `eh` → `aa` | `image` | 图片分组 |
| `ft` | `dp` → `Gt` | `chevron-right` | 折叠行箭头 |
| `kn` | `_m` → `N` | `folder` | 工具/文件行 |
| `lt` | `Af` → `qa` | `list-todo` | 计划/待办工具组状态图标 |
| `nr` | `Xm` → `U` | `rotate-ccw-clock` | 历史/重试类行 |
| `ut` | `lp` → `E` | `chevron-down` | 展开箭头 |

同系列图标还覆盖：`terminal`、`lightbulb`、`loader-circle`、`circle-check`、`x-circle`、
`triangle-alert`、`copy`、`check`、`image`、`folder` 等（均在 `icons-BkU4bVZY.js` 中以
`{name, size:24, node:[[tag, attrs]]}` 定义）。

## 2. 重建实现

`frontend/src/features/conversation/icons.tsx` 不引入外部图标包，全部内联 SVG：

- 统一 `viewBox="0 0 16 16"`、`fill="currentColor"`、`aria-hidden` 默认 `true`、`focusable="false"`；
- 复用 `ConversationIconProps`（`size`、`className` 与其余 `SVGProps` 透传），默认 `size=14`；
- 路径采用 Octicon 16px 风格（`fillRule` 由路径自身 evenodd/子路径决定），与原版对话区视觉一致；
- 保留既有导出的名称、props 与渲染结果，新增图标均按领域语义命名，提供少量等价别名。

## 3. 图标清单与用途

| 类别 | 导出 | 别名 | 用途 |
|---|---|---|---|
| 对话标识 | `CopilotMarkIcon` | — | 空态/助手标识 |
| 思考 | `ThoughtBalloonIcon` | — | 思考行开关 |
| 思考 | `LightbulbIcon` | — | 思考/提示 |
| 运行/状态 | `SpinnerIcon` | — | 运行中 spinner（默认 `animate-spin`，`currentColor` 双色圆环） |
| 运行/状态 | `CheckIcon` | — | 对勾/已复制 |
| 运行/状态 | `CheckCircleIcon` | `SuccessIcon` | 成功状态 |
| 运行/状态 | `XIcon` | `CloseIcon` | 关闭/取消 |
| 运行/状态 | `XCircleIcon` | `ErrorIcon`、`FailureIcon` | 失败状态/错误 |
| 运行/状态 | `WarningIcon` | `AlertIcon` | 警告 |
| 运行/状态 | `StopIcon` | — | 停止运行 |
| 运行/状态 | `RetryIcon` | `RefreshIcon` | 重试/刷新 |
| 运行/状态 | `ClockIcon` | — | 时间/耗时 |
| 导航 | `ChevronRightIcon` | — | 折叠箭头（折叠态） |
| 导航 | `ChevronDownIcon` | — | 展开箭头（展开态） |
| 导航 | `ChevronUpIcon` | — | 向上折叠 |
| 导航 | `ChevronLeftIcon` | — | 向左导航 |
| 工具 | `TerminalIcon` | `BashIcon` | bash/terminal 工具 |
| 文件 | `FileIcon` | `ReadFileIcon` | 通用文件/读取 |
| 文件 | `WriteFileIcon` | — | 写入文件 |
| 文件 | `EditFileIcon` | `EditIcon` | 编辑文件 |
| 文件 | `CreateFileIcon` | `FilePlusIcon` | 新建文件 |
| 文件 | `DeleteFileIcon` | `TrashIcon` | 删除文件 |
| 搜索 | `SearchIcon` | — | 搜索 |
| 搜索 | `GlobIcon` | `FileSearchIcon` | glob/文件匹配 |
| 网络/MCP | `GlobeIcon` | `WebIcon` | web 访问 |
| 网络/MCP | `McpIcon` | `PlugIcon` | MCP 服务/插件 |
| 计划 | `PlanIcon` | — | plan 工具 |
| 计划 | `TodoIcon` | `TasklistIcon` | todo/待办列表 |
| 交互 | `ApprovalIcon` | `ShieldCheckIcon` | 审批/权限确认 |
| 交互 | `QuestionIcon` | — | 提问/待输入 |
| 交互 | `AttachmentIcon` | `PaperclipIcon` | 附件 |
| GitHub | `IssueIcon` | `IssueOpenedIcon` | issue |
| GitHub | `PullRequestIcon` | `GitPullRequestIcon` | PR |
| GitHub | `GistIcon` | `CodeIcon` | gist/代码 |
| 其他 | `CopyIcon` | — | 复制 |
| 其他 | `ArrowDownIcon` | — | 滚动到底部 |
| 其他 | `ModelIcon` | — | 模型变更行 |
| 其他 | `ToolIcon` | — | 通用工具调用 |

## 4. 兼容性与约束

- 现有调用方（`ToolCallRow`、`ThoughtRow`、`MessageBubble`、`ConversationTimeline`、`ModelChangeRow`）
  的导入名、`size`/`className` 使用方式不变；
- 不新增依赖，不修改 `frontend/src/assets/icons.tsx`（Lucide 全量注册表仍由资产层承担）；
- 验证：`npx tsc --noEmit -p frontend/tsconfig.json` 通过。
