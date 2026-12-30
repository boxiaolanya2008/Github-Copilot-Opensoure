import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { describeDeviceLoginError } from '../frontend/src/features/auth/useDeviceLoginPolling';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

const signInSource = readSource('frontend/src/pages/SignInPage.tsx');
const authBrandShellSource = readSource('frontend/src/features/auth/AuthBrandShell.tsx');
const onboardingSource = readSource('frontend/src/pages/OnboardingPage.tsx');
const browserLoginSource = readSource('frontend/src/features/auth/GitHubBrowserLogin.tsx');
const enterpriseFormSource = readSource('frontend/src/features/auth/EnterpriseAccountForm.tsx');
const pollingSource = readSource('frontend/src/features/auth/useDeviceLoginPolling.ts');

const moreOptionsStart = signInSource.indexOf('data-testid="sign-in-more-options"');
const moreOptionsEnd = moreOptionsStart >= 0 ? signInSource.indexOf('</details>', moreOptionsStart) : -1;
const moreOptionsBlock = moreOptionsStart >= 0 && moreOptionsEnd > moreOptionsStart
  ? signInSource.slice(moreOptionsStart, moreOptionsEnd)
  : '';
const idleBeforeMoreOptions = moreOptionsStart >= 0 ? signInSource.slice(0, moreOptionsStart) : '';

