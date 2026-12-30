# Pull Requests Log

## Format

- `#`: GitHub pull request number (`gh pr create`, base `master`), or `local:<commit>` when `gh` is unavailable.
- `Status`: `open` | `merged` | `closed`.
- `Date`: `YYYY-MM-DD` (absolute date).
- `QA Score`: review score from `orchestrator_plan(action:"review")` (0–100), or `—` when not scored.
- `Notes`: linked issue, files/domains touched, verification commands and results.
- Workers record their own PR row; the coordinator records merged PRs for other workers after merge.

| # | Title | Branch | Status | Date | QA Score | Notes |
|---|---|---|---|---|---|---|
| #2 | T02: 将 30 个哈希 CSS 重命名为可读领域名并同步引用 | feat/t02-css-rename | merged | 2026-12-29 | — | Closes #1；30 CSS 重命名、index.css/README 更新，无规则内容改动。 |
| #4 | fix: T01 OnboardingWaveCanvas CSS variable color resolution | feat/t01-wave-fix | merged | 2026-12-29 | — | Closes #3；cssColor.ts 探针解析 + 主题监听，tsc 通过，tests/onboarding-wave.test.ts 19 passed。 |
| #6 | feat: T04 add standalone Get Started page from bundle | feat/t04-get-started | merged | 2026-12-29 | — | Closes #5；/get-started 独立页面、docs 42，tsc + vite build 通过。 |
| #9 | chore: T03 sync css-verify and CSS-REWRITE with CSS renames | feat/t03-css-tooling | merged | 2026-12-29 | — | Closes #7；css-verify 23/23 PASS，tests/css-verify.test.ts 11 passed。 |
| #10 | feat: T07 align design system assets and CSS docs | feat/t07-s03-design-system | merged | 2026-12-29 | — | Closes #8；资源 0 缺失，CSS 文档换新名，tsc 通过。 |
| #12 | T21: align S17 file viewers/editors with bundle | feat/t21-s17-viewers | merged | 2026-12-29 | — | Closes #11；shared/frontend tsc 通过。 |
| #17 | feat: T20 align repository browsing with bundle | feat/t20-s16-repositories | merged | 2026-12-29 | — | Closes #14；三包 tsc 通过。 |
| #18 | T26: S25 browser preview/media + S26 markdown/charts bundle alignment | feat/t26-s25-s26-browser-markdown | merged | 2026-12-29 | — | Closes #13；三包 tsc 通过。 |
| #20 | T23: Align extensions/MCP/skills/connectors with bundle | feat/t23-s20-extensions | merged | 2026-12-29 | — | Closes #16；三包 tsc 通过。 |
| #23 | feat: T22 align canvas and workflow views with bundle | feat/t22-s18-s19-canvas-workflows | merged | 2026-12-29 | — | Closes #15；三包 tsc 通过。 |
| #24 | feat: T19 align issues, my work and inbox with bundle | feat/t19-s15-work-items | merged | 2026-12-29 | — | Closes #19；三包 tsc 通过。 |
| #26 | T05: align app shell with original bundle | feat/t05-s01-shell | merged | 2026-12-29 | — | Closes #21；侧栏 Get started 入口，frontend tsc 通过。 |
| #28 | feat: T06 align routing and command palette with bundle | feat/t06-s02-routing | merged | 2026-12-29 | — | Closes #25；frontend tsc 通过。 |
| #30 | T29: align activity, github data, office canvases and spaces with bundle | feat/t29-s32-s35-activity-office-spaces | merged | 2026-12-29 | — | Closes #22；三包 tsc 通过；后续 05b2913 图标修复已 cherry-pick。 |
| #31 | feat: T09 align state layer and hooks with bundle | feat/t09-s05-state | merged | 2026-12-29 | — | Closes #27；frontend tsc 通过。 |
| #32 | feat: T18 align pull requests views with bundle | feat/t18-s14-pulls | merged | 2026-12-29 | — | Closes #29；三包 tsc 通过。 |
| #35 | feat: T16 align terminal and right panel with bundle | feat/t16-s12-terminal | merged | 2026-12-29 | — | Closes #33；三包 tsc 通过。 |
| #36 | T12: S08 会话列表/Grid/会话 RPC 对照 bundle 补齐 | feat/t12-s08-chats | merged | 2026-12-29 | — | Closes #34；三包 tsc 通过；后续 5e61cd3 事件修正已 cherry-pick。 |
| #38 | feat: T17 align git diff views with bundle | feat/t17-s13-git-diff | merged | 2026-12-29 | — | Closes #37；三包 tsc 通过。 |
| #41 | feat: T25 align home, search, diagnostics and dashboard with bundle | feat/t25-s23-s24-home-diagnostics | merged | 2026-12-29 | — | Closes #39；三包 tsc 通过。 |
| #42 | feat: T08 align WS flat protocol with bundle | feat/t08-s04-protocol | merged | 2026-12-29 | — | Closes #40；protocol 测试 26 passed。 |
| #44 | feat: T24 align voice, dispatch and notifications with bundle | feat/t24-s21-s22-voice-notifications | merged | 2026-12-29 | — | Closes #43；三包 tsc 通过。 |
| #46 | chore: T30 align native layer, UI kit, docs audit and repo conventions | feat/t30-s36-s40-docs-qa | merged | 2026-12-29 | — | Closes #45；合并时解决 README add/add 冲突；后续 5da87ab 已 cherry-pick。 |
| #48 | feat: T15 align workspaces with bundle | feat/t15-s11-workspaces | merged | 2026-12-29 | — | Closes #47；三包 tsc 通过。 |
| #50 | feat: T11 align auth and onboarding with bundle | feat/t11-s07-auth | merged | 2026-12-29 | — | Closes #49；三包 tsc 通过。 |
| #52 | T28: align backend core, command surface and session engine with bundle | feat/t28-s29-s31-backend | merged | 2026-12-29 | — | Closes #51；合并时保留 T28 后端 README；backend/test 24 passed。 |
| #54 | feat: T13 align conversation timeline with bundle | feat/t13-s09-conversation | merged | 2026-12-29 | — | Closes #53；frontend tsc 通过。 |
| #56 | feat: T14 align composer and new session page with bundle | feat/t14-s10-composer | merged | 2026-12-29 | — | Closes #55；frontend tsc 通过。 |
| #58 | feat: T27 align i18n, flags and LLM providers with bundle | feat/t27-s27-s28-i18n-llm | merged | 2026-12-29 | — | Closes #57；三包 tsc 通过，llm 测试 18 passed。 |
| #60 | feat: T10 align settings views and RPC with bundle | feat/t10-s06-settings | merged | 2026-12-29 | — | Closes #59；三包 tsc 通过。 |
| #72 | chore: R2-30 register S43-S47, update changelog/readme and repo conventions | feat/r2-30-conventions | merged | 2026-12-29 | — | Closes #70；audit S01–S47 全部 complete，CHANGELOG 3.2.0，vitest 别名。 |
| #62 | fix: R2-01 render composer menus outside the input bar | feat/r2-01-composer-popup | merged | 2026-12-29 | — | Closes #61；portal 定位，tsc 通过。 |
| #64 | feat: R2-09 add cloud auth and cloud data shared contracts | feat/r2-09-cloud-shared | merged | 2026-12-29 | — | Closes #63；增量 6ac4697 适配 https / myapp://auth/callback / state。 |
| #66 | fix: R2-08 keep home focused and link to standalone onboarding/sign-in | feat/r2-08-home-clean | merged | 2026-12-29 | — | Closes #65；frontend tsc 通过。 |
| #68 | test: R2-26 add auth pages tests and smoke script | feat/r2-26-auth-tests | merged | 2026-12-29 | — | Closes #67；smoke 4/4。 |
| #73 | feat: R2-12 add browser cloud login flow and myapp deep-link handling | feat/r2-12-cloud-frontend | merged | 2026-12-29 | — | Closes #69；增量 6974e80 适配 /auth/callback + state。 |
| #74 | feat: R2-04 adopt styled Select across settings and model providers | feat/r2-04-select-views | merged | 2026-12-29 | — | Closes #71；tsc 通过。 |
| #76 | feat: R2-05 add standalone sign-in page | feat/r2-05-signin-page | merged | 2026-12-29 | — | Closes #75；tsc 通过。 |
| #78 | test: R2-13 add kcool.work dev fake server and cloud auth flow tests | feat/r2-13-cloud-fake | merged | 2026-12-29 | — | Closes #77；增量 67a6eb3，smoke 14 checks。 |
| #80 | feat: R2-10 add cloud OAuth client for kcool.work | feat/r2-10-cloud-backend | merged | 2026-12-29 | — | Closes #79；增量 d37f6d1，36 tests。 |
| #82 | feat: R2-29 add account menu and cloud account section components | feat/r2-29-account-menu | merged | 2026-12-29 | — | Closes #81；协调者修正 cloudStore action 调用。 |
| #86 | docs: R2-23 add cloud UI research and subsystem docs | feat/r2-23-cloud-docs | merged | 2026-12-29 | — | Closes #85。 |
| #87 | feat: R2-07 register sign-in, onboarding and cloud routes with shell entries | feat/r2-07-router-shell | merged | 2026-12-29 | — | Closes #83；挂载 OnboardingEntryRedirect。 |
| #89 | test: R2-24 add cloud deeplink and store tests | feat/r2-24-cloud-tests | merged | 2026-12-29 | — | Closes #84；增量 420b480，39 passed。 |
| #91 | feat: R2-14 add cloud store and shared cloud UI components | feat/r2-14-cloud-store | merged | 2026-12-29 | — | Closes #90；增量 e737334。 |
| #92 | feat: R2-03 add GitHub-style Select and use it in SettingsSelect | feat/r2-03-ui-select | merged | 2026-12-29 | — | Closes #88；tsc 通过。 |
| #94 | feat: R2-19 complete cloud project shell UI | feat/r2-19-cloud-project | merged | 2026-12-29 | — | Closes #93。 |
| #98 | feat: R2-22 add backend cloud data store and proxy | feat/r2-22-cloud-backend-data | merged | 2026-12-29 | — | Closes #95；19 tests。 |
| #100 | feat: R2-18 complete Dreaming cloud UI | feat/r2-18-cloud-dream | merged | 2026-12-29 | — | Closes #96。 |
| #101 | feat: R2-15 complete cloud projects UI | feat/r2-15-cloud-projects | merged | 2026-12-29 | — | Closes #97。 |
| #102 | feat: R2-17 complete Takeoff cloud project UI | feat/r2-17-cloud-takeoff | merged | 2026-12-29 | — | Closes #99。 |
| #105 | feat: R2-21 complete workflows page with cloud connection gate | feat/r2-21-cloud-workflows-shell | merged | 2026-12-29 | — | Closes #103。 |
| #106 | fix: R2-06 restore standalone onboarding flow | feat/r2-06-onboarding-page | merged | 2026-12-29 | — | Closes #104。 |
| #109 | feat: R2-20 complete software factories cloud UI | feat/r2-20-cloud-factories | merged | 2026-12-29 | — | Closes #107。 |
| #110 | test: R2-28 add composer menu and select control tests | feat/r2-28-ui-tests | merged | 2026-12-29 | — | Closes #108；42 passed。 |
| #112 | feat: R2-11 add backend cloud auth and cloud data commands | feat/r2-11-cloud-commands | merged | 2026-12-29 | — | Closes #111；增量 bf12e91（state 校验/深链自动完成），18 passed。 |
| #114 | fix: R2-02 make settings dialog scrollable with auto-hiding scrollbar | feat/r2-02-settings-scroll | merged | 2026-12-29 | — | Closes #113；无头 Edge 实测滚动正常。 |
| #116 | feat: R2-16 complete cloud workflow run UI | feat/r2-16-cloud-workflow | merged | 2026-12-29 | — | Closes #115。 |
| #118 | docs: R2-27 round-2 visual QA checklist and screenshots | feat/r2-27-visual-qa | merged | 2026-12-29 | — | Closes #117。 |
| #120 | feat: R2-25 add sign-in, onboarding and cloud UI i18n strings | feat/r2-25-auth-i18n | merged | 2026-12-29 | — | Closes #119；catalog 690。 |
| #138 | chore: R3-19 register S49-S52 and document OAuth configuration | feat/r3-19-conventions | merged | 2026-12-30 | — | Closes #135；audit S01–S53 全部 complete。 |
| #123 | feat: R3-08 add native folder picker backend command | feat/r3-08-folder-picker-backend | merged | 2026-12-30 | — | Closes #122；backend/test/folder-picker 16 passed。 |
| #125 | feat: R3-01 centralize GitHub OAuth config and status command | feat/r3-01-oauth-backend | merged | 2026-12-30 | — | Closes #121；17 tests。 |
| #126 | feat: R3-03 add login route guard requiring sign-in before chat | feat/r3-03-auth-gate | merged | 2026-12-30 | — | Closes #124；10 tests。 |
| #129 | fix: R3-02 remove hardcoded OAuth client display from GitHub settings | feat/r3-02-settings-oauth | merged | 2026-12-30 | — | Closes #127。 |
| #130 | feat: R3-06 add auth state helpers to account store | feat/r3-06-account-store | merged | 2026-12-30 | — | Closes #128；12 tests。 |
| #133 | feat: R3-09 use native folder picker for Open folder | feat/r3-09-folder-picker-frontend | merged | 2026-12-30 | — | Closes #131。 |
| #136 | test: R3-14 add login gate and OAuth config tests | feat/r3-14-auth-tests | merged | 2026-12-30 | — | Closes #134；smoke 8/8。 |
| #137 | feat: R3-05 make browser GitHub OAuth the primary sign-in flow | feat/r3-05-signin-page | merged | 2026-12-30 | — | Closes #132。 |
| #141 | feat: R3-07 connect sign-in, onboarding and app entry flow | feat/r3-07-onboarding-flow | merged | 2026-12-30 | — | Closes #139。 |
| #142 | feat: R3-04 gate shell UI behind GitHub sign-in state | feat/r3-04-auth-gate-ui | merged | 2026-12-30 | — | Closes #140；后续修复 PR #163。 |
| #144 | fix: R3-12 fix pull requests heading overlapping icon | feat/r3-12-pr-overlap | merged | 2026-12-30 | — | Closes #143。 |
| #146 | test: R3-20 add fake GitHub OAuth server and flow tests | feat/r3-20-oauth-flow-fake | merged | 2026-12-30 | — | Closes #145；smoke 8 checks。 |
| #149 | docs: R3-17 document OAuth login design, gate and folder picker | feat/r3-17-docs-oauth | merged | 2026-12-30 | — | Closes #147。 |
| #150 | feat: R3-13 add round-3 auth gate, OAuth and folder picker i18n strings | feat/r3-13-i18n | merged | 2026-12-30 | — | Closes #148。 |
| #153 | feat: R3-16 unify cloud auth entry with GitHub OAuth sign-in | feat/r3-16-cloud-auth-unify | merged | 2026-12-30 | — | Closes #151。 |
| #154 | feat: R3-10 build workspace picker dialog for new sessions | feat/r3-10-workspace-picker-ui | merged | 2026-12-30 | — | Closes #152；后续 #156。 |
| #156 | feat: R3-10 integrate native folder picker into WorkspacePickerPanel | feat/r3-10-workspace-picker-ui | merged | 2026-12-30 | — | Closes #155。 |
| #159 | fix: R3-11 make composer menus visible and wire New session picker | feat/r3-11-newsession-menu | merged | 2026-12-30 | — | Closes #157。 |
| #160 | test: R3-15 add round-3 UI regression tests | feat/r3-15-ui-tests | merged | 2026-12-30 | — | Closes #158；23 tests。 |
| #161 | docs: R3-09 document WorkspacePickerDialog and WorkspacePickerPanel | feat/r3-09-folder-picker-frontend | merged | 2026-12-30 | — | README 补充。 |
| #163 | fix: R3-04 let RequireAuth redirect unauthenticated shell routes to /sign-in | fix/r3-04-auth-gate-redirect | merged | 2026-12-30 | — | AppShell 未登录时渲染 children，由 RequireAuth 地址栏重定向。 |
| #165 | docs: R3-18 round-3 visual QA checklist and screenshots | feat/r3-18-visual-qa | merged | 2026-12-30 | — | Closes #164；跨轮逐项复测通过。 |
| #167 | feat: R4-01 embed default GitHub OAuth app credentials with env override | feat/r4-01-oauth-hardcode | merged | 2026-12-30 | — | Closes #166；oauthConfig 内置默认 Client ID/Secret，优先级 env > settings > builtin，`github_oauth_config` 仅返回状态与来源；tsc、vitest 43 passed、smoke-login-gate 11/11。 |
| #170 | feat: R4-19 conversation tool registry and barrel exports | feat/r4-19-conv-index | merged | 2026-12-30 | — | Closes #169；对话工具卡片注册表与统一导出。 |
| #171 | chore: R4-30 register conversation UI domains and update conventions | feat/r4-30-conventions | merged | 2026-12-30 | — | Closes #168；audit-coverage 登记 S54/S55 并兼容 54-conv-*.md，CHANGELOG 3.4.0，README OAuth 默认凭据说明，COVERAGE/INDEX 重生成；`node tools/audit-coverage.mjs --write --write-index` 通过。 |
| #173 | test: R4-25 conversation component and tool card regression tests | feat/r4-25-conv-tests | merged | 2026-12-30 | — | Closes #172；对话组件与工具卡片回归测试。 |
| #175 | feat: R4-07 restore read/write/edit/delete file tool cards | feat/r4-07-conv-tool-files | merged | 2026-12-30 | — | Closes #174；Read/Write/Edit/Delete 文件工具卡片。 |
| #177 | feat: R4-12 restore model change and system error rows | feat/r4-12-conv-model-change | merged | 2026-12-30 | — | Closes #176；模型切换行与系统错误行。 |
| #180 | feat: R4-21 restore conversation status bar and usage summary | feat/r4-21-conv-status | merged | 2026-12-30 | — | Closes #178；ConversationStatusBar 与 UsageSummary，docs 54-conv-status。 |
| #181 | feat: R4-05 restore reasoning/thinking blocks | feat/r4-05-conv-thinking | merged | 2026-12-30 | — | Closes #179；ThoughtRow / ReasoningBlock。 |
| #184 | feat: R4-08 restore bash/terminal tool card | feat/r4-08-conv-tool-bash | merged | 2026-12-30 | — | Closes #182；Bash/终端工具卡片。 |
| #186 | feat: R4-16 restore tool approval card and permission prompt | feat/r4-16-conv-approvals | merged | 2026-12-30 | — | Closes #183；工具审批卡片与权限提示。 |
| #188 | feat: R4-18 extend conversation types, ingest and formatters | feat/r4-18-conv-types | merged | 2026-12-30 | — | Closes #187；对话数据模型、事件 ingest 与格式化纯函数。 |
| #189 | feat: R4-06 restore tool call row and hook tool registry | feat/r4-06-conv-toolcall | merged | 2026-12-30 | — | Closes #185；ToolCallRow 分发器接入工具注册表。 |
| #192 | docs: R4-02 catalog original conversation UI components | feat/r4-02-conv-catalog | merged | 2026-12-30 | — | Closes #190；原版对话区组件调研清单。 |
| #193 | feat: R4-17 expand conversation and tool icons | feat/r4-17-conv-icons | merged | 2026-12-30 | — | Closes #191；对话与工具图标扩展。 |
| #196 | feat: R4-15 restore plan/todo tool card | feat/r4-15-conv-todo-plan | merged | 2026-12-30 | — | Closes #194；Plan/Todo 工具卡片，docs 54-conv-todo-plan。 |
| #198 | feat: R4-04 restore message bubble presentation | feat/r4-04-conv-message-bubble | merged | 2026-12-30 | — | Closes #195；消息气泡与悬停操作行。 |
| #199 | feat: R4-20 add conversation file preview and open-file hook | feat/r4-20-conv-file-preview | merged | 2026-12-30 | — | Closes #197；对话内文件预览与打开文件 hook。 |
| #202 | feat: R4-29 restore message actions row and clipboard hook | feat/r4-29-conv-message-actions | merged | 2026-12-30 | — | Closes #200；消息操作行与剪贴板 hook。 |
| #203 | feat: R4-03 restore conversation timeline and loading rows | feat/r4-03-conv-timeline | merged | 2026-12-30 | — | Closes #201；时间线容器、工具调用分组、空态与加载组件，docs 54-conv-timeline。 |
| #206 | R4-14: 还原消息附件与资源引用芯片 | feat/r4-14-conv-attachments | merged | 2026-12-30 | — | Closes #204；附件与资源引用芯片。 |
| #207 | feat: R4-24 restore chat detail page and conversation empty state | feat/r4-24-conv-chat-page | merged | 2026-12-30 | — | Closes #205；对话详情页与空态。 |
| #209 | feat: R4-09 restore search and web tool cards | feat/r4-09-conv-tool-search | merged | 2026-12-30 | — | Closes #208；搜索与 Web 工具卡片，docs 54-conv-tool-search。 |
| #212 | feat: R4-23 restore conversation error row and retry state | feat/r4-23-conv-errors | merged | 2026-12-30 | — | Closes #211；ConversationErrorRow 与重试状态。 |
| #213 | feat: R4-13 restore conversation markdown rendering | feat/r4-13-conv-markdown | merged | 2026-12-30 | — | Closes #210；MarkdownLite 流式渲染。 |
| #215 | feat: R4-28 align session events for reasoning, tool lifecycle and plan updates | feat/r4-28-conv-backend-events | merged | 2026-12-30 | — | Closes #214；后端 session_event 对齐 reasoning、工具生命周期与 plan/todo 更新。 |
| #219 | docs: R4-26 add round-4 visual QA for conversation components | feat/r4-26-conv-qa | merged | 2026-12-30 | — | Closes #216；docs/qa/round4 清单与截图，docs 55。 |
| #220 | feat: R4-27 add conversation and tool card i18n strings | feat/r4-27-conv-i18n | merged | 2026-12-30 | — | Closes #217；对话区与工具卡片 i18n 文案。 |
| #221 | feat: R4-10 restore MCP tool card and elicitation dialog | feat/r4-10-conv-tool-mcp | merged | 2026-12-30 | — | Closes #218；MCP 工具卡片与 elicitation 交互，docs 54-conv-tool-mcp。 |
| #223 | feat: R4-22 restore question/ask-user tool card | feat/r4-22-conv-questions | merged | 2026-12-30 | — | Closes #222；ask_user 提问工具卡片。 |
| #225 | feat: R4-11 restore diff and file changes tool cards | feat/r4-11-conv-tool-diff | merged | 2026-12-30 | — | Closes #224；diff 与文件变更卡片，docs 54-conv-tool-diff。 |
| #233 | chore: R5-20 register desktop and conversation tool domains, update changelog | feat/r5-20-conventions5 | merged | 2026-12-30 | — | Closes #232；audit S56–S58 登记，CHANGELOG 3.5.0，README/README-ZH 桌面端默认运行说明。 |
| #280 | fix: R5-23 keep conversation content above composer and auto-scroll | feat/r5-fix-chat-scroll | merged | 2026-12-30 | — | 第五轮合并。 |
| #278 | fix: R5-22 prevent slash menu option rows from shrinking/overlapping | feat/r5-fix-slash | merged | 2026-12-30 | — | 第五轮合并。 |
| #276 | fix: R5-24 list_dir falls back to generic List dir card | feat/r5-fix-view-alias | merged | 2026-12-30 | — | 第五轮合并。 |
| #274 | docs: R5-19 add round-5 visual QA for slash menu, tool cards and desktop | feat/r5-19-visual-qa5 | merged | 2026-12-30 | — | 第五轮合并。 |
| #272 | test: R5-21 reconcile round-5 tests with merged implementations | feat/r5-fix-tests | merged | 2026-12-30 | — | 第五轮合并。 |
| #270 | fix: R5-14 delegate desktop.mjs --dev to scripts/dev.mjs (avoid recursive Electron launch) | feat/r5-14-desktop-electron | merged | 2026-12-30 | — | 第五轮合并。 |
| #269 | feat: R5-14 add Electron desktop shell as default app runtime | feat/r5-14-desktop-electron | merged | 2026-12-30 | — | 第五轮合并。 |
| #267 | fix: R5-08 restore MCP, plan, approval and question cards per bundle | feat/r5-08-mcp-plan-cards | merged | 2026-12-30 | — | 第五轮合并。 |
| #265 | docs: R5-13 audit conversation CSS classes against original styles | feat/r5-13-conv-css-audit | merged | 2026-12-30 | — | 第五轮合并。 |
| #263 | fix: R5-11 align message and thinking rows with original bundle styling | feat/r5-11-message-polish | merged | 2026-12-30 | — | 第五轮合并。 |
| #261 | fix: R5-01 restore slash command menu layout per original bundle | feat/r5-01-slash-menu | merged | 2026-12-30 | — | 第五轮合并。 |
| #259 | fix: R5-03 restore list_dir/view/read file tool rendering per bundle | feat/r5-03-view-tool | merged | 2026-12-30 | — | 第五轮合并。 |
| #257 | fix: R5-05 restore bash tool card per original bundle | feat/r5-05-bash-card | merged | 2026-12-30 | — | 第五轮合并。 |
| #255 | fix: R5-04 restore write/edit/delete file tool cards per bundle | feat/r5-04-write-tools | merged | 2026-12-30 | — | 第五轮合并。 |
| #253 | fix: R5-02 restore tool card shell and generic row per original bundle | feat/r5-02-tool-card-shell | merged | 2026-12-30 | — | 第五轮合并。 |
| #252 | fix: R5-12 align markdown code blocks and typography with original bundle | feat/r5-12-markdown-polish | merged | 2026-12-30 | — | 第五轮合并。 |
| #250 | feat: R5-18 add round-5 slash menu, tool card and desktop strings | feat/r5-18-i18n-round5 | merged | 2026-12-30 | — | 第五轮合并。 |
| #247 | fix: R5-06 restore search and web tool cards per original bundle | feat/r5-06-search-web | merged | 2026-12-30 | — | 第五轮合并。 |
| #245 | test: R5-17 add slash menu, tool card and desktop shell contract tests | feat/r5-17-tests-round5 | merged | 2026-12-30 | — | 第五轮合并。 |
| #243 | fix: R5-10 restore slash command definitions from original bundle | feat/r5-10-slash-data | merged | 2026-12-30 | — | 第五轮合并。 |
| #242 | fix: R5-07 restore diff and file changes tool cards per bundle | feat/r5-07-diff-cards | merged | 2026-12-30 | — | 第五轮合并。 |
| #239 | feat: R5-15 桌面端构建配置与资源路径校验 | feat/r5-15-desktop-build | merged | 2026-12-30 | — | 第五轮合并。 |
| #238 | fix: R5-09 fix chat layout so composer never covers conversation content | feat/r5-09-chat-layout | merged | 2026-12-30 | — | 第五轮合并。 |
| #235 | feat: R5-16 make desktop the default dev/start runtime | feat/r5-16-desktop-dev-scripts | merged | 2026-12-30 | — | 第五轮合并。 |
| #231 | docs: R4-33 record round-4 issues, PRs and regenerate index | feat/r4-fix-docs | merged | 2026-12-30 | — | 第五轮合并。 |
| #282 | chore: R6-19 register round-6 domains and update changelog/conventions | feat/r6-19-conventions | open | 2026-12-30 | — | Closes #281；audit-coverage 登记 S59–S65 并重生成 COVERAGE/INDEX，CHANGELOG 3.6.0，README/README-ZH 第六轮说明，package.json 3.6.0；`node tools/audit-coverage.mjs --write --write-index` 通过。 |
| #336 | chore: R7-10 register round-7 domains, i18n and docs conventions | feat/r7-10-conventions | open | 2026-12-30 | — | Closes #335；audit-coverage 登记 S66–S73 并重生成 COVERAGE/INDEX；CHANGELOG 3.7.0；README/README-ZH 第七轮说明；i18n 新增 28 条（21 条 bundle 逐字 + 7 条注明）；docs/research/27-i18n.md §14；tests/r7-conventions.test.ts 通过。 |
| #346 | feat: R7-07 extract original system prompt and use it in agent requests | feat/r7-07-system-prompt | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #344 | fix: R7-04 display thinking/reasoning blocks from streamed events | feat/r7-04-thinking | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #342 | fix: R7-01 persist GitHub login session across restarts | feat/r7-01-login-persist | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #340 | feat: R7-08 default every launch to Electron desktop app | feat/r7-08-desktop-default | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #338 | fix: R7-05 stop rendering duplicate tool result rows below tools | feat/r7-05-tool-results | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #334 | fix: R7-02 open account menu upward from sidebar footer | feat/r7-02-account-menu | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #332 | feat: R7-06 composer footer clickable controls and workspace preselect | feat/r7-06-composer-controls | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #330 | feat: R7-03 remove Projects section and project entries from sidebar | feat/r7-03-remove-projects | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #328 | docs: R6-18 round-6 visual QA (clean cards, workspace grouping, composer, mode, context, SSE) | feat/r6-18-visual-qa | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #326 | chore: R7-09 safe worktree cleanup script | feat/r7-09-worktree-cleanup | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #322 | test: R6-21 align CSS and SSE tests with merged implementation | feat/r6-fix-tests | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #320 | feat: R6-13 restore composer footer with model, mode and context | feat/r6-13-composer-footer | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #318 | fix: R6-14 align chat layout density and width with original bundle | feat/r6-14-chat-layout | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #316 | feat: R6-07 follow-up consume R6-08 workspace fields in sidebar tree | feat/r6-07-sidebar-workspaces-r608 | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #314 | feat: R6-16 add round-6 workspace, sidebar, mode, context and SSE strings | feat/r6-16-i18n | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #312 | feat: R6-20 restore workspace picker dialog per original bundle | feat/r6-20-workspace-picker | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #311 | docs: R6-15 full audit of original JS/CSS/HTML against rebuilt UI | feat/r6-15-full-audit | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #308 | feat: R6-09 workspace switcher and new-session-in-workspace in composer | feat/r6-09-new-session-workspace | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #307 | feat: R6-12 add composer context usage indicator and popover | feat/r6-12-context-ui | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #304 | fix: R6-03 clean bash/search/web/mcp tool cards per original bundle | feat/r6-03-bash-search-clean | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #302 | fix: R6-04 clean diff/plan/approval/question cards per original bundle | feat/r6-04-misc-cards-clean | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #300 | feat: R6-06 add SSE client and merge events with WS transport | feat/r6-06-sse-frontend | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #298 | fix: R6-02 strip raw arguments and show only original tool output | feat/r6-02-generic-clean | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #296 | feat: R6-07 group sidebar sessions by workspace per original bundle | feat/r6-07-sidebar-workspaces | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #294 | feat: R6-05 add SSE event stream endpoint bridging server events | feat/r6-05-sse-backend | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #292 | feat: R6-08 add workspace-grouped session data and create-in-workspace RPC | feat/r6-08-sidebar-data | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #291 | feat: R6-11 add context window usage computation and commands | feat/r6-11-context-usage | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #290 | fix: R6-01 render file write/edit cards as clean diffs per original bundle | feat/r6-01-write-diff | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #286 | test: R6-17 round-6 workspace, mode, context, SSE and tool card tests | feat/r6-17-tests | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #284 | feat: R6-10 add composer mode switch control per original bundle | feat/r6-10-mode-switch | merged | 2026-12-30 | — | 第六/七轮合并。 |
| #349 | chore: R8-16 register round-8 streaming/tool domains and update conventions | feat/r8-16-conventions | open | 2026-12-30 | — | Closes #349；audit-coverage 登记 S74–S89 并修复 slug 归属冲突，重生成 COVERAGE/INDEX，CHANGELOG 3.8.0，README/README-ZH 第八轮说明，package.json 3.8.0，tests/r8-conventions.test.ts 通过。 |
| #369 | fix: R8-24 unify tool card started format and add create copy button | feat/r8-24-fix-format | merged | 2026-12-31 | — | 第八轮合并。 |
| #367 | fix: R8-23 tool card Duration/Started meta and running group auto-expand | feat/r8-23-fix-duration | merged | 2026-12-31 | — | 第八轮合并。 |
| #365 | fix: R8-22 preserve session history message timing and tool metadata | feat/r8-22-fix-history | merged | 2026-12-31 | — | 第八轮合并。 |
| #363 | fix: R8-25 proxy /events and /sse in Vite dev server | feat/r8-25-fix-proxy | merged | 2026-12-31 | — | 第八轮合并。 |
| #361 | docs: R8-15 add round-8 visual QA for streaming diff and tool cards | feat/r8-15-qa | merged | 2026-12-31 | — | 第八轮合并。 |
| #359 | chore: R8-16 register round-8 streaming/tool domains and update conventions | feat/r8-16-conventions | merged | 2026-12-31 | — | 第八轮合并。 |
| #357 | perf: R8-13 smooth token rendering in message bubbles per frame | feat/r8-13-smooth-message | merged | 2026-12-31 | — | 第八轮合并。 |
| #356 | perf: R8-04 stream SSE tokens smoothly at upstream speed | feat/r8-04-sse-smooth | merged | 2026-12-31 | — | 第八轮合并。 |
| #354 | feat: R8-14 add round-8 streaming and tool card strings | feat/r8-14-i18n | merged | 2026-12-31 | — | 第八轮合并。 |
| #351 | feat: R8-19 add line diff and streaming diff helpers | feat/r8-19-line-diff | merged | 2026-12-31 | — | 第八轮合并。 |
| #348 | test: R8-05 streaming diff and smooth SSE contract tests | feat/r8-05-stream-tests | merged | 2026-12-31 | — | 第八轮合并。 |
