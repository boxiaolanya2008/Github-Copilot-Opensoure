# 86 — 原版工具卡片 / 分组 / 连接线 / 流式 diff 还原基准（Original Tool UI Reference）

调研目标：为第八轮工具卡片相关任务（R8-08 分组、R8-09 连接线、R8-10 代码查看、R8-11 卡片外壳、R8-12 标题、R8-15 QA、R8-18 折叠持久化、R8-19 行 diff、R8-20 流式状态、R8-14 文案）提供逐条可核对的还原基准。只读原版 bundle 与样式，不修改组件代码。

原版路径前缀：`github-app-no-soure/files/github-exe-extracted/assets/`（下称 `assets/`）。样式副本在重建仓库 `frontend/src/styles/original/`（与原版 CSS 内容一致）。

## 1. 读过哪些文件（证据范围）

| 文件 | 大小 | 本报告从中记录的内容 |
|---|---|---|
| `assets/StartupPermissionPrompt-B3VSX06M.js` | 118,528 B | 工具卡片外壳 `mn`（导出名 `g`/`_T`）、折叠展开按钮 `un`（`y`/`MT`）、折叠面板 `Jt`（`E`/`sT`）、diff 卡片 `rr`（`l`/`xT`）、文件名/行号标签 `nr`（`u`）、原始输出按钮 `Ht`、输出 clamp 辅助 `pn`/`ne`/`m`、权限提示卡片 |
| `assets/useConversationTaskOpener-Bff7rtj7.js` | 1,664,933 B | 工具行组件与 testid（`bash-tool-call` / `edit-tool-call` / `search-tool-call` / `view-tool-call` / `generic-tool-call`）、Bash 标题 `sO`、Edit/Create 标题 `h$`/`g$`、通用工具体 `jz`、图标选择 `ZD`、元信息 `qie`/`JD`/`UD`、工具名归一化（`useWebSocketTransport` 导出）、连接线 `Jfe` 与行样式常量 `Kfe`/`qfe`、分组面板 `CO`（`Zc`/`go`）、Ht 闪烁文本、命名规范（`Ue`/`Fo` 等） |
| `assets/Conversation-DTjFx5aJ.js` | 269,263 B | 工具分组组件 `Eu`、分组头生成 `su` 与辅助 `uu`/`gu`/`hu`/`fu`/`pu`/`mu`/`lu`/`cu`/`du`/`_u`、分组子项 `Du`、工具列表 `Bu`（`Show N earlier tool calls`、行间距 8px、AnimatePresence 过渡）、思考行 `Gl` 与折叠提示、分组切分 `Jo`（见 `useConversationTaskOpener`）、`view-group`/`image-group` 等 |
| `assets/sessionDisclosure-CTf4nkfc.js` | 1,199 B | 嵌套会话展开/折叠按钮（`group-hover/ws` 显隐，`Expand nested sessions` / `Collapse nested sessions`） |
| `assets/useWebSocketTransport-B_zITPWP.js` | 3,996,615 B | 工具名归一化 `Ffe`/`Ai`（`normalizedName`/`canonicalName`/`isStandalone`）、时间解析 `a3`（导出 `Wi` = `Date.parse` → ms 或 null）、`uat`=`Xme`（输出文本非空判定 `trim().length>0`）、输出文本提取 `sa`（导出 `Eat`）、`Eq`/`ow` 等别名核对 |
| `assets/ActivityTicker-gwpex6Wx.js` | — | `xt`（导出 `C` = 原版 Duration 格式化 `Mie`）：`ms` / `1.2s` / `Xm Ys` / `Xh Ym` |
| `assets/formatBytes-CoNO5eYi.js` | — | `n`（导出 `t` = 原版 `US`）：`117 B` / `1.0 KB` / `1.0 MB` … |
| `assets/time-ago-format-1OEl4uEw.js` | — | `h`（导出 `t` = 原版 `Ng`）：`Dec 30, 2026 · 7:11 PM`（`en-US`，short month / numeric day / numeric year，hour numeric / minute 2-digit / hour12） |
| `assets/ConversationLoadingRow-DKNSjd_p.js` | 53,430 B | `ot`（导出 `K` = 原版 `hi`）：`Thought for ${N}s` |
| `assets/code-highlight-CFoHpn_e.js` | 9,093 B | 代码高亮组件：Shiki token、按 200 行分块（`contain: content-visibility auto`）、搜索高亮 `bg-attention-emphasis text-on-emphasis` / `bg-attention-muted`、`font-mono whitespace-pre`、size small/medium/large |
| `assets/diffRenderShared-CM_26_rf.js` | 2,358 B | diff 行共用 class 常量与 intraline 工具函数 |
| `assets/DiffSurfaceV4-CsyEUOfd.js` + `DiffSurfaceV4-BGsAOV3i.css` | 365,568 B / 14.7 KB | diff 表面容器 `diff-surface-v4` / `diff-viewport` / `diff-viewport-content-layer`，行 DOM：`diff-row-code` + `diff-cell-old/new/sign/text`，文件头 testid |
| `assets/DiffStat-CjerlshW.js` | — | 增删统计组件：`+N`（`text-success`）与 `-M`（`text-danger`） |
| `assets/StartupPermissionPrompt-t9wv_ozH.css`、`useConversationTaskOpener-Fs_o9AXK.css`、`conversation-task-opener.css` | — | `coordinator-event-text` 字体覆盖；`_band_` / `_sweep_` / `_copy_` 闪烁动画；`_folded_` 折叠渐隐 |
| `frontend/src/styles/original/app-base.part1..8.css` | 970,869 B | 设计令牌（圆角、边框、文本、diffBlob、surface）、工具卡片用到的 Tailwind 原子工具类与 `coordinator-event-text` 覆盖 |
| `frontend/src/styles/original/diff-viewer.css` | 24 行 | `.agent-transcript-text` 字号/行高覆盖强度 |
| `frontend/src/styles/original/diff-surface.css` | 626 行 | `.diff-row*` / `.diff-cell*` 全部规则 |

未确认项见第 11 节。

## 2. 引用的 CSS 令牌与颜色

原版工具卡片与 diff 的视觉值全部由语义令牌驱动（`app-base.part1.css` 与 `app-base.part8.css`、`github-theme.part*.css`）：

