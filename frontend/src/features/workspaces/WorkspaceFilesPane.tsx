import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import type { WorkspaceFileEntry, WorkspaceSearchMatch, WorkspaceSummary } from '@shared/domain/workspaces';
import { CodeFileViewer } from '@/features/viewers';
import {
  deleteWorkspaceFile,
  listWorkspaceDirectory,
  loadWorkspaceChanges,
  mkdirWorkspace,
  searchWorkspaceFiles,
  workspaceErrorMessage,
  writeWorkspaceFile,
} from '@/stores/workspaceStore';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface WorkspaceFilesPaneProps {
  workspace: WorkspaceSummary;
  isActive?: boolean;
}

export interface WorkspaceFilesViewMemory {
  path: string;
  scrollTop: number;
}

const viewMemoryByWorkspace = new Map<string, WorkspaceFilesViewMemory>();

export function readFilesViewMemory(workspaceId: string): WorkspaceFilesViewMemory | undefined {
  const memory = viewMemoryByWorkspace.get(workspaceId);
  return memory ? { ...memory } : undefined;
}

export function rememberFilesViewMemory(workspaceId: string, memory: WorkspaceFilesViewMemory): void {
  viewMemoryByWorkspace.set(workspaceId, { ...memory });
}

export function clearFilesViewMemory(workspaceId?: string): void {
  if (workspaceId === undefined) viewMemoryByWorkspace.clear();
  else viewMemoryByWorkspace.delete(workspaceId);
}

function joinRelative(base: string, name: string): string {
  return base ? `${base}/${name}` : name;
}

