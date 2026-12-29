import { useRef } from 'react';
import type { PointerEvent, ReactNode } from 'react';

export interface HolographicMonaProps {
  children?: ReactNode;
  className?: string;
  size?: number;
}

const RING_GRADIENT =
  'linear-gradient(115deg, var(--true-color-cyan), var(--true-color-violet) 22%, var(--true-color-pink) 38%, var(--true-color-cyan) 52%, var(--true-color-green) 66%, var(--true-color-violet) 82%, var(--true-color-pink))';

export function HolographicMona({ children, className, size = 18 }: HolographicMonaProps) {
  const frameRef = useRef<HTMLSpanElement>(null);
  const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const handlePointerMove = (event: PointerEvent<HTMLSpanElement>) => {
    const target = frameRef.current;
    if (!target || prefersReduced || event.pointerType !== 'mouse') return;
    const rect = target.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    target.style.setProperty('--holo-shift-x', `${((x - 0.5) * 16).toFixed(2)}px`);
    target.style.setProperty('--holo-shift-y', `${((y - 0.5) * 8).toFixed(2)}px`);
  };

  return (
    <span
      ref={frameRef}
      onPointerMove={handlePointerMove}
      className={`group/verified pointer-events-auto relative isolate inline-flex shrink-0 overflow-hidden rounded-full p-px align-middle ${className ?? ''}`}
      style={{ backgroundImage: RING_GRADIENT, minHeight: size }}
    >
      <span className="inline-flex items-center justify-center rounded-full bg-default px-1.5 text-default">
        {children ?? (
          <img
            src="/assets/mona.png"
            alt="Mona"
            width={size}
            height={size}
            className="size-full rounded-full object-cover"
          />
        )}
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full p-px opacity-0 transition-opacity duration-200 ease-out group-hover/verified:opacity-100"
        style={{
          maskImage: 'linear-gradient(black, black), linear-gradient(black, black)',
          maskClip: 'content-box, border-box',
          maskComposite: 'exclude',
        }}
      >
        <span className="absolute top-1/2 left-1/2 aspect-square w-[200%] -translate-x-1/2 -translate-y-1/2">
          <span
            className="absolute inset-0 animate-[spin_3s_linear_infinite] [animation-play-state:paused] group-hover/verified:[animation-play-state:running]"
            style={{
              backgroundImage:
                'conic-gradient(color-mix(in srgb, var(--true-color-cyan) 60%, var(--background-color-default)), color-mix(in srgb, var(--true-color-violet) 60%, var(--background-color-default)), color-mix(in srgb, var(--true-color-pink) 60%, var(--background-color-default)), color-mix(in srgb, var(--true-color-green) 60%, var(--background-color-default)), color-mix(in srgb, var(--true-color-cyan) 60%, var(--background-color-default)))',
            }}
          />
        </span>
      </span>
    </span>
  );
}
