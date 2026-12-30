# docs/qa/round10/review-ui.md — 第十轮评审 B（R10-12）

评审范围（只读审查，不改 frontend/backend/shared；本文件为唯一产出）：
1. composer `@` 按钮与手输 `@`（用户原话：「@ 让用户自己输入而不是预制一个 @ 在那里」）。
2. GitHub 设置页「Use a custom GitHub OAuth App」默认展开、无折叠，空行/间距（图 22）。
3. 整体：输入栏、状态栏、设置页视觉与空白间距（对照第九轮/第十轮改动）。

审查对象与证据来源：
- `feat/r10-05-composer-at`（R10-05 / PR #444，head 6841044 → 修复 de33e6f）。
- `feat/r10-06-oauth-section`（R10-06 / PR #440 + follow-up PR #448，head aca25b1 → 203e8bc）。
- `feat/r10-07-i18n`（R10-07 / PR #455，f0801da）。
- `feat/r10-10-visual`（R10-10 / PR #451 + #463，report.json / screens 两次采集）。
- 交叉核对 `feat/r10-01-status-menu`（R10-01）、`feat/r10-02-context-tokens`（R10-02）、`feat/r10-03-session-prefs`（R10-03）。
- 审查基线 master `27f4735`；合并后复核 master `659a9ee`。

## 基线（审查开始时 master `27f4735`）

- `MessageComposer.tsx` `insertMentionTrigger` 点击 `@` 按钮会把 `@`（必要时前置空格）插入 textarea 并 `setTrigger`，
  这正是用户抱怨的「预制一个 @」；`tests/r9b-composer-ui.test.ts:84,88` 断言旧行为
  （`onClick={insertMentionTrigger}`、`const inserted = ...@`），R10-05 只拥有自己的新测试文件，旧断言需由协调者处理。
- `GitHubSettingsView.tsx` `OAuthOverrideForm`：`useState(false)` 折叠、`SettingsButton variant="invisible" aria-expanded`
  带 `▸/▾`，表单包在 `mt-4 ... mt-2 flex flex-col gap-3 rounded-medium border border-muted p-4` 内；
  外层 `OAuthStatusSection` 已有 `flex flex-col gap-3`，`mt-4` 额外制造 28px 间距。
- 现有源码中无其它测试断言 OAuth 自定义区块的折叠行为（`grep "Use a custom GitHub OAuth App" tests` 无命中）。
- 设置页约定：`SettingsSection` 渲染标题/说明后直接渲染 children，没有间距；各设置页均用 `<div className="mt-5">`
  或根 `mt-5` 与标题说明隔开 20px（General/Sessions/Network 等；同文件 `PatSignInForm` 根为 `mt-5`），
  唯独 `OAuthStatusSection` 根缺 `mt-5`（基线既有，但属于图 22「间距自己调整」的页面）。

## 逐项审查结果

### 1. composer `@` 按钮 / 手输 `@`（R10-05，feat/r10-05-composer-at）

审查项：
- 点击 `@` 按钮不修改输入框文本、直接打开 Library。
- 选择文件后按前置空格规则插入 `@path `；手输 `@` 仍触发 mention + query 过滤。
- Esc / 外点 / 失焦关闭并把焦点还给 textarea；无工作区显示 Library 空态；`aria-expanded` 正确。

