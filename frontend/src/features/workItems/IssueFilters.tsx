import { useEffect, useState } from 'react';
import type { IssueRepositoryFacet, IssueState } from '@shared/domain/workItems';
import type { IssueFilters as IssueFiltersValue } from './issueStore';

const STATE_OPTIONS: Array<{ value: IssueState | 'all'; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'All' },
];

export interface IssueFiltersProps {
  filters: IssueFiltersValue;
  repositories: IssueRepositoryFacet[];
  labels: string[];
  scopeRepo?: string;
  onChange: (patch: Partial<IssueFiltersValue>) => void;
  onReset: () => void;
}

export function IssueFilters({ filters, repositories, labels, scopeRepo, onChange, onReset }: IssueFiltersProps) {
  const [searchText, setSearchText] = useState(filters.search);

  useEffect(() => {
    setSearchText(filters.search);
  }, [filters.search]);

  useEffect(() => {
    if (searchText === filters.search) return;
    const timer = setTimeout(() => onChange({ search: searchText }), 250);
    return () => clearTimeout(timer);
  }, [searchText, filters.search, onChange]);

  const hasActiveFilters = filters.state !== 'open' || filters.label !== '' || filters.search !== '' || (!scopeRepo && filters.repo !== '');

  return (
    <div className="wi-filters" role="search" aria-label="Issue filters">
      <div className="wi-segmented" role="group" aria-label="Issue state">
        {STATE_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`wi-segmented-btn${filters.state === option.value ? ' is-active' : ''}`}
            aria-pressed={filters.state === option.value}
            onClick={() => onChange({ state: option.value })}
          >
            {option.label}
          </button>
        ))}
      </div>

      {!scopeRepo && (
        <label className="wi-filter-field">
          <span className="wi-filter-label">Repository</span>
          <select className="ui-select" value={filters.repo} onChange={(event) => onChange({ repo: event.target.value })} aria-label="Filter by repository">
            <option value="">All repositories</option>
            {repositories.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.id} ({repo.openCount} open)
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="wi-filter-field">
        <span className="wi-filter-label">Label</span>
        <select className="ui-select" value={filters.label} onChange={(event) => onChange({ label: event.target.value })} aria-label="Filter by label">
          <option value="">All labels</option>
          {labels.map((label) => (
            <option key={label} value={label}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="wi-filter-field wi-filter-search">
        <span className="wi-filter-label">Search</span>
        <input
          className="ui-input"
          type="search"
          placeholder="Search title, body, #number…"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          aria-label="Search issues"
        />
      </label>

      {hasActiveFilters && (
        <button
          type="button"
          className="ui-btn ui-btn--ghost wi-filter-reset"
          onClick={() => {
            setSearchText('');
            onReset();
          }}
        >
          Reset
        </button>
      )}
    </div>
  );
}
