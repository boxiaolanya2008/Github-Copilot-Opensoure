# 94 — Session status bar rework (context ring popover, model switcher, clean copy)

Source: round-9 user screenshot 8, which showed the desktop bottom bar rendering
`5eb49650-…/No model Interactive ◯`: a raw session UUID plus the literal `/No model`, a static
ring that could not be opened, and no way to pick a model from the bar.

## Problems found

- `frontend/src/pages/ChatDetailPage.tsx` composed the bottom line itself from `{sessionId}/{modelLabel}`
  and fell back to `'No model'` when no model id was selected.
- `ConversationStatusBar.tsx` only rendered an optional `model` string, an elapsed label and Stop/Retry.
  Its `conversation-status-model` span was not interactive.
- The context gauge already existed inside `ComposerContextMenu.tsx` (`useContextUsage` + `UsageSummary`
  + `ContextGauge`), but nothing on the status bar reused it.
- `useComposerModels.ts` fetched the catalog once per mount and never reacted to
  `active_model_changed` / provider events emitted by the backend.

## Design

- `ConversationStatusBar` keeps every legacy prop (`status`, `model`, `elapsedMs`, `onStop`, `onRetry`,
  `className`) and adds `selectedModelId`, `sessionId`, `sessionTitle`, `mode`, `modeLabel`, `running`,
  `onSelectModel`, `onOpenModelSettings`.
- Layout: status dot → busy indicator (existing) → status label → model button → mode label →
  context ring (only when `sessionId` is set) → elapsed → right-aligned Stop / Retry.
- Model button label comes from `describeModelLabel` in `useComposerModels.ts`:
  `Loading models…` while loading with no catalog, `No models configured` when empty, the selected
  option's display label, the default model's label, or `Auto`. A legacy `model` string is only used as
  a fallback when it is not `No model`, not the session id and not a UUID.
- Model menu is `role="menu"` with `role="menuitemradio"` options (`aria-checked`); picking one calls
  `onSelectModel(modelId)`. The empty state shows `Open Settings → Model providers`, calling
  `onOpenModelSettings()`.
- Context ring reuses `useContextUsage(sessionId)` from `ComposerContextMenu.tsx` (not modified) and
  `UsageSummary` from `UsageSummary.tsx`; the raw `get_session_usage` payload is normalized to
  `ConversationUsage` locally. The ring button's `aria-label` always carries the used percentage.
  Clicking toggles a `role="dialog"` popover (`status-context-popover`) that shows the summary, a
  loading row, or `Context usage unavailable` with a `Retry` button; Escape and outside mousedown close
  the popover and the model menu.
- `useComposerModels.ts` keeps its existing exports/signatures and adds pure helpers
  `resolveModelOption(models, modelId)` and `describeModelLabel(state, selectedModelId)`. The hook
  subscribes to `onServerEvent` for `active_model_changed`, `model_provider_upserted`,
  `model_provider_deleted` (plus the short `provider_upserted` / `provider_deleted` aliases) and calls
  `reload()`; the effect returns the `onServerEvent` unsubscribe function.

## Integration contract (for ChatDetailPage / R9-B-01)

```tsx
<ConversationStatusBar
  status={running ? 'running' : 'idle'}
  sessionId={sessionId}
  sessionTitle={session?.title}
  mode={mode}
  selectedModelId={selectedModelId}
  running={running}
  elapsedMs={elapsedMs}
  onSelectModel={(modelId) => sessionActions.setModel?.(sessionId, modelId) /* or existing model setter */}
  onOpenModelSettings={() => navigate('/settings/model-providers')}
  onStop={handleStop}
  onRetry={handleRetry}
/>
```

The status bar itself never renders `sessionId` as text; it is only passed to hooks and used to reject a
UUID-shaped legacy `model` value.
