# 40 — 原版视觉 QA 与共享基础部件（redo-40）

## 1. 目标与依据

本子系统只做两件事：

1. 从原版 bundle 抽取原版共享基础部件（Button / IconButton / Input / Textarea / Select / Field / Dialog / Popover / Tooltip / Menu / Badge / Avatar / Spinner / Skeleton / Tabs / Accordion / Kbd）的
   真实 class 组合与 DOM 结构，落到 `frontend/src/components/ui/`，供其余领域成员直接复用，保证原版 CSS（`frontend/src/styles/original/*.css`）直接命中。
2. 以原版截图（`github-app-no-soure/files/ui-*.png`）和原版静态 bundle（`node scripts/serve-original.mjs` + `node scripts/screenshot.mjs`）为准，
   给出逐屏对照检查清单并记录重建端正版差异。

依据文件：

- 原版 CSS（重命名后）：`frontend/src/styles/original/app-base.part1..8.css`（Tailwind v4 产物，828 KB）、`github-theme.part1..2.css`（GitHub 主题 token 与 `--surface-*` / `--shadow-*`）、`app-sidebar.css`（侧栏行圆角/批量选择）、`button-group.css` 等，共 22 个样式表（30 个文件）。
- 原版 JS chunk（`github-app-no-soure/files/github-exe-extracted/assets/`）：
  `button-KaFvIeLA.js`、`icon-button-CHW5tZGH.js`、`tooltip-C0RqIly-.js`、`input-QySnxoao.js`、`field-CMWXmDG.js`、`field-requirement-BZJSaYP5.js`、
  `dialog-CP2EMjCe.js`、`dialog-backdrop-bKv1Sglq.js`、`accordion-BKLkmnUX.js`、`avatar-DOiFi7SU.js`、`select-Djt5DwYM.js`、`button-group-C7CH_e9N.js`、
  `context-menu-8fv0nRoS.js`、`counter-label-QAYCnKqq.js`，以及 `useWebSocketTransport-B_zITPWP.js`（Popover / Skeleton / Tooltip surface 等共享实现）。
- 原版截图：`ui-ws-chat.png`（空会话 + 侧栏 + 欢迎卡片）、`ui-ws-conversation2.png`（长会话 + composer 底部条）、`ui-ws-conversation.png`、`ui-ws-test.png`、`ui-browser-test.png`。

## 2. 原版样式体系事实（避免踩坑）

| 事实 | 说明 |
|---|---|
| 样式来源 | 全部是 Tailwind v4 utility + 原版自定义语义 utility（`text-body-ui`、`leading-body-ui`、`text-body-small`、`text-caption`、`text-body-medium`、`rounded-medium`、`rounded-large`、`rounded-small`、`edge-full`、`surface-floating`、`surface-overlay`、`decision`…）。**禁止自创 token**，class 必须逐字来自原版 chunk。 |
| 主题属性 | `github-theme.part1..2.css` 的 token 只在 `html[data-visual-refresh][data-theme-source=github][data-color-mode=light|dark][data-light-theme=light|dark]` 命中。`frontend/src/stores/appStore.ts` / `settingsStore.ts` 的 `applyThemeToDocument` 负责写入，`/first-paint-theme.js` 负责首帧 `data-theme-tone`。 |
| 尺寸层级 | `text-body-medium`(14px)/`text-body-ui`(13px)/`text-body-small`(12px)/`text-caption`；控件高度 `h-7`(small)/`h-8`(medium)/`h-10`(large)；图标按钮 `size-5`(xsmall)/`size-7`(small)/`size-8`(medium)/`size-10`(large)。 |
| 圆角 | `rounded-small`(4px)/`rounded-medium`(6px)/`rounded-large`(10px 级浮层)。 |
| z-index | App CSS 定义：`z-base:0`、`z-raised:20`、`z-popup:40`、`z-dialog:50`、`z-overlay:60`、`z-context-menu:80`、`z-toast-stack:1000`、`z-landmark-ring:1100`。不要自造 z 值。 |
| 浮层表面 | Popover/Menu/Select 用 `surface-floating shadow-[var(--shadow-floating-border-medium)]`；Dialog 用 `surface-overlay shadow-[var(--shadow-floating-border-medium)]`；Tooltip emphasis 用 `bg-emphasis text-on-emphasis`。 |
| 按钮状态 | 原版用自定义 variant：`button-enabled:`、`button-muted-rest:`、`data-[disabled]`、`aria-disabled:`，全部在 `app-base.part1..8.css` 有对应规则，不要改写成 `hover:` 自创组合。 |
| spinner | `svg.app-spinner-rotate.app-spinner-rotate-box` + `g.app-spinner-rotate`，keyframes 在 App CSS。 |
| 窗口/启动 | `index.html` 的 `<output id="startup-loader" class="startup-loader">` 是全屏固定层（z-100），必须由壳层挂载时移除（`AppShell.tsx` 已做 `document.getElementById('startup-loader')?.remove()`）。 |
| 布局壳 | 原版根布局 class `app-layout-shell`（grid: `--sidebar-track-width minmax(0,1fr)`，`[data-sidebar-collapsed]` 折叠）；侧栏行 `data-sidebar-row`；内容前缩 `data-content-leading-inset`；拆分视图 `workspace-split-grid`。 |

