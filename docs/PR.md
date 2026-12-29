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
| #46 | chore: T30 align native layer, UI kit, docs audit and repo conventions | feat/t30-s36-s40-docs-qa | open | 2026-12-29 | — | Closes #45；tsc frontend 0 错误，vitest tests 49/49 通过，audit-coverage S01–S42 已重生成。 |
