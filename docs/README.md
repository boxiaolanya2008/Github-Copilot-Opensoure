# docs

Project documentation registry. Every subsystem has one research note (`research/NN-<slug>.md`) and one subsystem document (`subsystems/NN-<slug>.md`).

| File / Directory | Content |
|---|---|
| `INDEX.md` | Generated document index for S00–S42 (regenerate with `node tools/audit-coverage.mjs --write-index`). |
| `COVERAGE.md` | Generated asset-to-domain coverage matrix (regenerate with `node tools/audit-coverage.mjs --write`). |
| `PLAN.md`, `SPEC.md` | Approved plan and fidelity/protocol specification (maintained by planner/coordinator, not coding workers). |
| `research/` | Read-only survey notes per domain plus `ASSET-INVENTORY.md`. |
| `subsystems/` | Registry document per reconstructed subsystem. |
| `ISSUES.md`, `PR.md` | Issue and pull-request logs. |
| `VERIFICATION.md`, `VERIFY-*.md`, `CLEANUP*.md`, `CSS-REWRITE.md`, `RUNTIME-SPEC.md`, `qa/` | Verification reports, cleanup audits, CSS rewrite notes and screenshots. |
