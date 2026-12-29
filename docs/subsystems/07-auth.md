# S07 — Auth, Onboarding & Accounts

Account authentication (simulated device-code flow), multi-account management, first-run onboarding, and the startup
permission prompt. Research notes and source mapping: [../research/07-auth.md](../research/07-auth.md).

## 1. Package layout

| Layer | Files |
|---|---|
| Shared contract | `shared/src/domain/accounts.ts` |
| Backend commands | `backend/src/commands/accounts.ts` |
| Frontend store | `frontend/src/stores/accountStore.ts` |
| Auth UI | `frontend/src/features/auth/{AccountAvatar,DeviceCodeView,EnterpriseAddressField,AccountAuthFlow,AddAccountDialog,AccountSwitcherMenu,ManageAccountsButton,AccountSettingsView,AccountManagedSettings,StartupPermissionPrompt}.tsx`, `managedSettings.ts`, `permissionPrompt.ts`, `auth.css`, `README.md` |
| Onboarding UI | `frontend/src/features/onboarding/{OnboardingWelcomeStep,OnboardingEnterpriseStep,OnboardingSignInStep,OnboardingRepositoriesStep,OnboardingCompleteStep,OnboardingProgress,WordReveal,GitHubTitleText,HolographicMona,OnboardingWaveCanvas}.tsx`, `sampleRepositories.ts`, `onboarding.css`, `README.md` |
| Onboarding route | `frontend/src/pages/OnboardingPage.tsx` |

## 2. Data model

SQLite table `accounts` (created in `backend/src/db.ts`, seeded with `octocat` by `seed.ts`):

```
accounts(id TEXT PK, login TEXT, name TEXT, host TEXT, avatar_url TEXT, is_default INTEGER, created_at TEXT)
```

Active account is persisted in `settings` under `accounts.activeAccountId`. Default account is `is_default = 1`.

`Account` (shared): `id`, `login`, `name`, `host`, `avatarUrl`, `provider` (`github | microsoft | google`),
`isDefault`, `createdAt`, optional `secondaryLabel`.

`providerForHost`: `dev.azure.com`/`*.azure.com` → microsoft, `googleapis.com`/`*.googleapis.com` → google, else github.
`classifyHost`: `github.com|www.github.com|api.github.com` → `dotcom`; `*.ghe.com` → `enterprise-cloud`; else
`enterprise-server`.

## 3. RPC commands (`backend/src/commands/accounts.ts`)

`registerCommands(registry, deps)` with `deps = { db, bus }`.

| Method | Params | Result | Notes |
|---|---|---|---|
| `accounts.list` | – | `{ accounts, defaultAccountId, activeAccountId }` | Ordered default first, then creation time. |
| `accounts.add` | `{ login, name?, host? }` | `AccountListResult & { account }` | `host` normalized; default `github.com`; duplicate login+host → `CONFLICT`; invalid host → `BAD_REQUEST`. First account becomes default. |
| `accounts.remove` | `{ id }` | `AccountListResult & { removedId }` | Missing → `NOT_FOUND`. Removed default promotes earliest remaining account; clears active setting if it pointed at the removed id. |
| `accounts.signIn` | `{ host?, method?, login? }` | `AccountSignInResult` (includes `requestId`, `userCode`, `deviceCode`, `verificationUri`, `expiresInSeconds: 120`, `intervalSeconds: 5`, `account`) | Simulated: normalizes host, upserts simulated identity, marks it active, returns an `XXXX-XXXX` code. `method`: `device-code` (default) or `browser`. `login` optional (used by refresh). |
| `accounts.switch` | `{ id }` | `AccountListResult & { account }` | Writes `accounts.activeAccountId`. |
| `accounts.setDefault` | `{ id }` | `AccountListResult & { account }` | Sets `is_default=1` on target and `0` on others; also makes it active. |

Every mutation broadcasts `accounts.changed` with `{ accounts, defaultAccountId, activeAccountId }`.

Simulated identities: dot-com picks `octocat`, then `hubot`, `mona`, `octo-dev`, then `octocat-N`; enterprise hosts
derive `<first-label>-user`; Microsoft → `microsoft-user`; Google → `google-user`.

## 4. Shared domain API

- Host validation: `validateEnterpriseCloudAddress`, `validateEnterpriseServerAddress` (throw `HostValidationError`),
  `checkEnterpriseCloudAddress`, `checkEnterpriseServerAddress` (return `HostValidationResult`),
  `isGitHubDotComAddress`, `normalizeAccountHost`, `classifyHost`, `extractHostname`, `hostLabel`.
- Device code: `generateUserCode`, `buildDeviceVerificationUri`, `DEVICE_CODE_TTL_SECONDS`, `DEVICE_CODE_POLL_INTERVAL_SECONDS`,
  `DEVICE_CODE_ALPHABET`.
- Display helpers: `accountDisplayName`, `accountHandle`, `accountHostLabel`.
- Settings keys: `ONBOARDING_COMPLETED_SETTING_KEY = 'onboarding.completed'`,
  `ONBOARDING_COMPLETED_AT_SETTING_KEY`, `ONBOARDING_STORAGE_KEY = 'copilot-rebuild.onboarded'`, `ACTIVE_ACCOUNT_SETTING_KEY`.
- Onboarding types: `OnboardingRepository`, `OnboardingCompletion`.

## 5. Frontend account store (`frontend/src/stores/accountStore.ts`)

State: `accounts`, `activeAccountId`, `defaultAccountId`, `loaded`, `loading`, `error`, `switching`, `signIn`.

`signIn: SignInFlow` tracks `requestId`, `host`, `method`, `provider`, `userCode`, `deviceCode`, `verificationUri`,
`expiresAt`, `intervalSeconds`, `phase` (`requesting | awaiting-authorization | authorizing | succeeded | failed | expired`),
`error`, `account`.

