import { useCallback, useLayoutEffect, useRef, useState, type RefObject, type WheelEvent as ReactWheelEvent } from 'react';

export const SCROLL_BOTTOM_THRESHOLD = 48;

export interface ConversationScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export interface ConversationScrollState {
  atBottom: boolean;
  distanceFromBottom: number;
  showScrollToBottom: boolean;
}

export function computeConversationScrollState(metrics: ConversationScrollMetrics): ConversationScrollState {
  const distanceFromBottom = Math.max(0, metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight);
  const atBottom = distanceFromBottom <= SCROLL_BOTTOM_THRESHOLD;
  return {
    atBottom,
    distanceFromBottom,
    showScrollToBottom: !atBottom,
  };
}

export interface AutoFollowInput {
  atBottom: boolean;
  userScrolledAway: boolean;
}

export function canAutoFollow({ atBottom, userScrolledAway }: AutoFollowInput): boolean {
  return atBottom && !userScrolledAway;
}

export interface UseConversationScrollOptions {
  sessionId: string;
  contentRef: RefObject<HTMLElement>;
}

export interface UseConversationScrollResult {
  scrollRef: RefObject<HTMLDivElement>;
  atBottomRef: RefObject<boolean>;
  showScrollToBottom: boolean;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
  handleScroll: () => void;
  handleWheel: (event: Pick<ReactWheelEvent, 'deltaY'> | Pick<WheelEvent, 'deltaY'>) => void;
  autoFollow: () => void;
}

export function useConversationScroll({ sessionId, contentRef }: UseConversationScrollOptions): UseConversationScrollResult {
  const scrollRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const userScrolledAwayRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const lastSessionRef = useRef<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    userScrolledAwayRef.current = false;
    atBottomRef.current = true;
    setShowScrollToBottom(false);
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior });
  }, []);

  const autoFollow = useCallback(() => {
    if (!canAutoFollow({ atBottom: atBottomRef.current, userScrolledAway: userScrolledAwayRef.current })) return;
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }, []);

  const handleScroll = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    const state = computeConversationScrollState(element);
    const previousTop = lastScrollTopRef.current;
    lastScrollTopRef.current = element.scrollTop;
    if (state.atBottom) {
      const movedUp = element.scrollTop < previousTop;
      if (!movedUp || !userScrolledAwayRef.current) userScrolledAwayRef.current = false;
    } else {
      userScrolledAwayRef.current = true;
    }
    atBottomRef.current = state.atBottom;
    setShowScrollToBottom((previous) => (previous === state.showScrollToBottom ? previous : state.showScrollToBottom));
  }, []);

  const handleWheel = useCallback((event: { deltaY: number }) => {
    if (event.deltaY < 0) userScrolledAwayRef.current = true;
  }, []);

  useLayoutEffect(() => {
    if (!sessionId) {
      lastSessionRef.current = null;
      return;
    }
    if (lastSessionRef.current === sessionId) return;
    lastSessionRef.current = sessionId;
    userScrolledAwayRef.current = false;
    atBottomRef.current = true;
    lastScrollTopRef.current = 0;
    setShowScrollToBottom(false);
    const element = scrollRef.current;
    if (!element) return;
    lastScrollTopRef.current = element.scrollTop;
    element.scrollTop = element.scrollHeight;
  }, [sessionId]);

  useLayoutEffect(() => {
    if (!sessionId) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const content = contentRef.current;
    const pin = () => autoFollow();
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(pin);
    resizeObserver?.observe(scroller);
    if (content) resizeObserver?.observe(content);
    const spacer = scroller.lastElementChild;
    if (spacer && spacer !== content) resizeObserver?.observe(spacer);
    const mutationObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(pin);
    if (content) mutationObserver?.observe(content, { childList: true, subtree: true, characterData: true });
    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [sessionId, contentRef, autoFollow]);

  return {
    scrollRef,
    atBottomRef,
    showScrollToBottom,
    scrollToBottom,
    handleScroll,
    handleWheel,
    autoFollow,
  };
}
