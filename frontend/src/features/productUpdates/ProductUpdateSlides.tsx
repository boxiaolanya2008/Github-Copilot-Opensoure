import { createContext, useContext, type ReactNode } from 'react';
import { ArrowLeftIcon, ArrowRightIcon } from '../diagnostics/icons';
import { UiButton, cx } from '../diagnostics/ui';

export const SHARE_AVATAR_GEOMETRY = { cx: 872.5, cy: 60, r: 32.5 } as const;
export const SHARE_MAX_USERNAME_WIDTH = 1025;
export const SHARE_USERNAME_SLICE = 27;
export const SHARE_URL = 'https://gh.io/app';
const MONA_SANS_FONT_URL = '/assets/mona-sans-latin-500-normal-D4gjcAEH.woff2';

export function buildShareText(sessions: number, days: number): string {
  return `I got GitHub App'd! ${sessions.toLocaleString()} session${sessions === 1 ? '' : 's'} across ${days.toLocaleString()} day${days === 1 ? '' : 's'} in 2026. Get your year in the GitHub Copilot app:`;
}

export function buildShareUrl(target: 'x' | 'linkedin', sessions: number, days: number): string {
  const text = buildShareText(sessions, days);
  if (target === 'linkedin') {
    const url = new URL('https://www.linkedin.com/feed/');
    url.searchParams.set('shareActive', 'true');
    url.searchParams.set('text', `${text} ${SHARE_URL}`);
    return url.toString();
  }
  const url = new URL('https://twitter.com/intent/tweet');
  url.searchParams.set('text', text);
  url.searchParams.set('url', SHARE_URL);
  return url.toString();
}

async function loadShareFontCss(): Promise<string> {
  return `@font-face{font-family:'Mona Sans';font-style:normal;font-weight:500;src:url(${MONA_SANS_FONT_URL}) format('woff2');}`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Avatar read failed'));
    reader.readAsDataURL(blob);
  });
}

export async function renderShareSvg(source: SVGSVGElement, avatarUrl?: string): Promise<string> {
  await document.fonts?.ready;
  const clone = source.cloneNode(true) as SVGSVGElement;
  const username = source.querySelector('[data-share-username]');
  const usernameText = username?.textContent ?? '';
  const usernameWidth = (username as SVGTextElement | null)?.getComputedTextLength?.();
  if (usernameText && usernameWidth && usernameWidth > SHARE_MAX_USERNAME_WIDTH) {
    const target = clone.querySelector('[data-share-username]');
    if (target) target.textContent = `${usernameText.slice(0, SHARE_USERNAME_SLICE)}…`;
  }
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = await loadShareFontCss();
  clone.querySelector('defs')?.prepend(style);
  for (const image of Array.from(clone.querySelectorAll('image'))) {
    const href = image.getAttribute('href');
    if (!href || href.startsWith('data:') || href.startsWith('#')) continue;
    try {
      const response = await fetch(href);
      if (!response.ok) continue;
      const blob = await response.blob();
      image.setAttribute('href', `data:${blob.type};base64,${await blobToBase64(blob)}`);
    } catch {
      // Leave the href untouched when the artwork cannot be inlined.
    }
  }
  if (avatarUrl) {
    const response = await fetch(avatarUrl);
    if (!response.ok) throw new Error('Avatar request failed');
    const blob = await response.blob();
    if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(blob.type)) {
      throw new Error('Unsupported avatar image');
    }
    const avatarSlot = clone.querySelector('[data-share-avatar]');
    if (!avatarSlot) throw new Error('Share image avatar is unavailable');
    const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    image.setAttribute('href', `data:${blob.type};base64,${await blobToBase64(blob)}`);
    const diameter = String(SHARE_AVATAR_GEOMETRY.r * 2);
    image.setAttribute('x', String(SHARE_AVATAR_GEOMETRY.cx - SHARE_AVATAR_GEOMETRY.r));
    image.setAttribute('y', String(SHARE_AVATAR_GEOMETRY.cy - SHARE_AVATAR_GEOMETRY.r));
    image.setAttribute('width', diameter);
    image.setAttribute('height', diameter);
    image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    image.setAttribute('clip-path', 'url(#year-in-review-share-avatar)');
    avatarSlot.append(image);
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
}

export const ReducedMotionContext = createContext(false);