describe('r9a auth flow: SignInPage defaults to device code', () => {
  it('wraps the content in AuthBrandShell with a visible h1 title and GitHub brand mark', () => {
    expect(signInSource).toMatch(/import\s+\{\s*AuthBrandShell\s*\}\s+from\s+['"]@\/features\/auth\/AuthBrandShell['"]/);
    expect(signInSource).toMatch(/<AuthBrandShell\s+pageTestId="sign-in-page"\s+title=\{shellTitle\}>/);
    expect(signInSource).not.toMatch(/<h1\b/);
    expect(signInSource).toContain("'Sign in to GitHub'");
    expect(signInSource).toContain("'Authorization failed'");
    expect(signInSource).toContain("'Sign in to GitHub Enterprise Cloud (*.ghe.com)'");
    expect(signInSource).toContain("'Authorization complete'");
    expect(signInSource).toContain('the fastest way from idea to done.');
    expect(signInSource).toContain('pageTestId="sign-in-page"');
    expect(signInSource).not.toMatch(/<div[^>]*data-testid="sign-in-page"/);
    expect(authBrandShellSource).toMatch(/data-testid=\{pageTestId\}/);
    expect(authBrandShellSource).toMatch(/<h1[\s\S]*?\{title\}[\s\S]*?<\/h1>/);
    expect(authBrandShellSource).toContain('OctocatMark');
    expect(authBrandShellSource).toContain('AuthWaveBackdrop');
    expect(authBrandShellSource).toContain('max-w-[440px]');
    expect(authBrandShellSource).toMatch(/data-testid=\{testId/);
  });

  it('mounts the primary device code CTA calling startLogin() outside the more-options disclosure', () => {
    expect(idleBeforeMoreOptions).toContain('data-testid="sign-in-primary-device"');
    expect(idleBeforeMoreOptions).toMatch(/onClick=\{\(\) => startLogin\(\)\}[\s\S]{0,120}data-testid="sign-in-primary-device"/);
    expect(idleBeforeMoreOptions).toMatch(/data-testid="sign-in-primary-device"[\s\S]{0,80}Sign in with device code/);
    expect(idleBeforeMoreOptions).not.toMatch(/<GitHubBrowserLogin\b/);
    expect(signInSource).toContain('SIGN_IN_HINT');
    expect(signInSource).toContain('Authorize the app there, then return here to continue.');
  });

  it('keeps Continue as @<login> for an existing default account with device code as the alternate path', () => {
    expect(idleBeforeMoreOptions).toContain('data-testid="sign-in-continue-as"');
    expect(idleBeforeMoreOptions).toMatch(/Continue as @\{defaultAccount\.login\}/);
    expect(idleBeforeMoreOptions).toContain('data-testid="sign-in-use-different-account"');
    expect(idleBeforeMoreOptions).toMatch(/Use a different account/);
    const continueIndex = idleBeforeMoreOptions.indexOf('data-testid="sign-in-continue-as"');
    const differentIndex = idleBeforeMoreOptions.indexOf('data-testid="sign-in-use-different-account"');
    expect(differentIndex).toBeGreaterThan(continueIndex);
    expect(idleBeforeMoreOptions.slice(differentIndex - 300, differentIndex)).toMatch(/startLogin\(\)/);
    expect(signInSource).toContain('SIGN_IN_DIFFERENT_ACCOUNT_HINT');
    expect(signInSource).toContain('Signing in with a different account opens your default browser.');
  });

  it('keeps GitHubBrowserLogin, Enterprise and Cloud sign-in inside Other sign-in options', () => {
    expect(moreOptionsBlock).toContain('<summary');
    expect(moreOptionsBlock).toContain('Other sign-in options');
    expect(moreOptionsBlock).toContain('<GitHubBrowserLogin');
    expect(moreOptionsBlock).toContain('onUseDeviceCode={() => startLogin()}');
    expect(moreOptionsBlock).toContain('data-testid="sign-in-enterprise"');
    expect(moreOptionsBlock).toContain('Sign in to GitHub Enterprise Cloud (*.ghe.com)');
    expect(moreOptionsBlock).toContain('<CloudBrowserLogin');
    expect(moreOptionsBlock).toMatch(/setPhase\('enterprise'\)/);
    expect(browserLoginSource).toContain("DEFAULT_LABEL = 'Sign in with GitHub in browser'");
  });

  it('exposes focus and error region hooks for login, failure and success states', () => {
    expect(signInSource).toContain('data-testid="sign-in-error"');
    expect(signInSource).toContain('data-testid="sign-in-device-region"');
    expect(signInSource).toContain('data-testid="sign-in-success"');
    expect(signInSource).toContain('aria-busy={!userCode}');
    expect(signInSource).toContain('deviceRegionRef.current?.focus()');
    expect(signInSource).toContain('errorRef.current?.focus()');
    expect(signInSource).toContain('successRef.current?.focus()');
    expect(signInSource).toMatch(/tabIndex=\{-1\}/);
    expect(signInSource).toContain('describeDeviceLoginError(authError, hostLabel)');
    expect(signInSource).toContain('<EnterpriseAccountForm kind="cloud"');
  });

  it('keeps the required data-testids and the GitHubBrowserLogin import and mount', () => {
    expect(signInSource).toContain('pageTestId="sign-in-page"');
    expect(signInSource).toContain('data-testid="sign-in-more-options"');
    expect(signInSource).toMatch(/import\s+\{\s*GitHubBrowserLogin\s*\}\s+from\s+['"]@\/features\/auth\/GitHubBrowserLogin['"]/);
    expect(signInSource).toMatch(/<GitHubBrowserLogin\b/);
  });

  it('renders the device code view in the login phase and cancels pending login on unmount', () => {
    expect(signInSource).toContain('requestAccountLogin(\'github\', host)');
    expect(signInSource).toContain('<AccountDeviceCodeView');
    expect(signInSource).toContain('requestCancelLogin()');
    expect(signInSource).toContain('clearAuthFlow()');
  });
});

describe('r9a auth flow: GitHubBrowserLogin is a secondary path with redirect_uri guidance', () => {
  it('accepts an onUseDeviceCode callback and renders Use device code instead on failure', () => {
    expect(browserLoginSource).toContain('onUseDeviceCode?: () => void');
    expect(browserLoginSource).toContain('Use device code instead');
    expect(browserLoginSource).toContain('data-testid="sign-in-use-device-code"');
    expect(browserLoginSource).toContain("DEFAULT_LABEL = 'Sign in with GitHub in browser'");
  });

  it('maps redirect_uri failures from code or message to a friendly redirect URI prompt', () => {
    expect(browserLoginSource).toContain('github_oauth_redirect_uri_invalid');
    expect(browserLoginSource).toContain('GitHub rejected the redirect URI for this app. Register the callback URL in your GitHub OAuth App settings, or use device code instead.');
    expect(browserLoginSource).toMatch(/redirect_uri_mismatch\|redirect\[_ \]uri/);
  });

  it('keeps OAuth start/status/cancel commands and existing data-testid', () => {
    expect(browserLoginSource).toContain('data-testid="github-browser-login"');
    expect(browserLoginSource).toMatch(/ACCOUNT_COMMANDS\.githubOAuthStart/);
    expect(browserLoginSource).toMatch(/ACCOUNT_COMMANDS\.githubOAuthStatus/);
    expect(browserLoginSource).toContain('ACCOUNT_COMMANDS.cancelGithubAuth');
    expect(browserLoginSource).toContain('github_oauth_not_configured');
  });
});

describe('r9a auth flow: onboarding and shared auth modules', () => {
  it('OnboardingPage leads with the device code CTA and demotes the browser login', () => {
    expect(onboardingSource).toContain('data-testid="onboarding-primary-device"');
    expect(onboardingSource).toMatch(/data-testid="onboarding-primary-device"[\s\S]{0,80}Sign in with device code/);
    expect(onboardingSource).toContain('<GitHubBrowserLogin onSignedIn={onSignedIn} onUseDeviceCode={onSignIn} />');
    const navStart = onboardingSource.indexOf('function WelcomeStep');
    const authorizeStart = onboardingSource.indexOf('function EnterpriseStep');
    const welcomeSource = navStart >= 0 && authorizeStart > navStart ? onboardingSource.slice(navStart, authorizeStart) : '';
    const primaryIndex = welcomeSource.indexOf('onboarding-primary-device');
    const browserInUnsignedBranch = welcomeSource.indexOf('<GitHubBrowserLogin onSignedIn={onSignedIn} onUseDeviceCode={onSignIn} />', primaryIndex);
    expect(primaryIndex).toBeGreaterThan(-1);
    expect(browserInUnsignedBranch).toBeGreaterThan(primaryIndex);
  });

  it('EnterpriseAccountForm keeps cloud URL validation and authorizing callback', () => {
    expect(enterpriseFormSource).toMatch(/export\s+function\s+EnterpriseAccountForm\b/);
    expect(enterpriseFormSource).toContain('validateEnterpriseCloudUrl');
    expect(enterpriseFormSource).toContain('onAuthorizing?.(enterpriseHost(normalized))');
    expect(enterpriseFormSource).toContain('Add Enterprise Cloud account');
  });

  it('useDeviceLoginPolling keeps requestPollLogin error handling and polling loop', () => {
    expect(pollingSource).toContain('requestPollLogin()');
    expect(pollingSource).toMatch(/result\.status === 'expired' \|\| result\.status === 'error'/);
    expect(pollingSource).toContain('setAuthError(describeDeviceLoginError(');
    expect(pollingSource).toMatch(/catch\s*\{/);
    expect(pollingSource).toMatch(/setTimeout/);
    expect(pollingSource).toContain('clearTimeout(timer)');
  });
});

describe('r9a auth flow: describeDeviceLoginError', () => {
  it('maps expired device codes', () => {
    expect(describeDeviceLoginError('Device code expired', 'GitHub.com')).toBe(
      'Your sign-in code expired. Get a new code to keep going.',
    );
    expect(describeDeviceLoginError('Device code expired: last network error was fetch failed', 'GitHub.com')).toBe(
      "Your sign-in code expired while GitHub.com couldn't be reached. Check your connection or VPN, then get a new code.",
    );
  });

  it('maps device code request failures by status code and description', () => {
    expect(describeDeviceLoginError('Device code request failed', 'example.ghe.com')).toBe(
      "Couldn't reach example.ghe.com to start sign-in. Check your connection or VPN, then try again.",
    );
    expect(describeDeviceLoginError('Device code request failed (503: Service unavailable)', 'GitHub.com')).toBe(
      "GitHub.com couldn't start sign-in right now. Try again in a moment.",
    );
    expect(describeDeviceLoginError('Device code request failed (429)', 'GitHub.com')).toBe(
      "GitHub.com couldn't start sign-in right now. Try again in a moment.",
    );
    expect(describeDeviceLoginError('Device code request failed (403): Forbidden by org', 'example.ghe.com')).toBe(
      'example.ghe.com refused sign-in: Forbidden by org',
    );
    expect(describeDeviceLoginError('Device code request failed (404)', 'example.ghe.com')).toBe(
      'example.ghe.com refused sign-in (404). Check the address and try again.',
    );
  });

  it('maps authorization and unexpected responses and passes unknown errors through', () => {
    expect(describeDeviceLoginError('Authorization error: access_denied', 'GitHub.com')).toBe(
      "GitHub.com didn't finish sign-in. Get a new code and try again.",
    );
    expect(describeDeviceLoginError('Unexpected response from GitHub', 'GitHub.com')).toBe(
      "GitHub.com didn't finish sign-in. Get a new code and try again.",
    );
    expect(describeDeviceLoginError('GitHub authorization failed.', 'GitHub.com')).toBe('GitHub authorization failed.');
  });
});
