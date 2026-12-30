# 94 — Session status bar — subsystem registry

Registry entry for R9-A-09 (session status bar rework, round 9 A domain S94).

## Owned files

- `frontend/src/features/conversation/ConversationStatusBar.tsx` — status dot, mode label, model button
  and menu, context ring and popover, Stop/Retry.
- `frontend/src/features/conversation/index.ts` — barrel exports `ConversationStatusBar`,
  `formatElapsedMs`, `ConversationStatus`, `ConversationStatusBarProps`.
- `frontend/src/features/conversation/README.md` — module notes.
- `frontend/src/features/composer/useComposerModels.ts` — catalog hook plus `resolveModelOption`,
  `describeModelLabel`, `MODEL_CATALOG_CHANGE_EVENTS`, server-event refresh.
- `tests/r9a-status-bar.test.ts` — contract tests.

Not modified: `ComposerContextMenu.tsx`, `UsageSummary.tsx`, `MessageComposer.tsx`,
`ChatDetailPage.tsx` (mounted by R9-B-01 per the props contract in `docs/research/94-session-status-bar.md`).

## DOM / test ids

| Element | test id / role | Notes |
| --- | --- | --- |
| Root | `conversation-status-bar`, `role="status"` | `data-status`, `aria-busy` |
| Status dot | `conversation-status-dot` | tone by status: busy accent, error danger, retryable attention, done success, idle neutral |
| Mode | `conversation-status-mode` | `modeLabel` → `MODE_LABELS[mode]` → capitalized mode → `Interactive` |
| Model button | `conversation-status-model-button` | label from `describeModelLabel` / resolved option / legacy `model` |
| Model menu | `conversation-status-model-menu`, `role="menu"` | items `conversation-status-model-option`, `role="menuitemradio"`, `aria-checked` |
| Settings fallback | `conversation-status-open-model-settings`, `role="menuitem"` | only when catalog empty and not loading; text `Open Settings → Model providers` |
| Context ring | `status-context-ring` | only when `sessionId` present; `aria-label` contains `${percent}%` |
| Context popover | `status-context-popover`, `role="dialog"` | `UsageSummary`, `Loading context usage…`, or `Context usage unavailable` + `Retry` |
| Elapsed | `conversation-status-elapsed` | unchanged |
| Stop / Retry | `conversation-status-stop`, `conversation-status-retry` | unchanged one-shot stop guard |

## Events

`useComposerModels` reloads on `active_model_changed`, `model_provider_upserted`,
`model_provider_deleted`, `provider_upserted`, `provider_deleted` via `onServerEvent`, cleaning up on
unmount.

## Verification

- `npx vitest run tests/r9a-status-bar.test.ts`
- `npx vitest run tests/conversation-css.test.ts tests/r6-mode-context.test.ts` (no class/mode regressions)
- `npx tsc --noEmit -p frontend/tsconfig.json`
