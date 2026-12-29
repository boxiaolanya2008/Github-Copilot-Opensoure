import { useMemo, useState } from 'react';
import type { WorkspaceChangedFile } from '@shared/domain/workspaces';
import { WorkspaceIcon } from './WorkspaceIcon';

export type ChangedFilesViewMode = 'tree' | 'flat';

export interface WorkspaceDiffViewMenuProps {
  files: WorkspaceChangedFile[];
  selectedPath: string | null;
  onSelect: (path: string) => void;
  viewMode?: ChangedFilesViewMode;
  onViewModeChange?: (mode: ChangedFilesViewMode) => void;
}

function statusLetter(status: WorkspaceChangedFile['status']): string {
  switch (status) {
    case 'added':
      return 'A';
    case 'deleted':
      return 'D';
    case 'renamed':
      return 'R';
    case 'copied':
      return 'C';
    case 'untracked':
      return 'U';
    default:
      return 'M';
  }
}

function statusClass(status: WorkspaceChangedFile['status']): string {
  if (status === 'added' || status === 'untracked') return 'text-success';
  if (status === 'deleted') return 'text-danger';
  return 'text-attention';
}

export function WorkspaceDiffViewMenu({
  files,
  selectedPath,
  onSelect,
  viewMode = 'tree',
  onViewModeChange,
}: WorkspaceDiffViewMenuProps) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<ChangedFilesViewMode>(viewMode);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return files;
    return files.filter((file) => {
      const label = file.oldPath ? `${file.oldPath} -> ${file.path}` : file.path;
      return label.toLowerCase().includes(normalized);
    });
  }, [files, query]);

  const toggleDirectory = (directory: string) => {
    setExpanded((current) => ({ ...current, [directory]: !current[directory] }));
  };

  const switchMode = () => {
    const next: ChangedFilesViewMode = mode === 'tree' ? 'flat' : 'tree';
    setMode(next);
    onViewModeChange?.(next);
  };

  const renderFlat = () =>
    filtered.map((file) => {
      const label = file.oldPath ? `${file.oldPath} -> ${file.path}` : file.path;
      const isSelected = selectedPath === file.path;
      return (
        <button
          key={`flat-${file.path}`}
          type="button"
          role="option"
          aria-selected={isSelected}
          onClick={() => onSelect(file.path)}
          className={`flex w-full min-w-0 items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover ${
            isSelected ? 'bg-control-transparent-selected' : ''
          }`}
        >
          <span className={`w-3 shrink-0 font-medium ${statusClass(file.status)}`}>{statusLetter(file.status)}</span>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <span className="shrink-0 text-caption tabular-nums text-muted">+{file.insertions} −{file.deletions}</span>
        </button>
      );
    });

  const renderTree = () => {
    const groups = new Map<string, WorkspaceChangedFile[]>();
    for (const file of filtered) {
      const index = file.path.lastIndexOf('/');
      const directory = index === -1 ? '' : file.path.slice(0, index);
      const list = groups.get(directory) ?? [];
      list.push(file);
      groups.set(directory, list);
    }
    const directories = [...groups.keys()].filter((directory) => directory.length > 0).sort();
    const rootFiles = groups.get('') ?? [];
    const nodes: JSX.Element[] = [];
    for (const file of rootFiles) {
      const isSelected = selectedPath === file.path;
      nodes.push(
        <button
          key={`tree-${file.path}`}
          type="button"
          role="option"
          aria-selected={isSelected}
          onClick={() => onSelect(file.path)}
          className={`flex w-full min-w-0 items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover ${
            isSelected ? 'bg-control-transparent-selected' : ''
          }`}
        >
          <span className={`w-3 shrink-0 font-medium ${statusClass(file.status)}`}>{statusLetter(file.status)}</span>
          <span className="min-w-0 flex-1 truncate">{file.path}</span>
        </button>,
      );
    }
    for (const directory of directories) {
      const isOpen = expanded[directory] ?? true;
      const children = groups.get(directory) ?? [];
      nodes.push(
        <div key={`dir-${directory}`}>
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => toggleDirectory(directory)}
            className="flex w-full min-w-0 items-center gap-1 rounded-small px-1 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover"
          >
            <WorkspaceIcon name={isOpen ? 'chevron-down' : 'chevron-right'} size={12} className="shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate">{directory}</span>
          </button>
          {isOpen ? (
            <div className="flex flex-col">
              {children.map((file) => {
                const name = file.path.slice(directory.length + 1);
                const isSelected = selectedPath === file.path;
                return (
                  <button
                    key={`tree-${file.path}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => onSelect(file.path)}
                    className={`flex w-full min-w-0 items-center gap-2 rounded-small py-1 pr-2 pl-5 text-left text-body-ui text-default hover:bg-control-transparent-hover ${
                      isSelected ? 'bg-control-transparent-selected' : ''
                    }`}
                  >
                    <span className={`w-3 shrink-0 font-medium ${statusClass(file.status)}`}>{statusLetter(file.status)}</span>
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>,
      );
    }
    return nodes;
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="changed-files-scroll-container">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-muted px-2">
        <div className="relative min-w-0 flex-1">
          <WorkspaceIcon name="search" size={14} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search and filter files"
            placeholder="Filter files..."
            className="h-7 w-full rounded-small border border-muted bg-control-transparent-rest pr-2 pl-7 text-body-ui text-default outline-none placeholder:text-control-placeholder"
          />
        </div>
        <button
          type="button"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover"
          aria-label={mode === 'tree' ? 'Switch to flat view' : 'Switch to tree view'}
          title={mode === 'tree' ? 'Switch to flat view' : 'Switch to tree view'}
          onClick={switchMode}
        >
          <WorkspaceIcon name={mode === 'tree' ? 'changes' : 'files'} size={14} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1" role="listbox" aria-label="Changed files">
        {filtered.length === 0 ? (
          <div className="px-2 py-4 text-center text-caption text-muted">
            {query.trim() ? `No files match “${query.trim()}”` : 'No files found'}
          </div>
        ) : mode === 'flat' ? (
          renderFlat()
        ) : (
          renderTree()
        )}
      </div>
    </div>
  );
}

export default WorkspaceDiffViewMenu;
