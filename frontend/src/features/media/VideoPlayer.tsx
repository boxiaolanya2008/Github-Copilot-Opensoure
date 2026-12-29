import { useState } from 'react';
import { Video } from './Video';

export interface VideoPlayerProps {
  src: string;
  name?: string;
  controls?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  className?: string;
  onOpenInDefaultApp?: () => void;
}

export function VideoPlayer({ src, name = 'Video', controls = true, autoPlay = false, loop = false, muted = false, className, onOpenInDefaultApp }: VideoPlayerProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div data-testid="video-preview-background" className={`flex h-full w-full items-center justify-center ${className ?? ''}`}>
      {failed ? (
        <div className="flex flex-col items-center gap-3 rounded-medium bg-default p-6 text-body-small text-default">
          <p role="alert">Couldn't play this video.</p>
          {onOpenInDefaultApp ? (
            <button
              type="button"
              onClick={onOpenInDefaultApp}
              className="inline-flex h-7 items-center justify-center rounded-medium border border-muted bg-default px-2.5 text-body-small text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
            >
              Open in default app
            </button>
          ) : null}
        </div>
      ) : (
        <div className="relative" data-video-preview-frame="">
          <Video
            src={src}
            controls={controls}
            autoPlay={autoPlay}
            muted={muted}
            loop={loop}
            preload="auto"
            aria-label={name}
            onError={() => setFailed(true)}
            className="max-h-[calc(100vh-160px)] max-w-[calc(100vw-160px)] rounded-medium"
          />
        </div>
      )}
    </div>
  );
}
