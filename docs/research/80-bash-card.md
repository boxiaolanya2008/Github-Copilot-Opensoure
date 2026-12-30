# 80 — Bash / PowerShell 命令卡片（R8-09，对照原版 bundle 复核）

原版依据（只读数据）：`D:\31702\github-copilot-opensoure\github-app-no-soure\files\github-exe-extracted\assets\`。
本文件记录 R8-09 对 `frontend/src/features/conversation/BashTool.tsx` 的还原依据，补足 `56-bash-card.md`
在**命令语法着色**、**输出区复制/滚动条**与**组内子工具紧凑布局**三处的缺口。R5/R6 已确认的结构（触发器、
`$ ` 命令区、输出区夹紧、Raw 弹窗、空态文案、页脚 meta）保持逐字不变，本文件不再重复全部细节。

## 1. 原版文件与符号

| 原版文件 | 本卡相关符号 |
|---|---|
| `useConversationTaskOpener-Bff7rtj7.js` | `iO`（触发器 memo）、`oO`（卡片主体，含 `flush`/`quietWhenEmpty` 两参数）、`sO`（命令/语言/输出/夹紧状态）、`qie`/`JD`/`UD`（页脚 meta）、`zD`/`BD`（预览命令）、`HD`（去尾部标记）、`nO`（outputChunks 重建）、`FD`（URL 链接化）、`Xy`（导入自 `code-highlight` 的代码着色组件） |
| `StartupPermissionPrompt-B3VSX06M.js` | `un`（导出 `y as MT`：disclosure 触发行）、`Jt`（导出 `E as sT`：grid-rows 折叠面板）、`Ht`（导出 `A as iT`：Raw command output 图标按钮 + xlarge 居中弹窗，弹窗内含 `Copy raw output` 与原始输出视图） |
| `code-highlight-CFoHpn_e.js` | `t`（导出为 `Xy`）：把 shiki token 渲染为 `<span style={color/backgroundColor/fontStyle}>`，每行以 `data-code-line` 包裹，代码整体 `data-syntax-highlight-pending`；token 样式对象由 `{color, backgroundColor, fontStyle}` 生成 |
| `shikiTheme-Cf4OJCvz.js` | `p`（导出 `t as p`）：颜色模式 → 主题名；`se = e => e === 'dark' ? 'palette-dark' : 'palette-light'` |
| `syntax.worker-CJ3ma3Xm.js` | `ya`（palette-light / palette-dark 共用的 token 主题规则，所有颜色都是 `var(--syntax-color-*)`）；PowerShell/Shell 语言描述符（`powershell` → `powershell-DshXNtvi.js`，`shellscript` → `shellscript-wlrfbq1H.js`） |
| `powershell-DshXNtvi.js` | PowerShell（TextMate）作用域：`support.function.powershell`（Verb-Noun cmdlet；`foreach-object`/`where-object`/`sort-object`/`tee-object`）、`keyword.control.*`、`keyword.operator.*`、`variable.parameter.powershell`、`variable.other.readwrite.powershell`、`support.constant.variable` / `support.variable.automatic` / `support.variable.drive`、`constant.language`（`$true`/`$false`/`$null`）、`string.quoted.*`、`comment.line.powershell`/`comment.block.powershell`、`constant.numeric.*`、`entity.name.function.powershell`（function 定义名） |
| `shellscript-wlrfbq1H.js` | Shell（TextMate）作用域：`entity.name.function.call.shell entity.name.command.shell`（命令名）、`support.function.builtin.shell`（内建命令）、`constant.other.option.shell`（`-x` / `--flag`）、`keyword.control.*` / `keyword.operator.*`、`string.quoted.*`、`comment.line.number-sign.shell`、`variable.other.normal.shell`（普通 `$VAR`）、`variable.language.special.shell`（`$@ $* $# $? $- $$ $! $_`）、`variable.parameter.positional.shell`（`$1`…）、`constant.language`（`true`/`false`） |
| `useWebSocketTransport-B_zITPWP.js` | `Rve`（夹紧 `maxChars: 1200, maxLines: 18`）、`Fu`（`trim().length > 0`） |
| `ActivityTicker-gwpex6Wx.js` | `xt`（导出 `Mie`）：`<1000ms → Nms`、`<60s → N.Ns`（tenths ≥ 600 → `1m 0s`）、`→ Nm Ns` / `Hh Mm` |
| `time-ago-format-1OEl4uEw.js` | `h`（导出 `Ng`）：en-US 12 小时制 `Dec 30, 2026 · 7:11 PM` |
| `formatBytes-CoNO5eYi.js` | `n B` / `N.N KB|MB|GB|TB` |
| `app-base.part8.css` | `--base-color-*`、`--prettylights-syntax-*`（`constant` = blue-6、`entity` = purple-6、`keyword` = red-5、`string` = blue-8、`variable` = orange-6、`comment` = neutral-9）、`[&::-webkit-scrollbar*]` 变体工具类（行 1670–1722） |
| `github-theme.part1.css` | `--syntax-color-*` 语义变量映射（行 742–759） |

