# Copilot Desktop Reconstruction

A clean-room, renamed reconstruction of the application whose minified frontend bundle lives in
`github-app-no-soure/files/github-exe-extracted/` (GitHub Copilot desktop, Tauri/wry webview, 1567 JS chunks).

The goal is a runnable full-stack TypeScript monorepo under `rebuilt/`:

- `rebuilt/frontend` — React + Vite SPA recreating every route, view, component, store and CSS design token.
- `rebuilt/backend` — Node.js WebSocket command server + SQLite persistence implementing the RPC surface that the
  bundle invokes (discovered from `wsInvoke` / `useWebSocketTransport` and all `invoke` call sites).
- `rebuilt/shared` — shared protocol, schema and domain-type package.

## Repository layout

| Path | Purpose |
|---|---|
| `github-app-no-soure/` | Original extracted bundle and artifacts (read-only source material) |
| `docs/` | Subsystem registry, research notes, PLAN, SPEC, ISSUES, PR logs |
| `docs/research/` | Read-only survey reports produced by planner members |
| `docs/subsystems/` | One registry document per reconstructed subsystem |
| `rebuilt/` | The reconstructed application monorepo |

## Process

1. 30 read-only `[planner]` members survey every file in `github-app-no-soure/` and write
   `docs/research/NN-<domain>.md` plus plan tasks.
2. Coordinator synthesizes `docs/PLAN.md` and `docs/SPEC.md`; `[qa]` members score them.
3. After approval, 30 coding workers build `rebuilt/` module by module with redesigned identifiers.

See [README-ZH.md](README-ZH.md) for the Chinese overview, [docs/INDEX.md](docs/INDEX.md) for the subsystem
registry, and [CHANGELOG.md](CHANGELOG.md) for progress.

## License

See [LICENSE](LICENSE) (1Titan Open Source License 1.0).
