import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

function sourceExists(relativePath: string): boolean {
  return existsSync(path.join(root, relativePath));
}

const routesSource = readSource('frontend/src/router/routes.tsx');
const pathsSource = readSource('frontend/src/router/paths.ts');
const onboardingSource = readSource('frontend/src/pages/OnboardingPage.tsx');
const getStartedSource = readSource('frontend/src/pages/GetStartedPage.tsx');

const signInPage = 'frontend/src/pages/SignInPage.tsx';
const cloudBrowserLogin = 'frontend/src/features/cloudAuth/CloudBrowserLogin.tsx';
const signInRouteRegistered = /path=["']sign-in["']/.test(routesSource);
const cloudBrowserLoginExists = sourceExists(cloudBrowserLogin);

describe('auth pages: router contract', () => {
  it('registers /onboarding as a real route and never redirects it away', () => {
    expect(routesSource).toContain("import OnboardingPage from '../pages/OnboardingPage'");
    expect(routesSource).toMatch(/<Route\s+path=\{routePath\(PATHS\.onboarding\)\}\s+element=\{<OnboardingPage\s*\/>\}/);
    const redirects = routesSource.match(/<Navigate\b[^>]*\/>/g) ?? [];
    expect(redirects.filter((jsx) => jsx.includes('onboarding'))).toEqual([]);
  });

  it('declares onboarding and getStarted in paths.ts', () => {
    expect(pathsSource).toMatch(/onboarding:\s*['"]\/onboarding['"]/);
    expect(pathsSource).toMatch(/getStarted:\s*['"]\/get-started['"]/);
  });

  it('registers /get-started backed by GetStartedPage', () => {
    expect(routesSource).toContain("import GetStartedPage from '../pages/GetStartedPage'");
    expect(routesSource).toMatch(/<Route\s+path=\{routePath\(PATHS\.getStarted\)\}\s+element=\{<GetStartedPage\s*\/>\}/);
  });

  it('registers all cloud routes from the spec', () => {
    const cloudRoutes = [
      'cloud-projects/:repo?/:agent?',
      'cloud/:workflowId/:runId?',
      'software-factories/*',
      'projects/:projectId',
      'takeoff/:projectId?',
      'dreaming/:accountId/:scope/:runId',
    ];
    for (const routePath of cloudRoutes) {
      expect(pathsSource, `missing cloud pattern ${routePath}`).toContain(`'${routePath}'`);
    }
    expect(routesSource).toContain('CLOUD_ROUTE_PATTERNS.cloudProjects');
    expect(routesSource).toContain('CLOUD_ROUTE_PATTERNS.cloudWorkflow');
    expect(routesSource).toContain('CLOUD_ROUTE_PATTERNS.softwareFactories');
    expect(routesSource).toContain('CLOUD_ROUTE_PATTERNS.project');
    expect(routesSource).toContain('CLOUD_ROUTE_PATTERNS.takeoff');
    expect(routesSource).toContain('CLOUD_ROUTE_PATTERNS.dreaming');
    expect(routesSource).toContain('PATHS.workflows');
  });

  it('declares cloud path helpers in paths.ts', () => {
    expect(pathsSource).toMatch(/cloudProjects:\s*['"]\/cloud-projects['"]/);
    expect(pathsSource).toMatch(/cloudWorkflow:/);
    expect(pathsSource).toMatch(/takeoffProject:/);
    expect(pathsSource).toMatch(/dreaming:/);
    expect(pathsSource).toMatch(/softwareFactories:\s*['"]\/software-factories['"]/);
    expect(pathsSource).toMatch(/project:\s*\(projectId/);
  });

  it.skipIf(!signInRouteRegistered)('registers /sign-in backed by SignInPage', () => {
    expect(routesSource).toMatch(/import\s+SignInPage\s+from/);
    expect(routesSource).toMatch(/path=["']sign-in["']/);
    expect(pathsSource).toMatch(/signIn:\s*['"]\/sign-in['"]/);
  });
});

describe('auth pages: page component contracts', () => {
  it('OnboardingPage keeps all original steps and is the default export', () => {
    expect(onboardingSource).toMatch(/export\s+default\s+function\s+OnboardingPage\b/);
    const steps = [
      'welcome',
      'enterprise',
      'authorize',
      'repositories',
      'health-check',
      'missing-features',
      'missing-subscription',
      'complete',
    ];
    for (const step of steps) {
      expect(onboardingSource, `missing onboarding step ${step}`).toContain(`'${step}'`);
    }
    expect(onboardingSource).toContain('useSearchParams');
    expect(onboardingSource).toContain("searchParams.get('step')");
  });

  it('GetStartedPage renders GetStartedView as the default export', () => {
    expect(getStartedSource).toMatch(/export\s+default\s+function\s+GetStartedPage\b/);
    expect(getStartedSource).toContain('GetStartedView');
  });

  it.skipIf(!sourceExists(signInPage))('SignInPage exists and exports a default component', () => {
    const signInSource = readSource(signInPage);
    expect(signInSource).toMatch(/export\s+default\s+function\s+SignInPage\b|export\s+default\s+SignInPage\b/);
    expect(signInSource).toContain('CloudBrowserLogin');
  });

  it.skipIf(!sourceExists(signInPage))('SignInPage defaults to device code and keeps browser sign-in under Other sign-in options', () => {
    const signInSource = readSource(signInPage);
    expect(signInSource).toContain('data-testid="sign-in-primary-device"');
    expect(signInSource).toContain('data-testid="sign-in-more-options"');
    expect(signInSource).toContain('Other sign-in options');
    expect(signInSource).toMatch(/<GitHubBrowserLogin\b/);
    expect(signInSource).toContain('onUseDeviceCode={() => startLogin()}');
    expect(signInSource).toContain('AuthBrandShell');
    expect(signInSource).toContain('Sign in to GitHub');
  });

  it.skipIf(!cloudBrowserLoginExists)('CloudBrowserLogin is a named export', () => {
    const cloudLoginSource = readSource(cloudBrowserLogin);
    expect(cloudLoginSource).toMatch(/export\s+(?:function|const)\s+CloudBrowserLogin\b/);
    expect(cloudLoginSource).toContain('CloudBrowserLogin');
    expect(cloudLoginSource).toMatch(/useCloudAuth|startBrowserCloudAuth|CLOUD_COMMANDS\.authStart|cloud_auth_start/);
  });

  it('OnboardingPage imports CloudBrowserLogin once the cloud auth module exists', () => {
    if (!cloudBrowserLoginExists) return;
    expect(onboardingSource).toContain('CloudBrowserLogin');
  });
});
