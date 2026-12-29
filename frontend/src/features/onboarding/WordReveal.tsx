import { useEffect, useRef } from 'react';
import type { AnimationEvent, ReactNode } from 'react';

export interface WordRevealSegment {
  text: string;
  className?: string;
  icon?: ReactNode;
}

export interface WordRevealProps {
  children: WordRevealSegment[];
  baseDelay?: number;
  wordDelay?: number;
  onComplete?: () => void;
  renderWord?: (word: ReactNode) => ReactNode;
}

interface SplitWord {
  word: string;
  className?: string;
  icon?: ReactNode;
  index: number;
  key: string;
}

function splitSegments(segments: WordRevealSegment[]): SplitWord[] {
  const words: SplitWord[] = [];
  let index = 0;
  let offset = 0;
  for (const segment of segments) {
    const parts = segment.text.split(/(\s+)/);
    let first = true;
    for (const part of parts) {
      if (part.length === 0) continue;
      words.push({
        word: part,
        className: segment.className,
        icon: first ? segment.icon : undefined,
        index,
        key: `${offset}-${part.slice(0, 8)}`,
      });
      offset += part.length;
      if (part.trim().length > 0) {
        index += 1;
        first = false;
      }
    }
  }
  return words;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function finishWordAnimation(event: AnimationEvent<HTMLSpanElement>): void {
  const target = event.currentTarget;
  target.classList.remove('animate-onboarding-word-reveal');
  target.style.opacity = '1';
  target.style.animation = 'none';
  target.style.animationDelay = '';
}

export function WordReveal({ children, baseDelay = 0, wordDelay = 60, onComplete, renderWord }: WordRevealProps) {
  const words = splitSegments(children);
  const visibleCount = words.filter((word) => word.word.trim().length > 0).length;
  const reducedMotion = prefersReducedMotion();
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  const firedRef = useRef(false);

  useEffect(() => {
    const totalDelay = reducedMotion ? 0 : baseDelay + Math.max(visibleCount - 1, 0) * wordDelay + 400;
    const timer = setTimeout(() => {
      if (firedRef.current) return;
      firedRef.current = true;
      completeRef.current?.();
    }, totalDelay);
    return () => clearTimeout(timer);
  }, [baseDelay, wordDelay, visibleCount, reducedMotion]);

  return (
    <>
      {words.map((word) => {
        if (word.word.trim().length === 0) {
          return (
            <span key={word.key} className={word.className}>
              {word.word}
            </span>
          );
        }
        const delay = baseDelay + word.index * wordDelay;
        const content = (
          <span
            className={`${word.icon ? 'inline-flex items-baseline gap-1 lg:gap-1.5' : 'inline-block'} opacity-0 animate-onboarding-word-reveal ${
              word.className ?? ''
            }`}
            style={{ animationDelay: `${delay}ms` }}
            onAnimationEnd={finishWordAnimation}
          >
            {word.icon && (
              <span className="inline-flex shrink-0 size-5 lg:size-6 [&>svg]:size-full translate-y-[0.1em]">{word.icon}</span>
            )}
            {word.word}
          </span>
        );
        return <span key={word.key}>{renderWord ? renderWord(content) : content}</span>;
      })}
    </>
  );
}
