import { useEffect, useState } from 'react';

const WAVE_ANIMATION_CSS = `
@keyframes auth-wave-drift {
  0% { transform: translate3d(-20px, 0, 0); }
  100% { transform: translate3d(20px, 0, 0); }
}
@keyframes auth-wave-float {
  0% { transform: translate3d(16px, 0, 0); }
  100% { transform: translate3d(-16px, 0, 0); }
}
.auth-wave-animated {
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
  animation-direction: alternate;
}
.auth-wave-drift {
  animation-name: auth-wave-drift;
  animation-duration: 22s;
}
.auth-wave-float {
  animation-name: auth-wave-float;
  animation-duration: 18s;
}
.auth-wave-far { fill: var(--true-color-cyan); fill-opacity: 0.18; }
.auth-wave-mid { fill: var(--true-color-violet); fill-opacity: 0.16; }
.auth-wave-near { fill: var(--true-color-pink); fill-opacity: 0.12; }
.auth-wave-accent { fill: var(--true-color-green); fill-opacity: 0.12; }
[data-color-mode="dark"] .auth-wave-far,
[data-theme-tone="dark"] .auth-wave-far { fill-opacity: 0.22; }
[data-color-mode="dark"] .auth-wave-mid,
[data-theme-tone="dark"] .auth-wave-mid { fill-opacity: 0.20; }
[data-color-mode="dark"] .auth-wave-near,
[data-theme-tone="dark"] .auth-wave-near { fill-opacity: 0.16; }
[data-color-mode="dark"] .auth-wave-accent,
[data-theme-tone="dark"] .auth-wave-accent { fill-opacity: 0.16; }
@media (prefers-reduced-motion: reduce) {
  .auth-wave-animated { animation: none !important; }
}
`;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface AuthWaveBackdropProps {
  className?: string;
}

export function AuthWaveBackdrop({ className }: AuthWaveBackdropProps) {
  const [animated, setAnimated] = useState(() => !prefersReducedMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAnimated(!query.matches);
    update();
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    return undefined;
  }, []);

  const driftClass = animated ? 'auth-wave-animated auth-wave-drift' : '';
  const floatClass = animated ? 'auth-wave-animated auth-wave-float' : '';

  return (
    <div
      data-testid="auth-wave-backdrop"
      data-animated={animated ? 'true' : 'false'}
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 z-0 overflow-hidden ${className ?? ''}`}
      style={{ backgroundColor: 'var(--background-color-default)' }}
    >
      <style>{WAVE_ANIMATION_CSS}</style>

      <div
        className={`absolute -left-24 -top-32 h-[420px] w-[420px] rounded-full blur-3xl opacity-30 ${floatClass}`}
        style={{ backgroundColor: 'var(--true-color-cyan)' }}
      />
      <div
        className={`absolute -right-20 top-1/4 h-[380px] w-[380px] rounded-full blur-3xl opacity-25 ${driftClass}`}
        style={{ backgroundColor: 'var(--true-color-violet)' }}
      />

      <svg
        className={`absolute inset-x-0 bottom-0 h-[46%] w-full ${driftClass}`}
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          className="auth-wave-far"
          d="M0 160C180 96 360 64 540 96s360 128 540 96 270-96 360-128v256H0Z"
        />
      </svg>

      <svg
        className={`absolute inset-x-0 bottom-0 h-[38%] w-full ${floatClass}`}
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          className="auth-wave-mid"
          d="M0 192c200-96 420-48 640 32s440 96 800-32v128H0Z"
        />
      </svg>

      <svg
        className={`absolute inset-x-0 bottom-0 h-[30%] w-full ${driftClass}`}
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          className="auth-wave-near"
          d="M0 224c240 64 420-48 660-16s400 112 780 16v96H0Z"
        />
        <path
          className="auth-wave-accent"
          d="M0 272c220-32 420 32 640 16s480-64 800 16v16H0Z"
        />
      </svg>
    </div>
  );
}

export default AuthWaveBackdrop;