## 3. 共享基础部件清单（`frontend/src/components/ui/`）

所有部件使用原版 class 字符串与结构，导出统一在 `components/ui/index.tsx`。表内“原版出处”指 `github-app-no-soure/files/github-exe-extracted/assets/` 下的 chunk。

| 部件 | 文件 | 原版出处 | 结构 / class 要点 |
|---|---|---|---|
| `Button` | `Button.tsx` | `button-KaFvIeLA.js` + `tooltip-C0RqIly-.js`（`So`/`To`/`Oo` cva） | `<button type data-variant data-size>` → `span[data-component=content]`（`grid grid-flow-col items-center justify-center gap-1.5 w-full` + `auto-cols-max` / truncate 时 `[grid-auto-columns:minmax(0,max-content)]`）→ `leadingVisual`/`label`/`trailingVisual`/`trailingAction`/`keyShortcut`。variant: default/primary/danger/emphasis/invisible/link；size: small/medium/large；block；truncate；disabled/focusableWhenDisabled。 |
| `IconButton` | `Spinner.tsx` | `icon-button-CHW5tZGH.js` | 同一按钮 base + `flex items-center justify-center shrink-0`；variant default/primary/danger/emphasis/invisible；size xsmall/small/medium/large；loading 时渲染 spinner。 |
| `Spinner` | `Spinner.tsx` | `icon-button-CHW5tZGH.js` 内 `D` | `span.inline-flex` + `svg`(viewBox `0 0 16 16`, `shrink-0 app-spinner-rotate app-spinner-rotate-box`) + `g.app-spinner-rotate`（底环 opacity .25 + 弧线 round linecap），`sr-only` `Loading`。 |
| `Input` / `SearchInput` | `Input.tsx` | `input-QySnxoao.js` | `rounded-medium border-control-rest border edge-full placeholder:text-control-placeholder text-default bg-default` + focus/disabled/data-invalid；size small/medium/large；leadingVisual 绝对定位（`rounded-l-medium text-muted`，左内边距 `pl-[24px]/[30px]/[34px]`），trailingVisual 右侧 `pr-1` 容器，输入右内边距 `pr-[32px]/[36px]/[40px]`。 |
| `Textarea` | `Input.tsx` | `useWebSocketTransport-B_zITPWP.js`（kickoff prompt） | `w-full resize-none rounded-medium border border-muted bg-muted px-2 py-1.5 text-body-ui leading-body-ui text-default placeholder:text-control-placeholder`。 |
| `Field` | `Field.tsx` | `field-CMWXmDG.js` + `field-requirement-BZJSaYP5.js` | `div.flex.flex-col.gap-1.5` > `label.text-body-ui.font-semibold.text-default`（optional 附加 `span.font-normal.text-muted` `(optional)`）+ 子控件 + `span.text-caption.text-danger[role=alert]` / `text-caption text-muted`。 |
| `Kbd` | `Kbd.tsx` | `tooltip-C0RqIly-.js`（`cs` cva） | variant default/menu/button/buttonSecondary/buttonDanger/tooltip；单字符 `w-4.5 px-0`（menu `w-3.5 px-0`）否则 `px-1.5`（menu `px-1`）。 |
| `Dialog` / `ConfirmDialog` | `Dialog.tsx` | `dialog-CP2EMjCe.js` + `dialog-backdrop-bKv1Sglq.js` | Portal 到 body；backdrop `fixed inset-0 z-dialog bg-[var(--background-color-overlay-backdrop)]`（`data-window-backdrop`）；surface `z-dialog transition-none outline-none rounded-large surface-overlay text-default shadow-[var(--shadow-floating-border-medium)] flex flex-col overflow-hidden` + width(small 296/medium 320/large 480/xlarge 640/xxlarge 1024) + height + position(center/left/right/bottom/fullscreen/inset)。Header `shrink-0 border-b border-muted` 内 `flex justify-between min-h-12 py-2 pr-2 pl-4.5`；body `flex-1 overflow-y-auto p-5`（small `p-4`）；footer `flex shrink-0 border-t border-muted gap-3 px-5 py-4`（默认 `justify-end`）。关闭按钮 `aria-label="Close dialog"`。 |
| `Tooltip` | `Tooltip.tsx` | `tooltip-C0RqIly-.js`（`Ss` cva） | 动效 `origin-(--transform-origin) transition-[transform,scale,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]`；emphasis: `rounded-medium bg-emphasis px-2 py-1 text-body-small text-on-emphasis text-center`；floating: `rounded-medium surface-floating px-3 py-2 text-caption text-default shadow-[var(--shadow-floating-border-small)]`；文本 `wrap-anywhere`，`max-w-64`。 |
| `Popover` | `Popover.tsx` | `useWebSocketTransport-B_zITPWP.js`（`ict`/`act`） | 位置层 `z-overlay`；表面 `text-default max-w-64 rounded-large surface-floating shadow-[var(--shadow-floating-border-medium)] p-4 relative flex flex-col gap-1` + scale/opacity 动效。 |
| `Menu` / `MenuItem` / `MenuLabel` / `MenuSeparator` | `Popover.tsx` | `button-group-C7CH_e9N.js`（`Br`/`Vr`/`oi`/`ci`） | 弹层 `rounded-large surface-floating bg-clip-padding px-1 py-2 z-context-menu`；滚动区 `group/menu-popup overflow-y-auto overscroll-contain px-0.5 py-1`；菜单项 `group group/item text-body-ui leading-body-ui rounded-medium flex min-h-7 cursor-default px-2 py-1 select-none` + variant default/accent/danger + `data-highlighted:before:*` 高亮层（`z-underlay`）；分组标题/头部 `px-2 pt-1.5 pb-1 text-caption font-medium text-muted`；分隔线 `mx-2 my-1 h-px bg-(--border-color-subtle)`。 |
| `Select` | `Select.tsx` | `select-Djt5DwYM.js` | 触发器 `rounded-medium flex min-w-36 items-center justify-between gap-2 border edge-full select-none transition-colors bg-default border-control-rest` + `hover:bg-control-hover active:bg-control-active aria-expanded:bg-control-selected-rest` + size small/medium/large；弹出列表 `rounded-large surface-floating bg-clip-padding p-1 z-context-menu`；选项 `grid grid-cols-[0.875rem_1fr] gap-x-2 rounded-medium min-h-7 px-2 py-1 text-body-ui leading-body-ui` + 选中态 `bg-control-transparent-selected`。 |
| `Badge`（CounterLabel）/ `StatusBadge` | `Badge.tsx` | `counter-label-QAYCnKqq.js` | `inline-flex items-center justify-center rounded-[20px] text-body-small font-semibold leading-none h-[18px] px-[7px]`；variant secondary/primary/accent/onEmphasis。 |
| `Avatar` | `Avatar.tsx` | `avatar-DOiFi7SU.js` | `span[data-component=Avatar].relative.inline-flex.size-(--avatar-size).items-center.justify-center.overflow-hidden.bg-muted.align-middle.font-semibold.text-default.select-none` + `rounded-full`/`rounded-small` + 内描边 `after:ring-1 after:ring-border-muted after:opacity-20`；`--avatar-size` 与 fontSize=round(min(18,max(5,size*0.45)))；首字母回退 `text-muted`。 |
| `Skeleton` / `SkeletonCircle` / `SkeletonText` | `Skeleton.tsx` | `useWebSocketTransport-B_zITPWP.js`（`JE`/`yit`/`bit`） | `animate-pulse motion-reduce:animate-none bg-skeleton`（contrast 用 `bg-neutral-muted`），shape：rounded→`rounded-small`、pill→`rounded-full`、chip→`rounded-large`；文本行最后一行 60%。 |
| `Tabs` | `Tabs.tsx` | `tabs-nav-CB2fgydc.js`（TabsNav 容器 `flex items-center gap-0.5 border-b border-muted`） | `role=tablist`，tab `relative flex h-9 items-center gap-1.5 whitespace-nowrap px-2.5 text-body-ui`，选中 `text-default font-medium` + 底部下划线 `after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-accent`。 |
| `Accordion` / `AccordionItem` | `Accordion.tsx` | `accordion-BKLkmnUX.js` | 触发器 `group rounded-small focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default`；chevron `size-4 text-muted` 展开 `rotate-90`；面板 `h-(--accordion-panel-height) flex flex-col overflow-hidden text-body-small transition-[height,opacity] duration-150 ease-out`。 |

