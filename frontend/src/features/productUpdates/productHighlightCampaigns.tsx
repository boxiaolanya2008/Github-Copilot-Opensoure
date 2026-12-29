import { useId, useState, type ReactNode } from 'react';
import { CloseIcon } from '../diagnostics/icons';
import { UiButton, cx } from '../diagnostics/ui';
import {
  Artwork,
  CopyStack,
  Navigation,
  type ProductUpdateDef,
  type SlideNavigationState,
} from './ProductUpdateSlides';

export function productUpdateArtworkSizeClass(size: ProductUpdateDef['highlightArtworkSize']): string {
  if (size === 'compact') return 'h-32';
  if (size === 'tall') return 'aspect-[55/32] max-h-[min(16rem,40vh)]';
  return 'h-48';
}

export interface ProductUpdateHighlightsProps {
  updates: ProductUpdateDef[];
  selectedId: string;
  onSelect: (id: string) => void;
  onDismiss?: () => void;
}

export function ProductUpdateHighlights({ updates, selectedId, onSelect, onDismiss }: ProductUpdateHighlightsProps) {
  const headingId = useId();
  const [navigation, setNavigation] = useState<SlideNavigationState>({ direction: 1, animated: false });
  if (updates.length < 2) return null;
  const index = Math.max(0, updates.findIndex((update) => update.id === selectedId));
  const update = updates[index];

  const select = (nextIndex: number, animated: boolean) => {
    const next = updates[nextIndex];
    if (!next) return;
    setNavigation({ direction: nextIndex > index ? 1 : -1, animated });
    onSelect(next.id);
    const announcement = `${nextIndex + 1} of ${updates.length}. ${next.title}. ${next.description}`;
    const region = document.getElementById('screen-reader-notice-polite');
    if (region) region.textContent = announcement;
  };

  return (
    <aside aria-labelledby={headingId} className="relative w-[440px] max-w-full overflow-hidden rounded-large surface-floating">
      <h2 id={headingId} className="sr-only">
        What’s new
      </h2>
      <div className="grid">
        <div className={cx('relative overflow-hidden bg-neutral-muted', productUpdateArtworkSizeClass(update.highlightArtworkSize))} aria-hidden="true">
          <Artwork update={update} navigation={navigation} />
        </div>
        <div className="relative flex min-w-0 flex-col justify-center">
          <div className="p-4">
            <CopyStack updates={updates} update={update} variant="highlight" />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {update.action ? (
                  <UiButton variant="primary" size="small" onClick={update.action.onClick}>
                    {update.action.label}
                  </UiButton>
                ) : null}
              </div>
              <Navigation
                selectedIndex={index}
                featureCount={updates.length}
                onSelect={(nextIndex, animated) => select(nextIndex, animated)}
              />
            </div>
          </div>
          {onDismiss ? (
            <button
              type="button"
              aria-label="Close updates"
              onClick={onDismiss}
              className="absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-medium bg-default text-muted hover:text-default"
            >
              <CloseIcon size={12} />
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}

export interface FeatureHighlightBannerProps {
  title: ReactNode;
  description: ReactNode;
  visual: ReactNode;
  visualPlacement?: 'left' | 'top';
  visualEdgeShadow?: boolean;
  visualSize?: 'default' | 'compact' | 'tall';
  primaryAction: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  onDismiss?: () => void;
}

export function FeatureHighlightBanner({
  title,
  description,
  visual,
  visualPlacement = 'left',
  visualEdgeShadow = true,
  visualSize = 'default',
  primaryAction,
  secondaryAction,
  onDismiss,
}: FeatureHighlightBannerProps) {
  const headingId = useId();
  const visualBoxClass =
    visualPlacement === 'top'
      ? `relative overflow-hidden bg-neutral-muted ${productUpdateArtworkSizeClass(visualSize)}`
      : 'relative overflow-hidden bg-neutral-muted min-h-32';
  return (
    <aside aria-labelledby={headingId} className="relative w-[440px] max-w-full overflow-hidden rounded-large surface-floating">
      <div className={visualPlacement === 'top' ? 'grid' : 'grid min-h-32 grid-cols-[128px_minmax(0,1fr)]'}>
        <div aria-hidden="true" className={visualBoxClass}>
          {visual}
          {visualEdgeShadow && visualPlacement === 'left' ? (
            <div className="pointer-events-none absolute inset-y-0 right-0 w-4 bg-linear-to-l from-neutral-emphasis/10 to-transparent" />
          ) : null}
        </div>
        <div className="relative flex min-w-0 flex-col justify-center">
          <div className="p-4">
            <div className={cx('flex flex-wrap items-center gap-x-2 gap-y-1', onDismiss && visualPlacement === 'left' ? 'pr-6' : '')}>
              <h2 id={headingId} className="text-body-ui font-medium text-default">
                {title}
              </h2>
            </div>
            <p className="mt-1 text-body-ui text-pretty text-muted">{description}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <UiButton size="small" variant="default" onClick={primaryAction.onClick}>
                {primaryAction.label}
              </UiButton>
              {secondaryAction ? (
                <UiButton size="small" variant="invisible" onClick={secondaryAction.onClick}>
                  {secondaryAction.label}
                </UiButton>
              ) : null}
            </div>
          </div>
          {onDismiss ? (
            <button
              type="button"
              aria-label="Close banner"
              onClick={onDismiss}
              className={cx(
                'absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-medium text-muted hover:text-default',
                visualPlacement === 'top' ? 'bg-default' : '',
              )}
            >
              <CloseIcon size={12} />
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
