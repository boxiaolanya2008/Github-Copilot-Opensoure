import { useMemo, useState } from 'react';
import type { SpaceCatalogEntry, SpaceWidgetCatalog } from '@shared/domain/spaces';
import { Input } from '@/components/ui';
import { cx } from '@/lib/utils';

export interface WidgetCatalogListProps {
  catalog: SpaceWidgetCatalog | SpaceCatalogEntry[];
  onSelect?: (entry: SpaceCatalogEntry) => void;
  searchable?: boolean;
  className?: string;
}

export function WidgetCatalogList({ catalog, onSelect, searchable = true, className }: WidgetCatalogListProps) {
  const [query, setQuery] = useState('');
  const entries = useMemo(() => (Array.isArray(catalog) ? catalog : catalog.entries), [catalog]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return entries;
    return entries.filter((entry) => entry.title.toLowerCase().includes(needle) || (entry.description ?? '').toLowerCase().includes(needle));
  }, [entries, query]);

  return (
    <div className={cx('flex min-h-0 flex-col gap-1', className)}>
      {searchable ? (
        <Input
          type="search"
          aria-label="Search"
          placeholder="Search"
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          block
        />
      ) : null}
      {filtered.length === 0 ? (
        <p className="m-0 px-2 py-3 text-body-small text-muted">No items</p>
      ) : (
        <ul role="list" aria-label="Add widget" className="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-0">
          {filtered.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => onSelect?.(entry)}
                className="flex w-full min-w-0 flex-col items-start gap-0.5 rounded-medium px-2 py-1.5 text-left hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
              >
                <span className="min-w-0 truncate text-body-ui font-semibold text-default">{entry.title}</span>
                {entry.description ? <span className="min-w-0 truncate text-caption text-muted">{entry.description}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