| 令牌 | 值 / 解析链 |
|---|---|
| `--radius-small` | `.25rem`（`app-base.part1.css:871`） |
| `--radius-medium` | `.5rem`（`app-base.part1.css:874`）— 工具卡片 `rounded-medium` |
| `--radius-large` | `.75rem`（`app-base.part1.css:875`）— diff 卡片底部圆角 |
| `--background-color-default` | `var(--n-0)`；GitHub 浅色 `#fff`，深色 `#010409`（`github-theme.part2.css`） |
| `--background-color-muted` | `var(--nt-1)`；浅色 `#eff2f5`，深色 `#0d1117` |
| `--border-color-muted` | `color-mix(in srgb, var(--n-5) 25%, transparent)`（`app-base.part1.css`）；GitHub 主题下 `#00000021` / `#ffffff1f` |
| `--text-color-default` | `var(--n-11)`；浅色 `#1f2328`，深色 `#f0f6fc` |
| `--text-color-muted` | `var(--nt-7, var(--n-7))`（不支持 color-mix 时）；`--fgColor-muted`（GitHub 主题） |
| `--text-color-disabled` | `var(--nt-5)` |
| `--background-color-diffBlob-addLine` | `var(--g-11-3)`；GitHub 主题 `var(--diffBlob-additionLine-bgColor)`（浅色示例 `#0ac74033`） |
| `--background-color-diffBlob-addLineHover` | `var(--g-11-4)`；GitHub 主题 `--diffBlob-additionLine-bgColor` |
| `--background-color-diffBlob-add` / `additionNum` | `var(--g-11-4)`；`--diffBlob-additionNum-bgColor`（`#3fb9504d` 等） |
| `--background-color-diffBlob-delLine` | `var(--r-11-3)`；`--diffBlob-deletionLine-bgColor`（浅色示例 `#ff808033`） |
| `--background-color-diffBlob-delLineHover` | `var(--r-11-4)` |
| `--background-color-diffBlob-del` / `deletionNum` | `var(--r-11-4)`；`--diffBlob-deletionNum-bgColor`（`#f851494d` 等） |
| `--text-color-diffBlob-addSign` | `var(--g-11-11)`；GitHub 主题 `var(--fgColor-success)` |
| `--text-color-diffBlob-delSign` | `var(--r-11-11)`；GitHub 主题 `var(--fgColor-danger)`（`#d1242f` 等） |
| `--text-color-diffBlob-lineNum` | `var(--text-color-muted)` |
| `--background-color-diffBlob-normalNum` | `var(--n-1)` |
| `--background-color-diffBlob-hunkLine` | `var(--background-color-muted)` |

注：`--g-11-3`、`--r-11-3` 等分级色阶（`g-11-*` / `r-11-*` / `n-*`）在当前抽出的 CSS 文件中没有静态定义（由主题运行时注入），因此本报告只记录到「令牌 → GitHub 主题别名 → 已知十六进制示例」层级，未确认每个主题档位的最终 RGB。

工具卡片/Diff 用到的原子类规则（均逐字来自 `app-base.part*.css`）：

```css
.rounded-medium { border-radius: var(--radius-medium) }              /* part2:4514 */
.rounded-small  { border-radius: var(--radius-small) }               /* part2:4530 */
.border-muted   { border-color: var(--border-color-muted) }          /* part2:5072 */
.bg-default     { background-color: var(--background-color-default) } /* part3:810 */
.bg-muted       { background-color: var(--background-color-muted) }   /* part3:1054 */
.bg-diffBlob-addLine { background-color: var(--background-color-diffBlob-addLine) } /* part3:902 */
.bg-diffBlob-delLine { background-color: var(--background-color-diffBlob-delLine) } /* part3:914 */
.text-diffBlob-addSign { color: var(--text-color-diffBlob-addSign) } /* part4:120 */
.text-diffBlob-delSign { color: var(--text-color-diffBlob-delSign) } /* part4:124 */
.text-disabled { color: var(--text-color-disabled) }                 /* part4:132 */
.text-muted    { color: var(--text-color-muted) }                    /* part4:240 */
```

`useConversationTaskOpener-Fs_o9AXK.css` 定义了 coordinator 事件区域的字体覆盖 `coordinator-event-text`；`conversation-task-opener.css` 定义了闪烁动画（下详）。

## 3. 工具卡片外壳（`mn` / `MT` / `sT` / `nr` / `rr`）

来源：`assets/StartupPermissionPrompt-B3VSX06M.js`。导出别名对照：`mn = g`（被 `useConversationTaskOpener` 重导出为 `_T`）、`un = y`（重导出为 `MT`）、`Jt = E`（重导出为 `sT`）、`nr = u`、`rr = l`（重导出为 `xT`）。

### 3.1 卡片容器 `mn`（工具输出卡片）

```text
div.mb-2.w-full.overflow-hidden.rounded-medium.border.border-muted.bg-default      ← 卡片外壳
├─ div.px-3[.border-b.border-muted].py-2   (inline 布局时 py-1.5)                   ← 头行（有 details 或 headerContent 时渲染）
│  └─ div.flex.justify-between.gap-3.items-start (inline: items-center)
│     ├─ div.min-w-0.flex-1 (inline: flex items-center)
│     │  ├─ headerContent（如 nr 文件名按钮）或 dl.min-w-0.space-y-2 > (dt.mb-1.text-body-small.text-muted + dd)
│     └─ div.flex.shrink-0.items-center.gap-1   （仅 renderContentActionsInHeader 且有 raw 按钮）
├─ div.relative.w-full[data-testid="tool-call-output"]                              ← 输出区（hideOutput 时不渲染）
│  ├─ div.absolute.top-2.right-3.z-10.flex.items-center.gap-1   ← 覆盖式原始输出/复制按钮（非 header 布局）
│  └─ div[data-selectable="true"].px-3.py-2 （clamped: h-auto.overflow-auto.max-h-44[.pr-24]）
│     └─ pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default[.text-danger]
└─ footer（传入的 ReactNode，如 `JD` 的 `tool-call-meta`）
```

关键细节（原版逐字 class/文案）：

- 卡片外壳：`mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`。
- 头行（无 headerContent 时自动 `dl`）：`px-3` + `border-b border-muted` + `py-2`（inline 布局用 `py-1.5`）。
- 空输出：`div.text-body-ui.leading-body-ui.text-muted`，文案参数 `emptyMessage`。
- 输出文字：`pre.min-w-0.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block`；`isError` 时 `text-danger`；clamp 时外层加 `h-auto overflow-auto`、`max-h-44`，按钮在非 header 布局时加 `pr-24`。
- 截断判定：`ne(content)` 返回 `{ text, isClamped }`，`m(a)` 取 clamp 状态；`showRawButton` 默认取 `isClamped`；`rawTitle` 有值时渲染 `Ht` 原始输出按钮（`min-w-0 truncate` 条件下）：
  - 按钮 aria-label/description：`Copy raw output`，副文案 `Copy`；禁用原因 `No raw output available`；不可用按钮还带 `aria-hidden` 的 tooltip。
  - 弹层标题：`Raw ${displayName} output`（见 `jz`：`j = \`Raw ${r} output\``）。
