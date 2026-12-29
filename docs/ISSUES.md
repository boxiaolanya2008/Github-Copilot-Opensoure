# Issues Log

Tracked reconstruction issues. When GitHub access (`gh`) is unavailable, entries record local commit hashes and
stay in `open` status until pushed.

## Format

- `#`: GitHub issue number (`gh issue create`), or `local:<commit>` when `gh` is unavailable.
- `Status`: `open` | `fixed` | `closed`.
- `Priority`: `P0` | `P1` | `P2` | `P3`.
- `Created`: `YYYY-MM-DD` (absolute date).
- `Notes`: scope, files touched, fix/verification summary and PR link.
- One row per issue; append new rows at the bottom, keep the header table intact.

| # | Title | Status | Priority | Created | Notes |
|---|---|---|---|---|---|
| #45 | T30: S36–S40 原生/测试/Mock/文档审计/视觉 QA + 仓库约定收尾 | fixed | P2 | 2026-12-29 | UI kit / window / native 对照原版 chunk 收尾；audit-coverage 登记 S41/S42 并重生成 INDEX/COVERAGE；README rebuilt/ 路径修正与目录 README；LF 修复 vitest。见 PR #46，commit 99fb9cc。 |
