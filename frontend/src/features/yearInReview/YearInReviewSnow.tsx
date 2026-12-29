import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { cx } from '@/lib/utils';
import './YearInReviewSnow.css';

type SnowDepth = 'behind' | 'front';

interface SnowFlake {
  id: number;
  depth: SnowDepth;
  left: number;
  phase: number;
  durationSec: number;
  swaySec: number;
  driftPx: number;
  sizePx: number;
  opacity: number;
  color: string;
}

const SNOW_PALETTE = ['#ff4ac0', '#fe4c25', '#b870ff', '#3094ff', '#0fbf3e', '#6a7df0', '#23ea57', '#3c8538'];

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function buildFlakes(): SnowFlake[] {
  const random = createRandom(2026);
  return Array.from({ length: 20 }, (_, index) => {
    const front = index % 3 === 0;
    const scale = front ? 1 : 0.72;
    return {
      id: index,
      depth: front ? 'front' : 'behind',
      left: 2 + 96 * random(),
      phase: random(),
      durationSec: 6 + 7 * random() + (front ? 0 : 3),
      swaySec: 2.8 + 2.8 * random(),
      driftPx: (4 + 10 * random()) * (random() > 0.5 ? 1 : -1) * scale,
      sizePx: (2.5 + 3 * random()) * scale,
      opacity: (0.42 + 0.5 * random()) * scale,
      color: SNOW_PALETTE[index % SNOW_PALETTE.length],
    };
  });
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function SnowFlakeMark({ flake }: { flake: SnowFlake }) {
  const style = {
    left: `${flake.left}%`,
    '--yir-flake-rest': `${7 + flake.phase * 80}%`,
    '--yir-flake-drift': `${flake.driftPx}px`,
    '--yir-flake-fall': `${flake.durationSec}s`,
    '--yir-flake-fall-offset': `${-flake.durationSec * flake.phase}s`,
    '--yir-flake-sway': `${flake.swaySec}s`,
    '--yir-flake-sway-offset': `${-flake.swaySec * flake.phase}s`,
    '--yir-flake-opacity': flake.opacity,
  } as CSSProperties;

  return (
    <span className="yir-snow__track" style={style}>
      <span
        className="yir-snow__flake"
        style={{ width: flake.sizePx, height: flake.sizePx, backgroundColor: flake.color }}
      />
    </span>
  );
}

export interface YearInReviewSnowProps {
  className?: string;
}

export function YearInReviewSnow({ className }: YearInReviewSnowProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const flakes = useMemo(buildFlakes, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || reducedMotion || typeof IntersectionObserver === 'undefined') return undefined;
    let intersecting = false;
    const sync = () => {
      const running = intersecting && document.visibilityState === 'visible' && getComputedStyle(element).visibility === 'visible';
      if (running) element.setAttribute('data-started', '');
      element.toggleAttribute('data-running', running);
    };
    const observer = new IntersectionObserver((entries) => {
      intersecting = entries[0]?.isIntersecting ?? false;
      sync();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      element.removeAttribute('data-started');
      element.removeAttribute('data-running');
    };
  }, [reducedMotion]);

  return (
    <span
      ref={containerRef}
      className={cx('yir-snow', className)}
      data-testid="year-in-review-snow"
      aria-hidden="true"
    >
      {(['behind', 'front'] as SnowDepth[]).map((depth) => (
        <span
          key={depth}
          data-snow-depth={depth}
          className={cx('yir-snow__layer', depth === 'behind' && 'yir-snow__layer--behind')}
        >
          {flakes.filter((flake) => flake.depth === depth).map((flake) => (
            <SnowFlakeMark key={flake.id} flake={flake} />
          ))}
        </span>
      ))}
    </span>
  );
}
