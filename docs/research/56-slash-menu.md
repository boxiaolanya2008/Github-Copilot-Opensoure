# 56 — 斜杠命令菜单（R5-01）

本文件记录斜杠命令菜单（`/` 触发）的原版 bundle 依据、当前实现的根因分析、还原改动与验收。
对应子系统文档：`docs/subsystems/56-slash-menu.md`。

## 1. 原版依据

只读素材来自 `github-app-no-soure/files/github-exe-extracted/assets/`（压缩 JS 为单行，以下用符号名与字符偏移定位）：

| 文件 | 符号 / 偏移 | 作用 |
|---|---|---|
| `composer-DIv7Hazy.js` | `Sm`（约 122k） | 斜杠/技能/MCP 触发与菜单渲染：`menuRenderFn` 内同时渲染 `_s`、`Cm`、`As` 三个子组件；传给 `As` 的 props：`ariaLabel:"Slash command, skill, and MCP suggestions"`、`options`、`selectedIndex`、`onHighlight`、`onSelect`、`getKey`、`getOptionDisabled`、`virtualized:!0`、`accentSelected:!0`、`renderOption:xm`、`emptyState:!S&&p!==\`ready\`?null:void 0`、`footer`（会话技能状态） |
| `composer-DIv7Hazy.js` | `xm`（约 121.7k） | 选项渲染：`command` 条目 → `Ws`/`zr`，传 `name:r.command.command`、`description:r.command.disabledReason??r.command.description`、`badge:ym(r.command)`；MCP 条目 → `/${Ys(server)}` + `Js(server)` + `Connector`/`MCP`；枚举参数条目 → label/value + `argsPlaceholder` |
| `composer-DIv7Hazy.js` | `ym` / `bm` | 徽标与无障碍播报：`isSkill` → `Skill`，`isClientCommand` → `Command`，`action !== "deterministic"` → `Prompt`；`primaryText` 为 `command.command`，`trailingText` 为徽标 |
| `composer-DIv7Hazy.js` | `cm` / `lm` / `um` | 触发正则：`/^\/([^\s/]*)$/`，以及精确命令名 / 枚举参数触发；`triggerFn` 返回 `{leadOffset, matchingString, replaceableString}` |
| `composer-DIv7Hazy.js` | `pm` | 过滤排序：rank `0` 完全相等、`1` 前缀、`2` 包含、`3` 其它，按 rank 再按注册表顺序稳定排序 |
| `skill-mentions-DTq9Cg5z.js` | `zr`（约 47.3k，导出为 `Wr`=c 被 `composer` 作为 `Ws` 引入） | **斜杠选项项组件**：外层 `<span className="flex min-w-0 flex-1 items-center gap-2 text-body-small">`；名称 `<span className="shrink-0 font-semibold text-default">{prefix}{highlight}</span>`（默认前缀 `/`，已带 `/` 时去掉）；描述 `{' '}<Marquee data-typeahead-option-description className="flex-1 text-muted">`；徽标 `<span className="shrink-0 text-body-small text-muted">`；匹配高亮 `<mark className="rounded-small bg-accent-muted text-accent">`（`Rr` 函数） |
| `CopilotRefStatusProvider-DFnc2lLY.js` | `tc`/`nc`/`rc`（约 105.1k） | 弹出层常量：`tc=288`（菜单最大高度 px）、`nc=32`（行高估算 px，虚拟列表）、`rc="typeahead-menu"` |
| `CopilotRefStatusProvider-DFnc2lLY.js` | `ic`（约 105.2k，被 `composer` 作为 `As` 引入） | 弹出层容器：`role="dialog"`（无 activeDescendant 时）+ 内层 `role="listbox"` + `aria-label`；外层 `data-rich-composer-typeahead-menu`、`max-w-[calc(100vw-1rem)]`、`max-h-(--available-height)`、`gap-0`、`p-2`；滚动容器 `min-h-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden relative overflow-y-auto overscroll-contain outline-0`，`style.maxHeight` 取 `maxHeight`（斜杠菜单为 288）；`onMouseDown preventDefault` 保持编辑器焦点 |
| `CopilotRefStatusProvider-DFnc2lLY.js` | `cc` / `oc`（约 100.7k / 99.3k） | 行渲染：`role="option"`、`tabIndex=-1`、`data-typeahead-option-index`、`aria-selected`、`aria-setsize`、`aria-posinset`；行 class `relative flex w-full items-start gap-2 rounded-medium text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default px-2.5 py-1.5`；禁用 `opacity-50` |
| `CopilotRefStatusProvider-DFnc2lLY.js` | `ac` | 选中态（`accentSelected=true`）：`bg-control-transparent-hover` + `after:absolute after:top-1/2 after:-translate-y-1/2 after:-left-0.5 after:h-5 after:w-1 after:rounded-full after:bg-accent-emphasis after:content-[""]` |
| `CopilotRefStatusProvider-DFnc2lLY.js` | `ec`（约 104.2k） | 无原生滚动条的定制滚动条：`data-testid="custom-scrollbar-thumb"`，`absolute top-0 z-20 w-2 rounded-full bg-[var(--app-scrollbar-thumb-color)]`，`hover:bg-[var(--app-scrollbar-thumb-hover-color)]`，thumb 高度/位移随滚动与 ResizeObserver 更新 |
| `CopilotRefStatusProvider-DFnc2lLY.js` | `Qs` / `zs` / `Hs` | 无障碍播报：`Option N of M`，描述取 `[data-typeahead-option-description]` |
| `useWebSocketTransport-B_zITPWP.js` | `Yr`（`Run code review` 首次出现约 103k） | 命令注册项示例：`{id:"review",command:"/review",label:"Run code review",description:"Review changes in the current session. ",action:"inject_prompt",keywords:[...],arguments:{kind:"freeform",...}}`；类型化弹出层显示 `command` + `description` + `badge`，**不拼接 `label`** |
| `autocomplete-DlcKLosG.js` | `w`/`C`/`S`/`x` | 通用列表容器/项/空态/面板 class 参考：`max-h-92 w-(--anchor-width) max-w-(--available-width) rounded-large surface-floating text-default`、`scroll-py-2 overflow-y-auto overscroll-contain py-2 outline-0 max-h-[min(23rem,var(--available-height))]`、空态 `p-4 text-body-medium leading-4 text-muted`（默认 `No results found.`）、项 `flex cursor-default items-center gap-2 py-2 pr-8 pl-4 text-body-medium leading-4 ...` |

