import { useEffect, useId, useRef, useState } from 'react';
import type { RepositorySummary } from '@shared/domain/repositories';
import { searchRepositoryBranches } from './api';
import { BranchIcon, ChevronDownIcon, CheckIcon } from './icons';
import { Button, Spinner } from './ui';

export interface BranchPickerProps {
  repository: RepositorySummary;
  reference?: string;
  defaultBranch?: string;
  onChange: (reference: string) => void;
  block?: boolean;
  previewLoading?: boolean;
}

const SEARCH_DEBOUNCE_MS = 150;

export function BranchPicker({ repository, reference, defaultBranch, onChange, block = false, previewLoading = false }: BranchPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [branches, setBranches] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryToken, setRetryToken] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const trimmed = query.trim();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let release: (() => void) | undefined;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(() => {
      const request = searchRepositoryBranches(repository, trimmed, controller.signal);
      release = () => controller.abort();
      request
        .then((result) => {
          if (controller.signal.aborted) return;
          setBranches(result);
          setLoaded(true);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setBranches([]);
          setLoaded(false);
          setLoading(false);
          setError(err instanceof Error ? err.message : String(err));
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      release?.();
      controller.abort();
    };
  }, [open, repository, trimmed, retryToken]);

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

  const current = reference || defaultBranch || repository.defaultBranch;
  const options = loaded ? branches : [];
  const showEmpty = !loading && loaded && options.length === 0;

  if (previewLoading) {
    return (
      <div aria-hidden="true" className="relative inline-flex max-w-full">
        <Button
          size="small"
          block={block}
          tabIndex={-1}
          disabled
          className="invisible"
          leadingVisual={<BranchIcon size={16} />}
          trailingVisual={<ChevronDownIcon size={12} />}
        >
          {reference ?? defaultBranch ?? 'main'}
        </Button>
        <div className="absolute inset-0 rounded-medium! animate-pulse bg-neutral-muted" data-testid="repository-branch-loading" />
      </div>
    );
  }

  const triggerLabel = reference ?? defaultBranch ?? 'Choose a branch';

  return (
    <div ref={containerRef} className="min-w-0 max-w-full relative">
      <Button
        aria-labelledby={labelId}
        aria-label="Branches"
        aria-expanded={open}
        aria-haspopup="listbox"
        size="small"
        block={block}
        truncate
        className="max-w-full"
        leadingVisual={<BranchIcon size={16} />}
        trailingVisual={<ChevronDownIcon size={12} />}
        onClick={() => setOpen((value) => !value)}
      >
        <span id={labelId} className="font-normal">
          {triggerLabel}
        </span>
      </Button>
      {open ? (
        <div className="absolute left-0 top-full z-50 mt-1 w-72 max-w-[min(360px,calc(100vw-2rem))] rounded-large border border-default bg-default p-1 shadow-lg">
          <div className="p-1">
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a branch"
              aria-label="Find a branch"
              className="w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-small text-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </div>
          {loading ? (
            <div className="flex items-center gap-2 p-2 text-body-small text-muted">
              <Spinner size="small" srText={null} />
              <span>Loading branches…</span>
            </div>
          ) : error ? (
            <div className="space-y-2 p-2">
              <p className="text-body-small text-danger" role="alert" data-selectable="true">
                {error || 'Branches could not be loaded.'}
              </p>
              <Button size="small" onClick={() => setRetryToken((value) => value + 1)}>
                Retry branches
              </Button>
            </div>
          ) : showEmpty ? (
            <p className="p-2 text-body-small text-muted">No branches found.</p>
          ) : (
            <ul role="listbox" aria-label="Branches" className="max-h-64 overflow-y-auto">
              {options.map((name) => {
                const selected = name === current;
                return (
                  <li key={name} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setQuery('');
                        onChange(name);
                      }}
                      className={`flex w-full items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default ${
                        selected ? 'bg-control-transparent-selected text-default' : 'text-default hover:bg-control-transparent-hover'
                      }`}
                    >
                      <span className="w-4 shrink-0">{selected ? <CheckIcon size={14} /> : null}</span>
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