`Conversation-DTjFx5aJ.js` 只负责时间线壳层与工具卡分派（`bash → iO`），不含 bash 渲染代码；
`composer*.css` 与本卡无关。

## 2. 命令语法着色（原版机制 → 重建实现）

### 2.1 原版机制

- `sO` 计算命令语言：`toolName?.trim().toLowerCase() === 'powershell' ? 'powershell' : 'shellscript'`。
- `oO` 中命令区为：

```
div[data-selectable="true"][class=px-3 py-2 | flush 时 py-2]
└─ pre.whitespace-pre-wrap.break-all.font-mono.text-code-block.leading-code-block.text-default
   ├─ span.select-none.text-muted "$ "
   └─ command ? <Xy code language className="!whitespace-pre-wrap break-all" /> : "(no command provided)"
```

- `Xy`（`code-highlight-CFoHpn_e.js`）本身**不内置配色**：它把 shiki 在 syntax worker 中按主题算出的 token
  逐个渲染成 `<span style={{color, backgroundColor, fontStyle}}>`。主题 `palette-light`/`palette-dark` 的全部
  规则只输出 `var(--syntax-color-*)`（`syntax.worker` 中 `ya`），所以颜色最终由 `github-theme.part1.css`
  的 `--syntax-color-*` → `app-base.part8.css` 的 `--prettylights-syntax-*` → `--base-color-*` 决定，
  随浅/深色主题自动切换。
- 作用域到颜色的映射（按 `ya` 规则与 TextMate 选择器优先级）：

| 作用域（简写） | PowerShell 例子 | Shell 例子 | 主题变量 |
|---|---|---|---|
| `support` / `support.function` / `constant.*` | `Get-ChildItem`、`Format-Table`、`Where-Object`、`-gt` 之外的 `1`、`1MB`、`$true`、`$null`、`$_`、`$env:PATH` | `echo`、`cd`、`-x`、`--run`、`$?`、`$@`、`true` | `--syntax-color-constant`（蓝） |
| `keyword`（`keyword.control` / `keyword.operator`） | `if`/`foreach`/`function`/`return`；`-eq`/`-gt`/`-like`/`-and`/`=`/`\|`/`&&` | `if`/`then`/`fi`/`for`/`in`…；`\|`/`&&`/`;`/`=`/`>`/`2>&1` | `--syntax-color-keyword`（红） |
| `string` | `'...'`、`"..."`、`@'...'@`、`@"..."@` | `'...'`、`"..."`、`$'...'` | `--syntax-color-string`（深蓝） |
| `entity.name` | `function Foo` 的 `Foo` | 命令名 `npm`、`git`、`grep`、`./script.sh` | `--syntax-color-entity`（紫） |
| `variable` | `-Path`、`-Recurse`、`-ForegroundColor`（`variable.parameter`） | `$1` 等位置参数 | `--syntax-color-variable`（橙） |
| `variable.other` → `--syntax-color-default` | `$name`、`$items`（`variable.other.readwrite`，回落到前景色） | `$USER`、`$HOME`（`variable.other.normal`，回落到前景色） | `--syntax-color-default`（前景色） |
| `comment` | `# ...`、`<# ... #>` | `# ...`（词首） | `--syntax-color-comment`（灰） |

  双引号字符串内的插值变量按嵌套作用域处理：PS 的 `$true/$null/$_/$env:X` 为 `constant`，其余 `$var` 回落
  `variable.other` → 默认前景色；Shell 的 `$?/$@/$#/$*` 为 `constant`，`$1` 为 `variable`，`$VAR`/`${VAR}`
  回落默认前景色。

