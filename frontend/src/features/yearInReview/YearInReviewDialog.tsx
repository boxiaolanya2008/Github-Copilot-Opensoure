import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  DIAGNOSTICS_COMMANDS,
  type YearInReviewNamedCount,
  type YearInReviewReview,
  type YearInReviewUser,
} from '@shared/domain/diagnostics';
import { wsInvoke } from '@/protocol/client';
import { ArrowLeftIcon, ArrowRightIcon, PauseIcon, PlayIcon, ReplayIcon } from '../diagnostics/icons';
import { UiButton, cx } from '../diagnostics/ui';
import {
  buildShareUrl,
  renderShareSvg,
  SHARE_AVATAR_GEOMETRY,
} from '../productUpdates/ProductUpdateSlides';
import { YearInReviewArtwork } from './YearInReviewArtwork';
import { YearInReviewSnow, usePrefersReducedMotion, yearInReviewToneColors } from './YearInReviewSnow';
import {
  cleanConversationTitle,
  formatMessageCount,
  formatModelLineup,
  formatModelName,
  formatReviewDate,
  formatReviewHour,
  formatReviewWeekday,
  formatSessionCount,
  habitDescription,
  habitHeadline,
  hasReviewActivity,
  reviewActivityStats,
  reviewStats,
  reviewSummaryAnnouncement,
  truncateShareModelName,
  type ReviewSlide,
} from './yearInReviewModel';

const AUTO_ADVANCE_MS = 7000;
const SHARE_CARD_WIDTH = 2000;
const SHARE_CARD_HEIGHT = 1125;

const SHARE_STAT_POSITIONS = [
  { x: 800, y: 120, width: 700, height: 442 },
  { x: 1500, y: 120, width: 500, height: 442 },
  { x: 800, y: 562, width: 400, height: 443 },
  { x: 1200, y: 562, width: 400, height: 443 },
] as const;

const SHARE_MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const SHARE_FONT_FAMILY = "'Mona Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

const SHARE_PALETTES = {
  dark: {
    background: '#0f1511',
    divider: '#353d37',
    foreground: '#ffffff',
    eyebrow: '#d2d9d4',
    muted: '#a4aea6',
    models: '#191f1b',
    artwork: '/assets/overview-artwork-dark-DaRwgks9.png',
  },
  light: {
    background: '#f2f5f3',
    divider: '#b6bfb8',
    foreground: '#000000',
    eyebrow: '#58635b',
    muted: '#58635b',
    models: '#e4ebe6',
    artwork: '/assets/overview-artwork-light-CUwZ5Vd9.png',
  },
} as const;

function useActiveTone(): 'light' | 'dark' {
  const readTone = (): 'light' | 'dark' => {
    if (typeof document === 'undefined') return 'light';
    const attr = document.documentElement.getAttribute('data-color-mode');
    if (attr === 'dark') return 'dark';
    if (attr === 'light') return 'light';
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  };
  const [tone, setTone] = useState<'light' | 'dark'>(readTone);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setTone(readTone());
    media.addEventListener('change', onChange);
    const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(onChange) : null;
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-color-mode'] });
    return () => {
      media.removeEventListener('change', onChange);
      observer?.disconnect();
    };
  }, []);
  return tone;
}

