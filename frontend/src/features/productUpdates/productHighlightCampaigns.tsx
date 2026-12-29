import { useId, useState, type ReactNode } from 'react';
import { CloseIcon } from '../diagnostics/icons';
import { UiButton, cx } from '../diagnostics/ui';
import { YearInReviewSnow } from '../yearInReview/YearInReviewSnow';
import {
  Artwork,
  CopyStack,
  Navigation,
  type ProductUpdateDef,
  type SlideNavigationState,
} from './ProductUpdateSlides';

export const PRODUCT_UPDATE_CAMPAIGN_IDS = {
  yearInReview: 'year-in-review-2026-v1',
  customize: 'customize-launch-v1',
  autoTiers: 'auto-tiers-launch-v1',
  voiceControl: 'voice-control-intro-v1',
} as const;

const INVITATION_ARTWORK = {
  dark: '/assets/invitation-dark-DR_xhDvI.jpg',
  light: '/assets/invitation-light-CQg1NsYe.jpg',
} as const;

function activeTone(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'light';
  const attr = document.documentElement.getAttribute('data-color-mode');
  if (attr === 'dark') return 'dark';
  if (attr === 'light') return 'light';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function YearInReviewHighlightArtwork() {
  const tone = activeTone();
  return (
    <div className="relative size-full overflow-hidden bg-neutral-muted">
      <img src={INVITATION_ARTWORK[tone]} alt="" width={1354} height={704} className="absolute inset-0 size-full object-cover object-bottom" />
      <YearInReviewSnow />
    </div>
  );
}

const CUSTOMIZE_TRACKS = [
  [
    { id: 'context7', src: '/mcp-icons/context7.png' },
    { id: 'netdata', src: '/mcp-icons/netdata.png' },
    { id: 'slack', src: '/mcp-icons/slack.png' },
    { id: 'markitdown', src: '/mcp-icons/markitdown.png' },
  ],
  [
    { id: 'chrome-devtools', src: '/mcp-icons/chrome-devtools.png' },
    { id: 'playwright', src: '/mcp-icons/playwright.png' },
    { id: 'figma', src: '/mcp-icons/figma.png' },
    { id: 'serena', src: '/mcp-icons/serena.png' },
  ],
];

function CustomizeIconRow({ icons }: { icons: Array<{ id: string; src: string }> }) {
  return (
    <div className="flex flex-row justify-center gap-2 pr-2">
      {icons.map((icon) => (
        <span key={icon.id} className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-medium bg-white p-1.5">
          <img src={icon.src} alt="" draggable={false} className="size-full object-contain" />
        </span>
      ))}
    </div>
  );
}

export function CustomizeArtwork() {
  return (
    <div className="flex h-full flex-col justify-center gap-2 overflow-hidden bg-neutral-muted py-4">
      {CUSTOMIZE_TRACKS.map((icons, index) => (
        <CustomizeIconRow key={index} icons={icons} />
      ))}
    </div>
  );
}

const AUTO_TIERS = [
  { id: 'efficiency', name: 'Efficiency' },
  { id: 'balance', name: 'Balance' },
  { id: 'intelligence', name: 'Intelligence' },
];

export function AutoTiersArtwork() {
  return (
    <div className="pointer-events-none relative flex h-full min-h-32 items-center justify-center overflow-hidden bg-default px-3 font-[family-name:var(--font-sans-display)]">
      <div className="relative w-full">
        <div className="absolute inset-x-0 top-0 flex h-8 items-center rounded-medium border border-accent bg-muted px-2 text-accent">
          <span className="text-body-ui">Balance</span>
        </div>
        <div className="relative pt-0">
          {AUTO_TIERS.map((tier) => (
            <div key={tier.id} className="flex h-8 items-center pl-7 text-body-ui text-muted">
              <span>{tier.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function VoiceIntroArtwork() {
  return (
    <div className="pointer-events-none relative flex h-full min-h-32 flex-col items-center justify-center gap-5 overflow-hidden bg-muted">
      <div className="flex h-8 items-center gap-2 rounded-full border border-muted bg-default px-3 text-body-ui text-default">
        <span className="size-2 rounded-full bg-accent" />
        <span>Listening</span>
      </div>
      <div className="flex gap-2 text-body-small text-muted">
        <span className="rounded-full bg-default px-2 py-1">open search</span>
        <span className="rounded-full bg-default px-2 py-1">new session</span>
      </div>
    </div>
  );
}

export function createYearInReviewCampaign(): ProductUpdateDef {
  return {
    id: PRODUCT_UPDATE_CAMPAIGN_IDS.yearInReview,
    name: "GitHub App'd",
    title: 'Your 2026 had range',
    description: 'Look back on your year, revisit your favorite models, and share your results.',
    artwork: <YearInReviewHighlightArtwork />,
    highlightArtworkSize: 'tall',
    action: { label: "Get GitHub App'd", onClick: () => undefined },
  };
}

export function createCustomizeCampaign(onOpenCustomize?: () => void): ProductUpdateDef {
  return {
    id: PRODUCT_UPDATE_CAMPAIGN_IDS.customize,
    name: 'Customize',
    title: 'Make Copilot yours',
    description: 'Add MCP servers, skills, plugins, and canvases for the way you work.',
    artwork: <CustomizeArtwork />,
    action: { label: 'Customize', onClick: () => onOpenCustomize?.() },
  };
}

export function createAutoTiersCampaign(isUsingAuto: boolean, onPrimaryAction?: () => void): ProductUpdateDef {
  return {
    id: PRODUCT_UPDATE_CAMPAIGN_IDS.autoTiers,
    name: 'Auto tiers',
    title: 'New Auto tiers',
    description: 'Steer how Auto balances cost and quality for your task, without switching models manually.',
    artwork: <AutoTiersArtwork />,
    action: { label: isUsingAuto ? 'Choose a tier' : 'Switch to Auto', onClick: () => onPrimaryAction?.() },
  };
}

export function createVoiceControlCampaign(shortcutLabel = 'Control+Shift+V'): ProductUpdateDef {
  return {
    id: PRODUCT_UPDATE_CAMPAIGN_IDS.voiceControl,
    name: 'Voice control',
    title: 'Control the app by voice',
    description: `Hold ${shortcutLabel} and say a button's name or a command.`,
    artwork: <VoiceIntroArtwork />,
    action: { label: 'Try it', onClick: () => undefined },
  };
}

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
