# 终端前端模块（features/terminal）

`TerminalPane` 是工作区与独立终端视图复用的终端面板组件，基于 div 行式渲染器模拟终端显示，通过 WebSocket RPC 与后端 `terminal.*` 命令交互。

## 文件

| 文件 | 职责 |
|---|---|
| `index.tsx` | `TerminalPane` 组件：标签页管理、创建/关闭/清屏/重启、尺寸测量与 `terminal.resize`、键盘/粘贴输入转发、`terminal.output` / `terminal.exit` 事件订阅、自动滚动、行渲染。 |
| `lineBuffer.ts` | 纯函数输出缓冲区：处理换行、回车重绘、退格、清屏（`CSI 2J` / `CSI H`）与 `CSI K`，保留 SGR 转义序列供渲染解析，按滚动回放上限截断。 |
| `ansi.ts` | 最小 ANSI SGR 解析器：把一行文本解析为带样式类名的文本片段，支持 16 色前景/背景、粗体、暗显、斜体、下划线；`stripAnsi` 提供纯文本版本。 |
| `terminal.css` | 终端面板样式与 ANSI 调色板（跟随应用明暗主题变量）。 |

## 使用

```tsx
import { TerminalPane } from '../../features/terminal';

<TerminalPane workspaceId={workspace.id} cwd={workspace.path} />
```

- `workspaceId`：可选，透传给 `terminal.create`，后端据此读取工作区路径作为默认 cwd 并写入 `terminals` 表的 `workspace_id` 列。
- `cwd`：可选，显式指定初始工作目录（优先于工作区路径）。
- `className`：可选，附加到根节点 `.terminal-pane`。

## 行为要点

- 首次挂载自动创建一个终端并聚焦隐藏输入代理（textarea）。
- 键盘输入以原始终端序列发送：Enter `\r`、Backspace `\x7f`、Tab `\t`、上下方向键 `\x1b[A` / `\x1b[B`、Ctrl+C `\x03`、Ctrl+L `\x0c`、Ctrl+U `\x15`；可打印字符逐字发送；粘贴内容通过 `onPaste` 发送。
- 后端回显与输出都来自 `terminal.output` 事件；未知终端 id 的输出在创建请求返回前暂存在挂起队列，返回后合并到对应标签页。
- 面板尺寸变化（ResizeObserver + 防抖）计算列行数并调用 `terminal.resize`。
- 关闭标签调用 `terminal.close`；后端 `exit` 命令触发的 `terminal.exit` 会把标签标记为已退出并显示重启入口。
- 面板内的 `Clear` 按钮只清空本地回放缓冲，不发送 RPC；在终端输入 `clear` 由后端输出清屏序列完成同样效果。
