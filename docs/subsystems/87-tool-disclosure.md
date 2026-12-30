# 87 — Tool group / reasoning disclosure state（R8-18）

Owned paths: `frontend/src/features/conversation/toolDisclosureStore.ts`, `frontend/src/features/conversation/reasoningVisibility.ts`, `tests/tool-disclosure.test.ts`, `docs/research/87-tool-disclosure.md`.

## Purpose

Persist tool-call group expanded/collapsed state per `sessionId` + `groupKey` across re-renders and reloads, while keeping the original bundle's automatic defaults (running/latest group expands, completed groups collapse, user toggle pins the choice). Also aligns reasoning (`Thinking`) visibility persistence with the original `reasoning-visibility` store. Research notes and original-bundle evidence: `docs/research/87-tool-disclosure.md`.

## Storage

- localStorage key `tool-disclosure`, version `1`, payload `{ state: { sessions: { [sessionId]: { [groupKey]: boolean } } }, version }`.
- Missing/empty `sessionId` uses the global bucket `''`; sessions are isolated.
- Corrupt or non-boolean entries are ignored on read; writes normalize to booleans only.

## `toolDisclosureStore.ts` exports

| Export | Behavior |
|---|---|
| `useToolGroupExpanded(options)` / `useToolGroupExpanded(sessionId, groupKey, options?)` | Hook returning `[expanded, setExpanded]`; subscribes via `useSyncExternalStore` and exposes the resolved expansion state. Pass `{ sessionId, groupKey, running?, isLast?, forceOpen?, shouldOpen? }`. |
| `setToolGroupExpanded(sessionId, groupKey, expanded, storage?)` | Persist explicit user choice, notify subscribers, return the value written. |
| `resolveToolGroupExpanded(options, storage?)` | Precedence: stored user choice → `forceOpen` → `shouldOpen` → `running` → `isLast` → collapsed. |
| `getToolGroupExpanded(sessionId, groupKey, storage?)` | Stored explicit value or `undefined`. |
| `toggleToolGroupExpanded(sessionId, groupKey, options?, storage?)` | Flip resolved state, persist, return new state. |
| `clearToolGroupExpanded(sessionId, groupKey, storage?)` | Drop explicit value for one group (falls back to defaults). |
| `reset(sessionId?, storage?)` | Clear one session or all sessions, then notify. |
| `subscribe(listener)` | Change listener; returns unsubscribe. |
| `readToolDisclosure` / `writeToolDisclosure` / `normalizeToolDisclosure` | Pure read/write/normalize helpers. |

All pure functions accept an optional injected storage (`Pick<Storage, 'getItem' | 'setItem'>`); hooks use `localStorage` when available.

## `reasoningVisibility.ts` exports

Unchanged: `REASONING_VISIBILITY_STORAGE_KEY` (`reasoning-visibility`), `REASONING_VISIBILITY_VERSION` (`4`), `REASONING_COLLAPSED_SETTING_KEY` (`conversation.reasoning.collapsed`), `DEFAULT_REASONING_VISIBILITY`, `normalizeReasoningVisibility`, `readReasoningVisibility`, `writeReasoningVisibility`, `hasExpandedReasoning`, `markReasoningExpanded`, `subscribeReasoningExpansion`, `isReasoningCollapsedByDefault`, `installReasoningExpandedTracking`.

Added: `setReasoningExpanded(expanded, storage?)` (returns whether it changed), `toggleReasoningExpanded(storage?)` (returns new expanded state), `resetReasoningVisibility(storage?)` (restores default payload, notifies when it was expanded).

Migration rule matches the original store: only `hasExpandedReasoning === true` is accepted; `isVisible` is always `true`.

## Verification

```
npx tsc --noEmit -p frontend/tsconfig.json
npx vitest run tests/tool-disclosure.test.ts
```

`tests/tool-disclosure.test.ts` uses an injected in-memory storage to cover defaults, auto-expand rules, persisted toggle precedence, session isolation, global bucket, reset, corrupt payload recovery, subscriber notification, and reasoning visibility defaults/version 4/toggle/migration.
