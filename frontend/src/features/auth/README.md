# features/auth

Account authentication, account management, and permission prompt UI for the reconstructed Copilot desktop app.

## Components

| File | Responsibility |
|---|---|
| `AccountAvatar.tsx` | Initials/image avatar used across account surfaces. |
| `DeviceCodeView.tsx` | Scrambled device-code reveal, copy-to-clipboard, browser open, retry/expired states. |
| `EnterpriseAddressField.tsx` | Enterprise Cloud / Enterprise Server address input with validation error slot. |
| `AccountAuthFlow.tsx` | Add/refresh authorization flow: endpoint entry → device code → success. |
| `AddAccountDialog.tsx` | Modal provider chooser and authorization host. |
| `AccountSwitcherMenu.tsx` | Topbar/sidebar account menu with switching and default badges. |
| `ManageAccountsButton.tsx` | "Manage accounts" entry button. |
| `AccountSettingsView.tsx` | Grouped account list with default/switch/refresh/remove actions and managed settings. |
| `AccountManagedSettings.tsx` | Read-only per-account managed policy summary and diagnostic export. |
| `StartupPermissionPrompt.tsx` | Permission approval prompt for commands, files, extensions, MCP tools, URLs and workflows. |

`auth.css` holds all `auth-*` class names; it imports design tokens from `src/styles/tokens.css` via the global stylesheet.

## State and transport

All components read and mutate `frontend/src/stores/accountStore.ts`, which calls the backend commands
`accounts.list`, `accounts.add`, `accounts.remove`, `accounts.signIn`, `accounts.switch` and `accounts.setDefault`.
The store also listens for the `accounts.changed` broadcast so open menus and settings stay in sync.

Host validation and device-code helpers live in `shared/src/domain/accounts.ts`
(`checkEnterpriseCloudAddress`, `checkEnterpriseServerAddress`, `normalizeAccountHost`, `buildDeviceVerificationUri`).

## Usage

Import from `@/features/auth` or from the individual file. `AccountSwitcherMenu` and `ManageAccountsButton`
accept callbacks so the shell can decide where `AccountSettingsView` is mounted.
