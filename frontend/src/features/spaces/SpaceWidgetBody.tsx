import { useEffect, useMemo, useState } from 'react';
import {
  CHART_METRIC_OPTIONS,
  type SpaceActivityConfig,
  type SpaceActivityEntry,
  type SpaceChartConfig,
  type SpaceClockConfig,
  type SpaceNotesConfig,
  type SpaceShortcut,
  type SpaceShortcutsConfig,
  type SpaceTodoConfig,
  type SpaceTodoItem,
  type SpaceWidget,
  type SpaceWidgetConfig,
} from '@shared/domain/spaces';
import { timeAgo, uid } from '@/lib/utils';

export interface SpaceWidgetBodyProps {
  widget: SpaceWidget;
  onConfigChange: (patch: SpaceWidgetConfig, options?: { immediate?: boolean }) => void;
}

const CLOCK_TIMEZONES = ['local', 'UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Shanghai', 'Asia/Tokyo'];

function configAs<T>(config: SpaceWidgetConfig): T {
  return config as unknown as T;
}

function formatClock(date: Date, timezone: string, showSeconds: boolean): { time: string; zoneLabel: string } {
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    second: showSeconds ? '2-digit' : undefined,
    hour12: false,
  };
  const zoneLabel = timezone === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local' : timezone;
  try {
    return { time: new Intl.DateTimeFormat(undefined, { ...options, timeZone: timezone === 'local' ? undefined : timezone }).format(date), zoneLabel };
  } catch {
    return { time: new Intl.DateTimeFormat(undefined, options).format(date), zoneLabel: 'Local' };
  }
}

function NotesWidget({ widget, onConfigChange }: SpaceWidgetBodyProps) {
  const config = configAs<SpaceNotesConfig>(widget.config);
  return (
    <textarea
      className="space-widget-textarea"
      value={config.text ?? ''}
      placeholder="Write notes, links or reminders for this space…"
      aria-label="Space notes"
      onChange={(event) => onConfigChange({ text: event.target.value })}
    />
  );
}

function TodoWidget({ widget, onConfigChange }: SpaceWidgetBodyProps) {
  const config = configAs<SpaceTodoConfig>(widget.config);
  const items = Array.isArray(config.items) ? config.items : [];
  const [draft, setDraft] = useState('');

  const commit = (next: SpaceTodoItem[], immediate = true) => onConfigChange({ items: next }, { immediate });

  const addItem = () => {
    const text = draft.trim();
    if (!text) return;
    commit([...items, { id: uid('todo'), text, done: false }]);
    setDraft('');
  };

  const doneCount = items.filter((item) => item.done).length;

  return (
    <div className="space-todo">
      {items.length > 0 ? (
        <ul className="space-todo-list">
          {items.map((item) => (
            <li key={item.id} className={`space-todo-item${item.done ? ' is-done' : ''}`}>
              <label className="space-todo-label">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() =>
                    commit(items.map((entry) => (entry.id === item.id ? { ...entry, done: !entry.done } : entry)))
                  }
                />
                <span>{item.text}</span>
              </label>
              <button
                type="button"
                className="space-widget-mini-btn"
                aria-label={`Remove todo ${item.text}`}
                onClick={() => commit(items.filter((entry) => entry.id !== item.id))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="space-widget-empty">No tasks yet. Add the first one below.</p>
      )}
      <div className="space-todo-add">
        <input
          type="text"
          value={draft}
          placeholder="Add a task"
          aria-label="New todo"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addItem();
            }
          }}
        />
        <button type="button" className="space-widget-btn" onClick={addItem} disabled={!draft.trim()}>
          Add
        </button>
      </div>
      {items.length > 0 ? (
        <p className="space-widget-caption">
          {doneCount} of {items.length} done
        </p>
      ) : null}
    </div>
  );
}