未纳入 `components/ui`：`EmptyState` / `ErrorState` / `AlertDialog` / `ConfirmDialog` 的反馈层实现归 `components/feedback`（redo-22），本目录的 `ConfirmDialog` 只是基于原版 Dialog 的轻量导出，若与 feedback 冲突以 feedback 为准。

## 4. 原版截图基准（ui-*.png）

- `ui-ws-chat.png`（1612×1008）：左侧栏约 277px，浅灰底（`--background-color-muted` 级），顶部一行开关/搜索/前进后退图标；导航项 `New`（浅灰填充行）、`Pull requests`、`Automations`、`Customize`、`More`；分区标题 `Projects`（右侧 +）、空态文案 `No projects yet`；`Sessions`（筛选与 + 图标）、会话分组 `chinese-ghapp`、`1t-code`；底部头像 + 用户名 `YueXi` + 帮助/设置图标。
  主区：居中 GitHub 章鱼猫 mark，下方 composer 输入框占位 `Ask anything or paste a URL. Use / for commands, & sessions, # issues...`，下方工具条左侧 `Computer` `Chat`，右侧 `Default` `Interactive`；页面底部居中 `GitHub Copilot uses AI. Check for mistakes.`；右下角展示卡片（`Your 2026 had range` / `Look back on your year...` / `Get GitHub App'd` 按钮）。
