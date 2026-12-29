import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { YearInReviewNamedCount } from '@shared/domain/diagnostics';
import { yearInReviewToneColors } from './YearInReviewSnow';
import { formatModelName, formatReviewDate } from './yearInReviewModel';

function useCountUp(target: number, still: boolean, delay = 0): number {
  const [value, setValue] = useState(still ? target : 0);
  useEffect(() => {
    if (still) {
      setValue(target);
      return;
    }
    let frame = 0;
    let timer = 0;
    let cancelled = false;
    const start = () => {
      const startedAt = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(1, (now - startedAt) / 700);
        const eased = 1 - Math.pow(1 - progress, 3);
        setValue(Math.round(target * eased));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    timer = window.setTimeout(start, delay * 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [target, still, delay]);
  return value;
}

function CountingNumber({ value, still, delay = 0 }: { value: number; still: boolean; delay?: number }) {
  const current = useCountUp(value, still, delay);
  return <span>{Math.round(current).toLocaleString()}</span>;
}

function SunIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="16" cy="16" r="6" />
      <path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M25.2 6.8l-2.8 2.8M9.6 22.4l-2.8 2.8" />
    </svg>
  );
}

function MoonIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M25 19.5A10.5 10.5 0 1 1 12.5 7a8.5 8.5 0 0 0 12.5 12.5Z" />
    </svg>
  );
}

function CheckCircleIcon({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <circle cx="16" cy="16" r="12" />
      <path d="m10.5 16.5 3.6 3.6 7.4-8" />
    </svg>
  );
}

function RepositoryAvatar({ name, size = 32 }: { name: string; size?: number }) {
  const initial = (name.split('/')[0] ?? name).slice(0, 1).toUpperCase();
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-medium bg-muted text-body-small font-semibold text-default"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

function ModelGlyph({ modelId, size = 20 }: { modelId: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-small bg-muted font-mono text-caption font-semibold text-muted"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {formatModelName(modelId).slice(0, 1)}
    </span>
  );
}

function SessionIconRing({ still, count }: { still: boolean; count: number }) {
  const icons = Array.from({ length: Math.min(8, Math.max(1, count)) });
  const colors = ['#ff4ac0', '#fe4c25', '#b870ff', '#3094ff', '#0fbf3e', '#6a7df0', '#23ea57', '#3c8538'];
  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden="true">
      {icons.map((_, index) => {
        const angle = (index / icons.length) * Math.PI * 2;
        const x = Math.cos(angle) * 40;
        const y = Math.sin(angle) * 40;
        const style: CSSProperties = {
          transform: `translate(calc(-50% + ${x}%), calc(-50% + ${y}%))`,
          backgroundColor: colors[index % colors.length],
        };
        return (
          <span
            key={index}
            className={`absolute top-1/2 left-1/2 flex size-9 items-center justify-center rounded-full text-on-emphasis ${still ? '' : 'animate-pulse'}`}
            style={style}
          >
            <span className="size-2.5 rounded-full bg-current opacity-80" />
          </span>
        );
      })}
    </span>
  );
}

function SessionsArtwork({ value, label, still }: { value: number; label: string; still: boolean }) {
  const text = value.toLocaleString();
  const scale = Math.min(18, 90 / Math.max(5, text.length));
  return (
    <span className="@container relative flex aspect-[7/5] max-h-full w-full max-w-[380px] items-center justify-center [container-type:size] @min-[680px]:max-w-none">
      <SessionIconRing still={still} count={value} />
      <span className="relative flex flex-col items-center text-center">
        <span
          className="font-[family-name:var(--font-sans-display)] leading-none font-medium tracking-tight tabular-nums"
          style={{ fontSize: `max(2rem, calc(min(4.5rem, ${scale * 1.4}cqmin) - 10px))` }}
        >
          <CountingNumber value={value} still={still} delay={0.5} />
        </span>
        <span className="mt-3 text-muted" style={{ fontSize: 'clamp(0.75rem, 6cqmin, 1rem)' }}>
          {label}
        </span>
      </span>
    </span>
  );
}