- `pn(e,t,n)` 在截断点把被截断的 token 行切片补回，保证不切断整行高亮（`c(t,len).find(t=>t.end>e.length)`）。

### 3.2 折叠按钮 `un`（导出 `MT`）

```text
button[aria-expanded][data-testid?]
  class="group flex w-full cursor-pointer items-center gap-2 rounded-small text-left
         text-body-ui leading-body-ui text-muted hover:text-default
         focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default [className]"
  [data-panel-open] 当 expanded
  ├─ span 图标容器 size-3.5（alignIconToFirstLine 时 mt-0.5）
  └─ children
```

- 对齐首行变体：`items-start` + 图标 `mt-0.5`；默认 `items-center`。
- 行高：`text-body-ui leading-body-ui`。

### 3.3 折叠面板 `Jt`（导出 `sT` / `kc`）

```text
div.grid.transition-[grid-template-rows].ease-[cubic-bezier(0.32,0.72,0,1)]
    style={gridTemplateRows: open ? '1fr' : '0fr', transitionDuration: openImmediately ? '0ms' : '200ms'}
  └─ div.min-h-0.overflow-hidden[+padded 时收起态 class / -mx-1 -mb-1 px-1 pb-1 pt-1 展开静置态]
       [data-collapsible-panel-clip-state="open"|"closed"] [aria-hidden] [inert]
     └─ children（仅 mounted 时渲染）
```

- 关闭后保持挂载 `200ms`（`qt = 200`，`prefers-reduced-motion` 时 0ms）再卸载；`onTransitionEnd` 检查 `propertyName === 'grid-template-rows'`。
- `openImmediately` 为真（如页面加载已展开）时跳过展开动画（`0ms`）。
- `padded` 默认 true；展开静止后加 `-mx-1 -mb-1 px-1 pb-1 pt-1`，收起中为 `pt-1`；嵌套在另一个面板内时不加 padding。

### 3.4 文件名/行号标签 `nr`

```text
span (无 onClick) / button (有 onClick)
  class="flex min-w-0 max-w-full items-center gap-1.5 text-muted" (+ 交互变体 ${$n} / 静态 ${Qn})
  ├─ 文件图标（12px，`text-muted` 或按文件名匹配 lucide）
  └─ filename + rangeLabel（如 `:12-30` 形式由 `ea(lineRange)` 生成）
```

### 3.5 diff 卡片 `rr`（导出 `xT`）

- 复用 `mn`：`headerContent = nr(filename, onClick)`，`headerLayout="inline"`，`content = hasDiff ? "diff" : ""`，`contentRenderer = _t({filePath, originalContent, newContent, sections, contextLines, hideLineNumbers:true})`，`emptyMessage` 默认 `No diff`，`renderContentActionsInHeader=true`，`showRawButton=false`，`footer`。
- 头部行：`Created <path>` / `Edited <path>` / `Deleted <path>` + `DiffStat`（`pt` 即 `ri`），见 `sr`（`Edit` 卡片）与 `rr`。
- 状态文案：加载中 `Loading diff…`；不可用 `Content unavailable`；错误 `Preview unavailable: <message>` 或 `Preview unavailable: resource read failed`；重试按钮 `Retry preview`。

## 4. 工具行、标题与图标（`useConversationTaskOpener-Bff7rtj7.js`）

### 4.1 testid 与行结构

| testid | 组件 | 结构要点 |
|---|---|---|
| `bash-tool-call` | `iO`（Bash/PowerShell 行） | `div[data-testid="bash-tool-call"][data-a11y-chat-announcement="cli-command"]`，内含 `MT`（折叠头）+ `sT`（面板）；`data-streaming` 由状态控制 |
| `view-tool-call` | `Qce`（View 文件/目录） | `data-a11y-chat-announcement="file-read"`；目录视图 `JR`/`E2`，图片视图 `$ce`，截断提示 `view-truncation-notice`（`border-t border-muted px-3 py-2 text-body-small text-muted`） |
| `edit-tool-call` | `g$`（Create/Edit） | `data-a11y-chat-announcement="file-create"` 或 `file-edit`；标题 `Create <path>` / `Edit <path>`；有内容且非失败/运行中时显示 `DiffStat`；运行中尾部 `…`（`shrink-0 text-disabled`） |
| `search-tool-call` | `bce` | `data-a11y-chat-announcement="code-search"`（失败时 `tool-call`）；标题 `Searched <pattern>`；结果 `div.flex.gap-3.whitespace-pre`，行号 `shrink-0 select-none text-right tabular-nums text-disabled`，匹配行 `text-default`，其它 `text-muted`；文件名 `truncate pr-20 text-body-small text-muted` |
| `generic-tool-call` | 通用行 | `div[data-testid="generic-tool-call"][data-a11y-chat-announcement][data-streaming]`：`MT` 头行（图标 + 标题 + 尾部 `· N images` 等）+ `sR`/`YR` 辅助文本 + `Pe` + `sT` 面板 → `jz` 工具体 |

通用工具体 `jz` 关键行为：

- `details`：有 `progressMessage`/`ahpInvocationMessage` 时追加 `{label:'Progress', value:<pre class="whitespace-pre-wrap break-all text-body-ui leading-body-ui text-muted">}`；`Program`（`run_program` 的 `code`）；参数（`rz(JSON.stringify(args,null,2), isObject)`）；`showArguments` 默认 true。
- 输出：`content = c || g || ''`；`emptyMessage` 依次为 `Running...`（运行中）/ `No error details`（失败）/ `No output`。
- 头行状态：图标按 `ZD` 区分（bash → `vh`，view → 目录图标/文件图标，show_file → `Hm`，edit → 新建/编辑图标，apply_patch → 文件图标/补丁图标，search → `wh`，skill → `Km`，task/read_agent → 代理类型图标）；图标均 `size-12`/`text-muted`（错误用 `Ah size:12 text-danger`）。
- 元信息：`JD` 渲染 `UD({items, testId:"tool-call-meta"})`。

### 4.2 标题生成规则（观察到的原版行为）