- `ui-ws-conversation2.png`（1612×1008）：会话标题在顶部左侧（`查看一下 \`plugin-example\` 文件夹，帮我也制作一个 \`plugin`），右上两个图标按钮（播放/面板）；正文时间线为折叠的工具调用行（终端 icon + 标题）与 `Thought for Ns` 思考行交替，等宽字体灰字（`text-muted`）；底部 `Background 1` 胶囊；composer 边框绿色（聚焦/运行中），占位 `Steer this session...`，右侧绿色发/停按钮；最底部状态行 `model-id` 等。
- 其余三张（`ui-ws-conversation.png`、`ui-ws-test.png`、`ui-browser-test.png`）用于核对浏览器预览页与登录/测试态布局。

## 5. 逐屏对照检查清单

每项按 “布局 / 类名与 token / 文案 / 交互状态” 四栏检查；发现偏差时记录在 §6 并 @对应成员。

### 5.1 壳层与全局
- [ ] `html` 具有 `data-visual-refresh`、`data-theme-source=github`、`data-color-mode`、`data-theme-tone`、对应 `data-light-theme`/`data-dark-theme`。
- [ ] 根布局使用 `app-layout-shell`（grid 侧栏 + 主区），折叠时 `data-sidebar-collapsed`，不使用自定义 sidebar 宽度 token。
- [ ] `#startup-loader` 在应用挂载后被移除，不遮挡页面。
- [ ] 字体族为原版 `-apple-system, BlinkMacSystemFont, Segoe UI, ...`（`body` 规则在 App CSS），`body { overflow:hidden }`。
- [ ] 无 404 资源（字体 `/assets/MonaspaceNeon-*.woff2`、图标 `/icons/*`、`/app-icons/*`、`/model-icons/*`、`/mcp-icons/*`、`/connector-icons/*`）。
- [ ] 滚动条/选区/焦点环为原版样式（`focus-visible:outline-focus-default`）。

