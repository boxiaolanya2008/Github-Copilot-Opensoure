# 65 — Composer Footer（输入栏底栏子系统）

## 1. 范围

- 前端 `frontend/src/features/composer/ComposerFooter.tsx`：输入栏底部状态行，统一承载左侧工作区/环境插槽与右侧模型标签、模式控件、上下文用量指示、状态圆点。
- 调研记录：[docs/research/65-composer-footer.md](../research/65-composer-footer.md)
- 依赖（合并后可用）：
  - `frontend/src/features/composer/ComposerModeMenu.tsx`（R6-10，模式选择与 `set_session_mode` 持久化）
  - `frontend/src/features/composer/ComposerContextMenu.tsx`（R6-12，上下文圆形仪表、用量弹层与 `Compact conversation`）
- 只读依赖：`composerStrings.ts`（`joinClassNames`、`MODE_LABELS`）、`composerIcons.tsx`（`ModelChipIcon`）、`types.ts`（`ComposerMode`）。
- 数据来源：后端 `get_session_usage` / `session.compact` 等命令（R6-11）与 `w6-context-ui` 的 `useContextUsage`。

## 2. 模块结构

| 文件 | 职责 |
|---|---|
| `ComposerFooter.tsx` | 导出 `ComposerFooter`、`ComposerFooterProps`、`ComposerFooterStatus`、`ComposerFooterUsage`；渲染原版底栏行（左侧 `children` 插槽 + 右侧模型/模式/上下文/状态圆点） |

## 3. 契约

### 3.1 `ComposerFooterProps`

```ts
type ComposerFooterStatus = 'idle' | 'working' | 'error';
type ComposerFooterUsage = ContextUsageLike; // 来自 ./ComposerContextMenu

interface ComposerFooterProps {
  modelLabel: string;                       // 模型显示名，如 "DeepSeek V4.1 Flash 1214"
  reasoningLabel?: string;                  // 推理强度/后缀，如 "Low" / "High" / "Extra High"，与原版 " · 后缀" 拼接
  mode: ComposerMode;                       // 'interactive' | 'plan' | 'autopilot'
  onModeChange: (mode: ComposerMode) => void;
  usage?: ContextUsageLike | null;          // 透传给 ComposerContextMenu
  contextLoading?: boolean;                 // -> loading
  contextError?: string | null;             // -> error
  onRefreshContext?: () => void;            // -> onRefresh
  onCompact?: () => void;                   // -> onCompact
  compacting?: boolean;                     // -> compacting
  status?: ComposerFooterStatus;            // 默认 'idle'
  className?: string;                       // 追加到根行
  children?: ReactNode;                     // 左侧工作区/环境/仓库控件插槽
  modelSlot?: ReactNode;                    // 覆盖默认模型标签按钮（复用 MessageComposer 模型菜单）
  sessionId?: string;                       // 透传 ComposerModeMenu / ComposerContextMenu
  modeDisabled?: boolean;                   // 透传 ComposerModeMenu disabled
  onModelClick?: () => void;                // 默认模型按钮点击（打开调用方模型菜单）
  modelMenuOpen?: boolean;                  // 默认模型按钮 aria-expanded
}
```

### 3.2 渲染顺序与标记

- 根行：`data-testid="composer-footer"`，class `flex w-full min-w-0 items-center justify-between gap-1 pt-1 pb-[5px] pr-2 pl-2`（`+ className`）。
- 左侧：`flex min-w-0 flex-1 items-center gap-1 overflow-x-clip px-0.5 -mx-0.5`，内部为 `children`。
- 右侧：`ml-auto flex max-w-full shrink-0 items-center justify-end gap-1`，依次：
  - 模型：`modelSlot` 或默认按钮 `data-testid="composer-model-button"`、`aria-label="Model: <modelLabel>[ · reasoningLabel]"`、`ModelChipIcon`(16) + `truncate` 文本，class `h-7 rounded-medium px-2 text-body-small hover:bg-control-transparent-hover focus-visible:outline-*`；`modelLabel` 为空且无 `modelSlot` 时不渲染。
  - 模式：`<ComposerModeMenu mode onModeChange sessionId disabled={modeDisabled} align="end" side="top" />`。
  - 上下文：`<ComposerContextMenu usage loading error onRefresh onCompact compacting sessionId />`；`contextLoading`/`contextError` 不传时为 `undefined`，从而在 `usage === undefined && onRefreshContext === undefined` 时由 `ComposerContextMenu` 自管理（按 `useSessionStore.activeSessionId` 调用 `get_session_usage`）；传入任一即进入受控模式。
  - 状态圆点：`<span role="img" data-testid="composer-status-dot" data-status={status} class="size-[7px] shrink-0 rounded-full <tone>">`，`aria-label`/`title` 为 `Idle`/`Working`/`Error`。