发现与处置：
| # | 发现 | 证据 | 发给谁 | 复验结果 |
|---|---|---|---|---|
| C1 | **查询文字残留**：点 @ 打开 Library 后键入过滤词（如 `src`），点选 `src/app.ts` 时 `libraryTrigger` 为空，原实现直接在 caret 末尾插入 `@src/app.ts `，输入框变成 `src@src/app.ts `（已有文字 `fix bug` 时同样残留） | 6841044 `selectLibraryItem` 的 else 分支只在 caret 插入 | @r10-composer-at（board #248） | 已修：de33e6f 新增纯函数 `replaceQueryTokenAtCaret(source, start, end, query, replacement)`，仅当 query 非空、结尾 token 匹配且前为行首/空白时替换该 token；空输入→`@src/app.ts `、`read `→`read @src/app.ts `；tests/round10-composer-at.test.ts 增加契约断言（8 项）。**修复已推分支但尚未合入 master**（见 C4） |
| C2 | `tests/r9b-composer-ui.test.ts:84,88` 断言旧行为（`insertMentionTrigger`、`const inserted = ...@`），不在 R10-05 files_owned | 审查基线 grep | 报告协调者（board #248 / 汇报） | 已处理：master 提交 23a6d6e 把断言改为 `onClick={toggleLibraryMenu}` 与 `not.toMatch(/const inserted = ...@/)` |
| C3 | 评估（未要求改）：`handleTextareaKeyDown` 在 `SharedLibraryMenu` 存在时直接 return，全部按键交给 LibraryMenu 的 document 捕获监听（含 Esc/↑↓/Enter/Tab），失焦与 pointerdown 外点均关闭；`onBlur` 中 `relatedTarget` closest `[data-composer-menu]` 不会误关（LibraryMenu portal 带该属性且项 `onMouseDown preventDefault`） | 源码 | — | 通过 |
| C4 | **合并遗漏**：PR #444 合并的是 6841044，不含修复 de33e6f；master 659a9ee 的 `MessageComposer.tsx` 仍无 `replaceQueryTokenAtCaret` | `git show origin/master:...MessageComposer.tsx`；`git branch -r --contains de33e6f` 仅分支 | @r10-composer-at + @指挥官（board #284） | 已关闭：PR #469（分支 feat/r10-05-composer-at-filter-fix，972c91c）经 b49e1a7 合入 master；master 006c07e 的 `MessageComposer.tsx:279` 有 `replaceQueryTokenAtCaret` 且 :540 在 `libraryQuery` 非空时调用，`tests/round10-composer-at.test.ts:55-63` 覆盖 |

通过项（master 006c07e 源码核对）：
- 点击 @ 按钮走 `toggleLibraryMenu`：不 `setValue`、不写入 `@`；`libraryOpen` 独立状态；`aria-expanded={libraryActive}`；
  Esc/外点/blur 关闭并 `textareaRef.current?.focus()`；无工作区时 `libraryItems.length===0` 走 `LIBRARY_EMPTY`（No results found.）。
- 手动输入 `@`：`handleValueChange` 调 `findComposerTrigger` 设置 `trigger`，popup/Library 过滤 query；选中用 `applyTriggerSelection`。
- visual report（master b49e1a7 复采，见整体 V1/V4）：点击 `@` 后 `textareaValue: ''`、`textareaEmpty: true`、`libraryOpen: true`、`libraryLabel: 'Library'`、`optionCount: 4`（`src` / `app.ts src` / `package.json` / `README.md`）、placeholder 可见。

### 2. GitHub OAuth 自定义区块（R10-06，feat/r10-06-oauth-section）

审查项（图 22）：默认展开、不折叠（无 ▸/▾、无 aria-expanded 切换、无 open 条件渲染）；标题/说明/输入/保存按钮始终可见；
空行/间距一致；保存/清除 override 与既有行为保留。

发现与处置：
| # | 发现 | 证据 | 发给谁 | 复验结果 |
|---|---|---|---|---|
| O1 | 默认展开无折叠、h3 标题 + 说明 + 边框卡片内表单始终渲染、保存/清除/InlineBanner 保留、无空 `<p>`/`my-*` 占位 | bd03910 diff + tests/round10-oauth-section.test.ts | — | 通过 |
| O2 | **间距不一致**：`OAuthOverrideForm` 外层 `mt-4 max-w-[520px]` 与父级 `OAuthStatusSection` 的 `flex flex-col gap-3` 叠加，状态卡 → 自定义标题实际 28px，而其它兄弟块 12px | `GitHubSettingsView.tsx` 基线 100 行附近 | @r10-oauth-section（board #237；#236 误用名字已重发） | 已修：aca25b1 外层改为 `<div data-subsetting-id="oauth-custom-override">`（去掉 mt-4 与冗余 max-w），间距由父级 gap-3 统一 12px；测试新增断言（6 passed）；PR #448 已合并 |
| O3 | **首个小节内容缺 mt-5**：`OAuthStatusSection` 根无 `mt-5`，状态卡紧贴 section 说明（0px），与本文件 PAT section（`mt-5` 20px）及其它设置页约定不一致；r10-10 截图 `settings-github-oauth.png` 可见两节疏密不同 | `SettingsSection.tsx` 无间距；`PatSignInForm` 根 `mt-5` | @r10-oauth-section + @指挥官（board #263） | 已修：203e8bc 根改为 `mt-5 flex max-w-[520px] flex-col gap-3`，README 记录间距链，测试新增断言；已合入 master 659a9ee |
| O4 | 备注：`max-w-[520px]` 在预编译 CSS 中不存在（基线既有；父容器已限制宽度，无视觉影响），外层已顺手移除 | grep styles | — | 记录为遗留 nit（不影响验收） |

