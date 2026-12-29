import { useEffect, useRef, useState, type CSSProperties } from 'react';

const SNOW_CLASSES = {
  behind: '_behind_a4omp_1',
  track: '_track_a4omp_8',
  snow: '_snow_a4omp_13',
  fall: '_fall_a4omp_1',
  flake: '_flake_a4omp_18',
  sway: '_sway_a4omp_1',
} as const;

export const YEAR_IN_REVIEW_TONES = { dark: '#0f1511', light: '#f2f5f3' } as const;

export const YEAR_IN_REVIEW_STAT_COLORS = {
  sessions: '#ff4ac0',
  days: '#3094ff',
  streak: '#6a7df0',
  repositories: '#23ea57',
} as const;

export function yearInReviewToneColors(tone: 'light' | 'dark') {
  return tone === 'light'
    ? { ...YEAR_IN_REVIEW_STAT_COLORS, repositories: '#0fbf3e' }
    : { ...YEAR_IN_REVIEW_STAT_COLORS };
}

const PALETTE = [
  YEAR_IN_REVIEW_STAT_COLORS.sessions,
  '#fe4c25',
  '#b870ff',
  YEAR_IN_REVIEW_STAT_COLORS.days,
  '#0fbf3e',
  YEAR_IN_REVIEW_STAT_COLORS.streak,
  YEAR_IN_REVIEW_STAT_COLORS.repositories,
  '#3c8538',
];

interface SnowFlake {
  id: number;
  depth: 'front' | 'behind';
  left: number;
  phase: number;
  duration: number;
  sway: number;
  drift: number;
  size: number;
  opacity: number;
  color: string;
}

const SNOW_FLAKES: SnowFlake[] = (() => {
  let seed = 2026;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  return Array.from({ length: 20 }, (_, index) => {
    const front = index % 3 === 0;
    const scale = front ? 1 : 0.72;
    return {
      id: index,
      depth: front ? 'front' : 'behind',
      left: 2 + 96 * rand(),
      phase: rand(),
      duration: 6 + 7 * rand() + (front ? 0 : 3),
      sway: 2.8 + 2.8 * rand(),
      drift: (4 + 10 * rand()) * (rand() > 0.5 ? 1 : -1) * scale,
      size: (2.5 + 3 * rand()) * scale,
      opacity: (0.42 + 0.5 * rand()) * scale,
      color: PALETTE[index % PALETTE.length],
    };
  });
})();

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function SnowFlakeSpan({ flake }: { flake: SnowFlake }) {
  const style = {
    left: `${flake.left}%`,
    '--flake-rest': `${7 + flake.phase * 80}%`,
    '--flake-drift': `${flake.drift}px`,
    '--flake-fall': `${flake.duration}s`,
    '--flake-fall-offset': `${-flake.duration * flake.phase}s`,
    '--flake-sway': `${flake.sway}s`,
    '--flake-sway-offset': `${-flake.sway * flake.phase}s`,
    '--flake-opacity': flake.opacity,
  } as CSSProperties;
  return (
    <span className={`${SNOW_CLASSES.track} absolute inset-y-0`} style={style}>
      <span
        className={`${SNOW_CLASSES.flake} block`}
        style={{ width: flake.size, height: flake.size, backgroundColor: flake.color }}
      />
    </span>
  );
}

export interface YearInReviewSnowProps {
  occlusionMask?: string;
}

export function YearInReviewSnow({ occlusionMask }: YearInReviewSnowProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const element = containerRef.current;
    if (!element || reducedMotion || typeof IntersectionObserver === 'undefined') return;
    let intersecting = false;
    const update = () => {
      const running = intersecting && document.visibilityState === 'visible' && getComputedStyle(element).visibility === 'visible';
      if (running) element.setAttribute('data-started', '');
      element.toggleAttribute('data-running', running);
    };
    const observer = new IntersectionObserver((entries) => {
      intersecting = entries[0]?.isIntersecting ?? false;
      update();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      element.removeAttribute('data-started');
      element.removeAttribute('data-running');
    };
  }, [reducedMotion]);

  const depths: Array<'behind' | 'front'> = ['behind', 'front'];
  return (
    <span
      ref={containerRef}
      data-testid="year-in-review-snow"
      aria-hidden="true"
      className={`${SNOW_CLASSES.snow} pointer-events-none absolute inset-0 overflow-hidden`}
    >
      {depths.map((depth) => (
        <span
          key={depth}
          data-snow-depth={depth}
          className={`absolute inset-0 ${depth === 'behind' ? SNOW_CLASSES.behind : ''}`}
          style={depth === 'behind' && occlusionMask ? { maskImage: `url(${JSON.stringify(occlusionMask)})` } : undefined}
        >
          {SNOW_FLAKES.filter((flake) => flake.depth === depth).map((flake) => (
            <SnowFlakeSpan key={flake.id} flake={flake} />
          ))}
        </span>
      ))}
    </span>
  );
}

export const YEAR_IN_REVIEW_SNOW_CLASSES = SNOW_CLASSES;
export default YearInReviewSnow;