- 工具名归一化：`Ffe`/`Ai`（`useWebSocketTransport` 导出），`normalizedName = trim().toLowerCase()`，`canonicalName` 将 `project_memory_set` 等别名归一；`isStandalone` 集合决定是否作为独立工具行。
- Bash/PowerShell（`sO`）：`displayLabel = capitalize(arguments.description?.trim() || 'Bash')`，`command` 为 `arguments.command` 首行；标题 `x = displayLabel ? \`${displayLabel}: ${commandSummary}\` : displayLabel`（`commandSummary` 截断）；运行中/后台任务用闪烁文本 `Ht`。
- Edit/Create（`h$`/`g$`）：`isCreate` 时动词 `Create`、`data-a11y-chat-announcement=file-create`，否则 `Edit` / `file-edit`；标题 `Create <displayPath>` 或 `Edit <displayPath>`，`displayPath` 由 `Uc(filePath, workspacePath, {leadingSlash:false})` 计算。
- Search：固定前缀 `Searched` + `pattern`（无匹配时 `pattern missing`）。
- View：按 `D2` 计算文件名/显示路径；目录/文件图标区分。
- 通用工具：`displayName = Fo(toolName)`（字符串原样或归一化后可读名，`Name: summary` 形式来自后端 `derivedDisplayResult`/参数摘要，参考 `Hj`：`google_workspace` 产 `Create file: <name>`、`image_generation` 取 `prompt`、`web_search` 取 `query`、`web_fetch` 取 `url`，其它取首个字符串参数 `${key}: ${value}`）。
- 分组头标题见第 5 节。

### 4.3 元信息行 `qie` / `UD`（`tool-call-meta`）

`qie(toolCall, output, timing, storedOutputByteLength)` 按顺序生成条目：

| 条目 label | 生成条件 | 值格式 |
|---|---|---|
| `Started` | `startedAt`（或 `timing.startedAt`）可解析 | `Ng(date)` → `Dec 30, 2026 · 7:11 PM`（`time-ago-format` 的 `h`：`Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric'})` + `' · '` + `{hour:'numeric', minute:'2-digit', hour12:true}`；无效值 `Invalid Date · Invalid Date`） |
| `Duration` | 已结束（`completedAt` 存在或 `status !== 'running'`）且起止可解析且 `end >= start` | `Mie(end - start)` = `ActivityTicker` 的 `xt`：`<1000` → `Math.round(ms) + 'ms'`；`<60000` → 以 100ms 取整 `(Math.round(ms/100)/10).toFixed(1) + 's'`（≥600 记作 `1m 0s`）；`<3600000` → `Xm Ys`；否则 `Xh Ym` |
| `Stored output` | 传入 `storedOutputByteLength` | `US(bytes)` |
| `Output` | 未传 stored 且输出文本非空（`Fu(output)`，`uat`=`Xme`: `trim().length > 0`） | `US(new TextEncoder().encode(output).length)` |
| `Sandbox` | `ranOutsideSandbox` → `Ran outside sandbox`；否则 `WD(e.sandboxed)` → `Enforced` / `Not enforced`（`sandboxed===undefined` 不显示） |

字节格式 `US`（`formatBytes`）：

```js
if (n < 1024) return `${n} B`;          // 117 → "117 B"
// 依次 KB/MB/GB/TB，保留 1 位小数（wholeKilobytes 且第一级时取整）
// 1024 → "1.0 KB"
```

渲染 `UD`：

```text
dl[data-testid="tool-call-meta"][data-agent-transcript-ancillary]
  class="flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted"
  └─ div.flex.min-w-0.items-baseline.gap-1
     ├─ dt.shrink-0.text-muted  → label
     └─ dd.min-w-0.break-words.text-default → value
```

`tool-call-meta` 是 `mn` 卡片的 `footer`，因此位于输出区底部、与内容以 `border-t border-muted` 分隔。`Sandbox` 行位于单独的 `sandbox-evidence`。

### 4.4 输出与流式/延迟输出

- `sO` 支持 `deferredToolOutput`（`{content:{prefixComplete, suffix, decodedByteLength}}`）与 `toolCall.deferredToolOutput`；`prefixComplete` 为假时输出以 partial 形式增量追加。
- `outputChunks` 合并函数 `nO(result, outputChunks)`：按 `stream`/`output` 分组拼接，切换分组时补换行并加 `[stream] `/`[output] ` 前缀。
- 运行中输出使用 `Cb(_, h)` 计时文本与 `Ht` 闪烁；`sO` 还解析输出中的 shell 元数据正则 `VD`（`HD` 清理 ANSI/控制序列）。
- 单条 Bash 输出卡片：`oO`，外层 `w-full overflow-hidden rounded-medium border border-muted bg-default`（flush 时 `w-full` 无边框），内容 `px-3 py-2`（flush `py-2`），空输出 `aO = 'No output'`。

## 5. 工具分组、分组头与折叠（`Conversation-DTjFx5aJ.js`）

### 5.1 分组切分

- 分组由 `useConversationTaskOpener` 的 `Jo(sessionId, toolCallIds, ...)` 计算，产出数组元素 `kind: 'single' | 'tool-group' | 'view-group' | 'image-group' | 'image-generation-group' | 'office-file-group' | 'reasoning' | 'session-notification'`。
- `tool-group` 的 id 形式：`tool-group:${C5(firstId)}`、`priority-tool-group:${...}`、`scheduled-task-tool-group:${...}`（`variant` 为 `priorities` / `scheduled-tasks` / 默认）。
- 连续 tool call 数量不足 2（或含 reasoning 时 <2）时拆成 `single`。
- `Bu`（工具调用列表）对首屏最多显示 50 条（`Fo(..., 50, 20)`），隐藏时渲染：

```text
button[data-testid="tool-call-list-show-earlier"][type=button]
  class="group mb-2 flex w-full cursor-pointer items-center gap-2 rounded-small text-left
         text-body-ui leading-body-ui text-muted transition-colors hover:text-default
         focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
  children: <History icon size=12> + <span>Show {N} earlier tool calls</span>
```

点击后累计 `me.current = N`，焦点移到新显示的第一个可聚焦元素；无法聚焦时 aria 公告 `Showing ${N} earlier tool calls`。

列表容器：`div.flex.flex-col`，`data-testid="tool-call-list"`（仅一个 explore 代理时为 `"explore"`），`data-grouped-leading-reasoning=""`（存在分组前导思考时）。每行：

```text
div[data-testid="tool-call-list-item"][data-tool-call-list-item-key=<id>][data-a11y-announcement-id]
  style="margin-bottom: 8px"（最后一行 0）
  motion：initial opacity 0 / y 6（流式时不位移）；animate height auto, opacity 1, y 0；transition 0.2s cubic-bezier(.16,1,.3,1)；流式退出 0.12s
```

### 5.2 分组组件 `Eu`

```text
div[data-testid="tool-call-group"][data-grouped-reasoning]   ← 由 CO 面板承载（见 5.4）
  trigger（头部按钮，class `flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default`）
    ├─ span.min-w-0.truncate
    │   ├─ [运行中: 闪烁 Ht span.min-w-0.truncate duration=2 onlyWhenVisible] 或 静态 span
    │   │   文本：分组头（见 5.3），运行中为 shimmer
    │   └─ session-notification 计数：span.text-disabled ` (${y} notification|notifications)`
    └─ DiffStat（insertions/deletions 聚合；`size="ui"` → `inline-flex items-center gap-1 whitespace-nowrap text-body-ui leading-body-ui`，`+N` 为 `text-success`，`-M` 为 `text-danger`）
  children（面板内，open 或 reasoning/session-notification 时渲染）：
    └─ 每项：div[data-a11y-chat-announcement-copy]（motion.div, 0.2s）
         ├─ reasoning → `Gl` 思考行
         ├─ session-notification → 通知行
         ├─ view-group → `vo` 包裹 `yu`
         └─ single / tool-group / image-group … → `vs` / `Eu` / … 递归
```