### 5.2 侧栏（对照 `ui-ws-chat.png` 左列）
- [ ] 侧栏底色/边框为原版 token（main CSS `--background-color-muted`/border tokens），宽度与截图比例一致（1600 视口约 277px）。
- [ ] 顶部栏：侧栏切换、搜索、后退、前进图标按钮，均为 `IconButton` 尺寸/间距。
- [ ] 导航项逐字：`New`、`Pull requests`、`Automations`、`Customize`、`More`；`New` 为选中/主操作行样式（浅填充圆角行）。
- [ ] 分区标题 `Projects`（+ 按钮）与空态 `No projects yet`；`Sessions`（筛选 + 新建）；会话行使用 `data-sidebar-row` 圆角 6px。
- [ ] 底部：`Avatar` + 用户名 + 帮助/设置 `IconButton`。
- [ ] 折叠态只留图标栏，无文字溢出。

### 5.3 首页 / 新会话（对照 `ui-ws-chat.png` 主区）
- [ ] 居中 GitHub mark + composer 单一输入框（圆角原版 `rounded-medium`/边框 `border-control-rest`），占位逐字 `Ask anything or paste a URL. Use / for commands, & sessions, # issues…`（末尾为 U+2026 单字符省略号，出自 `useWebSocketTransport-B_zITPWP.js`）。
- [ ] 输入框下方工具条：左 `Computer`、`Chat`；右 `Default`、`Interactive`，位于与输入框同宽的浅灰填充圆角条内（原版 `ui-ws-chat.png` 为 `bg-muted` 填充、无边框），不要画成白底带边框的独立框，也不要在空会话主区顶部出现横贯的分隔线。
- [ ] 输入框静置时无 focus 环（除用户点击聚焦外不 autofocus）。
- [ ] 已登录服务端数据下，原版右下角展示卡片（`Your 2026 had range` / `Look back on your year, revisit your favorite models, and share your results.` / `Get GitHub App'd`）应出现；属可选产品数据，无数据时可不渲染但不得自创文案。
- [ ] 底部文案逐字 `GitHub Copilot uses AI. Check for mistakes.`。
- [ ] 若出现展示卡片：标题 `Your 2026 had range`、副文案、按钮 `Get GitHub App'd` 与原版卡片圆角/阴影一致（`rounded-large surface-floating shadow-*`）。

### 5.4 会话详情与时间线（对照 `ui-ws-conversation2.png`）
- [ ] 顶栏标题左对齐、单行截断；右上播放/右侧面板图标按钮（`IconButton variant=invisible`）。
- [ ] 时间线最大宽度居中（约 440–480px 内容列），工具调用折叠行与 `Thought for Ns` 行样式来自原版 chunk（`text-muted`、等宽截断、图标 14–16px）。
- [ ] 无自创气泡/彩色背景；用户消息与助手内容布局遵循原版 Conversation 结构。
- [ ] 底部 `Background N` 胶囊（= `Badge` 形态）与 composer 固定底部，滚动区 `min-h-0 flex-1 overflow-y-auto`。
- [ ] 会话底部必须渲染 composer：占位 `Steer this session…`（U+2026）、右侧绿色圆形停止/发送按钮、底栏模型 id（如 `2b7c323c-540a-470e-b4aa-f9ed7a4173a8/deepseek-v4.1-flash-1214`）与 `Autopilot` 状态选择。
- [ ] 运行中 composer 边框为绿色（原版 focus/status token），停止按钮为绿色实心圆。

### 5.5 Composer（空会话/会话中）
- [ ] 结构：外层圆角输入容器 + 左 `+` 图标按钮 + textarea（`Textarea` 原版样式）+ 右提交/停止圆形按钮。
- [ ] 占位逐字：空会话 `Ask anything or paste a URL. Use / for commands, & sessions, # issues…`；会话中 `Steer this session…`（均为 U+2026 单字符省略号）。
- [ ] 底栏显示模型名（如 `2b7c323c-.../deepseek-v4.1-flash-1214`）与 `Autopilot` 等状态选择器，逐字来自 bundle。
- [ ] `/` 命令菜单、`@` 文件菜单使用原版 Menu/Popover 表面与项 class。
- [ ] 禁用/加载/聚焦状态齐全（`disabled:bg-control-disabled`、`data-popup-open`）。

