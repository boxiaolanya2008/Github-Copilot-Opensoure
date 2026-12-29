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
| #72 | chore: R2-30 register S43-S47, update changelog/readme and repo conventions | feat/r2-30-conventions | open | 2026-12-29 | — | Closes #70；audit-coverage --write --write-index 可运行（complete 42 / partial 0 / missing 5），其余本轮 Issue/PR 由协调者合并后登记。 |
