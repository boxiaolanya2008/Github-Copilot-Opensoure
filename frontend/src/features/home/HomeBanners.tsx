import type { CSSProperties, ReactNode } from 'react';
import { useState } from 'react';
import { CheckIcon, ChevronDownIcon, CloseIcon, SlidersIcon } from './icons';

type BannerTone = 'neutral' | 'accent' | 'success' | 'attention';

const TONE_VARS: Record<BannerTone, { surface: string; border: string }> = {
  neutral: { surface: 'var(--featured-banner-tone-neutral-surface)', border: 'var(--featured-banner-tone-neutral-border)' },
  accent: { surface: 'var(--featured-banner-tone-accent-surface)', border: 'var(--featured-banner-tone-accent-border)' },
  success: { surface: 'var(--featured-banner-tone-success-surface)', border: 'var(--featured-banner-tone-success-border)' },
  attention: {
    surface: 'var(--featured-banner-tone-attention-surface)',
    border: 'var(--featured-banner-tone-attention-border)',
  },
};

interface FeaturedBannerProps {
  icon?: ReactNode;
  headline: ReactNode;
  supportLine?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  dismissDisabledReason?: string;
  headingLevel?: 'h2' | 'h3';
  surface?: 'default' | BannerTone;
  contentClassName?: string;
}