- 状态色：`idle` → `bg-success-emphasis`；`working` → `bg-attention-emphasis animate-pulse`；`error` → `bg-danger-emphasis`。

### 3.3 接入 MessageComposer（由 R6-09 执行）

把 `MessageComposer.tsx` 现有底栏行（`{showFooter ? (...) : null}` 内的 `flex items-center justify-between ...` 行）整体替换为：

```tsx
<ComposerFooter
  modelLabel={selectedModelLabel}
  reasoningLabel={/* 可选：选中模型推理强度标签 */}
  mode={activeMode}
  onModeChange={handleModeSelect}
  usage={/* R6-12 useContextUsage(activeSessionId) 的 usage 或 null */}
  contextLoading={contextLoading}
  contextError={contextError}
  onRefreshContext={refreshContext}
  onCompact={compactSession}
  status={busy ? 'working' : error ? 'error' : 'idle'}
  sessionId={sessionId}
  onModelClick={() => setOpenMenu(openMenu === 'model' ? null : 'model')}
  modelMenuOpen={openMenu === 'model'}
>
  {/* 左侧：工作区按钮（R6-09 WorkspaceSwitcherMenu）、环境菜单、仓库标签 */}
</ComposerFooter>
```

注意：

- `ComposerFooter` 自身包含整行 `pt-1 pb-[5px] pr-2 pl-2` 内边距，不要再套外层同 padding 容器。
- 若继续使用 `MessageComposer` 现有的模型按钮/菜单（`data-testid="composer-model-button"` + `ComposerMenu`），
  可把该按钮包进 `modelSlot`，并保留 `aria-label={`Model: ${selectedModelLabel}`}`；否则直接传 `onModelClick`/`modelMenuOpen`
  让默认按钮控制已有 `ComposerMenu`。
- 模式选择也保留 `handleModeSelect`（兼容 `MessageComposer` 现有 `openMenu === 'mode'` 菜单）或改为由 `ComposerModeMenu` 接管；
  两者不要同时渲染两套模式按钮。
- `tests/r6-mode-context.test.ts` 对 `MessageComposer` 底栏块断言 `composer-model-button`、`Mode: | MODE_LABELS`、
  `composer-workspace-button|WorkspaceSwitcherMenu|DynamicWorkspacePicker`，接入时请保留这些字面标记。

### 3.4 与兄弟组件 API 对齐

- `ComposerModeMenu`（R6-10）：`{ mode, modes?, onModeChange, disabled?, className?, sessionId?, persist?, align?, side?, onPersistError? }`；
  传入 `sessionId` 时选择后调用 `wsInvoke('set_session_mode', { session_id, mode })` 并在失败时回滚。
- `ComposerContextMenu`（R6-12）：`{ usage?: ContextUsageLike|null, loading?, error?, onRefresh?, onCompact?, compacting?, sessionId?, className? }`；
  `usage` 显式传入时不再自取，`onRefresh` 显式传入时由调用方控制刷新；`onCompact` 触发 `Compact conversation` 按钮。
- `npx tsc --noEmit -p frontend/tsconfig.json`：两文件合并前仅有 `./ComposerModeMenu`、`./ComposerContextMenu` 两条缺模块错误；
  临时拷入两个兄弟组件验证时 `ComposerFooter.tsx` 自身 0 错误。

## 4. 差异与限制

- 原版底栏右组还含发送/停止按钮（`ys`），重建版发送/停止仍在 composer 框内，`ComposerFooter` 不渲染。
- 原版状态圆点使用更细的会话状态枚举（`answer-required`/`failed`/`interrupted`/`paused`/`working`/`loading`/`completed`/`merge-ready`/`idle`），
  重建按 brief 收敛为 `idle`/`working`/`error` 三态，映射由调用方完成。
