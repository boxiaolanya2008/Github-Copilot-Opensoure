import { useState } from 'react';
import { cx } from '@/lib/utils';
import { HolographicMona } from './HolographicMona';
import './onboarding.css';

export interface OnboardingWaveCanvasProps {
  animate?: boolean;
  className?: string;
}

export function OnboardingWaveCanvas({ animate = true, className }: OnboardingWaveCanvasProps) {
  const [waveKey, setWaveKey] = useState(0);

  return (
    <div
      className={cx('onboarding-wave', animate && 'is-animated', className)}
      data-testid="onboarding-wave-placeholder"
    >
      <div className="onboarding-wave-rings" key={waveKey} aria-hidden="true">
        <span className="onboarding-wave-ring" />
        <span className="onboarding-wave-ring" />
        <span className="onboarding-wave-ring" />
      </div>
      <div className="onboarding-wave-core">
        <HolographicMona size="lg" />
      </div>
      {animate && (
        <button
          type="button"
          className="onboarding-wave-replay"
          aria-label="GitHub logo, play wave animation"
          onClick={() => setWaveKey((value) => value + 1)}
        />
      )}
    </div>
  );
}
