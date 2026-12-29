# tools

Repository maintenance and audit scripts (Node ESM, zero third-party dependencies).

- `audit-coverage.mjs` — maps the 1854 extracted bundle assets to domains S01–S42 using `github-app-no-soure/files/github-exe-extracted/_report.json`. Supports `--json`, `--markdown`, `--write` (regenerate `docs/COVERAGE.md`) and `--write-index` (regenerate `docs/INDEX.md`). The bundle path is resolved from `COPILOT_EXTRACTED_DIR`, the repo root, or a sibling `github-copilot-opensoure` checkout, so it also runs inside git worktrees.
- `css-verify.mjs` — verifies the original CSS files under `frontend/src/styles/original` against the baseline token stream; `--list` / `--json` report per-file status.

See `docs/subsystems/39-docs-audit.md` for the classification rules and `docs/CSS-REWRITE.md` for CSS verification.
