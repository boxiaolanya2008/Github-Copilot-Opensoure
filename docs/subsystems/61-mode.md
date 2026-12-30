# 61 — 对话模式切换（子系统文档）

## 1. 范围

- 前端 `frontend/src/features/composer/ComposerModeMenu.tsx`：模式按钮 + `Mode` 菜单（Interactive / Plan / Autopilot）。
- 前端 `frontend/src/features/composer/composerStrings.ts`：模式标签、描述、顺序、aria 文案、循环函数。
- 调研记录：[docs/research/61-mode.md](../research/61-mode.md)
- 依赖（只读）：`backend/src/commands/sessions.ts` 的 `set_session_mode`、`shared/src/domain/sessions.ts`、
  `frontend/src/stores/sessionStore.ts` 的 `session_mode_changed` 处理。

## 2. 模块结构

| 文件 | 职责 |
|---|---|
| `ComposerModeMenu.tsx` | 导出 `ComposerModeMenu` 组件与 `persistSessionMode(sessionId, mode)`；渲染当前模式按钮与单选菜单；可选持久化 `set_session_mode` 并在失败时回滚 |
| `composerStrings.ts` | `MODE_LABELS` / `MODE_DESCRIPTIONS` / `MODE_ORDER` / `MODE_MENU_TITLE` / `MODE_SHORTCUT_ID` / `modeAriaLabel()` / `cycleComposerMode()` / 占位符与模式色调（既有） |

## 3. 契约

### 3.1 `ComposerModeMenu`

```ts
ComposerModeMenu({
  mode: ComposerMode;              // 'interactive' | 'plan' | 'autopilot'
  modes?: ComposerMode[];          // 默认 MODE_ORDER = ['interactive', 'plan', 'autopilot']
  onModeChange: (mode: ComposerMode) => void;
  disabled?: boolean;
  className?: string;
  sessionId?: string;              // 传入则选择后持久化 set_session_mode
  persist?: boolean;               // 默认 Boolean(sessionId)；显式 false 可关闭
  align?: 'start' | 'end';         // 默认 'end'
  side?: 'top' | 'bottom';         // 默认 'top'
  onPersistError?: (error: unknown, attempted: ComposerMode, previous: ComposerMode) => void;
})
```

- 按钮：`data-testid="composer-mode-button"`、`data-mode={mode}`、`aria-label="Mode: <Label>"`（禁用时同原版可带 tooltip
  说明，组件不接受自定义 tooltip，保持 `Mode: <Label>`）、`aria-haspopup="menu"`、`aria-expanded`。
- 菜单：`ComposerMenu` portal；标题 `Mode`；每项 `role="menuitemradio"`、`aria-checked`、描述为原版 `AQt` 文案，
  当前项带 `CheckIcon`；选择后关闭菜单。
- 选择行为：`onModeChange(next)` 先同步调用（乐观更新）；若传入 `sessionId` 且 `persist !== false`，
  调用 `wsInvoke('set_session_mode', { session_id, mode })`；失败时调用 `onModeChange(previous)` 回滚，
  并触发 `onPersistError`。同模式重复选择只关闭菜单，不发命令。
- `disabled`：按钮禁用且不打开菜单（`aria-expanded` 省略）。
- 循环：`cycleComposerMode(mode, modes?)` 按 `MODE_ORDER` 取下一模式（原版 `OQt`/`xt`）；`MODE_SHORTCUT_ID` 记录原版
  快捷键 id `prompt-composer.mode.cycle`，快捷键监听不在本组件内绑定。

### 3.2 `persistSessionMode`

```ts
persistSessionMode(sessionId: string, mode: ComposerMode): Promise<SetSessionModeResponse>
```

- 后端命令：`set_session_mode`（`backend/src/commands/sessions.ts:609`）；参数 `{ session_id, mode }`，
  服务端校验 mode 非空、读取/更新会话 `currentMode` 并广播 `session_mode_changed`。
- 前端 `sessionStore.ts` 已处理 `session_mode_changed`：广播会话时 `upsertSession`，否则更新本地 `currentMode`。

## 4. 与 Composer 的对接方式（供 MessageComposer 集成）

当前 `MessageComposer.tsx` 仍内置模式按钮/菜单，行为与 `ComposerModeMenu` 一致。集成建议（由
`w6-new-session-workspace` 负责替换）：

```tsx
<ComposerModeMenu
  mode={activeMode}
  modes={MODE_ORDER}
  sessionId={sessionId}
  onModeChange={(next) => {
    if (mode === undefined) setInternalMode(next);
    onModeChange?.(next);
  }}
/>
```

- 模式影响：
  - 占位符：`resolveComposerPlaceholder(activeMode, surface, placeholder)`（Interactive `Ask anything…` /
    Plan `Plan a task…` / Autopilot `Delegate a task…`，按 surface 取 `SURFACE_PLACEHOLDERS`）。
  - 输入框色调：`composerBoxToneClass({ mode: activeMode, ... })` 使用 `--mode-interactive/plan/autopilot`。
  - 发送：调用方在 `send_message`/`create_session` 参数中带 `mode`（`sessionStore.sendMessage` 已有 `mode` 选项，
    `ChatDetailPage`/`NewSessionPage` 以本地状态传入）；`ComposerSubmitPayload.mode` 语义保持。
- 会话进行中切换：传入 `sessionId` 后，选择模式立即调用 `onModeChange` 更新界面，并异步 `set_session_mode` 持久化，
  失败自动回滚到切换前模式；服务端广播 `session_mode_changed` 会同步 `sessionStore` 中的 `session.currentMode`。
- 调用方若已有自己的会话状态存储，可不传 `sessionId`（仅受控 `onModeChange`），自行调用 `persistSessionMode`。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json` 通过。
- 手工核对：原版 `iG`/`AQt`/`r_` 文案逐字一致；`MODE_ORDER` 顺序为 interactive → plan → autopilot；
  `set_session_mode` 命令参数与后端 handler 一致。

## 6. 已知差异 / 后续

- 原版模式菜单内 Tool permissions 子菜单（Always ask / Assisted / Approve all）未实现：重建仅有设置项
  `sessions.autoApprove`，无会话级权限命令与 permissionModeStore；需要时另立任务补齐。
- 原版快捷键 `prompt-composer.mode.cycle` 的键位绑定未接入壳层快捷键系统，仅导出 `MODE_SHORTCUT_ID` 与
  `cycleComposerMode`。
- 模式图标为重建内联 SVG 近似，非原版 `icons-BkU4bVZY.js` 的 `Ii`/`$i`/`Vi` 路径。
- `MessageComposer.tsx` 仍保留内联模式按钮，待 w6-new-session-workspace 集成 `ComposerModeMenu` 后移除重复实现。