### 原版 CSS（`frontend/src/styles/original/`）

行菜单用到的 utility 均存在于原版编译 CSS，重建项目不重新生成 Tailwind，所以只能使用已存在的类：

| class | 文件:行 | 说明 |
|---|---|---|
| `px-2.5` | `app-base.part3.css:2057` | 行左右内边距 |
| `py-1.5` | `app-base.part3.css:2161` | 行上下内边距 |
| `min-h-8` | `app-base.part2.css:354` | 行最小高度（32px，对应 `nc=32`） |
| `leading-body-small` | `app-base.part3.css:3460` | `line-height: var(--leading-body-small)`（`1.6666`，`app-base.part1.css:958`） |
| `text-body-small` | `app-base.part3.css:3241` | `font-size: var(--text-body-small)`（`0.75rem`，`app-base.part1.css:945`） |
| `font-semibold` | `app-base.part3.css:3535` | 命令名加粗 |
| `bg-control-transparent-hover` | `app-base.part3.css:582` | 选中/悬停底色 |
| `max-h-92` | `app-base.part2.css:38` | 288px 上限（与 `tc=288` 一致） |
| `rounded-large` | `app-base.part2.css:4506` | 面板圆角 |
| `surface-floating` | `app-base.part1.css:1538` | 浮层表面变量 |
| `.after\:bg-accent-emphasis` / `.after\:-left-0\.5` / `.after\:content-[""]` | `app-base.part2/3/6.css` | 选中项左侧 accent 指示条 |
| `has-[[data-rich-composer-typeahead-menu]]:z-popup` | `app-base.part6.css:1236` | 输入框含弹出层时提升层级（`MessageComposer` 已保留） |
| `--app-scrollbar-thumb-color` | `app-base.part3.css:296` | 定制滚动条 thumb 颜色变量 |

原版没有“分组标题”：斜杠菜单调用 `As` 时未传 `getGroupLabel`（`group` 标题只用于其它调用方）；`emptyState` 在会话技能就绪时为 `undefined`，因此无匹配时原版不显示弹出层。

## 2. 根因分析（截图 #11）

截图 #11 的症状：`/review` 命令名与 `Run code review` 描述上下重叠、行高塌陷、选中项灰底错位、原生滚动条突兀。

