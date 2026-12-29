# backend/src/commands

Auto-loaded command modules. Each file exports `registerCommands(registry, { db, broadcast })` and registers handlers with `registry.register(type, (params, ctx) => data)`; thrown errors become `{ request_id, error, error_code, data: null }`.

| Module | Command surface |
|---|---|
| `app.ts`, `core.ts` | Bootstrap, kv/records, app metadata |
| `accounts.ts` | GitHub PAT and OAuth device-flow auth, active account |
| `provider.ts`→`providers.ts` | LLM model providers, model list, connection test |
| `sessions.ts`, `notifications.ts`, `settings.ts` | Sessions/messages, notifications, settings |
| `pullRequests.ts`, `workItems.ts`, `inbox.ts`, `repositories.ts`, `search.ts`, `insights.ts` | GitHub data (`docs/subsystems/16`, `33`) |
| `workspaces.ts`, `files.ts`, `git.ts`, `terminal.ts` | Workspace file/git/terminal operations |
| `canvases.ts`, `spaces.ts`, `extensions.ts`, `workflows.ts`, `voice.ts`, `browser.ts`, `gists.ts`, `diagnostics.ts`, `flags.ts` | Remaining feature RPCs |
