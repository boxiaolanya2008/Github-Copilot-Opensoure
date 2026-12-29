import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  MAX_LINK_TITLE_LENGTH,
  MAX_TODO_TEXT_LENGTH,
  type SpaceBuiltinWidget,
  type SpaceClockContent,
  type SpaceListItem,
  type SpaceNotesContent,
  type SpaceQuickLink,
  type SpaceQuickLinksContent,
  type SpaceRecordWidget,
  type SpaceTodoContent,
  type SpaceTodoItem,
  type SpaceWidget,
  type WidgetDataset,
} from '@shared/domain/spaces';
import { Select } from '@/components/ui';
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

const INPUT_CLASS =
  'w-full min-w-0 rounded-medium border border-default bg-default px-2 py-1 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';

const COMMON_TIMEZONES = [
  'UTC',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const CLOCK_FORMAT_OPTIONS = [
  { value: '24h', label: '24-hour' },
  { value: '12h', label: '12-hour' },
];

function createItemId(prefix: string): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? `${prefix}-${crypto.randomUUID()}` : `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function ItemRow({ item, index }: { item: SpaceListItem; index: number }) {
  const reference = item.repoFullName ? `${item.repoFullName}#${item.number}` : `#${item.number}`;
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
        {item.repoFullName ? <span className="tabular-nums">{reference}</span> : null}
        {item.author ? <span>by {item.author}</span> : null}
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
  if (!data || data.type !== 'records') return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  if (data.error) {
    return (
      <WidgetStateMessage>
        <p className="m-0 text-title-small font-semibold text-default">Couldn&apos;t load from GitHub</p>
        <p className="m-0">{data.error}</p>
      </WidgetStateMessage>
    );
  }
  if (data.signedIn === false) {
    return <WidgetStateMessage>Sign in to GitHub to see your pull requests and issues.</WidgetStateMessage>;
  }
  if (data.items.length === 0) {
    return (
      <WidgetStateMessage>
        <p className="m-0 text-title-small font-semibold text-default">Nothing to show</p>
        <p className="m-0">Items matching this filter will appear here.</p>
      </WidgetStateMessage>
    );
  }
  const totalCount = data.totalCount;
  const hasMore = typeof totalCount === 'number' && totalCount > data.items.length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul aria-label={widget.view.name} className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-1.5 pb-2">
        {data.items.map((item, index) => (
          <ItemRow key={item.id} item={item} index={index} />
        ))}
      </ul>
      {hasMore ? (
        <p className="m-0 px-3 pb-2 text-caption text-muted tabular-nums">
          Showing {data.items.length} of {totalCount}
        </p>
      ) : null}
    </div>
  );
}

function ActivityBody({ data }: { data?: WidgetDataset | null }) {
  if (!data || data.type !== 'activity') return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  if (data.items.length === 0) {
    return (
      <WidgetStateMessage>
        <p className="m-0 text-title-small font-semibold text-default">No activity yet</p>
        <p className="m-0">Workspaces and sessions you open will appear here.</p>
      </WidgetStateMessage>
    );
  }
  return (
    <ul aria-label="Recent activity" className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-2 pb-3">
      {data.items.map((item, index) => (
        <li key={item.id} data-widget-row-index={index} className="flex min-w-0 items-center gap-2 rounded-medium px-2 py-1.5 hover:bg-control-transparent-hover">
          <div className="flex min-w-0 flex-1 flex-col">
            <Link to={item.url} data-selectable="true" className="truncate text-body-ui font-semibold text-default hover:text-accent">
              {item.title}
            </Link>
            <span className="truncate text-caption text-muted">
              {item.kind === 'workspace' ? 'Workspace' : 'Session'}
              {item.subtitle ? ` · ${item.subtitle}` : ''}
            </span>
          </div>
          <span className="shrink-0 text-caption text-muted">{item.status ?? item.updatedLabel ?? ''}</span>
        </li>
      ))}
    </ul>
  );
}