function ClockWidget({ widget, onConfigChange }: SpaceWidgetBodyProps) {
  const config = configAs<SpaceClockConfig>(widget.config);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const timezone = config.timezone || 'local';
  const showSeconds = config.showSeconds !== false;
  const { time, zoneLabel } = formatClock(now, timezone, showSeconds);
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="space-clock">
      <div className="space-clock-time">{time}</div>
      <div className="space-clock-date">{dateLabel}</div>
      <select
        className="space-widget-select"
        aria-label="Clock timezone"
        value={timezone}
        onChange={(event) => onConfigChange({ timezone: event.target.value }, { immediate: true })}
      >
        {CLOCK_TIMEZONES.map((zone) => (
          <option key={zone} value={zone}>
            {zone === 'local' ? `Local (${zoneLabel})` : zone}
          </option>
        ))}
        {timezone !== 'local' && !CLOCK_TIMEZONES.includes(timezone) ? <option value={timezone}>{timezone}</option> : null}
      </select>
    </div>
  );
}

function ChartWidget({ widget, onConfigChange }: SpaceWidgetBodyProps) {
  const config = configAs<SpaceChartConfig>(widget.config);
  const metric = config.metric || 'pull-requests';
  const points = Array.isArray(config.points) && config.points.length > 0 ? config.points : [0];
  const max = Math.max(1, ...points);
  const metricMeta = CHART_METRIC_OPTIONS.find((option) => option.value === metric) ?? CHART_METRIC_OPTIONS[0];
  const total = points.reduce((sum, point) => sum + point, 0);
  const previous = points.length > 1 ? points[points.length - 2] : points[0];
  const latest = points[points.length - 1];
  const delta = latest - previous;

  return (
    <div className="space-chart">
      <div className="space-chart-toolbar">
        <select
          className="space-widget-select"
          aria-label="Chart metric"
          value={metric}
          onChange={(event) => onConfigChange({ metric: event.target.value }, { immediate: true })}
        >
          {CHART_METRIC_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="space-chart-total">
          {total.toLocaleString()} {metricMeta.unit}
        </span>
      </div>
      <div className="space-chart-bars" role="img" aria-label={`${metricMeta.label} chart, ${total} ${metricMeta.unit}`}>
        {points.map((point, index) => (
          <div key={index} className="space-chart-bar-slot">
            <div className="space-chart-bar" style={{ height: `${Math.max(6, Math.round((point / max) * 100))}%` }} />
          </div>
        ))}
      </div>
      <p className="space-widget-caption">
        Latest {latest} · {delta >= 0 ? '+' : ''}
        {delta} vs previous period
      </p>
    </div>
  );
}

function ActivityWidget({ widget, onConfigChange }: SpaceWidgetBodyProps) {
  const config = configAs<SpaceActivityConfig>(widget.config);
  const items = Array.isArray(config.items) ? config.items : [];
  const [draft, setDraft] = useState('');

  const addEntry = () => {
    const title = draft.trim();
    if (!title) return;
    const entry: SpaceActivityEntry = { id: uid('activity'), title, detail: '', at: new Date().toISOString() };
    onConfigChange({ items: [entry, ...items] }, { immediate: true });
    setDraft('');
  };

  return (
    <div className="space-activity">
      {items.length > 0 ? (
        <ul className="space-activity-list">
          {items.map((entry) => (
            <li key={entry.id} className="space-activity-item">
              <span className="space-activity-dot" aria-hidden="true" />
              <div className="space-activity-content">
                <span className="space-activity-title">{entry.title}</span>
                {entry.detail ? <span className="space-activity-detail">{entry.detail}</span> : null}
              </div>
              <time className="space-activity-time" dateTime={entry.at}>
                {timeAgo(entry.at)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="space-widget-empty">No recent activity yet.</p>
      )}
      <div className="space-activity-add">
        <input
          type="text"
          value={draft}
          placeholder="Log an update"
          aria-label="Activity update"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addEntry();
            }
          }}
        />
        <button type="button" className="space-widget-btn" onClick={addEntry} disabled={!draft.trim()}>
          Log
        </button>
      </div>
    </div>
  );
}

function normalizeShortcutUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function ShortcutsWidget({ widget, onConfigChange }: SpaceWidgetBodyProps) {
  const config = configAs<SpaceShortcutsConfig>(widget.config);
  const links = Array.isArray(config.links) ? config.links : [];
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [invalid, setInvalid] = useState(false);

  const addLink = () => {
    const normalized = normalizeShortcutUrl(url);
    if (!normalized) {
      setInvalid(true);
      return;
    }
    const shortcut: SpaceShortcut = { id: uid('link'), label: label.trim() || normalized, url: normalized };
    onConfigChange({ links: [...links, shortcut] }, { immediate: true });
    setLabel('');
    setUrl('');
    setInvalid(false);
  };

  return (
    <div className="space-shortcuts">
      {links.length > 0 ? (
        <ul className="space-shortcuts-list">
          {links.map((link) => (
            <li key={link.id} className="space-shortcuts-item">
              <a href={link.url} target="_blank" rel="noreferrer noopener" title={link.url}>
                <span aria-hidden="true">↗</span> {link.label}
              </a>
              <button
                type="button"
                className="space-widget-mini-btn"
                aria-label={`Remove shortcut ${link.label}`}
                onClick={() => onConfigChange({ links: links.filter((entry) => entry.id !== link.id) }, { immediate: true })}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="space-widget-empty">Pin links you open often.</p>
      )}
      <div className="space-shortcuts-add">
        <input
          type="text"
          value={label}
          placeholder="Label"
          aria-label="Shortcut label"
          onChange={(event) => setLabel(event.target.value)}
        />
        <input
          type="text"
          value={url}
          placeholder="https://github.com/owner/repo"
          aria-label="Shortcut URL"
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setUrl(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addLink();
            }
          }}
        />
        <button type="button" className="space-widget-btn" onClick={addLink} disabled={!url.trim()}>
          Add
        </button>
      </div>
      {invalid ? <p className="space-widget-error">Enter a valid http(s) URL.</p> : null}
    </div>
  );
}

function ContributionGrid({ source }: { source: string }) {
  const cells = useMemo(() => {
    const values: number[] = [];
    let seed = 17;
    for (let index = 0; index < 84; index += 1) {
      seed = (seed * 31 + 7) % 101;
      values.push(seed % 5);
    }
    return values;
  }, []);
  return (
    <div className="space-contributions">
      <div className="space-contribution-grid" role="img" aria-label="Contribution calendar placeholder">
        {cells.map((level, index) => (
          <span key={index} className={`space-contribution-cell is-level-${level}`} />
        ))}
      </div>
      <p className="space-widget-caption">Contribution calendar · source: {source}</p>
    </div>
  );
}

function PlaceholderSourceWidget({ widget }: SpaceWidgetBodyProps) {
  const source = typeof widget.config.source === 'string' ? widget.config.source : 'github';
  const rows = useMemo(() => {
    switch (widget.kind) {
      case 'deployments':
        return [
          { label: 'production', value: 'No deployments loaded' },
          { label: 'staging', value: 'No deployments loaded' },
        ];
      case 'ci-speed':
        return [
          { label: 'Median duration', value: '—' },
          { label: 'Success rate', value: '—' },
          { label: 'Runs this week', value: '—' },
        ];
      case 'code-scanning':
        return [
          { label: 'Critical', value: '—' },
          { label: 'High', value: '—' },
          { label: 'Medium', value: '—' },
        ];
      default:
        return [];
    }
  }, [widget.kind]);

  return (
    <div className="space-placeholder-widget">
      <p className="space-widget-empty">Connect to load {widget.title.toLowerCase()} from {source}.</p>
      <dl className="space-placeholder-rows">
        {rows.map((row) => (
          <div key={row.label} className="space-placeholder-row">
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function SpaceWidgetBody(props: SpaceWidgetBodyProps) {
  switch (props.widget.kind) {
    case 'notes':
      return <NotesWidget {...props} />;
    case 'todo':
      return <TodoWidget {...props} />;
    case 'clock':
      return <ClockWidget {...props} />;
    case 'chart':
      return <ChartWidget {...props} />;
    case 'activity':
      return <ActivityWidget {...props} />;
    case 'shortcuts':
      return <ShortcutsWidget {...props} />;
    case 'contributions':
      return <ContributionGrid source={typeof props.widget.config.source === 'string' ? props.widget.config.source : 'github'} />;
    default:
      return <PlaceholderSourceWidget {...props} />;
  }
}