function FeaturedBanner({
  icon,
  headline,
  supportLine,
  action,
  onDismiss,
  dismissLabel = 'Dismiss',
  dismissDisabledReason,
  headingLevel = 'h2',
  surface = 'default',
  contentClassName,
}: FeaturedBannerProps) {
  const Heading = headingLevel;
  const tone = TONE_VARS[surface === 'default' ? 'neutral' : surface];
  const style = {
    '--fb-surface': surface === 'default' ? 'var(--background-color-default)' : tone.surface,
    '--fb-border': tone.border,
    '--fb-mark': tone.border,
  } as CSSProperties;
  const hasSupport = Boolean(supportLine);
  const handleDismiss = () => {
    if (dismissDisabledReason) return;
    onDismiss?.();
  };
  return (
    <div className="@container">
      <section
        className="relative isolate flex items-center gap-x-4 overflow-hidden rounded-large bg-[var(--fb-surface)] px-4 py-3 @max-[32rem]:items-start @max-[32rem]:p-4 @max-[20rem]:flex-col @max-[20rem]:gap-3"
        style={style}
      >
        {icon ? (
          <span className={`flex size-7 shrink-0 items-center justify-center text-default${hasSupport ? ' self-start mt-1 @max-[20rem]:mt-0' : ''}`} aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <div className="flex min-w-0 flex-1 items-center gap-x-4 @max-[32rem]:flex-col @max-[32rem]:items-start @max-[32rem]:gap-3">
          <div className="relative min-w-0 flex-1">
            <div className={contentClassName ?? 'flex flex-col'}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Heading className="min-w-0 text-body-ui font-semibold text-default text-balance">{headline}</Heading>
              </div>
              {supportLine ? <p className="text-caption text-default/70">{supportLine}</p> : null}
            </div>
          </div>
          <div className={`flex shrink-0 flex-wrap items-center gap-1${hasSupport ? ' self-start mt-1 @max-[32rem]:mt-0' : ''}`}>
            {action}
            {onDismiss ? (
              <button
                type="button"
                aria-label={dismissLabel}
                aria-disabled={dismissDisabledReason ? true : undefined}
                onClick={handleDismiss}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default @max-[32rem]:hidden"
              >
                <CloseIcon size={16} />
              </button>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

export type PrereleaseNudgeStatus = 'idle' | 'switching' | 'switched' | 'error';

export interface HomePrereleaseNudgeBannerProps {
  status?: PrereleaseNudgeStatus;
  errorMessage?: string;
  onSwitch: () => void;
  onOpenSettings: () => void;
  onDismiss: () => void;
  onConfirmationDone?: () => void;
}

export function HomePrereleaseNudgeBanner({
  status = 'idle',
  errorMessage,
  onSwitch,
  onOpenSettings,
  onDismiss,
}: HomePrereleaseNudgeBannerProps) {
  const [channelOpen, setChannelOpen] = useState(false);
  const switched = status === 'switched';
  const headline = switched
    ? "You're on Prerelease"
    : status === 'error'
      ? "Couldn't switch to Prerelease"
      : 'Get new features first';
  const supportLine = switched
    ? 'Thanks for helping us test. Your next update will be a Prerelease build.'
    : status === 'error'
      ? errorMessage ?? 'Try again, or choose a channel in Settings.'
      : 'As GitHub staff, you can help test upcoming features before they ship by switching to Prerelease builds.';
  const icon = status === 'error' ? <CloseIcon size={24} /> : switched ? <CheckIcon size={24} /> : <SlidersIcon size={24} />;
  return (
    <div className="group/prerelease overflow-hidden rounded-large border-overlay border-overlay-muted transition-opacity duration-200 ease-out">
      <FeaturedBanner
        surface={switched ? 'success' : status === 'error' ? 'attention' : 'accent'}
        icon={icon}
        headline={headline}
        supportLine={
          status === 'error' ? (
            <span data-selectable="true" className="[overflow-wrap:anywhere]">
              {supportLine}
            </span>
          ) : (
            supportLine
          )
        }
        dismissLabel={switched ? 'Close' : 'Dismiss Prerelease builds suggestion'}
        dismissDisabledReason={status === 'switching' ? 'Wait for the channel switch to finish.' : undefined}
        onDismiss={switched ? onDismiss : onDismiss}
        action={
          switched ? null : (
            <div className="relative">
              <button
                type="button"
                aria-label="Channel: Stable"
                aria-expanded={channelOpen}
                onClick={() => setChannelOpen((open) => !open)}
                className="inline-flex items-center gap-1.5 rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              >
                Stable
                <ChevronDownIcon size={16} />
              </button>
              {channelOpen ? (
                <div className="absolute right-0 z-30 mt-1 w-64 rounded-medium border border-default bg-default p-1 shadow-floating-medium">
                  <div className="px-2 py-1 text-body-small text-muted">Update channel</div>
                  <button
                    type="button"
                    className="flex w-full flex-col rounded-small px-2 py-1 text-left hover:bg-control-transparent-hover"
                    onClick={() => {
                      setChannelOpen(false);
                      onOpenSettings();
                    }}
                  >
                    <span className="text-body-ui text-default">Stable</span>
                    <span className="text-body-small text-muted">Polished releases, updated less often</span>
                  </button>
                  <button
                    type="button"
                    className="flex w-full flex-col rounded-small px-2 py-1 text-left hover:bg-control-transparent-hover"
                    onClick={() => {
                      setChannelOpen(false);
                      onSwitch();
                    }}
                  >
                    <span className="text-body-ui text-default">Prerelease</span>
                    <span className="text-body-small text-muted">Newest features first, with some rough edges</span>
                  </button>
                </div>
              ) : null}
            </div>
          )
        }
      />
    </div>
  );
}

export interface HomeMcpRecommendationProps {
  appName: string;
  icon: string;
  onAdd: () => void;
  onDismiss: () => void;
}

export function HomeMcpRecommendationBanner({ appName, icon, onAdd, onDismiss }: HomeMcpRecommendationProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <FeaturedBanner
      surface="attention"
      icon={<img src={icon} alt="" className="size-7 rounded-medium" />}
      headline={`Connect to ${appName}`}
      supportLine="Search messages, manage channels, and share updates right from your chats."
      dismissLabel={`Dismiss ${appName} MCP recommendation`}
      onDismiss={onDismiss}
      action={
        <div className="relative">
          <button
            type="button"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex items-center gap-1.5 rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            Install
            <ChevronDownIcon size={16} />
          </button>
          {menuOpen ? (
            <div className="absolute right-0 z-30 mt-1 w-64 rounded-medium border border-default bg-default p-1 shadow-floating-medium">
              <button
                type="button"
                className="flex w-full flex-col rounded-small px-2 py-1 text-left hover:bg-control-transparent-hover"
                onClick={() => {
                  setMenuOpen(false);
                  onAdd();
                }}
              >
                <span className="text-body-ui text-default">Slack MCP</span>
                <span className="text-body-small text-muted">Connect Slack to your chats</span>
              </button>
              <div className="flex w-full flex-col rounded-small px-2 py-1 text-left">
                <span className="text-body-ui text-default">GitHub app for Slack</span>
                <span className="text-body-small text-muted">Connect GitHub to your Slack chats</span>
              </div>
            </div>
          ) : null}
        </div>
      }
    />
  );
}

export interface HomePromotionModel {
  id: string;
  name: string;
  discountPercent: number;
  endsAtMs?: number;
}

export interface HomePromotionBannerProps {
  promotion: HomePromotionModel;
  onSelect: () => void;
  onDismiss: () => void;
}

export function HomePromotionBanner({ promotion, onSelect, onDismiss }: HomePromotionBannerProps) {
  const rounded = Math.floor(promotion.discountPercent * 100) / 100;
  const ends = promotion.endsAtMs;
  return (
    <FeaturedBanner
      surface="accent"
      icon={<SlidersIcon size={24} />}
      headline={`${promotion.name} is ${rounded}% off`}
      supportLine={
        ends && Number.isFinite(ends) ? (
          <>
            Until <time dateTime={new Date(ends).toISOString()}>{new Date(ends).toLocaleDateString()}</time>
          </>
        ) : undefined
      }
      action={
        <button
          type="button"
          onClick={onSelect}
          className="inline-flex items-center gap-1.5 rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          Try now
        </button>
      }
      dismissLabel={`Dismiss ${promotion.name} promotion`}
      onDismiss={onDismiss}
    />
  );
}
