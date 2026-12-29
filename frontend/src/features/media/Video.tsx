import { forwardRef, useEffect, useRef, type VideoHTMLAttributes } from 'react';

const detachedVideos = new WeakSet<HTMLVideoElement>();

function teardownVideo(element: HTMLVideoElement): void {
  element.pause();
  element.removeAttribute('src');
  element.load();
}

export type VideoProps = VideoHTMLAttributes<HTMLVideoElement> & { src?: string };

export const Video = forwardRef<HTMLVideoElement, VideoProps>(function Video({ src, ...rest }, forwardedRef) {
  const elementRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    return () => {
      detachedVideos.add(element);
      queueMicrotask(() => {
        if (detachedVideos.delete(element)) teardownVideo(element);
      });
    };
  }, []);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (src === undefined) {
      element.removeAttribute('src');
    } else if (element.getAttribute('src') !== src) {
      element.setAttribute('src', src);
    }
  }, [src]);

  const mergedRef = (node: HTMLVideoElement | null) => {
    elementRef.current = node;
    if (typeof forwardedRef === 'function') forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  return <video {...rest} ref={mergedRef} />;
});
