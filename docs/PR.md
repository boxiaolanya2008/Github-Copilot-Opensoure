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
| #171 | chore: R4-30 register conversation UI domains and update conventions | feat/r4-30-conventions | open | 2026-12-30 | — | Closes #168；audit-coverage 登记 S54/S55 并兼容 54-conv-*.md，CHANGELOG 3.4.0，README OAuth 默认凭据说明，COVERAGE/INDEX 重生成；`node tools/audit-coverage.mjs --write --write-index` 通过。 |
| #233 | chore: R5-20 register desktop and conversation tool domains, update changelog | feat/r5-20-conventions5 | open | 2026-12-30 | — | Closes #232；audit S56–S58 登记（56-*.md 多文件按编号归入），CHANGELOG 3.5.0，README/README-ZH 桌面端默认运行与网页模式说明，docs/ISSUES.md、docs/PR.md 追加本任务记录；`node tools/audit-coverage.mjs --write --write-index` 通过（hashChunks=56 unresolved=0）；其余第五轮记录待协调者合并后统一登记。 |
