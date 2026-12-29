import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar, Button, Spinner } from '../ui';

export interface RepoPickerItem {
  key: string;
  name: string;
  org: string;
  avatarUrl?: string;
  installed?: boolean;
  description?: string;
  isOrg?: boolean;
}

export interface RepoPickerProps {
  repos: RepoPickerItem[];
  selectedKeys: Set<string>;
  onToggle: (key: string) => void;
  multiple?: boolean;
  maxRepos?: number;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  loading?: boolean;
  searching?: boolean;
  inputPlaceholder?: string;
  emptyText?: string;
  popupClassName?: string;
  onSearchChange?: (value: string) => void;
  onCreateRepo?: () => void;
  align?: 'start' | 'end';
}

export function RepoPicker({
  repos,
  selectedKeys,
  onToggle,
  multiple = true,
  maxRepos = 5,
  trigger,
  open: controlledOpen,
  onOpenChange,
  loading = false,
  searching = false,
  inputPlaceholder = 'Search repositories',
  emptyText = 'No repositories found',
  popupClassName = 'w-fit min-w-72 max-w-[min(480px,calc(100vw-3rem))]',
  onSearchChange,
  onCreateRepo,
  align = 'start',
}: RepoPickerProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && containerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const needle = query.trim().toLowerCase();
  const matching = needle
    ? repos.filter((repo) => `${repo.org}/${repo.name}`.toLowerCase().includes(needle))
    : repos;
  const visible = matching.slice(0, maxRepos);

  return (
    <div ref={containerRef} className="relative inline-flex min-w-0">
      <div
        onClick={() => {
          if (!open) onSearchChange?.('');
          setOpen(!open);
        }}
      >
        {trigger ?? <button type="button" hidden />}
      </div>
      {open ? (
        <div
          className={`absolute top-full z-50 mt-1 flex max-h-96 flex-col overflow-hidden rounded-large border border-default bg-default p-1 shadow-lg ${align === 'end' ? 'right-0' : 'left-0'} ${popupClassName}`}
          role="listbox"
          aria-multiselectable={multiple}
        >
          <div className="p-1">
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                onSearchChange?.(event.target.value);
              }}
              placeholder={inputPlaceholder}
              aria-label={inputPlaceholder}
              className="w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-small text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </div>
          {loading || searching ? (
            <div className="flex items-center gap-2 p-2 text-body-small text-muted">
              <Spinner size="small" srText={null} />
              <span>Searching repositories…</span>
            </div>
          ) : visible.length === 0 ? (
            <p className="p-2 text-body-small text-muted">{emptyText}</p>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {visible.map((repo) => {
                const selected = selectedKeys.has(repo.key);
                const label = [repo.org, repo.name].filter(Boolean).join('/');
                return (
                  <li key={repo.key} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => onToggle(repo.key)}
                      className={`flex w-full min-w-0 items-start gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui outline-none hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default ${
                        repo.installed ? 'opacity-60' : ''
                      } ${selected ? 'bg-control-transparent-selected text-default' : 'text-default'}`}
                    >
                      <Avatar src={repo.avatarUrl} fullName={label} size={16} square={repo.isOrg ?? true} className="mt-1 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words">{label}</span>
                        {repo.description ? <span className="block text-body-small text-muted">{repo.description}</span> : null}
                      </span>
                      {repo.installed ? (
                        <span className="ml-auto shrink-0 text-body-small text-success">Start new session →</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {onCreateRepo ? (
            <div className="border-t border-muted p-1.5">
              <Button
                variant="invisible"
                block
                size="small"
                onClick={() => {
                  onCreateRepo();
                  setOpen(false);
                }}
              >
                Create new repository…
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