### 5.6 Pull Requests / Issues / My Work / Inbox
- [ ] 页头标题逐字 `Pull requests` / `Issues`，操作按钮使用 `Button variant=primary|default`（原版绿色/灰色按钮配色由 CSS token 决定，不自设颜色）。
- [ ] 筛选/标签页使用 `Tabs` 或原版 segmented 控件，不使用自绘 pill 组。
- [ ] 列表行：图标 + 标题 + 元数据（`#number`、分支、状态徽章用 `Badge`）；状态徽章圆角 `rounded-[20px] h-[18px]`。
- [ ] 详情页：标题行、状态/检查区、评审线程、评论输入使用原版 `Textarea`/`Button`；空态与错误态走 feedback 组件。
- [ ] My Work / Inbox 侧栏/列表结构不偏离原版（无自创卡片网格）。

### 5.7 仓库 / 代码 / 提交
- [ ] 仓库头部（owner/repo、可见性、分支选择器 `Select`）、标签页（Code / Issues / Pull requests / Actions / …）与原版顺序/文案一致。
- [ ] 文件树高亮/悬停使用原版 `bg-control-transparent-hover` 等 token；代码查看器等宽字体、行号列。
- [ ] 提交列表/详情使用原版时间格式化与短 SHA。

### 5.8 设置
- [ ] 左侧设置导航与右侧分区布局来自原版 settings chunk；控件一律使用 `Button`/`IconButton`/`Input`/`Select`/开关（原版 switch 样式）。
- [ ] 主题切换立刻改写 `html` 属性并生效（`appearance.theme.mode` light/dark/system）。
- [ ] 无自创设置项分组标题/文案。

### 5.9 扩展 / MCP / 技能 / 连接器
- [ ] 标签页逐字 `Extensions` / `MCP Servers` / `Skills` / `Connectors`（以原版 ExtensionsView 为准）。
- [ ] 卡片/列表使用原版 `surface-*`/`rounded-large` 与图标目录（`/app-icons`、`/mcp-icons`、`/connector-icons`）。
- [ ] 搜索框使用 `SearchInput`（`Clear search` 按钮的 aria-label 与原版一致）。

### 5.10 终端 / Diff / 工作区 / 画布
- [ ] 终端字体 `--terminal-font-family`，配色取原版 xterm token；不使用亮色自定义主题。
- [ ] Diff 增删行颜色来自原版 CSS 变量（`--background-color-diffBlob-*` 系列）；行号列、hunk 头样式一致。
- [ ] 工作区右抽屉宽度/标题/关闭按钮与 Dialog `position="right"` 变体一致。
- [ ] 画布宿主背景与边框使用原版 canvas token。

### 5.11 全局浮层
- [ ] Dialog 遮罩 `--background-color-overlay-backdrop`，面板圆角 `rounded-large`，阴影 `--shadow-floating-border-medium`。
- [ ] Popover / Menu / Select 浮层 `surface-floating` + `z-overlay`/`z-context-menu`，项高亮用 `before:z-underlay` 圆角高亮。
- [ ] Tooltip 默认黑底白字 emphasis（`bg-emphasis text-on-emphasis`），出现延迟约 300ms。
- [ ] Toast 栈 `z-toast-stack`（1000），位于右下角（见 redo-22）。

## 6. 关键类名 / CSS 规则索引（供成员自查）

```text
侧栏：app-layout-shell / [data-sidebar-row] / [data-content-leading-inset] / sidebar-section
按钮：button-enabled: / button-muted-rest: / bg-button-{default,primary,danger,invisible}-{rest,hover,active,disabled} / shadow-button-default-rest
输入：border-control-rest / bg-control-rest / placeholder:text-control-placeholder / data-invalid:outline-borderColor-danger-emphasis
浮层：surface-floating / surface-overlay / shadow-[var(--shadow-floating-border-small|medium)] / z-dialog / z-overlay / z-context-menu
文本：text-body-medium / text-body-ui / leading-body-ui / text-body-small / text-caption / text-default / text-muted / text-danger / text-accent
间距：size-* / h-7|h-8|h-10 / px-2|px-3|px-4 / gap-1.5|gap-2
```

## 7. QA 过程与差异记录