function ShareCard({
  year,
  sessions,
  days,
  streak,
  repositories,
  models,
  login,
  tone,
  svgRef,
}: {
  year: number;
  sessions: number;
  days: number;
  streak: number;
  repositories: number;
  models: YearInReviewNamedCount[];
  login?: string | null;
  tone: 'light' | 'dark';
  svgRef: Ref<SVGSVGElement>;
}) {
  const palette = SHARE_PALETTES[tone];
  const statColors = yearInReviewToneColors(tone);
  const stats = [
    { label: 'Sessions started', value: sessions, maxDigits: 5, fill: statColors.sessions },
    { label: 'Active days', value: days, maxDigits: 3, fill: statColors.days },
    { label: 'Longest streak', value: streak, maxDigits: 3, fill: statColors.streak },
    { label: 'Repositories', value: repositories, maxDigits: 3, fill: statColors.repositories },
  ];
  const topModels = models.slice(0, 3);
  const username = login ? `@${login}` : 'Your year';
  const initial = login?.slice(0, 1).toUpperCase() ?? 'Y';
  return (
    <svg
      ref={svgRef}
      width={SHARE_CARD_WIDTH}
      height={SHARE_CARD_HEIGHT}
      viewBox={`0 0 ${SHARE_CARD_WIDTH} ${SHARE_CARD_HEIGHT}`}
      data-testid="year-in-review-share-card"
      fontFamily={SHARE_FONT_FAMILY}
      aria-hidden="true"
    >
      <defs>
        <clipPath id="year-in-review-share-avatar">
          <circle cx={SHARE_AVATAR_GEOMETRY.cx} cy={SHARE_AVATAR_GEOMETRY.cy} r={SHARE_AVATAR_GEOMETRY.r} />
        </clipPath>
      </defs>
      <rect width={SHARE_CARD_WIDTH} height={SHARE_CARD_HEIGHT} fill={palette.background} />
      <image href={palette.artwork} x="0" y="122.5" width="797.5" height="880" />
      <rect x="1600" y="562" width="400" height="443" fill={palette.models} />
      {stats.map((stat, index) => {
        const position = SHARE_STAT_POSITIONS[index];
        const formatted = stat.value.toLocaleString();
        return (
          <g key={stat.label} fill="#000">
            <rect x={position.x} y={position.y} width={position.width} height={position.height} fill={stat.fill} />
            <text x={position.x + 40} y={position.y + 65} fontFamily={SHARE_MONO_FONT} fontSize="30" letterSpacing="1.2">
              {stat.label.toUpperCase()}
            </text>
            <text
              x={position.x + 40}
              y={position.y + position.height - 50}
              fontSize="175"
              fontWeight="600"
              {...(formatted.length > stat.maxDigits ? { textLength: position.width - 80, lengthAdjust: 'spacingAndGlyphs' } : {})}
            >
              {formatted}
            </text>
          </g>
        );
      })}
      <g fill={palette.foreground}>
        <image href="/assets/128x128-DDOG_zJ4.png" x="50" y="28" width="64" height="64" />
        <text x="135" y="73" fontSize="35" fontWeight="600">
          GitHub Copilot app
        </text>
        <g data-share-avatar="">
          <circle cx={SHARE_AVATAR_GEOMETRY.cx} cy={SHARE_AVATAR_GEOMETRY.cy} r={SHARE_AVATAR_GEOMETRY.r} fill={palette.models} />
          <text x={SHARE_AVATAR_GEOMETRY.cx} y={SHARE_AVATAR_GEOMETRY.cy + 13} fontSize="36" fontWeight="600" textAnchor="middle">
            {initial}
          </text>
        </g>
        <text x="925" y="74" fontSize="35" fontWeight="600" data-share-username="">
          {username}
        </text>
        <text x="50" y="194" fontFamily={SHARE_MONO_FONT} fontSize="30" letterSpacing="1.2" fill={palette.eyebrow}>
          {year} IN REVIEW
        </text>
        <text x="50" y="283" fontSize="70" fontWeight="500" letterSpacing="-1.4">
          You got GitHub App&apos;d
        </text>
        <text x="1640" y="627" fontFamily={SHARE_MONO_FONT} fontSize="30" letterSpacing="1.2" fill={palette.muted}>
          TOP MODELS
        </text>
        {topModels.length > 0 ? (
          topModels.map((model, index) => (
            <g key={`${model.name}-${index}`}>
              <svg x="1640" y={681 + index * 100} width="320" height="42" aria-hidden="true">
                <text x="0" y="32" fontSize="32" fontWeight="600">
                  {truncateShareModelName(model.name)}
                </text>
              </svg>
              <text x="1640" y={748 + index * 100} fontSize="30" fill={palette.muted}>
                {model.sessions.toLocaleString()}
              </text>
            </g>
          ))
        ) : (
          <text x="1640" y="935" fontSize="34" fontWeight="600">
            No saved model data
          </text>
        )}
        <text x="50" y="1080" fontSize="35" fontWeight="600">
          Try the GitHub Copilot app
        </text>
        <text x="1950" y="1080" fontFamily={SHARE_MONO_FONT} fontSize="35" textAnchor="end" fill={palette.muted}>
          gh.io/app
        </text>
      </g>
      <path
        d="M800 0V1005M0 120H2000M0 1005H2000M1500 120V562M800 562H2000M1200 562V1005M1600 562V1005"
        stroke={palette.divider}
        strokeWidth="3"
        fill="none"
      />
    </svg>
  );
}