function usePrefersReducedMotionLocal(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useShareReducedMotion(): boolean {
  const fromContext = useContext(ReducedMotionContext);
  return usePrefersReducedMotionLocal() || fromContext;
}

export interface SlideNavigationState {
  direction: number;
  animated: boolean;
}

export interface ProductUpdateAction {
  label: string;
  onClick: () => void;
}

export interface ProductUpdateDef {
  id: string;
  name: string;
  title: string;
  description: string;
  artwork?: ReactNode;
  action?: ProductUpdateAction;
  secondaryAction?: ProductUpdateAction;
  tertiaryAction?: ProductUpdateAction;
  additionalActions?: ReactNode;
  layout?: 'wide';
  skipArtworkTransition?: boolean;
  highlightArtworkSize?: 'default' | 'compact' | 'tall';
}

export interface ArtworkProps {
  update: ProductUpdateDef;
  navigation: SlideNavigationState;
  move?: boolean;
}

export function Artwork({ update, navigation, move }: ArtworkProps) {
  const reduced = usePrefersReducedMotionLocal();
  const nested = useContext(ReducedMotionContext);
  const animated = navigation.animated && !reduced;
  return (
    <div className="absolute inset-0 grid overflow-hidden [&>div]:min-h-0">
      <div className="relative isolate grid min-w-0">
        <div
          key={`${update.id}-${nested}-${reduced}`}
          className="col-start-1 row-start-1 min-w-0"
          style={{
            opacity: animated ? 0 : 1,
            transform: animated ? (move ? 'translateX(16px)' : 'translateX(12px)') : undefined,
            transition: animated ? 'opacity 220ms ease, transform 220ms ease' : undefined,
          }}
        >
          {update.artwork}
        </div>
      </div>
    </div>
  );
}

export interface CopyStackProps {
  updates: ProductUpdateDef[];
  update: ProductUpdateDef | undefined;
  variant: 'default' | 'highlight' | 'overview' | 'immersive';
}

export function CopyStack({ updates, update, variant }: CopyStackProps) {
  const HeadingTag = variant === 'highlight' ? 'h3' : 'h2';
  const headingClass =
    variant === 'immersive'
      ? 'font-[family-name:var(--font-sans-display)] text-title-large leading-[1.15] font-medium tracking-tight @min-[760px]:text-display'
      : variant === 'overview'
        ? 'text-title-small font-medium'
        : 'text-title-medium font-medium';
  return (
    <div className="grid">
      {updates.map((item) => (
        <div key={item.id} aria-hidden="true" className="invisible col-start-1 row-start-1 min-w-0">
          <HeadingTag className={headingClass}>{item.title}</HeadingTag>
          <p className="mt-1.5 text-body-medium text-muted">{item.description}</p>
        </div>
      ))}
      {update ? (
        <div
          key={update.id}
          className={`-mx-3 col-start-1 row-start-1 px-3 ${variant === 'immersive' ? 'overflow-y-clip' : 'overflow-hidden'}`}
        >
          <div className="relative isolate grid min-w-0">
            <div className="col-start-1 row-start-1 min-w-0">
              <div className="wrap-anywhere" data-selectable="true">
                <HeadingTag className={headingClass}>{update.title}</HeadingTag>
                {update.description ? (
                  <p
                    className={
                      variant === 'immersive'
                        ? 'mt-3 text-body-large text-muted'
                        : `${variant === 'overview' ? 'mt-2' : 'mt-1.5'} text-body-medium text-muted`
                    }
                  >
                    {update.description}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface NavigationProps {
  selectedIndex: number;
  featureCount: number;
  onSelect?: (index: number, animate: boolean, announce: boolean, stable?: boolean) => void;
  onComplete?: () => void;
  primary?: boolean;
  size?: 'small' | 'medium' | 'large';
  align?: 'start' | 'end';
  presentation?: 'default' | 'fullscreen';
  hasFinalAction?: boolean;
  persistent?: boolean;
}

export function Navigation({
  selectedIndex,
  featureCount,
  onSelect,
  onComplete,
  primary,
  size = 'medium',
  align = 'end',
  presentation = 'default',
  hasFinalAction,
  persistent,
}: NavigationProps) {
  if (presentation === 'fullscreen') {
    const isLast = selectedIndex === featureCount - 1;
    const showBack = persistent || selectedIndex > 0;
    const showNext = persistent || !isLast;
    return (
      <div className="flex items-center gap-2">
        {showBack ? (
          <UiButton
            size={size}
            variant="default"
            data-overview-back=""
            aria-disabled={persistent && selectedIndex === 0 ? true : undefined}
            className={persistent && selectedIndex === 0 ? 'opacity-60' : undefined}
            leadingVisual={persistent ? <ArrowLeftIcon size={16} /> : undefined}
            onClick={() => selectedIndex > 0 && onSelect?.(selectedIndex - 1, true, true)}
          >
            Back
          </UiButton>
        ) : null}
        {!isLast || persistent ? (
          <UiButton
            data-overview-next=""
            variant={isLast && !persistent ? 'default' : 'primary'}
            size={size}
            aria-disabled={isLast && !hasFinalAction ? true : undefined}
            className={isLast && !hasFinalAction ? 'opacity-60' : undefined}
            trailingVisual={persistent && !primary ? <ArrowRightIcon size={16} /> : undefined}
            onClick={() => {
              if (isLast) onComplete?.();
              else onSelect?.(selectedIndex + 1, true, true);
            }}
          >
            {primary ? 'Close' : 'Next'}
          </UiButton>
        ) : hasFinalAction && onComplete ? (
          <UiButton variant="primary" size={size} onClick={onComplete}>
            Done
          </UiButton>
        ) : null}
      </div>
    );
  }

  const containerClass = `flex items-center gap-1 ${align === 'end' ? 'ml-auto' : ''}`;
  return (
    <div className={containerClass}>
      <UiButton
        size={size}
        variant="invisible"
        aria-label="Previous feature"
        disabled={selectedIndex === 0}
        title={selectedIndex === 0 ? "You're on the first feature" : undefined}
        leadingVisual={<ArrowLeftIcon size={16} />}
        onClick={() => onSelect?.(selectedIndex - 1, true, true)}
        className={selectedIndex === 0 ? 'opacity-50' : undefined}
      >
        <span className="sr-only">Previous feature</span>
      </UiButton>
      {onComplete ? (
        selectedIndex === featureCount - 1 ? (
          <UiButton variant={primary ? 'primary' : 'default'} size={size} onClick={onComplete}>
            Done
          </UiButton>
        ) : (
          <UiButton
            variant={primary ? 'primary' : 'default'}
            size={size}
            aria-label="Next feature"
            trailingVisual={<ArrowRightIcon size={16} />}
            onClick={() => onSelect?.(selectedIndex + 1, true, true)}
          >
            Next
          </UiButton>
        )
      ) : (
        <UiButton
          size={size}
          variant="invisible"
          aria-label="Next feature"
          disabled={selectedIndex === featureCount - 1}
          title={selectedIndex === featureCount - 1 ? "You're on the last feature" : undefined}
          leadingVisual={<ArrowRightIcon size={16} />}
          onClick={() => onSelect?.(selectedIndex + 1, true, true)}
          className={selectedIndex === featureCount - 1 ? 'opacity-50' : undefined}
        >
          <span className="sr-only">Next feature</span>
        </UiButton>
      )}
    </div>
  );
}

export interface ProductUpdateSlidesProps {
  updates: ProductUpdateDef[];
  selectedIndex: number;
  onSelect?: (index: number, animate: boolean, announce: boolean, stable?: boolean) => void;
  onComplete?: () => void;
  primary?: boolean;
  align?: 'start' | 'end';
  presentation?: 'default' | 'fullscreen';
  hasFinalAction?: boolean;
  persistent?: boolean;
  variant?: CopyStackProps['variant'];
  showArtwork?: boolean;
}

export function ProductUpdateSlides({
  updates,
  selectedIndex,
  onSelect,
  onComplete,
  primary,
  align = 'end',
  presentation = 'default',
  hasFinalAction,
  persistent,
  variant = 'highlight',
  showArtwork = true,
}: ProductUpdateSlidesProps) {
  const selected = updates[Math.min(Math.max(selectedIndex, 0), Math.max(updates.length - 1, 0))];
  if (!selected) return null;
  return (
    <div className="min-w-0">
      {showArtwork && selected.artwork ? (
        <div
          className={cx(
            'relative overflow-hidden bg-neutral-muted',
            selected.highlightArtworkSize === 'tall'
              ? 'aspect-[55/32] max-h-[min(16rem,40vh)]'
              : selected.highlightArtworkSize === 'compact'
                ? 'h-32'
                : 'h-48',
          )}
          aria-hidden="true"
        >
          <Artwork update={selected} navigation={{ direction: 1, animated: false }} />
        </div>
      ) : null}
      <CopyStack updates={updates} update={selected} variant={variant} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>{selected.action ? <UiButton variant="primary" size="small" onClick={selected.action.onClick}>{selected.action.label}</UiButton> : null}</div>
        <Navigation
          selectedIndex={selectedIndex}
          featureCount={updates.length}
          onSelect={onSelect}
          onComplete={onComplete}
          primary={primary}
          align={align}
          presentation={presentation}
          hasFinalAction={hasFinalAction}
          persistent={persistent}
        />
      </div>
    </div>
  );
}
