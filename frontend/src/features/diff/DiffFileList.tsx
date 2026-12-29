import { useMemo, useState } from 'react';
import type { DiffDocumentFile, GitFileStatus } from '@shared/domain/git';
import { DiffStat } from './DiffStat';

const ITEM_CLASS =
  'group mx-px flex h-7 min-w-0 cursor-default items-center gap-1.5 rounded-[6px] py-0 pr-[5px] pl-2 text-left hover:bg-control-transparent-hover';

function splitDisplayPath(path: string): { primary: string; secondary: string | null } {
  const index = path.lastIndexOf('/');
  if (index <= 0) return { primary: path, secondary: null };
  return { primary: path.slice(index + 1), secondary: path.slice(0, index) };
}

function statusColor(status: GitFileStatus): string {
  if (status === 'added' || status === 'untracked') return 'text-success';
  if (status === 'deleted') return 'text-danger';
  if (status === 'conflict') return 'text-attention-emphasis';
  return 'text-muted';
}

function FileStatusIcon({ status }: { status: GitFileStatus }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={16}
      height={16}
      aria-hidden="true"
      className={`shrink-0 !size-4 ${statusColor(status)}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 1.75h5l3 3v9.5H4z" />
      <path d="M9 1.75v3h3" />
      {status === 'added' || status === 'untracked' ? <path d="M8 7.5v3.5M6.25 9.25h3.5" /> : null}
      {status === 'deleted' ? <path d="M6.25 9.25h3.5" /> : null}
      {status === 'renamed' ? <path d="M6 7.75h4m0 0-1.5-1.5M10 7.75l-1.5 1.5" /> : null}
      {status === 'conflict' ? <path d="M8 7.25v2M8 11.25v.01" /> : null}
    </svg>
  );
}

export interface DiffFileListProps {
  files: DiffDocumentFile[];
  selectedPath?: string | null;
  onSelect?: (path: string) => void;
  commentCounts?: Map<string, number>;
  annotatedPaths?: Set<string>;
  className?: string;
}

export function DiffFileList({ files, selectedPath, onSelect, commentCounts, annotatedPaths, className }: DiffFileListProps) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();

  const visibleFiles = useMemo(() => {
    if (!needle) return files;
    return files.filter((file) => file.path.toLowerCase().includes(needle) || (file.old_path ?? '').toLowerCase().includes(needle));
  }, [files, needle]);

  return (
    <div
      className={['flex h-full min-h-0 flex-col border-r border-muted bg-default', className].filter(Boolean).join(' ')}
      data-testid="diff-file-list"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-muted px-2 py-2">
        <div className="min-w-0 flex-1">
          <input
            type="search"
            role="combobox"
            aria-label="Search and filter files"
            aria-expanded={visibleFiles.length > 0}
            aria-autocomplete="list"
            placeholder="Filter files..."
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-medium border border-default bg-default px-2 py-1 text-body-ui text-default"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto py-1 text-body-ui px-1" data-testid="changed-files-scroll-container">
        {files.length === 0 ? (
          <div className="px-3 py-4 text-muted">No files changed</div>
        ) : visibleFiles.length === 0 ? (
          <div className="px-3 py-4 text-center text-muted">No files match “{query}”</div>
        ) : (
          <nav aria-label="Changed files">
            <div
              role="listbox"
              aria-label="Changed files"
              tabIndex={0}
              className="group/sidebar-list m-0 list-none p-0 outline-none"
            >
              {visibleFiles.map((file) => {
                const active = file.path === selectedPath;
                const { primary, secondary } = splitDisplayPath(file.path);
                const count = commentCounts?.get(file.path) ?? 0;
                const changeLabel =
                  file.additions > 0 || file.deletions > 0
                    ? [
                        file.additions > 0 ? `${file.additions} ${file.additions === 1 ? 'addition' : 'additions'}` : null,
                        file.deletions > 0 ? `${file.deletions} ${file.deletions === 1 ? 'deletion' : 'deletions'}` : null,
                      ]
                        .filter(Boolean)
                        .join(', ')
                    : '';
                return (
                  <div
                    key={file.path}
                    role="option"
                    id={`diff-file-option-${file.path}`}
                    aria-selected={active}
                    aria-label={[`${primary}${secondary ? ` (${secondary})` : ''}`, changeLabel].filter(Boolean).join(', ')}
                    data-file-path={file.path}
                    data-selected={active ? 'true' : undefined}
                    className={`${ITEM_CLASS}${active ? ' bg-control-transparent-selected' : ''}`}
                    onClick={() => onSelect?.(file.path)}
                  >
                    <FileStatusIcon status={file.status} />
                    <span className="min-w-0 flex-1 truncate">
                      <span>{primary}</span>
                      {secondary && <span className="ml-1.5 text-body-ui text-muted">{secondary}</span>}
                    </span>
                    {count > 0 ? (
                      <span
                        data-file-comment-count={true}
                        aria-label={`${count} ${count === 1 ? 'comment' : 'comments'}`}
                        className="inline-flex h-[18px] shrink-0 items-center justify-center rounded-[20px] bg-control-transparent-hover px-1.5 font-normal text-[11px] leading-none text-muted tabular-nums lining-nums hover:bg-control-transparent-active"
                      >
                        {count}
                      </span>
                    ) : annotatedPaths?.has(file.path) ? (
                      <span
                        title="Has review annotations"
                        className="size-2 shrink-0 rounded-full bg-attention-emphasis forced-colors:bg-[CanvasText] forced-colors:forced-color-adjust-none"
                      />
                    ) : null}
                    <DiffStat insertions={file.additions} deletions={file.deletions} size="small" className="shrink-0" />
                  </div>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