### 7.1 原版基线
- 原版静态 bundle 通过 `node scripts/serve-original.mjs / 8766` 可运行，`/` 首次渲染为登录引导页（`GitHub, the fastest way from idea to done.` / `Sign in to GitHub` / `Sign in to GitHub Enterprise Cloud (*.ghe.com)` / `Sign-in opens your default browser. Authorize the app there, then return here to continue.`），说明重建端的 `/` 在未登录态应与原版登录引导一致；已登录演示数据下的壳层布局参照 `ui-ws-chat.png`。
- 原版静态页面仅设置 `data-theme-source=github`、`data-color-mode=light`、`data-light-theme=light`、`data-theme-tone=light` 即能正确着色（依赖 `github-theme.part1..2.css` 的 unlayered `[data-visual-refresh]...` 选择器与 `app-base.part*.css` 的 `:root,:host` 覆盖顺序：index.css 中 github-theme 分片在 app-base 分片之后，unlayered 规则优先于 layered 默认值）。

### 7.2 重建端 QA 观察（随成员落地持续更新）

| 日期 | 范围 | 观察 | 处理 |
|---|---|---|---|
| 2026-12-29 | 共享部件 | 原版 `--n-0/--g-11-10` 等原始调色板变量在静态 CSS 中未定义，但 main CSS 以 `var(--bgColor-*)` 等覆盖，`html` 必须带 `data-visual-refresh` + 主题属性才能生效；`appStore.ts`/`settingsStore.ts` 已写入。 | 无需改动；列入清单。 |
| 2026-12-29 | 启动加载层 | `index.html` 的 `#startup-loader` 为 `fixed inset-0 z-100` 全屏层，须在壳层挂载后移除。 | 复核 `shell/AppShell.tsx` 已 `remove()`。 |
| 2026-12-29 | 壳层 / 首页 | 截图对照 `ui-ws-chat.png`：侧栏宽度、顶部图标、导航（New/Pull requests/Automations/Customize/More）、Projects/Sessions 分区、底部头像、主区章鱼猫 + 输入框 + `GitHub Copilot uses AI. Check for mistakes.` 基本一致。差异：占位用 `...` 而非原版 U+2026 `…`；主页工具条画成白底带边框独立框（原版为浅灰填充条）；`/` 主区 y≈47 多一条横线；输入框静置带蓝色 focus 环；缺右下角 `Your 2026 had range` 卡片。 | 已 @redo-10 / @redo-23 修复（seq 402）。 |
| 2026-12-29 | `/issues` | 整页白屏，控制台 `Uncaught TypeError: Cannot read properties of undefined (reading 'startsWith')` at `features/workItems/labelColors.ts:23`；后端 `issues_list` 的 `labels` 为字符串数组 `["bug"]`，前端期望 `{name,color}` 对象。 | 已 @redo-15 / @redo-29 / @redo-38（seq 399/401）；复测 `/issues` 已正常渲染（标签胶囊/头像/未读标记）。 |
| 2026-12-29 | `/pulls` | 整页错误 `Cannot read properties of undefined (reading 'length')`（后端 `pulls_list` 同样报错）。原因：`pullRequests.ts` `summarize()` 读 `pr.comments.length`/`pr.files.length`/`pr.requestedReviewers.length`，但 `records['pull_requests']` 种子记录为另一形状（`author/headBranch/...` 无数组字段）。另启动日志 `Duplicate command registration: get_inline_review_comments` 中断该模块注册。样式：`Create pull request` 用蓝色 `bg-accent-emphasis text-white`（原版 primary 为绿色 `bg-button-primary-rest`），创建弹层为自写 `bg-black/40 shadow-lg`（应改用原版 Dialog 表面）。 | 已 @redo-14 / @redo-29 / @redo-38（seq 398/401）；redo-14 已修复（schema 归一化、`registry.has` 守卫、改用 `@/components/ui` Button primary/Dialog），复测 `/pulls` 正常（10 条、绿色 primary 按钮、列表/检查状态/标签齐全）。 |
| 2026-12-29 | `/chats`、`/inbox`、`/mywork`、`/settings`、`/extensions`、`/workspaces`、`/workflows`、`/spaces`、`/new`、`/octocat/hello-world` | 均能渲染；`/extensions`（图片素材、绿色 Add/Install）、`/settings`（左侧分区、开关/Select 使用原版样式）、`/mywork`（标签页 + 列表 + 标签胶囊）、`/workspaces`（表格）、`/workflows`（Automations 列表 + Groups）视觉接近原版。`/chats` 首次截图时机在后端离线期间显示空态，重启后端后正常；`/inbox` 截图为 `Loading…` 属同一时机问题（DOM 已含 15 条 inbox 项）。 | 无需修复（时机假象）。 |
| 2026-12-29 | `/chats/sess_001` 会话详情 | 标题/消息/时间戳可渲染；缺底部 composer（`Steer this session…`、`Background N`、模型状态行）与顶部右侧播放/面板图标按钮（原版 `ui-ws-conversation2.png` 具备）。 | 已 @redo-09（seq 433）；redo-09 已修复，复测底部 composer（`Steer this session…`、`+`、发送箭头、状态行 `sess_001/claude-sonnet-4.5 Interactive`）与右上 Run/Toggle panel 按钮齐全，DOM 含 `conversation-composer-area`/`conversation-status-area`。 |
| 2026-12-29 | 后端启动 | `failed to register commands from pullRequests.ts: Duplicate command registration: get_inline_review_comments`、`workspaces.ts: Duplicate command registration: get_workspace_changes`（部分模块未完整注册）。 | `pullRequests.ts` 已由 redo-14 用 `registry.has` 守卫修复；`get_workspace_changes` 已 @redo-11（seq 436）处理。 |

