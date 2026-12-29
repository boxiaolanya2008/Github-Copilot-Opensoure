# frontend/src/stores

Global domain stores. All stores are plain objects created with `createStore`/`createPersistedStore` from `@/lib/store` and consumed through hooks.

| File | Purpose |
|---|---|
| `appStore.ts` | Connection status, bootstrap state, settings cache, accounts, first-paint theme state and DOM theme application, onboarding flag, sidebar selection. |
| `uiStore.ts` | Shell UI state equivalent to the original `ShellUiStore` (sidebar collapse, command palette, dialogs, fullscreen, window activity) plus right panel and toast extensions. |
| `settingsStore.ts` | Settings values and live theme application (S06). |
| `rightPanelStore.ts` | Persisted right panel open/tab/width state. |
| Other `*Store.ts` | Domain stores owned by their respective subsystems (accounts, canvas, extensions, feature flags, inbox, notifications, repositories, sessions, spaces, voice, workspaces). |

Contracts and original-bundle mapping: [docs/subsystems/05-state.md](../../../docs/subsystems/05-state.md).