1. **flex 列收缩导致行高塌陷（主因）**：旧实现把斜杠菜单项放进 `ComposerMenu` 的 `flex min-h-0 flex-1 flex-col overflow-y-auto` 容器里，每个 `ComposerMenuItem` 是 `min-h-7`（28px）且作为 flex 子项默认 `flex-shrink: 1`。斜杠命令有 50+ 条，容器 `maxHeight` 320px，全部行被压缩到 28px；而项内部是两行 `text-body-ui leading-body-ui`（行高 20px × 2 + `py-1` 8px ≈ 48px），内容溢出 28px 的行盒 → 第一行命令名与第二行描述视觉重叠。
2. **两行结构本身偏离原版**：原版 `zr` 是**单行** `flex ... items-center gap-2 text-body-small`：加粗命令名 + muted 描述 + 可选徽标（`Prompt`/`Command`/`Skill`）在同一行，行高由 `text-body-small`/`leading-body-small` 决定，36px 左右即可容纳；旧实现自造两行 `ComposerMenuItem` 结构（`text-body-ui leading-body-ui`），文字更多（`${label} — ${description}`）且与原版 DOM 不一致。
3. **选中底色错位**：旧选中底色画在 `min-h-7` 的收缩按钮上（`before:absolute before:inset-y-0`），与实际文字高度不符，看起来灰底错位；原版是行自身 `bg-control-transparent-hover` + 行左侧 `after:` 圆角 accent 条（`h-5 w-1 -left-0.5`），随行高自适应。
4. **滚动条**：旧 `ComposerMenu` 使用原生 `overflowY: auto` 滚动条；原版 typeahead 隐藏原生滚动条（`[scrollbar-width:none]` / `[&::-webkit-scrollbar]:hidden`）并绘制 `w-2` 圆角 thumb（`data-testid="custom-scrollbar-thumb"`）。
5. **文案偏差**：旧实现把 `label` 与 `description` 用 ` — ` 拼接；原版 `xm` 只显示 `command`、`description`（或 `disabledReason`）与徽标 `ym(command)`。

## 3. 改动

- 新建 `frontend/src/features/composer/SlashCommandMenu.tsx`：
  - portal 到 `document.body`，复用 `computeComposerMenuPosition`（`side="top"`, `align="start"`, `anchorWidth`），`zIndex: 80`；外层带 `data-composer-menu` 与 `data-rich-composer-typeahead-menu`，保留 inline 背景/边框/圆角/阴影 fallback。
  - 列表容器：`role="listbox"`、`aria-label="Slash command, skill, and MCP suggestions"`、`maxHeight = min(288, 可用高度)`、隐藏原生滚动条 + 定制 thumb（`data-testid="custom-scrollbar-thumb"`，`w-2 rounded-full`，颜色 `var(--app-scrollbar-thumb-color)`，随 scroll/ResizeObserver 更新，active 项自动滚入可视区）。
  - 行：`role="option"`、`aria-selected`、`data-typeahead-option-index`，class = 原版 `cc/oc` 行 class + `min-h-8`、`shrink-0`、`leading-body-small`（防收缩塌陷）；选中/悬停态 = 原版 `ac`：`bg-control-transparent-hover` + `after:` accent 条。
  - 项内容：原版 `zr` 单行结构——`shrink-0 font-semibold text-default` 的 `/` 前缀 + 命令名（匹配片段用 `mark.rounded-small.bg-accent-muted.text-accent` 高亮）、`data-typeahead-option-description` 的 `min-w-0 flex-1 truncate text-muted` 描述、可选 `shrink-0 text-body-small text-muted` 徽标。描述带 `truncate` 防止长文案撑破或换行。
  - 空态：`No results found.`（`px-2.5 py-1.5 text-body-small text-muted`，来自 `autocomplete` 默认空态文案）。
  - 键盘：组件内 document capture `keydown` 处理 `ArrowDown` / `ArrowUp`（循环）、`Enter` / `Tab`（选中当前项）、`Escape`（关闭），忽略输入法组合态与已处理事件；点击项 `onMouseDown` 阻止默认以保持输入框焦点。
- 修改 `frontend/src/features/composer/MessageComposer.tsx`：
  - `/` 触发渲染 `<SlashCommandMenu>`，数据仍来自 `filterSlashCommands(trigger.query, surface)`（不改 `slashCommands.ts`，数据由 R5-10 维护）；描述改为原版 `entry.description`；按可选元数据（`badge`/`isSkill`/`isClientCommand`/`action`）计算原版徽标 `Skill`/`Command`/`Prompt`。
  - `@`/`#`/`&` mention 菜单继续使用 `ComposerMenu` + `ComposerMenuItem`，未改动；New session/模型/环境/模式菜单、附件、拖放、粘贴、发送/停止不变。
