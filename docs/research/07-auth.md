# 07 — Auth, Onboarding & Accounts: Source Research

Source directory (read-only data): `github-app-no-soure/files/github-exe-extracted/assets/`.

## 1. Source chunks reviewed

| Chunk | Bytes | Role in original app |
|---|---:|---|
| `AccountAuthFlow-B_TBG7Vj.js` | 9,354 | Add/refresh authorization state machine for GitHub, Microsoft and Google accounts. |
| `AccountDeviceCodeView-5zYHDf2x.js` | 10,631 | Device-code block: scrambled reveal, copy-to-clipboard, browser open, retry, a11y live region. |
| `AddAccountDialog-DHVHpi3Y.js` | 5,835 | Modal wrapping the auth flow; cancel/close cleans up in-flight authorization. |
| `ManageAccountsButton-CGZiU5Mp.js` | 878 | "Manage accounts" command button that opens account settings. |
| `AccountSettingsView-p_AG01Iw.js` | 53,412 | Accounts settings page: grouped providers, default/active flags, actions menu, remove confirmation, usage quotas. |
| `AccountManagedSettings-COeqiOcP.js` | 23,518 | Read-only managed policy panel and diagnostic JSON export. |
| `enterprise-validate-url-BXMm3pvi.js` | 2,558 | GitHub Enterprise Cloud / Server address validators and dot-com host detection. |
| `StartupPermissionPrompt-B3VSX06M.js` | 118,578 | Permission approval prompt (commands, files, extensions, MCP tools, URLs, memory, workflows, env vars). |
| `UnifiedProjectOnboarding-BTZKBKnw.js` | 696,312 | Cloud-project/session onboarding with repository/goal/autonomy steps; not the `/onboarding` route. |
| `router-CRF5z5Cx.js` | 209,729 | Contains the actual `/onboarding` route component (`welcome`, `authorize`, `repositories`, `missing-features`, `health-check`, …). |
| `onboardingStore-D0c5WrQK.js` / `onboardingStore-a7oojQu4.js` | 348 / 82 | Persisted `copilot-onboarding` store (`hasCompletedOnboarding`, `completeOnboarding`, `resetOnboarding`, version 2). |
| `OnboardingWaveCanvas-D-3YZRg8.js` + `Impl` | 3,645 + 4,718 | Lazy WebGL invertocat wave (`invertocat-wave.glb`), replay button, placeholder icon. |
| `useAzureCliAccountSetup-DRVgwqLw.js` | 2,456 | Azure CLI account resolution for model provider setup. |
| `useCatalogueAccount-DdUpCT_y.js` | 3,450 | Account gate for opening skills catalogue items. |
| `useAgencyInfo-DPxed_1M.js` | 1,293 | Feature probe for agency support. |
| `TrustedByGitHubBadge-CyziJ4El.js` | 2,040 | "Verified" MCP server badge (uses `HolographicMona`). |
| `GitHubTitleText-C2mPd3SO.js` | 2,274 | Inline title parser for text / emoji / URL / code tokens. |
| `WordReveal-BPjajTT6.js` | 2,093 | Word-by-word headline reveal with reduced-motion handling. |
| `HolographicMona-CGM-iBlE.js` | 6,989 | Conic-gradient holographic ring around the Mona mark. |
| `StartupPermissionPrompt-t9wv_ozH.css` | 677 | Typography rules for coordinator events (not the permission prompt body). |

## 2. Account model

- Account kinds in `AccountAuthFlow`: `github`, `microsoft`, `google`.
- Microsoft accounts use host `dev.azure.com`; Google accounts use `googleapis.com`.
- GitHub hosts: `github.com` (dot-com), `*.ghe.com` (Enterprise Cloud), self-hosted HTTPS host (Enterprise Server).
- Account fields visible in UI: `id`, `login`, `name`, `avatarUrl`, `host`, `kind`/`provider`, default flag; Microsoft/Google show `secondaryLabel` instead of `@login · host`.
- SQLite table already defined by `backend/src/db.ts`:
  `accounts(id, login, name, host, avatar_url, is_default, created_at)`.

## 3. Device-code sign-in flow

From `AccountDeviceCodeView` and the `/onboarding` route component:

- Code alphabet: `ABCDEFGHJKLMNPQRSTUVWXYZ0123456789` (no I/O/0/1), format `XXXX-XXXX`.
- While waiting for the code, the display scrambles a random code; when the code arrives it cycles 8 random values every 50 ms, then settles on the real code.
- TTL constant: `12e4` ms (120 seconds); poll interval 250 ms in source animations.
- Actions: copy code, open `verificationUri` in the default browser, status lines
  `Copying code to clipboard…`, `Opening <host> in your browser…`, `Waiting for authorization…`,
  `Opened <host> in your browser`, expiry banner `Your sign-in code expired. Get a new code to keep going.`,
  retry link `Issues with authorization? Try again`.
- Copy failure message: `Couldn't copy the code automatically`.
- Helper copy: `Enter this code in your browser to authorize the app, then return here to continue.`
- The onboarding route's own device view adds `Authorization complete` and `Open browser`.

## 4. Enterprise address validation (verbatim rules)

From `enterprise-validate-url` and `AccountSettingsView`:

- Base (`cloud` mode): empty → `Please enter a server address`; missing scheme gets `https://` prepended.
- Invalid URL → cloud: `The GitHub Enterprise Cloud address doesn't appear to be a valid URL. We're expecting something like https://example.ghe.com.`,
  server: `The GitHub Enterprise Server address does not appear to be a valid URL (for example, https://github.example.com).`
- Credentials in URL → cloud `A server address shouldn't include an "@". If you entered an email address, enter your GitHub Enterprise Cloud address instead (for example, https://example.ghe.com).`,
  server `The GitHub Enterprise Server address must not include a username or password.`
- Non-HTTPS → cloud `Unsupported protocol. Only HTTPS is supported when authenticating with GitHub Enterprise Cloud.`,
  server `The GitHub Enterprise Server address must use HTTPS.`
- Non-FQDN → `The <label> address must use a fully-qualified hostname (for example, <example>).`
- Cloud only: must end in `.ghe.com`; no port (`Enter the GitHub Enterprise Cloud address without a port (for example, https://example.ghe.com).`);
  no `_`; ≤ 253 chars and every label matches `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`
  (`Enter a valid GitHub Enterprise Cloud address (for example, https://example.ghe.com). Each part between dots …`).
- Server only: must start with `https://` (`The GitHub Enterprise Server address must start with https:// (for example, https://github.example.com).`),
  port must be 443, no path/query/fragment, no IPv4 literal
  (`Use a fully-qualified GitHub Enterprise Server HTTPS hostname on port 443, with no path, query, or fragment.`).
- Dot-com detection set: `github.com`, `www.github.com`, `api.github.com`; when typed into Enterprise Cloud the settings view redirects to
  `To sign in to GitHub.com, use the regular sign-in flow instead of GitHub Enterprise Cloud.`

## 5. Onboarding route behaviour (`/onboarding`)

- Route component mounts with `?` query scenarios (`retry-*`, `unlock`, `retry-no-visible-suggestions`, …) and tracks
  `onboarding_step_viewed`, `onboarding_completed`, `onboarding_exited`, `onboarding_completion_out`.
- Steps observed in state: `welcome`, `enterprise`, `authorize`, `repositories`, `missing-subscription`, `missing-features`,
  `provider-setup`, `health-check`.
- Welcome CTA copy:
  - `Sign in to GitHub`
  - `Sign in to GitHub Enterprise Cloud (*.ghe.com)` (shortcut `Mod+e`)
  - `Continue as @<login>`
  - `Use a different account`
  - `Sign-in opens your default browser. Authorize the app there, then return here to continue.`
  - Headline fragment: `… the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.`
- Repository step copy: `Select GitHub repositories`, `Clone new or select already cloned repositories.`,
  `Suggested repositories`, `From GitHub`, `Search GitHub repositories`, `Nothing selected yet.`,
  `No repositories match your search.`, `Find your repositories…`.
- Local folder option copy: `Clone location`, `Select folder`, `Browse folders...`, `Local folders and repositories`,
  `Work with your documents, research, or code. Any folder works.`, `Choose a sample repository...`.
- Escape completes onboarding and navigates to `/` (`completeOnboarding()`), matching `onboardingStore`'s `hasCompletedOnboarding`.
- `onboardingStore` is persisted under storage name `copilot-onboarding`, version 2, with migrate resetting old state.