### 2.2 重建实现（不引入 shiki 依赖）

- 重建的 `frontend/package.json` 没有 shiki，也没有 syntax worker。`BashTool.tsx` 内实现轻量 tokenizer：
  `tokenizeCommand(command, language)` → `{ text, scope }[]`，渲染为
  `<span data-syntax-token="{scope}" style={{ color: 'var(--syntax-color-…)' }}>`（`plain` 不设 color，继承
  `text-default`）。直接复用原版 CSS 中已存在的 `--syntax-color-*` 变量，浅/深色主题自动切换，不写死 hex。
- PowerShell tokenizer：块注释 `<# #>`、行注释 `#`、here-string `@"..."@`/`@'...'@`、单/双引号字符串（`''`、
  反引号转义）、变量（`$true/$false/$null` 与自动变量/`$env:` → constant，其余 `$var`/`${...}` → plain）、
  Verb-Noun cmdlet 与 4 个别名（constant；动词表取原版 grammar 的完整列表）、关键字、`-Word` 参数
  （运算符关键字如 `-eq/-gt/-like/-and` → keyword，其余 → variable）、数字（含 `1MB` 大小后缀）、符号运算符。
- Shell tokenizer：行注释、单/双引号与 `$'...'` 字符串（双引号内插值变量单独成 token）、`$VAR`/`${}`（plain）、
  特殊变量（constant）、位置参数（variable）、内建命令（constant）、命令位首词（entity；`sudo`/`env`/`nohup`/
  `xargs`/`watch` 后的下一个词仍视为命令位）、`-x`/`--flag` 选项（constant）、关键字、数字、`|`/`&&`/`||`/`;`/
  `=`/`>`/`2>&1` 运算符。
- 多行命令：tokenizer 扫描整段字符串（注释到行尾、字符串可跨行），渲染仍是单个 `<pre>`，
  `whitespace-pre-wrap break-all` 保留换行与空白并让长命令自动折行；不截断。
- `command` 为空时仍显示原版回退文案 `(no command provided)`。

## 3. 输出区：滚动条、复制按钮、错误/空态

原版 `oO` 输出区：

```
div[data-testid="tool-call-output"].border-t.border-muted
├─ 有输出：div.relative.w-full
│   ├─ (仅 shouldShowRawOutputButton) div.absolute.top-2.right-3.z-10.flex.items-center.gap-1
│   │      > iT（图标按钮 aria-label/title "Raw command output"，点击弹 xlarge 居中 Dialog：Copy raw output + 原始输出）
│   └─ div[data-selectable="true"].h-auto.max-h-44.overflow-auto.py-2.px-3(+pr-24)
│        pre...（失败 text-danger，否则 text-muted；内容 = 夹紧输出 + URL 链接化）
└─ 无输出：div.px-3.py-2.text-body-ui.leading-body-ui.text-muted
      文案：Running… / Process exited with code N / Started in background / No output
```

重建实现：