Actions: `loadAccounts`, `addAccount`, `removeAccount`, `switchAccount`, `setDefaultAccount`, `startSignIn`,
`markSignInAuthorizing`, `completeSignIn`, `markSignInExpired`, `failSignIn`, `resetSignIn`, `retrySignIn`,
`clearAccountError`. The module subscribes to `accounts.changed` (`ensureAccountEvents`) so every open account surface
reflects mutations made elsewhere.

## 6. Auth components

- `DeviceCodeView` — scrambled code reveal (8 steps × 50 ms), copy-to-clipboard with failure banner, Open browser,
  optional confirm action, waiting/opened status lines, expiry banner, retry link, `aria-live` announcement.
- `EnterpriseAddressField` — labelled URL input with `Error: …` alert slot; shared by auth flow and onboarding.
- `AccountAuthFlow` — `target` (`github | enterprise-cloud | enterprise-server | microsoft | google`), `mode` (`add | refresh`).
  Enterprise targets first ask for an address; then `startSignIn`; device code view; opening the browser simulates
  authorization after 1.8 s; success auto-completes after 0.9 s. Unmount resets the store sign-in flow.
- `AddAccountDialog` — provider chooser grid → auth flow; refresh mode jumps straight to the account target; Escape closes.
- `AccountSwitcherMenu` — compact account switcher (switch, default badge, active check, Manage accounts, Add account).
- `ManageAccountsButton` — primary small button invoking a caller callback.
- `AccountSettingsView` — grouped provider list, default/active badges, Set as default / Switch to account /
  Update authorization / Remove (inline confirmation with fallback notes), managed settings section for active account.
  Calls `loadAccounts()` on mount.
- `AccountManagedSettings` — read-only managed policy panel driven by `ManagedSettingsSnapshot`
  (`loading | ready | empty | unsupported | error`); JSON diagnostic download `managed-settings-<login>.json`.
- `StartupPermissionPrompt` — renders `PermissionPromptRequest` via `describePermissionRequest`; decisions are
  `allow-once` / `always-allow` from the UI plus `allow-session`, `allow-location`, `deny` in the type; pending/error states.

## 7. Onboarding route (`/onboarding`)

`OnboardingPage` steps: `welcome → enterprise → sign-in → repositories → complete` (progress groups `enterprise`+`sign-in`
under "Sign in").

- Mount: `loadAccounts()`; unmount resets sign-in flow.
- Welcome: Continue as active account (switches account → repositories) or choose GitHub.com / Enterprise Cloud /
  Enterprise Server sign-in. Errors from the store are shown inline.
- Enterprise: Cloud/Server tabs, live validation on blur, submit calls `accounts.signIn` with the normalized host.
- Sign in: `OnboardingSignInStep` handles code display, expiry timer, Open browser → simulated completion (1.8 s),
  manual confirm, retry, failure banner, back ("Use a different account" returns to enterprise entry for enterprise hosts).
  Success advances to repositories after 0.7 s.
- Repositories: searchable list from `SAMPLE_REPOSITORIES`, multi-select with summary, Skip for now, Back.
- Complete: account card, selected repositories, "Start using Copilot" / Back.
- Finish (also Escape outside dialogs, or topbar "Skip setup"):
  `settings.update { key: 'onboarding.completed', value: true }`, then
  `settings.update { key: 'onboarding.completedAt', value: ISO }`, then
  `localStorage['copilot-rebuild.onboarded'] = 'true'`, then `navigate('/', { replace: true })`. Errors are shown on
  the complete step instead of navigating.
- Topbar: `AccountSwitcherMenu` when accounts exist, plus an inline "Manage accounts" modal hosting `AccountSettingsView`;
  `AddAccountDialog` for adding accounts from the switcher.

## 8. Styling

`features/auth/auth.css` owns `auth-*` classes (avatar, fields, device code, provider options, dialog body, switcher,
settings rows, managed settings, permission prompt). `features/onboarding/onboarding.css` owns `onboarding-*` classes
(layout, hero, word reveal, mona ring, wave rings, progress, enterprise tabs, repository picker, complete step).
Both rely on design tokens from `frontend/src/styles/tokens.css`; reduced-motion is globally respected by `base.css`.

## 9. Verification

- `npm run typecheck -w shared` — covers `domain/accounts.ts`.
- `npm run typecheck -w backend` — covers `commands/accounts.ts` (when workspace deps are installed).
- `npm run typecheck -w frontend` — covers store, `features/auth`, `features/onboarding`, `pages/OnboardingPage.tsx`.
- Manual check: start backend (`npm run dev:backend`), then frontend (`npm run dev:frontend`), open `/onboarding`:
  sign in with GitHub.com → device code appears → Open browser → repositories → finish → redirected to `/`,
  `settings.getAll` shows `onboarding.completed: true`.
- Backend RPC check: `accounts.list`, `accounts.add` (duplicate conflict), `accounts.signIn` (invalid host → BAD_REQUEST),
  `accounts.switch`, `accounts.setDefault`, `accounts.remove` (default fallback).

## 10. Known gaps

- OAuth/device polling against GitHub is simulated; refresh and provider (Microsoft/Google) flows share the same simulation.
- Managed settings default to the "no managed settings apply" snapshot; real policy collection is not part of this slice.
- Repository picker uses a curated list rather than a `repositories.*` RPC call so onboarding stays usable before the
  repositories subsystem seeds data.
- `docs/INDEX.md` lists this subsystem as `subsystems/06-auth.md`; this document is registered as `07-auth.md` per the
  T07 plan task.
