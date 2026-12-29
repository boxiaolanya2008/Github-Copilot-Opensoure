# Workspace picker

Workspace/environment selector used by the new-session page (`/new`) and available to the composer footer.
It lists real local workspaces from the backend, opens local folders through a directory browser, and clones
GitHub repositories into workspaces.

## Exports

- `WorkspacePicker({ value, onChange, className?, disabled?, placement?, selectedWorkspace? })` — dropdown control.
- `WorkspacePickerDialog({ open, onClose, onSelect, value? })` — modal wrapper (from `./WorkspacePickerDialog`, re-exported
  from `index.tsx`) around `WorkspacePickerPanel`; `onSelect(workspace, workspace.path)` fires when a workspace is
  picked or opened, then the dialog closes. Requires a React Router context (`useNavigate` for Connect GitHub).
- `WorkspacePickerPanel({ value, onSelect, onConnectGithub, onWorkspacesLoaded?, maxHeightClassName?, showHeading? })`
  — the reusable list/folder/github panel inside `WorkspacePicker.tsx`; `WorkspacePicker` triggers it from a popover and
  `WorkspacePickerDialog` embeds it in a `Dialog`.
- `WORKSPACE_PICKER_STRINGS` — verbatim UI copy.
- `prepareSettingsTab(tab)` — stores the settings tab and dispatches `copilot:open-settings-tab` before navigating to `/settings`.
- API helpers: `listPickerWorkspaces`, `openPickerWorkspaceByPath`, `openPickerWorkspaceByRepository`,
  `pickDirectoryListing`, `pickLocalFolder`, `listGithubRepositories`, `detectGithubAccount`, `normalizePickerWorkspace`, `basenameOf`,
  `errorMessage`, `isGithubAuthError`.
- `useFolderPicker({ onPicked, onFallback, title?, initialPath? })` — native folder picker flow for `Open folder`.
- Types: `PickerWorkspace`, `PickerDirectoryListing`, `PickerDirectoryChoice`, `PickerRepository`, `WorkspacePickerProps`,
  `WorkspacePickLocalFolderParams`, `WorkspacePickLocalFolderResult`, `UseFolderPickerOptions`, `FolderPickerController`.

## Native folder picker (Open folder)

`pickLocalFolder({ title?, initialPath? })` invokes `pick_local_folder` and normalizes the response
`{ path: string | null, cancelled: boolean, error?: string }`. The RPC has no client timeout because a native OS
dialog can stay open indefinitely.

`useFolderPicker` wires `Open folder` to the OS dialog:

```ts
const folderPicker = useFolderPicker({
  title: STRINGS.selectFolderTitle,
  initialPath: dirInput || dirListing?.path || undefined,
  onPicked: (path) => handleOpenFolder(path),
  onFallback: openFolderView,
});
```

- `onSelect={() => void folderPicker.pickFolder()}` on the `Open folder` row.
- `busy` (`picking || opening`) disables the row and suppresses duplicate dialogs.
- `picking` is true while the native dialog is open (`Select a folder` / `Opening folder…`).
- A picked path calls `onPicked(path)` (existing `handleOpenFolder` → `workspaces.open`).
- Cancelling returns silently with no error.
- An RPC failure, `result.error`, or `onPicked` rejection falls back to `onFallback` (the folder browser view,
  which calls `workspaces.pickDirectory`) and exposes the message in `error` for the folder view to render.
- Call `clearError()` when opening the menu or leaving the folder view.

## Props

| Prop | Type | Meaning |
|---|---|---|
| `value` | `string \| null` | Selected workspace id (`null` = no workspace selected) |
| `onChange` | `(workspaceId: string \| null, workspace?: PickerWorkspace \| null) => void` | Called after selecting, opening or clearing a workspace |
| `className` | `string?` | Extra classes on the relative wrapper |
| `disabled` | `boolean?` | Disables the trigger |
| `placement` | `'top' \| 'bottom'` | Popover direction (default `top`, so it opens above the composer footer) |
| `selectedWorkspace` | `PickerWorkspace \| null?` | Optional resolved summary so the trigger can render before the list loads |

## Backend commands

| Action | Command | Notes |
|---|---|---|
| List workspaces | `list_workspaces({ include_archived: false })` | Filters archived records; normalizes `path`/`displayPath` |
| Open local folder | `workspaces.open({ path })` | Errors (missing folder, not a directory) shown inline |
| Native folder dialog | `pick_local_folder({ title?, initialPath? })` | Returns `{ path, cancelled, error? }`; failure falls back to `workspaces.pickDirectory` |
| Browse folders | `workspaces.pickDirectory({ path? })` | Returns `{ path, parent, roots, directories }` |
| Clone/open repo | `workspaces.open({ repoFullName, branch })` | Clones to `~/.copilot-rebuild/workspaces/<owner>__<repo>` |
| GitHub repositories | `list_repositories({})` | Unauthorized errors switch to the Connect GitHub state |
| GitHub login check | `list_accounts({})` | Any `github` / `github_enterprise_server` account counts as connected |
| Connect GitHub | navigates to `/settings` on the `account` tab | Written to `localStorage['copilot:settings:active-tab']` |

## States

- Popover heading `Where to work`; trigger aria-label `Workspace: <name>` (visible `New session` when empty).
- Loading (`Loading sessions…`), error (with `Retry`) and empty (`No sessions yet` / `Sessions you open will appear here.`) for the workspace list.
- Entries: `Open folder` and `GitHub repositories` (shows `Connect GitHub` when not signed in).
- `None` clears the selection.
- Directory browser falls back to manual absolute path entry if `workspaces.pickDirectory` fails.
- No mock or seeded workspaces are created here; the list is exactly what the backend returns.
