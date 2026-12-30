# 70 — Composer 底栏可点击控件（截图 #18）调研

> 来源（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`
> 原版切片：
> - `composer-DIv7Hazy.js`：底栏组件 `_g`（`part` 为 `box`/`box-start`/`model`/`settings`/`full`）、底栏控件集合 `sn`、模式选择器 `pg`/`mg`、环境选择器 `al`、上下文/用量触发器 `Gh`/`Kh` 与弹层 `Fh`/`Rh`、模型触发器 `fo`/`Jm`、发送/停止 `bn`。
> - `composer-CoBxeWEg.css`：`_row_15krb_18` 底栏行内边距与 `_fits_1v2cx_6` 自适应标签；`composer-extras-C8inzfFZ.css`：`data-comment-composer-surface` 等附加样式；`app-base.part*.css`：`h-7`、`rounded-medium`、`text-body-small`、`size-[7px]`、`bg-*-emphasis` 等工具类。
> - `Conversation-DTjFx5aJ.js`：`data-testid="conversation-composer-area"` 与 composer 区域布局。
> - `useConversationPaneController-B2rbSLZY.js`：会话控制器对发送/中止/恢复以及 composer 控件的对接。
> - `sessionStatusModel-B2IFbxg5.js`：会话状态标记 `status` 与 `data-session-status-edge`。
> - `useWorkspaceRemoteHostPresentation-ClE0VVjx.js`：状态圆点 `$`（`size-[7px] shrink-0 rounded-full`）。
> - `useWebSocketTransport-B_zITPWP.js`：模式枚举 `r_ = ['interactive', 'plan', 'autopilot']`、标签 `iG`/`Qct`、描述 `AQt`、占位符 `jQt`。
>
> 重建实现：`frontend/src/features/composer/MessageComposer.tsx`、`ComposerFooter.tsx`、`ComposerModeMenu.tsx`、`ComposerContextMenu.tsx`、`WorkspaceSwitcherMenu.tsx`、`composerStrings.ts`、`frontend/src/pages/NewSessionPage.tsx`。

## 1. 原版底栏控件与顺序

原版 `_g` 的底栏一行（完整模式）：

```js
<div className="flex w-full min-w-0 items-center gap-1 px-2 pb-2">
  <div className="flex min-w-0 flex-1 items-center overflow-x-clip px-0.5 -mx-0.5">{addTrigger}{sn}</div>
  <div className="ml-auto flex min-w-0 items-center h-7 shrink-0 self-end pl-1 gap-2">
    {usageTrigger}{modelDownload}<div data-prompt-composer-input-actions>…</div>
  </div>
</div>
```

- 左侧 `sn` 默认顺序：Agent 选择器 `qt`（存在时）、模式 `Qt`（`pg`）、环境 `en`（`al`）、沙箱状态 `nn`、模型 `an`。
- 右侧 `Sn`：上下文/用量触发器 `ln`（`Gh`，`!we && !isShellMode` 时渲染）、模型下载进度 `fh`、输入动作 `bn`（语音、发送/停止）。
- 模式按钮 `aria-label = "Mode: <Label>"`，菜单标题 `Mode`，选项 `role="menuitemradio"`，顺序 `Interactive` → `Plan` → `Autopilot`。
- 上下文触发器为圆形仪表按钮，打开用量弹层（分段 `Nh`/`Ph`、百分比阈值色 `Bh`/`zh`、`Compact conversation` 行 `Rh`）；数据来自会话用量快照命令 `get_session_usage`。
- 状态圆点来自会话状态模型，尺寸 `size-[7px]`、圆角 `rounded-full`。

## 2. 重建版接入方式（R7-06）

- `MessageComposer.showFooter` 区域改为渲染 `<ComposerFooter>`，不再手写旧的底栏行与重复 padding（原 `flex items-center justify-between gap-2 pt-1 pb-[5px] pr-2 pl-2` 行已删除，内边距仅由 `ComposerFooter` 根行承担）。
- 左侧 `children`：工作区按钮 `data-testid="composer-workspace-button"`（`WorkspaceSwitcherMenu` 菜单项：切工作区、`New session in <name>`、`Browse folders`、`Open folder…`，保留 `WorkspacePickerDialog` 与回退文件选择）、`Environment: Computer` 菜单、`Repository: <label>` 标签；`footerStart` 插槽保持优先（`NewSessionPage` 注入 `WorkspacePicker`）。
- 右侧依次：
  - `modelSlot`：保留 `data-testid="composer-model-button"` 与现有模型 `ComposerMenu`（加载/错误/空态/重试/设置入口）。
  - `modeSlot`：`ComposerModeMenu`（`interactive`/`plan`/`autopilot`，点击切换，传 `sessionId` 时 `persistSessionMode` 调 `set_session_mode`，失败回滚；`aria-label="Mode: <Label>"` 由调用方传入）。
  - `ComposerContextMenu`：通过 `ComposerFooter` 透传 `sessionId`，`usage`/`onRefresh` 未传时自管理调用 `get_session_usage` 并显示用量弹层与 `Compact conversation` 行。
  - 状态圆点 `data-testid="composer-status-dot"`：`busy → working`、`error → error`、否则 `idle`。
- `NewSessionPage`：用 `useSearchParams` 读取 `?workspace=<id>`，并结合 `location.state` 的 `workspaceId`/`workspacePath` 预选工作区；`listPickerWorkspaces()` 解析工作区名称与路径后用于 `create_session` 的 `cwd` 与路由 state。

## 3. 差异

- 原版底栏右组包含发送/停止与语音；重建版发送/停止仍在 composer 框内（`data-prompt-composer-trailing-actions`），`ComposerFooter` 不重复渲染。
- 原版状态圆点使用完整会话状态枚举（`answer-required`/`failed`/`interrupted`/`paused`/`working`/`loading`/`completed`/`merge-ready`/`idle`），重建版收敛为 `idle`/`working`/`error` 三态。
- 原版模型控件含 `data-fit` 自适应标签测量与模型下载进度，重建版使用 `max-w-64 truncate`，未实现下载进度。
- 原版上下文弹层含分段明细与自动阈值配色，重建版复用 `UsageSummary` 归一化多个用量字段（`get_session_usage` 快照 / `contextWindow` / flat 别名）。
- `session.compact` 命令尚未进入共享协议，`Compact conversation` 按钮保留但未绑定后端。

## 4. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts tests/slash-menu.test.ts tests/ui-controls.test.ts tests/r6-mode-context.test.ts tests/r6-workspace-sidebar.test.ts`
