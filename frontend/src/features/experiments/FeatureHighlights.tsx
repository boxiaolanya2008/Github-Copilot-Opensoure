import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useIsFeatureEnabled } from '@/stores/featureFlagStore';
import { track } from '@/lib/telemetry';
import { CloseIcon } from './icons';
import { Button, Label, cx } from './primitives';

export const FEATURE_HIGHLIGHTS_KEY = 'feature-highlights';
export const FEATURE_HIGHLIGHT_SHOWN_TODAY_KEY = 'feature-highlight-shown-today';

export const FEATURE_HIGHLIGHT_CAMPAIGN_IDS = {
  customizeLaunch: 'customize-launch-v1',
  yearInReview: 'year-in-review-2026-v1',
  autoTiersLaunch: 'auto-tiers-launch-v1',
  voiceControlIntro: 'voice-control-intro-v1',
} as const;

interface FeatureHighlightRecord {
  completed: string[];
}

interface ShownTodayRecord {
  campaignId: string;
  campaignIds?: string[];
  shownAt: number;
}

function readLocal<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

export function readCompletedHighlights(): Set<string> {
  const record = readLocal<unknown>(FEATURE_HIGHLIGHTS_KEY, { completed: [] });
  if (typeof record !== 'object' || record === null || !('completed' in record)) return new Set();
  const completed = (record as FeatureHighlightRecord).completed;
  return new Set(Array.isArray(completed) ? completed.filter((item): item is string => typeof item === 'string') : []);
}

export function isHighlightCompleted(campaignId: string): boolean {
  return readCompletedHighlights().has(campaignId);
}

export function markHighlightCompleted(campaignId: string): boolean {
  const completed = readCompletedHighlights();
  if (completed.has(campaignId)) return false;
  writeLocal(FEATURE_HIGHLIGHTS_KEY, { completed: [...completed, campaignId] });
  return true;
}

export function resetCompletedHighlights(): void {
  writeLocal(FEATURE_HIGHLIGHTS_KEY, { completed: [] });
  writeLocal(FEATURE_HIGHLIGHT_SHOWN_TODAY_KEY, null);
}

