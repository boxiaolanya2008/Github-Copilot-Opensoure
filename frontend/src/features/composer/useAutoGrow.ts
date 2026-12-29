import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const MAX_TEXTAREA_HEIGHT_PX = 240;

// Auto-grows a textarea between `minHeight` and the composer ceiling (mirrors assets/autogrow-height chunk).
export function useAutoGrow(text: string, minRows: number): { textareaRef: RefObject<HTMLTextAreaElement>; resize: () => void } {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [minHeight, setMinHeight] = useState<number | null>(null);

  const resize = useCallback(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    const nextHeight = Math.min(element.scrollHeight, MAX_TEXTAREA_HEIGHT_PX);
    element.style.height = `${nextHeight}px`;
    element.style.overflowY = element.scrollHeight > MAX_TEXTAREA_HEIGHT_PX ? 'auto' : 'hidden';
  }, []);

  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    if (minHeight === null) {
      const computed = getComputedStyle(element);
      const lineHeight = Number.parseFloat(computed.lineHeight) || 20;
      const paddingTop = Number.parseFloat(computed.paddingTop) || 0;
      const paddingBottom = Number.parseFloat(computed.paddingBottom) || 0;
      setMinHeight(Math.max(lineHeight * Math.max(1, minRows) + paddingTop + paddingBottom, 0));
    }
  }, [minHeight, minRows]);

  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    if (minHeight !== null) element.style.minHeight = `${minHeight}px`;
    resize();
  }, [text, minHeight, resize]);

  return { textareaRef, resize };
}