- 原版模型控件的 `data-fit` 标签自适应测量（`composer-CoBxeWEg.css` `_fits_1v2cx_6`）未复刻，使用 `max-w-64 truncate`。
- 原版 Agent 选择器（`qm`/`Jm`）与环境选择器（`al`）由 `children` 插槽接入，本组件不内建。

## 5. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：仅出现依赖未合并的缺模块错误（见 §3.4）。
- 临时合并 R6-10 `ComposerModeMenu.tsx` + R6-12 `ComposerContextMenu.tsx` 后 `ComposerFooter.tsx` 类型检查通过（验证后已删除临时副本）。

## 6. R6-22 接入 `MessageComposer`（已落地）

原版依据：`assets/composer-DIv7Hazy.js` 底栏行（`flex min-w-0 items-center gap-1 pt-1 pb-[5px]` + `pr-2/pl-2`，
左侧 `startContent`、右侧 `endContent` 含模型标签、模式选择 `pg`/`mg` 与上下文用量/压缩 `Kh`/`Gh`），
`assets/Conversation-DTjFx5aJ.js` 中 `data-rich-composer-footer` 插槽，`assets/composer-CoBxeWEg.css` 底栏间距。

### 6.1 集成方式

- `MessageComposer.tsx` 的 `{showFooter ? ... : null}` 区域用 `<ComposerFooter>` 替换原手写底栏行，
  去掉外层重复的 `flex items-center justify-between gap-2 pt-1 pb-[5px] pr-2 pl-2` 与重复的模型/模式菜单按钮。
- 右侧：`modelSlot` 复用原有模型按钮 + `ComposerMenu`（保留 `data-testid="composer-model-button"`、`aria-label={`Model: ${selectedModelLabel}`}`、
  加载/错误/重试/打开设置项）；`ComposerFooter` 默认的 `ComposerModeMenu` 接管模式切换（单一模式按钮，不再重复渲染），
  传入 `mode={activeMode}`、`onModeChange={handleModeSelect}`、`sessionId`、`modeDisabled={disabled}`；
  上下文用量圆点与弹层由 `ComposerContextMenu` 渲染并透传 `sessionId`（未传 `usage`/`onRefreshContext` 时自管理，
  按 `useSessionStore.activeSessionId` 调用 `get_session_usage`）；状态圆点 `status = busy ? 'working' : error ? 'error' : 'idle'`。
- 左侧 `children`：`footerStart ??` 现有工作区按钮 + `WorkspaceSwitcherMenu`/`WorkspacePickerDialog`、环境菜单、`Repository: <label>` 控件，
  原样保留 `data-testid="composer-workspace-button"`、`Workspace: ${selectedWorkspace?.name ?? 'New session'}`、`ComposerMenu ariaLabel="Workspace"` 等字面契约。
- 模式生效：`ComposerModeMenu` 在传入 `sessionId` 时选择后调用 `wsInvoke('set_session_mode', { session_id, mode })` 并失败回滚；
  同时 `onModeChange` 通知调用方（`NewSessionPage` 把 `mode` 作为 `create_session.mode` 提交，`ChatDetailPage` 把 `mode` 传给 `sendMessage`）。
- 无障碍：`handleModeSelect`/`ComposerModeMenu` 维护模式按钮 `aria-label="Mode: <label>"`，底栏区另有 `role="status"` 隐藏实时区域播报当前模式。
- `index.tsx` 导出 `ComposerFooter`（含类型 `ComposerFooterProps`/`ComposerFooterStatus`/`ComposerFooterUsage`）、
  `ComposerModeMenu`/`persistSessionMode`、`ComposerContextMenu`/`fetchContextUsage`/`useContextUsage`/`CONTEXT_USAGE_COMMAND` 及其类型。

### 6.2 验收

- `npx tsc --noEmit -p frontend/tsconfig.json` → 退出码 0。
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts tests/slash-menu.test.ts tests/ui-controls.test.ts tests/r6-mode-context.test.ts tests/r6-workspace-sidebar.test.ts`
  → 6 files passed，89 tests passed（保留 `r6-mode-context` / `r6-workspace-sidebar` 字面断言）。