最终间距链（master）：section 标题/说明 → `mt-5` 20px → 状态卡 → `gap-3` 12px → 自定义标题/说明（说明 `mt-0.5` 2px）→ `mt-3` 12px → 表单卡片（`gap-3` 字段间 12px）。
visual report `checks.githubOAuth.defaultState`：headingTag=h3、hasCollapseToggle=false、visibleInputCount=2、expandedByDefault=true、console error 无。

### 3. i18n（R10-07，feat/r10-07-i18n，PR #455）

- 审查项：第十轮新增可见文案是否登记/可检索。结果：`conversation.effort/low/high/max/defaultOption` 与
  `context.tokens/cached/reasoning/cacheHit/sentToModel/receivedFromModel` 新增；`Model/Context/Search models/
  Loading models…/No models configured/Open Settings → Model providers/Retry/Close` 复用既有键；tests/round10-i18n.test.ts
  断言逐字匹配与无组内重复值，均在 master 上。
- 发现 I1（非阻塞，已发 @r10-i18n + @指挥官，board #285）：master 上 R10-01/R10-02 源码中的
  `System tools`、`MCP tools`、`Free space`、`Buffer`、aria `Context usage breakdown`、`Used {percent}% of {limit}`、
  `{percent}% of {limit} context used. Toggle breakdown` 未在 catalog 检索到（`System prompt`/`Messages` 已有；
  breakdown 标签中前三项为第九轮既有）。未涵盖用户图 20/22 的可见新增文案。
- 复验结果：已修并合入 master（006c07e，`feat/r10-07-i18n-followup` / PR #471，commit 32fd05d）：`catalog.context`
  新增 `systemTools` / `mcpTools` / `freeSpace` / `buffer` / `contextUsageBreakdown` / `contextUsedOfLimit` /
  `contextToggleBreakdown`；`Context usage`、`Model: {model}` 复用既有键；`tests/round10-i18n.test.ts` 共 40 项并校验与
  UsageSummary/ConversationStatusBar 源码逐字一致（worker 报告 135 passed）。

### 4. 整体效果审查（输入栏 / 状态栏 / 设置页空白间距）

| # | 发现 | 证据 | 发给谁 | 复验结果 |
|---|---|---|---|---|
| V1 | **会话页 @ Library 恒空**：深链进入会话（session 带 `workspaceId='ws_r10_1t'`，工作区有 README.md/package.json/src/app.ts）点 @，Library 显示 `No results found.`（optionCount=0）。根因：`ChatDetailPage.tsx` 的 `<MessageComposer surface="chat" ... />` 未传 `workspaceId`；`useMentionItems` 回退 `workspaceStore.activeWorkspaceId`，深链下初始为 null → enabled=false | `docs/qa/round10/report.json` `checks.composerAt.after`（旧采集）；`useMentionItems.ts:95-100`；`workspaceStore.ts:51`；`ChatDetailPage.tsx` 440 行附近 | @r10-session-prefs + @r10-composer-at + @r10-visual-capture + @指挥官（board #276）；合并后未修，再次 @指挥官（board #282） | 已关闭：PR #465（ee9a340）经 bba67ab 合入 master；master 006c07e `ChatDetailPage.tsx:449` 为 `workspaceId={session?.workspaceId ?? activeWorkspaceId ?? undefined}`（activeWorkspaceId 取 sessionStore），tests/round10-session-prefs.test.ts 增加断言。r10-visual-capture 复采（0bd9f57，master b49e1a7）：`checks.composerAt.after` = `{ textareaValue: '', libraryOpen: true, libraryLabel: 'Library', libraryText: 'Library src app.ts src package.json README.md', optionCount: 4 }`，textarea 仍为空 |
| V2 | 状态栏 props 契约不一致：r10-01 浏览器端旧签名 `contextWindow?: number` / 回调不接受 null，与 r10-03（`number \| null`、null=继承）冲突 | 88ff245 props 对比 r10-03 board #224/#247 | @r10-status-menu + @r10-session-prefs + @指挥官（board #257） | 已修（9d07da1，master 659a9ee）：`reasoningEffort?: ConversationEffort \| string \| null`、`contextWindow?: number \| null`、回调接受 null，菜单有 Default 行；上下文优先级 session → model/provider → `getModelContextWindowOptions(model)[0]` |
| V3 | 弹层内容左内边距不一致：ConversationStatusBar 弹层与菜单行仍是 `mx-2`，ComposerContextMenu 已 `mx-1` | ConversationStatusBar.tsx:999/767 等 | @r10-status-menu（board #257） | 已修（9d07da1，master 659a9ee）：菜单行 818/898/959/1005 与弹层均 `mx-1` |
| V4 | visual report（R10-10 三次采集，master 83ba2a0 → eba6036 后 → b49e1a7）：状态栏一级菜单 3 行 Model/Effort/Context，三个子菜单紧贴一级菜单右侧 4px、视口内不越界；上下文弹层右对齐、Tokens/Cache hit 显示；@ 点击后 Library 列出工作区文件（optionCount=4）且 textarea 为空；三阶段 console errors 为空 | `docs/qa/round10/report.json`（branch feat/r10-10-visual，PR #463/#471 后续 0bd9f57） | @r10-visual-capture | 通过（子菜单底部 y=957 与 composer 容器 top 917 相交 40px 属向上展开覆盖输入框上方区域，未遮挡状态栏触发按钮；建议用户实机复核） |
| V5 | 设置页其它节（PAT form）间距与 GitHub OAuth 节一致 | 见 O3 | — | 通过（mt-5 统一后） |