## 8. 复现 QA 的命令

```bash
# 原版参考
node scripts/serve-original.mjs / 8766
node scripts/screenshot.mjs http://127.0.0.1:8766/ orig-home.png orig-home.html 8000

# 重建端（先 npm run dev：后端 7801 + 前端 5173）
node scripts/screenshot.mjs http://127.0.0.1:5173/ rebuilt-home.png rebuilt-home.html 6000
node scripts/screenshot.mjs http://127.0.0.1:5173/chats rebuilt-chats.png rebuilt-chats.html 6000
```

对照要点：截图同尺寸（1600×1000），先看整体分栏宽度/背景色，再逐项看 §5 清单与逐字文案。

## 9. T30 部件对齐记录（2026-12-29）

对照原版 chunk 逐个核对 `frontend/src/components/ui/**`：

| 原版 chunk | 核对结论 / 修正 |
|---|---|
| `button-KaFvIeLA.js` | 变体 class（default/primary/danger/emphasis/invisible/link）、尺寸、`data-component`（leadingVisual/label/trailingVisual/trailingAction/keyShortcut）一致。 |
| `icon-button-CHW5tZGH.js` | 变体/尺寸一致；`loading` 时渲染 `Spinner` 且 `aria-busy` 与原文一致。 |
| `counter-label-QAYCnKqq.js` | `Badge` 类名一致，补充 `CounterLabel` 别名导出。 |
| `input-QySnxoao.js` | 尺寸/leading-trailing padding 一致；`SearchInput` 清除按钮改为原版 `size-6! rounded-small text-control-icon! ...` 并隐藏 WebKit 原生取消按钮。 |
| `Field-CMcWXmDG.js` | `flex flex-col gap-1.5`、label/error/hint 与 `(optional)` 一致。 |
| `tooltip-C0RqIly-.js` | motion 按 surface 分离：emphasis `duration-150 scale-90`，floating `duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] scale-95`。 |
| `select-Djt5DwYM.js` | 触发器 class 一致；弹出层改为 `min-w-(--anchor-width) max-h-[min(20rem,var(--available-height))] px-1 py-2`，选中项为 `data-[selected=true]:bg-control-transparent-selected`。 |
| `accordion-BKLkmnUX.js` | 面板 transition/height 变量与 chevron 旋转一致，保留简化受控实现。 |
| `avatar-DOiFi7SU.js` | 尺寸变量 `--avatar-size`、字号 `min(18, max(5, 0.45*size))`、首字母与边框 ring 一致。 |
| `dialog-CP2EMjCe.js` | 宽度/高度/位置变体与 header/body/footer 间距一致。 |
| `button-group-C7CH_e9N.js` | 新增 `ButtonGroup`（`data-button-group`、首尾按钮圆角与 `-ml-[var(--button-group-overlap,1px)]`）。 |
| `context-menu-8fv0nRoS.js` | 新增 `ContextMenu` / `ContextMenuItem` / `ContextMenuSeparator` / `ContextMenuLabel`，surface 与 item 类名取自原版。 |
| `windowsCustomTitlebar-C7J2bo3x.js` / `SecondaryWindowChrome-8ZCdwuAa.js` | `native.ts` 颜色计算一致；`features/window` 补齐 `SecondaryWindowChrome`。 |