export function isSameLocalDay(a: number, b: number): boolean {
  const left = new Date(a);
  const right = new Date(b);
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

export function getShownHighlightsToday(now = Date.now()): string[] {
  const record = readLocal<unknown>(FEATURE_HIGHLIGHT_SHOWN_TODAY_KEY, null);
  if (typeof record !== 'object' || record === null) return [];
  if (!('campaignId' in record) || !('shownAt' in record)) return [];
  const shown = record as ShownTodayRecord;
  if (typeof shown.campaignId !== 'string' || typeof shown.shownAt !== 'number') return [];
  if (!isSameLocalDay(shown.shownAt, now)) return [];
  if ('campaignIds' in shown && Array.isArray(shown.campaignIds)) {
    return [...new Set(shown.campaignIds.filter((item): item is string => typeof item === 'string'))];
  }
  return [shown.campaignId];
}

export function recordHighlightsShownToday(campaignIds: string[]): void {
  if (campaignIds.length === 0 || getShownHighlightsToday().length > 0) return;
  writeLocal(FEATURE_HIGHLIGHT_SHOWN_TODAY_KEY, {
    campaignId: campaignIds[0],
    campaignIds: [...new Set(campaignIds)],
    shownAt: Date.now(),
  });
}

export function markHighlightShownToday(campaignId: string): void {
  if (getShownHighlightsToday().includes(campaignId)) return;
  writeLocal(FEATURE_HIGHLIGHT_SHOWN_TODAY_KEY, { campaignId, shownAt: Date.now() });
}

export function isHighlightShownToday(campaignId: string): boolean {
  return getShownHighlightsToday().includes(campaignId);
}

export function dismissHighlightForToday(campaignId: string): void {
  const completed = readCompletedHighlights();
  if (completed.has(campaignId)) {
    writeLocal(FEATURE_HIGHLIGHTS_KEY, { completed: [...completed].filter((item) => item !== campaignId) });
  }
  writeLocal(FEATURE_HIGHLIGHT_SHOWN_TODAY_KEY, { campaignId, shownAt: Date.now() });
}

export interface FeatureHighlightContent {
  name: string;
  title: string;
  titleLabel?: ReactNode;
  description: ReactNode;
  actionLabel: string;
  visual?: ReactNode;
  visualPlacement?: 'left' | 'top' | 'top-right';
  visualEdgeShadow?: boolean;
}

export interface FeatureHighlightCampaign {
  id: string;
  isEligible: boolean;
  displayOnRoute?: string[];
  content: FeatureHighlightContent;
  onPrimaryAction: () => void;
}

function routeMatches(pathname: string, route: string): boolean {
  if (route === 'home') return pathname === '/';
  if (route === 'extensions') return pathname === '/extensions' || pathname.startsWith('/extensions/');
  return false;
}

const CUSTOMIZE_CONTENT: FeatureHighlightContent = {
  name: 'Customize',
  title: 'Make Copilot yours',
  description: 'Add MCP servers, skills, plugins, and canvases for the way you work.',
  actionLabel: 'Customize',
};

const YEAR_IN_REVIEW_CONTENT: FeatureHighlightContent = {
  name: "GitHub App'd",
  title: 'Your 2026 had range',
  description: 'Look back on your year, revisit your favorite models, and share your results.',
  actionLabel: "Get GitHub App'd",
};

const VOICE_CONTROL_CONTENT: FeatureHighlightContent = {
  name: 'Voice control',
  title: 'Control the app by voice',
  titleLabel: <Label variant="accent">Dev</Label>,
  description: 'Hold the shortcut and say a button\'s name or a command.',
  actionLabel: 'Try it',
};

function autoTiersContent(isUsingAuto: boolean): FeatureHighlightContent {
  return {
    name: 'Auto tiers',
    title: 'New Auto tiers',
    description: 'Steer how Auto balances cost and quality for your task, without switching models manually.',
    actionLabel: isUsingAuto ? 'Choose a tier' : 'Switch to Auto',
  };
}

export interface FeatureHighlightCampaignState extends FeatureHighlightCampaign {
  onDismiss: () => void;
}

export function useFeatureHighlightCampaigns(options: { isUsingAuto?: boolean; voiceSupported?: boolean } = {}): FeatureHighlightCampaignState[] {
  const navigate = useNavigate();
  const location = useLocation();
  const yearInReviewEnabled = useIsFeatureEnabled('year_in_review');
  const voiceControlEnabled = useIsFeatureEnabled('voice_control');
  const [shownToday, setShownToday] = useState<string[]>(() => getShownHighlightsToday());

  useEffect(() => {
    setShownToday(getShownHighlightsToday());
  }, [location.pathname]);

  const isUsingAuto = options.isUsingAuto ?? false;
  const voiceEligible = voiceControlEnabled && options.voiceSupported !== false;
  const campaigns: FeatureHighlightCampaign[] = [
    {
      id: FEATURE_HIGHLIGHT_CAMPAIGN_IDS.yearInReview,
      isEligible: yearInReviewEnabled,
      content: YEAR_IN_REVIEW_CONTENT,
      onPrimaryAction: () => {
        track({
          name: 'app.year-in-review.open',
          properties: { source: 'pointer', telemetrySurface: 'home_feature_highlight' },
        });
      },
    },
    {
      id: FEATURE_HIGHLIGHT_CAMPAIGN_IDS.customizeLaunch,
      isEligible: true,
      displayOnRoute: ['home'],
      content: CUSTOMIZE_CONTENT,
      onPrimaryAction: () => navigate('/extensions'),
    },
    {
      id: FEATURE_HIGHLIGHT_CAMPAIGN_IDS.autoTiersLaunch,
      isEligible: false,
      content: autoTiersContent(isUsingAuto),
      onPrimaryAction: () => {},
    },
    {
      id: FEATURE_HIGHLIGHT_CAMPAIGN_IDS.voiceControlIntro,
      isEligible: voiceEligible,
      content: VOICE_CONTROL_CONTENT,
      onPrimaryAction: () => {
        track({ name: 'voice.control.intro', properties: { from: 'highlight' } });
      },
    },
  ];

  return campaigns
    .map((campaign) => ({
      ...campaign,
      isEligible:
        campaign.isEligible &&
        (!campaign.displayOnRoute || campaign.displayOnRoute.some((route) => routeMatches(location.pathname, route))) &&
        (shownToday.length === 0 || shownToday.includes(campaign.id)),
      onDismiss: () => {
        dismissHighlightForToday(campaign.id);
        setShownToday(getShownHighlightsToday());
      },
    }))
    .filter((campaign) => campaign.isEligible);
}

export interface FeatureHighlightBannerProps {
  title: string;
  titleLabel?: ReactNode;
  description: ReactNode;
  visual?: ReactNode;
  visualPlacement?: 'left' | 'top' | 'top-right';
  visualSize?: 'default' | 'compact' | 'tall';
  visualEdgeShadow?: boolean;
  primaryAction?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  onDismiss?: () => void;
  dismissLabel?: string;
}

export function FeatureHighlightBanner({
  title,
  titleLabel,
  description,
  visual,
  visualPlacement = 'left',
  visualSize = 'default',
  visualEdgeShadow = false,
  primaryAction,
  secondaryAction,
  onDismiss,
  dismissLabel = 'Close banner',
}: FeatureHighlightBannerProps) {
  const headingId = useId();
  const placement = visualPlacement;
  const visualSizeClass =
    visualSize === 'compact'
      ? 'h-32'
      : visualSize === 'tall'
        ? 'aspect-[55/32] max-h-[min(16rem,40vh)]'
        : 'h-48';
  const layoutClass = placement === 'top' ? 'grid' : 'grid min-h-32 grid-cols-[128px_minmax(0,1fr)]';
  const visualClass = cx('relative overflow-hidden bg-neutral-muted', placement === 'top' ? visualSizeClass : 'min-h-32');
  return (
    <aside aria-labelledby={headingId} className="relative w-[440px] max-w-full overflow-hidden rounded-large surface-floating">
      <div className={layoutClass}>
        <div aria-hidden="true" className={visualClass}>
          {visual}
          {visualEdgeShadow && placement === 'left' ? (
            <div className="pointer-events-none absolute inset-y-0 right-0 w-4 bg-linear-to-l from-neutral-emphasis/10 to-transparent" />
          ) : null}
        </div>
        <div className="relative flex min-w-0 flex-col justify-center">
          <div className={cx('flex flex-wrap items-center gap-x-2 gap-y-1', onDismiss && placement === 'left' && 'pr-6')}>
            <h2 id={headingId} className="text-body-ui font-medium text-default">
              {title}
            </h2>
            {titleLabel}
          </div>
          <div className="mt-1 text-body-small text-muted">{description}</div>
          {primaryAction || secondaryAction ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {primaryAction ? (
                <Button size="small" variant="primary" onClick={primaryAction.onClick}>
                  {primaryAction.label}
                </Button>
              ) : null}
              {secondaryAction ? (
                <Button size="small" variant="invisible" onClick={secondaryAction.onClick}>
                  {secondaryAction.label}
                </Button>
              ) : null}
            </div>
          ) : null}
          {onDismiss && placement !== 'left' ? (
            <Button size="small" variant="invisible" className="mt-2 self-start" onClick={onDismiss}>
              Not now
            </Button>
          ) : null}
        </div>
      </div>
      {onDismiss && placement === 'left' ? (
        <button
          type="button"
          aria-label={dismissLabel}
          title={dismissLabel}
          className="absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-medium text-muted hover:text-default hover:bg-control-transparent-hover"
          onClick={onDismiss}
        >
          <CloseIcon size={12} />
        </button>
      ) : null}
    </aside>
  );
}

export function HomeFeatureHighlight({ isUsingAuto, voiceSupported }: { isUsingAuto?: boolean; voiceSupported?: boolean }) {
  const campaigns = useFeatureHighlightCampaigns({ isUsingAuto, voiceSupported });
  const campaign = campaigns[0];
  const primaryClick = useCallback(() => {
    campaign?.onPrimaryAction();
  }, [campaign]);
  if (!campaign) return null;
  return (
    <FeatureHighlightBanner
      title={campaign.content.title}
      titleLabel={campaign.content.titleLabel}
      description={campaign.content.description}
      visual={campaign.content.visual}
      visualPlacement={campaign.content.visualPlacement}
      visualEdgeShadow={campaign.content.visualEdgeShadow}
      primaryAction={{ label: campaign.content.actionLabel, onClick: primaryClick }}
      secondaryAction={{ label: 'Not now', onClick: campaign.onDismiss }}
    />
  );
}