## 发给各 worker 的消息索引（board seq）

- #237 → @r10-oauth-section @指挥官：O2 外层 mt-4 间距（随后 aca25b1 修复；#236 因误写名字 `@r10-06-oauth-section` 无效，已重发）。
- #248 → @r10-composer-at @指挥官：C1 查询文字残留（de33e6f 修复）+ C2 旧测试提醒（协调者 23a6d6e 处理）。
- #257 → @r10-status-menu @r10-session-prefs @指挥官：V2 props 契约与 V3 弹层 mx-2。
- #263 → @r10-oauth-section @指挥官：O3 OAuthStatusSection 缺 mt-5。
- #276 → @r10-session-prefs @r10-composer-at @r10-visual-capture @指挥官：V1 会话页 Library 空（workspaceId 未传）。
- #282 → @指挥官：合并后复核 V1 仍未修，请指派。
- #284 → @r10-composer-at @指挥官：C4 de33e6f 未随 PR #444 合并，需 follow-up PR。
- #285 → @r10-i18n @指挥官：I1 非阻塞 i18n 补充项。

## 最终复核（master `006c07e`）

| 项 | 状态 | 依据 |
|---|---|---|
| C1 查询文字残留 | 已修复并合入 | PR #469（972c91c）→ b49e1a7；`MessageComposer.tsx:279,540`；tests/round10-composer-at.test.ts |
| C2 旧断言 `tests/r9b-composer-ui.test.ts` | 已处理 | master 23a6d6e |
| C4 de33e6f 合并遗漏 | 已合入 | b49e1a7 |
| O1/O2/O3 OAuth 默认展开 + 两处间距 | 已修复并合入 | aca25b1（PR #448）、203e8bc；`GitHubSettingsView.tsx:100,106,191`；tests/round10-oauth-section.test.ts（worker 报告 6 passed，tsc 通过） |
| I1 i18n 上下文 breakdown/aria | 已补登记并合入 | PR #471（32fd05d）→ 006c07e；tests/round10-i18n.test.ts（worker 报告 135 passed across 3 i18n suites） |
| V1 会话页 @ Library 空 | 已修复并合入 + 视觉复采通过 | PR #465（ee9a340）→ bba67ab；r10-10 复采 0bd9f57 `optionCount: 4` |
| V2 props 契约 / V3 mx-1 | 已修复并合入 | 9d07da1 → 659a9ee |

遗留 / 说明：
- `max-w-[520px]` 不在预编译 CSS 中（基线既有死类，无视觉影响；外层已移除，`OAuthStatusSection` 仍保留 `max-w-[520px]`）。
- visual report 中子菜单底部与 composer 容器 rect y 相交 40px：弹层向上展开覆盖输入框上方空白，属布局预期，未遮挡状态栏触发按钮；用户实机复核。
- `docs/qa/round10/report.json` 的 `checks.statusBar` 仍来自 r10-10 自己采集（master b49e1a7），上下文弹层对齐与 R10-01/R10-02 合并后由评审 A（r10-review-status）继续跟踪（其 board #293/#307 项不在评审 B 范围）。
- 本评审未运行仓库测试套件（worktree 无 node_modules）；验证方式为源码 diff 核对、各 worker 回报的定向测试结果与 r10-10 headless 截图/report 复采数据。