- 未改动 `ComposerMenu.tsx`（其他菜单与既有测试不受影响）。

### 与原版/任务描述的差异（如实记录）

- 任务 brief 假设“触发符列/图标、命令名、描述各占独立行”。原版 `zr` 实际是**单行内联**：名称与描述在同一 `<span className="flex ... items-center gap-2 text-body-small">` 中，各为独立元素但水平排列；不存在左侧图标列（触发符是名称前缀 `/`），也没有分组标题。实现按原版单行还原，从结构上消除了上下两行重叠的可能，同时描述元素独立且带 `truncate`，满足 `tests/slash-menu.test.ts` 的契约。
- 原版无匹配时不显示弹出层；本实现按任务要求展示 `No results found.` 空态，不影响有匹配时的原版布局。
- 徽标依赖注册表是否提供 `action`/`isSkill`/`isClientCommand`/`badge` 字段（R5-10 合并后若提供即显示）；当前分支的 `SlashCommandDefinition` 无该字段时不显示徽标。
- 原版 `hn` 描述跑马灯（`Marquee`）未实现，改为 `truncate` 单行省略。

## 4. 验收

- `npx tsc --noEmit -p frontend/tsconfig.json`：仅剩 `frontend/src/features/conversation/toolRegistry.tsx:122-136` 的既有错误（非本任务文件）；`SlashCommandMenu.tsx` 与 `MessageComposer.tsx` 0 错误。
- `npx vitest run tests/composer-menu.test.ts tests/composer-menu-v3.test.ts tests/ui-controls.test.ts`：3 文件 54 tests 全部通过。
- 所有新增/使用的 class 均已核对存在于 `frontend/src/styles/original/*.css`（见上表；`min-h-8`/`leading-body-small`/`truncate`/`after:` 等）；未使用未生成的任意值类（外层可用高度约束由 `maxHeight` 内联与列表 `maxHeight: 288` 实现）。

## 5. R5-22 复核（R5-19 视觉 QA 的重叠项）

R5-19（`docs/research/58-visual-qa-round5.md`）在基线 `acd8f38`（R5-01 合并前）复现了斜杠菜单行重叠；R5-22 在 R5-01 已合入的基线上复核并补齐：

- R5-01 已把斜杠菜单改为单行结构（`SlashCommandMenu.tsx` 行 class 含 `min-h-8`、`shrink-0`、`leading-body-small`），R5-19 描述的两行 `ComposerMenuItem`（`min-h-7`、无 `shrink-0`）不再用于斜杠菜单。
- `ComposerMenu.tsx` 的 `ComposerMenuItem` 仍用于 `@` mention 菜单等两行项，原 class 缺少禁止收缩，长列表在 `maxHeight` 受限时会被压缩；R5-22 为其补上 `shrink-0`（`flex-shrink: 0`），使所有菜单项在 flex 列滚动容器中保持 `min-h-7`/内容高度，由滚动容器自身滚动。
- 真实浏览器复测（Edge headless 1600×1000，`docs/qa/round5/seed-round5.mjs` 种子库 + 真实后端 RPC + Vite dev server，沿用 R5-19 环境，按当前单行 DOM 测量）：
  - `/new` 输入 `/`：52 项（R5-10 后命令数变化），列表 `clientHeight=288`、`scrollHeight=1664`，行高全部 32px（= 内容 20 + `py-1.5` 12），`flex: 0 0 auto`、`min-height: 32px`，相邻行重叠 0，命令名/描述越出行盒 0。
  - 对话页 `/chats/sess_r5_tools` 输入 `/`：57 项，`clientHeight=288`、`scrollHeight=1824`，行高 32px，相邻行重叠 0，越出 0。
  - 菜单在 288px 上限内由列表容器自身 `overflow-y: auto` 滚动，窗口/滚动条/定制 thumb 行为不变。
- 验收命令：`npx tsc --noEmit -p frontend/tsconfig.json` 无输出；`npx vitest run tests/slash-menu.test.ts tests/composer-menu.test.ts tests/composer-menu-v3.test.ts tests/ui-controls.test.ts` 4 文件 71 tests 通过。