状态图标 `qi`（占位 spinner/check 指示）：`size-3.5 shrink-0`，`data-testid="tool-call-group-status-icon"`；`priorities` 变体用 `Ln size:14 text-muted`，`scheduled-tasks` 用 `jn size:14 text-muted`。

无工具时（仅通知）：`Session idle`。通知计数条件：`y > 0`。

聚合增删统计（`Eu`）：遍历非 `failed` 成员，`k += L(member).insertions`、`A += L(member).deletions`，交给 `ri`（DiffStat）显示为绿色 `+k` / 红色 `-A`。`priorities`/`scheduled-tasks` 变体不显示统计。

### 5.3 分组头文案（逐字，`su` 与辅助函数）

`su({summary, memberCount, isRunning})` 逻辑：

1. **含 bash 命令**（`summary.bashCommands.length > 0`）：
   - 标题 `t = capitalize(first bash description?.trim())`，无描述时为 `` `Ran ${mu(command)}` ``。
   - `mu(e)`：取 `Ps(e)`（命令单行化）后按换行取首行、`trim()`；长度 ≤ 60 原样，否则 `slice(0,60) + '…'`。
   - `i = Math.max(0, memberCount - 1)`：
     - `i === 0`：`<t>`
     - 否则：`` `${t} and ${i} other tool call${i === 1 ? '' : 's'}` ``
2. **非 bash**：`e = uu(summary)` 展开文本/节点条目。
   - 空：`` `Used ${max(memberCount,0)} ${memberCount === 1 ? 'tool' : 'tools'}` ``
   - ≤ 4 项：`gu(e)` 以 `", "`、末两项 `" and "`（两项时）/ `", and "`（>2 项时）连接：`A, B and C` / `A, B, and C`。
   - > 4 项：前 4 项用 `", "` 连接，尾部 `d = ", and ${o} other tool${o === 1 ? '' : 's'}"`（`o = e.length - 4`）。
3. 运行中（`isRunning`）整段用 `Ht` 包裹（`min-w-0 truncate`，`duration: 2`，`onlyWhenVisible`）做 shimmer 扫光；静态时直接返回 `span` 文本。

`uu(e)` → `Ge(e)` 把摘要归类为四种条目：`files`（`fu(verb, paths, unit)` → `Edit a.ts and b.ts` / `Edit a, b, and N more files`）、`count`（`du(verb, meta)` → `verb <span.text-disabled>meta</span>`）、`text`、`names`（逗号连接）。

因此截图 #20 的 `List dir: workspace root and 4 other tool calls` 属于非 bash 分支：第一个条目 `text = "List dir: workspace root"`，加上 `and 4 other tool calls`；末尾的 `+11` 是该分组所有成员 diff insertions 汇总（绿色 `text-success`）。`+N` 只统计新增（`insertions`），`-M` 才统计删除。

### 5.4 分组面板 `CO`（导出 `Zc`，即 Conversation 里的 `go`）

```text
div[data-testid=<传入，如 tool-call-group>][data-grouped-reasoning=<...>][className]
  └─ qw（Accordion/Disclosure, multiple=false, value=[open?'streaming-activity':...]）
     └─ Gw（上下文）
        ├─ 触发区 Jw：Yw(trigger) + 可选 trailing（`flex items-center gap-1`）
        └─ 内容区 Ww → ES（滚动容器）→ div.flex.flex-col.gap-2
             外层 class = `max-h-[min(40vh,14rem)] ml-[6.5px] border-l border-muted pt-2 pl-4`
```

- 内容区左侧竖线：`ml-[6.5px] border-l border-muted pt-2 pl-4`（即左边距 6.5px 处的 1px `--border-color-muted` 竖线，再内缩 16px 内容）。
- 滚动最大高度 `max-h-[min(40vh,14rem)]`，`pinBottom` 时自动滚动到底部；`scrollEnabled=false` 时禁用滚动（工具分组用）。
- 折叠动画复用 `Jt`（200ms grid-template-rows），`overflowVisibleWhenOpen`，`keepMounted` 控制是否保活。

### 5.5 思考行 `Gl`（`assistant-reasoning-progress`）

```text
div[data-testid="assistant-reasoning-progress"][data-a11y-chat-announcement="reasoning"][data-a11y-announcement-id][data-a11y-chat-announcement-copy][data-streaming]
├─ jc（= MT/披露按钮，icon = Nn 12px `text-muted`，data-testid="assistant-reasoning-toggle"）
│   children:
│     运行中 → Ht 闪烁 span.shrink-0 `Thinking`
│     已结束 → span.min-w-0.truncate `Thought for ${N}s`
│     折叠且未读时附加：
│       · 折叠摘要（`la(text)` 截断）：`·`（span.shrink-0.text-disabled）+ `kr`（text-disabled，单行渐隐）
│       · 展开提示（展开后 5 秒才出现，`setTimeout 5000`，且 `hasExpandedReasoning` 未标记者）：
│         `·` + `<span.shrink-0.text-disabled>{S} to expand</span>`，S 为 i18n `conversation.reasoning.toggle`
└─ kc（= Jt 折叠面板，open = !isCollapsed，padded=false）
    └─ div.pb-1.5[data-testid="assistant-reasoning-body"][data-selectable="true"]
       └─ div.ml-[6.5px].border-l.border-muted.pl-4          ← 左侧连接线
          └─ 思考正文（markdown，streaming = isActive）
```

- `ot(startedAt, completedAt)`（导出 `K`）：`` `Thought for ${startedAt === null || completedAt === null || completedAt <= startedAt ? 1 : Math.max(1, Math.floor((completedAt - startedAt) / 1000))}s` ``。
- 运行中固定 `Thinking`（闪烁），完成后变为 `Thought for Ns`。
- 空文本（`reasoningText?.trim().length === 0`）整个组件返回 `null`。
- `data-streaming` 仅在 `isActive` 时有定义（`r || undefined`）。

### 5.6 连接线原语（`useConversationTaskOpener-Bff7rtj7.js`，导出名 `rr` 即 `Jfe`）

