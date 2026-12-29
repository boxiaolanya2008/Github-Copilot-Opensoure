import type { RepositoryActivityWeek, RepositoryMetadata } from '@shared/domain/repositories';
import { Avatar, Button, Spinner } from './ui';
import { formatCount } from './format';

export type MetadataPanelState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; data: RepositoryMetadata };

const TOPIC_PILL =
  'bg-accent-muted hover:bg-accent-emphasis text-body-small text-accent hover:text-default rounded-full px-3 py-1 font-semibold transition-colors inline-flex items-center whitespace-nowrap';
const COUNTER_BADGE =
  'inline-flex h-[18px] items-center justify-center rounded-[20px] px-[7px] text-body-small font-semibold leading-none !bg-neutral-muted/50 !text-[11px] !leading-[12px] font-normal! text-muted tabular-nums lining-nums';
const META_LINK =
  'cursor-default rounded-small text-muted underline-offset-2 hover:text-accent hover:underline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';
const ROW_LINK =
  'flex min-h-7 min-w-0 cursor-default! items-center gap-1.5 rounded-medium px-2 text-default hover:bg-neutral-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';

function normalizeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(candidate);
    return url.href;
  } catch {
    return null;
  }
}

function activityWeekLabel(week: RepositoryActivityWeek, nowSeconds: number): string {
  const formatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const start = new Date(week.week * 1000);
  const end = new Date(Math.min(week.week + (week.days.length - 1) * 86400, nowSeconds - 86400) * 1000);
  return formatter.formatRange(start, end);
}

