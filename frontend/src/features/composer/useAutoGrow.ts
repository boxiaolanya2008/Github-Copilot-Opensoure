import { useLayoutEffect, type RefObject } from 'react';

interface AutoGrowOptions {
  minHeight?: number;
  maxHeight?: number;
}

export function useAutoGrow(
  ref: RefObject<HTMLTextAreaElement | null>,
  value: string,
  { minHeight = 24, maxHeight = 240 }: AutoGrowOptions = {},
): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = 'auto';
    const contentHeight = element.scrollHeight;
    element.style.height = `${Math.max(minHeight, Math.min(contentHeight, maxHeight))}px`;
    element.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
  }, [ref, value, minHeight, maxHeight]);
}