```js
var Wfe = 6, Gfe = 7;
function Jfe(topInset, bottomInset, topOffset) {
  return <span aria-hidden className="pointer-events-none absolute left-[6.5px] w-px border-l border-muted"
          style={{ top: topInset ? 6 : (topOffset === undefined ? 0 : `calc(-1 * ${topOffset})`), bottom: bottomInset ? 7 : 0 }} />;
}
```

配套「活动列表行」常量（同文件）：

- `Kfe = "relative flex h-[26px] min-w-0 items-center gap-2 pr-1.5 pl-5.5 text-muted"`（静态行）
- `qfe = "relative flex h-[26px] w-full min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent pr-1.5 pl-5.5 text-left text-body-medium leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"`（可点击行）
- `N3 = "pointer-events-none absolute h-[22px] rounded-[6px] bg-control-transparent-hover"`（hover 背景块）
- `Hfe}`/`Ufe`：折叠 chevron `inline-block size-3 align-middle` + `rotate-90`（220ms）；默认 `opacity-0 group-hover/line:opacity-100 group-focus-visible/line:opacity-100`，`Ufe` 外层 `block h-5 shrink-0 leading-body-ui text-disabled`。
- 状态图标 `M3`：`flex size-3.5 shrink-0 items-center justify-center`，`running → text-accent`，`failed → text-danger`，`denied → text-attention`，其它 `text-disabled`。
- 拐角连接线（工具头部/子步骤）：`<span aria-hidden className="pointer-events-none absolute -top-px bottom-1/2 left-[7.5px] w-2.5 translate-y-px rounded-bl-[6px] border-b border-l border-muted" />`（圆角 6px 的 L 形拐角）。
- 其它左侧缩进竖线模式：`ml-[6.5px] border-l border-muted pl-4`（思考体/工具面板/分支历史），`ml-[6.5px] flex flex-col gap-2 border-l border-muted pt-2 pl-4`（子面板）。

## 6. 分组/工具折叠与流式行为

- **默认展开策略**（`Eu`）：`Go({shouldOpen:false, forceOpen:C, isLast:i})`：`C = r.some(item => item.kind === 'reasoning' && !(isReasoningCollapsed?.(id) ?? f))`，即存在未折叠思考时强制展开分组；否则默认关闭，点击头行切换。
- **流式期间展开**（`Bu`）：`oe = q.active`（active 由「最后一行且响应进行中」或存在 running 成员/reasoning 决定）；`onClickCapture` 拦截 `[data-disclosure-row-button]` 点击实现手风琴式互斥展开。
- **工具运行中**：图标 spinner（`qi`），标题闪烁（`Ht`/`Tot`：CSS 变量 `--text-shimmer-duration`、`--text-shimmer-time-scale`、`--text-shimmer-spread`、`--text-shimmer-travel`，`onlyWhenVisible` 用 IntersectionObserver，`duration:2`，`spread` 按字数 ×2，最小 24px）。`conversation-task-opener.css` 的 `_sweep_` / `_copy_` 动画：mask 渐变 `linear-gradient(90deg,#0000,#000 50%,#0000)`，`mask-size: var(--shimmer-width) 100%`，`@keyframes _rail-sweep_` 从 `translateX(-var(--shimmer-width))` 到 `translate(100%)`，64% 处到位；`prefers-reduced-motion: reduce` 时 `._band_` 直接 `display:none`。
- **消息流式折叠渐隐**：`._folded_3xq15_5 { position:relative; overflow:clip; mask-image: linear-gradient(#000 calc(100% - 1.5lh), #0000) }`，用于超长消息折叠。
- **延迟卸载**：`Jt` 关闭后 200ms 移除（reduced motion 0ms）；`AnimatePresence initial=false` 用于工具行进出。
- **思考折叠状态**：`P[e] ?? defaultCollapsed`（`conversation.reasoning.collapsed` 默认折叠）；`onReasoningCollapsedChange` 由上层持久化。

## 7. 代码高亮（`code-highlight-CFoHpn_e.js`）

- 容器基类：`font-mono whitespace-pre`；size 变体：`small → text-body-small leading-body-small`，`medium → text-code-block leading-code-block`，`large → text-body-medium leading-body-medium`（默认 `medium`）。
- 搜索命中：`rounded-[2px]` + 当前命中 `bg-attention-emphasis text-on-emphasis`，其它 `bg-attention-muted`。
- 行分块：每 200 行一个 `<span data-code-chunk>`，`display:block; content-visibility:auto; contain-intrinsic-size:${maxWidth}ch ${lineCount}lh`；tab 按 4 列展开计算宽度（`x = 4`）。
- 延迟高亮：`useDeferredValue` + `retainPreviousTokens`；`status === 'pending'` 时容器带 `data-highlighting="true"`；支持 `skipOffscreenLines`、`searchMatches`、`linkifyUrls`、GitHub 引用。
- 与卡片的关系：Bash 输出/View 内容使用该高亮组件，但工具卡片内的外层 `pre` 由 `mn` 提供 `whitespace-pre-wrap break-all`；View 代码卡片走 `hideLineNumbers` / 行号由 `diffRenderShared` 常量渲染。

## 8. diff 渲染

### 8.1 `diffRenderShared-CM_26_rf.js`

导出常量与函数（逐字）：

文件末导出表：`export{o as a,l as c,f as d,n as f,a as i,u as l,s as n,c as o,t as p,r,d as s,i as t,p as u}`。

| 原变量 → 导出名 | 值/行为 |
|---|---|
| `r` → `r` | `flex h-full min-w-0 w-full items-center font-mono text-[12px] leading-[20px]`（整行） |
| `i` → `t` | `flex h-full w-10 shrink-0 items-center justify-end pr-1 text-right select-none`（行号，宽 40px） |
| `t` → `p` | `flex h-full w-4 shrink-0 items-center justify-center text-center select-none`（sign 列，宽 16px） |
| `o` → `a` | `h-full min-w-max flex-1 whitespace-pre text-default cursor-text leading-[20px]`（文本） |
| `s` → `n` | `{ display:'inline', whiteSpace:'pre' }`（intraline span） |
| `u` → `l` | sign 字符：`+` / `-` / 空格 |
| `d` → `s` | `signClass`: add → `text-diffBlob-addSign`，del → `text-diffBlob-delSign`，其它 `text-muted`；`lineClass`: add → `bg-diffBlob-addLine`（交互加 `hover:bg-diffBlob-addLineHover`），del → `bg-diffBlob-delLine`（`hover:bg-diffBlob-delLineHover`），其它 `bg-default`（交互 `hover:bg-muted`）；`lineNumberClass` 同 sign；`accentBarClass`: add → `bg-diffBlob-additionNum`，del → `bg-diffBlob-deletionNum`，其它 null |
| `p` → `u` | `var(--diff-intralineWord-fgColor${suffix ? ', ' + suffix : ''})` |
| `f` → `d` | intraline flag：`t & 1 → italic`，`t & 2 → fontWeight 700`，`t & 4 → textDecorationLine underline` |
| `t` → `p`（token 合并） | 合并相邻同色同样式同 intralineOp 的 token |
| `c` → `o` | 按 intralineOp 边界把行文本切成段（空文本返回 `[{content:' '}]`） |
| `l` → `c` | 按 intralineOp 把 token 聚组 |

