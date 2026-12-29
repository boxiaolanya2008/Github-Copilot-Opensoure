import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { cx } from '@/lib/utils';
import './onboarding.css';

export interface WordRevealSegment {
  text: string;
  className?: string;
  icon?: ReactNode;
}

export interface WordRevealProps {
  segments: WordRevealSegment[];
  baseDelay?: number;
  wordDelay?: number;
  onComplete?: () => void;
  className?: string;
}

interface RevealWord {
  word: string;
  className?: string;
  icon?: ReactNode;
  index: number;
  key: string;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function flattenSegments(segments: WordRevealSegment[]): RevealWord[] {
  const words: RevealWord[] = [];
  let wordIndex = 0;
  let offset = 0;
  for (const segment of segments) {
    const tokens = segment.text.split(/(\s+)/);
    let isFirstInSegment = true;
    for (const token of tokens) {
      if (token.length === 0) continue;
      words.push({
        word: token,
        className: segment.className,
        icon: isFirstInSegment ? segment.icon : undefined,
        index: wordIndex,
        key: `${offset}-${token.slice(0, 8)}`,
      });
      offset += token.length;
      if (token.trim().length > 0) {
        wordIndex += 1;
        isFirstInSegment = false;
      }
    }
  }
  return words;
}

export function WordReveal({ segments, baseDelay = 0, wordDelay = 60, onComplete, className }: WordRevealProps) {
  const words = useMemo(() => flattenSegments(segments), [segments]);
  const visibleCount = words.filter((entry) => entry.word.trim().length > 0).length;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!onCompleteRef.current) return;
    const reduced = prefersReducedMotion();
    const delay = reduced ? 0 : baseDelay + Math.max(visibleCount - 1, 0) * wordDelay + 400;
    const timer = window.setTimeout(() => onCompleteRef.current?.(), delay);
    return () => window.clearTimeout(timer);
  }, [baseDelay, wordDelay, visibleCount]);

  return (
    <span className={className}>
      {words.map((entry) => {
        if (entry.word.trim().length === 0) {
          return (
            <span key={entry.key} className={entry.className}>
              {entry.word}
            </span>
          );
        }
        const delay = baseDelay + entry.index * wordDelay;
        return (
          <span
            key={entry.key}
            className={cx('onboarding-word', entry.className)}
            style={{ animationDelay: `${delay}ms` }}
          >
            {entry.icon && <span className="onboarding-word-icon">{entry.icon}</span>}
            {entry.word}
          </span>
        );
      })}
    </span>
  );
}
