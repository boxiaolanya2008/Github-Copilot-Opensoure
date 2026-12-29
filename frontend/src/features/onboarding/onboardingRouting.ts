export const ONBOARDING_FORCE_PARAMS = ['force', 'reset'] as const;

export function isOnboardingResetRequested(search: string): boolean {
  const params = new URLSearchParams(search);
  return ONBOARDING_FORCE_PARAMS.some((name) => {
    const value = params.get(name);
    return value === '1' || value === 'true';
  });
}

export function isOnboardingEntryRequested(search: string): boolean {
  if (isOnboardingResetRequested(search)) return true;
  const step = new URLSearchParams(search).get('step');
  return typeof step === 'string' && step.length > 0;
}

export interface OnboardingRedirectInput {
  isLoadingAuth: boolean;
  isAuthenticated: boolean;
  hasAuthIssue: boolean;
  hasCompletedOnboarding: boolean;
  isCopilotAppAccessBlocked: boolean;
  pathname: string;
  search: string;
}

export const ONBOARDING_ROUTE_PATH = '/onboarding';

export function resolveOnboardingRedirect(input: OnboardingRedirectInput): string | null {
  const {
    isLoadingAuth,
    isAuthenticated,
    hasAuthIssue,
    hasCompletedOnboarding,
    isCopilotAppAccessBlocked,
    pathname,
    search,
  } = input;
  if (isLoadingAuth) return null;
  const onOnboarding = pathname === ONBOARDING_ROUTE_PATH;
  if (!onOnboarding) {
    if (isAuthenticated && isCopilotAppAccessBlocked) return ONBOARDING_ROUTE_PATH;
    if (!hasCompletedOnboarding) return ONBOARDING_ROUTE_PATH;
    if (!isAuthenticated && !hasAuthIssue && hasCompletedOnboarding) return ONBOARDING_ROUTE_PATH;
    return null;
  }
  if (isOnboardingEntryRequested(search)) return null;
  if (isAuthenticated && hasCompletedOnboarding && !isCopilotAppAccessBlocked) return '/';
  return null;
}