### 8.2 `DiffSurfaceV4-CsyEUOfd.js` + `DiffSurfaceV4-BGsAOV3i.css` / `diff-surface.css`

- 容器 testid：`diff-surface-v4` → `diff-viewport` → `diff-viewport-content-layer`；sticky 文件头 `diff-sticky-file-header`，头部内含 `diff-file-header-*`（path-slot、title、toggle、diffstat、file-icon、inline-actions、left/right-slot、reviewed 等）。
- 行 DOM（默认 unified 模式）：

```text
div.diff-row.diff-row-code.diff-row-{add|del|ctx|hunk|selected}[.diff-row-split][.diff-row-card...]
  style: --diff-viewport-width 等
  ├─ div.diff-cell.diff-cell-old     （旧行号，右对齐）
  ├─ div.diff-cell.diff-cell-new     （新行号）
  ├─ div.diff-cell.diff-cell-sign    （+/-/空格）
  └─ div.diff-cell.diff-cell-text    （文本；行内差异 span.diff-intraline-highlight）
```

- 网格：`.diff-row { display:grid; grid-template-columns: var(--diff-gutter-old,48px) var(--diff-gutter-new,48px) var(--diff-gutter-sign,24px) minmax(0,1fr); font-family: var(--code-font-family, var(--font-mono)); font-size:12px; line-height:20px; white-space:pre; font-variant-numeric: tabular-nums; position:relative; z-index:0 }`。
- split 模式：`grid-template-columns: old 48px sign 24px 1fr 1px new 48px sign 24px 1fr`。
- 单元格：`diff-cell-old/new/old-l/new-r` → `color: var(--text-color-diffBlob-lineNum); background-color: var(--background-color-diffBlob-normalNum); text-align:right; padding-right: var(--diff-gutter-padding-right,8px); user-select:none`；`diff-cell-sign` 居中；`diff-cell-text` `padding-left: var(--diff-text-padding-left,8px); color: var(--text-color-default)`。
- 行状态：
  - `.diff-row-add { background-color: var(--background-color-diffBlob-addLine) }`，行号 `color: var(--text-color-diffBlob-addSign)`（背景透明）；`::before` 左侧 3px 强调条 `background-color: var(--background-color-diffBlob-additionNum)`；sign 同 addSign。hover（非选中）`addLineHover`。
  - `.diff-row-del` 对称（`delLine` / `delSign` / `deletionNum` / `delLineHover`）。
  - `.diff-row-ctx { background-color: var(--background-color-default) }`，hover 变 `background-color-muted`。
  - `.diff-row-hunk { background-color: var(--background-color-diffBlob-hunkLine); color: var(--text-color-muted) }`，非 notice 时上下 `inset` 1px 边框（`color-mix(in oklab, var(--border-color-muted) 30%, transparent)`）；`.diff-cell-hunk { grid-column: 1/-1; padding: 0 8px }`。
  - `.diff-row-hunk-notice`：`background-color: var(--background-color-muted)`，`text-align:center`，`padding: 20px 12px`，超出省略号。
  - 选中：`.diff-row-selected { background-color: var(--background-color-accent-muted) }` + 伪元素左右 1px `--border-color-accent-emphasis`；add/del 选中时 `color-mix(in oklch, var(--background-color-accent-muted) 60%, transparent)`。
- 卡片适配：`.diff-row-card { width: var(--diff-viewport-width,100%); border-left/right: 1px solid var(--border-color-muted) }`；底部 `.diff-row-card-bottom { border-bottom-left-radius: var(--radius-large); border-bottom-right-radius: var(--radius-large); overflow:hidden }` 与 `::after` 1px 底边。
- 行的外层在卡片内不使用 `.diff-row` 的边框，而是由 `rr` 的 `mn` 卡片提供 `rounded-medium border-muted bg-default`（工具卡片 diff 视图 `hideLineNumbers:true`）。
- `diff-viewer.css` 只含字体覆盖：`.agent-transcript-text { font-size: var(--text-body-medium); line-height:1.5 }`，并将内部 `.text-body-ui/.text-body-small/.text-code-block/pre` 等强制为 `--text-body-medium`/`var(--text-body-ui)` 与 `line-height:1.5`（排除 `[data-agent-transcript-ancillary]`、`[data-agent-transcript-typography=default|session]`、`kbd`）；`[data-agent-transcript-code] *` 继承字体。

### 8.3 `DiffStat-CjerlshW.js`

```text
span.inline-flex.items-center.gap-1.whitespace-nowrap[.text-body-ui.leading-body-ui]
  ├─ span.text-success  "+N"   （仅 N > 0）
  └─ span.text-danger   "-M"   （仅 M > 0）
```

两者都为 0 时返回 `null`。`size` 默认 `small`（`text-body-small`），工具行/分组用 `ui`。

## 9. 截图 #20 / #21 / #22 元素 → 原版来源

说明：截图 #20/#21/#22 是用户提供给编排队的参考截图，仓库 `docs/qa/` 中未找到对应原图文件（`docs/qa/round6/` 为第六轮采集，可用于旁证）；下表依据本轮任务简报对三张截图的描述、捆绑包源码与 `docs/qa/round6/README.md` 的第六轮观测整理，标注「未在原图中核对」的项属于推断。