function ActivitySection({ activity }: { activity: RepositoryMetadata['activity'] }) {
  if (activity.status === 'error') {
    return (
      <section className="space-y-3">
        <h2 className="font-semibold">Activity</h2>
        <p className="break-words text-muted" role="alert" data-selectable="true">
          {activity.error}
        </p>
      </section>
    );
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  const currentWeek = Math.floor(nowSeconds / 604800) * 604800;
  const weeks = activity.weeks.slice(-26);
  const points = weeks.map((week) => {
    const inFuture = week.week >= currentWeek;
    if (inFuture) return { week: week.week, total: 0 };
    const total = week.week + week.days.length * 86400 <= currentWeek
      ? week.total
      : week.days.reduce((sum, day, index) => (week.week + index * 86400 < nowSeconds ? sum + day : sum), 0);
    return { week: week.week, total };
  });
  const total = points.reduce((sum, point) => sum + point.total, 0);
  const max = Math.max(1, ...points.map((point) => point.total));
  const summary = `${total.toLocaleString()} ${total === 1 ? 'commit' : 'commits'} in the last 6 months`;
  return (
    <section className={total === 0 ? 'space-y-3' : 'space-y-1'}>
      <h2 className="font-semibold">Activity</h2>
      {total === 0 ? (
        <p className="text-muted">No activity in the past 6 months.</p>
      ) : (
        <div>
          <div className="flex h-8 items-end gap-0.5" role="img" aria-label={summary}>
            {points.map((point) => (
              <span
                key={point.week}
                title={`${point.total} ${point.total === 1 ? 'commit' : 'commits'} · ${activityWeekLabel({ week: point.week, total: point.total, days: [0, 0, 0, 0, 0, 0, 0] }, nowSeconds)}`}
                className="min-w-1 flex-1 rounded-t-small bg-accent-muted"
                style={{ height: `${Math.max(2, (point.total / max) * 100)}%` }}
              />
            ))}
          </div>
          <p className="m-0 mt-1 text-body-small text-muted tabular-nums">{summary}</p>
        </div>
      )}
    </section>
  );
}

export function MetadataPanel({ state, onRetry }: { state: MetadataPanelState; onRetry: () => void }) {
  if (state.status === 'loading') {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        <div className="flex items-center gap-2 text-body-small text-muted">
          <Spinner size="small" srText={null} />
          <span>Loading repository information…</span>
        </div>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="space-y-3 p-4">
        <h2 className="text-body-ui font-semibold">Repository information could not be loaded</h2>
        <p role="alert" className="break-words text-body-ui text-muted" data-selectable="true">
          {state.error}
        </p>
        <Button size="small" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  const metadata = state.data;
  const homepage = normalizeUrl(metadata.homepageUrl);
  const origin = (() => {
    try {
      return new URL(metadata.url).origin;
    } catch {
      return `https://github.com`;
    }
  })();
  const languages = metadata.languages;
  const languageTotal = metadata.languageBytes || languages.reduce((sum, item) => sum + item.size, 0);
  const hasDescription = Boolean(metadata.description);
  const hasAbout = hasDescription || Boolean(homepage) || metadata.topics.length > 0;

  const percent = (size: number) => (languageTotal > 0 ? (size / languageTotal) * 100 : 0);
  const languageLabel = (size: number) =>
    (languageTotal > 0 ? size / languageTotal : 0).toLocaleString(undefined, {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });

  return (
    <div className="flex flex-col gap-8 p-4 text-body-ui">
      <section className="space-y-3">
        <h2 className="font-semibold">About</h2>
        {hasDescription ? (
          <p className="break-words leading-body-ui" data-selectable="true">
            {metadata.description}
          </p>
        ) : (
          <p className="text-muted">No description, website, or topics provided.</p>
        )}
        {homepage ? (
          <div className="-mx-2">
            <a href={homepage} target="_blank" rel="noreferrer" className={`${ROW_LINK} gap-2 py-1`}>
              <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center text-muted">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM5.78 8.75a9.64 9.64 0 0 0 1.363 4.177c.255.426.542.832.857 1.215.245-.296.551-.705.857-1.215A9.64 9.64 0 0 0 10.22 8.75Zm4.44-1.5a9.64 9.64 0 0 0-1.363-4.177c-.306-.51-.612-.92-.857-1.215-.315.383-.602.79-.857 1.215A9.64 9.64 0 0 0 5.78 7.25Z" />
                </svg>
              </span>
              <span className="min-w-0 truncate text-muted">
                {homepage.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
              </span>
            </a>
          </div>
        ) : null}
        {metadata.topics.length > 0 ? (
          <ul aria-label="Topics" className="flex flex-wrap gap-x-1 gap-y-2">
            {metadata.topics.map((topic) => (
              <li key={topic} className="min-w-0 max-w-full">
                <a
                  href={`${origin}/topics/${encodeURIComponent(topic)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-full rounded-full hover:no-underline!"
                >
                  <span className={`${TOPIC_PILL} h-5 max-w-full whitespace-normal break-all px-2! py-0! text-badge! hover:bg-accent-emphasis/15! hover:text-accent!`}>
                    {topic}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">
          <a
            href={`${metadata.url}/releases`}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1.5 !text-default hover:!text-accent hover:no-underline!"
          >
            <span className="group-hover:underline">Releases</span>
            {metadata.releaseCount > 0 ? <span className={COUNTER_BADGE}>{formatCount(metadata.releaseCount)}</span> : null}
          </a>
        </h2>
        {metadata.release ? (
          <div className="-mx-2">
            <a href={metadata.release.url} target="_blank" rel="noreferrer" className={`${ROW_LINK} gap-2`}>
              <span className="min-w-0 truncate">{metadata.release.name || metadata.release.tagName}</span>
              <span className="shrink-0 text-body-small text-muted">
                {metadata.release.isDraft ? 'Draft' : metadata.release.isPrerelease ? 'Pre-release' : 'Latest'}
              </span>
            </a>
          </div>
        ) : (
          <p className="text-muted">No releases published.</p>
        )}
      </section>

      {metadata.deployments.status === 'error' ? (
        <section className="space-y-3">
          <h2 className="font-semibold">Deployments</h2>
          <p role="alert" className="break-words text-muted" data-selectable="true">
            {metadata.deployments.error}
          </p>
        </section>
      ) : metadata.deployments.items.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-semibold">Deployments</h2>
          <ul className="-mx-2 space-y-0.5">
            {metadata.deployments.items.map((deployment) => (
              <li key={deployment.environment} className="flex min-h-7 min-w-0 items-center gap-2 px-2 text-default">
                <span className="min-w-0 truncate">{deployment.environment}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ActivitySection activity={metadata.activity} />

      <section className="space-y-3">
        <h2 className="font-semibold">
          <a
            href={`${metadata.url}/graphs/contributors`}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1.5 !text-default hover:!text-accent hover:no-underline!"
            >
              <span className="group-hover:underline">Contributors</span>
              {metadata.contributors.status === 'ready' ? (
                <span className={COUNTER_BADGE}>{formatCount(metadata.contributors.totalCount)}</span>
              ) : null}
            </a>
          </h2>
          {metadata.contributors.status === 'error' ? (
            <p role="alert" className="break-words text-muted" data-selectable="true">
              {metadata.contributors.error}
            </p>
          ) : metadata.contributors.status === 'unavailable' ? (
            <p className="text-muted" data-selectable="true">
              {metadata.contributors.reason}
            </p>
          ) : (
            <ul aria-label="Contributors" className="flex flex-wrap gap-2">
              {metadata.contributors.items.map((contributor) => (
                <li key={contributor.login}>
                  <a
                    href={contributor.url}
                    target="_blank"
                    rel="noreferrer"
                    title={contributor.login}
                    className={`group flex items-center gap-2 ${META_LINK}`}
                  >
                    <span className="group-hover:opacity-70">
                      <Avatar src={contributor.avatarUrl} fullName={contributor.login} size={28} />
                    </span>
                    <span className="sr-only">{contributor.login}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

      {languageTotal > 0 ? (
        <section className="flex flex-col gap-1">
          <h2 className="font-semibold">Languages</h2>
          <div className="flex h-[16px] w-full items-center">
            <div className="flex h-1 w-full gap-0.5 overflow-hidden rounded-full hover:h-2.5 transition-[height] duration-200">
              {languages.map((language, index) => (
                <span
                  key={language.name}
                  role="img"
                  aria-label={`${language.name}, ${languageLabel(language.size)}`}
                  title={`${language.name} ${languageLabel(language.size)}`}
                  className={`block h-full bg-muted ${index === 0 ? 'rounded-l-full' : ''} ${index === languages.length - 1 ? 'rounded-r-full' : ''}`}
                  style={{ width: `${percent(language.size)}%`, backgroundColor: language.color ?? undefined }}
                />
              ))}
            </div>
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-2 text-body-small">
            {languages.map((language) => (
              <li key={language.name} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full bg-muted"
                  style={{ backgroundColor: language.color ?? undefined }}
                />
                <span className="font-normal">{language.name}</span>
                <span className="text-muted">{languageLabel(language.size)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
