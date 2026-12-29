import { useMemo, useState } from 'react';
import type { WorkspaceFileEntry, WorkspaceSummary } from '@shared/domain/workspaces';
import { WorkspaceIcon } from './WorkspaceIcon';

export interface WorkspaceFilesPaneProps {
  workspace: WorkspaceSummary;
  filePaths: string[];
  isActive?: boolean;
}

type FilesSource = 'repo' | 'artifacts';

function buildEntries(filePaths: string[], directories: string[], directory: string): WorkspaceFileEntry[] {
  const prefix = directory ? `${directory}/` : '';
  const entries: WorkspaceFileEntry[] = [];
  for (const dir of directories) {
    if (!dir.startsWith(prefix)) continue;
    const rest = dir.slice(prefix.length);
    if (!rest || rest.includes('/')) continue;
    entries.push({ name: rest, path: dir, kind: 'directory' });
  }
  for (const file of filePaths) {
    if (!file.startsWith(prefix)) continue;
    const rest = file.slice(prefix.length);
    if (!rest || rest.includes('/')) continue;
    entries.push({ name: rest, path: file, kind: 'file' });
  }
  entries.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1));
  return entries;
}

function parentDirectories(filePaths: string[], directories: string[]): string[] {
  const result = new Set(directories);
  for (const file of filePaths) {
    const segments = file.split('/');
    for (let index = 1; index < segments.length; index += 1) result.add(segments.slice(0, index).join('/'));
  }
  return [...result].sort();
}

export function WorkspaceFilesPane({ workspace, filePaths, isActive }: WorkspaceFilesPaneProps) {
  const [source, setSource] = useState<FilesSource>('repo');
  const [directory, setDirectory] = useState('');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [isLoading] = useState(false);

  const directories = useMemo(
    () => (source === 'repo' ? parentDirectories(filePaths, []) : []),
    [filePaths, source],
  );
  const entries = useMemo(() => buildEntries(filePaths, directories, directory), [filePaths, directories, directory]);

  const repositoryLabel = workspace.repositoryName ?? workspace.name;
  const hasFiles = source === 'repo' && filePaths.length > 0;
  const folder = workspace.workspaceType === 'folder';

  const goUp = () => {
    const index = directory.lastIndexOf('/');
    setDirectory(index === -1 ? '' : directory.slice(0, index));
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-muted px-3">
        <div className="relative">
          <select
            aria-label="Files source"
            value={source}
            onChange={(event) => {
              setSource(event.target.value as FilesSource);
              setDirectory('');
              setSelectedFile(null);
            }}
            className="h-6 rounded-small border border-muted bg-control-transparent-rest pr-6 pl-2 text-body-small text-default outline-none"
          >
            <option value="repo">{repositoryLabel}</option>
            <option value="artifacts">Artifacts</option>
          </select>
        </div>
        {directory ? (
          <button
            type="button"
            onClick={goUp}
            className="inline-flex h-6 min-w-0 items-center gap-1 rounded-small px-1.5 text-body-small text-muted hover:bg-control-transparent-hover"
          >
            <WorkspaceIcon name="chevron-right" size={12} className="rotate-180" />
            <span className="truncate">{directory}</span>
          </button>
        ) : null}
        <div className="min-w-0 flex-1" />
      </div>

      <div className="flex min-h-0 flex-1">
        {isLoading ? (
          <div className="flex h-full w-full items-center justify-center text-body-ui text-muted">Loading files…</div>
        ) : !hasFiles ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center">
            <WorkspaceIcon name="files" size={24} className="text-muted" />
            <div className="text-body-ui text-default">Session files</div>
            <div className="text-body-small text-muted">
              {folder || workspace.workspaceType === 'cloud'
                ? 'Start prompting in this session to browse the folder'
                : 'Start prompting in this session to create the worktree'}
            </div>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-1" role="tree" aria-label="Files">
              {entries.length === 0 ? (
                <div className="px-2 py-4 text-center text-caption text-muted">No files found</div>
              ) : (
                entries.map((entry) =>
                  entry.kind === 'directory' ? (
                    <button
                      key={entry.path}
                      type="button"
                      role="treeitem"
                      onClick={() => {
                        setDirectory(entry.path);
                        setSelectedFile(null);
                      }}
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
                    </button>
                  ),
                )
              )}
            </div>
            <section className="flex min-w-0 flex-1 flex-col overflow-hidden border-l border-muted">
              {selectedFile ? (
                <div className="flex h-full flex-col">
                  <div className="flex h-9 shrink-0 items-center border-b border-muted px-3 font-mono text-body-small text-default">
                    {selectedFile}
                  </div>
                  <div className="flex min-h-0 flex-1 items-center justify-center px-4 text-body-small text-muted">
                    {isActive ? 'Open a file' : ''}
                  </div>
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center">
                  <div className="text-body-ui text-default">Open a file</div>
                  <div className="text-body-small text-muted">Choose a file from the tree.</div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default WorkspaceFilesPane;
