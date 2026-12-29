# Changelog

All notable changes to the reconstruction workspace are recorded here.

## [Unreleased]

### Added
- 2026-12-29: Workspace scaffolding (`LICENSE`, `README.md`, `README-ZH.md`, `AGENTS.md`, `CLAUDE.md`, `docs/INDEX.md`).
- 2026-12-29: Generated `docs/research/ASSET-INVENTORY.md` (1854 asset entries from `_report.json`).
- 2026-12-29: Phase 1 research — 30 read-only planner members surveying the extracted bundle.
- 2026-12-29: Workspace baseline for the TypeScript monorepo (`shared/`, `backend/`, `frontend/`, root `package.json`, `tsconfig.base.json`, `.gitignore`).
- 2026-12-29: Parallel reconstruction by 40 orchestrated members (T01–T40): shared protocol/domain/mock packages, Node.js WebSocket + SQLite backend commands, React/Vite frontend pages, features, stores and styles; identifiers renamed to domain semantics.
- 2026-12-29: Asset coverage audit tool `tools/audit-coverage.mjs` (Node ESM, no dependencies; supports `--json` and `--markdown`).
- 2026-12-29: `docs/COVERAGE.md` coverage matrix: 1854 extracted assets → 1852 assigned to 40 domains (incl. 56 pure-hash Mermaid chunks), 2 non-code metadata, 0 unclassified; 2968 auxiliary files inventoried (2934 runtime artifacts, 8 probe scripts/configs, 5 probe screenshots, 1 audit index; plus 20 files in `files/node_modules`).
- 2026-12-29: `docs/research/39-docs-audit.md` and `docs/subsystems/39-docs-audit.md` documenting audit method, classification rules and conclusions.
- 2026-12-29: `docs/INDEX.md` expanded to the full 01–40 subsystem registry with member, status and research/subsystem document links.
- 2026-12-29: Pure-hash chunk audit — all 56 `/assets/[A-Z0-9]{8}-*.js` chunks resolved by import/export graph to domain 26 (33 Mermaid diagram implementations + 23 shared runtime chunks), 0 uncovered; `tools/audit-coverage.mjs` now builds a reverse importer index (iterative fixed point) and emits `hashChunks` / `uncoveredHashChunks`, and `docs/COVERAGE.md` lists all 56 chunks plus an 未覆盖/待补 section.
- 2026-12-29: Re-export shim classification fixed — Mermaid/KaTeX/syntax shims are routed by their target chunk (Mermaid/KaTeX → 26, syntax → 40), removing 29 false assignments to 40; final totals 1852 assigned + 2 non-code metadata + 0 unclassified = 1854, 40/40 subsystem docs complete.
