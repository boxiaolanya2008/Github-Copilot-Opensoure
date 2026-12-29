import { useState, type ReactNode } from 'react';
import { useProxiedImageSrc } from '@/features/media';

export interface BrowserTabIconProps {
  faviconUrl?: string | null;
  faviconPng?: string | null;
  faviconVersion?: number;
  fallbackIcon: ReactNode;
}

interface FailedFavicon {
  url: string;
  version: number;
}

export function BrowserTabIcon({ faviconUrl, faviconPng, faviconVersion = 0, fallbackIcon }: BrowserTabIconProps) {
  const [failed, setFailed] = useState<FailedFavicon | null>(null);
  const proxied = useProxiedImageSrc(faviconPng ? undefined : (faviconUrl ?? undefined));
  const src = faviconPng ? `data:image/png;base64,${faviconPng}` : proxied;
  const isFailed = src !== undefined && failed !== null && failed.url === src && failed.version === faviconVersion;

  if (src && !isFailed) {
    return (
      <img
        src={src}
        alt=""
        className="size-4 rounded-[2px] object-contain"
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setFailed({ url: src, version: faviconVersion })}
      />
    );
  }

  return <>{fallbackIcon}</>;
}