function OverviewSlideContent({
  review,
  models,
  tone,
  shareFeedback,
}: {
  review: YearInReviewReview;
  models: YearInReviewNamedCount[];
  tone: 'light' | 'dark';
  shareFeedback: string | null;
}) {
  const stats = reviewStats(review);
  const activityStats = reviewActivityStats(review);
  const github = review.github;
  const palettes = yearInReviewToneColors(tone);
  const lists = [
    { title: 'Your model lineup', items: models, modelIcons: true },
    { title: 'Your most-used repositories', items: review.repositories, modelIcons: false },
  ].filter((list) => list.items.length > 0);
  const artwork = tone === 'dark' ? '/assets/overview-artwork-dark-DaRwgks9.png' : '/assets/overview-artwork-light-CUwZ5Vd9.png';
  return (
    <>
      <p aria-hidden="true" className="mt-3 text-body-large text-muted">
        A snapshot of your {review.year}.
      </p>
      <div className="mt-8">
        <div className="relative isolate">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              borderImage:
                'linear-gradient(var(--border-color-default) 1px, var(--background-color-default) 1px calc(100% - 1px), var(--border-color-default) calc(100% - 1px)) 0 fill / 0 / 0 100vw',
            }}
          />
          <div className="grid border-t border-l border-default @min-[680px]:grid-cols-3 @min-[1000px]:grid-cols-4">
            <div
              aria-hidden="true"
              className="relative hidden overflow-hidden border-r border-b border-default @min-[680px]:block"
              style={{ backgroundColor: tone === 'dark' ? '#0f1511' : '#f2f5f3' }}
            >
              <img src={artwork} alt="" className="absolute inset-0 size-full object-cover object-bottom" />
              <YearInReviewSnow />
              <span className="absolute top-0 left-0 p-4 @min-[680px]:p-5">
                <span className="block size-6 rounded-full bg-default/80" />
              </span>
            </div>
            <dl className="grid grid-cols-2 border-r border-b border-default text-[clamp(2.5rem,8cqi,4.5rem)] @min-[680px]:col-span-2">
              {stats.map((stat) => {
                const formatted = stat.value.toLocaleString();
                return (
                  <div
                    key={stat.label}
                    className="p-4 @min-[680px]:p-5 @container flex min-h-36 min-w-0 flex-col justify-between gap-6 text-[#000] @min-[680px]:min-h-40"
                    style={{ backgroundColor: palettes[stat.color] }}
                  >
                    <dt className="font-mono text-body-small uppercase tracking-[0.08em]">{stat.label}</dt>
                    <dd
                      className="font-[family-name:var(--font-sans-display)] leading-none font-medium tracking-[-0.02em] whitespace-nowrap tabular-nums"
                      style={{ fontSize: `min(1em, calc(100cqi / ${formatted.length * 0.8}))` }}
                    >
                      <span aria-hidden="true">{formatted}</span>
                      <span className="sr-only">{formatted}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
            {lists.length > 0 ? (
              <div
                className="grid @min-[480px]:grid-cols-2 @min-[680px]:col-span-3 @min-[1000px]:col-span-1 @min-[1000px]:grid-cols-1 @min-[1000px]:grid-rows-2"
                data-selectable="true"
              >
                {lists.map((list) => (
                  <div key={list.title} className="min-w-0 border-r border-b border-default bg-muted p-4 @min-[680px]:p-5">
                    <h3 className="font-mono text-body-small uppercase tracking-[0.08em] text-muted">{list.title}</h3>
                    <ol className="mt-3 flex flex-col gap-2.5">
                      {list.items.slice(0, 3).map((item) => (
                        <li key={item.modelId ?? item.name} className="flex items-start gap-2 text-body-small">
                          <span aria-hidden="true" className="flex h-5 w-4 shrink-0 items-center">
                            <span className="inline-flex size-4 items-center justify-center rounded-small bg-default text-caption text-muted">
                              {(list.modelIcons ? formatModelName(item.name) : item.name).slice(0, 1)}
                            </span>
                          </span>
                          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                            <span className="min-w-0 font-semibold wrap-anywhere text-default">{item.name}</span>
                            <span className="shrink-0 text-muted tabular-nums">{formatSessionCount(item.sessions)}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="mt-4 rounded-medium border border-default p-4">
          <h3 className="font-mono text-body-small uppercase tracking-[0.08em] text-muted">Local and GitHub activity in {review.year}</h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-body-small @min-[680px]:grid-cols-3">
            {activityStats.map((stat) => (
              <div key={stat.label} className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">{stat.label}</dt>
                <dd className="font-semibold tabular-nums text-default">{stat.value.toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          {github?.status === 'signed_out' ? (
            <p className="mt-3 text-body-small text-muted">{github.message ?? 'Sign in to GitHub to include pull request, issue, and commit counts.'}</p>
          ) : null}
          {github?.status === 'error' ? (
            <p className="mt-3 text-body-small text-muted">GitHub activity could not be loaded: {github.message ?? 'Unknown error'}</p>
          ) : null}
        </div>
        {shareFeedback && !shareFeedback.startsWith('Copied to clipboard') && shareFeedback !== 'Preparing your share image...' ? (
          <p className="mt-3 text-body-small text-default">{shareFeedback}</p>
        ) : null}
      </div>
    </>
  );
}

async function svgDataUrlToPngBlob(dataUrl: string): Promise<Blob> {
  const image = new Image();
  image.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Share image could not be rendered.'));
  });
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Clipboard image write failed');
  context.drawImage(image, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Clipboard image write failed');
  return blob;
}

export interface YearInReviewDialogProps {
  review?: YearInReviewReview | null;
  error?: boolean;
  onRetry?: () => void;
  onClose: () => void;
  finalFocus?: HTMLElement | null;
  user?: YearInReviewUser | null;
  canShare?: boolean;
}

export function YearInReviewDialog({
  review: reviewProp,
  error: errorProp,
  onRetry,
  onClose,
  user,
  canShare = true,
}: YearInReviewDialogProps) {
  const [fetchedReview, setFetchedReview] = useState<YearInReviewReview | null>(null);
  const [fetchError, setFetchError] = useState(false);
  const [loadingFetch, setLoadingFetch] = useState(reviewProp === undefined);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const cardRef = useRef<SVGSVGElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const tone = useActiveTone();
  const titleId = useRef(`year-in-review-title-${Math.random().toString(36).slice(2, 9)}`).current;

  const loadReview = useCallback(() => {
    setLoadingFetch(true);
    setFetchError(false);
    wsInvoke<YearInReviewReview>(DIAGNOSTICS_COMMANDS.getYearInReview).then(
      (result) => {
        setFetchedReview(result);
        setLoadingFetch(false);
      },
      () => {
        setFetchError(true);
        setLoadingFetch(false);
      },
    );
  }, []);

  useEffect(() => {
    if (reviewProp !== undefined) return;
    loadReview();
  }, [reviewProp, loadReview]);

  const review = reviewProp !== undefined ? reviewProp : fetchedReview;
  const failed = errorProp ?? fetchError;
  const loading = reviewProp === undefined && loadingFetch && !review;

  const models = useMemo<YearInReviewNamedCount[]>(
    () =>
      (review?.models ?? []).map((model) => ({
        ...model,
        modelId: model.modelId ?? model.name,
        name: formatModelName(model.modelId ?? model.name),
      })),
    [review],
  );

  const retry = onRetry ?? (reviewProp === undefined ? loadReview : undefined);

  const getShareImage = useCallback(async () => {
    if (!review || !cardRef.current) throw new Error("The share image isn't ready. Try again.");
    return renderShareSvg(cardRef.current, user?.avatarUrl || undefined);
  }, [review, user?.avatarUrl]);

  const handleCopyImage = useCallback(async () => {
    if (!review || copying) return;
    setCopying(true);
    setCopied(false);
    setShareFeedback('Preparing your share image...');
    try {
      const dataUrl = await getShareImage();
      const blob = await svgDataUrlToPngBlob(dataUrl);
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('Clipboard image write failed');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setShareFeedback('Copied to clipboard. Paste it into your post.');
      window.setTimeout(() => setCopied(false), 1000);
    } catch {
      setShareFeedback("Couldn't copy your share image. Try again.");
    } finally {
      setCopying(false);
    }
  }, [review, copying, getShareImage]);

  const handleShare = useCallback(
    async (target: 'x' | 'linkedin') => {
      if (!review) return;
      try {
        if (!copied) {
          await handleCopyImage();
        }
        const url = buildShareUrl(target, review.sessions, review.days_with_sessions);
        window.open(url, '_blank', 'noopener,noreferrer');
      } catch {
        setShareFeedback(`Couldn't open ${target === 'x' ? 'X' : 'LinkedIn'}. Try again.`);
      }
    },
    [review, copied, handleCopyImage],
  );

  const slides = useMemo<ReviewSlide[]>(() => {
    if (!review || !hasReviewActivity(review)) {
      const isError = Boolean(failed) || (!review && !loading);
      const isWide = !isError;
      const keptConversation = Boolean(review) && review?.deepest_conversation.status === 'available';
      const title = isError
        ? "Your recap couldn't load"
        : review
          ? keptConversation
            ? 'Your conversations kept the story going'
            : 'Your next idea starts the story'
          : 'Cooking up your recap…';
      const description = isError
        ? "We couldn't read your activity right now. Try again, or start a new session and come back later."
        : review
          ? keptConversation
            ? 'You kept exploring in an existing conversation.'
            : `No saved activity to recap for ${review.year} yet. Start a session or create a project, and keep building toward next year's recap.`
          : '';
      return [
        {
          id: 'intro',
          name: 'Your story',
          layout: isWide ? 'wide' : undefined,
          title,
          description,
          artwork: <YearInReviewArtwork kind={loading ? 'loading' : 'default'} />,
          ...(isError
            ? {
                action: { label: 'Try again', onClick: () => retry?.() },
                secondaryAction: { label: 'New session', onClick: () => window.location.assign('/new') },
              }
            : review
              ? {
                  action: { label: 'New session', onClick: () => window.location.assign('/new') },
                  secondaryAction: { label: 'New project', onClick: () => window.location.assign('/cloud-projects') },
                }
              : {}),
        },
      ];
    }

    const firstRepo = review.repositories[0];
    const firstModel = models[0];
    const lineupText = formatModelLineup(review.repositories);
    const habitText = habitDescription(review);
    const repoDescription = firstRepo
      ? `${habitText} ${review.repository_count.toLocaleString()} repositories. ${lineupText}.`
      : `${habitText} This recap includes chats and folders, too.`;
    const repoHomeBase = firstRepo
      ? `${firstRepo.name} was home base, with ${formatSessionCount(firstRepo.sessions)}.`
      : 'This recap includes chats and folders, too.';
    const sessionsSlide: ReviewSlide = {
      id: 'sessions',
      name: 'Big ideas',
      title: 'You made space for ideas',
      description: `You started ${formatSessionCount(review.sessions)}.`,
      descriptionHidden: true,
      artwork: <YearInReviewArtwork kind="sessions" value={review.sessions} label="Sessions started" />,
      details: (
        <p aria-hidden="true" className="mt-3 text-body-large text-muted">
          Across {review.days_with_sessions.toLocaleString()} days, you started {formatSessionCount(review.sessions)}.
        </p>
      ),
    };
    const repositoriesSlide: ReviewSlide = {
      id: 'repositories',
      name: 'Your habits',
      title: habitHeadline(review),
      description: repoDescription,
      descriptionHidden: true,
      artwork: <YearInReviewArtwork kind="repositories" ranking={review.repositories} label="Most-used repositories" />,
      details: (
        <p aria-hidden="true" className="mt-3 text-body-large text-muted">
          {habitText} {repoHomeBase}
        </p>
      ),
    };
    const modelsSlide: ReviewSlide = {
      id: 'models',
      name: 'Your lineup',
      title: firstModel ? 'Your tools of choice' : "You're still finding your favorites",
      description: firstModel ? `Models you picked most: ${formatModelLineup(models)}.` : 'No saved models to rank this year.',
      descriptionHidden: Boolean(firstModel),
      artwork: <YearInReviewArtwork kind="models" ranking={models} />,
      ...(firstModel
        ? {
            details: (
              <p aria-hidden="true" className="mt-3 text-body-large text-muted">
                Your most-saved model was {firstModel.name}, {formatSessionCount(firstModel.sessions)}.
              </p>
            ),
          }
        : {}),
    };
    const result: ReviewSlide[] = [];
    if (review.sessions > 0) {
      result.push(sessionsSlide, repositoriesSlide, modelsSlide);
    } else {
      const messageCount = review.message_count ?? 0;
      const workspaceCount = review.workspace_count ?? 0;
      result.push({
        id: 'local-activity',
        name: 'Activity',
        title: 'Your work in motion',
        description: `You recorded ${formatMessageCount(messageCount)} across ${workspaceCount} workspace${workspaceCount === 1 ? '' : 's'} this year.`,
        artwork: <YearInReviewArtwork kind="sessions" value={messageCount} label="Messages" />,
        details: (
          <p aria-hidden="true" className="mt-3 text-body-large text-muted">
            {review.year}: {formatMessageCount(messageCount)}, {workspaceCount} workspace{workspaceCount === 1 ? '' : 's'}
            {review.github.status === 'ok'
              ? `, ${review.github.pull_requests} pull requests, ${review.github.issues} issues, ${review.github.commits} commits on GitHub.`
              : '.'}
          </p>
        ),
      });
    }

    if (review.busiest_day) {
      const day = review.busiest_day;
      const dayLabel = formatReviewDate(day.name);
      const dayCount = formatSessionCount(day.sessions);
      result.push({
        id: 'busiest-day',
        name: 'Big day energy',
        title: 'You were on a roll',
        skipArtworkTransition: true,
        description: `On ${dayLabel}, you started ${dayCount}, more than any other day this year.`,
        artwork: <YearInReviewArtwork kind="busiest-day" value={day.name} label={`${dayCount} in one day`} />,
      });
    }

    const deepest = review.deepest_conversation;
    const hasStory = review.sessions > 0 || deepest.status === 'available';
    if (hasStory) {
      const conversationTitle = deepest.status === 'available' ? cleanConversationTitle(deepest.title) : null;
      let identity:
        | { title: string; description: string; artwork: ReactNode }
        | undefined;
      if (review.sessions === 0 && deepest.status === 'available') {
        identity = {
          title: 'You kept the conversation going',
          description: `You sent ${formatMessageCount(deepest.turns)} in an ongoing conversation this year.`,
          artwork: <YearInReviewArtwork kind="conversation" value={deepest.turns} />,
        };
      } else if (deepest.status === 'available' && deepest.turns >= 10) {
        identity = {
          title: 'The deep diver',
          description: `You sent ${formatMessageCount(deepest.turns)} in a single conversation.`,
          artwork: <YearInReviewArtwork kind="conversation" value={deepest.turns} />,
        };
      } else if (review.repository_count >= 3) {
        identity = {
          title: 'The repo explorer',
          description: `You worked across ${review.repository_count.toLocaleString()} repositories.`,
          artwork: <YearInReviewArtwork kind="repository-profile" value={review.repository_count} />,
        };
      } else {
        identity = {
          title: 'The idea collector',
          description: `Your year included ${formatSessionCount(review.sessions)} across ${review.days_with_sessions.toLocaleString()} days.`,
          artwork: <YearInReviewArtwork kind="sessions" value={review.sessions} />,
        };
      }
      const identitySlide: ReviewSlide = {
        id: 'identity',
        name: 'A little about you',
        ...identity,
        ...(deepest.status === 'available' && conversationTitle
          ? {
              description: `${identity.description} It was about "${conversationTitle}".`,
              descriptionHidden: true,
              details: (
                <p aria-hidden="true" className="mt-3 text-body-large text-muted">
                  {identity.description} It was about “{conversationTitle}”.
                </p>
              ),
            }
          : {}),
        ...(deepest.status === 'unavailable'
          ? {
              details: (
                <p className="mt-3 text-body-small text-muted">
                  Your conversation history couldn&apos;t load. You can still explore your session highlights, or try again.
                </p>
              ),
              action: { label: 'Try again', onClick: () => retry?.() },
            }
          : {}),
      };
      result.push(identitySlide);
    }

    const canShareNow = canShare && review.sessions > 0;
    const overviewSlide: ReviewSlide = {
      id: 'overview',
      name: 'Your year',
      title: "You've been GitHub App'd",
      description: reviewSummaryAnnouncement(review),
      descriptionHidden: true,
      layout: 'wide',
      artwork: <YearInReviewArtwork />,
      details: <OverviewSlideContent review={review} models={models} tone={tone} shareFeedback={shareFeedback} />,
      ...(canShareNow
        ? {
            additionalActions: (
              <ShareMenu
                open={shareMenuOpen}
                onOpenChange={setShareMenuOpen}
                copying={copying}
                copied={copied}
                onCopyImage={() => void handleCopyImage()}
                onShareX={() => void handleShare('x')}
                onShareLinkedin={() => void handleShare('linkedin')}
              />
            ),
          }
        : {}),
    };
    result.push(overviewSlide);
    return result;
  }, [
    review,
    models,
    failed,
    loading,
    retry,
    tone,
    shareFeedback,
    canShare,
    copying,
    copied,
    shareMenuOpen,
    handleCopyImage,
    handleShare,
  ]);

  useEffect(() => {
    if (selectedIndex > slides.length - 1) setSelectedIndex(Math.max(0, slides.length - 1));
  }, [slides.length, selectedIndex]);

  const activeIndex = Math.min(selectedIndex, Math.max(slides.length - 1, 0));
  const currentSlide = slides[activeIndex];
  const isLast = activeIndex === slides.length - 1;
  const autoAdvance = !reducedMotion && playing && !loading && !isLast;

  useEffect(() => {
    if (!autoAdvance) return;
    const timer = window.setTimeout(() => setSelectedIndex((index) => Math.min(index + 1, slides.length - 1)), AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [autoAdvance, activeIndex, slides.length]);

  const selectSlide = useCallback(
    (index: number, animated: boolean, announce: boolean) => {
      const nextIndex = Math.max(0, Math.min(index, slides.length - 1));
      if (nextIndex === activeIndex) return;
      setPlaying(false);
      setSelectedIndex(nextIndex);
      if (announce) {
        const slide = slides[nextIndex];
        if (slide) {
          const text = `${nextIndex + 1} of ${slides.length}. ${slide.title}. ${slide.description}`;
          const region = document.getElementById('screen-reader-notice-polite');
          if (region) region.textContent = text;
        }
      }
    },
    [activeIndex, slides],
  );

  const handleTogglePlayback = () => {
    if (isLast) {
      setSelectedIndex(0);
      setPlaying(!reducedMotion);
      return;
    }
    setPlaying((value) => !value);
  };

  const fullTitle = currentSlide?.title ?? '';
  const titleText = user?.login ? `@${user.login}'s GitHub App'd` : "Your GitHub App'd";

  return (
    <div className="fixed inset-0 z-50 flex bg-default text-default" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="@container flex min-h-0 w-screen flex-1 flex-col bg-default text-default">
        <YearInReviewSnow />
        <div data-testid="year-in-review-close" className="absolute top-3 right-3 z-10 rounded-medium">
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="inline-flex size-8 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default"
          >
            ×
          </button>
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="mx-auto w-full max-w-[1120px] px-5 pt-12 @min-[760px]:px-10">
            <div className="flex items-center gap-3">
              {user?.login ? (
                user.avatarUrl ? (
                  <img src={user.avatarUrl} alt="" aria-hidden="true" className="size-5 rounded-full object-cover" />
                ) : (
                  <span className="flex size-5 items-center justify-center rounded-full bg-muted text-caption text-default" aria-hidden="true">
                    {user.login.slice(0, 1).toUpperCase()}
                  </span>
                )
              ) : null}
              <div className="min-w-0 flex-1">
                <h1 id={titleId} className="text-body-medium font-medium">
                  <span className="sr-only">{fullTitle}</span>
                  <span aria-hidden="true">{titleText}</span>
                </h1>
              </div>
              <button
                type="button"
                aria-label={isLast ? 'Replay recap' : 'Toggle recap playback'}
                aria-pressed={!isLast ? playing : undefined}
                onClick={handleTogglePlayback}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default"
              >
                {isLast ? <ReplayIcon size={16} /> : playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
              </button>
            </div>
            <div
              role="tablist"
              aria-label="Your year chapters"
              aria-orientation="horizontal"
              className="mt-3 flex w-full items-center gap-1"
            >
              {slides.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={index === activeIndex}
                  tabIndex={index === activeIndex ? 0 : -1}
                  onClick={() => selectSlide(index, true, true)}
                  className="flex-1 rounded-small p-0"
                >
                  <span className="sr-only">{slide.name}</span>
                  <span
                    aria-hidden="true"
                    className={`relative block h-1 w-full overflow-hidden rounded-full ${
                      index < activeIndex ? 'bg-success-emphasis' : 'bg-neutral-muted'
                    }`}
                  >
                    {index === activeIndex ? <span className="absolute inset-0 rounded-full bg-success-emphasis" /> : null}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
            {currentSlide ? (
              <div
                key={currentSlide.id}
                className={
                  currentSlide.layout === 'wide'
                    ? 'mx-auto flex min-h-full w-full max-w-[1120px] flex-col px-5 pt-[clamp(2rem,10vh,6rem)] pb-8 @min-[760px]:px-10'
                    : 'mx-auto grid min-h-full w-full max-w-[1120px] content-start gap-8 px-5 pt-[clamp(2rem,10vh,6rem)] pb-8 @min-[680px]:grid-cols-2 @min-[680px]:items-start @min-[680px]:gap-6 @min-[760px]:gap-12 @min-[760px]:px-10'
                }
              >
                <div
                  className={
                    currentSlide.layout === 'wide'
                      ? 'min-w-0'
                      : `min-w-0 @min-[680px]:col-start-1 @min-[680px]:row-start-1 ${loading ? 'hidden' : ''}`
                  }
                >
                  <div className="relative">
                    <div className="wrap-anywhere" data-selectable="true">
                      <h2 className="font-[family-name:var(--font-sans-display)] text-title-large leading-[1.15] font-medium tracking-tight @min-[760px]:text-display">
                        {currentSlide.title}
                      </h2>
                      {currentSlide.description ? (
                        <p className={currentSlide.descriptionHidden ? 'sr-only' : 'mt-3 text-body-large text-muted'}>
                          {currentSlide.description}
                        </p>
                      ) : null}
                    </div>
                    {currentSlide.details}
                  </div>
                  <div className="mt-8 flex min-h-8 flex-wrap items-center gap-x-2 gap-y-3">
                    {currentSlide.additionalActions}
                    {currentSlide.action ? (
                      <UiButton
                        data-overview-primary=""
                        variant={!isLast ? 'default' : 'primary'}
                        onClick={currentSlide.action.onClick}
                      >
                        {currentSlide.action.label}
                      </UiButton>
                    ) : null}
                    {currentSlide.secondaryAction ? (
                      <UiButton variant="default" onClick={currentSlide.secondaryAction.onClick}>
                        {currentSlide.secondaryAction.label}
                      </UiButton>
                    ) : null}
                    <NavigationFullscreen
                      selectedIndex={activeIndex}
                      featureCount={slides.length}
                      onSelect={(index) => selectSlide(index, true, true)}
                      onComplete={onClose}
                      primary={!currentSlide.action}
                      hasFinalAction={Boolean(
                        currentSlide.action || currentSlide.secondaryAction || currentSlide.additionalActions,
                      )}
                      persistent
                    />
                  </div>
                </div>
                {currentSlide.layout !== 'wide' ? (
                  <div className="relative min-w-0 @min-[680px]:col-start-2 @min-[680px]:row-start-1">
                    <div
                      className="relative aspect-[4/3] min-h-48 w-full overflow-hidden rounded-large bg-muted"
                      aria-hidden="true"
                      key={currentSlide.id}
                    >
                      {currentSlide.artwork}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {review && canShare && review.sessions > 0 ? (
        <div
          className="sr-only"
          aria-hidden="true"
          data-theme-source="github"
          data-theme-tone={tone}
          data-color-mode={tone}
          data-light-theme="light"
          data-dark-theme="dark"
        >
          <ShareCard
            tone={tone}
            year={review.year}
            sessions={review.sessions}
            days={review.days_with_sessions}
            streak={review.longest_streak}
            repositories={review.repository_count}
            models={models.slice(0, 3)}
            login={user?.login}
            svgRef={cardRef}
          />
        </div>
      ) : null}
    </div>
  );
}

function NavigationFullscreen({
  selectedIndex,
  featureCount,
  onSelect,
  onComplete,
  primary,
  hasFinalAction,
  persistent,
}: {
  selectedIndex: number;
  featureCount: number;
  onSelect: (index: number) => void;
  onComplete: () => void;
  primary: boolean;
  hasFinalAction: boolean;
  persistent?: boolean;
}) {
  const isLast = selectedIndex === featureCount - 1;
  return (
    <div className="ml-auto flex items-center gap-2">
      {(persistent || selectedIndex > 0) && (
        <UiButton
          size="small"
          variant="default"
          data-overview-back=""
          aria-disabled={persistent && selectedIndex === 0 ? true : undefined}
          className={persistent && selectedIndex === 0 ? 'opacity-60' : undefined}
          onClick={() => selectedIndex > 0 && onSelect(selectedIndex - 1)}
          leadingVisual={persistent ? <ArrowLeftIcon size={16} /> : undefined}
        >
          Back
        </UiButton>
      )}
      {(persistent || !isLast) && (
        <UiButton
          size="small"
          data-overview-next=""
          variant={isLast ? 'default' : 'primary'}
          aria-disabled={isLast && !hasFinalAction ? true : undefined}
          className={isLast && !hasFinalAction ? 'opacity-60' : undefined}
          trailingVisual={persistent && !primary ? <ArrowRightIcon size={16} /> : undefined}
          onClick={() => (isLast ? onComplete() : onSelect(selectedIndex + 1))}
        >
          {primary ? 'Close' : 'Next'}
        </UiButton>
      )}
    </div>
  );
}

function ShareMenu({
  open,
  onOpenChange,
  copying,
  copied,
  onCopyImage,
  onShareX,
  onShareLinkedin,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  copying: boolean;
  copied: boolean;
  onCopyImage: () => void;
  onShareX: () => void;
  onShareLinkedin: () => void;
}) {
  return (
    <div className="relative inline-flex">
      <UiButton
        variant="primary"
        data-overview-primary=""
        aria-label="Share"
        onClick={() => onOpenChange(!open)}
      >
        {copying ? 'Copying…' : copied ? 'Copied!' : 'Share'}
      </UiButton>
      {open ? (
        <div
          role="menu"
          className="absolute top-full left-0 z-20 mt-1 min-w-44 rounded-medium border border-default bg-default py-1 shadow-lg"
        >
          <span className="sr-only">Preparing your share image.</span>
          <button
            type="button"
            role="menuitem"
            aria-disabled={copying || undefined}
            className={cx('block w-full px-3 py-1.5 text-left text-body-ui hover:bg-button-invisible-hover', copying ? 'text-muted' : 'text-default')}
            onClick={() => {
              if (!copying) onCopyImage();
            }}
          >
            Copy image
          </button>
          <button
            type="button"
            role="menuitem"
            aria-disabled={copying || undefined}
            className={cx('block w-full px-3 py-1.5 text-left text-body-ui hover:bg-button-invisible-hover', copying ? 'text-muted' : 'text-default')}
            onClick={() => {
              if (!copying) onShareX();
            }}
          >
            Share on X
          </button>
          <button
            type="button"
            role="menuitem"
            aria-disabled={copying || undefined}
            className={cx('block w-full px-3 py-1.5 text-left text-body-ui hover:bg-button-invisible-hover', copying ? 'text-muted' : 'text-default')}
            onClick={() => {
              if (!copying) onShareLinkedin();
            }}
          >
            Share on LinkedIn
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default YearInReviewDialog;
