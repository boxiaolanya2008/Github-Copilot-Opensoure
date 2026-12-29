import { Link } from 'react-router-dom';
import { useOnboardingStore } from '@/features/onboarding/onboardingStore';

const ENTRY_LINK_CLASS =
  'inline-flex items-center rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

export interface HomeEntryLinksProps {
  githubConnected: boolean;
  accountsLoaded: boolean;
}

export function HomeEntryLinks({ githubConnected, accountsLoaded }: HomeEntryLinksProps) {
  const hasCompletedOnboarding = useOnboardingStore((state) => state.hasCompletedOnboarding);
  const showOnboarding = !hasCompletedOnboarding;
  const showSignIn = accountsLoaded && !githubConnected;
  if (!showOnboarding && !showSignIn) return null;
  return (
    <nav
      aria-label="Get started"
      data-home-entry-links=""
      className="flex flex-wrap items-center gap-2 rounded-large border border-default p-3 in-data-[home-background]:home-glass-surface"
    >
      {showOnboarding ? (
        <Link to="/onboarding" data-home-entry-onboarding="" className={ENTRY_LINK_CLASS}>
          Get started
        </Link>
      ) : null}
      {showSignIn ? (
        <Link to="/sign-in" data-home-entry-sign-in="" className={ENTRY_LINK_CLASS}>
          Sign in
        </Link>
      ) : null}
    </nav>
  );
}

export default HomeEntryLinks;
