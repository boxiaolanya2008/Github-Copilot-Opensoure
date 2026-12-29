const PRIVATE_USER_IMAGES_HOST = 'private-user-images.githubusercontent.com';
const ATTACHMENT_ASSET_PATTERN = /(?:^|-)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=\.[^/]*$|$)/i;

export interface ProxiedMediaOptions {
  context?: string;
  githubAccountId?: string;
  proxyPublicHttps?: boolean;
}

export interface ProxiedMedia {
  src: string | undefined;
  mediaType: 'image' | 'video' | undefined;
  loading: boolean;
  onError: () => void;
}

export function resolveUserAttachmentUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== PRIVATE_USER_IMAGES_HOST) return url;
    const fileName = parsed.pathname.split('/').pop() ?? '';
    const match = fileName.match(ATTACHMENT_ASSET_PATTERN);
    return match ? `https://github.com/user-attachments/assets/${match[1].toLowerCase()}` : url;
  } catch {
    return url;
  }
}

export function getProxiedImageSrc(src: string | undefined): string | undefined {
  if (!src) return undefined;
  return resolveUserAttachmentUrl(src);
}

export function useProxiedImageSrc(src: string | undefined): string | undefined {
  return getProxiedImageSrc(src);
}

export function useProxiedMediaSrc(src: string | undefined, _options?: ProxiedMediaOptions): ProxiedMedia {
  return {
    src: src ? resolveUserAttachmentUrl(src) : undefined,
    mediaType: undefined,
    loading: false,
    onError: () => undefined,
  };
}
