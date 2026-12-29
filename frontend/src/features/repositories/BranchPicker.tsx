import { useEffect, useMemo, useRef, useState } from 'react';
import type { RepositoryBranch } from '@shared/domain/repositories';

export interface BranchPickerProps {
  branches: RepositoryBranch[];
  selectedRef: string;
  defaultBranch: string;
  loading?: boolean;
  error?: string | null;
  onSelect: (ref: string) => void;
  onRetry?: () => void;
}

export function BranchPicker({
  branches,
  selectedRef,
  defaultBranch,
  loading = false,
  error = null,
  onSelect,
  onRetry,
}: BranchPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return branches;
    return branches.filter((branch) => branch.name.toLowerCase().includes(needle));
  }, [branches, query]);

  const activeName = selectedRef || defaultBranch;

  return (
    <div className="repo-branch-picker" ref={containerRef}>
      <button
        type="button"
        className="ui-btn repo-branch-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setQuery('');
        }}
      >
        <span className="repo-branch-glyph" aria-hidden="true">
          ⑂
        </span>
        <span className="repo-branch-name">{activeName}</span>
        <span className="repo-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <div className="repo-branch-menu ui-menu-popup" role="listbox" aria-label="Branches">
          <div className="repo-branch-search">
            <input
              type="search"
              className="ui-input"
              placeholder="Search branches..."
              value={query}
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {loading ? (
            <div className="repo-branch-note">
              <span className="ui-spinner" aria-hidden="true" /> Loading branches...
            </div>
          ) : error ? (
            <div className="repo-branch-note repo-branch-note--error">
              <span>{error}</span>
              {onRetry ? (
                <button type="button" className="ui-btn ui-btn--sm" onClick={onRetry}>
                  Retry
                </button>
              ) : null}
            </div>
          ) : filtered.length === 0 ? (
            <div className="repo-branch-note">No branches found</div>
          ) : (
            <div className="repo-branch-options">
              {filtered.map((branch) => (
                <button
                  key={branch.name}
                  type="button"
                  role="option"
                  aria-selected={branch.name === activeName}
                  className={`ui-menu-item repo-branch-option${branch.name === activeName ? ' is-active' : ''}`}
                  onClick={() => {
                    onSelect(branch.name);
                    setOpen(false);
                  }}
                >
                  <span className="repo-branch-option-name">{branch.name}</span>
                  <span className="repo-branch-option-meta">
                    {branch.isDefault ? <span className="ui-badge">default</span> : null}
                    {branch.protected ? <span className="ui-badge repo-badge-protected">protected</span> : null}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