function formatSize(bytes: number | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function WorkspaceFilesPane({ workspace, isActive = true }: WorkspaceFilesPaneProps) {
  const [currentPath, setCurrentPath] = useState(() => readFilesViewMemory(workspace.id)?.path ?? '');
  const [entries, setEntries] = useState<WorkspaceFileEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<WorkspaceSearchMatch[] | null>(null);
  const [newEntryKind, setNewEntryKind] = useState<'file' | 'folder' | null>(null);
  const [newEntryName, setNewEntryName] = useState('');
  const treeRef = useRef<HTMLDivElement>(null);
  const scrollByPathRef = useRef<Map<string, number>>(new Map());
  const appliedScrollPathRef = useRef<string | null>(null);
  const loadSeqRef = useRef(0);
  const searchSeqRef = useRef(0);

  const loadDirectory = useCallback(
    async (target: string) => {
      const seq = ++loadSeqRef.current;
      setIsLoading(true);
      setError(null);
      try {
        const result = await listWorkspaceDirectory(workspace.id, target);
        if (seq !== loadSeqRef.current) return;
        const nextPath = result.path ?? target;
        setEntries(result.entries ?? []);
        setCurrentPath(nextPath);
        rememberFilesViewMemory(workspace.id, {
          path: nextPath,
          scrollTop: scrollByPathRef.current.get(nextPath) ?? 0,
        });
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setError(workspaceErrorMessage(err));
        setEntries([]);
      } finally {
        if (seq === loadSeqRef.current) setIsLoading(false);
      }
    },
    [workspace.id],
  );

  useEffect(() => {
    searchSeqRef.current += 1;
    const memory = readFilesViewMemory(workspace.id);
    scrollByPathRef.current = new Map();
    appliedScrollPathRef.current = null;
    if (memory) scrollByPathRef.current.set(memory.path, memory.scrollTop);
    const startPath = memory?.path ?? '';
    setSelectedFile(null);
    setSearchMatches(null);
    setSearchQuery('');
    setFilter('');
    setNewEntryKind(null);
    setCurrentPath(startPath);
    void loadDirectory(startPath);
  }, [workspace.id, loadDirectory]);

  useLayoutEffect(() => {
    const node = treeRef.current;
    if (!node || isLoading || appliedScrollPathRef.current === currentPath) return;
    node.scrollTop = scrollByPathRef.current.get(currentPath) ?? 0;
    appliedScrollPathRef.current = currentPath;
  }, [currentPath, isLoading, entries]);

  const handleTreeScroll = (event: UIEvent<HTMLDivElement>) => {
    const scrollTop = event.currentTarget.scrollTop;
    scrollByPathRef.current.set(currentPath, scrollTop);
    rememberFilesViewMemory(workspace.id, { path: currentPath, scrollTop });
  };

  const openDirectory = (target: string) => {
    searchSeqRef.current += 1;
    setSelectedFile(null);
    setSearchMatches(null);
    void loadDirectory(target);
  };

  const visibleEntries = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return entries;
    return entries.filter((entry) => entry.name.toLowerCase().includes(query) || entry.path.toLowerCase().includes(query));
  }, [entries, filter]);

  const goUp = () => {
    const index = currentPath.lastIndexOf('/');
    openDirectory(index === -1 ? '' : currentPath.slice(0, index));
  };

  const runSearch = async () => {
    const query = searchQuery.trim();
    if (!query) {
      searchSeqRef.current += 1;
      setSearchMatches(null);
      return;
    }
    const seq = ++searchSeqRef.current;
    setError(null);
    try {
      const result = await searchWorkspaceFiles(workspace.id, query);
      if (seq !== searchSeqRef.current) return;
      setSearchMatches(result.matches ?? []);
    } catch (err) {
      if (seq !== searchSeqRef.current) return;
      setError(workspaceErrorMessage(err));
    }
  };

  const openMatch = (match: WorkspaceSearchMatch) => {
    if (match.kind === 'directory') openDirectory(match.path);
    else setSelectedFile(match.path);
  };

  const submitNewEntry = async () => {
    if (!newEntryKind) return;
    const name = newEntryName.trim();
    if (!name || name.includes('/') || name.includes('\\')) {
      setError('Enter a single file or folder name.');
      return;
    }
    const target = joinRelative(currentPath, name);
    setError(null);
    try {
      if (newEntryKind === 'folder') await mkdirWorkspace(workspace.id, target);
      else await writeWorkspaceFile(workspace.id, target, '');
      setNewEntryKind(null);
      setNewEntryName('');
      searchSeqRef.current += 1;
      setSearchMatches(null);
      await loadDirectory(currentPath);
      if (newEntryKind === 'file') setSelectedFile(target);
      if (workspace.isGit) void loadWorkspaceChanges(workspace.id);
    } catch (err) {
      setError(workspaceErrorMessage(err));
    }
  };

  const removeSelectedFile = async () => {
    if (!selectedFile) return;
    setError(null);
    try {
      await deleteWorkspaceFile(workspace.id, selectedFile);
      setSelectedFile(null);
      searchSeqRef.current += 1;
      setSearchMatches(null);
      await loadDirectory(currentPath);
      if (workspace.isGit) void loadWorkspaceChanges(workspace.id);
    } catch (err) {
      setError(workspaceErrorMessage(err));
    }
  };

  const isFolderWorkspace = workspace.workspaceType === 'folder' && !workspace.isGit;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" data-testid="workspace-files-pane">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-muted px-3">
        <div className="relative w-44">
          <WorkspaceIcon name="search" size={12} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            aria-label="Filter files"
            placeholder="Filter in folder…"
            value={filter}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setFilter(event.target.value)}
            className="h-6 w-full rounded-small border border-muted bg-control-transparent-rest pr-2 pl-6 text-body-small text-default outline-none placeholder:text-control-placeholder"
          />
        </div>
        <form
          className="flex min-w-0 flex-1 items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            void runSearch();
          }}
        >
          <input
            type="search"
            aria-label="Search workspace files"
            placeholder="Search all files…"
            value={searchQuery}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              if (!event.target.value) setSearchMatches(null);
            }}
            className="h-6 min-w-0 flex-1 rounded-small border border-muted bg-control-transparent-rest px-2 text-body-small text-default outline-none placeholder:text-control-placeholder"
          />
          <button
            type="submit"
            className="inline-flex h-6 shrink-0 items-center rounded-small border border-muted px-2 text-body-small text-default hover:bg-control-transparent-hover"
          >
            Search
          </button>
        </form>
        <div className="min-w-0 flex-1" />
        <button
          type="button"
          aria-label="New file"
          title="New file"
          onClick={() => {
            setNewEntryKind('file');
            setNewEntryName('');
          }}
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded-small px-1.5 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <WorkspaceIcon name="add" size={12} />
          File
        </button>
        <button
          type="button"
          aria-label="New folder"
          title="New folder"
          onClick={() => {
            setNewEntryKind('folder');
            setNewEntryName('');
          }}
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded-small px-1.5 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <WorkspaceIcon name="add" size={12} />
          Folder
        </button>
        <button
          type="button"
          aria-label="Refresh files"
          title="Refresh files"
          onClick={() => void loadDirectory(currentPath)}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover hover:text-default"
        >
          <WorkspaceIcon name="restore" size={14} />
        </button>
      </div>

      <div className="flex h-8 shrink-0 items-center gap-1 border-b border-muted px-2 text-body-small text-muted">
        <button
          type="button"
          onClick={() => openDirectory('')}
          className="inline-flex h-6 shrink-0 items-center rounded-small px-1.5 font-mono hover:bg-control-transparent-hover hover:text-default"
          title={workspace.path ?? workspace.displayPath}
        >
          {workspace.repositoryName ?? workspace.name}
        </button>
        {currentPath
          ? currentPath.split('/').map((segment, index) => {
              const partial = currentPath
                .split('/')
                .slice(0, index + 1)
                .join('/');
              return (
                <span key={partial} className="inline-flex min-w-0 items-center gap-1">
                  <WorkspaceIcon name="chevron-right" size={10} className="shrink-0" />
                  <button
                    type="button"
                    onClick={() => openDirectory(partial)}
                    className="inline-flex h-6 min-w-0 items-center rounded-small px-1 font-mono hover:bg-control-transparent-hover hover:text-default"
                  >
                    <span className="truncate">{segment}</span>
                  </button>
                </span>
              );
            })
          : null}
        <div className="min-w-0 flex-1" />
        {currentPath ? (
          <button
            type="button"
            onClick={goUp}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded-small px-1.5 hover:bg-control-transparent-hover hover:text-default"
          >
            <WorkspaceIcon name="chevron-right" size={12} className="rotate-180" />
            Up
          </button>
        ) : null}
      </div>

      {error ? (
        <div className="shrink-0 border-b border-muted px-3 py-1.5 text-body-small text-danger" role="alert">
          {error}
        </div>
      ) : null}

      {newEntryKind ? (
        <form
          className="flex shrink-0 items-center gap-2 border-b border-muted px-3 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submitNewEntry();
          }}
        >
          <span className="shrink-0 text-body-small text-muted">{newEntryKind === 'file' ? 'New file name' : 'New folder name'}</span>
          <input
            type="text"
            autoFocus
            aria-label="New entry name"
            value={newEntryName}
            spellCheck={false}
            onChange={(event) => setNewEntryName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setNewEntryKind(null);
            }}
            className="h-7 min-w-0 flex-1 rounded-small border border-muted bg-control-transparent-rest px-2 text-body-small text-default outline-none"
          />
          <button
            type="submit"
            className="inline-flex h-7 shrink-0 items-center rounded-small border border-muted px-2 text-body-small text-default hover:bg-control-transparent-hover"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => setNewEntryKind(null)}
            className="inline-flex h-7 shrink-0 items-center px-2 text-body-small text-muted hover:text-default"
          >
            Cancel
          </button>
        </form>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <div className="relative flex w-[300px] shrink-0 flex-col border-r border-muted">
          <div
            ref={treeRef}
            onScroll={handleTreeScroll}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1"
            role="tree"
            aria-label="Workspace files"
          >
          {searchMatches ? (
            <>
              <div className="flex items-center justify-between px-2 py-1 text-caption text-muted">
                <span>Search results</span>
                <span className="tabular-nums">{searchMatches.length}</span>
              </div>
              {searchMatches.length === 0 ? (
                <div className="px-2 py-4 text-center text-body-small text-muted">No matching files</div>
              ) : (
                searchMatches.map((match) => (
                  <button
                    key={`${match.kind}:${match.path}`}
                    type="button"
                    role="treeitem"
                    onClick={() => openMatch(match)}
                    className={`flex w-full min-w-0 items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover ${
                      selectedFile === match.path ? 'bg-control-transparent-selected' : ''
                    }`}
                    title={match.path}
                  >
                    <WorkspaceIcon name={match.kind === 'directory' ? 'files' : 'repo'} size={14} className="shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">{match.name}</span>
                    <span className="max-w-[120px] shrink-0 truncate text-caption text-muted">{match.path}</span>
                  </button>
                ))
              )}
            </>
          ) : visibleEntries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
              <WorkspaceIcon name="files" size={24} className="text-muted" />
              <div className="text-body-ui text-default">{filter ? 'No matching files' : 'This folder is empty'}</div>
              <div className="text-body-small text-muted">
                {isFolderWorkspace ? 'Create a file to get started.' : 'Create a file or switch to another folder.'}
              </div>
            </div>
          ) : (
            visibleEntries.map((entry) =>
              entry.kind === 'directory' ? (
                <button
                  key={entry.path}
                  type="button"
                  role="treeitem"
                  onClick={() => openDirectory(entry.path)}
                  className="flex w-full min-w-0 items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                >
                  <WorkspaceIcon name="files" size={14} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                </button>
              ) : (
                <button
                  key={entry.path}
                  type="button"
                  role="treeitem"
                  aria-selected={selectedFile === entry.path}
                  onClick={() => setSelectedFile(entry.path)}
                  className={`flex w-full min-w-0 items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover ${
                    selectedFile === entry.path ? 'bg-control-transparent-selected' : ''
                  }`}
                >
                  <span className="w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                  <span className="shrink-0 text-caption tabular-nums text-muted">{formatSize(entry.size)}</span>
                </button>
              ),
            )
          )}
          </div>
          {isLoading ? (
            <div className="absolute inset-0 bg-default px-3 py-4">
              <div className="px-2 py-4 text-center text-body-small text-muted">Loading files…</div>
            </div>
          ) : null}
        </div>

        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {selectedFile ? (
            <>
              <div className="flex h-9 shrink-0 items-center gap-2 border-b border-muted px-3">
                <span className="min-w-0 flex-1 truncate font-mono text-body-small text-default" title={selectedFile}>
                  {selectedFile}
                </span>
                <button
                  type="button"
                  aria-label="Delete file"
                  title="Delete file"
                  onClick={() => void removeSelectedFile()}
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-small px-1.5 text-body-small text-muted hover:bg-danger-muted hover:text-danger"
                >
                  <WorkspaceIcon name="trash" size={12} />
                  Delete
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                {isActive ? (
                  <CodeFileViewer
                    key={`${workspace.id}:${selectedFile}`}
                    workspaceId={workspace.id}
                    path={selectedFile}
                    onSave={async (content) => {
                      await writeWorkspaceFile(workspace.id, selectedFile, content);
                      if (workspace.isGit) void loadWorkspaceChanges(workspace.id);
                    }}
                  />
                ) : null}
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
              <WorkspaceIcon name="files" size={24} className="text-muted" />
              <div className="text-body-ui text-default">Open a file</div>
              <div className="text-body-small text-muted">Choose a file from the tree to view or edit it.</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default WorkspaceFilesPane;
