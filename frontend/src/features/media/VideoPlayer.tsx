import { useEffect, useRef, type VideoHTMLAttributes } from 'react';
import { cx } from '@/lib/utils';
import './media.css';

export interface VideoPlayerProps extends Omit<VideoHTMLAttributes<HTMLVideoElement>, 'src' | 'poster'> {
  src?: string;
  poster?: string;
}

const pendingDetach = new WeakSet<HTMLVideoElement>();

function detachVideoElement(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

export function VideoPlayer({ src, poster, className, controls = true, children, ...videoProps }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    pendingDetach.delete(video);
    return () => {
      pendingDetach.add(video);
      queueMicrotask(() => {
        if (pendingDetach.has(video)) detachVideoElement(video);
      });
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (src === undefined) {
      video.removeAttribute('src');
      return;
    }
    if (video.getAttribute('src') !== src) video.setAttribute('src', src);
  }, [src]);

  return (
    <video ref={videoRef} className={cx('media-video', className)} poster={poster} controls={controls} {...videoProps}>
      {children}
    </video>
  );
}