function NotesBody({ widget, onChange }: { widget: SpaceBuiltinWidget; onChange?: (widget: SpaceWidget) => void }) {
  const content = widget.content as SpaceNotesContent | undefined;
  const [text, setText] = useState(content?.text ?? '');
  const textRef = useRef(text);
  textRef.current = text;
  const latest = useRef({ widget, onChange });
  latest.current = { widget, onChange };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!dirty.current) return;
    dirty.current = false;
    const { widget: currentWidget, onChange: change } = latest.current;
    change?.({ ...currentWidget, content: { text: textRef.current } });
  }, []);

  useEffect(() => () => flush(), [flush]);

  return (
    <div className="flex min-h-0 flex-1 flex-col p-2">
      <textarea
        aria-label="Notes"
        value={text}
        placeholder="Write a note…"
        onChange={(event) => {
          setText(event.target.value);
          dirty.current = true;
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(flush, 500);
        }}
        onBlur={flush}
        className="min-h-24 w-full flex-1 resize-none rounded-medium border border-default bg-default p-2 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      />
    </div>
  );
}

function TodoBody({ widget, onChange }: { widget: SpaceBuiltinWidget; onChange?: (widget: SpaceWidget) => void }) {
  const content = widget.content as SpaceTodoContent | undefined;
  const items = content?.items ?? [];
  const [draft, setDraft] = useState('');

  const commit = (next: SpaceTodoItem[]) => onChange?.({ ...widget, content: { items: next } });

  const addItem = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim().slice(0, MAX_TODO_TEXT_LENGTH);
    if (!text) return;
    commit([...items, { id: createItemId('todo'), text, done: false }]);
    setDraft('');
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 p-2">
      {items.length === 0 ? (
        <p className="m-0 px-1 py-2 text-body-small text-muted">No tasks yet. Add one below.</p>
      ) : (
        <ul aria-label="Tasks" className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0">
          {items.map((item) => (
            <li key={item.id} className="flex min-w-0 items-center gap-2 rounded-medium px-1 py-1 hover:bg-control-transparent-hover">
              <input
                type="checkbox"
                aria-label={item.text || 'Task'}
                checked={item.done}
                onChange={() => commit(items.map((entry) => (entry.id === item.id ? { ...entry, done: !entry.done } : entry)))}
                className="size-4 shrink-0"
              />
              <span className={cx('min-w-0 flex-1 truncate text-body-ui', item.done ? 'text-muted line-through' : 'text-default')}>{item.text}</span>
              <button
                type="button"
                aria-label={`Remove ${item.text}`}
                onClick={() => commit(items.filter((entry) => entry.id !== item.id))}
                className="shrink-0 rounded-small px-1.5 text-caption text-muted hover:bg-muted hover:text-danger"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addItem} className="flex shrink-0 items-center gap-1">
        <input
          aria-label="New task"
          value={draft}
          maxLength={MAX_TODO_TEXT_LENGTH}
          placeholder="Add a task…"
          onChange={(event) => setDraft(event.target.value)}
          className={INPUT_CLASS}
        />
      </form>
    </div>
  );
}

function formatClock(now: Date, timezone: string, format: '12h' | '24h'): { time: string; date: string } {
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: format === '12h',
    ...(timezone ? { timeZone: timezone } : {}),
  };
  const dateOptions: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(timezone ? { timeZone: timezone } : {}),
  };
  try {
    return {
      time: new Intl.DateTimeFormat(undefined, options).format(now),
      date: new Intl.DateTimeFormat(undefined, dateOptions).format(now),
    };
  } catch {
    return {
      time: new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: format === '12h' }).format(now),
      date: new Intl.DateTimeFormat(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }).format(now),
    };
  }
}

function ClockBody({ widget, onChange }: { widget: SpaceBuiltinWidget; onChange?: (widget: SpaceWidget) => void }) {
  const content = (widget.content as SpaceClockContent | undefined) ?? { timezone: '', format: '24h' as const };
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timezone = content.timezone;
  const format = content.format;
  const { time, date } = formatClock(now, timezone, format);
  const zoneOptions = [
    { value: '', label: 'Local time' },
    ...COMMON_TIMEZONES.map((zone) => ({ value: zone, label: zone })),
    ...(timezone && !COMMON_TIMEZONES.includes(timezone) ? [{ value: timezone, label: timezone }] : []),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-3 text-center">
      <span data-selectable="true" className="text-[28px] font-semibold text-default tabular-nums">
        {time}
      </span>
      <span data-selectable="true" className="text-body-small text-muted">
        {date}
      </span>
      <div className="mt-1 flex w-full max-w-xs flex-col gap-1">
        <Select
          aria-label="Timezone"
          size="small"
          value={timezone}
          options={zoneOptions}
          onChange={(value) => onChange?.({ ...widget, content: { timezone: value, format } })}
        />
        <Select
          aria-label="Clock format"
          size="small"
          value={format}
          options={CLOCK_FORMAT_OPTIONS}
          onChange={(value) => onChange?.({ ...widget, content: { timezone, format: value === '12h' ? '12h' : '24h' } })}
        />
      </div>
    </div>
  );
}

function normalizeLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function QuickLinksBody({ widget, onChange }: { widget: SpaceBuiltinWidget; onChange?: (widget: SpaceWidget) => void }) {
  const content = widget.content as SpaceQuickLinksContent | undefined;
  const links = content?.links ?? [];
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const commit = (next: SpaceQuickLink[]) => onChange?.({ ...widget, content: { links: next } });

  const addLink = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeLinkUrl(url);
    if (!normalized) {
      setError("Enter a valid http or https URL.");
      return;
    }
    const label = title.trim().slice(0, MAX_LINK_TITLE_LENGTH) || normalized;
    commit([...links, { id: createItemId('link'), title: label, url: normalized }]);
    setTitle('');
    setUrl('');
    setError(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
      {links.length === 0 ? (
        <p className="m-0 px-1 py-2 text-body-small text-muted">No links yet. Add a URL below.</p>
      ) : (
        <ul aria-label="Links" className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0">
          {links.map((link) => (
            <li key={link.id} className="flex min-w-0 items-center gap-2 rounded-medium px-1 py-1 hover:bg-control-transparent-hover">
              <a href={link.url} target="_blank" rel="noreferrer" data-selectable="true" className="min-w-0 flex-1 truncate text-body-ui font-semibold text-default hover:text-accent">
                {link.title}
              </a>
              <button
                type="button"
                aria-label={`Remove ${link.title}`}
                onClick={() => commit(links.filter((entry) => entry.id !== link.id))}
                className="shrink-0 rounded-small px-1.5 text-caption text-muted hover:bg-muted hover:text-danger"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addLink} className="flex shrink-0 flex-col gap-1">
        <input
          aria-label="Link title"
          value={title}
          maxLength={MAX_LINK_TITLE_LENGTH}
          placeholder="Title (optional)"
          onChange={(event) => setTitle(event.target.value)}
          className={INPUT_CLASS}
        />
        <input
          aria-label="Link URL"
          value={url}
          placeholder="https://example.com"
          onChange={(event) => {
            setUrl(event.target.value);
            if (error) setError(null);
          }}
          className={INPUT_CLASS}
        />
        {error ? (
          <p role="alert" className="m-0 text-caption text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </div>
  );
}

function BuiltinBody({ widget, data, onChange }: { widget: SpaceBuiltinWidget; data?: WidgetDataset | null; onChange?: (widget: SpaceWidget) => void }) {
  switch (widget.kind) {
    case 'notes':
      return <NotesBody widget={widget} onChange={onChange} />;
    case 'todo':
      return <TodoBody widget={widget} onChange={onChange} />;
    case 'clock':
      return <ClockBody widget={widget} onChange={onChange} />;
    case 'quick-links':
      return <QuickLinksBody widget={widget} onChange={onChange} />;
    case 'activity':
      return <ActivityBody data={data} />;
    default:
      return <WidgetStateMessage>Unknown widget &quot;{String(widget.kind)}&quot;.</WidgetStateMessage>;
  }
}

function CustomBody({ data }: { data?: WidgetDataset | null }) {
  if (!data || data.type !== 'custom') return <WidgetStateMessage>{NO_DATA_MESSAGE}</WidgetStateMessage>;
  if (data.blocks.length === 0) {
    return <WidgetStateMessage>This widget has no data source connected.</WidgetStateMessage>;
  }
  return (
    <>
      {data.blocks.map((block) => (
        <div key={block.id} className="flex min-h-0 flex-1 flex-col">
          {block.status === 'loading' ? (
            <WidgetStateMessage>Loading…</WidgetStateMessage>
          ) : block.status === 'error' ? (
            <WidgetStateMessage>{block.message ?? "Couldn't load this widget."}</WidgetStateMessage>
          ) : (block.items ?? []).length === 0 ? (
            <WidgetStateMessage>Nothing to show</WidgetStateMessage>
          ) : (
            <ul aria-label={block.title ?? 'List items'} className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0 px-1.5 pb-2">
              {(block.items ?? []).map((item, index) => (
                <ItemRow key={item.id} item={item} index={index} />
              ))}
            </ul>
          )}
        </div>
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
      <CustomBody data={data} />
    );
  return <div className="flex min-h-0 flex-1 flex-col">{content}</div>;
}
