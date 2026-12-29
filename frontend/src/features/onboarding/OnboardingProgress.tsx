import { cx } from '@/lib/utils';
import './onboarding.css';

export type OnboardingTrackStep = 'welcome' | 'sign-in' | 'repositories' | 'complete';

const TRACK: { id: OnboardingTrackStep; label: string }[] = [
  { id: 'welcome', label: 'Welcome' },
  { id: 'sign-in', label: 'Sign in' },
  { id: 'repositories', label: 'Repositories' },
  { id: 'complete', label: 'Ready' },
];

export interface OnboardingProgressProps {
  current: OnboardingTrackStep;
}

export function OnboardingProgress({ current }: OnboardingProgressProps) {
  const currentIndex = TRACK.findIndex((entry) => entry.id === current);
  return (
    <ol className="onboarding-progress" aria-label="Setup progress">
      {TRACK.map((entry, index) => {
        const state = index < currentIndex ? 'complete' : index === currentIndex ? 'current' : 'upcoming';
        return (
          <li
            key={entry.id}
            className={cx('onboarding-progress-step', `is-${state}`)}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="onboarding-progress-index" aria-hidden="true">
              {state === 'complete' ? '✓' : index + 1}
            </span>
            <span className="onboarding-progress-label">{entry.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
