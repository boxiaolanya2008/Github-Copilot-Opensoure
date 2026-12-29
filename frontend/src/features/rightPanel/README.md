# rightPanel — Session right sidebar

Toggleable right panel for session and workspace views. Four tabs: **Files**, **Changes**, **Terminal**, **Context**.
State lives in `@/stores/rightPanelStore` and is persisted to `localStorage` under `copilot:right-panel`.

## Exports (`index.tsx`)

| Export | Kind | Description |
|---|---|---|
| `RightPanel` | component | `({ sessionId?, workspaceId?, className?, onClose? })`. Returns `null` while closed. Desktop: takes `width` px in the parent flex row (280–720). Narrow viewport (`<= 900px`): fixed right overlay with backdrop. |
| `RightPanelToggle` | component | `({ className?, label?, tab?, testId? })`. Header button with `aria-label="Toggle panel"`, `aria-pressed`, `data-testid="review-panel-toggle"`. Optional `tab` opens the panel on that tab. |
| `useRightPanel` | hook | `{ isOpen, activeTab, width, isNarrow, tabs, tabLabels, minWidth, maxWidth, keyboardStep, open, close, toggle, setActiveTab, setWidth }`. |
| `useRightPanelContext` | hook | Loads the session, workspace and GitHub account for the panel (real commands, no demo fallback). |
| `FilesTab`, `ChangesTab`, `TerminalTab`, `ContextTab` | components | Tab content, usable on their own. |
| `RightPanelEmptyState` | component | Shared real empty state with `Open workspace` (`/workspaces`), `Connect GitHub` (`/onboarding`) and `Open settings` (`/settings`) actions. |
| store re-exports | — | `rightPanelStore`, `openRightPanel`, `closeRightPanel`, `toggleRightPanel`, `setRightPanelTab`, `setRightPanelWidth`, constants and types from `@/stores/rightPanelStore`. |

## Mounting

```tsx
import { RightPanel, RightPanelToggle } from '@/features/rightPanel';

// Header actions
<RightPanelToggle tab="changes" />

// Page layout: flex row, main content flex-1, panel as sibling
<div className="flex h-full min-h-0 min-w-0">
  <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">{/* page */}</div>
  <RightPanel sessionId={sessionId} />
</div>
```

Use `workspaceId` instead of `sessionId` on workspace views. When only `sessionId` is given, the panel resolves the workspace from
`get_session` (`workspaceId`).

## Tab data sources

| Tab | Commands | Notes |
|---|---|---|
| Files | `workspaces.list_files` / `list_workspace_files` / `list_dir`, `workspaces.read_file` / `read_workspace_file` / `read_file` | Composes `FileTree` and `CodeFileViewer` from `@/features/viewers` (lazy folder expansion, syntax highlight, Ctrl+S save, binary/large-file guards) for code files; Markdown files render read-only via `MarkdownView` from `@/features/markdown`. Refresh remounts the tree and viewer. |
| Changes | `workspaces.get_changes` / `get_workspace_changes`, `workspaces.file_diff`, `get_diff_document_manifest` | File list with status/`+`/`−` stats; diff pane probes the real Git diff document commands and mounts `DiffViewer` from `@/features/diff`, otherwise falls back to a simple unified diff from `workspaces.file_diff`. Refresh re-loads both. |
| Terminal | `pty_spawn` / `pty_write` / … via `TerminalPane` from `@/features/terminal` | Requires a workspace; otherwise a real empty state. `shouldAutoFocus` follows the active tab like the original (`isActive`). |
| Context | `get_session`, `workspaces.get`, `list_accounts`, `list_session_models` / `list_models`, `get_active_model` | Session/workspace/account/model facts only; missing data shows real empty states with actions. |

## Interactions

- Drag the left edge (or focus the separator and use `ArrowLeft`/`ArrowRight`; step is 1% of the current width, 5% with Shift) to resize between 280 and 720 px; double-click resets to the default 420 px; width is persisted.
- While dragging, the separator carries `data-panel-resize-active` and `document.body` carries `data-panel-resizing` (original CSS freezes iframes).
- The panel is labelled by an `sr-only` heading `Session`; separator label is `Resize session panel`, tablist label is `Session panel tabs`, close button label is `Close` (all from the bundle).
- Narrow viewports render the panel as an overlay with a dimmed backdrop that closes the panel when clicked.
- No demo data or fake fallbacks: without a workspace or GitHub sign-in the tabs show honest empty states.
