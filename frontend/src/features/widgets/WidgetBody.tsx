import type { ReactNode } from 'react';
import {
  BUILTIN_WIDGET_LABELS,
  type SpaceBuiltinWidget,
  type SpaceCustomWidget,
  type WidgetCustomBlockResult,
  type SpaceListItem,
  type SpaceRecordWidget,
  type SpaceWidget,
  type WidgetChartSeries,
  type WidgetDataset,
} from '@shared/domain/spaces';
import { Button, Select } from '@/components/ui';
import { cx } from '@/lib/utils';
import { WidgetStateMessage } from './WidgetStateMessage';

export interface WidgetBodyProps {
  widget: SpaceWidget;
  data?: WidgetDataset | null;
  onChange?: (widget: SpaceWidget) => void;
  onRetry?: () => void;
  loading?: boolean;
}

const NO_DATA_MESSAGE = 'No data for this widget yet.';

const ITEM_STATE_LABELS: Record<SpaceListItem['state'], string> = {
  open: 'Open',
  closed: 'Closed',
  merged: 'Merged',
  draft: 'Draft',
  queued: 'Queued',
};

const AUTOMATION_STATUS_LABELS: Record<string, string> = {
  enabled: 'Enabled',
  paused: 'Paused',
  failed: 'Failed',
  idle: 'Idle',
};

const DEPLOYMENT_STATUS_LABELS: Record<string, string> = {
  succeeded: 'Succeeded',
  failed: 'Failed',
  running: 'Running',
  queued: 'Queued',
  paused: 'Paused',
  timed_out: 'Timed out',
};

const RUN_STATUS_LABELS: Record<string, string> = {
  queued: 'Queued',
  in_progress: 'In progress',
  completed: 'Completed',
  waiting: 'Waiting',
  requested: 'Requested',
  pending: 'Pending',
};

const RUN_CONCLUSION_LABELS: Record<string, string> = {
  success: 'Success',
  failure: 'Failure',
  cancelled: 'Cancelled',
  skipped: 'Skipped',
  action_required: 'Action required',
  neutral: 'Neutral',
  stale: 'Stale',
  startup_failure: 'Startup failure',
  timed_out: 'Timed out',
};

const MERGE_QUEUE_STATE_LABELS: Record<string, string> = {
  QUEUED: 'Waiting for checks',
  MERGEABLE: 'Ready to merge',
  UNMERGEABLE: 'Cannot merge',
  LOCKED: 'Locked',
};

const ALERT_KIND_LABELS: Record<string, string> = {
  'code-scanning': 'Code scanning',
  'secret-scanning': 'Secret scanning',
  dependabot: 'Dependabot',
};

const ALERT_SEVERITY_LABELS: Record<string, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  note: 'Note',
  error: 'Error',
  warning: 'Warning',
};

const ALERT_STATE_LABELS: Record<string, string> = {
  open: 'Open',
  dismissed: 'Dismissed',
  fixed: 'Fixed',
};

const CHART_KINDS = new Set(['ci-speed', 'issue-flow', 'backlog-aging', 'pr-volume']);

function chartTitle(widget: SpaceBuiltinWidget): string {
  switch (widget.kind) {
    case 'ci-speed':
      return 'Daily CI duration';
    case 'pr-volume':
      return `${widget.activityFilters?.interval === 'week' ? 'Weekly' : 'Daily'} pull request activity`;
    case 'issue-flow':
      return `${widget.activityFilters?.interval === 'week' ? 'Weekly' : 'Daily'} issues opened and closed`;
    case 'backlog-aging':
      return 'Current open issues';
    default:
      return widget.name;
  }
}

function chartUnit(widget: SpaceBuiltinWidget, data?: WidgetDataset | null): string | undefined {
  if (widget.kind === 'ci-speed') return 'Minutes';
  return data?.type === 'chart' ? data.unit : undefined;
}

