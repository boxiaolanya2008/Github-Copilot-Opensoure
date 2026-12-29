# 12 — 右侧边栏（Right Panel）

会话/工作区视图的右侧可切换边栏，用于补齐 v3 功能补全中的 `right-sidebar` 工作项。全部数据来自真实后端命令，
不包含任何演示数据或假兜底；未选择工作区或未登录 GitHub 时展示真实空态与操作入口。界面样式复用原版
Tailwind 语义类与 CSS 变量（`border-muted`、`bg-control-transparent-selected`、`text-body-ui`、
`shadow-[var(--shadow-floating-border-medium)]`、`--background-color-overlay-backdrop` 等），未新增主题令牌。

## 文件

| 文件 | 职责 |
|---|---|
| `frontend/src/stores/rightPanelStore.ts` | `{ isOpen, activeTab, width }` 状态，`createPersistedStore` 持久化到 `localStorage['copilot:right-panel']`（version 1），宽度钳制 280–720，导出 `openRightPanel` / `closeRightPanel` / `toggleRightPanel` / `setRightPanelTab` / `setRightPanelWidth` / `clampRightPanelWidth` / `useRightPanelStore` |
| `frontend/src/features/rightPanel/index.tsx` | 稳定导出契约：`RightPanel`、`RightPanelToggle`、`useRightPanel`、`useRightPanelContext`、`FilesTab`、`ChangesTab`、`TerminalTab`、`ContextTab`、`RightPanelEmptyState`、API 助手与 store 重导出 |
| `frontend/src/features/rightPanel/RightPanel.tsx` | 面板壳：sr-only 标题 `Session`（`aria-labelledby`）+ `data-f6-nav`、Tab 栏（Files / Changes / Terminal / Context，`aria-label="Session panel tabs"`）、关闭按钮（`Close`）、左侧拖拽手柄（`aria-label="Resize session panel"`、`data-panel-resize-handle`、拖拽时 `data-panel-resize-active` + `body[data-panel-resizing]`、键盘 `ArrowLeft/ArrowRight` 按当前宽度 1%（Shift 5%）步进、双击恢复默认 420px）、窄屏（`max-width: 900px`）固定浮层 + 遮罩 |
| `frontend/src/features/rightPanel/RightPanelToggle.tsx` | 标题栏按钮：`aria-label="Toggle panel"`、`aria-pressed`、`data-testid="review-panel-toggle"`，可选 `tab` 在打开时激活指定 Tab |
| `frontend/src/features/rightPanel/useRightPanel.ts` | 订阅 store 并暴露 `tabs`、`tabLabels`、`minWidth/maxWidth`、`keyboardStep`、`isNarrow`（`matchMedia`）与操作函数 |
| `frontend/src/features/rightPanel/useRightPanelContext.ts` | 解析会话 → 工作区 → 账户；监听 `accounts_changed` / `accounts_list` / `account_login_succeeded` 事件刷新账户 |
| `frontend/src/features/rightPanel/rightPanelApi.ts` | 命令封装与响应归一化（兼容新旧命令名与参数拼写 `workspace_id`/`workspaceId`） |
| `frontend/src/features/rightPanel/FilesTab.tsx` | 真实文件浏览：目录树组合 `@/features/viewers` 的 `FileTree`（`workspaceId` 懒加载 `workspaces.list_files`，展开子目录、选中文件）；代码/文本文件用 `CodeFileViewer`（语法高亮、Ctrl+S/保存按钮经 `workspaces.write_file` 写回、二进制/>2MB 保护、加载/错误态）；Markdown 文件用 `MarkdownView`（`@/features/markdown`）只读预览（二进制/截断提示 + 重试）；工作区路径栏 + 刷新（重挂载树与查看器）；文件区高 `h-52`，查看器占剩余空间 |
| `frontend/src/features/rightPanel/ChangesTab.tsx` | 真实 Git 变更列表（状态徽标 A/M/D/R/U/C、`+`/`−` 统计、总计与分支、刷新）；选中文件探测真实 diff 文档命令并挂载 `DiffViewer`，失败时回退到 `workspaces.file_diff` 的简单 unified diff 渲染 |
| `frontend/src/features/rightPanel/TerminalTab.tsx` | 无工作区时空态；有工作区时挂载 `@/features/terminal` 的 `TerminalPane`（`workspaceId` + `cwd = workspace.path`，`shouldAutoFocus={isActive}` 与原版一致） |
| `frontend/src/features/rightPanel/ContextTab.tsx` | Session / Workspace / Model / Environment / Account 五个信息分区与真实空态（未配置模型 → 引导 Settings；未登录 → Connect GitHub） |
| `frontend/src/features/rightPanel/EmptyState.tsx` | 通用真实空态组件与 `RIGHT_PANEL_ACTION_CLASS` 按钮样式 |
| `frontend/src/features/rightPanel/icons.tsx` | 16px 描边图标（panel/files/changes/terminal/context/close/refresh/folder/file/branch/workspace/account/model…） |
| `frontend/src/features/rightPanel/README.md` | 模块说明与挂载示例 |