## 6. Account settings & managed settings

- Provider groups: GitHub.com (`Personal and enterprise accounts`), GitHub Enterprise Cloud (`Accounts on your company’s ghe.com domain`),
  GitHub Enterprise Server (`Accounts on a self-hosted GitHub instance`), Microsoft (`Work, school or personal account. Azure DevOps and Microsoft Office.`),
  Google Workspace (`Docs, Sheets, Slides and Drive`).
- Row badges/actions: `Default`, `Used by default on repositories and sessions`, `Set as default`, `Update authorization`,
  `Remove`, `Account actions, …`; confirmation `Remove account for <name>?`, `<n> Sessions will stop.`,
  `<account> will fall back to the default account.`, `You'll be signed out of the app.`.
- Quota/plan UI in `AccountSettingsView` (`AI credits used`, upgrade links) belongs to a subscription subsystem; not reproduced here.
- Managed settings panel: read-only policy summary per account; statuses `Collecting managed settings…`,
  `Managed settings are not supported`, `Managed settings could not be collected…`, `No managed settings apply`,
  `No organization or device policies currently restrict this account.`, sources list, `See configuration details`,
  `Export managed settings diagnostics`, privacy notice `Review before sharing. Organization configuration may contain unrecognized secrets.`.

## 7. Permission prompt

`StartupPermissionPrompt` covers request kinds visible in strings: command execution, file read/write, MCP tool call,
URL access, extension access/run, environment variables, memory updates, workflow approval. Decisions include deny,
allow once, session/location/always allow; review statuses come from host safety assessment (`pending`, safe, not approved,
not covered, could not be assessed). Key copy: `This extension can run arbitrary code with the permissions of the Copilot runtime. Only allow it if you trust its source.`,
`Waiting for Copilot to continue…`, `Couldn't send your response. Check your connection and try again.`.

## 8. Reconstruction mapping

| Source chunk | Reconstructed module |
|---|---|
| `enterprise-validate-url` | `shared/src/domain/accounts.ts` (validators, host classification, code generator) |
| Account storage / settings RPC | `backend/src/commands/accounts.ts` |
| Accounts store | `frontend/src/stores/accountStore.ts` |
| `AccountDeviceCodeView` | `frontend/src/features/auth/DeviceCodeView.tsx` |
| `AccountAuthFlow` | `frontend/src/features/auth/AccountAuthFlow.tsx` |
| `AddAccountDialog` | `frontend/src/features/auth/AddAccountDialog.tsx` |
| `ManageAccountsButton` | `frontend/src/features/auth/ManageAccountsButton.tsx` |
| `AccountSettingsView` | `frontend/src/features/auth/AccountSettingsView.tsx` |
| `AccountManagedSettings` | `frontend/src/features/auth/AccountManagedSettings.tsx` + `managedSettings.ts` |
| `StartupPermissionPrompt` | `frontend/src/features/auth/StartupPermissionPrompt.tsx` + `permissionPrompt.ts` |
| `/onboarding` route + `onboardingStore` | `frontend/src/pages/OnboardingPage.tsx` + `frontend/src/features/onboarding/**` |
| `WordReveal`, `GitHubTitleText`, `HolographicMona` | `frontend/src/features/onboarding/{WordReveal,GitHubTitleText,HolographicMona}.tsx` |
| `OnboardingWaveCanvas` (GLB) | `frontend/src/features/onboarding/OnboardingWaveCanvas.tsx` (CSS/SVG stand-in) |

## 9. Deliberate gaps

- No real GitHub OAuth or device polling: the backend returns a simulated device code plus simulated identity, and the
  browser authorization step is simulated client-side after opening the verification URL.
- `invertocat-wave.glb` is not copied (large binary); a CSS ring wave replaces it.
- `UnifiedProjectOnboarding` (cloud project creation within a session) is a separate subsystem and belongs to the
  cloud-projects slice, not the `/onboarding` account flow.
- Microsoft/Google sign-in providers are represented in account UI and simulated by host, without real Azure/Google OAuth.
- Subscription/quota panels and the health-check step are omitted from this slice.
- `useAzureCliAccountSetup`, `useCatalogueAccount`, `useAgencyInfo`, `TrustedByGitHubBadge` are catalogued here for
  completeness; their owning features live in other slices (extensions/cloud).
