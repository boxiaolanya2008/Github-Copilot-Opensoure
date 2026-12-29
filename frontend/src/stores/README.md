# frontend/src/stores

Global Zustand stores, one per domain (`accountStore`, `appStore`, `canvasStore`, `extensionStore`, `featureFlagStore`, `inboxStore`, `notificationStore`, `repositoryStore`, `rightPanelStore`, `sessionStore`, `settingsStore`, `spacesStore`, `uiStore`, `voiceStore`, `workspaceStore`).

Stores hold UI state that outlives a single route; all persisted and server state goes through the backend via `@/protocol/client`. See `docs/subsystems/05-state.md`.
