# 65 — 输入栏底栏（Composer Footer）调研

> 来源（只读数据）：`github-app-no-soure/files/github-exe-extracted/assets/`
> 主要切片：`composer-DIv7Hazy.js`（`_g` 底栏行、`pg`/`mg` 模式按钮、`Gh`/`Kh` 用量与上下文触发器、`Fh`/`Oh`/`Rh` 用量弹层与 Compact、`Nh`/`Ph` 上下文分段、`Ch`/`Bh`/`zh` 百分比与色彩阈值、`al` 环境选择器、`ng` 沙箱状态、`qm`/`Jm` Agent 选择器）、
> `AgentDescriptionTooltip-DXLUsCfr.js`（模型触发器 `cTn` 标签拼接、`cr` provider 后缀）、
> `useWebSocketTransport-B_zITPWP.js`（模式枚举 `r_`、标签 `iG`/`Qct`、描述 `AQt`、占位符 `jQt`、推理强度标签 `Qs`/`BSe`、模型标签 `tc`/`QSe`/`pOt`）、
> `Conversation-DTjFx5aJ.js`（`data-testid="conversation-composer-area"`、滚动避让 composer 区域）、
> `sessionStatusModel-B2IFbxg5.js`（状态样式表：状态标记 `status`、`data-session-status-edge`）、
> `useConversationPaneController-B2rbSLZY.js`（会话控制器：发送/中止/恢复与 composer 的对接）、
> `useWorkspaceRemoteHostPresentation-ClE0VVjx.js`（状态圆点 `$`：`size-[7px] shrink-0 rounded-full` + `_statusDot`/`_readDot`）。
> 样式：`composer-CoBxeWEg.css`（`_box_15krb_17`/`_row_15krb_18` 内边距、`_fits_1v2cx_6` 的 `data-fit` 标签隐藏规则）、
> `composer-extras-C8inzfFZ.css`（`data-comment-composer-surface` 等）、`app-base.part*.css`（`size-[7px]`、`rounded-full`、`bg-*-emphasis`、`text-body-small`、`h-7`、`animate-pulse`）、`workspace-remote-host.css`（`_statusDot_1qu4w_8` 动画）。
> 重建实现：`frontend/src/features/composer/ComposerFooter.tsx`；
> 只读依赖：`MessageComposer.tsx`、`composerStrings.ts`、`types.ts`、`composerIcons.tsx`、`ComposerModeMenu.tsx`（R6-10）、`ComposerContextMenu.tsx`（R6-12）、`UsageSummary.tsx`（R6-12）。

## 1. 原版底栏行结构（`composer-DIv7Hazy.js` `_g`）

原版 composer 主体是组件 `_g`，按 `part` 渲染不同区域：`box`/`box-start`/`model`/`settings`/`full`。
底栏控件集合 `sn` 的拼接顺序（`t[131]`）：

- `compact`（`part === 'compact'`）：`[qt, en, nn, an, Qt]`
- 默认/完整：`[qt, Qt, en, nn, an]`

其中：

| 符号 | 原版组件 | 含义 |
|---|---|---|
| `qt` | `qm(picker)` | Agent 选择器（存在时） |
| `Qt` | `pg` | 模式选择器（`Interactive` / `Plan` / `Autopilot`） |
| `en` | `al` | 环境选择器（`showEnvironmentPicker`） |
| `nn` | `ng` | 沙箱状态（`Sandbox on/off` 等） |
| `an` | `fo` + 可选 `Jm` | 模型控件（`fo` 为模型触发器/选择器，`Jm` 为 Agent 选择器） |

完整模式下 `_g` 返回（`t[216]`）：

```js
<div className="flex w-full min-w-0 items-center gap-1 px-2 pb-2">
  <div className="flex min-w-0 flex-1 items-center overflow-x-clip px-0.5 -mx-0.5"> {addTrigger}{sn} </div>
  <div className="ml-auto flex min-w-0 items-center h-7 shrink-0 self-end pl-1 gap-2">
    {usageTrigger} {modelDownload} <div data-prompt-composer-input-actions> ... send/stop </div>
  </div>
</div>
```

