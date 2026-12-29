# Chat UI Components

Presentational components for the sessions/chats pages, styled with `chats-*` classes in `chats.css` on top of the
workspace design tokens.

## Exports (`index.ts`)

- `SessionStatusBadge` — colored pill for a `SessionStatus` (tone from `sessionStatusTone`, optional subtle variant).
- `SessionRow` — session list item: title link to `/chats/:id`, status, model, relative update time, id, message count,
  workspace, Stop (when running) and Delete actions.
- `SessionList` — renders session rows with loading skeleton, error + retry, and empty states; compact mode for the
  `ChatDetailPage` sidebar.
- `SessionGrid` — responsive card grid with status badge, metadata, Open link, and Remove from grid.

`chats.css` is imported by `index.ts`, so importing any component from `@/features/chats` loads the styles.

## Consumers

- `frontend/src/pages/ChatsPage.tsx`
- `frontend/src/pages/ChatDetailPage.tsx` (also uses `features/conversation` and `features/composer`)
- `frontend/src/pages/GridPage.tsx`

State and RPC calls live in `frontend/src/stores/sessionStore.ts`; these components only render props and emit
callbacks.
