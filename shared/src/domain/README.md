# shared/src/domain

One module per reconstructed domain, imported by both frontend features and backend command modules.

| Files | Domain |
|---|---|
| `accounts.ts`, `settings.ts`, `flags.ts` | Accounts/auth, settings, feature flags |
| `sessions.ts`, `workspaces.ts`, `terminal.ts`, `git.ts`, `files.ts` | Sessions/chat, workspace, terminal, git, files |
| `github.ts`, `pullRequests.ts`, `workItems.ts`, `inbox.ts`, `repositories.ts`, `search.ts` | GitHub REST data and views |
| `canvases.ts`, `spaces.ts`, `extensions.ts`, `workflows.ts`, `voice.ts`, `browser.ts`, `diagnostics.ts`, `notifications.ts`, `llm.ts` | Remaining feature domains |
| `swarm.ts` | Swarm multi-agent contracts: records, messages, graph builder, tool names |

Keep RPC command/event constants here so frontend and backend stay in sync.