- 左组：添加文件/上下文触发器 `Gt`（`data-box-start`）与 `sn` 控件（模式、环境、沙箱、模型）。
- 右组（`Sn`）：`ln` 用量/上下文触发器 `Gh`（`!we && !isShellMode` 时渲染）、模型下载进度 `fh`、输入动作 `bn`（语音、发送/停止）。
- 模式选择器在底部左侧工具栏（截图 #13/#15 的 `Autopilot` / `Interactive` 即 `pg`），模型标签与上下文指示器同在底栏一行。

重建版 `MessageComposer.tsx` 把底栏从 composer 框内拆为框下的一行
（`flex items-center justify-between gap-2 pt-1 pb-[5px] pr-2 pl-2`，左工作区/环境/仓库，右模型/模式）。
本次 `ComposerFooter` 按原版控件顺序与 class 统一该行右侧（模型 · 模式 · 上下文 · 状态圆点），左侧保留 `children` 插槽给工作区/环境控件。

## 2. 模式控件（`pg`/`mg`，与 R6-10 `ComposerModeMenu` 对齐）

- 模式顺序：`r_ = ['interactive', 'plan', 'autopilot']`（`useWebSocketTransport-B_zITPWP.js:658161`）。
- 标签：`{ interactive: 'Interactive', plan: 'Plan', autopilot: 'Autopilot' }`（`iG`/`Qct`）。
- 描述：`{ interactive: 'Step-by-step collaboration', plan: 'Plan first, execute when ready', autopilot: 'End-to-end execution without interruption' }`（`AQt`）。
- 按钮 `aria-label = "Mode: <Label>"`，菜单标题 `Mode`，单选 `role="menuitemradio"`，选中带对勾；点击后关闭菜单并回调 `onModeChange(mode, 'menu')`。
- 快捷键 `prompt-composer.mode.cycle` 循环下一模式（`xt` → `r_[(indexOf(mode)+1) % r_.length]`）。
- 原版不存在 `Interrupt` 模式；`Interrupt` 只是运行中断动作。

`ComposerFooter` 复用 `ComposerModeMenu`（`{ mode, onModeChange, sessionId?, disabled?, align='end', side='top' }`），
菜单布局、文案与持久化由该组件负责（R6-10 文档 `docs/research/61-mode.md`）。

## 3. 模型标签格式

原版模型触发器（`AgentDescriptionTooltip-DXLUsCfr.js` 中 `cTn` 的渲染段，约 31600 偏移）：

```js
Se = he(e) && !n ? Ft(t, r, i, a) : null;      // 自动档/推理后缀
Ce = Se ? `${J} · ${Se}` : J;                   // 模型显示名 · 后缀
Ee = Te ? null : or(fe || e || '', ue, ...);    // provider 名（同 provider 唯一时隐藏）
De = Ee ? `${Ce} · ${Ee}` : Ce;                 // 最终标签
```

- 模型后缀由 `tc`/`QSe`/`Ft` 生成：`trailingLabels` 用 ` · ` 连接；`tc({modelId, reasoningEffort})`
  返回 `{ base, trailingLabels: [reasoningEffort ? Qs(reasoningEffort) : null, contextTier === 'long_context' ? ZSe(...) : null] }`。
- 推理强度标签 `Qs(e)`：`BSe = { xhigh: 'Extra High' }`，其它取首字母大写（`low` → `Low`、`medium` → `Medium`、`high` → `High`、`none` → `None`）。
- 自动档标签 `ec(e)`：`$s = { efficiency: 'Standard', balance: 'High', intelligence: 'Max' }`（静态档），目录档取 `displayName`，否则 `JSe`（按 `-`/`_`/空格分词并首字母大写）。
- 原版触发器是 `rn` 按钮，内含模型图标 `on`（16px）与截断文本 `Oe`（含 ` · ` 后缀），`aria-label` 为完整 `Oe`；加载中显示 `Loading models...`，失败显示 `Models unavailable`，空列表显示 `No models available`。

重建：`modelLabel`（模型显示名，如 `DeepSeek V4.1 Flash 1214`）+ 可选 `reasoningLabel`（如 `Qwen Low` / `Low` / `High` / `Extra High`）
拼成 `${modelLabel} · ${reasoningLabel}`；按钮 `data-testid="composer-model-button"`、`aria-label="Model: <完整标签>"`，图标 `ModelChipIcon`。