- 滚动容器追加原版 CSS 里已有的滚动条工具类（`app-base.part8.css` 行 1670–1722 与 part2 行 3343–3348）：
  `[scrollbar-width:thin]`、`[scrollbar-color:var(--app-scrollbar-thumb-color)_transparent]`、
  `[&::-webkit-scrollbar]:w-1.5`、`[&::-webkit-scrollbar-track]:bg-transparent`、
  `[&::-webkit-scrollbar-thumb]:rounded-full` + `border` + `border-transparent` +
  `bg-[var(--app-scrollbar-thumb-color)]` + `bg-clip-content`、hover 态 `border-0` +
  `bg-[var(--app-scrollbar-thumb-color)]` + `bg-clip-border`（与 `DiffHorizontalScrollbar.tsx` 同一套类名）。
- 右上角浮层 `absolute top-2 right-3 z-10 flex items-center gap-1`：
  1. **复制按钮**（本次新增，对应截图右上角覆盖的复制图标）：`aria-label="Copy output"`、`title`
     `Copy output`/`Copied`、`data-testid="bash-output-copy"`、`data-copied`，复制**完整未夹紧**输出
     （`rawOutput`），复制后 1.5s 内显示 `CheckIcon`，否则 `CopyIcon`。
  2. **Raw 按钮**（仅输出被夹紧时显示，原版 `shouldShowRawOutputButton`）：`aria-label="Raw command output"`，
     打开 `Dialog`（xlarge、居中）展示完整输出，底部按钮 `Copy raw output` / `Copied`。
  输出滚动区在只有复制按钮时 `pr-12`，同时有 Raw 按钮时 `pr-24`（原版值），避免文字被浮层遮住。
- 输出为空的空态：`Running…`；失败且 `exitCode` 非 0 且无输出 → `Process exited with code N`；detached →
  `Started in background` / `Process exited with code N`；其余 `No output`。
- 错误态：失败时 `<pre>` 使用 `text-danger` 并带 `data-output-state="error"`；结果解析失败时优先显示 `error`。
- 输出仍经 URL 链接化（`text-accent hover:underline cursor-pointer break-all`，`target=_blank rel=noreferrer noopener`）。

## 4. 组内子工具紧凑布局（`compact` / `flush` / `quietWhenEmpty`）

原版 `oO` 接受两个渲染参数（由上层工具组/时间线传入）：

- `flush`：卡片外层由 `w-full overflow-hidden rounded-medium border border-muted bg-default` 变为纯 `w-full`
  （无边框/圆角），命令区与空态/输出区使用 `py-2`（不再加 `px-3`）；页脚固定 `border-t border-muted px-3 py-2`。
- `quietWhenEmpty`：`!quietWhenEmpty || hasOutput || emptyMessage !== 'No output'` 时才渲染整个输出段。

重建 `BashTool` 暴露同名可选 props（仍是 `ToolCardProps` 的超集，`TOOL_CARD_ALIASES` 的 `ComponentType<ToolCardProps>`
赋值不受影响）：

```ts
export interface BashToolProps extends ToolCardProps {
  compact?: boolean;       // 组内子工具：首行 chevron + 标题，更紧的行距，等效 flush
  flush?: boolean;         // 原版 flush：无边框/圆角，仅纵向内边距
  quietWhenEmpty?: boolean; // 原版 quietWhenEmpty：空输出且文案为 No output 时隐藏输出段
}
```

- `compact` 时：触发行 class 换成 `gap-1.5 text-body-small leading-body-small`（更紧的 14px 文案与间距），
  首行图标替换为 `ChevronRightIcon`（展开时 `rotate-90 transition-transform`），之后是标签 + 折叠预览 +
  运行耗时；外层行 `marginBottom` 8 → 4；卡片体强制 `flush`。非 `compact` 时保持原版 `MT` 触发行
  （终端图标、`text-body-ui`、无 chevron、无状态胶囊）。

## 5. 页脚 meta（保持不变，复核格式）