function chartEmptyMessage(widget: SpaceBuiltinWidget): string {
  if (widget.kind === 'ci-speed') return 'No completed CI measurements are available for this period and filter.';
  return 'No matching activity in this period.';
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

function ChartBody({
  title,
  series,
  unit,
  emptyMessage,
  noData,
}: {
  title: string;
  series: WidgetChartSeries[];
  unit?: string;
  emptyMessage: string;
  noData: boolean;
}) {
  if (noData) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const labels = series[0]?.points.map((point) => point.label) ?? [];
  if (!series.length || labels.length === 0) return <WidgetStateMessage>{emptyMessage}</WidgetStateMessage>;
  const max = Math.max(1, ...series.flatMap((entry) => entry.points.map((point) => point.value)));
  const pointCount = labels.length;
  const lastPoint = series[0].points[pointCount - 1];
  const description = `${title}: Chart of ${pointCount} points${
    series.length > 1 ? ` across ${series.map((entry) => entry.name).join(', ')}` : ''
  } from ${labels[0]} to ${lastPoint.label}. ${lastPoint.label}: ${series
    .map((entry) => {
      const point = entry.points[pointCount - 1];
      return `${entry.name ? `${entry.name}: ` : ''}${point ? `${formatNumber(point.value)}${unit ? ` ${unit}` : ''}` : 'No data'}`;
    })
    .join('; ')}.`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pb-3">
      {series.length > 1 ? (
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
          {series.map((entry) => (
            <li key={entry.name} className="flex items-center gap-1">
              <span aria-hidden="true" className="size-2 rounded-full bg-accent-emphasis" />
              {entry.name}
            </li>
          ))}
        </ul>
      ) : null}
      <div role="img" aria-label={description} className="flex min-h-24 flex-1 items-end gap-1">
        {labels.map((label, index) => (
          <div key={`${label}-${index}`} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <div className="flex h-24 w-full items-end justify-center gap-0.5">
              {series.map((entry) => {
                const point = entry.points[index];
                const height = point ? Math.max(2, Math.round((point.value / max) * 100)) : 0;
                return (
                  <span
                    key={entry.name}
                    title={`${label} · ${entry.name ? `${entry.name}: ` : ''}${point ? formatNumber(point.value) : 'No data'}${unit ? ` ${unit}` : ''}`}
                    className="w-full max-w-6 rounded-t-small"
                    style={{
                      height: `${height}%`,
                      backgroundColor: 'var(--background-color-accent-emphasis)',
                      opacity: entry.name ? 0.55 + series.indexOf(entry) * 0.25 : 1,
                    }}
                  />
                );
              })}
            </div>
            <span className="w-full truncate text-center text-[10px] text-muted tabular-nums">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ItemRow({ item, index }: { item: SpaceListItem; index: number }) {
  const reference = `${item.repoFullName}#${item.number}`;
  return (
    <li
      data-widget-row-index={index}
      data-list-row
      className="flex min-w-0 flex-col gap-0.5 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover"
    >
      <div className="flex min-w-0 items-start gap-2">
        <span className="shrink-0 text-body-small text-muted tabular-nums">{item.kind === 'pr' ? 'PR' : 'Issue'}</span>
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            data-selectable="true"
            className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default hover:text-accent"
          >
            {item.title}
          </a>
        ) : (
          <span data-selectable="true" className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default">
            {item.title}
          </span>
        )}
        <span className="shrink-0 text-caption text-muted">{ITEM_STATE_LABELS[item.state]}</span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 truncate text-caption text-muted">
        <span className="tabular-nums">{reference}</span>
        <span>by {item.author}</span>
        {item.updatedLabel ? <span>{item.updatedLabel}</span> : null}
        {item.labels?.map((label) => (
          <span key={label} className="rounded-full border border-default px-1.5 text-caption">
            {label}
          </span>
        ))}
      </div>
      {item.description ? (
        <p data-selectable="true" className="m-0 truncate text-caption text-muted">
          {item.description}
        </p>
      ) : null}
    </li>
  );
}

function RecordsBody({ widget, data }: { widget: SpaceRecordWidget; data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const items = data.type === 'records' ? data.items : [];
  if (items.length === 0) {
    return (
      <WidgetStateMessage>
        <p className="m-0 text-title-small font-semibold text-default">Nothing to show</p>
        <p className="m-0">Items matching this filter will appear here.</p>
      </WidgetStateMessage>
    );
  }
  const totalCount = data.type === 'records' ? data.totalCount : undefined;
  const hasMore = typeof totalCount === 'number' && totalCount > items.length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul
        aria-label={widget.view.name}
        className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-1.5 pb-2"
      >
        {items.map((item, index) => (
          <ItemRow key={item.id} item={item} index={index} />
        ))}
      </ul>
      {hasMore ? (
        <div className="px-2 pb-2">
          <Button variant="invisible" size="small" block>
            Load more
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function AutomationsBody({ data }: { data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const tasks = data.type === 'automations' ? data.tasks : [];
  if (tasks.length === 0) {
    return (
      <WidgetStateMessage
        actions={
          <Button size="small">Create an automation</Button>
        }
      >
        No automations yet.
      </WidgetStateMessage>
    );
  }
  return (
    <ul aria-label="Automations" className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-2 pb-3">
      {tasks.map((task, index) => (
        <li
          key={task.id}
          data-automation-key={task.id}
          data-widget-row-index={index}
          className="flex items-center gap-3 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <span data-selectable="true" className="truncate text-body-ui font-semibold text-default">
              {task.name}
            </span>
            <span className="truncate text-caption text-muted">
              {task.workflow} · {task.lastRunLabel}
            </span>
          </div>
          <span className="shrink-0 text-caption text-muted">{AUTOMATION_STATUS_LABELS[task.status] ?? task.status}</span>
        </li>
      ))}
    </ul>
  );
}

function DeploymentsBody({ data }: { data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const deployments = data.type === 'deployments' ? data.deployments : [];
  if (deployments.length === 0) return <WidgetStateMessage>No deployments yet.</WidgetStateMessage>;
  return (
    <ul aria-label="Deployments" className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-2 pb-3">
      {deployments.map((deployment, index) => (
        <li
          key={deployment.id}
          data-widget-row-index={index}
          className="flex min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <span data-selectable="true" className="truncate text-body-ui font-semibold text-default">
              {deployment.environment}
            </span>
            <span className="truncate text-caption text-muted">
              {deployment.sha} · {deployment.actor} · {deployment.createdLabel}
            </span>
          </div>
          <span className="shrink-0 text-caption text-muted">
            {DEPLOYMENT_STATUS_LABELS[deployment.status] ?? deployment.status}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ActionsBody({ data }: { data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const runs = data.type === 'actions' ? data.runs : [];
  if (runs.length === 0) return <WidgetStateMessage>No workflow runs yet.</WidgetStateMessage>;
  return (
    <ul aria-label="Actions" className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-2 pb-3">
      {runs.map((run, index) => (
        <li
          key={run.id}
          data-widget-row-index={index}
          className="flex min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <span data-selectable="true" className="truncate text-body-ui font-semibold text-default">
              {run.title}
            </span>
            <span className="truncate text-caption text-muted">
              {run.workflow} #{run.number} · {run.branch} · {run.actor} · {run.createdLabel}
            </span>
          </div>
          <span className="shrink-0 text-caption text-muted">
            {run.conclusion ? RUN_CONCLUSION_LABELS[run.conclusion] ?? run.conclusion : RUN_STATUS_LABELS[run.status] ?? run.status}
          </span>
        </li>
      ))}
    </ul>
  );
}

function MergeQueueBody({ data }: { data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  if (data.type !== 'merge-queue' || !data.configured) {
    return <WidgetStateMessage>Merge queue isn&apos;t set up for the default branch.</WidgetStateMessage>;
  }
  if (data.entries.length === 0) return <WidgetStateMessage>No pull requests in the merge queue yet.</WidgetStateMessage>;
  return (
    <ul aria-label="Merge queue" className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-2 pb-3">
      {data.entries.map((entry, index) => (
        <li
          key={entry.id}
          data-widget-row-index={index}
          className="flex min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <span data-selectable="true" className="truncate text-body-ui font-semibold text-default">
              {entry.title}
            </span>
            <span className="truncate text-caption text-muted">
              {entry.repoFullName}#{entry.number} · by {entry.author}
              {entry.estimatedLabel ? ` · ${entry.estimatedLabel}` : ''}
            </span>
          </div>
          <span className="shrink-0 text-caption text-muted tabular-nums">
            {MERGE_QUEUE_STATE_LABELS[entry.state] ?? entry.state}
          </span>
        </li>
      ))}
    </ul>
  );
}

function SecurityAlertsBody({ data }: { data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const alerts = data.type === 'security-alerts' ? data.alerts : [];
  if (alerts.length === 0) return <WidgetStateMessage>No security alerts yet.</WidgetStateMessage>;
  return (
    <ul aria-label="Security alerts" className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-2 pb-3">
      {alerts.map((alert, index) => (
        <li
          key={alert.id}
          data-widget-row-index={index}
          className="flex min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <span data-selectable="true" className="truncate text-body-ui font-semibold text-default">
              {alert.title}
            </span>
            <span className="truncate text-caption text-muted">
              {ALERT_KIND_LABELS[alert.kind] ?? alert.kind} · {alert.repository}
              {alert.location ? ` · ${alert.location}` : ''}
            </span>
          </div>
          <span className="shrink-0 text-caption text-muted">
            {ALERT_SEVERITY_LABELS[alert.severity] ?? alert.severity} · {ALERT_STATE_LABELS[alert.state] ?? alert.state}
          </span>
        </li>
      ))}
    </ul>
  );
}

function TrendingBody({ widget, data }: { widget: SpaceBuiltinWidget; data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  if (data.type !== 'trending') return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const isDevelopers = widget.kind === 'trending-developers';
  const title = BUILTIN_WIDGET_LABELS[widget.kind];
  if (isDevelopers) {
    if (data.developers.length === 0) return <WidgetStateMessage>GitHub Trending is only available for repositories on GitHub.com.</WidgetStateMessage>;
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-1 px-2 pb-3">
        <h4 className="m-0 px-1 text-caption font-semibold text-muted">Trending developers</h4>
        <ul aria-label={title} className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0">
          {data.developers.map((developer, index) => (
            <li key={developer.username} data-widget-row-index={index} className="flex min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover">
              <div className="flex min-w-0 flex-1 flex-col">
                <a href={developer.url} target="_blank" rel="noreferrer" data-selectable="true" className="truncate text-body-ui font-semibold text-default hover:text-accent">
                  {developer.name ?? developer.username}
                </a>
                <span className="truncate text-caption text-muted">@{developer.username}</span>
              </div>
              {developer.popularRepository ? (
                <a href={developer.popularRepositoryUrl} target="_blank" rel="noreferrer" className="max-w-[45%] shrink-0 truncate text-caption text-muted hover:text-accent">
                  {developer.popularRepository}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (data.repositories.length === 0) return <WidgetStateMessage>GitHub&apos;s Trending page couldn&apos;t be read. Open GitHub Trending or try again later.</WidgetStateMessage>;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 px-2 pb-3">
      <h4 className="m-0 px-1 text-caption font-semibold text-muted">Trending repositories</h4>
      <ul aria-label={title} className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0">
        {data.repositories.map((repository, index) => (
          <li key={`${repository.owner}/${repository.name}`} data-widget-row-index={index} className="flex min-w-0 flex-col gap-0.5 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover">
            <a href={repository.url} target="_blank" rel="noreferrer" data-selectable="true" className="truncate text-body-ui font-semibold text-default hover:text-accent">
              {repository.owner}/{repository.name}
            </a>
            <span className="truncate text-caption text-muted">{repository.description}</span>
            <span className="flex items-center gap-2 truncate text-caption text-muted">
              {repository.language ? <span>{repository.language}</span> : null}
              <span>{repository.stars} stars</span>
              <span>{repository.forks} forks</span>
              {repository.periodStars ? <span>{repository.periodStars}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TimelineBody({ data }: { data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const items = data.type === 'visual-timeline' ? data.items : [];
  if (items.length === 0) return <WidgetStateMessage>Couldn&apos;t load the changelog.</WidgetStateMessage>;
  return (
    <ul role="list" aria-label="Changelog" className="relative z-20 m-0 flex min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto p-0 px-3 pb-3">
      {items.map((item, index) => (
        <li key={item.key} data-widget-row-index={index} className="flex min-w-0 gap-2 rounded-medium py-1.5 hover:bg-control-transparent-hover">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h4 className="m-0 flex min-w-0 items-center gap-1 text-body-medium font-medium text-default">
              <span data-selectable="true" className="min-w-0 truncate">
                {item.title}
              </span>
            </h4>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-caption text-muted">
              {item.kind === 'release' ? (
                <>
                  <span>Release</span>
                  {item.tagName ? <span data-selectable="true">{item.tagName}</span> : null}
                  {item.isPrerelease ? <span className="rounded-full border border-default px-1.5">Pre-release</span> : null}
                </>
              ) : item.kind === 'commit' && item.reference ? (
                <span data-selectable="true" className="tabular-nums">
                  {item.reference}
                </span>
              ) : null}
              <span>{item.repoFullName}</span>
              {item.author ? <span>{item.author}</span> : null}
              {item.createdLabel ? <span>{item.createdLabel}</span> : null}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ContributionsBody({
  widget,
  data,
  onChange,
}: {
  widget: SpaceBuiltinWidget;
  data?: WidgetDataset | null;
  onChange?: (widget: SpaceWidget) => void;
}) {
  if (!data) return <WidgetStateMessage>Connect to load your contributions.</WidgetStateMessage>;
  if (data.type !== 'contributions') return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const range = widget.contributionSettings?.range ?? 'last-year';
  const periodLabel = typeof range === 'number' ? String(range) : 'the last year';
  const years = Array.from(new Set([new Date().getUTCFullYear(), 2025])).sort((a, b) => b - a);
  const empty = data.calendar.totalContributions === 0 && (data.restricted ?? 0) === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pb-3">
      <div className="flex min-h-7 min-w-0 flex-wrap items-center gap-1">
        <div className="flex min-w-0 items-center gap-1 text-body-ui text-muted" data-selectable="true">
          {empty ? (
            <span className="min-w-0 truncate">Contributions in</span>
          ) : (
            <>
              <span className="shrink-0 font-semibold text-default tabular-nums">
                {formatNumber(data.calendar.totalContributions)}
              </span>
              <span className="min-w-0 truncate">contributions in</span>
            </>
          )}
          <span className="shrink-0">{periodLabel}</span>
        </div>
        {onChange ? (
          <Select
            aria-label={`Contribution period: ${periodLabel}`}
            size="small"
            value={String(range)}
            className="min-w-0"
            options={[{ value: 'last-year', label: 'Last year' }, ...years.map((year) => ({ value: String(year), label: String(year) }))]}
            onChange={(value) => {
              onChange({
                ...widget,
                contributionSettings: {
                  ...widget.contributionSettings,
                  range: value === 'last-year' ? 'last-year' : Number(value),
                },
              });
            }}
          />
        ) : null}
      </div>
      {empty ? (
        <p className="m-0 text-body-small text-muted">No contributions</p>
      ) : (
        <div className="min-w-0">
          <div aria-hidden="true" className="flex gap-[3px] overflow-hidden">
            {data.calendar.weeks.map((week, weekIndex) => (
              <div key={weekIndex} className="flex flex-col gap-[3px]">
                {week.days.map((day) => (
                  <span
                    key={day.date}
                    title={`${day.count} on ${day.date}`}
                    className={cx(
                      'size-[10px] rounded-[2px] border border-contribution',
                      `bg-contribution-${day.level}`,
                    )}
                  />
                ))}
              </div>
            ))}
          </div>
          <p className="sr-only">
            {data.calendar.totalContributions.toLocaleString()} contributions in {periodLabel} for @{data.login}.
          </p>
          <div aria-hidden="true" className="mt-2 flex items-center gap-[3px] text-[10px] text-muted">
            <span className="mr-0.5">Less</span>
            {[0, 1, 2, 3, 4].map((level) => (
              <span key={level} className={cx('size-[10px] rounded-[2px] border border-contribution', `bg-contribution-${level}`)} />
            ))}
            <span className="ml-0.5">More</span>
          </div>
        </div>
      )}
      {data.restricted ? (
        <p className="m-0 text-body-small text-muted">+{formatNumber(data.restricted)} in private repositories</p>
      ) : null}
      <div className="mt-3 grid gap-x-6 gap-y-4 border-t border-muted pt-3">
        <h4 className="m-0 text-body-small font-semibold text-default">Activity overview</h4>
        {data.repositories.length === 0 ? (
          <p className="m-0 text-body-small text-muted">No repository activity</p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-body-small">
            {data.repositories.map((repository) => (
              <li key={repository.nameWithOwner} className="flex min-w-0 items-center justify-between gap-2">
                <span data-selectable="true" className="truncate text-default">
                  {repository.nameWithOwner}
                </span>
                <span className="shrink-0 text-muted tabular-nums">{formatNumber(repository.count)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function BuiltinBody({ widget, data, onChange }: { widget: SpaceBuiltinWidget; data?: WidgetDataset | null; onChange?: (widget: SpaceWidget) => void }) {
  if (CHART_KINDS.has(widget.kind)) {
    const title = chartTitle(widget);
    return (
      <ChartBody
        title={title}
        series={data?.type === 'chart' ? data.series : []}
        unit={chartUnit(widget, data)}
        emptyMessage={chartEmptyMessage(widget)}
        noData={!data}
      />
    );
  }
  switch (widget.kind) {
    case 'automations':
      return <AutomationsBody data={data} />;
    case 'deployments':
      return <DeploymentsBody data={data} />;
    case 'actions':
      return <ActionsBody data={data} />;
    case 'merge-queue':
      return <MergeQueueBody data={data} />;
    case 'code-scanning':
      return <SecurityAlertsBody data={data} />;
    case 'trending-repositories':
    case 'trending-developers':
      return <TrendingBody widget={widget} data={data} />;
    case 'visual-timeline':
      return <TimelineBody data={data} />;
    case 'contributions':
      return <ContributionsBody widget={widget} data={data} onChange={onChange} />;
    default:
      return <WidgetStateMessage>Unknown widget &quot;{widget.kind}&quot;.</WidgetStateMessage>;
  }
}

function CustomBlock({ block }: { block: WidgetCustomBlockResult }) {
  if (block.status === 'loading') return <WidgetStateMessage>Loading…</WidgetStateMessage>;
  if (block.status === 'error') return <WidgetStateMessage>{block.message ?? "Couldn't load this widget."}</WidgetStateMessage>;
  if (block.kind === 'chart') {
    return (
      <ChartBody
        title={block.title ?? 'Chart'}
        series={block.series ?? []}
        unit={block.unit}
        emptyMessage="No matching activity in this period."
        noData={false}
      />
    );
  }
  if (block.kind === 'stat') {
    return (
      <div className="flex min-h-40 flex-1 items-center justify-center px-4 py-6">
        <span className="text-[28px] font-semibold text-default tabular-nums">{formatNumber(block.total ?? 0)}</span>
      </div>
    );
  }
  const items = block.items ?? [];
  if (items.length === 0) {
    return (
      <WidgetStateMessage>
        <p className="m-0 text-title-small font-semibold text-default">Nothing to show</p>
        <p className="m-0">Items matching this filter will appear here.</p>
      </WidgetStateMessage>
    );
  }
  return (
    <ul aria-label={block.title ?? 'List items'} className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-1.5 pb-2">
      {items.map((item, index) => (
        <ItemRow key={item.id} item={item} index={index} />
      ))}
    </ul>
  );
}

function CustomBody({ widget, data }: { widget: SpaceCustomWidget; data?: WidgetDataset | null }) {
  if (!data) return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  const blocks = data.type === 'custom' ? data.blocks : [];
  if (blocks.length === 0) return <WidgetStateMessage>No data for this widget yet.</WidgetStateMessage>;
  return (
    <>
      {blocks.map((block) => (
        <CustomBlock key={block.id} block={block} />
      ))}
    </>
  );
}

export function WidgetBody({ widget, data, onChange }: WidgetBodyProps) {
  const content: ReactNode =
    widget.type === 'widget' ? (
      <RecordsBody widget={widget} data={data} />
    ) : widget.type === 'builtin' ? (
      <BuiltinBody widget={widget} data={data} onChange={onChange} />
    ) : (
      <CustomBody widget={widget} data={data} />
    );
  return <div className="flex min-h-0 flex-1 flex-col">{content}</div>;
}

export { formatNumber };
