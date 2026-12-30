# 94 — Auth flow (device code default / secondary browser OAuth)

Registry entry for R9-A-05: sign-in flow default device code and demoted secondary paths.

## Owned files

- `frontend/src/pages/SignInPage.tsx` — `/sign-in` state machine (`idle | enterprise | login | success`) and secondary options.
- `frontend/src/pages/OnboardingPage.tsx` — welcome step primary device code CTA, browser login demoted.
- `frontend/src/features/auth/GitHubBrowserLogin.tsx` — secondary browser OAuth with `redirect_uri` guidance and `Use device code instead`.
- `frontend/src/features/auth/EnterpriseAccountForm.tsx` — unchanged cloud URL form used by `enterprise` phase and settings.
- `frontend/src/features/auth/useDeviceLoginPolling.ts` — polling hook + exported `describeDeviceLoginError(message, hostLabel)`.
- `frontend/src/features/auth/README.md`
- `docs/research/94-auth-flow.md`, `docs/subsystems/94-auth-flow.md`
- `tests/r9a-auth-flow.test.ts`, `tests/auth-pages.test.ts`, `tests/login-gate-flow.test.ts`

## Behavior

- `/sign-in` without an account: single primary CTA `Sign in with device code` (`data-testid="sign-in-primary-device"`) calls `startLogin()` → `requestAccountLogin('github', undefined)` (device code flow). No browser OAuth on the default path.
- `/sign-in` with a default GitHub account: primary `Continue as @<login>` (`sign-in-continue-as`); secondary `Use a different account` (`sign-in-use-different-account`) starts device code.
- `details[data-testid="sign-in-more-options"]` (summary `Other sign-in options`) contains `GitHubBrowserLogin` (label `Sign in with GitHub in browser`, `onUseDeviceCode`), enterprise entry (`sign-in-enterprise`), and `CloudBrowserLogin`.
- SignInPage renders `AuthBrandShell` directly with `pageTestId="sign-in-page"` and `title={shellTitle}` per state (`Sign in to GitHub`, `Authorization failed`, `Sign in to GitHub Enterprise Cloud (*.ghe.com)`, `Authorization complete`); no outer wrapper div, the shell root div carries `data-testid="sign-in-page"` and the `min-h-full` viewport-height base. The GitHub brand sentence is rendered inside the idle content (no reliance on the optional `subtitle` prop). The shell renders the visible unique h1, OctocatMark and AuthWaveBackdrop in a 440px card; SignInPage itself renders no h1.
- `login` phase: `section[data-testid="sign-in-device-region"]` with `aria-busy={!userCode}`, `AccountDeviceCodeView`, and on failure `div[data-testid="sign-in-error"][role="alert"]` showing `describeDeviceLoginError(authError, hostLabel)` with `Try again` / `Cancel`; focus moves to the region or error container, and `sign-in-success` receives focus on success.
- `GitHubBrowserLogin` maps `github_oauth_redirect_uri_invalid` / `redirect_uri` messages to `GitHub rejected the redirect URI for this app. Register the callback URL in your GitHub OAuth App settings, or use device code instead.` and renders `Use device code instead` (`sign-in-use-device-code`) when `onUseDeviceCode` is supplied.
- `describeDeviceLoginError` mirrors the bundle error mapping (expired, unreachable, retryable 5xx/408/429, refused with/without description, authorization error, pass-through).
- Onboarding welcome (signed out) leads with `Sign in with device code` (`onboarding-primary-device`) and demotes `GitHubBrowserLogin` below it with `onUseDeviceCode`.

## Verification

- `npx vitest run tests/r9a-auth-flow.test.ts tests/auth-pages.test.ts tests/login-gate-flow.test.ts tests/auth-gate.test.ts`
- `npx tsc --noEmit -p frontend/tsconfig.json`