| 项 | 原版 | 重建 |
|---|---|---|
| `Started` | `Ng(startedAt ?? createdAt)` → `Dec 30, 2026 · 7:11 PM`（en-US 12h，本地时间包裹成 UTC 格式化） | `formatStartedAt`：同一算法 |
| `Duration` | 完成后 `Mie(completedAt - startedAt)`：`781ms` / `818ms` / `1.2s` / `1m 0s` / `2m 5s` / `1h 2m` | `formatRunDuration`：同一算法；无完成时间时回退 `message.durationMs` |
| `Output` | 输出非空时 `US(TextEncoder 字节数)` → `117 B` / `1.0 KB` | `formatBytes(TextEncoder().encode(rawOutput).length)`：同一算法 |

DOM：`dl[data-testid="tool-call-meta"][data-agent-transcript-ancillary]` +
`div.flex.min-w-0.items-baseline.gap-1 > dt.shrink-0.text-muted + dd.min-w-0.break-words.text-default`。

## 6. 与原版 / 重建协议的差异（如实记录）

1. **着色引擎**：原版用 shiki + syntax worker 异步出 token；重建为同步的轻量 tokenizer，覆盖上表作用域与配色，
   但不实现完整 TextMate 语法（如 PowerShell 类型标记 `[string]`、属性 `[Parameter()]`、`-f` 格式化占位符、
   Shell heredoc/算术展开/函数定义内的局部作用域）。颜色全部走 `--syntax-color-*`，与原版一致。
2. **`<Xy>` 的 `data-code-line` / `data-syntax-highlight-pending` DOM 包装**：重建直接渲染 `<span>` token，
   不按行包裹，不产生 pending 状态（无异步高亮）。
3. **`commandLanguage`**：原版仅 `toolName === 'powershell'` 用 PowerShell grammar，其余全部 shellscript；
   重建一致（`pwsh`/`cmd` 等别名仍按 shellscript 处理，与 `sO` 相同）。
4. **复制按钮**：原版输出区右上角只显示 Raw 按钮（仅在夹紧时），复制动作在 Raw 弹窗内；本次按 R8-09 任务要求，
   在输出区右上角常驻复制按钮（复制完整输出），Raw 按钮与弹窗保留。
5. **`compact`/`flush`/`quietWhenEmpty` 的调用方**：原版由上层工具组把 `flush`/`quietWhenEmpty` 传给 `oO`；
   重建目前由 `toolRegistry` 直接渲染 `BashTool`（只传 `message`/`className`），组渲染方（w8-tool-groups）可按需
   传入 `compact` / `flush` / `quietWhenEmpty`。未传时行为与 R6 版本一致。
6. **deferredToolOutput / materialize_tool_output、backgroundTasksBySession、autoApproval / Sandbox、Stored output**：
   与 `56-bash-card.md` §3 相同，重建协议没有这些字段，仍不渲染。
7. **初始展开**：仍为固定默认折叠（原版读上下文 `eO`，默认 false）。

## 7. 验证

- `npx tsc --noEmit -p frontend/tsconfig.json`：0 错误。
- `npx vitest run tests/conversation-tools.test.ts tests/conversation-components.test.ts tests/r6-tool-cards-clean.test.ts`：
  49 passed / 17 skipped。
- tokenizer 抽查（`npx tsx` 直接调用 `tokenizeCommand`）：
  - `npm test -- --run` → `npm` entity、`test` plain、`--`/`--run` constant。
  - `cd "C:/repo" && git status -sb | grep -E "foo|bar"` → `cd` constant、字符串 string、`&&`/`|` keyword、
    `git`/`grep` entity、`-sb`/`-E` constant。
  - `Get-ChildItem -Path . -Recurse | Where-Object { $_.Length -gt 1MB } | Format-Table Name, Length`
    → cmdlet constant、`-Path`/`-Recurse` variable、`$_` constant、`-gt` keyword、`1MB` constant。
  - `Write-Host "Done: $env:USERNAME" -ForegroundColor Green` → `Write-Host` constant、`$env:USERNAME` constant、
    `-ForegroundColor` variable。
