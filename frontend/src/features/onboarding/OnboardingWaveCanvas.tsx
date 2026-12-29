import { useEffect, useRef } from 'react';

export interface OnboardingWaveCanvasProps {
  animate?: boolean;
  className?: string;
}

const WAVE_ASSET_URL = '/assets/invertocat-wave-DMKmGklN.glb';

export function OnboardingWaveCanvas({ animate = true, className }: OnboardingWaveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    let frame = 0;
    let raf = 0;
    const width = canvas.clientWidth || 48;
    const height = canvas.clientHeight || 48;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    context.scale(dpr, dpr);

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const centerX = width / 2;
      const centerY = height / 2;
      const radius = Math.min(width, height) * 0.36;
      const wave = Math.sin(frame / 14) * radius * 0.12;
      const gradient = context.createLinearGradient(centerX - radius, centerY - radius, centerX + radius, centerY + radius);
      gradient.addColorStop(0, 'var(--true-color-cyan, #42b8dd)');
      gradient.addColorStop(0.35, 'var(--true-color-violet, #8250df)');
      gradient.addColorStop(0.65, 'var(--true-color-pink, #db61a2)');
      gradient.addColorStop(1, 'var(--true-color-green, #3fb950)');
      context.beginPath();
      context.arc(centerX, centerY + wave, radius, 0, Math.PI * 2);
      context.fillStyle = gradient;
      context.fill();
      context.beginPath();
      context.ellipse(centerX - radius * 0.35, centerY - radius * 0.2 + wave, radius * 0.16, radius * 0.2, 0, 0, Math.PI * 2);
      context.ellipse(centerX + radius * 0.35, centerY - radius * 0.2 + wave, radius * 0.16, radius * 0.2, 0, 0, Math.PI * 2);
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = Math.max(1, radius * 0.06);
      context.stroke();
      context.beginPath();
      context.arc(centerX, centerY + radius * 0.25 + wave, radius * 0.42, 0.15 * Math.PI, 0.85 * Math.PI);
      context.stroke();
      frame += 1;
      if (animate) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [animate]);

  return (
    <div className={`group/onboarding-wave relative isolate inline-flex overflow-hidden rounded-full ${className ?? ''}`}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="onboarding-wave-canvas"
        data-asset={WAVE_ASSET_URL}
        className="pointer-events-none size-full"
      />
    </div>
  );
}

export default OnboardingWaveCanvas;