const STREAK_BAR_HEIGHTS = [0.15, 0.35, 0.65, 1, 1];

function DaysArtwork({ value, streak, still }: { value: number; streak: number; still: boolean }) {
  const dots = STREAK_BAR_HEIGHTS.slice(-Math.min(value, 5));
  return (
    <span className="block w-full max-w-[400px] text-right @min-[680px]:max-w-none">
      <span className="block text-title-large font-normal tabular-nums">
        <span className="font-semibold">
          <CountingNumber value={value} still={still} />
        </span>{' '}
        {value === 1 ? 'day' : 'days'} with sessions
      </span>
      <span className="relative mt-6 block h-3">
        <span
          className="absolute inset-x-0 top-1/2 h-px origin-left -translate-y-1/2 bg-success-emphasis"
          style={{ maskImage: 'linear-gradient(to right, transparent, black 85%)' }}
        />
        <span className={`absolute inset-y-0 right-0 left-[22%] flex items-center ${dots.length === 1 ? 'justify-end' : 'justify-between'}`}>
          {dots.map((_, index) => (
            <span key={index} className="size-3 rounded-full bg-success-emphasis" />
          ))}
        </span>
      </span>
      {streak > 0 ? (
        <span className="mt-5 block text-body-medium font-semibold text-muted tabular-nums">
          {streak} {streak === 1 ? 'day' : 'days'} longest streak
        </span>
      ) : null}
    </span>
  );
}

const CONVERSATION_BARS: Array<{ id: string; fromYou: boolean; width: string }> = [
  { id: 'first', fromYou: true, width: '62%' },
  { id: 'second', fromYou: false, width: '78%' },
  { id: 'third', fromYou: true, width: '44%' },
  { id: 'fourth', fromYou: false, width: '70%' },
  { id: 'fifth', fromYou: false, width: '54%' },
  { id: 'sixth', fromYou: true, width: '60%' },
];

function ConversationArtwork({ value, still }: { value: number; still: boolean }) {
  const colors = yearInReviewToneColors('light');
  const renderBar = (bar: (typeof CONVERSATION_BARS)[number]) => (
    <span
      key={bar.id}
      className={`block h-[clamp(0.5rem,6cqh,1rem)] rounded-[3px] ${bar.fromYou ? 'ml-auto origin-right' : 'origin-left'}`}
      style={{ width: bar.width, backgroundColor: bar.fromYou ? colors.sessions : colors.days }}
    />
  );
  return (
    <span className="@container flex size-full w-full max-w-[340px] items-center justify-center [container-type:size] @min-[680px]:max-w-none @min-[680px]:items-start">
      <span className="flex w-full flex-col items-center p-2">
        <span className="block w-full space-y-[clamp(0.25rem,2.5cqh,0.5rem)]">{CONVERSATION_BARS.slice(0, 3).map(renderBar)}</span>
        <span className="mt-[clamp(0.5rem,3.5cqh,1.125rem)] mb-[clamp(0.75rem,4.5cqh,1.375rem)] block overflow-hidden">
          <span className="flex flex-col items-center text-center">
            <span className="font-[family-name:var(--font-sans-display)] text-[clamp(2rem,22cqh,4.5rem)] leading-none font-medium tracking-tight tabular-nums">
              <CountingNumber value={value} still={still} delay={0.8} />
            </span>
            <span className="mt-[clamp(0.25rem,3cqh,0.75rem)] text-body-medium text-muted">
              {value === 1 ? 'message' : 'messages'} in one conversation
            </span>
          </span>
        </span>
        <span className="block w-full space-y-[clamp(0.25rem,2.5cqh,0.5rem)]">{CONVERSATION_BARS.slice(3).map(renderBar)}</span>
      </span>
    </span>
  );
}

