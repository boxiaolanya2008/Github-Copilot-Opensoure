import { useEffect, useRef } from 'react';

const SCROLL_CONTROL_CLASS =
  'h-full overflow-x-scroll overflow-y-hidden focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-default [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-[var(--app-scrollbar-thumb-color)] [&::-webkit-scrollbar-thumb]:bg-clip-content [&::-webkit-scrollbar-thumb:hover]:border-0 [&::-webkit-scrollbar-thumb:hover]:bg-[var(--app-scrollbar-thumb-hover-color)] [&::-webkit-scrollbar-thumb:hover]:bg-clip-border';

export interface DiffHorizontalScrollbarProps {
  visible: boolean;
  maxScrollPx: number;
  trackWidthPx: number;
  scrollLeftPx: number;
  label: string;
  onScrollLeftChange?: (scrollLeftPx: number) => void;
  onVerticalWheel?: (event: WheelEvent) => void;
}

export function DiffHorizontalScrollbar({
  visible,
  maxScrollPx,
  trackWidthPx,
  scrollLeftPx,
  label,
  onScrollLeftChange,
  onVerticalWheel,
}: DiffHorizontalScrollbarProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const enabled = visible && maxScrollPx > 0 && trackWidthPx > 0;
  const clamped = Math.max(0, Math.min(maxScrollPx, scrollLeftPx));

  useEffect(() => {
    const track = scrollRef.current;
    if (!track) return;
    if (!enabled) {
      track.scrollLeft = 0;
      return;
    }
    if (Math.abs(track.scrollLeft - clamped) >= 1) track.scrollLeft = clamped;
  }, [enabled, clamped]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !onVerticalWheel) return;
    const handleWheel = (event: WheelEvent) => {
      if (event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      onVerticalWheel(event);
    };
    root.addEventListener('wheel', handleWheel, { passive: false });
    return () => root.removeEventListener('wheel', handleWheel);
  }, [onVerticalWheel]);

  const handleScroll = () => {
    const track = scrollRef.current;
    if (track) onScrollLeftChange?.(track.scrollLeft);
  };

  return (
    <div ref={rootRef} className="relative shrink-0 overflow-hidden" style={{ height: 8 }} data-testid="diff-horizontal-scrollbar">
      <div
        ref={scrollRef}
        role="group"
        dir="ltr"
        tabIndex={enabled ? 0 : -1}
        aria-label={label}
        aria-hidden={enabled ? undefined : true}
        className={SCROLL_CONTROL_CLASS}
        style={{
          width: enabled ? trackWidthPx : 0,
          visibility: enabled ? 'visible' : 'hidden',
          pointerEvents: enabled ? 'auto' : 'none',
        }}
        onScroll={handleScroll}
        data-testid="diff-horizontal-scrollbar-control"
      >
        <div aria-hidden="true" style={{ width: enabled ? trackWidthPx + maxScrollPx : 0, height: 1 }} />
      </div>
    </div>
  );
}
