import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

const routesSource = readSource('frontend/src/router/routes.tsx');
const gateSource = readSource('frontend/src/router/RequireAuth.tsx');
const pathsSource = readSource('frontend/src/router/paths.ts');
const signInSource = readSource('frontend/src/pages/SignInPage.tsx');

const gateOpen = routesSource.indexOf('<Route element={<RequireAuth />}>');
const gateClose = routesSource.lastIndexOf('</Route>\n      </Routes>');
const gateBody = gateOpen >= 0 && gateClose > gateOpen ? routesSource.slice(gateOpen, gateClose) : '';
const preGate = gateOpen >= 0 ? routesSource.slice(0, gateOpen) : routesSource;

describe('auth gate: route protection', () => {
  it('imports RequireAuth and wraps protected routes in a layout route', () => {
    expect(routesSource).toContain("import { RequireAuth, SignInGate } from './RequireAuth'");
    expect(gateOpen).toBeGreaterThan(-1);
    expect(gateClose).toBeGreaterThan(gateOpen);
  });

  it('keeps /sign-in and /onboarding outside the gate', () => {
    expect(preGate).toMatch(/<Route\s+path=\{routePath\(PATHS\.signIn\)\}\s+element=\{<SignInGate>/);
    expect(preGate).toMatch(/<Route\s+path=\{routePath\(PATHS\.onboarding\)\}\s+element=\{<OnboardingPage\s*\/>\}/);
    expect(gateBody).not.toContain('PATHS.signIn');
    expect(gateBody).not.toContain('PATHS.onboarding');
  });

  it('gates home, chat, workspace, repository and fallback routes', () => {
    for (const expected of [
      '<Route index element={<HomePage />} />',
      'PATHS.newSession',
      'PATHS.chats',
      'PATHS.workspaces',
      'PATHS.getStarted',
      'PATHS.extensions',
      'PATHS.dashboard',
    ]) {
      expect(gateBody).toContain(expected);
    }
    expect(gateBody).toContain('<Route path=":owner/:repo" element={<RepoLayoutPage />}>');
    expect(gateBody).toContain('<Route path="*" element={<NotFoundPage />} />');
  });

  it('keeps settings background-location rendering intact', () => {
    expect(routesSource).toContain('const isSettingsOpen = location.pathname === SETTINGS_ROUTE_PATH;');
    expect(routesSource).toContain('<Routes location={isSettingsOpen ? backgroundLocation ?? DEFAULT_BACKGROUND_LOCATION : location}>');
    expect(routesSource).toContain('{isSettingsOpen && <SettingsPage backgroundLocation={backgroundLocation} />}');
  });

  it('declares signIn and public paths in paths.ts', () => {
    expect(pathsSource).toMatch(/signIn:\s*['"]\/sign-in['"]/);
    expect(pathsSource).toMatch(/export const PUBLIC_PATHS = \[PATHS\.signIn, PATHS\.onboarding\]/);
  });
});

describe('auth gate: RequireAuth component', () => {
  it('redirects unauthenticated users to PATHS.signIn carrying the return location', () => {
    expect(gateSource).toContain('import { PATHS } from');
    expect(gateSource).toMatch(/<Navigate\s+to=\{PATHS\.signIn\}\s+replace\s+state=\{\{ from: location\.pathname \+ location\.search \}\}\s*\/>/);
  });

  it('loads accounts on mount and shows a loading state while accounts are not loaded', () => {
    expect(gateSource).toContain('bindAccountEvents()');
    expect(gateSource).toContain('requestAccountsList()');
    expect(gateSource).toMatch(/if \(!accountsLoaded\)/);
    expect(gateSource).toContain('setAuthLoaded');
  });

  it('renders children or Outlet once authenticated', () => {
    expect(gateSource).toContain('return children ? <>{children}</> : <Outlet />;');
    expect(gateSource).toContain('useAccountStore((state) => state.isAuthenticated)');
    expect(gateSource).toContain('useAccountStore((state) => state.accountsLoaded)');
  });

  it('sends signed-in users away from /sign-in', () => {
    expect(gateSource).toMatch(/accountsLoaded && hasSignedInAccount\(isAuthenticated, accounts\)/);
    expect(gateSource).toContain('PATHS.home');
  });
});

describe('auth gate: SignInPage entry', () => {
  it('SignInPage keeps a default export', () => {
    expect(signInSource).toMatch(/export\s+default\s+function\s+SignInPage\b|export\s+default\s+SignInPage\b/);
  });
});