function RepositoriesArtwork({ ranking, still }: { ranking: YearInReviewNamedCount[]; still: boolean }) {
  return (
    <span className="pointer-events-auto block max-h-full w-full max-w-[360px] overflow-y-auto @min-[680px]:max-w-none">
      <span className="block space-y-4">
        {ranking.map((repository, index) => (
          <span key={repository.name} className="flex min-w-0 items-center gap-3">
            <span className="flex shrink-0 items-center gap-3">
              <span className="w-4 shrink-0 text-body-small text-muted tabular-nums">{index + 1}</span>
              <RepositoryAvatar name={repository.name} size={32} />
            </span>
            <span className="min-w-0 flex-1 wrap-anywhere text-body-medium font-medium">{repository.name}</span>
            <span className="shrink-0 text-body-small text-muted tabular-nums">
              <CountingNumber value={repository.sessions} still={still} delay={0.55 * Math.min(index, 7)} />{' '}
              {repository.sessions === 1 ? 'session' : 'sessions'}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

function ModelsArtwork({ ranking, still }: { ranking: YearInReviewNamedCount[]; still: boolean }) {
  const max = ranking[0]?.sessions || 1;
  const colors = [yearInReviewToneColors('light').sessions, yearInReviewToneColors('light').days, yearInReviewToneColors('light').streak];
  return (
    <span className="pointer-events-auto block max-h-full w-full max-w-[360px] overflow-y-auto @min-[680px]:max-w-none">
      <span className="block space-y-5">
        {ranking.map((model, index) => (
          <span key={model.modelId ?? model.name} className="block min-w-0">
            <span className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 items-center gap-3 text-body-medium font-medium">
                <span className="flex shrink-0">
                  <ModelGlyph modelId={model.modelId ?? model.name} size={20} />
                </span>
                <span className="min-w-0 wrap-anywhere">{model.name}</span>
              </span>
              <span className="shrink-0 text-body-small text-muted tabular-nums">
                {model.sessions.toLocaleString()} session{model.sessions === 1 ? '' : 's'}
              </span>
            </span>
            <span className="relative mt-2 ml-8 block h-1 rounded-full bg-neutral-muted">
              <span
                className="block h-full rounded-full transition-[width] duration-500"
                style={{ backgroundColor: colors[index % colors.length], width: `${Math.min(100, (model.sessions / max) * 100)}%` }}
              />
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

function BusiestDayArtwork({ date, label, still }: { date: string; label: string; still: boolean }) {
  const formatted = formatReviewDate(date, false);
  return (
    <span className="flex max-w-full flex-col items-center text-center">
      <CheckCircleIcon size={32} className="text-success" />
      <span className="mt-5 font-[family-name:var(--font-sans-display)] text-[clamp(2.375rem,calc(7vw_-_10px),3.875rem)] leading-[1.1] font-medium tracking-tight whitespace-nowrap tabular-nums">
        {formatted}
      </span>
      <span className="mt-3 block overflow-hidden text-body-medium text-muted">
        <span className="block">{still ? label : label}</span>
      </span>
    </span>
  );
}

function TimeArtwork({ value, label, night, still }: { value?: number | string; label?: string; night: boolean; still: boolean }) {
  const moon = night;
  return (
    <>
      {night ? (
        <span className="pointer-events-none absolute inset-0" aria-hidden="true">
          {[
            [16, 20],
            [38, 12],
            [76, 22],
            [87, 43],
            [15, 68],
            [32, 83],
            [74, 78],
          ].map(([left, top]) => (
            <span key={`${left}-${top}`} className="absolute size-1 rounded-full bg-current" style={{ left: `${left}%`, top: `${top}%` }} />
          ))}
        </span>
      ) : null}
      <span className="relative flex max-w-full flex-col items-center text-center">
        <span className="relative flex size-16 items-center justify-center">
          {moon ? <MoonIcon size={32} /> : <SunIcon size={32} />}
        </span>
        <span className="mt-3 block break-words font-[family-name:var(--font-sans-display)] text-[clamp(3rem,7vw,4.5rem)] leading-none font-medium tracking-tight tabular-nums">
          {typeof value === 'number' ? <CountingNumber value={value} still={still} delay={1.2} /> : value}
        </span>
        <span className="mt-3 block">
          <span className="text-body-medium opacity-75">{label}</span>
        </span>
      </span>
    </>
  );
}

export interface YearInReviewArtworkProps {
  kind?: 'default' | 'loading' | 'sessions' | 'repository-profile' | 'days' | 'conversation' | 'repositories' | 'models' | 'busiest-day' | 'time';
  value?: string | number;
  label?: string;
  ranking?: YearInReviewNamedCount[];
  icon?: ReactNode;
  streak?: number;
  night?: boolean;
  still?: boolean;
}

export function YearInReviewArtwork({
  kind = 'default',
  value,
  label,
  ranking,
  icon,
  streak,
  night = false,
  still = false,
}: YearInReviewArtworkProps) {
  const isTime = kind === 'time' && !night;
  const outerClass = `relative block size-full overflow-hidden ${night ? 'text-on-emphasis' : isTime ? 'text-recap-day' : 'text-default'}`;
  const innerClass = `pointer-events-none relative flex size-full items-center justify-center ${kind === 'conversation' ? 'p-4' : 'p-6'} ${
    kind === 'loading' ? '' : '@min-[680px]:p-0'
  } ${kind !== 'time' && kind !== 'loading' ? '@min-[680px]:items-start' : ''}`;

  let content: ReactNode;
  if (kind === 'loading') {
    content = (
      <span className="flex flex-col items-center gap-6 text-center">
        <img
          src="/assets/mona-cooking-BYOgck4k.gif"
          alt=""
          aria-hidden="true"
          draggable={false}
          width={64}
          height={64}
          className="size-16 object-contain"
          data-testid="mona-cooking-indicator"
        />
        <span className="text-title-medium font-medium text-muted">Cooking up your recap…</span>
      </span>
    );
  } else if (kind === 'sessions' && typeof value === 'number') {
    content = <SessionsArtwork value={value} label={label ?? 'Sessions started'} still={still} />;
  } else if (kind === 'repository-profile' && typeof value === 'number') {
    content = (
      <SessionsArtwork
        value={value}
        label={label ?? (value === 1 ? 'repository explored' : 'repositories explored')}
        still={still}
        />
    );
  } else if (kind === 'days' && typeof value === 'number') {
    content = <DaysArtwork value={value} streak={streak ?? 0} still={still} />;
  } else if (kind === 'conversation' && typeof value === 'number') {
    content = <ConversationArtwork value={value} still={still} />;
  } else if (kind === 'repositories' && ranking?.length) {
    content = <RepositoriesArtwork ranking={ranking} still={still} />;
  } else if (kind === 'models' && ranking?.length) {
    content = <ModelsArtwork ranking={ranking} still={still} />;
  } else if (kind === 'busiest-day' && typeof value === 'string') {
    content = <BusiestDayArtwork date={value} label={label ?? ''} still={still} />;
  } else if (kind === 'time') {
    content = <TimeArtwork value={value} label={label} night={night} still={still} />;
  } else if (value === undefined) {
    content = (
      <span className="flex items-center justify-center text-success">{icon ?? <CheckCircleIcon size={32} />}</span>
    );
  } else {
    content = (
      <span className="flex max-w-full flex-col items-center text-center">
        {icon ?? <CheckCircleIcon size={32} className="text-success" />}
        <span className="mt-5 block break-words font-[family-name:var(--font-sans-display)] text-[clamp(3rem,7vw,4.5rem)] leading-none font-medium tracking-tight tabular-nums">
          {typeof value === 'number' ? <CountingNumber value={value} still={still} delay={1.2} /> : value}
        </span>
        <span className="mt-3 text-body-medium text-muted">{label}</span>
      </span>
    );
  }

  return (
    <span aria-hidden="true" data-testid="year-in-review-artwork" className={outerClass}>
      {night || isTime ? (
        <span
          className={`absolute inset-0 ${night ? 'bg-emphasis' : 'bg-recap-day'}`}
          style={
            night
              ? undefined
              : { backgroundImage: 'linear-gradient(to bottom, var(--background-color-recap-day-glow), var(--background-color-recap-day) 75%)' }
          }
        />
      ) : null}
      <span className={innerClass}>{content}</span>
    </span>
  );
}

export default YearInReviewArtwork;
