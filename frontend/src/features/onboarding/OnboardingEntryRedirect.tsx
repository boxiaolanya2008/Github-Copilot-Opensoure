import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAccountStore } from '@/stores/accountStore';
import { useOnboardingStore } from './onboardingStore';
import { resolveOnboardingRedirect } from './onboardingRouting';

export function OnboardingEntryRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  const isLoadingAuth = useAccountStore((state) => state.isLoadingAuth);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const hasAuthIssue = useAccountStore((state) => state.authIssue !== null || state.hasAuthStartupError);
  const isCopilotAppAccessBlocked = useAccountStore((state) => state.hasCopilotAccess === false);
  const hasCompletedOnboarding = useOnboardingStore((state) => state.hasCompletedOnboarding);
  const target = resolveOnboardingRedirect({
    isLoadingAuth,
    isAuthenticated,
    hasAuthIssue,
    hasCompletedOnboarding,
    isCopilotAppAccessBlocked,
    pathname: location.pathname,
    search: location.search,
  });

  useEffect(() => {
    if (target) navigate(target, { replace: true });
  }, [target, navigate]);

  return null;
}

export default OnboardingEntryRedirect;