## Store 契约

```ts
type RightPanelTab = 'files' | 'changes' | 'terminal' | 'context';
interface RightPanelState { isOpen: boolean; activeTab: RightPanelTab; width: number }
```

- 持久化键 `copilot:right-panel`，仅保存三个字段；读取时校验类型并重新钳制宽度，损坏数据回退默认值。
- 默认 `{ isOpen: false, activeTab: 'files', width: 420 }`；`setRightPanelTab` 会同时打开面板。
- 宽度范围 `RIGHT_PANEL_MIN_WIDTH = 280` 到 `RIGHT_PANEL_MAX_WIDTH = 720`；拖拽按像素调整，键盘步长为当前宽度的 1%（Shift 5%，对应原版 resize 分隔条的 0.01/0.05 比例步长），双击手柄恢复到 `RIGHT_PANEL_DEFAULT_WIDTH = 420`。
- 窄屏阈值 `RIGHT_PANEL_NARROW_QUERY = '(max-width: 900px)'`：面板以 `fixed` 右侧浮层渲染（宽度 `min(100vw, width)`），
  带遮罩点击关闭；宽屏下作为 flex 行内的固定宽度列（`shrink-0`）。

## 数据命令与兼容

| 用途 | 主命令 | 回退顺序 |
|---|---|---|
| 工作区详情 | `workspaces.get` | `get_workspace` → `workspaces.list` / `list_workspaces` 中按 id 查找 |
| 目录列举 | `workspaces.list_files` | `list_workspace_files` → `list_dir` |
| 读取文件 | `workspaces.read_file` | `read_workspace_file` → `read_file` |
| 工作区变更 | `workspaces.get_changes` | `get_workspace_changes` |
| 文件 unified diff | `workspaces.file_diff` | — |
| DiffViewer | `get_diff_document_manifest` / `get_diff_document_rows` / `get_workspace_file_diff` | 探测失败时回退到 `workspaces.file_diff` 简单渲染；两者都不可用时仍显示 `DiffViewer` 自带的错误态与重试 |
| 会话详情 | `get_session` | `sessions.get` |
| 账户列表 | `list_accounts` | `accounts_list` |
| 可用模型 | `list_session_models` | `list_models` |
| 当前模型 | `get_active_model` | — |

仅当错误码为 `unknown_command`（或消息 `Unknown command`）时才尝试下一个命令名，其他业务错误（如
`workspace_not_found`、`directory_not_found`）直接呈现给用户，不吞错。请求参数同时携带 `workspace_id` 与
`workspaceId`，兼容两套后端读取习惯。

响应归一化：
- `list_files` → `{ entries: [{ name, path, kind, size? }] }`（目录优先、按名称自然排序）。
- `read_file` → `{ content, size, binary, truncated, language }`；`encoding: 'base64'` 时按 UTF-8 解码。
- `get_changes` → `{ changes: WorkspaceChangesSnapshot, isGit }`，同时兼容旧 git 域 `{ changes: GitFileChange[], stats }`
  与 `WorkspaceChangesSnapshot.files`（`insertions`/`additions`、`oldPath`/`old_path` 双拼写）。
- `get_active_model` → `{ modelId, auto }`；`list_session_models` → `{ models: LlmModelInfo[] }`。

## 空态与错误态

- 未选择工作区：Files / Changes / Terminal 均显示 `No workspace selected` 与 `Open workspace`（`/workspaces`）、
  未登录时追加 `Connect GitHub`（`/onboarding`）。