| 截图元素 | 原版来源 | 结构/样式依据 |
|---|---|---|
| 分组头 `List dir: workspace root and 4 other tool calls` | `Conversation-DTjFx5aJ.js` `su()` + `uu()/gu()` | 非 bash 分支 `e.slice(0,4)` + `", and ${n} other tool calls"`；`_u` 静态 span；见 5.3 |
| 分组头 `+11`（绿色） | `DiffStat-CjerlshW.js`，由 `Eu` 以 `insertions/deletions` 汇总所有非失败成员 | `span.text-success "+11"`；见 5.2/8.3 |
| 左侧连接线 / 缩进 | `useConversationTaskOpener` `Jfe` + `CO` 内容区 `ml-[6.5px] border-l border-muted pt-2 pl-4`；思考体 `ml-[6.5px] border-l border-muted pl-4` | 1px `--border-color-muted` 竖线，左边距 6.5px；见 5.4/5.6 |
| `Thought for 20s` | `ConversationLoadingRow-DKNSjd_p.js` `ot`（导出 `K`），由 `Conversation-DTjFx5aJ.js` `Gl` 调用 | `` `Thought for ${Math.max(1, Math.floor((completedAt-startedAt)/1000))}s` ``；运行中为 `Thinking`（闪烁） |
| `List dir path: repos` / `List dir: workspace root` 标题 | 通用工具行 `jz`/`ZD`（`displayName` + 参数摘要）；`Hj` 的参数摘要规则；工具名归一化 `Ffe` | `data-testid="generic-tool-call"`；图标 `ZD`；见 4.1/4.2（精确标题模板由 R8-12 继续从 bundle 挖掘，本报告仅确认结构来源） |
| `Git status: check branch and working tree` | 同上（工具名 + `description`/参数摘要） | 同上；未确认原版是否有独立的 git status 标题模板 |
| `View <path>` | `loadView` 行 `Qce` / `D2` | `data-testid="view-tool-call"`，文件名标签 `nr` |
| `Create <path>` 绿色 diff 卡片 | `useConversationTaskOpener` `g$` + `_$` → `xT`(`rr`) → `mn` | 卡片 `rounded-medium border border-muted bg-default`；头部 `Create <path>` + DiffStat；diff 行 `.diff-row-add` |
| Bash/PowerShell 卡片 | `iO`（`bash-tool-call`）+ `oO` 输出区 | 标题由 `sO` 生成（`arguments.description` 首字母大写，缺省 `Bash`；command 首行摘要）；输出 `pre` + `tool-call-meta`；见 4.4 |
| `Started Dec 30, 2026 · 7:11 PM  Duration 781ms  Output 1.0 KB` | `qie` + `UD`（`data-testid="tool-call-meta"`） | `time-ago-format` `h`；`ActivityTicker` `xt`；`formatBytes` `n`；见 4.3 |
| 复制输出按钮（右上角，覆盖式） | `mn` 中 `absolute top-2 right-3 z-10`；按钮来自 `Ht`（`Copy raw output`）与复制 `ct` | `Copy raw output` / `Copy`；见 3.1 |
| 流式运行中工具（灰/闪烁标题、spinner） | `Eu` 的 `Ht` shimmer + `qi` 状态图标；`sO` 的 `yb(g, undefined, e)` 计时 | `duration:2`、`onlyWhenVisible`；`conversation-task-opener.css` `_rail-sweep_` 动画 |
| 折叠 chevron | `MT`（`un`）`aria-expanded` / `[data-panel-open]`；`Ufe` `rotate-90` 220ms | 见 3.2/5.6 |
| 逐行流式 diff（Write/Edit 进行中） | `oO`/`g$` partial output + `diffRenderShared` 行常量 + `diff-surface.css` `.diff-row-add` | `bg-diffBlob-addLine` / `text-diffBlob-addSign` / 3px `additionNum` 条；见第 8 节 |

## 10. 给实现成员的关键基准（摘要）

- **R8-11 卡片外壳/页脚**：外框 `mb-2 w-full overflow-hidden rounded-medium border border-muted bg-default`；头行 `px-3 py-2` + `border-b border-muted`；输出区 `relative w-full` + `data-testid="tool-call-output"` + 覆盖按钮 `absolute top-2 right-3 z-10`；页脚 `dl[data-testid="tool-call-meta"] flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted`，条目 `div.flex min-w-0 items-baseline gap-1` + `dt.shrink-0.text-muted` + `dd.min-w-0.break-words.text-default`。文案 `Started` / `Duration` / `Output` / `Stored output` / `Sandbox`；字节 `n<1024 → "${n} B"`，否则 1 位小数 KB/MB/GB/TB；日期 `en-US` `Dec 30, 2026 · 7:11 PM`；时长 `<1s → ms`，`<60s → 0.1s`（≥600 记 `1m 0s`），`<1h → Xm Ys`，否则 `Xh Ym`。
- **R8-12 标题**：Bash `description` 首字母大写；Edit/Create 固定 `Edit`/`Create` + displayPath；Search 固定 `Searched`；通用 `${displayName}: ${summary}`；空参数摘要时仅显示名称。
- **R8-08 分组**：`data-testid="tool-call-group"`；分组头规则按 5.3 逐字；`+N`/`-M` 为整个分组成员 diff 增删汇总；运行中 shimmer。
- **R8-18 折叠状态**：默认 `shouldOpen:false`、存在未折叠思考时强制展开；`data-collapsible-panel-clip-state` = `open|closed`；200ms `grid-template-rows` 0fr↔1fr；关闭后 200ms 再卸载；`prefers-reduced-motion` 时 0ms/无抖动。
- **R8-19 行 diff**：复用 `diffRenderShared` 的行/列常量与 `diff-surface.css` 的 `.diff-row-add/del/ctx/hunk` 颜色语义；intraline 位标志 1=italic、2=bold、4=underline。
- **R8-20 流式 UI**：`Thinking`（运行中）/`Thought for Ns`（完成）；`Running...`/`No output`/`No error details`；`Show N earlier tool calls`；`· to expand` 提示延迟 5 秒出现。

## 11. 未确认项

- 截图 #20/#21/#22 原图文件不在本仓库（`docs/qa/` 仅有 round2–round6），表中「截图元素」依据任务简报文字与 bundle 证据建立，未逐像素比对原图。
- `--g-11-*` / `--r-11-*` / `--n-*` 等分级色阶在抽出的 CSS 中无静态定义（运行时主题注入），具体每个主题下的 RGB 未确认；GitHub 主题下已知部分十六进制（如 `--diffBlob-additionLine-bgColor: #0ac74033`、删除 `#ff808033`，浅色默认文字 `#1f2328`、背景 `#fff`）。
- `List dir: workspace root`、`Git status: check branch and working tree` 等具体标题中「工具名 → 显示名」的映射与参数摘要拼接代码位于 `useConversationTaskOpener` 的 `displayName`/后端 `derivedDisplayResult` 路径，本轮未定位到完整逐字模板（bundle 中不存在 `List dir` 字面量），需由 R8-12 继续确认；本报告确认了渲染结构与 `Hj` 的参数摘要规则。
- `un`（`MT`）的 `aria-label` 生成、`Jt` 的 `padded` 细节在特定嵌套上下文（`coordinator-event-text`）下还有额外字号覆盖，未逐场景穷举。
- `useConversationTaskOpener` 中 `Ue`/`Fo` 的导出名与 `useWebSocketTransport` 本地符号在压缩导出表中存在多处同名符号，本报告以行为描述（`trim().toLowerCase()`、`Date.parse`、`trim().length>0`）为准，未逐一保证符号别名映射。
- `code-highlight` 与 `DiffSurfaceV4` 的大体积 memo 组件只读取了关键分支（容器、行/单元格 class、testid、分块与延迟高亮策略），未逐行审计全部虚拟滚动/交互逻辑。
