import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type ActivityTickerAnimation = 'slide' | 'soft' | 'fade';

export interface ActivityTickerProps {
  text: string;
  animation?: ActivityTickerAnimation;
  className?: string;
  minDisplayMs?: number;
  onDisplayedTextChange?: (text: string) => void;
  animateInitial?: boolean;
  renderText?: (text: string) => ReactNode;
}

interface TickerEntry {
  text: string;
  key: number;
}

const SLIDE_DURATION_MS = 300;
const FADE_DURATION_MS = 150;
const SOFT_DURATION_MS = 180;
const DEFAULT_MIN_DISPLAY_MS = 1000;
const SETTLE_BUFFER_MS = 100;

export const ACTIVITY_READ_TRACKING_CLASSES = {
  listRow: '_listRow_cnftv_1',
  tableRow: '_tableRow_cnftv_2',
  boardTimestamp: '_boardTimestamp_cnftv_3',
  boardCard: '_boardCard_cnftv_43',
  boardTitle: '_boardTitle_cnftv_49',
} as const;

function joinClasses(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

function collapseEntries(entries: TickerEntry[]): TickerEntry[] {
  return entries.length > 1 ? [entries[entries.length - 1]] : entries;
}

export function ActivityTicker({
  text,
  animation = 'slide',
  className,
  minDisplayMs = DEFAULT_MIN_DISPLAY_MS,
  onDisplayedTextChange,
  animateInitial = true,
  renderText,
}: ActivityTickerProps) {
  const [entries, setEntries] = useState<TickerEntry[]>(() => [{ text, key: 0 }]);
  const nextKey = useRef(1);
  const displayedText = useRef(text);
  const lastCommitAt = useRef(Date.now());
  const settleAt = useRef(Date.now());
  const pendingText = useRef<string | null>(null);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(onDisplayedTextChange);

  const duration = animation === 'slide' ? SLIDE_DURATION_MS : animation === 'soft' ? SOFT_DURATION_MS : FADE_DURATION_MS;

  useLayoutEffect(() => {
    callbackRef.current = onDisplayedTextChange;
  });

  const finishExit = useCallback(() => {
    if (swapTimer.current) {
      clearTimeout(swapTimer.current);
      swapTimer.current = null;
    }
    setEntries(collapseEntries);
  }, []);

  const commitText = useCallback(
    (nextText: string) => {
      displayedText.current = nextText;
      lastCommitAt.current = Date.now();
      settleAt.current = Date.now() + duration;
      nextKey.current += 1;
      const key = nextKey.current;
      setEntries((current) => [current[current.length - 1], { text: nextText, key }]);
      callbackRef.current?.(nextText);
      if (swapTimer.current) clearTimeout(swapTimer.current);
      swapTimer.current = setTimeout(finishExit, duration + SETTLE_BUFFER_MS);
    },
    [duration, finishExit],
  );

  useEffect(() => {
    if (text === displayedText.current) {
      pendingText.current = null;
      if (waitTimer.current) {
        clearTimeout(waitTimer.current);
        waitTimer.current = null;
      }
      return;
    }
    pendingText.current = text;
    const now = Date.now();
    const waitForMinDisplay = Math.max(minDisplayMs - (now - lastCommitAt.current), 0);
    const waitForSettle = Math.max(settleAt.current - now, 0);
    const delay = Math.max(waitForMinDisplay, waitForSettle);
    const flush = () => {
      waitTimer.current = null;
      if (pendingText.current === null) return;
      const next = pendingText.current;
      pendingText.current = null;
      if (next === displayedText.current) return;
      commitText(next);
    };
    if (waitTimer.current) clearTimeout(waitTimer.current);
    if (delay === 0) {
      flush();
    } else {
      waitTimer.current = setTimeout(flush, delay);
    }
  }, [text, minDisplayMs, commitText]);

  useEffect(
    () => () => {
      if (waitTimer.current) clearTimeout(waitTimer.current);
      if (swapTimer.current) clearTimeout(swapTimer.current);
    },
    [],
  );

  const multiple = entries.length > 1;
  const isSlide = animation === 'slide';
  const isSoft = animation === 'soft';
  const mask = isSlide ? 'linear-gradient(to bottom, transparent, black 1px, black calc(100% - 1px), transparent)' : undefined;

  return (
    <span
      className={joinClasses('relative inline-grid min-w-0 max-w-full grid-cols-1 justify-items-start overflow-hidden align-baseline', className)}
      style={isSlide ? { height: '1lh', maskImage: mask, WebkitMaskImage: mask } : undefined}
    >
      {entries.map((entry, index) => {
        const exiting = multiple && index === 0;
        const entering = multiple && index === entries.length - 1;
        const initial = !multiple && entry.key === 0;
        const willChange =
          exiting || entering
            ? isSlide
              ? 'transform, opacity'
              : isSoft
                ? 'opacity, transform, filter'
                : 'opacity'
            : initial && animateInitial
              ? 'opacity'
              : undefined;
        return (
          <span
            key={entry.key}
            aria-hidden={exiting || undefined}
            onAnimationEnd={
              exiting
                ? (event) => {
                    if (event.target === event.currentTarget) finishExit();
                  }
                : undefined
            }
            style={willChange ? { willChange } : undefined}
            className={joinClasses(
              'col-start-1 row-start-1 block min-w-0 max-w-full truncate whitespace-nowrap',
              exiting
                ? isSlide
                  ? 'animate-activity-ticker-exit motion-reduce:hidden'
                  : isSoft
                    ? 'animate-activity-ticker-soft-exit motion-reduce:hidden'
                    : 'animate-activity-ticker-fade-exit motion-reduce:hidden'
                : '',
              entering
                ? isSlide
                  ? 'animate-activity-ticker-enter motion-reduce:animate-none'
                  : isSoft
                    ? 'animate-activity-ticker-soft-enter motion-reduce:animate-none'
                    : 'animate-activity-ticker-fade-enter motion-reduce:animate-none'
                : '',
              initial && animateInitial ? 'animate-activity-ticker-initial motion-reduce:animate-none' : '',
            )}
          >
            {renderText ? renderText(entry.text) : entry.text}
          </span>
        );
      })}
    </span>
  );
}

export default ActivityTicker;
