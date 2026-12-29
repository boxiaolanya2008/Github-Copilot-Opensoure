import { useCallback, useEffect, useRef, useState } from 'react';
import type { RepositoryFileEntry, RepositorySummary } from '@shared/domain/repositories';
import { fetchRepositoryCode } from './api';
import { ChevronDownIcon, ChevronRightIcon, FileIcon, FolderIcon } from './icons';
import { Button } from './ui';

export interface FileTreeProps {
  repository: RepositorySummary;
  reference: string;
  commitSha: string | null;
  entries: RepositoryFileEntry[];
  currentPath: string;
  filter?: string;
  onSelectFile: (path: string) => void;
  onSelectDirectory: (path: string) => void;
}

const ROW_BASE =
  'flex min-h-7 min-w-0 flex-1 cursor-default items-center gap-1.5 rounded-medium px-1.5 py-0.5 text-left text-body-ui outline-none hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';

function ancestorsOf(path: string): string[] {
  const segments = path.split('/').filter(Boolean);
  const result: string[] = [];
  for (let index = 0; index < segments.length - 1; index += 1) {
    result.push(segments.slice(0, index + 1).join('/'));
  }
  return result;
}

export function FileTree({ repository, reference, commitSha, entries, currentPath, filter = '', onSelectFile, onSelectDirectory }: FileTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(ancestorsOf(currentPath)));
  const [directories, setDirectories] = useState<Record<string, { status: 'loading' | 'ready' | 'error'; entries: RepositoryFileEntry[]; error?: string }>>({});
  const inflight = useRef(new Map<string, AbortController>());

  const loadDirectory = useCallback(
    (path: string) => {
      if (!commitSha || inflight.current.has(path)) return;
      const controller = new AbortController();
      inflight.current.set(path, controller);
      setDirectories((current) => ({ ...current, [path]: { status: 'loading', entries: [] } }));
      fetchRepositoryCode({ target: repository, path, reference, commitSha }, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          if (result.kind !== 'directory') throw new Error('This folder is no longer available.');
          setDirectories((current) => ({ ...current, [path]: { status: 'ready', entries: result.entries } }));
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setDirectories((current) => ({
            ...current,
            [path]: { status: 'error', entries: [], error: error instanceof Error ? error.message : String(error) },
          }));
        })
        .finally(() => {
          if (inflight.current.get(path) === controller) inflight.current.delete(path);
        });
    },
    [commitSha, reference, repository],
  );

  useEffect(() => {
    const ancestors = ancestorsOf(currentPath);
    if (ancestors.length > 0) {
      setExpanded((current) => {
        const next = new Set(current);
        for (const ancestor of ancestors) next.add(ancestor);
        return next;
      });
    }
  }, [currentPath]);

  useEffect(() => {
    const active = inflight.current;
    return () => {
      for (const controller of active.values()) controller.abort();
      active.clear();
    };
  }, [commitSha, reference, repository.fullName]);

  useEffect(() => {
    for (const path of expanded) {
      if (!directories[path]) loadDirectory(path);
    }
  }, [directories, expanded, loadDirectory]);

  const toggleDirectory = (entry: RepositoryFileEntry) => {
    const isOpen = expanded.has(entry.path);
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(entry.path)) next.delete(entry.path);
      else next.add(entry.path);
      return next;
    });
    if (!isOpen && directories[entry.path]?.status === 'error') {
      setDirectories((dirs) => {
        const { [entry.path]: _removed, ...rest } = dirs;
        return rest;
      });
    }
  };

  const normalizedFilter = filter.trim().toLowerCase();
  const filterEntries = (list: RepositoryFileEntry[]): RepositoryFileEntry[] =>
    normalizedFilter ? list.filter((entry) => entry.name.toLowerCase().includes(normalizedFilter) || entry.path.toLowerCase().includes(normalizedFilter)) : list;

  const renderEntries = (list: RepositoryFileEntry[], depth: number) => {
    const visible = filterEntries(list);
    return (
      <ul role="group" className="flex flex-col">
        {visible.map((entry) => {
          const isDirectory = entry.kind === 'directory';
          const isOpen = isDirectory && expanded.has(entry.path);
          const directoryState = directories[entry.path];
          const selected = entry.path === currentPath;
          return (
            <li key={entry.path} role="treeitem" aria-expanded={isDirectory ? isOpen : undefined} aria-selected={selected}>
              <div className="relative flex min-w-0 items-center" style={{ paddingLeft: depth * 12 }}>
                {isDirectory ? (
                  <button
                    type="button"
                    aria-label={isOpen ? `Collapse ${entry.name}` : `Expand ${entry.name}`}
                    aria-expanded={isOpen}
                    onClick={() => toggleDirectory(entry)}
                    className="flex size-5 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover"
                  >
                    {isOpen ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
                  </button>
                ) : (
                  <span aria-hidden="true" className="size-5 shrink-0" />
                )}
                <button
                  type="button"
                  className={`${ROW_BASE} ${selected ? 'bg-control-transparent-selected text-default' : 'text-default'}`}
                  onClick={() => (isDirectory ? onSelectDirectory(entry.path) : onSelectFile(entry.path))}
                >
                  <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center text-muted">
                    {isDirectory ? <FolderIcon size={16} /> : <FileIcon size={16} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                </button>
              </div>
              {isDirectory && isOpen ? (
                <div>
                  {directoryState?.status === 'loading' ? (
                    <p className="px-6 py-1 text-body-small text-muted">Loading…</p>
                  ) : directoryState?.status === 'error' ? (
                    <button
                      type="button"
                      className="mx-4 my-1 block break-words text-left text-body-small text-danger"
                      onClick={() => loadDirectory(entry.path)}
                    >
                      {entry.path}: {directoryState.error}
                    </button>
                  ) : directoryState?.status === 'ready' ? (
                    renderEntries(directoryState.entries, depth + 1)
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-2 pb-2 [&_[data-testid=directory-picker-scroll-container]]:pt-2"
      data-testid="repository-file-tree-content"
      role="tree"
      aria-label="Repository files"
    >
      {entries.length === 0 ? <p className="p-2 text-body-small text-muted">This folder is empty.</p> : renderEntries(entries, 0)}
    </div>
  );
}

export function FileTreeRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <Button size="small" onClick={onRetry}>
      Retry
    </Button>
  );
}
