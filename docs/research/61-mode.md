# 61 — 对话模式切换（Autopilot / Interactive / Plan）调研

> 来源（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`
> 主要切片：`composer-DIv7Hazy.js`（`pg`/`mg` 模式按钮与菜单、`Og`/`setMode`、`fg` 图标映射）、
> `useWebSocketTransport-B_zITPWP.js`（`r_` 模式顺序、`iG`/`AQt`/`jQt`/`MQt` 文案、`OQt` 循环）、
> `Conversation-DTjFx5aJ.js`、`useConversationPaneController-B2rbSLZY.js`、
> `permissionModeStore-COTkSL_y.js`、`permissionModeSync-8dJjgZwB.js`。
> 重建实现：`frontend/src/features/composer/ComposerModeMenu.tsx`、
> `frontend/src/features/composer/composerStrings.ts`、`backend/src/commands/sessions.ts`（`set_session_mode`）、
> `frontend/src/stores/sessionStore.ts`（`session_mode_changed` 处理）。

## 1. 原版模式列表

原版模式枚举与顺序在 `useWebSocketTransport-B_zITPWP.js`：

- `r_ = ['interactive', 'plan', 'autopilot']`（模式循环顺序，`OQt(e)` 返回 `r_[(indexOf(e)+1)%r_.length]`）。
- 标签 `iG`：`interactive: 'Interactive'`、`plan: 'Plan'`、`autopilot: 'Autopilot'`。
- 描述 `AQt`：`interactive: 'Step-by-step collaboration'`、`plan: 'Plan first, execute when ready'`、
  `autopilot: 'End-to-end execution without interruption'`。
- 占位符 `jQt`：`interactive: 'Ask anything…'`、`plan: 'Plan a task…'`、`autopilot: 'Delegate a task…'`；
  各 surface 占位符见 `MQt`（`home`/`chat`/`workspace`/`cloud-workspace`/`folder-workspace`）。
- 输入框边框/聚焦色按模式切换（`FQt`，`--mode-interactive` / `--mode-plan` / `--mode-autopilot`）。
- 不存在 `Interrupt` 模式：`Interrupt` 是消息/运行中断动作而非模式；模式选择器只含上述 3 项。

截图 #13/#15 中底栏的 "Autopilot" / "Interactive" 即此模式按钮：显示当前模式标签，点击弹出 `Mode` 菜单。

## 2. 原版模式按钮与菜单（`composer-DIv7Hazy.js`）

- 组件 `pg`（`fg = { interactive: Ii, plan: $i, autopilot: Vi }`）props：
  `{ mode, onModeChange, disabled, disabledTooltip, popupAlign='start', popupClassName, popupSide='bottom', sessionId, resolveAutopilotPermissionTarget }`。
- 按钮：
  - `aria-label` 为 `Mode: ${tr[mode]}`，禁用时追加 `, ${disabledTooltip}`。
  - 非禁用时带 tooltip `Mode`，禁用时 `aria-disabled="true"`。
  - 图标来自 `icons-BkU4bVZY.js`（`Ii`/`$i`/`Vi` 对应 interactive/plan/autopilot），由上下文决定是否显示图标 + 标签。
  - 快捷键 `prompt-composer.mode.cycle` 调用 `i(xt(mode), 'shortcut')`，其中 `xt` 为循环下一模式。
- 菜单（`ri`/`ci`/`ni`/`li`/`pi`/`mg`）：
  - 标题 `Mode`（`ni`）。
  - 单选组：每项 `pi` value=mode，`Title = tr[mode]`，`Description = qt[mode]`，点击后 `closeOnClick` 并以
    `onModeChange(mode, 'menu')` 回调。
  - 会话非云端时额外渲染 Tool permissions 区块：`ug` 菜单项标题 `Tool permissions`，子菜单项为
    `manual: Always ask`、`assisted: Assisted`（`hn.label`）、`allow-all: Approve all`，描述
    `Ask before running tools.` / `Run tools without asking.` 等；该区块属于权限模式（permissionModeStore），
    与模式（session mode）是独立字段。
  - `autopilot` + `manual` 权限组合时弹出提示 `Recommended permissions for Autopilot`，说明
    `Always ask rejects tool requests in Autopilot. Consider using Assisted or Approve all instead. ...`。

## 3. 原版切换与持久化（`composer-DIv7Hazy.js` `Og`）

`Og(e, t)` 返回 `{ currentMode, resolvedSessionId, setMode }`：

1. 当前模式优先级：`session.currentMode` → 工作区草稿 `draftMode` → 默认 `'interactive'`。
2. `setMode(next)`：
   - `resolvedSessionId` 存在且为真实会话：先本地 `sessions.setSessionMode(id, next)`（乐观更新），
     再发送 `tn({ type: 'set_session_mode', session_id, mode: next })`；若消息未发送成功（传输拒绝）则回滚到之前的
     `currentMode`（`Un(id, previous, !sent)`）。
   - 无会话 id（草稿/首页）或草稿会话：更新本地状态 / `draftMode`，不发送 `set_session_mode`。
3. 服务端广播 `session_mode_changed`（`{ session_id, mode, session }`），重建的
   `sessionStore.ts` 已在 `SESSION_EVENTS.modeChanged` 分支 `upsertSession` 或 `updateSessionLocal(id, { currentMode })`。

## 4. 重建差异与实现

| 原版 | 重建（R6-10） | 说明 |
|---|---|---|
| `pg` 在 `composer-DIv7Hazy.js` | `ComposerModeMenu.tsx` | props：`{ mode, modes?, onModeChange, disabled?, className?, sessionId?, persist?, align?, side?, onPersistError? }`；文案、菜单结构、单选语义对齐 |
| 模式图标 `Ii`/`$i`/`Vi` | 组件内联 SVG（气泡 / 清单 / 闪电） | 原图标模块未重建；形状为重建近似，不引入新文案 |
| 快捷键 `prompt-composer.mode.cycle` | `MODE_SHORTCUT_ID` + `cycleComposerMode()` | 导出常量与循环函数，快捷键绑定由调用方/壳层接入 |
| `set_session_mode` 乐观更新 + 回滚 | `persistSessionMode(sessionId, mode)` + 失败回滚 | 组件在传入 `sessionId`（且 `persist !== false`）时调用真实命令，失败回滚 `onModeChange(previous)` 并回调 `onPersistError` |
| 服务端 `session_mode_changed` | 后端 `SESSION_COMMANDS.setSessionMode` 已实现 | `backend/src/commands/sessions.ts:609` 校验 mode 非空、更新 `currentMode`、广播 `session_mode_changed` |
| Tool permissions 子菜单 | 未在 `ComposerModeMenu` 内实现 | 重建仅存在设置项 `sessions.autoApprove`（`manual`/`assisted`/`allow-all`），无会话级权限命令与 permissionModeStore；后续如需完整还原可在菜单内追加独立子菜单组件 |
| 模式影响输入框 | `MODE_TONES` / `composerBoxToneClass`、`resolveComposerPlaceholder` | 边框/聚焦色与占位符已按 mode 切换；`onSend` 提交数据带 `mode`（`ComposerSubmitPayload.mode`） |
| 云端会话禁用权限区块 | 无云端会话判定 | 重建暂无 `executionLocation === 'cloud'` 会话字段，始终不渲染权限区块 |

## 5. 依据文件清单

- 原版：`assets/composer-DIv7Hazy.js`、`assets/useWebSocketTransport-B_zITPWP.js`、
  `assets/Conversation-DTjFx5aJ.js`、`assets/useConversationPaneController-B2rbSLZY.js`、
  `assets/permissionModeStore-COTkSL_y.js`、`assets/permissionModeSync-8dJjgZwB.js`、
  `assets/composer-CoBxeWEg.css`、`assets/composer-extras-C8inzfFZ.css`。
- 重建：`frontend/src/features/composer/ComposerModeMenu.tsx`、`composerStrings.ts`、`ComposerMenu.tsx`、
  `MessageComposer.tsx`（只读，集成由 w6-new-session-workspace 负责）、
  `frontend/src/stores/sessionStore.ts`（只读）、`shared/src/domain/sessions.ts`（只读）、
  `backend/src/commands/sessions.ts`（只读）。