- 工作区加载失败：显示错误文本与 `Retry`；变更列表单独加载失败时同样提供重试。
- 非 Git 工作区：Changes 显示 `Not a Git repository` 空态与操作按钮。
- 无变更：`WORKSPACE_NO_CHANGES_TEXT`（`No changes yet`）真实空态 + `Refresh`。
- 无模型配置：Context 显示 `No model provider configured. Add an API key in Settings → Model providers.` + `Open settings`。
- 未登录 GitHub：Context 显示 `Not signed in…` + `Connect GitHub`；会话/工作区均可为空时显示 `No session context`。
- 终端启动失败由 `TerminalPane` 自身的错误态呈现（`Terminal failed to start` + 真实错误消息）。

## 挂载方式（供 ChatDetailPage / WorkspaceDetailPage 使用）

```tsx
import { RightPanel, RightPanelToggle } from '@/features/rightPanel';

// 1) 标题栏动作区（替换原 uiStore 的 Toggle panel 按钮）
<RightPanelToggle tab="changes" />

// 2) 页面外层改为 flex 行：主内容 flex-1，右侧面板作为兄弟节点
<div className="flex h-full min-h-0 min-w-0">
  <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">{/* 原有页面内容 */}</div>
  <RightPanel sessionId={sessionId} />
</div>
```

- `ChatDetailPage`：`<RightPanelToggle tab="changes" />` 放入 `conversation-header-actions`；`<RightPanel sessionId={sessionId} />`
  与聊天主体并排。面板关闭时返回 `null`，不占宽度；`sessionId` 对应的工作区由 `get_session` 自动解析。
- `WorkspaceDetailPage` / `WorkspaceView`：使用 `<RightPanel workspaceId={workspaceId} />`；在 `WorkspaceView` 中把现有
  `.workspace-split-grid` 与面板作为 `flex min-h-0 flex-1 overflow-hidden` 行的两个子项（或替换原
  `WorkspaceRightDrawer` 的 details 抽屉），并将 `data-window-caption-anchor` 处的面板按钮换成
  `<RightPanelToggle tab="context" />`。面板自带固定像素宽度，不依赖 `.workspace-split-grid` 的 `--split-open-right` 变量。

## 与现有模块的关系

- 与 `frontend/src/features/workspaces/WorkspaceRightPanel.tsx`（v2 工作区标签壳，使用 `workspaceStore.isRightPanelOpen/splitRatio`）
  并存：本模块是 v3 的统一右侧边栏，状态独立于 `uiStore.rightPanel` 与 `workspaceStore`，挂载方按需替换。
- 复用：`@/features/terminal` 的 `TerminalPane`、`@/features/diff` 的 `DiffViewer` 与 `getDiffDocumentManifest`、
  `@/features/markdown` 的 `MarkdownView`、`@/features/viewers` 的 `FileTree` 与 `CodeFileViewer`（feat-25 真实化后的
  工作区模式：`workspaceId` 懒加载目录、读写文件与保存状态）、`@shared/domain/workspaces` 的 `WORKSPACE_NO_CHANGES_TEXT`。
- `docs/INDEX.md` 的子系统登记与 `CHANGELOG.md` 由文档维护者更新（不在本成员 files_owned 范围内）。

## 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：本模块文件 0 错误（其余错误来自并发成员的文件）。
- `npx esbuild frontend/src/features/rightPanel/index.tsx --bundle`：独立打包成功（exit 0）。
- 后端 WS 冒烟（临时 git 仓库 + 临时 DB，后端 `PORT=7911`）：验证 `workspaces.open`、`workspaces.list_files` /
  `list_workspace_files`（含 `path: 'src'`）、`workspaces.read_file`（Markdown）、`workspaces.get_changes`
  （1 个 modified + 1 个 untracked，stats 3/1）、`workspaces.file_diff`（unified diff）、`workspaces.get` /
  `get_workspace`、`get_diff_document_manifest`（mode `uncommitted`，`total_rows: 6`）、`get_session`
  （不存在时 `{ session: null }`）、`list_accounts`（`{ accounts: [] }`）、`list_models`、`get_active_model`
  （`{ modelId: null, auto: true }`）；响应形状与 `rightPanelApi.ts` 归一化逻辑一致。
- 接入 feat-25 的 `FileTree` / `CodeFileViewer` 后重新运行 `npx tsc --noEmit -p frontend/tsconfig.json`（本模块与
  `features/viewers` 均 0 错误）与 esbuild 独立打包（exit 0）。
- 未运行完整 `npm run build`：当前被其他成员进行中的 `features/activity` 缺失导出阻塞（非本模块文件）。
