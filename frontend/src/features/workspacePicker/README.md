# Workspace picker

Workspace selector used by the new-session page (`/new`) and the composer footer. It lists real local workspaces from
the backend, opens local folders through the native OS picker (`pick_local_folder`) with a directory-browser fallback,
clones GitHub repositories or a repository URL into workspaces, and creates a named workspace over an existing folder.

## Exports

- `WorkspacePicker({ value, onChange, onNewSession?, className?, disabled?, placement?, selectedWorkspace? })` — dropdown control.
- `WorkspacePickerDialog({ open, onClose, onSelect, onNewSession?, value? })` — modal wrapper around `WorkspacePickerPanel`
  (`role="dialog"`, `aria-modal="true"`, `Escape`, focus trap and focus restore through `Dialog`); `onSelect(workspace, path)`
  fires when a workspace is picked or opened, `onNewSession(workspaceId)` when the row's `New session` action is used.
  Requires a React Router context (`useNavigate` for Connect GitHub).
- `WorkspacePickerPanel({ value, onSelect, onConnectGithub, onNewSession?, onWorkspacesLoaded?, maxHeightClassName?, showHeading? })`
  — the reusable list/folder/github/create panel inside `WorkspacePicker.tsx`.
- `WORKSPACE_PICKER_STRINGS` — verbatim UI copy.
- `prepareSettingsTab(tab)` — stores the settings tab and dispatches `copilot:open-settings-tab` before navigating to `/settings`.
- API helpers: `listPickerWorkspaces`, `openPickerWorkspaceByPath(path, name?)`, `openPickerWorkspaceByRepository`,
  `pickDirectoryListing`, `pickLocalFolder`, `listGithubRepositories`, `detectGithubAccount`, `normalizePickerWorkspace`,
  `basenameOf`, `errorMessage`, `isGithubAuthError`, `repositoryFullNameFromUrl`.
- `useFolderPicker({ onPicked, onFallback, title?, initialPath? })` — native folder picker flow for `Open folder` / `Select folder`.
- Types: `PickerWorkspace`, `PickerDirectoryListing`, `PickerDirectoryChoice`, `PickerRepository`, `WorkspacePickerProps`,
  `WorkspacePickerPanelProps`, `WorkspacePickerDialogProps`, `WorkspacePickLocalFolderParams`,
  `WorkspacePickLocalFolderResult`, `UseFolderPickerOptions`, `FolderPickerController`.

## Panel views

| View | Content |
|---|---|
| `list` | `Where to work` heading, `Recent workspaces` list (loading / error + Retry / empty `No sessions yet`), `Workspace folders` group with `Open folder` (native `pick_local_folder`, trailing `Browse folders...` directory browser), `Clone repository`, `Create new workspace`. Workspace rows select on click and expose a trailing `New session` action (`onNewSession(workspaceId)` or `onSelect(workspace)`). |
| `folder` | Directory browser fallback (`workspaces.pickDirectory`): path input, root switcher, `..` parent, subfolders, `Select folder`/`Open`. |
| `github` | `Clone repository`: `Repository URL` input (`Clone`, accepts `owner/repo`, HTTPS, SSH and `*.git` URLs), then `GitHub repositories` list from `list_repositories` / `Connect GitHub` when signed out, `Cloning...` while cloning, `Repository cloned to this computer.` hint. |
| `create` | `Create new workspace`: `Workspace` name + `Local folder` path (typed or via native `Select folder`), `Create` calls `workspaces.open({ path, name })`. |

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
  onFallback: () => openFolderView(),
});
```

- `busy` (`picking || opening`) disables the row and suppresses duplicate dialogs.
- Cancelling returns silently with no error.
- An RPC failure, `result.error`, or `onPicked` rejection falls back to the directory browser and exposes the message in `error`.
- Call `clearError()` when leaving the folder view.

## Props

| Prop | Type | Meaning |
|---|---|---|
| `value` | `string \| null` | Selected workspace id (`null` = no workspace selected) |
| `onChange` | `(workspaceId: string \| null, workspace?: PickerWorkspace \| null) => void` | Called after selecting, opening or clearing a workspace |
| `onNewSession` | `(workspaceId: string) => void?` | Trailing `New session` action on a workspace row; falls back to `onChange` |
| `className` | `string?` | Extra classes on the relative wrapper |
| `disabled` | `boolean?` | Disables the trigger |
| `placement` | `'top' \| 'bottom'` | Popover direction (default `top`) |
| `selectedWorkspace` | `PickerWorkspace \| null?` | Optional resolved summary so the trigger renders before the list loads |

## Backend commands

| Action | Command | Notes |
|---|---|---|
| List workspaces | `list_workspaces({ include_archived: false })` | Filters archived records; normalizes `path`/`displayPath` |
| Open local folder | `workspaces.open({ path, name? })` | Errors (missing folder, not a directory) shown inline |
| Native folder dialog | `pick_local_folder({ title?, initialPath? })` | Returns `{ path, cancelled, error? }`; failure falls back to `workspaces.pickDirectory` |
| Browse folders | `workspaces.pickDirectory({ path? })` | Returns `{ path, parent, roots, directories }` |
| Clone/open repo | `workspaces.open({ repoFullName, branch?, name? })` | Clones to `~/.copilot-rebuild/workspaces/<owner>__<repo>` |
| GitHub repositories | `list_repositories({})` | Unauthorized errors switch to the Connect GitHub state |
| GitHub login check | `list_accounts({})` | Any `github` / `github_enterprise_server` account counts as connected |
| Connect GitHub | navigates to `/settings` on the `account` tab | Written to `localStorage['copilot:settings:active-tab']` |

## States

- Heading `Where to work`; trigger aria-label `Workspace: <name>` (visible `New session` when empty).
- Loading (`Loading sessions…`), error (with `Retry`) and empty (`No sessions yet` / `Sessions you open will appear here.`).
- No mock or seeded workspaces are created here; lists come only from backend responses.
