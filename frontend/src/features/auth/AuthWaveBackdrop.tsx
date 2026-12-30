const WAVE_ANIMATION_CSS = `
@keyframes auth-wave-drift {
  0% { transform: translate3d(-2%, 0, 0) scale(1); }
  50% { transform: translate3d(2%, -1.5%, 0) scale(1.04); }
  100% { transform: translate3d(-2%, 0, 0) scale(1); }
}
@keyframes auth-wave-drift-reverse {
  0% { transform: translate3d(2%, 0, 0) scale(1.03); }
  50% { transform: translate3d(-2%, 1%, 0) scale(1); }
  100% { transform: translate3d(2%, 0, 0) scale(1.03); }
}
@keyframes auth-glow-pulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 0.6; }
}
[data-auth-wave-layer="back"] { animation: auth-wave-drift 22s ease-in-out infinite; }
[data-auth-wave-layer="middle"] { animation: auth-wave-drift-reverse 18s ease-in-out infinite; }
[data-auth-wave-layer="front"] { animation: auth-wave-drift 15s ease-in-out infinite; }
[data-auth-wave-glow] { animation: auth-glow-pulse 10s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  [data-testid="auth-wave-backdrop"] * { animation: none !important; }
}
`;

export interface AuthWaveBackdropProps {
  className?: string;
}

export function AuthWaveBackdrop({ className }: AuthWaveBackdropProps) {
  return (
    <div
      data-testid="auth-wave-backdrop"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ''}`}
      style={{ backgroundColor: 'var(--background-color-default)' }}
    >
      <style>{WAVE_ANIMATION_CSS}</style>

      <div
        data-auth-wave-glow="cyan"
        className="absolute -left-24 -top-32 h-[420px] w-[420px] rounded-full blur-3xl opacity-35 motion-safe:animate-[auth-glow-pulse_10s_ease-in-out_infinite] motion-reduce:animate-none"
        style={{ backgroundColor: 'var(--true-color-cyan)' }}
      />
      <div
        data-auth-wave-glow="violet"
        className="absolute -right-20 top-1/4 h-[380px] w-[380px] rounded-full blur-3xl opacity-35 motion-safe:animate-[auth-glow-pulse_12s_ease-in-out_infinite] motion-reduce:animate-none"
        style={{ backgroundColor: 'var(--true-color-violet)' }}
      />
      <div
        data-auth-wave-glow="pink"
        className="absolute bottom-1/4 left-1/3 h-[320px] w-[320px] rounded-full blur-3xl opacity-35 motion-safe:animate-[auth-glow-pulse_14s_ease-in-out_infinite] motion-reduce:animate-none"
        style={{ backgroundColor: 'var(--true-color-pink)' }}
      />
      <div
        data-auth-wave-glow="green"
        className="absolute -bottom-24 left-1/4 h-[360px] w-[360px] rounded-full blur-3xl opacity-35 motion-safe:animate-[auth-glow-pulse_16s_ease-in-out_infinite] motion-reduce:animate-none"
        style={{ backgroundColor: 'var(--true-color-green)' }}
      />

      <svg
        data-auth-wave-layer="back"
        className="absolute inset-x-0 bottom-0 h-[46%] w-full motion-safe:animate-[auth-wave-drift_22s_ease-in-out_infinite] motion-reduce:animate-none"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          fill="var(--true-color-cyan)"
          fillOpacity="0.18"
          d="M0 160C180 96 360 64 540 96s360 128 540 96 270-96 360-128v256H0Z"
        />
        <path
          fill="var(--true-color-cyan)"
          fillOpacity="0.1"
          d="M0 224c220-64 420-32 640 16s420 48 800-48v128H0Z"
        />
      </svg>

      <svg
        data-auth-wave-layer="middle"
        className="absolute inset-x-0 bottom-0 h-[40%] w-full motion-safe:animate-[auth-wave-drift-reverse_18s_ease-in-out_infinite] motion-reduce:animate-none"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          fill="var(--true-color-violet)"
          fillOpacity="0.16"
          d="M0 192c200-96 420-48 640 32s440 96 800-32v128H0Z"
        />
        <path
          fill="var(--true-color-violet)"
          fillOpacity="0.08"
          d="M0 256c260 48 480-64 720-48s440 96 720 32v80H0Z"
        />
      </svg>

      <svg
        data-auth-wave-layer="front"
        className="absolute inset-x-0 bottom-0 h-[34%] w-full motion-safe:animate-[auth-wave-drift_15s_ease-in-out_infinite] motion-reduce:animate-none"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          fill="var(--true-color-pink)"
          fillOpacity="0.14"
          d="M0 224c240 64 420-48 660-16s400 112 780 16v96H0Z"
        />
        <path
          fill="var(--true-color-green)"
          fillOpacity="0.1"
          d="M0 272c220-32 420 32 640 16s480-64 800 16v16H0Z"
        />
      </svg>

      <svg
        data-auth-wave-layer="top"
        className="absolute inset-x-0 top-0 h-[30%] w-full rotate-180 opacity-70"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          fill="var(--true-color-green)"
          fillOpacity="0.12"
          d="M0 192c240-80 480-32 720 16s480 32 720-64v176H0Z"
        />
      </svg>
    </div>
  );
}

export default AuthWaveBackdrop;