## 4. 上下文/用量指示与状态圆点

原版底栏用量触发器 `Gh`（`composer-DIv7Hazy.js`，约 163309 起）：

- 位于 composer 底行右侧（`ln`），仅当 `Me` 条件成立（非 `/` 状态、有会话/用量数据）时渲染。
- 触发器为圆形按钮：`inline-flex size-7 items-center justify-center rounded-full hover:bg-control-transparent-hover`，
  内含 `dr` 圆形进度表（`value` 0–100，`size="xsmall"`，颜色按阈值 `Bh`：`>90` → `--text-color-danger`，`>75` → `--text-color-attention`，否则 `--text-color-success`）或用量图标 `Ki`。
- 无数据时 `aria-label` 为 `Session usage and context`；有数据时为 `N% of <limit> context used`。
- 弹层（`Fh`/`Oh`/`Rh`）：标题 `Usage`，`Plan`/`Session`/`Additional usage` 行、`Tokens`（输入/输出，括号内 `cached`/`reasoning`）、
  `Context` 段落（分段条 + 百分比 + 上限，分段来自 `Nh`：`System prompt`/`System tools`/`MCP tools`/`Messages`/`Free space`/`Buffer`，颜色 `bg-accent-emphasis`/`bg-done-emphasis`/`bg-sponsors-emphasis`/`bg-success-emphasis`/`bg-neutral-muted`）、
  按钮 `Compact conversation`（命令 `session.compact`）、`View usage and plan…`。
- 无会话数据文案：`Context usage not available yet.`；字段 `Ch(e)` 百分比：`e > 0 && e < 1 ? '<1%' : Math.round(e) + '%'`。

状态圆点（`useWorkspaceRemoteHostPresentation-ClE0VVjx.js` 的 `$`）：

```js
<span aria-hidden="true" className="size-[7px] shrink-0 rounded-full <colorClass> forced-colors:bg-[CanvasText]" />
```

`sessionStatusModel-B2IFbxg5.js` 定义会话状态标记 `{ answer-required, failed, interrupted, paused, working, loading, completed, merge-ready, agent-merge-updates, idle }`；
`workspace-remote-host.css` 提供 `_statusDot_1qu4w_8[data-animated=true]` 的缩放入场动画。

`ComposerFooter` 以 `status: 'idle' | 'working' | 'error'` 渲染该 `size-[7px] rounded-full` 圆点：
`idle` → `bg-success-emphasis`；`working` → `bg-attention-emphasis animate-pulse`；`error` → `bg-danger-emphasis`，
带 `data-testid="composer-status-dot"`、`data-status`、`role="img"` 与 `aria-label`/`title`（`Idle`/`Working`/`Error`）。
上下文指示与弹层复用 R6-12 `ComposerContextMenu`（圆形仪表 + 弹层 + `Compact conversation`）。

## 5. 重建实现与差异

| 原版 | 重建（R6-13） | 说明 |
|---|---|---|
| `_g` 底栏行 `flex w-full min-w-0 items-center gap-1 px-2 pb-2` | `ComposerFooter.tsx` `ROW_CLASS` | 保留 `w-full min-w-0 items-center gap-1`，采用重建 MessageComposer 的 `pt-1 pb-[5px] pr-2 pl-2` 与 composer 框衔接；`justify-between` 让左槽/右组分离 |
| 左组：`Gt` 附件触发 + `qm` Agent + `al` 环境 + `ng` 沙箱 | `children` 插槽 | 工作区/环境控件由 `MessageComposer` 通过 `children` 传入（工作区切换归 R6-09） |
| 模型控件 `fo`/`cTn` 按钮（带下拉菜单） | 默认模型标签按钮（`composer-model-button`）+ `modelSlot` 覆盖 + `onModelClick`/`modelMenuOpen` | 默认按原版格式显示 `model · reasoningLabel`；若 `MessageComposer` 需复用既有模型下拉，可传 `modelSlot` 或 `onModelClick` |
| 模式选择器 `pg` | `ComposerModeMenu`（R6-10） | props 对齐：`mode`、`onModeChange`、`sessionId?`、`disabled?`、`align="end"`、`side="top"` |
| 用量/上下文触发器 `Gh` 与弹层 `Fh`/`Oh`/`Rh` | `ComposerContextMenu`（R6-12） | 透传 `usage`、`loading`、`error`、`onRefresh`、`onCompact`、`compacting`、`sessionId` |
| 状态圆点 `$`（7px 圆点） | 内联 `span` | `idle`/`working`/`error` 三态颜色 + `animate-pulse`；原版状态枚举更细（如 `answer-required`），由调用方映射到这 3 态 |
| 发送/停止按钮在底栏右组 | 仍在 composer 框内（`MessageComposer` 既有） | 本次不改发送/停止区域；底栏只统一模型/模式/上下文/状态 |
| `data-fit` 自适应标签（`_fits_1v2cx_6`） | 未复刻 | 模型标签使用 `max-w-64 truncate`，模式标签由 `ComposerModeMenu` 截断；`data-fit` 依赖原版 `ResizeObserver` 测量逻辑，后续如需要可补 |
| 模型加载/失败/空列表文案 | 未内建 | 模型选项加载状态仍由 `MessageComposer` 负责（默认按钮只接收最终 `modelLabel`） |
| 侧栏不放上下文 | 底栏 `ComposerContextMenu` | 上下文用量统一在输入栏底栏/弹层呈现 |

