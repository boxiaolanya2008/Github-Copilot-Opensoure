import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useResolvedPath, type NavigateProps, type To } from 'react-router-dom';
import { ONBOARDING_ROUTE, useIsOnboarded } from './onboarding';

function SelfRedirectNotice() {
  const navigate = useNavigate();
  return (
    <div className="nav-error-state" role="alert">
      <div className="nav-error-state-code" aria-hidden="true">↻</div>
      <h1 className="nav-error-state-title">Something went wrong</h1>
      <p className="nav-error-state-description">This page tried to redirect to itself. Go home to continue.</p>
      <button type="button" className="ui-btn ui-btn--primary" onClick={() => navigate('/', { replace: true })}>
        Go home
      </button>
    </div>
  );
}

function isSameLocation(target: { pathname: string; search: string; hash: string }, location: { pathname: string; search: string; hash: string }): boolean {
  return target.pathname === location.pathname && target.search === location.search && target.hash === location.hash;
}

export type GuardedNavigateProps = NavigateProps;

export function GuardedNavigate({ to, ...rest }: GuardedNavigateProps) {
  const location = useLocation();
  const resolved = useResolvedPath(to);

  if (isSameLocation({ pathname: resolved.pathname, search: resolved.search, hash: resolved.hash }, location)) {
    return <SelfRedirectNotice />;
  }

  return <Navigate to={to as To} {...rest} />;
}

export interface OnboardingGuardProps {
  redirectTo?: string;
  children?: ReactNode;
}

export function OnboardingGuard({ redirectTo = ONBOARDING_ROUTE, children }: OnboardingGuardProps) {
  const location = useLocation();
  const onboarded = useIsOnboarded();

  if (!onboarded) {
    return (
      <GuardedNavigate
        to={redirectTo}
        replace
        state={{ returnTo: `${location.pathname}${location.search}${location.hash}` }}
      />
    );
  }

  return children ?? <Outlet />;
}