## 6. 依据文件清单（已读取/核对）

- 原版 JS：`composer-DIv7Hazy.js`（`_g` 底栏行 197000–207000、`pg`/`mg` 183000–190500、`Gh`/`Kh`/`Fh`/`Oh`/`Rh` 147000–172500、`_g` 声明并 props 191000–197000、模式循环 260000 附近）、`AgentDescriptionTooltip-DXLUsCfr.js`（模型触发器 27000–32700、`cr` 18800–20800、`data-fit` 77500 附近）、`useWebSocketTransport-B_zITPWP.js`（`r_` 658161、`iG`/`AQt`/`jQt` 1326900–1328500、`Qs`/`BSe`/`tc`/`QSe`/`pOt`/`XSe` 285000–292000、`pOt` 1814300–1814600）、`Conversation-DTjFx5aJ.js`（`conversation-composer-area` 滚动避让 61000–63000、`conversation-body` 等 testid）、`sessionStatusModel-B2IFbxg5.js`（全文）、`useConversationPaneController-B2rbSLZY.js`（全文）、`useWorkspaceRemoteHostPresentation-ClE0VVjx.js`（状态圆点 `$` 与 `_statusDot`/`_readDot`）、`workspace-DSZiS3dp.js`（自动档标签 `zr`/`ec` 相关）。
- 原版 CSS：`composer-CoBxeWEg.css`（全文）、`composer-extras-C8inzfFZ.css`（全文）、`app-base.part*.css`（`_statusDot_1qu4w_8` 所在文件、`animate-pulse`、`bg-*-emphasis`、`size-[7px]`、`h-7` 等工具类）、`workspace-remote-host.css`（`_statusDot_1qu4w_8`/`_readDot_1qu4w_56`）。
- 重建（只读）：`frontend/src/features/composer/MessageComposer.tsx`、`composerStrings.ts`、`types.ts`、`composerIcons.tsx`、`useComposerModels.ts`、`useWorkspaces.ts`、`frontend/src/features/conversation/UsageSummary.tsx`、`ConversationStatusBar.tsx`。
- 兄弟组件契约（只读）：`D:/31702/github-copilot-opensoure-feat-r6-10-mode-switch/frontend/src/features/composer/ComposerModeMenu.tsx`、`D:/31702/github-copilot-opensoure-feat-r6-12-context-ui/frontend/src/features/composer/ComposerContextMenu.tsx`、`D:/31702/github-copilot-opensoure-feat-r6-11-context-usage/shared/src/domain/context.ts`。

## 7. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：仅剩 2 条预期缺模块错误（`./ComposerModeMenu`、`./ComposerContextMenu` 尚未合并到本分支），无其他错误。
- 临时拷入 R6-10 `ComposerModeMenu.tsx` 与 R6-12 `ComposerContextMenu.tsx`（仅本地验证后删除）再跑 tsc：`ComposerFooter.tsx` 0 错误（仅临时副本自身的未合并依赖 `MODE_MENU_TITLE`/`modeAriaLabel`/`USAGE_ACTION_ROW_CLASS` 报错）。
